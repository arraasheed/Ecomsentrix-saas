import { randomBytes } from 'node:crypto';
import {
  appendAuditLog,
  decryptServerSecret,
  encryptServerSecret,
  loadFraudDb,
  maskSecretPreview,
  persistFraudDb,
  todayDhakaDate,
} from './db';
import type {
  ApiKeyRecord,
  CreditAllocationRecord,
  TenantQuotaRecord,
  VerificationStatusLabel,
} from './types';

export interface ClaimedApiKey {
  id: string;
  courierName: string;
  keyValue: string;
  usageCount: number;
  dailyLimit: number;
  allocationType: 'platform' | 'purchased';
}

export interface MaskedApiKeyView {
  id: string;
  tenantId: string | null;
  courierName: string;
  maskedPreview: string;
  allocationType: 'platform' | 'purchased';
  planReference: string | null;
  dailyLimit: number;
  usageCount: number;
  remainingToday: number;
  lastResetDate: string;
  status: 'active' | 'paused' | 'revoked';
  failureCount: number;
  lastError: string | null;
  createdAt: string;
}

export interface TenantQuotaSummary {
  tenantId: string;
  dailyLimit: number;
  used: number;
  remaining: number;
  purchasedCreditsRemaining: number;
  allowTenantPurchasedKeys: boolean;
  resetDateDhaka: string;
}

/**
 * Resets all API key daily usage counters whenever the Asia/Dhaka date rolls over.
 */
export function resetDailyKeyUsageIfNeeded(): string {
  const db = loadFraudDb();
  const today = todayDhakaDate();
  let changed = false;
  for (const key of db.apiKeys) {
    if (key.lastResetDate !== today) {
      key.usageCount = 0;
      key.lastResetDate = today;
      changed = true;
    }
  }
  if (changed) {
    persistFraudDb();
  }
  return today;
}

function matchesCourierAlias(recordName: string, queryOrAliases: string | string[]): boolean {
  const norm = recordName.toLowerCase().trim();
  const list = Array.isArray(queryOrAliases) ? queryOrAliases : [queryOrAliases];
  return list.some((a) => {
    const t = a.toLowerCase().trim();
    return norm === t || norm.includes(t) || t.includes(norm);
  });
}

export function hasConfiguredApiKeyForCourier(
  courierAliases: string | string[],
  tenantId: string | null = null,
): boolean {
  const db = loadFraudDb();
  return db.apiKeys.some(
    (k) =>
      matchesCourierAlias(k.courierName, courierAliases) &&
      (k.tenantId === tenantId || k.tenantId === null) &&
      k.status === 'active',
  );
}

/**
 * Atomically selects & claims one active API key for the requested courier:
 * 1. Prefer keys allocated specifically to the tenant; fall back to platform pool (`tenantId === null`).
 * 2. Round-robin / least-used order (`usageCount ASC`) for fair concurrency distribution.
 * 3. Single synchronous atomic increment inside the claim loop so concurrent async callers never double-claim the last slot.
 */
export function claimApiKey(
  courierName: string | string[] = 'BD Courier',
  tenantId: string | null = null,
): ClaimedApiKey | null {
  const today = resetDailyKeyUsageIfNeeded();
  const db = loadFraudDb();

  const candidates = db.apiKeys
    .filter(
      (k) =>
        matchesCourierAlias(k.courierName, courierName) &&
        (k.tenantId === tenantId || k.tenantId === null) &&
        k.status === 'active' &&
        k.usageCount < k.dailyLimit,
    )
    .sort((a, b) => {
      // Tenant-allocated keys first, then least-used
      const aTenantRank = a.tenantId && a.tenantId === tenantId ? 0 : 1;
      const bTenantRank = b.tenantId && b.tenantId === tenantId ? 0 : 1;
      if (aTenantRank !== bTenantRank) return aTenantRank - bTenantRank;
      if (a.usageCount !== b.usageCount) return a.usageCount - b.usageCount;
      return a.id.localeCompare(b.id);
    });

  for (const candidate of candidates) {
    if (candidate.status !== 'active' || candidate.usageCount >= candidate.dailyLimit) continue;
    const plain = decryptServerSecret(candidate.encryptedKey);
    if (!plain) {
      candidate.status = 'paused';
      candidate.lastError = 'Decryption failed — re-enter key';
      persistFraudDb();
      continue;
    }
    candidate.usageCount += 1;
    candidate.lastResetDate = today;
    candidate.updatedAt = new Date().toISOString();
    persistFraudDb();
    return {
      id: candidate.id,
      courierName: candidate.courierName,
      keyValue: plain,
      usageCount: candidate.usageCount,
      dailyLimit: candidate.dailyLimit,
      allocationType: candidate.allocationType,
    };
  }
  return null;
}

export function releaseApiKeyQuota(keyId: string): void {
  const db = loadFraudDb();
  const rec = db.apiKeys.find((k) => k.id === keyId);
  if (!rec) return;
  if (rec.usageCount > 0) {
    rec.usageCount -= 1;
    rec.updatedAt = new Date().toISOString();
    persistFraudDb();
  }
}

export function handleApiKeyProviderError(keyId: string, httpStatus: number, message: string): void {
  const db = loadFraudDb();
  const rec = db.apiKeys.find((k) => k.id === keyId);
  if (!rec) return;
  rec.failureCount += 1;
  rec.lastError = `HTTP ${httpStatus}: ${message}`.slice(0, 180);
  rec.updatedAt = new Date().toISOString();
  if (httpStatus === 401 || httpStatus === 403) {
    rec.status = 'paused';
  } else if (httpStatus === 429) {
    // Exhaust remaining quota for today on 429 so rotation immediately uses next key
    rec.usageCount = rec.dailyLimit;
  }
  appendAuditLog({
    tenantId: rec.tenantId,
    actorUid: 'system',
    actorRole: 'system',
    action: 'API_KEY_PROVIDER_ERROR',
    targetId: rec.id,
    summary: `Key ${rec.maskedPreview} (${rec.courierName}) marked after HTTP ${httpStatus}`,
  });
  persistFraudDb();
}

export function toMaskedApiKeyView(rec: ApiKeyRecord): MaskedApiKeyView {
  return {
    id: rec.id,
    tenantId: rec.tenantId,
    courierName: rec.courierName,
    maskedPreview: rec.maskedPreview,
    allocationType: rec.allocationType,
    planReference: rec.planReference,
    dailyLimit: rec.dailyLimit,
    usageCount: rec.usageCount,
    remainingToday: Math.max(0, rec.dailyLimit - rec.usageCount),
    lastResetDate: rec.lastResetDate,
    status: rec.status,
    failureCount: rec.failureCount,
    lastError: rec.lastError,
    createdAt: rec.createdAt,
  };
}

export function listMaskedApiKeys(courierName?: string, tenantId?: string | null): MaskedApiKeyView[] {
  resetDailyKeyUsageIfNeeded();
  const db = loadFraudDb();
  return db.apiKeys
    .filter((k) => {
      if (courierName && k.courierName.toLowerCase() !== courierName.toLowerCase()) return false;
      if (tenantId !== undefined && k.tenantId !== tenantId) return false;
      return true;
    })
    .map(toMaskedApiKeyView);
}

export function createApiKeyRecord(params: {
  courierName: string;
  rawKey: string;
  tenantId: string | null;
  allocationType: 'platform' | 'purchased';
  planReference?: string | null;
  dailyLimit: number;
  actorEmail: string;
}): MaskedApiKeyView {
  const db = loadFraudDb();
  const today = todayDhakaDate();
  const nowIso = new Date().toISOString();
  const cleanKey = params.rawKey.trim();
  const rec: ApiKeyRecord = {
    id: `key_${Date.now()}_${randomBytes(3).toString('hex')}`,
    tenantId: params.tenantId?.trim() || null,
    courierName: params.courierName.trim() || 'BD Courier',
    encryptedKey: encryptServerSecret(cleanKey),
    maskedPreview: maskSecretPreview(cleanKey) || '••••••••',
    allocationType: params.allocationType,
    planReference: params.planReference?.trim() || null,
    dailyLimit: Math.max(1, Math.min(100_000, Math.floor(params.dailyLimit || 50))),
    usageCount: 0,
    lastResetDate: today,
    status: 'active',
    failureCount: 0,
    lastError: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.apiKeys.unshift(rec);
  appendAuditLog({
    tenantId: rec.tenantId,
    actorUid: params.actorEmail,
    actorRole: 'super_admin',
    action: 'API_KEY_ADDED',
    targetId: rec.id,
    summary: `Added ${rec.allocationType} key ${rec.maskedPreview} for ${rec.courierName} (limit ${rec.dailyLimit}/day)`,
  });
  persistFraudDb();
  return toMaskedApiKeyView(rec);
}

export function updateApiKeyRecord(
  id: string,
  patch: {
    status?: 'active' | 'paused' | 'revoked';
    dailyLimit?: number;
    tenantId?: string | null;
    allocationType?: 'platform' | 'purchased';
  },
  actorEmail: string,
): MaskedApiKeyView | null {
  const db = loadFraudDb();
  const rec = db.apiKeys.find((k) => k.id === id);
  if (!rec) return null;
  if (patch.status) rec.status = patch.status;
  if (patch.dailyLimit !== undefined) {
    rec.dailyLimit = Math.max(1, Math.min(100_000, Math.floor(patch.dailyLimit)));
  }
  if (patch.tenantId !== undefined) rec.tenantId = patch.tenantId;
  if (patch.allocationType) rec.allocationType = patch.allocationType;
  rec.updatedAt = new Date().toISOString();
  appendAuditLog({
    tenantId: rec.tenantId,
    actorUid: actorEmail,
    actorRole: 'super_admin',
    action: 'API_KEY_UPDATED',
    targetId: rec.id,
    summary: `Updated key ${rec.maskedPreview} status=${rec.status}, limit=${rec.dailyLimit}`,
  });
  persistFraudDb();
  return toMaskedApiKeyView(rec);
}

export function ensureTenantQuota(tenantId: string): TenantQuotaRecord {
  const db = loadFraudDb();
  let q = db.tenantQuotas.find((t) => t.tenantId === tenantId);
  if (!q) {
    q = {
      tenantId,
      dailyLimit: 30, // default 30 daily fraud checks per store
      purchasedCreditsRemaining: 0,
      allowTenantPurchasedKeys: false,
      updatedAt: new Date().toISOString(),
    };
    db.tenantQuotas.push(q);
    persistFraudDb();
  }
  return q;
}

export function getTenantQuotaSummary(tenantId: string): TenantQuotaSummary {
  const db = loadFraudDb();
  const today = todayDhakaDate();
  const quota = ensureTenantQuota(tenantId);
  const ledgerKey = `${tenantId}::${today}`;
  const ledger = db.quotaLedger.find((l) => l.key === ledgerKey);
  const used = ledger?.usedCount ?? 0;
  const remaining = Math.max(0, quota.dailyLimit - used);
  return {
    tenantId,
    dailyLimit: quota.dailyLimit,
    used,
    remaining,
    purchasedCreditsRemaining: quota.purchasedCreditsRemaining,
    allowTenantPurchasedKeys: quota.allowTenantPurchasedKeys,
    resetDateDhaka: today,
  };
}

/**
 * Separate tenant/day/request check_quota ledger preventing bypass by retrying or switching keys.
 */
export function consumeTenantCheckQuota(
  tenantId: string,
  requestDedupeHash: string,
): { allowed: boolean; summary: TenantQuotaSummary } {
  const db = loadFraudDb();
  const today = todayDhakaDate();
  const quota = ensureTenantQuota(tenantId);
  const ledgerKey = `${tenantId}::${today}`;
  let ledger = db.quotaLedger.find((l) => l.key === ledgerKey);
  if (!ledger) {
    ledger = {
      key: ledgerKey,
      tenantId,
      date: today,
      usedCount: 0,
      dailyLimitSnapshot: quota.dailyLimit,
      requestHashes: [],
      updatedAt: new Date().toISOString(),
    };
    db.quotaLedger.push(ledger);
  }

  // If this exact phone was just checked idempotently in this tenant window, allow without double-charging
  if (ledger.requestHashes.includes(requestDedupeHash)) {
    return { allowed: true, summary: getTenantQuotaSummary(tenantId) };
  }

  if (ledger.usedCount < quota.dailyLimit) {
    ledger.usedCount += 1;
    ledger.dailyLimitSnapshot = quota.dailyLimit;
    ledger.requestHashes = [requestDedupeHash, ...ledger.requestHashes].slice(0, 200);
    ledger.updatedAt = new Date().toISOString();
    persistFraudDb();
    return { allowed: true, summary: getTenantQuotaSummary(tenantId) };
  }

  // Overflow to purchased credits if daily allowance exhausted
  if (quota.purchasedCreditsRemaining > 0) {
    quota.purchasedCreditsRemaining -= 1;
    quota.updatedAt = new Date().toISOString();
    ledger.requestHashes = [requestDedupeHash, ...ledger.requestHashes].slice(0, 200);
    persistFraudDb();
    return { allowed: true, summary: getTenantQuotaSummary(tenantId) };
  }

  return { allowed: false, summary: getTenantQuotaSummary(tenantId) };
}

export function allocateTenantDailyQuota(params: {
  tenantId: string;
  dailyLimit: number;
  allowTenantPurchasedKeys?: boolean;
  actorEmail: string;
}): TenantQuotaSummary {
  const quota = ensureTenantQuota(params.tenantId);
  quota.dailyLimit = Math.max(0, Math.min(100_000, Math.floor(params.dailyLimit)));
  if (params.allowTenantPurchasedKeys !== undefined) {
    quota.allowTenantPurchasedKeys = Boolean(params.allowTenantPurchasedKeys);
  }
  quota.updatedAt = new Date().toISOString();
  appendAuditLog({
    tenantId: params.tenantId,
    actorUid: params.actorEmail,
    actorRole: 'super_admin',
    action: 'TENANT_QUOTA_UPDATED',
    targetId: params.tenantId,
    summary: `Allocated ${quota.dailyLimit}/day fraud checks (tenantPurchasedKeys=${quota.allowTenantPurchasedKeys})`,
  });
  persistFraudDb();
  return getTenantQuotaSummary(params.tenantId);
}

export function addTenantCreditPackage(params: {
  tenantId: string;
  credits: number;
  planReference: string;
  expiresAt?: string | null;
  actorEmail: string;
}): { ledgerEntry: CreditAllocationRecord; summary: TenantQuotaSummary } {
  const db = loadFraudDb();
  const quota = ensureTenantQuota(params.tenantId);
  const creditsAdded = Math.max(1, Math.min(500_000, Math.floor(params.credits)));
  quota.purchasedCreditsRemaining += creditsAdded;
  quota.updatedAt = new Date().toISOString();

  const entry: CreditAllocationRecord = {
    id: `cred_${Date.now()}_${randomBytes(3).toString('hex')}`,
    tenantId: params.tenantId,
    creditsAdded,
    planReference: params.planReference.trim().slice(0, 120) || 'ADDON_CREDITS',
    expiresAt: params.expiresAt || null,
    grantedByEmail: params.actorEmail,
    createdAt: new Date().toISOString(),
  };
  db.creditAllocations.unshift(entry);
  appendAuditLog({
    tenantId: params.tenantId,
    actorUid: params.actorEmail,
    actorRole: 'super_admin',
    action: 'TENANT_CREDITS_ADDED',
    targetId: entry.id,
    summary: `Granted +${creditsAdded} fraud credits (${entry.planReference})`,
  });
  persistFraudDb();
  return { ledgerEntry: entry, summary: getTenantQuotaSummary(params.tenantId) };
}

export interface LiveProviderCatalogItem {
  id: string;
  name: string;
  category: 'Courier' | 'IP / Network' | 'Device' | 'Email' | 'Identity' | 'Network';
  purpose: string;
  status: VerificationStatusLabel;
  lastSyncLabel: string;
  maskedEndpoint: string;
  autoActivated: boolean;
}

export function getLiveProviderCatalog(tenantId: string): LiveProviderCatalogItem[] {
  resetDailyKeyUsageIfNeeded();
  const db = loadFraudDb();

  const resolveTokenProvider = (
    id: string,
    name: string,
    aliases: string[],
    category: LiveProviderCatalogItem['category'],
    purpose: string,
    baseEndpoint: string,
  ): LiveProviderCatalogItem => {
    const keys = db.apiKeys.filter(
      (k) => matchesCourierAlias(k.courierName, aliases) && (k.tenantId === tenantId || k.tenantId === null),
    );
    const activeKeys = keys.filter((k) => k.status === 'active');
    const available = activeKeys.find((k) => k.usageCount < k.dailyLimit);
    const pausedOnly = keys.length > 0 && activeKeys.length === 0;

    let status: VerificationStatusLabel = 'Auto (Awaiting Token)';
    let maskedEndpoint = `${baseEndpoint} · auto-activates with token`;
    let lastSyncLabel = 'Auto-standby';

    if (available) {
      status = 'Configured';
      maskedEndpoint = `${baseEndpoint} · ${available.maskedPreview}`;
      lastSyncLabel = available.usageCount > 0 ? `${available.usageCount}/${available.dailyLimit} used today` : 'Ready';
    } else if (activeKeys.length > 0) {
      status = 'Quota exhausted';
      maskedEndpoint = `${baseEndpoint} · ${activeKeys[0].maskedPreview}`;
      lastSyncLabel = 'Daily cap reached';
    } else if (pausedOnly) {
      status = 'Paused by Super Admin';
      maskedEndpoint = `${baseEndpoint} · ${keys[0].maskedPreview}`;
      lastSyncLabel = 'Paused';
    }

    return {
      id,
      name,
      category,
      purpose,
      status,
      lastSyncLabel,
      maskedEndpoint,
      autoActivated: Boolean(available),
    };
  };

  return [
    resolveTokenProvider(
      'prov_bd_courier',
      'BD Courier',
      ['BD Courier', 'BDCourier'],
      'Courier',
      'Nationwide courier delivery history & return rate',
      'api.bdcourier.com/v1',
    ),
    resolveTokenProvider(
      'prov_steadfast_packzy',
      'Steadfast Packzy',
      ['Steadfast Packzy', 'Steadfast', 'Packzy'],
      'Courier',
      'Steadfast parcel check — activates automatically when token is added',
      'portal.packzy.com/api/v1',
    ),
    {
      id: 'prov_elitemart',
      name: 'EliteMart Checker',
      category: 'Courier',
      purpose: 'Multi-courier public cross-verification',
      status: 'Configured',
      lastSyncLabel: 'Auto-ready',
      maskedEndpoint: 'elitemart.com.bd · public auto',
      autoActivated: true,
    },
    {
      id: 'prov_fraudchecker_link',
      name: 'FraudChecker.link',
      category: 'Courier',
      purpose: 'Secondary public courier ratio lookup',
      status: 'Configured',
      lastSyncLabel: 'Auto-ready',
      maskedEndpoint: 'fraudchecker.link · public auto',
      autoActivated: true,
    },
    resolveTokenProvider(
      'prov_iprisk',
      'IPRisk Service',
      ['IPRisk Service', 'IPRisk'],
      'IP / Network',
      'IP reputation & VPN/proxy intelligence (+ built-in edge hash)',
      'edge.iprisk.io',
    ),
    resolveTokenProvider(
      'prov_deviceid',
      'DeviceID API',
      ['DeviceID API', 'DeviceID'],
      'Device',
      'Device fingerprint scoring (+ built-in browser token)',
      'fp.deviceid.cloud',
    ),
    resolveTokenProvider(
      'prov_emailrisk',
      'EmailRisk API',
      ['EmailRisk API', 'EmailRisk'],
      'Email',
      'Email reputation scoring (+ built-in disposable check)',
      'verify.emailrisk.net',
    ),
    {
      id: 'prov_shared_net',
      name: 'Shared Network DB',
      category: 'Network',
      purpose: 'Cross-store encrypted phone/device fraud signal mesh',
      status: 'Configured',
      lastSyncLabel: 'Built-in live',
      maskedEndpoint: 'mesh.ecomsentrix.internal · hashed',
      autoActivated: true,
    },
  ];
}

export function getTenantUsageReport(tenantId: string): {
  summary: TenantQuotaSummary;
  creditAllocations: CreditAllocationRecord[];
  maskedKeys: MaskedApiKeyView[];
} {
  const db = loadFraudDb();
  return {
    summary: getTenantQuotaSummary(tenantId),
    creditAllocations: db.creditAllocations.filter((c) => c.tenantId === tenantId).slice(0, 50),
    maskedKeys: listMaskedApiKeys(undefined, tenantId),
  };
}
