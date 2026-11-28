import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export type ApiKeyAllocationType = 'platform' | 'purchased';
export type ApiKeyStatus = 'active' | 'paused' | 'revoked' | 'exhausted';

export interface ApiKeyRecord {
  id: string;
  tenantId: string | null;
  courierName: string;
  encryptedKeyValue: string;
  keyFingerprint: string;
  keyPreview: string;
  allocationType: ApiKeyAllocationType;
  planReference: string | null;
  dailyLimit: number;
  usageCount: number;
  lastResetDate: string;
  status: ApiKeyStatus;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaskedApiKeyView {
  id: string;
  tenantId: string | null;
  courierName: string;
  keyPreview: string;
  allocationType: ApiKeyAllocationType;
  planReference: string | null;
  dailyLimit: number;
  usageCount: number;
  remainingToday: number;
  lastResetDate: string;
  status: ApiKeyStatus;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TenantQuotaLedger {
  tenantId: string;
  dailyLimit: number;
  usedToday: number;
  lastResetDate: string;
  purchasedCreditsRemaining: number;
  allowOwnApiKey: boolean;
  allocatedBy: string;
  updatedAt: string;
}

export interface CreditGrantRecord {
  id: string;
  tenantId: string;
  creditsAdded: number;
  dailyLimitSnapshot: number;
  planReference: string;
  allocationType: ApiKeyAllocationType;
  grantedBy: string;
  expiresAt: string | null;
  createdAt: string;
}

export interface TenantQuotaSummary {
  tenantId: string;
  dailyLimit: number;
  used: number;
  remaining: number;
  purchasedCreditsRemaining: number;
  allowOwnApiKey: boolean;
  lastResetDate: string;
  allocationType: ApiKeyAllocationType;
  grants: CreditGrantRecord[];
}

export interface ClaimedApiKey {
  id: string;
  tenantId: string | null;
  courierName: string;
  keyValue: string;
  usageCount: number;
  dailyLimit: number;
}

export interface ApiKeyStoreState {
  apiKeys: ApiKeyRecord[];
  tenantQuotas: Record<string, TenantQuotaLedger>;
  creditGrants: CreditGrantRecord[];
}

const DEFAULT_DAILY_TENANT_CHECK_LIMIT = 25;
let ephemeralDevEncryptionKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  const configured =
    process.env['FRAUD_KEY_ENCRYPTION_SECRET']?.trim() ||
    process.env['SESSION_SECRET']?.trim() ||
    '';
  if (configured) {
    return createHash('sha256').update(`ecomsentrix::aes256gcm::${configured}`).digest();
  }
  if (!ephemeralDevEncryptionKey) {
    ephemeralDevEncryptionKey = randomBytes(32);
  }
  return ephemeralDevEncryptionKey;
}

export function todayDhaka(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

export function maskSecretPreview(rawSecret: string): string {
  const s = String(rawSecret ?? '').trim();
  if (!s) return '';
  if (s.length <= 6) return `${s.slice(0, 1)}***${s.slice(-1)}`;
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `gcm1:${iv.toString('base64url')}:${tag.toString('base64url')}:${enc.toString('base64url')}`;
}

export function decryptSecret(payload: string): string | null {
  const raw = String(payload ?? '').trim();
  if (!raw) return null;
  if (!raw.startsWith('gcm1:')) {
    return raw;
  }
  const parts = raw.split(':');
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const enc = Buffer.from(parts[3], 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function resetDailyApiKeyUsage(state: ApiKeyStoreState): boolean {
  const today = todayDhaka();
  let changed = false;

  for (const k of state.apiKeys) {
    if (k.lastResetDate !== today) {
      k.usageCount = 0;
      k.lastResetDate = today;
      if (k.status === 'exhausted') {
        k.status = 'active';
      }
      changed = true;
    }
  }

  for (const ledger of Object.values(state.tenantQuotas)) {
    if (ledger.lastResetDate !== today) {
      ledger.usedToday = 0;
      ledger.lastResetDate = today;
      changed = true;
    }
  }

  return changed;
}

export function toMaskedApiKeyView(rec: ApiKeyRecord): MaskedApiKeyView {
  return {
    id: rec.id,
    tenantId: rec.tenantId,
    courierName: rec.courierName,
    keyPreview: rec.keyPreview,
    allocationType: rec.allocationType,
    planReference: rec.planReference,
    dailyLimit: rec.dailyLimit,
    usageCount: rec.usageCount,
    remainingToday: Math.max(0, rec.dailyLimit - rec.usageCount),
    lastResetDate: rec.lastResetDate,
    status: rec.status,
    lastError: rec.lastError ?? null,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

export function listMaskedApiKeys(
  state: ApiKeyStoreState,
  courierName?: string,
): { keys: MaskedApiKeyView[]; changed: boolean } {
  const changed = resetDailyApiKeyUsage(state);
  const filterCourier = courierName ? courierName.trim().toLowerCase() : '';
  const list = state.apiKeys
    .filter((k) => !filterCourier || k.courierName.toLowerCase() === filterCourier)
    .map(toMaskedApiKeyView);
  return { keys: list, changed };
}

export function addApiKey(
  state: ApiKeyStoreState,
  params: {
    courierName: string;
    keyValue: string;
    tenantId?: string | null;
    allocationType?: ApiKeyAllocationType;
    planReference?: string | null;
    dailyLimit?: number;
  },
): MaskedApiKeyView {
  const today = todayDhaka();
  const nowIso = new Date().toISOString();
  const rawKey = params.keyValue.trim();
  const id = `key_${Date.now()}_${randomBytes(3).toString('hex')}`;
  const fingerprint = createHash('sha256').update(rawKey).digest('hex').slice(0, 16);
  const dailyLimit = Math.max(1, Math.min(50000, Math.floor(Number(params.dailyLimit) || 50)));
  const rec: ApiKeyRecord = {
    id,
    tenantId: params.tenantId?.trim() || null,
    courierName: params.courierName.trim() || 'BD Courier',
    encryptedKeyValue: encryptSecret(rawKey),
    keyFingerprint: fingerprint,
    keyPreview: maskSecretPreview(rawKey),
    allocationType: params.allocationType === 'purchased' ? 'purchased' : 'platform',
    planReference: params.planReference?.trim() || null,
    dailyLimit,
    usageCount: 0,
    lastResetDate: today,
    status: 'active',
    lastError: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  state.apiKeys = [rec, ...state.apiKeys];
  return toMaskedApiKeyView(rec);
}

export function updateApiKey(
  state: ApiKeyStoreState,
  keyId: string,
  patch: {
    status?: ApiKeyStatus;
    dailyLimit?: number;
    tenantId?: string | null;
    allocationType?: ApiKeyAllocationType;
    planReference?: string | null;
  },
): MaskedApiKeyView | null {
  const idx = state.apiKeys.findIndex((k) => k.id === keyId);
  if (idx < 0) return null;
  const cur = state.apiKeys[idx];
  const updated: ApiKeyRecord = {
    ...cur,
    ...(patch.status && ['active', 'paused', 'revoked', 'exhausted'].includes(patch.status)
      ? { status: patch.status }
      : {}),
    ...(patch.dailyLimit !== undefined
      ? { dailyLimit: Math.max(1, Math.min(50000, Math.floor(Number(patch.dailyLimit) || cur.dailyLimit))) }
      : {}),
    ...(patch.tenantId !== undefined ? { tenantId: patch.tenantId?.trim() || null } : {}),
    ...(patch.allocationType && ['platform', 'purchased'].includes(patch.allocationType)
      ? { allocationType: patch.allocationType }
      : {}),
    ...(patch.planReference !== undefined ? { planReference: patch.planReference?.trim() || null } : {}),
    updatedAt: new Date().toISOString(),
  };
  state.apiKeys[idx] = updated;
  return toMaskedApiKeyView(updated);
}

export function revokeApiKey(state: ApiKeyStoreState, keyId: string): MaskedApiKeyView | null {
  return updateApiKey(state, keyId, { status: 'revoked' });
}

/**
 * Atomically selects and increments quota for an eligible active key:
 * - Resets usage by Asia/Dhaka date.
 * - Prefers tenant-assigned key first, then platform pool.
 * - Least-used round-robin ordering.
 */
export function claimApiKey(
  state: ApiKeyStoreState,
  courierName = 'BD Courier',
  tenantId: string | null = null,
): ClaimedApiKey | null {
  const today = todayDhaka();
  resetDailyApiKeyUsage(state);

  const normalizedCourier = courierName.trim().toLowerCase();
  const candidates = state.apiKeys
    .filter(
      (k) =>
        k.courierName.toLowerCase() === normalizedCourier &&
        (k.tenantId === tenantId || k.tenantId === null) &&
        k.status === 'active' &&
        k.usageCount < k.dailyLimit,
    )
    .sort((a, b) => {
      const aTenantMatch = tenantId && a.tenantId === tenantId ? 0 : 1;
      const bTenantMatch = tenantId && b.tenantId === tenantId ? 0 : 1;
      if (aTenantMatch !== bTenantMatch) return aTenantMatch - bTenantMatch;
      if (a.usageCount !== b.usageCount) return a.usageCount - b.usageCount;
      return a.id.localeCompare(b.id);
    });

  for (const candidate of candidates) {
    const plain = decryptSecret(candidate.encryptedKeyValue);
    if (!plain) {
      candidate.status = 'paused';
      candidate.lastError = 'Encryption secret rotated; key requires re-entry.';
      candidate.updatedAt = new Date().toISOString();
      continue;
    }
    candidate.usageCount += 1;
    candidate.lastResetDate = today;
    candidate.updatedAt = new Date().toISOString();
    return {
      id: candidate.id,
      tenantId: candidate.tenantId,
      courierName: candidate.courierName,
      keyValue: plain,
      usageCount: candidate.usageCount,
      dailyLimit: candidate.dailyLimit,
    };
  }

  return null;
}

export function releaseApiKeyQuota(state: ApiKeyStoreState, keyId: string | null | undefined): void {
  if (!keyId) return;
  const rec = state.apiKeys.find((k) => k.id === keyId);
  if (!rec) return;
  if (rec.usageCount > 0) {
    rec.usageCount -= 1;
    rec.updatedAt = new Date().toISOString();
  }
}

export function markApiKeyProviderStatus(
  state: ApiKeyStoreState,
  keyId: string,
  httpStatus: number,
  message?: string,
): void {
  const rec = state.apiKeys.find((k) => k.id === keyId);
  if (!rec) return;
  if (httpStatus === 401 || httpStatus === 403) {
    rec.status = 'paused';
    rec.lastError = message || `Authentication rejected (${httpStatus})`;
  } else if (httpStatus === 429) {
    rec.status = 'exhausted';
    rec.usageCount = rec.dailyLimit;
    rec.lastError = message || 'Provider rate limit / quota reached (429)';
  } else {
    rec.lastError = message || `Provider error (${httpStatus})`;
  }
  rec.updatedAt = new Date().toISOString();
}

export function ensureTenantQuotaLedger(
  state: ApiKeyStoreState,
  tenantId: string,
): TenantQuotaLedger {
  resetDailyApiKeyUsage(state);
  const existing = state.tenantQuotas[tenantId];
  if (existing) return existing;

  const ledger: TenantQuotaLedger = {
    tenantId,
    dailyLimit: DEFAULT_DAILY_TENANT_CHECK_LIMIT,
    usedToday: 0,
    lastResetDate: todayDhaka(),
    purchasedCreditsRemaining: 0,
    allowOwnApiKey: false,
    allocatedBy: 'platform_default',
    updatedAt: new Date().toISOString(),
  };
  state.tenantQuotas[tenantId] = ledger;
  return ledger;
}

export function claimTenantCheckQuota(
  state: ApiKeyStoreState,
  tenantId: string | null,
): { allowed: boolean; source: 'platform' | 'purchased' | 'exhausted'; remaining: number } {
  if (!tenantId) {
    return { allowed: true, source: 'platform', remaining: DEFAULT_DAILY_TENANT_CHECK_LIMIT };
  }
  const ledger = ensureTenantQuotaLedger(state, tenantId);
  if (ledger.usedToday < ledger.dailyLimit) {
    ledger.usedToday += 1;
    ledger.updatedAt = new Date().toISOString();
    return {
      allowed: true,
      source: 'platform',
      remaining: Math.max(0, ledger.dailyLimit - ledger.usedToday) + ledger.purchasedCreditsRemaining,
    };
  }
  if (ledger.purchasedCreditsRemaining > 0) {
    ledger.purchasedCreditsRemaining -= 1;
    ledger.updatedAt = new Date().toISOString();
    return {
      allowed: true,
      source: 'purchased',
      remaining: ledger.purchasedCreditsRemaining,
    };
  }
  return {
    allowed: false,
    source: 'exhausted',
    remaining: 0,
  };
}

export function setTenantDailyQuota(
  state: ApiKeyStoreState,
  tenantId: string,
  dailyLimit: number,
  allocatedBy: string,
  allowOwnApiKey?: boolean,
): TenantQuotaLedger {
  const ledger = ensureTenantQuotaLedger(state, tenantId);
  ledger.dailyLimit = Math.max(0, Math.min(100000, Math.floor(dailyLimit)));
  ledger.allocatedBy = allocatedBy;
  if (typeof allowOwnApiKey === 'boolean') {
    ledger.allowOwnApiKey = allowOwnApiKey;
  }
  ledger.updatedAt = new Date().toISOString();
  return ledger;
}

export function addTenantCredits(
  state: ApiKeyStoreState,
  params: {
    tenantId: string;
    credits: number;
    planReference: string;
    grantedBy: string;
    expiresAt?: string | null;
    allocationType?: ApiKeyAllocationType;
  },
): { ledger: TenantQuotaLedger; grant: CreditGrantRecord } {
  const ledger = ensureTenantQuotaLedger(state, params.tenantId);
  const credits = Math.max(1, Math.min(1_000_000, Math.floor(params.credits)));
  ledger.purchasedCreditsRemaining += credits;
  ledger.updatedAt = new Date().toISOString();

  const grant: CreditGrantRecord = {
    id: `cg_${Date.now()}_${randomBytes(3).toString('hex')}`,
    tenantId: params.tenantId,
    creditsAdded: credits,
    dailyLimitSnapshot: ledger.dailyLimit,
    planReference: params.planReference.trim().slice(0, 80) || 'CREDIT_PACK',
    allocationType: params.allocationType === 'platform' ? 'platform' : 'purchased',
    grantedBy: params.grantedBy,
    expiresAt: params.expiresAt || null,
    createdAt: new Date().toISOString(),
  };
  state.creditGrants = [grant, ...state.creditGrants].slice(0, 2000);
  return { ledger, grant };
}

export function getTenantUsageSummary(
  state: ApiKeyStoreState,
  tenantId: string,
): TenantQuotaSummary {
  const ledger = ensureTenantQuotaLedger(state, tenantId);
  const dailyRemaining = Math.max(0, ledger.dailyLimit - ledger.usedToday);
  const grants = state.creditGrants.filter((g) => g.tenantId === tenantId).slice(0, 25);
  return {
    tenantId,
    dailyLimit: ledger.dailyLimit,
    used: ledger.usedToday,
    remaining: dailyRemaining + ledger.purchasedCreditsRemaining,
    purchasedCreditsRemaining: ledger.purchasedCreditsRemaining,
    allowOwnApiKey: ledger.allowOwnApiKey,
    lastResetDate: ledger.lastResetDate,
    allocationType: ledger.purchasedCreditsRemaining > 0 ? 'purchased' : 'platform',
    grants,
  };
}
