import { createHash, createHmac } from 'node:crypto';
import type {
  CourierStatRow,
  FraudDataStatus,
  FraudDecision,
  ProviderOutcome,
  RiskSeverity,
  RiskSignalCategory,
  SignalGraphEdgeRecord,
  TenantThresholdPolicy,
} from './types';

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const COURIER_ALIASES: Record<string, string> = {
  steadfast: 'Steadfast',
  'steadfast courier': 'Steadfast',
  packzy: 'Steadfast',
  pathao: 'Pathao',
  'pathao courier': 'Pathao',
  redx: 'RedX',
  'redx logistics': 'RedX',
  paperfly: 'Paperfly',
  ecourier: 'eCourier',
  'e-courier': 'eCourier',
  sundarban: 'Sundarban',
  sa_paribahan: 'SA Paribahan',
  'sa paribahan': 'SA Paribahan',
  dex: 'ParcelDex',
  parceldex: 'ParcelDex',
  'parcel dex': 'ParcelDex',
  carrybee: 'CarryBee',
};

const PROVIDER_TRUST_WEIGHT: Record<string, number> = {
  'BD Courier API': 1.0,
  'Steadfast Packzy': 0.92,
  Pixahunt: 0.88,
  'onecodesoft.com': 0.84,
  'fraudchecker.pro.bd': 0.8,
  'Central Intelligence DB': 0.85,
};

export function normalizeBdPhoneCanonical(raw: string): string {
  const ascii = String(raw || '')
    .split('')
    .map((ch) => BENGALI_DIGITS[ch] ?? ch)
    .join('');
  const digits = ascii.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith('008801') && digits.length === 15) {
    return digits.slice(4);
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}

export function isValidBdPhone(canonical: string): boolean {
  return /^01[3-9]\d{8}$/.test(canonical);
}

export function maskPhoneDisplay(phone: string): string {
  const norm = normalizeBdPhoneCanonical(phone);
  if (norm.length < 7) return '01***';
  return `${norm.slice(0, 5)}****${norm.slice(-2)}`;
}

export function maskEmailDisplay(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.indexOf('@');
  if (at <= 1) return '***';
  return `${clean.slice(0, 2)}***${clean.slice(at)}`;
}

export function hashSignalIdentifier(prefix: string, raw: string, secretSalt: string): string {
  const normalized = String(raw || '').trim().toLowerCase();
  return createHmac('sha256', secretSalt)
    .update(`${prefix}::${normalized}`)
    .digest('hex')
    .slice(0, 32);
}

export function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export function normalizeCourierName(raw: string): string {
  const clean = String(raw || '').trim();
  const lower = clean.toLowerCase().replace(/\s+/g, ' ');
  return COURIER_ALIASES[lower] || (clean ? clean.slice(0, 40) : 'Other Courier');
}

export interface ConsolidatedCourierMetrics {
  totalOrders: number;
  totalDelivery: number;
  totalCancel: number;
  successRate: number;
  courierSummary: CourierStatRow[];
  providerDisagreement: number; // 0..1
  successfulProviders: number;
}

/**
 * Normalizes courier aliases across providers and applies the Maximum-per-courier merge rule
 * (preserving highest total order count per canonical courier, breaking ties by provider trust weight)
 * so partial caches never dilute fuller real-time courier records.
 */
export function consolidateProviderRows(outcomes: ProviderOutcome[]): ConsolidatedCourierMetrics {
  const bestByCourier = new Map<string, CourierStatRow & { trustWeight: number }>();
  const providerTotals: number[] = [];
  let successfulProviders = 0;

  for (const outcome of outcomes) {
    if (outcome.status === 'success') {
      successfulProviders += 1;
    }
    if (!outcome.rows.length) continue;

    let provOrders = 0;
    for (const row of outcome.rows) {
      if (row.orders <= 0 && row.delivery <= 0 && row.cancel <= 0) continue;
      const canonical = normalizeCourierName(row.courier);
      const orders = Math.max(0, Math.round(row.orders || row.delivery + row.cancel));
      const delivery = Math.max(0, Math.min(orders, Math.round(row.delivery)));
      const cancel = Math.max(0, Math.min(orders, Math.round(row.cancel)));
      const trustWeight = PROVIDER_TRUST_WEIGHT[row.source] ?? 0.7;

      provOrders += orders;
      const existing = bestByCourier.get(canonical);
      if (
        !existing ||
        orders > existing.orders ||
        (orders === existing.orders && trustWeight > existing.trustWeight)
      ) {
        bestByCourier.set(canonical, {
          courier: canonical,
          canonicalCourier: canonical,
          orders,
          delivery,
          cancel,
          successRate: orders > 0 ? Math.round((delivery / orders) * 100) : 0,
          source: row.source,
          trustWeight,
        });
      }
    }
    if (provOrders > 0) {
      providerTotals.push(provOrders);
    }
  }

  let providerDisagreement = 0;
  if (providerTotals.length >= 2) {
    const minT = Math.min(...providerTotals);
    const maxT = Math.max(...providerTotals);
    providerDisagreement = maxT > 0 ? Math.min(1, (maxT - minT) / maxT) : 0;
  }

  const courierSummary: CourierStatRow[] = [];
  let totalOrders = 0;
  let totalDelivery = 0;
  let totalCancel = 0;

  for (const best of bestByCourier.values()) {
    if (best.orders <= 0) continue;
    totalOrders += best.orders;
    totalDelivery += best.delivery;
    totalCancel += best.cancel;
    courierSummary.push({
      courier: best.courier,
      canonicalCourier: best.canonicalCourier,
      orders: best.orders,
      delivery: best.delivery,
      cancel: best.cancel,
      successRate: best.successRate,
      source: best.source,
    });
  }

  courierSummary.sort((a, b) => b.orders - a.orders);

  const successRate = totalOrders > 0 ? Math.round((totalDelivery / totalOrders) * 100) : 0;
  return {
    totalOrders,
    totalDelivery,
    totalCancel,
    successRate,
    courierSummary,
    providerDisagreement,
    successfulProviders,
  };
}

/**
 * Detects obvious fake/gibberish customer names or delivery addresses (e.g. "asdf qwer", "xyz ??? 123", "000000")
 * while safely allowing legitimate Bengali and English customer details.
 */
export function detectGibberishCustomerInput(
  customerName?: string | null,
  customerAddress?: string | null,
): { suspicious: boolean; reason: string | null } {
  const name = String(customerName ?? '').trim();
  const addr = String(customerAddress ?? '').trim();

  if (name) {
    const lowerName = name.toLowerCase();
    const compactName = lowerName.replace(/\s+/g, '');
    const hasBengali = /[\u0980-\u09FF]/.test(name);
    const hasLetter = /[a-zA-Z\u0980-\u09FF]/.test(name);
    if (
      compactName.length < 2 ||
      !hasLetter ||
      /(.)\1{4,}/.test(compactName) ||
      /[?]{2,}|[!]{3,}|[*]{3,}/.test(name) ||
      /\b(asdf|qwer|qwerty|zxcv|hjkl|test|fake|dummy|none|na|null|xxxx|aaaa|1234|0000)\b/i.test(lowerName) ||
      (!hasBengali && /[bcdfghjklmnpqrstvwxyz]{6,}/i.test(compactName))
    ) {
      return { suspicious: true, reason: 'suspicious_or_gibberish_customer_name' };
    }
  }

  if (addr) {
    const lowerAddr = addr.toLowerCase();
    const compactAddr = lowerAddr.replace(/\s+/g, '');
    const hasBengali = /[\u0980-\u09FF]/.test(addr);
    const hasLetter = /[a-zA-Z\u0980-\u09FF]/.test(addr);
    if (
      compactAddr.length < 5 ||
      !hasLetter ||
      /(.)\1{5,}/.test(compactAddr) ||
      /[?]{2,}|[!]{3,}/.test(addr) ||
      /\b(asdf|qwer|qwerty|zxcv|test address|fake|dummy|xxxx|000000)\b/i.test(lowerAddr) ||
      (!hasBengali && /[bcdfghjklmnpqrstvwxyz]{7,}/i.test(compactAddr))
    ) {
      return { suspicious: true, reason: 'suspicious_or_gibberish_delivery_address' };
    }
  }

  return { suspicious: false, reason: null };
}

export interface SignalInputPayload {
  phoneHash: string;
  emailHash?: string | null;
  ipHash?: string | null;
  deviceProviderId?: string | null;
  browserSignalId?: string | null;
  vpnProxy?: 'detected' | 'clean' | 'unknown';
  vpnIspSummary?: string | null;
  bot?: 'detected' | 'clean' | 'unknown';
  incognito?: boolean;
  privacyBrowser?: boolean;
  sameDeviceConfidence?: number;
  crossStoreEdges?: SignalGraphEdgeRecord[];
  frequencyLimitExceeded?: boolean;
  frequencyOrderCount?: number;
  gibberishReason?: string | null;
}

export interface RiskScoringResult {
  riskScore: number;
  confidence: number;
  riskLevel: RiskSeverity;
  decision: FraudDecision;
  dataStatus: FraudDataStatus;
  categories: RiskSignalCategory[];
  reasons: string[];
}

/**
 * Combines courier metrics (Bayesian sample-size smoothing) + independent risk signals + provider health.
 * Never treats total provider failure as a clean customer; never auto-blocks on VPN/incognito/single weak signal.
 */
export function evaluateRiskAndDecision(params: {
  consolidated: ConsolidatedCourierMetrics;
  outcomes: ProviderOutcome[];
  signalInput: SignalInputPayload;
  minSafeCourierRatePct?: number;
  policy?: Partial<TenantThresholdPolicy>;
  fromCache?: boolean;
}): RiskScoringResult {
  const { consolidated, outcomes, signalInput, fromCache, policy } = params;
  const minSafe = policy?.minSafeCourierRatePct ?? params.minSafeCourierRatePct ?? 65;
  const highScoreThreshold = policy?.highRiskThresholdPct ?? 70;
  const medScoreThreshold = policy?.mediumRiskThresholdPct ?? 42;
  const highAction: FraudDecision =
    policy?.highRiskAction === 'REVIEW' ? 'review' : 'block';
  const medAction: FraudDecision =
    policy?.mediumRiskAction === 'ALLOW' ? 'allow' : 'review';
  const lowAction: FraudDecision =
    policy?.lowRiskAction === 'REVIEW' ? 'review' : 'allow';
  const autoBlockBelow = policy?.autoBlockCodBelowThreshold ?? false;
  const shieldEnabled = policy?.enableAutomatedShield ?? true;
  const useSharedNetwork = policy?.checkSharedFraudNetwork ?? true;

  const categories: RiskSignalCategory[] = [];
  const reasons: string[] = [];
  const addCat = (cat: RiskSignalCategory, reason: string) => {
    if (!categories.includes(cat)) categories.push(cat);
    if (reason && !reasons.includes(reason)) reasons.push(reason);
  };

  // Determine provider health / dataStatus (awaiting_token slots are auto-standby, not failures)
  const attemptedOutcomes = outcomes.filter((o) => o.status !== 'awaiting_token');
  const allFailed =
    attemptedOutcomes.length === 0 ||
    attemptedOutcomes.every((o) =>
      ['timeout', 'blocked', 'schema_changed', 'error', 'provider_quota_exhausted'].includes(o.status),
    );
  const partialFailure = attemptedOutcomes.some((o) =>
    ['timeout', 'blocked', 'schema_changed', 'error', 'provider_quota_exhausted'].includes(o.status),
  );

  let dataStatus: FraudDataStatus = 'verified';
  if (allFailed) {
    dataStatus = 'unverified';
  } else if (partialFailure || consolidated.providerDisagreement > 0.35) {
    dataStatus = 'degraded';
  } else if (fromCache) {
    dataStatus = 'cached';
  }

  // Bayesian smoothed courier cancel risk: prior m=4 orders at neutral 30% cancel rate
  const priorOrders = 4;
  const priorCancelRate = 0.3;
  const effectiveOrders = consolidated.totalOrders;
  const smoothedCancelRate =
    effectiveOrders > 0
      ? (consolidated.totalCancel + priorOrders * priorCancelRate) / (effectiveOrders + priorOrders)
      : priorCancelRate;

  let baseCourierScore = Math.round(smoothedCancelRate * 100);
  if (effectiveOrders === 0 && !allFailed) {
    // New phone with zero parcel history shouldn't look like high fraud, keep moderate-low neutral
    baseCourierScore = 24;
  } else if (allFailed) {
    // Never mark unavailable provider check as clean safe; mark moderate-review floor
    baseCourierScore = 54;
    addCat('phone_risk', 'verification_providers_unavailable');
  }

  // Evaluate independent signals
  let strongSignals = 0;
  let mediumSignals = 0;

  if (effectiveOrders >= 3 && consolidated.successRate < 45) {
    addCat('courier_history_risk', `low_delivery_rate_${consolidated.successRate}pct`);
    addCat('phone_risk', `repeated_failed_deliveries_${consolidated.totalCancel}`);
    strongSignals += 1;
  } else if (effectiveOrders >= 2 && consolidated.successRate < minSafe) {
    addCat('courier_history_risk', `below_safe_threshold_${consolidated.successRate}pct`);
    mediumSignals += 1;
  } else if (effectiveOrders === 1 && consolidated.totalCancel === 1) {
    // Single-order zero-delivery sample is never treated like confirmed serial fraud
    addCat('courier_history_risk', 'single_parcel_cancel_low_sample');
    mediumSignals += 1;
  }

  // Cross-store shared fraud network edges (stored tenant-scoped hashed edges)
  const edges = useSharedNetwork ? (signalInput.crossStoreEdges ?? []) : [];
  const vpnEnabled = policy?.enableVpnProxyCheck ?? true;
  const vpnAction: FraudDecision = policy?.vpnProxyAction === 'BLOCK' ? 'block' : 'review';
  const distinctTenants = new Set(edges.map((e) => e.tenantId)).size;
  const failedEdges = edges.filter((e) => e.outcome === 'failed_order' || e.outcome === 'blocked').length;
  const blockedOtherStores = new Set(
    edges.filter((e) => e.outcome === 'blocked').map((e) => e.tenantId),
  ).size;

  if (useSharedNetwork && blockedOtherStores >= 2) {
    addCat('shared_network_risk', `shared_network_blacklisted_across_${blockedOtherStores}_stores`);
    strongSignals += 2;
    baseCourierScore = Math.min(99, baseCourierScore + 22);
  } else if (useSharedNetwork && distinctTenants >= 3 && failedEdges >= 2) {
    addCat('shared_network_risk', `shared_network_failed_across_${distinctTenants}_stores`);
    strongSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 14);
  } else if (useSharedNetwork && (distinctTenants >= 2 || blockedOtherStores >= 1)) {
    addCat('shared_network_risk', `shared_network_observed_${distinctTenants}_stores`);
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 9);
  }

  if (signalInput.deviceProviderId && failedEdges >= 2) {
    addCat('device_risk', 'device_linked_to_previous_failures');
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 10);
  }

  if (vpnEnabled && signalInput.vpnProxy === 'detected') {
    addCat('vpn_proxy_risk', signalInput.vpnIspSummary ? `vpn_or_proxy_detected_${signalInput.vpnIspSummary}` : 'vpn_or_proxy_detected');
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 12);
  }

  if (signalInput.frequencyLimitExceeded) {
    addCat('order_frequency_risk', `order_frequency_limit_exceeded_${signalInput.frequencyOrderCount ?? 3}`);
    strongSignals += 2;
    baseCourierScore = Math.min(99, Math.max(baseCourierScore + 25, 82));
  }

  if (signalInput.gibberishReason) {
    addCat('gibberish_input_risk', signalInput.gibberishReason);
    strongSignals += 1;
    baseCourierScore = Math.min(99, Math.max(baseCourierScore + 20, 74));
  }

  if (signalInput.bot === 'detected') {
    addCat('bot_automation_risk', 'automation_signal_detected');
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 12);
  }

  if (signalInput.incognito || signalInput.privacyBrowser) {
    addCat('privacy_context', 'privacy_browser_or_incognito_context');
    // Context only — does NOT add fraud score or independently trigger block
  }

  if (categories.length === 0) {
    addCat('courier_history_risk', effectiveOrders > 0 ? 'healthy_delivery_history' : 'new_customer_no_negative_history');
  }

  // Sample-size & agreement confidence (0.0 .. 1.0)
  let confidence = 0.25;
  if (!allFailed) {
    const sampleFactor = Math.min(0.45, (effectiveOrders / 15) * 0.45);
    const providerFactor = Math.min(0.3, (consolidated.successfulProviders / Math.max(1, outcomes.length)) * 0.3);
    const disagreementPenalty = consolidated.providerDisagreement * 0.28;
    confidence = Math.max(0.15, Math.min(0.98, 0.25 + sampleFactor + providerFactor - disagreementPenalty));
  } else {
    confidence = 0.12;
  }

  const riskScore = Math.max(4, Math.min(99, Math.round(baseCourierScore)));
  const riskLevel: RiskSeverity =
    riskScore >= highScoreThreshold
      ? 'HIGH'
      : riskScore >= medScoreThreshold
        ? 'MEDIUM'
        : 'LOW';

  // Policy: honor store thresholds + frequency limit + gibberish filter + VPN action + shared network blacklist;
  // never auto-block when all courier providers failed unless frequency/gibberish hard-blocked.
  let decision: FraudDecision = lowAction;
  if (!shieldEnabled) {
    decision = 'allow';
  } else if (signalInput.frequencyLimitExceeded || signalInput.gibberishReason) {
    decision = 'block';
  } else if (dataStatus === 'unverified') {
    decision = 'review';
  } else if (
    (autoBlockBelow && effectiveOrders >= 2 && consolidated.successRate < minSafe) ||
    (effectiveOrders >= 3 && consolidated.successRate < Math.max(25, minSafe - 25) && strongSignals >= 1) ||
    (useSharedNetwork && blockedOtherStores >= 2) ||
    (strongSignals >= 2 && confidence >= 0.4) ||
    (strongSignals >= 1 && mediumSignals >= 2 && riskScore >= highScoreThreshold)
  ) {
    decision = highAction;
  } else if (vpnEnabled && signalInput.vpnProxy === 'detected' && vpnAction === 'block' && riskScore >= medScoreThreshold) {
    decision = 'block';
  } else if (
    (vpnEnabled && signalInput.vpnProxy === 'detected') ||
    (effectiveOrders >= 2 && consolidated.successRate < minSafe) ||
    strongSignals >= 1 ||
    mediumSignals >= 2 ||
    riskScore >= medScoreThreshold ||
    dataStatus === 'degraded'
  ) {
    decision = medAction;
  }

  return {
    riskScore,
    confidence: Number(confidence.toFixed(2)),
    riskLevel,
    decision,
    dataStatus,
    categories,
    reasons,
  };
}
