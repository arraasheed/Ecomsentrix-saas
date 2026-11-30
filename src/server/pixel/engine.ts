import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  decryptServerSecret,
  encryptServerSecret,
  maskSecretPreview,
} from '../fraud/db';
import {
  isRetryableMetaStatus,
  MetaCapiError,
  sendMetaPurchase,
} from './meta-client';
import {
  buildDeterministicEventId,
  isWithinAttributionWindow,
  payloadFromEventRecord,
} from './payload';
import type {
  DelayCapiMilestone,
  PixelDatabaseSnapshot,
  PixelDispatchAttemptRecord,
  PixelEngineState,
  PixelSettingsRecord,
  ServerPixelEventRecord,
} from './types';

const PIXEL_DATA_FILE = join(process.cwd(), '.data', 'pixel-isolate-db.json');
export const MAX_PIXEL_RETRIES = 5;

const BACKOFF_MS = [60_000, 300_000, 900_000, 3_600_000];

export function nextRetryBackoffMs(attempt: number): number {
  const idx = Math.max(0, Math.min(attempt - 1, BACKOFF_MS.length - 1));
  return BACKOFF_MS[idx];
}

function emptyPixelDb(): PixelDatabaseSnapshot {
  return {
    version: 1,
    settings: [],
    events: [],
  };
}

let pixelDbCache: PixelDatabaseSnapshot = emptyPixelDb();
let lastPixelMtimeMs = -1;
const inFlightEventIds = new Set<string>();
let retryLoopStarted = false;

export function loadPixelDb(): PixelDatabaseSnapshot {
  try {
    if (!existsSync(PIXEL_DATA_FILE)) {
      if (lastPixelMtimeMs !== -1) {
        pixelDbCache = emptyPixelDb();
        lastPixelMtimeMs = -1;
      }
      return pixelDbCache;
    }
    const st = statSync(PIXEL_DATA_FILE);
    if (st.mtimeMs === lastPixelMtimeMs) return pixelDbCache;

    const raw = readFileSync(PIXEL_DATA_FILE, 'utf8');
    if (!raw.trim()) return pixelDbCache;
    const parsed = JSON.parse(raw) as Partial<PixelDatabaseSnapshot>;
    pixelDbCache = {
      version: 1,
      settings: Array.isArray(parsed.settings) ? parsed.settings : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
    lastPixelMtimeMs = st.mtimeMs;
    return pixelDbCache;
  } catch (err) {
    console.error('[PixelDB] Failed to load pixel-isolate-db.json:', err);
    return pixelDbCache;
  }
}

export function persistPixelDb(): void {
  try {
    const dir = dirname(PIXEL_DATA_FILE);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const tmp = `${PIXEL_DATA_FILE}.${process.pid}.${Date.now()}.${randomBytes(3).toString('hex')}.tmp`;
    writeFileSync(tmp, JSON.stringify(pixelDbCache, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmp, PIXEL_DATA_FILE);
    lastPixelMtimeMs = statSync(PIXEL_DATA_FILE).mtimeMs;
  } catch (err) {
    console.error('[PixelDB] Failed to persist pixel-isolate-db.json:', err);
  }
}

export interface MaskedPixelSettingsView {
  tenantId: string;
  pixelId: string;
  testEventCode: string;
  isolationEnabled: boolean;
  delayCapiUntil: DelayCapiMilestone;
  hasAccessToken: boolean;
  maskedAccessToken: string | null;
  updatedAt: string | null;
}

export function getTenantPixelSettings(tenantId: string): PixelSettingsRecord | null {
  const db = loadPixelDb();
  return db.settings.find((s) => s.tenantId === tenantId) ?? null;
}

export function getMaskedPixelSettings(
  tenantId: string,
  fallbackPublic?: { pixelId?: string; isolateModeEnabled?: boolean; delayCapiUntil?: DelayCapiMilestone },
): MaskedPixelSettingsView {
  const rec = getTenantPixelSettings(tenantId);
  const plain = rec?.accessTokenEnc ? decryptServerSecret(rec.accessTokenEnc) : '';
  return {
    tenantId,
    pixelId: rec?.pixelId ?? fallbackPublic?.pixelId ?? '',
    testEventCode: rec?.testEventCode ?? '',
    isolationEnabled: rec?.isolationEnabled ?? fallbackPublic?.isolateModeEnabled ?? true,
    delayCapiUntil: rec?.delayCapiUntil ?? fallbackPublic?.delayCapiUntil ?? 'order_confirm',
    hasAccessToken: Boolean(plain),
    maskedAccessToken: plain ? maskSecretPreview(plain) : null,
    updatedAt: rec?.updatedAt ?? null,
  };
}

export function upsertTenantPixelSettings(input: {
  tenantId: string;
  pixelId?: string;
  accessToken?: string;
  clearAccessToken?: boolean;
  testEventCode?: string;
  isolationEnabled?: boolean;
  delayCapiUntil?: DelayCapiMilestone;
}): MaskedPixelSettingsView {
  const db = loadPixelDb();
  const nowIso = new Date().toISOString();
  let rec = db.settings.find((s) => s.tenantId === input.tenantId);

  if (!rec) {
    rec = {
      tenantId: input.tenantId,
      pixelId: '',
      accessTokenEnc: '',
      testEventCode: '',
      isolationEnabled: true,
      delayCapiUntil: 'order_confirm',
      updatedAt: nowIso,
    };
    db.settings.push(rec);
  }

  if (typeof input.pixelId === 'string') {
    rec.pixelId = input.pixelId.trim().slice(0, 64);
  }
  if (input.clearAccessToken) {
    rec.accessTokenEnc = '';
  } else if (typeof input.accessToken === 'string' && input.accessToken.trim()) {
    rec.accessTokenEnc = encryptServerSecret(input.accessToken.trim().slice(0, 512));
  }
  if (typeof input.testEventCode === 'string') {
    rec.testEventCode = input.testEventCode.trim().slice(0, 64);
  }
  if (typeof input.isolationEnabled === 'boolean') {
    rec.isolationEnabled = input.isolationEnabled;
  }
  if (input.delayCapiUntil === 'order_confirm' || input.delayCapiUntil === 'delivery_confirm') {
    rec.delayCapiUntil = input.delayCapiUntil;
  }
  rec.updatedAt = nowIso;
  persistPixelDb();
  return getMaskedPixelSettings(input.tenantId);
}

export function toggleTenantPixelIsolation(
  tenantId: string,
  explicitState?: boolean,
): MaskedPixelSettingsView {
  const current = getTenantPixelSettings(tenantId);
  const next = typeof explicitState === 'boolean' ? explicitState : !(current?.isolationEnabled ?? true);
  return upsertTenantPixelSettings({ tenantId, isolationEnabled: next });
}

export interface RecordOrderHoldInput {
  tenantId: string;
  orderId: string;
  orderNumber: string;
  value: number;
  currency?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerName?: string;
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  clientUserAgent?: string;
  eventSourceUrl?: string;
  eventTime?: string;
  pixelIdOverride?: string;
  isolationOverride?: boolean;
  delayCapiUntilOverride?: DelayCapiMilestone;
}

export function recordOrderPixelEvent(input: RecordOrderHoldInput): {
  event: ServerPixelEventRecord;
  created: boolean;
  shouldDispatchImmediately: boolean;
} {
  const db = loadPixelDb();
  const evId = buildDeterministicEventId(input.tenantId, input.orderId);
  const existing = db.events.find(
    (e) =>
      e.eventId === evId ||
      (e.tenantId === input.tenantId && e.orderId === input.orderId),
  );
  if (existing) {
    return {
      event: existing,
      created: false,
      shouldDispatchImmediately: false,
    };
  }

  const settings = getTenantPixelSettings(input.tenantId);
  const isolationEnabled =
    typeof input.isolationOverride === 'boolean'
      ? input.isolationOverride
      : (settings?.isolationEnabled ?? true);
  const delayCapiUntil: DelayCapiMilestone =
    input.delayCapiUntilOverride || settings?.delayCapiUntil || 'order_confirm';
  const pixelId = String(settings?.pixelId || input.pixelIdOverride || '').trim();
  const nowIso = new Date().toISOString();
  const eventTime = input.eventTime || nowIso;
  const initialState: PixelEngineState = isolationEnabled ? 'held' : 'queued';

  const rec: ServerPixelEventRecord = {
    id: `px_${input.orderId}`,
    tenantId: input.tenantId,
    orderId: input.orderId,
    orderNumber: input.orderNumber || input.orderId,
    eventName: 'Purchase',
    eventId: evId,
    state: initialState,
    isolationEnabled,
    delayCapiUntil,
    pixelId,
    orderValue: Math.max(0, Number(input.value || 0)),
    currency: (input.currency || 'BDT').slice(0, 8),
    ...(input.customerEmail ? { customerEmail: input.customerEmail.trim().slice(0, 160) } : {}),
    ...(input.customerPhone ? { customerPhone: input.customerPhone.trim().slice(0, 32) } : {}),
    ...(input.customerName ? { customerName: input.customerName.trim().slice(0, 128) } : {}),
    ...(input.fbp ? { fbp: input.fbp.trim().slice(0, 200) } : {}),
    ...(input.fbc ? { fbc: input.fbc.trim().slice(0, 200) } : {}),
    ...(input.clientIp ? { clientIp: input.clientIp.trim().slice(0, 64) } : {}),
    ...(input.clientUserAgent
      ? { clientUserAgent: input.clientUserAgent.trim().slice(0, 400) }
      : {}),
    ...(input.eventSourceUrl
      ? { eventSourceUrl: input.eventSourceUrl.trim().slice(0, 500) }
      : {}),
    eventTime,
    confirmedAt: isolationEnabled ? null : nowIso,
    sentAt: null,
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    lastResponse: isolationEnabled
      ? `Held by Pixel Isolate until ${delayCapiUntil === 'delivery_confirm' ? 'Delivery Confirmed' : 'Order Confirmed'}.`
      : 'Direct Pixel Mode — Queued for immediate CAPI dispatch.',
    fbtraceId: null,
    lastHttpStatus: null,
    attempts: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.events.unshift(rec);
  if (db.events.length > 5000) {
    db.events.length = 5000;
  }
  persistPixelDb();

  return {
    event: rec,
    created: true,
    shouldDispatchImmediately: !isolationEnabled,
  };
}

export async function dispatchPixelEventById(
  tenantId: string,
  eventOrOrderId: string,
  options?: {
    overridePixelId?: string;
    overrideAccessToken?: string;
    overrideTestEventCode?: string;
    seedEventIfMissing?: Partial<RecordOrderHoldInput>;
    forceManual?: boolean;
  },
): Promise<{
  dispatched: boolean;
  event: ServerPixelEventRecord | null;
  statusCode: number | null;
  fbtraceId: string | null;
  eventsReceived: number | null;
  reason: string;
}> {
  const db = loadPixelDb();
  let ev = db.events.find(
    (e) =>
      e.tenantId === tenantId &&
      (e.id === eventOrOrderId ||
        e.eventId === eventOrOrderId ||
        e.orderId === eventOrOrderId),
  );

  if (!ev && options?.seedEventIfMissing?.orderId) {
    const seeded = recordOrderPixelEvent({
      tenantId,
      orderId: options.seedEventIfMissing.orderId,
      orderNumber: options.seedEventIfMissing.orderNumber || options.seedEventIfMissing.orderId,
      value: Number(options.seedEventIfMissing.value ?? 0),
      currency: options.seedEventIfMissing.currency || 'BDT',
      customerEmail: options.seedEventIfMissing.customerEmail,
      customerPhone: options.seedEventIfMissing.customerPhone,
      customerName: options.seedEventIfMissing.customerName,
      fbp: options.seedEventIfMissing.fbp,
      fbc: options.seedEventIfMissing.fbc,
      clientIp: options.seedEventIfMissing.clientIp,
      clientUserAgent: options.seedEventIfMissing.clientUserAgent,
      eventSourceUrl: options.seedEventIfMissing.eventSourceUrl,
      eventTime: options.seedEventIfMissing.eventTime,
      pixelIdOverride: options.overridePixelId,
    });
    ev = seeded.event;
  }

  if (!ev) {
    return {
      dispatched: false,
      event: null,
      statusCode: 404,
      fbtraceId: null,
      eventsReceived: null,
      reason: 'Pixel event record not found.',
    };
  }

  if (ev.state === 'sent') {
    return {
      dispatched: true,
      event: ev,
      statusCode: ev.lastHttpStatus ?? 200,
      fbtraceId: ev.fbtraceId ?? null,
      eventsReceived: 1,
      reason: 'Already dispatched cleanly (idempotent duplicate blocked).',
    };
  }

  if (inFlightEventIds.has(ev.eventId)) {
    return {
      dispatched: false,
      event: ev,
      statusCode: 409,
      fbtraceId: null,
      eventsReceived: null,
      reason: 'Dispatch already in progress for this order.',
    };
  }

  // 7-Day Attribution Guard
  const attrCheck = isWithinAttributionWindow(ev.eventTime || ev.createdAt, 7);
  if (!attrCheck.valid) {
    const nowIso = new Date().toISOString();
    ev.state = 'permanent_failed';
    ev.lastError = attrCheck.reason || 'Blocked by 7-Day Attribution Guard.';
    ev.lastResponse = ev.lastError;
    ev.nextRetryAt = null;
    ev.updatedAt = nowIso;
    persistPixelDb();
    return {
      dispatched: false,
      event: ev,
      statusCode: 422,
      fbtraceId: null,
      eventsReceived: null,
      reason: ev.lastError,
    };
  }

  const settings = getTenantPixelSettings(tenantId);
  const pixelId = String(options?.overridePixelId || settings?.pixelId || ev.pixelId || '').trim();
  const vaultedToken = settings?.accessTokenEnc
    ? decryptServerSecret(settings.accessTokenEnc)
    : '';
  const suppliedToken = String(options?.overrideAccessToken || '').trim();
  const accessToken = vaultedToken || suppliedToken;
  const testEventCode = String(
    options?.overrideTestEventCode ?? settings?.testEventCode ?? '',
  ).trim();

  // If a legacy token was supplied from migration, securely vault it server-side immediately
  if (!vaultedToken && suppliedToken) {
    upsertTenantPixelSettings({
      tenantId,
      ...(pixelId ? { pixelId } : {}),
      accessToken: suppliedToken,
    });
  }

  // Smart Safeguard: Do not burn retries if CAPI credentials are simply unconfigured yet
  if (!pixelId || !accessToken) {
    const nowIso = new Date().toISOString();
    const missingMsg =
      'Configure Meta Pixel ID and CAPI Access Token in Pixel Isolate settings, then click Send Now.';
    ev.state = ev.state === 'suppressed' && !options?.forceManual ? 'suppressed' : 'held';
    ev.lastError = missingMsg;
    ev.lastResponse = missingMsg;
    ev.updatedAt = nowIso;
    persistPixelDb();
    return {
      dispatched: false,
      event: ev,
      statusCode: 422,
      fbtraceId: null,
      eventsReceived: null,
      reason: missingMsg,
    };
  }

  inFlightEventIds.add(ev.eventId);
  const nowStart = new Date().toISOString();
  ev.pixelId = pixelId;
  ev.confirmedAt = ev.confirmedAt || nowStart;
  ev.state = 'sending';
  ev.updatedAt = nowStart;
  persistPixelDb();

  const attemptNumber = (ev.retryCount || 0) + 1;

  try {
    const res = await sendMetaPurchase(payloadFromEventRecord(ev), {
      pixelId,
      accessToken,
      testEventCode: testEventCode || undefined,
    });
    const nowDone = new Date().toISOString();
    const attemptRec: PixelDispatchAttemptRecord = {
      attemptNumber,
      httpStatus: res.status,
      eventsReceived: res.eventsReceived,
      fbtraceId: res.fbtraceId,
      responseSummary: JSON.stringify(res.body).slice(0, 280),
      errorMessage: null,
      createdAt: nowDone,
    };
    ev.attempts = [attemptRec, ...ev.attempts].slice(0, 12);
    ev.state = 'sent';
    ev.sentAt = nowDone;
    ev.nextRetryAt = null;
    ev.lastError = null;
    ev.fbtraceId = res.fbtraceId;
    ev.lastHttpStatus = res.status;
    ev.lastResponse = `OK (${res.eventsReceived ?? 1} event) · fbtrace ${res.fbtraceId || 'verified'}`;
    ev.updatedAt = nowDone;
    persistPixelDb();

    return {
      dispatched: true,
      event: ev,
      statusCode: res.status,
      fbtraceId: res.fbtraceId,
      eventsReceived: res.eventsReceived,
      reason: ev.lastResponse,
    };
  } catch (err) {
    const metaErr =
      err instanceof MetaCapiError
        ? err
        : new MetaCapiError(err instanceof Error ? err.message : 'Meta CAPI failed', null);
    const canRetry = isRetryableMetaStatus(metaErr.status) && attemptNumber < MAX_PIXEL_RETRIES;
    const delayMs = canRetry ? nextRetryBackoffMs(attemptNumber) : null;
    const nowFail = new Date().toISOString();

    const attemptRec: PixelDispatchAttemptRecord = {
      attemptNumber,
      httpStatus: metaErr.status,
      eventsReceived: null,
      fbtraceId: metaErr.fbtraceId,
      responseSummary: JSON.stringify(metaErr.body || {}).slice(0, 280),
      errorMessage: metaErr.message.slice(0, 240),
      createdAt: nowFail,
    };
    ev.attempts = [attemptRec, ...ev.attempts].slice(0, 12);
    ev.retryCount = attemptNumber;
    ev.state = canRetry ? 'retryable_failed' : 'permanent_failed';
    ev.nextRetryAt = delayMs ? new Date(Date.now() + delayMs).toISOString() : null;
    ev.lastError = metaErr.message.slice(0, 240);
    ev.lastHttpStatus = metaErr.status;
    ev.fbtraceId = metaErr.fbtraceId;
    ev.lastResponse = `${canRetry ? 'Retry scheduled' : 'Failed'}: ${metaErr.message.slice(0, 200)}`;
    ev.updatedAt = nowFail;
    persistPixelDb();

    return {
      dispatched: false,
      event: ev,
      statusCode: metaErr.status,
      fbtraceId: metaErr.fbtraceId,
      eventsReceived: null,
      reason: metaErr.message,
    };
  } finally {
    inFlightEventIds.delete(ev.eventId);
  }
}

export async function handleOrderLifecycleMilestone(params: {
  tenantId: string;
  orderId: string;
  orderStatus: string;
  seedOrder?: Partial<RecordOrderHoldInput>;
}): Promise<{
  action: 'DISPATCHED' | 'SUPPRESSED' | 'HELD_WAITING' | 'NOOP';
  event: ServerPixelEventRecord | null;
  reason: string;
}> {
  const status = String(params.orderStatus || '').trim().toUpperCase();
  const db = loadPixelDb();
  let ev = db.events.find(
    (e) => e.tenantId === params.tenantId && e.orderId === params.orderId,
  );

  if (!ev && params.seedOrder?.orderId) {
    const seeded = recordOrderPixelEvent({
      tenantId: params.tenantId,
      orderId: params.seedOrder.orderId,
      orderNumber: params.seedOrder.orderNumber || params.seedOrder.orderId,
      value: Number(params.seedOrder.value ?? 0),
      currency: params.seedOrder.currency || 'BDT',
      customerPhone: params.seedOrder.customerPhone,
      customerName: params.seedOrder.customerName,
      customerEmail: params.seedOrder.customerEmail,
      fbp: params.seedOrder.fbp,
      fbc: params.seedOrder.fbc,
      clientIp: params.seedOrder.clientIp,
      clientUserAgent: params.seedOrder.clientUserAgent,
      eventSourceUrl: params.seedOrder.eventSourceUrl,
      eventTime: params.seedOrder.eventTime,
    });
    ev = seeded.event;
  }

  if (!ev) {
    return { action: 'NOOP', event: null, reason: 'No Pixel event registered for order.' };
  }

  // Cancel / Return auto-suppression before dispatch
  if (status === 'CANCELLED' || status === 'RETURN') {
    if (ev.state === 'sent') {
      return {
        action: 'NOOP',
        event: ev,
        reason: 'Purchase already dispatched prior to cancellation.',
      };
    }
    const nowIso = new Date().toISOString();
    ev.state = 'suppressed';
    ev.nextRetryAt = null;
    ev.lastResponse = `Auto-suppressed on ${status} — ad budget protected from fake/cancelled conversion.`;
    ev.updatedAt = nowIso;
    persistPixelDb();
    return { action: 'SUPPRESSED', event: ev, reason: ev.lastResponse };
  }

  if (ev.state === 'sent') {
    return { action: 'NOOP', event: ev, reason: 'Already dispatched.' };
  }

  const settings = getTenantPixelSettings(params.tenantId);
  const milestone: DelayCapiMilestone = settings?.delayCapiUntil ?? ev.delayCapiUntil ?? 'order_confirm';

  const reachedOrderConfirm = status === 'CONFIRMED';
  const reachedDelivery = status === 'DELIVERED';
  const shouldFire =
    (milestone === 'order_confirm' && (reachedOrderConfirm || reachedDelivery)) ||
    (milestone === 'delivery_confirm' && reachedDelivery);

  if (!shouldFire) {
    return {
      action: 'HELD_WAITING',
      event: ev,
      reason: `Holding until milestone "${milestone === 'delivery_confirm' ? 'Delivery Confirmed' : 'Order Confirmed'}".`,
    };
  }

  const nowIso = new Date().toISOString();
  ev.state = 'queued';
  ev.confirmedAt = ev.confirmedAt || nowIso;
  ev.updatedAt = nowIso;
  persistPixelDb();

  const res = await dispatchPixelEventById(params.tenantId, ev.id);
  return {
    action: res.dispatched ? 'DISPATCHED' : 'HELD_WAITING',
    event: res.event,
    reason: res.reason,
  };
}

export function listTenantPixelEvents(tenantId: string): {
  events: ServerPixelEventRecord[];
  metrics: {
    totalEvents: number;
    heldCount: number;
    queuedCount: number;
    sendingCount: number;
    sentCount: number;
    retryingCount: number;
    failedCount: number;
    suppressedCount: number;
    estimatedAdSpendSavedBdt: number;
  };
} {
  const db = loadPixelDb();
  const events = db.events
    .filter((e) => e.tenantId === tenantId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 200);

  let heldCount = 0;
  let queuedCount = 0;
  let sendingCount = 0;
  let sentCount = 0;
  let retryingCount = 0;
  let failedCount = 0;
  let suppressedCount = 0;

  for (const e of events) {
    switch (e.state) {
      case 'held':
        heldCount++;
        break;
      case 'queued':
        queuedCount++;
        break;
      case 'sending':
        sendingCount++;
        break;
      case 'sent':
        sentCount++;
        break;
      case 'retryable_failed':
        retryingCount++;
        break;
      case 'permanent_failed':
        failedCount++;
        break;
      case 'suppressed':
        suppressedCount++;
        break;
    }
  }

  return {
    events,
    metrics: {
      totalEvents: events.length,
      heldCount,
      queuedCount,
      sendingCount,
      sentCount,
      retryingCount,
      failedCount,
      suppressedCount,
      estimatedAdSpendSavedBdt: (heldCount + suppressedCount) * 120,
    },
  };
}

export async function runDuePixelRetries(): Promise<void> {
  const db = loadPixelDb();
  const nowMs = Date.now();
  const due = db.events.filter(
    (e) =>
      e.state === 'retryable_failed' &&
      e.nextRetryAt &&
      new Date(e.nextRetryAt).getTime() <= nowMs &&
      !inFlightEventIds.has(e.eventId),
  );
  for (const ev of due.slice(0, 10)) {
    ev.state = 'queued';
    ev.updatedAt = new Date().toISOString();
    persistPixelDb();
    await dispatchPixelEventById(ev.tenantId, ev.id).catch((err) => {
      console.error('[PixelRetryWorker] Failed retry dispatch:', err);
    });
  }
}

export function startPixelRetryScheduler(): void {
  if (retryLoopStarted) return;
  retryLoopStarted = true;
  const timer = setInterval(() => {
    void runDuePixelRetries().catch((err) => {
      console.error('[PixelRetryWorker] Scheduler tick error:', err);
    });
  }, 15_000);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}
