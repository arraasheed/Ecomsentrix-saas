import { randomBytes } from 'node:crypto';
import {
  claimApiKey,
  consumeTenantCheckQuota,
  handleApiKeyProviderError,
  hasConfiguredApiKeyForCourier,
  releaseApiKeyQuota,
} from './courier-api-manager';
import {
  appendAuditLog,
  FRAUD_HASH_SALT,
  loadFraudDb,
  persistFraudDb,
} from './db';
import {
  consolidateProviderRows,
  evaluateRiskAndDecision,
  hashSignalIdentifier,
  isValidBdPhone,
  maskPhoneDisplay,
  normalizeBdPhoneCanonical,
  normalizeCourierName,
  sha256Hex,
} from './risk-signals';
import type {
  CourierStatRow,
  FraudCheckEventRecord,
  FraudDecision,
  FraudProfileRecord,
  ProviderOutcome,
  ProviderRunStatus,
  SignalGraphEdgeRecord,
} from './types';

const FRESH_CACHE_TTL_MS = 15 * 60_000; // 15 min fresh central profile window
const HARD_PROVIDER_DEADLINE_MS = 5000; // Hard 5s total deadline on cache miss
const CIRCUIT_BREAKER_THRESHOLD = 4;
const CIRCUIT_BREAKER_COOLDOWN_MS = 60_000;

interface CircuitBreakerState {
  failures: number;
  openUntil: number;
}

const providerCircuits = new Map<string, CircuitBreakerState>();
const inFlightPhoneLookups = new Map<string, Promise<LiveCheckComputation>>();

interface LiveCheckComputation {
  canonicalPhone: string;
  phoneHash: string;
  maskedPhone: string;
  fromCache: boolean;
  totalOrders: number;
  totalDelivery: number;
  totalCancel: number;
  successRate: number;
  riskScore: number;
  confidence: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  decision: FraudDecision;
  dataStatus: 'verified' | 'cached' | 'unverified' | 'degraded';
  categories: FraudProfileRecord['categories'];
  reasons: string[];
  courierSummary: CourierStatRow[];
  providerStatuses: Omit<ProviderOutcome, 'rows'>[];
  latencyMs: number;
}

function isCircuitOpen(providerName: string): boolean {
  const st = providerCircuits.get(providerName);
  if (!st) return false;
  if (st.openUntil > Date.now()) return true;
  if (st.openUntil > 0) {
    providerCircuits.set(providerName, { failures: 0, openUntil: 0 });
  }
  return false;
}

function recordProviderHealth(providerName: string, status: ProviderRunStatus): void {
  if (status === 'success' || status === 'empty') {
    providerCircuits.set(providerName, { failures: 0, openUntil: 0 });
    return;
  }
  if (['timeout', 'blocked', 'schema_changed', 'error'].includes(status)) {
    const prev = providerCircuits.get(providerName) ?? { failures: 0, openUntil: 0 };
    const failures = prev.failures + 1;
    providerCircuits.set(providerName, {
      failures,
      openUntil: failures >= CIRCUIT_BREAKER_THRESHOLD ? Date.now() + CIRCUIT_BREAKER_COOLDOWN_MS : 0,
    });
  }
}

async function fetchWithDeadline(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Provider 1: Official BD Courier API using atomic key rotation */
async function queryBdCourierProvider(
  phone: string,
  tenantId: string | null,
): Promise<ProviderOutcome> {
  const provider = 'BD Courier API';
  const started = Date.now();
  if (isCircuitOpen(provider)) {
    return { provider, status: 'blocked', latencyMs: 1, rowCount: 0, rows: [], note: 'Circuit breaker open' };
  }

  const claimed = claimApiKey(['BD Courier', 'BDCourier'], tenantId);
  if (!claimed) {
    const hasConfigured = hasConfiguredApiKeyForCourier(['BD Courier', 'BDCourier'], tenantId);
    return {
      provider,
      status: hasConfigured ? 'provider_quota_exhausted' : 'awaiting_token',
      latencyMs: Date.now() - started,
      rowCount: 0,
      rows: [],
      note: hasConfigured
        ? 'BD Courier daily key quota exhausted'
        : 'Auto-standby (activates automatically when BD Courier token is added)',
    };
  }

  try {
    const resp = await fetchWithDeadline(
      'https://api.bdcourier.com/courier-check',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${claimed.keyValue}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone }),
      },
      3800,
    );

    if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
      handleApiKeyProviderError(claimed.id, resp.status, resp.statusText);
      const st: ProviderRunStatus = resp.status === 429 ? 'provider_quota_exhausted' : 'blocked';
      recordProviderHealth(provider, st);
      return {
        provider,
        status: st,
        latencyMs: Date.now() - started,
        rowCount: 0,
        rows: [],
        note: `HTTP ${resp.status}`,
      };
    }

    if (!resp.ok) {
      releaseApiKeyQuota(claimed.id);
      recordProviderHealth(provider, 'error');
      return {
        provider,
        status: 'error',
        latencyMs: Date.now() - started,
        rowCount: 0,
        rows: [],
        note: `HTTP ${resp.status}`,
      };
    }

    const body = (await resp.json()) as { status?: string; data?: Record<string, Record<string, unknown>> };
    const rows: CourierStatRow[] = [];
    if (body?.data && typeof body.data === 'object') {
      for (const [k, stat] of Object.entries(body.data)) {
        if (k === 'summary' || !stat || typeof stat !== 'object') continue;
        const orders = Number(stat['total_parcel'] ?? 0) || 0;
        const delivery = Number(stat['success_parcel'] ?? 0) || 0;
        const cancel = Number(stat['cancelled_parcel'] ?? 0) || 0;
        const canonical = normalizeCourierName(String(stat['name'] || k));
        if (orders > 0 || delivery > 0 || cancel > 0) {
          rows.push({
            courier: canonical,
            canonicalCourier: canonical,
            orders,
            delivery,
            cancel,
            successRate: orders > 0 ? Math.round((delivery / orders) * 100) : 0,
            source: provider,
          });
        }
      }
    }
    const status: ProviderRunStatus = rows.length > 0 ? 'success' : 'empty';
    recordProviderHealth(provider, status);
    return { provider, status, latencyMs: Date.now() - started, rowCount: rows.length, rows };
  } catch (err) {
    releaseApiKeyQuota(claimed.id);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const st: ProviderRunStatus = isAbort ? 'timeout' : 'error';
    recordProviderHealth(provider, st);
    return {
      provider,
      status: st,
      latencyMs: Date.now() - started,
      rowCount: 0,
      rows: [],
      note: err instanceof Error ? err.message : 'Request failed',
    };
  }
}

/** Provider 2: Steadfast / Packzy Official Portal API using atomic key rotation or tenant key */
async function queryPackzySteadfastProvider(
  phone: string,
  tenantId: string | null,
): Promise<ProviderOutcome> {
  const provider = 'Steadfast Packzy';
  const started = Date.now();
  if (isCircuitOpen(provider)) {
    return { provider, status: 'blocked', latencyMs: 1, rowCount: 0, rows: [], note: 'Circuit breaker open' };
  }

  const claimed = claimApiKey(['Steadfast Packzy', 'Steadfast', 'Packzy'], tenantId);
  if (!claimed) {
    const hasConfigured = hasConfiguredApiKeyForCourier(['Steadfast Packzy', 'Steadfast', 'Packzy'], tenantId);
    return {
      provider,
      status: hasConfigured ? 'provider_quota_exhausted' : 'awaiting_token',
      latencyMs: Date.now() - started,
      rowCount: 0,
      rows: [],
      note: hasConfigured
        ? 'Steadfast Packzy daily key quota exhausted'
        : 'Auto-standby (activates automatically when Steadfast/Packzy token is added)',
    };
  }

  try {
    const resp = await fetchWithDeadline(
      'https://portal.packzy.com/api/v1/fraud_check',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${claimed.keyValue}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone }),
      },
      3800,
    );

    if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
      handleApiKeyProviderError(claimed.id, resp.status, resp.statusText);
      const st: ProviderRunStatus = resp.status === 429 ? 'provider_quota_exhausted' : 'blocked';
      recordProviderHealth(provider, st);
      return { provider, status: st, latencyMs: Date.now() - started, rowCount: 0, rows: [] };
    }

    if (!resp.ok) {
      releaseApiKeyQuota(claimed.id);
      recordProviderHealth(provider, 'error');
      return { provider, status: 'error', latencyMs: Date.now() - started, rowCount: 0, rows: [] };
    }

    const data = (await resp.json()) as Record<string, unknown>;
    const orders = Number(data['total_parcels'] ?? data['total'] ?? 0) || 0;
    const delivery = Number(data['total_delivered'] ?? data['delivered'] ?? 0) || 0;
    const cancel = Number(data['total_cancel'] ?? data['cancelled'] ?? 0) || 0;
    const rows: CourierStatRow[] =
      orders > 0
        ? [
            {
              courier: 'Steadfast',
              canonicalCourier: 'Steadfast',
              orders,
              delivery,
              cancel,
              successRate: Math.round((delivery / orders) * 100),
              source: provider,
            },
          ]
        : [];
    const st: ProviderRunStatus = rows.length > 0 ? 'success' : 'empty';
    recordProviderHealth(provider, st);
    return { provider, status: st, latencyMs: Date.now() - started, rowCount: rows.length, rows };
  } catch (err) {
    releaseApiKeyQuota(claimed.id);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const st: ProviderRunStatus = isAbort ? 'timeout' : 'error';
    recordProviderHealth(provider, st);
    return { provider, status: st, latencyMs: Date.now() - started, rowCount: 0, rows: [] };
  }
}

/** Provider 3 & 4: Controlled HTTP/HTML table parsers (strict timeouts, isolated no-browser-pool fallback) */
function parseHtmlTableRows(html: string, source: string): CourierStatRow[] | 'schema_changed' {
  if (!html || typeof html !== 'string') return 'schema_changed';
  const tbodyMatch = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!tbodyMatch) {
    if (html.toLowerCase().includes('cloudflare') || html.toLowerCase().includes('captcha')) {
      return 'schema_changed';
    }
    return [];
  }

  const rows: CourierStatRow[] = [];
  const trMatches = tbodyMatch[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const tr of trMatches) {
    const cells = Array.from(tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
      m[1].replace(/<[^>]+>/g, '').trim(),
    );
    if (cells.length < 4) continue;
    const canonical = normalizeCourierName(cells[0]);
    const orders = parseInt(cells[1].replace(/\D/g, ''), 10) || 0;
    const delivery = parseInt(cells[2].replace(/\D/g, ''), 10) || 0;
    const cancel = parseInt(cells[3].replace(/\D/g, ''), 10) || 0;
    if (orders > 0 || delivery > 0 || cancel > 0) {
      rows.push({
        courier: canonical,
        canonicalCourier: canonical,
        orders,
        delivery,
        cancel,
        successRate: orders > 0 ? Math.round((delivery / orders) * 100) : 0,
        source,
      });
    }
  }
  return rows;
}

async function queryPublicCheckerHttp(
  provider: string,
  url: string,
  phone: string,
): Promise<ProviderOutcome> {
  const started = Date.now();
  if (isCircuitOpen(provider)) {
    return { provider, status: 'blocked', latencyMs: 1, rowCount: 0, rows: [], note: 'Circuit breaker open' };
  }
  try {
    const resp = await fetchWithDeadline(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'EcomSentrix-Shield/2.0 (+server-verification)',
        },
        body: new URLSearchParams({ phone, mobile: phone }).toString(),
      },
      3800,
    );
    if (resp.status === 403 || resp.status === 429) {
      recordProviderHealth(provider, 'blocked');
      return { provider, status: 'blocked', latencyMs: Date.now() - started, rowCount: 0, rows: [], note: `HTTP ${resp.status}` };
    }
    if (!resp.ok) {
      recordProviderHealth(provider, 'error');
      return { provider, status: 'error', latencyMs: Date.now() - started, rowCount: 0, rows: [], note: `HTTP ${resp.status}` };
    }
    const text = await resp.text();
    const parsed = parseHtmlTableRows(text, provider);
    if (parsed === 'schema_changed') {
      recordProviderHealth(provider, 'schema_changed');
      return { provider, status: 'schema_changed', latencyMs: Date.now() - started, rowCount: 0, rows: [], note: 'HTML table selector changed or challenge' };
    }
    const st: ProviderRunStatus = parsed.length > 0 ? 'success' : 'empty';
    recordProviderHealth(provider, st);
    return { provider, status: st, latencyMs: Date.now() - started, rowCount: parsed.length, rows: parsed };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const st: ProviderRunStatus = isAbort ? 'timeout' : 'error';
    recordProviderHealth(provider, st);
    return {
      provider,
      status: st,
      latencyMs: Date.now() - started,
      rowCount: 0,
      rows: [],
      note: err instanceof Error ? err.message : 'Fetch error',
    };
  }
}

async function runFourProvidersWithDeadline(
  phone: string,
  tenantId: string | null,
): Promise<ProviderOutcome[]> {
  const providerNames = ['BD Courier API', 'Steadfast Packzy', 'EliteMart Checker', 'FraudChecker.link'];
  const providerPromises: Promise<ProviderOutcome>[] = [
    queryBdCourierProvider(phone, tenantId),
    queryPackzySteadfastProvider(phone, tenantId),
    queryPublicCheckerHttp('EliteMart Checker', 'https://elitemart.com.bd/fraud-check-2', phone),
    queryPublicCheckerHttp('FraudChecker.link', 'https://fraudchecker.link/free-fraud-checker-bd/', phone),
  ];

  // Race all 4 parallel calls against hard 5-second total deadline while preserving settled statuses
  let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
  const deadlinePromise = new Promise<'DEADLINE'>((resolve) => {
    deadlineTimer = setTimeout(() => resolve('DEADLINE'), HARD_PROVIDER_DEADLINE_MS);
  });

  const settledSlots: (ProviderOutcome | null)[] = providerPromises.map(() => null);
  const allWrapped = Promise.allSettled(
    providerPromises.map((p, idx) =>
      p.then((out) => {
        settledSlots[idx] = out;
        return out;
      }),
    ),
  );

  await Promise.race([allWrapped, deadlinePromise]);
  if (deadlineTimer) clearTimeout(deadlineTimer);

  return settledSlots.map((slot, idx) =>
    slot ?? {
      provider: providerNames[idx],
      status: 'timeout',
      latencyMs: HARD_PROVIDER_DEADLINE_MS,
      rowCount: 0,
      rows: [],
      note: 'Hard 5s deadline exceeded',
    },
  );
}

function recordSignalGraphEdges(params: {
  tenantId: string;
  profileId: string;
  phoneHash: string;
  emailHash?: string | null;
  ipHash?: string | null;
  deviceProviderId?: string | null;
  browserSignalId?: string | null;
  decision: FraudDecision;
}): void {
  const db = loadFraudDb();
  const nowIso = new Date().toISOString();
  const outcome: SignalGraphEdgeRecord['outcome'] =
    params.decision === 'block' ? 'blocked' : params.decision === 'review' ? 'review' : 'clean';

  const edgesToUpsert: {
    signalType: SignalGraphEdgeRecord['signalType'];
    signalHash: string;
    confidence: number;
    source: string;
  }[] = [{ signalType: 'phone_hash', signalHash: params.phoneHash, confidence: 1.0, source: 'first_party_phone' }];

  if (params.emailHash) {
    edgesToUpsert.push({ signalType: 'email_hash', signalHash: params.emailHash, confidence: 0.9, source: 'first_party_email' });
  }
  if (params.ipHash) {
    edgesToUpsert.push({ signalType: 'ip_hash', signalHash: params.ipHash, confidence: 0.55, source: 'network_ip' });
  }
  if (params.deviceProviderId) {
    edgesToUpsert.push({ signalType: 'device_provider_id', signalHash: sha256Hex(params.deviceProviderId).slice(0, 32), confidence: 0.72, source: 'first_party_device' });
  }
  if (params.browserSignalId) {
    edgesToUpsert.push({ signalType: 'browser_signal_id', signalHash: sha256Hex(params.browserSignalId).slice(0, 32), confidence: 0.52, source: 'probabilistic_browser' });
  }

  for (const edge of edgesToUpsert) {
    const existing = db.signalEdges.find(
      (e) =>
        e.tenantId === params.tenantId &&
        e.signalType === edge.signalType &&
        e.signalHash === edge.signalHash,
    );
    if (existing) {
      existing.lastSeenAt = nowIso;
      existing.outcome = outcome;
      existing.customerProfileId = params.profileId;
    } else {
      db.signalEdges.unshift({
        id: `edg_${Date.now()}_${randomBytes(3).toString('hex')}`,
        signalType: edge.signalType,
        signalHash: edge.signalHash,
        tenantId: params.tenantId,
        customerProfileId: params.profileId,
        outcome,
        confidence: edge.confidence,
        source: edge.source,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
      });
    }
  }
  if (db.signalEdges.length > 5000) {
    db.signalEdges = db.signalEdges.slice(0, 5000);
  }
}

export async function runFraudCheckEngine(params: {
  rawPhone: string;
  tenantId: string;
  actorUid: string | null;
  orderRef?: string | null;
  mode: 'admin' | 'checkout';
  checkType?: 'manual' | 'checkout' | 'order_confirm';
  email?: string | null;
  ipHash?: string | null;
  deviceProviderId?: string | null;
  browserSignalId?: string | null;
  vpnProxy?: 'detected' | 'clean' | 'unknown';
  bot?: 'detected' | 'clean' | 'unknown';
  incognito?: boolean;
  privacyBrowser?: boolean;
  forceRefresh?: boolean;
}): Promise<{
  ok: true;
  result: LiveCheckComputation;
  quotaExceeded?: false;
} | {
  ok: false;
  error: string;
  statusCode: number;
  quotaExceeded?: boolean;
}> {
  const canonicalPhone = normalizeBdPhoneCanonical(params.rawPhone);
  if (!isValidBdPhone(canonicalPhone)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid Bangladesh mobile number. Expected 11 digits (e.g. 017XXXXXXXX).',
    };
  }

  const startedAt = Date.now();
  const phoneHash = hashSignalIdentifier('PHONE', canonicalPhone, FRAUD_HASH_SALT);
  const emailHash = params.email?.trim()
    ? hashSignalIdentifier('EMAIL', params.email.trim(), FRAUD_HASH_SALT)
    : null;
  const maskedPhone = maskPhoneDisplay(canonicalPhone);

  // Enforce tenant check_quota ledger on store-scoped lookups
  const quotaCheck = consumeTenantCheckQuota(
    params.tenantId,
    `${params.tenantId}:${phoneHash}:${params.mode}`,
  );
  if (!quotaCheck.allowed) {
    return {
      ok: false,
      statusCode: 429,
      quotaExceeded: true,
      error: 'Daily fraud check quota exhausted for this store. Request extra credits from Super Admin.',
    };
  }

  const db = loadFraudDb();
  const existingProfile = db.profiles.find((p) => p.phoneHash === phoneHash);
  const crossStoreEdges = db.signalEdges.filter(
    (e) =>
      e.signalHash === phoneHash ||
      (params.deviceProviderId && e.signalHash === sha256Hex(params.deviceProviderId).slice(0, 32)),
  );

  // 1. Check central DB cache first (fast <50ms return when fresh & not forced)
  const isFresh =
    existingProfile &&
    !params.forceRefresh &&
    Date.now() - Date.parse(existingProfile.lastCheckedAt) < FRESH_CACHE_TTL_MS &&
    existingProfile.dataStatus !== 'unverified';

  if (isFresh && existingProfile) {
    const decision = existingProfile.manualDecision ?? existingProfile.decision;
    const cachedResult: LiveCheckComputation = {
      canonicalPhone,
      phoneHash,
      maskedPhone,
      fromCache: true,
      totalOrders: existingProfile.totalOrders,
      totalDelivery: existingProfile.totalDelivery,
      totalCancel: existingProfile.totalCancel,
      successRate: existingProfile.successRate,
      riskScore: existingProfile.riskScore,
      confidence: existingProfile.confidence,
      riskLevel: existingProfile.riskLevel,
      decision,
      dataStatus: 'cached',
      categories: existingProfile.categories,
      reasons: existingProfile.reasons,
      courierSummary: existingProfile.courierSummary,
      providerStatuses: existingProfile.lastProviders,
      latencyMs: Math.max(12, Date.now() - startedAt),
    };

    recordSignalGraphEdges({
      tenantId: params.tenantId,
      profileId: existingProfile.id,
      phoneHash,
      emailHash,
      ipHash: params.ipHash,
      deviceProviderId: params.deviceProviderId,
      browserSignalId: params.browserSignalId,
      decision,
    });

    const evt: FraudCheckEventRecord = {
      id: `evt_${Date.now()}_${randomBytes(3).toString('hex')}`,
      tenantId: params.tenantId,
      actorUid: params.actorUid,
      orderRef: params.orderRef ?? null,
      phoneHash,
      maskedPhone,
      mode: params.mode,
      checkType: params.checkType ?? (params.mode === 'checkout' ? 'checkout' : 'manual'),
      riskScore: cachedResult.riskScore,
      confidence: cachedResult.confidence,
      decision: cachedResult.decision,
      dataStatus: cachedResult.dataStatus,
      categories: cachedResult.categories,
      reasons: cachedResult.reasons,
      totalOrders: cachedResult.totalOrders,
      totalDelivery: cachedResult.totalDelivery,
      totalCancel: cachedResult.totalCancel,
      successRate: cachedResult.successRate,
      courierSummary: cachedResult.courierSummary,
      providerStatuses: cachedResult.providerStatuses,
      latencyMs: cachedResult.latencyMs,
      createdAt: new Date().toISOString(),
    };
    db.events.unshift(evt);
    persistFraudDb();
    return { ok: true, result: cachedResult };
  }

  // 2. Per-phone single-flight coalescing on cache miss
  let pending = inFlightPhoneLookups.get(phoneHash);
  if (!pending) {
    pending = (async (): Promise<LiveCheckComputation> => {
      const outcomes = await runFourProvidersWithDeadline(canonicalPhone, params.tenantId);
      const consolidated = consolidateProviderRows(outcomes);
      const evaluated = evaluateRiskAndDecision({
        consolidated,
        outcomes,
        signalInput: {
          phoneHash,
          emailHash,
          ipHash: params.ipHash,
          deviceProviderId: params.deviceProviderId,
          browserSignalId: params.browserSignalId,
          vpnProxy: params.vpnProxy,
          bot: params.bot,
          incognito: params.incognito,
          privacyBrowser: params.privacyBrowser,
          crossStoreEdges,
        },
        fromCache: false,
      });

      const nowIso = new Date().toISOString();
      const providerStatuses = outcomes.map((o) => ({
        provider: o.provider,
        status: o.status,
        latencyMs: o.latencyMs,
        rowCount: o.rowCount,
        ...(o.note ? { note: o.note } : {}),
      }));

      // Upsert into central fraud_profiles table (preserving all checked customers including clean ones)
      let profile = db.profiles.find((p) => p.phoneHash === phoneHash);
      const profileId = profile?.id ?? `prof_${phoneHash.slice(0, 12)}`;
      if (!profile) {
        profile = {
          id: profileId,
          phone: canonicalPhone,
          phoneHash,
          maskedPhone,
          totalOrders: consolidated.totalOrders,
          totalDelivery: consolidated.totalDelivery,
          totalCancel: consolidated.totalCancel,
          successRate: consolidated.successRate,
          riskScore: evaluated.riskScore,
          confidence: evaluated.confidence,
          riskLevel: evaluated.riskLevel,
          decision: evaluated.decision,
          manualDecision: null,
          manualDecisionNote: null,
          manualDecisionBy: null,
          manualDecisionAt: null,
          dataStatus: evaluated.dataStatus,
          categories: evaluated.categories,
          reasons: evaluated.reasons,
          courierSummary: consolidated.courierSummary,
          lastProviders: providerStatuses,
          lastCheckedAt: nowIso,
          updatedAt: nowIso,
        };
        db.profiles.unshift(profile);
      } else {
        profile.totalOrders = consolidated.totalOrders;
        profile.totalDelivery = consolidated.totalDelivery;
        profile.totalCancel = consolidated.totalCancel;
        profile.successRate = consolidated.successRate;
        profile.riskScore = evaluated.riskScore;
        profile.confidence = evaluated.confidence;
        profile.riskLevel = evaluated.riskLevel;
        profile.decision = evaluated.decision;
        profile.dataStatus = evaluated.dataStatus;
        profile.categories = evaluated.categories;
        profile.reasons = evaluated.reasons;
        profile.courierSummary = consolidated.courierSummary;
        profile.lastProviders = providerStatuses;
        profile.lastCheckedAt = nowIso;
        profile.updatedAt = nowIso;
      }

      const finalDecision = profile.manualDecision ?? evaluated.decision;

      recordSignalGraphEdges({
        tenantId: params.tenantId,
        profileId,
        phoneHash,
        emailHash,
        ipHash: params.ipHash,
        deviceProviderId: params.deviceProviderId,
        browserSignalId: params.browserSignalId,
        decision: finalDecision,
      });

      persistFraudDb();

      return {
        canonicalPhone,
        phoneHash,
        maskedPhone,
        fromCache: false,
        totalOrders: consolidated.totalOrders,
        totalDelivery: consolidated.totalDelivery,
        totalCancel: consolidated.totalCancel,
        successRate: consolidated.successRate,
        riskScore: evaluated.riskScore,
        confidence: evaluated.confidence,
        riskLevel: evaluated.riskLevel,
        decision: finalDecision,
        dataStatus: evaluated.dataStatus,
        categories: evaluated.categories,
        reasons: evaluated.reasons,
        courierSummary: consolidated.courierSummary,
        providerStatuses,
        latencyMs: Math.max(45, Date.now() - startedAt),
      };
    })().finally(() => {
      inFlightPhoneLookups.delete(phoneHash);
    });

    inFlightPhoneLookups.set(phoneHash, pending);
  }

  const computed = await pending;
  const eventRec: FraudCheckEventRecord = {
    id: `evt_${Date.now()}_${randomBytes(3).toString('hex')}`,
    tenantId: params.tenantId,
    actorUid: params.actorUid,
    orderRef: params.orderRef ?? null,
    phoneHash,
    maskedPhone,
    mode: params.mode,
    checkType: params.checkType ?? (params.mode === 'checkout' ? 'checkout' : 'manual'),
    riskScore: computed.riskScore,
    confidence: computed.confidence,
    decision: computed.decision,
    dataStatus: computed.dataStatus,
    categories: computed.categories,
    reasons: computed.reasons,
    totalOrders: computed.totalOrders,
    totalDelivery: computed.totalDelivery,
    totalCancel: computed.totalCancel,
    successRate: computed.successRate,
    courierSummary: computed.courierSummary,
    providerStatuses: computed.providerStatuses,
    latencyMs: computed.latencyMs,
    createdAt: new Date().toISOString(),
  };
  db.events.unshift(eventRec);
  persistFraudDb();

  return { ok: true, result: computed };
}

export function applyManualFraudDecision(params: {
  rawPhone: string;
  tenantId: string;
  decision: FraudDecision;
  note?: string;
  actorUid: string;
  isSuperAdmin: boolean;
}): { ok: true; maskedPhone: string; decision: FraudDecision; updatedAt: string } | { ok: false; error: string; statusCode: number } {
  const canonical = normalizeBdPhoneCanonical(params.rawPhone);
  if (!isValidBdPhone(canonical)) {
    return { ok: false, statusCode: 400, error: 'Valid 11-digit BD mobile number required.' };
  }
  const db = loadFraudDb();
  const phoneHash = hashSignalIdentifier('PHONE', canonical, FRAUD_HASH_SALT);
  const nowIso = new Date().toISOString();

  let profile = db.profiles.find((p) => p.phoneHash === phoneHash);
  if (!profile) {
    profile = {
      id: `prof_${phoneHash.slice(0, 12)}`,
      phone: canonical,
      phoneHash,
      maskedPhone: maskPhoneDisplay(canonical),
      totalOrders: 0,
      totalDelivery: 0,
      totalCancel: 0,
      successRate: 0,
      riskScore: params.decision === 'block' ? 88 : params.decision === 'review' ? 58 : 18,
      confidence: 0.75,
      riskLevel: params.decision === 'block' ? 'HIGH' : params.decision === 'review' ? 'MEDIUM' : 'LOW',
      decision: params.decision,
      manualDecision: params.decision,
      manualDecisionNote: params.note?.trim().slice(0, 300) || null,
      manualDecisionBy: params.actorUid,
      manualDecisionAt: nowIso,
      dataStatus: 'verified',
      categories: ['phone_risk'],
      reasons: [`manual_override_${params.decision}`],
      courierSummary: [],
      lastProviders: [],
      lastCheckedAt: nowIso,
      updatedAt: nowIso,
    };
    db.profiles.unshift(profile);
  } else {
    profile.manualDecision = params.decision;
    profile.decision = params.decision;
    profile.manualDecisionNote = params.note?.trim().slice(0, 300) || null;
    profile.manualDecisionBy = params.actorUid;
    profile.manualDecisionAt = nowIso;
    profile.updatedAt = nowIso;
  }

  appendAuditLog({
    tenantId: params.tenantId,
    actorUid: params.actorUid,
    actorRole: params.isSuperAdmin ? 'super_admin' : 'store_admin',
    action: 'FRAUD_MANUAL_DECISION',
    targetId: profile.id,
    summary: `Decision=${params.decision} for ${profile.maskedPhone}${params.note ? ` (${params.note.slice(0, 80)})` : ''}`,
  });
  persistFraudDb();

  return {
    ok: true,
    maskedPhone: profile.maskedPhone,
    decision: params.decision,
    updatedAt: nowIso,
  };
}
