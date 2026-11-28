import { createHash, createHmac } from 'node:crypto';
import type {
  CourierStatRow,
  FraudDataStatus,
  FraudDecision,
  ProviderOutcome,
  RiskSeverity,
  RiskSignalCategory,
  SignalGraphEdgeRecord,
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
  dex: 'DEX',
  carrybee: 'CarryBee',
};

const PROVIDER_TRUST_WEIGHT: Record<string, number> = {
  'BD Courier API': 1.0,
  'Steadfast Packzy': 0.92,
  'EliteMart Checker': 0.72,
  'FraudChecker.link': 0.72,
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
 * Normalizes courier aliases across providers and computes weighted consolidated totals
 * rather than naively taking whichever row has max orders.
 */
export function consolidateProviderRows(outcomes: ProviderOutcome[]): ConsolidatedCourierMetrics {
  const byCourierAndProvider = new Map<string, { canonical: string; rows: CourierStatRow[] }>();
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
      provOrders += row.orders;
      const group = byCourierAndProvider.get(canonical) ?? { canonical, rows: [] };
      group.rows.push({ ...row, canonicalCourier: canonical });
      byCourierAndProvider.set(canonical, group);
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

  for (const [canonical, group] of byCourierAndProvider.entries()) {
    // Weighted average across distinct provider sources for each canonical courier
    let weightSum = 0;
    let wOrders = 0;
    let wDel = 0;
    let wCan = 0;
    let highestTrustSource = group.rows[0]?.source || 'Multi-Source';
    let bestWeight = -1;

    for (const r of group.rows) {
      const w = PROVIDER_TRUST_WEIGHT[r.source] ?? 0.65;
      weightSum += w;
      wOrders += r.orders * w;
      wDel += r.delivery * w;
      wCan += r.cancel * w;
      if (w > bestWeight) {
        bestWeight = w;
        highestTrustSource = r.source;
      }
    }

    const orders = Math.max(0, Math.round(weightSum > 0 ? wOrders / weightSum : 0));
    const delivery = Math.max(0, Math.min(orders, Math.round(weightSum > 0 ? wDel / weightSum : 0)));
    const cancel = Math.max(0, Math.min(orders, Math.round(weightSum > 0 ? wCan / weightSum : 0)));
    const successRate = orders > 0 ? Math.round((delivery / orders) * 100) : 0;

    if (orders > 0) {
      totalOrders += orders;
      totalDelivery += delivery;
      totalCancel += cancel;
      courierSummary.push({
        courier: canonical,
        canonicalCourier: canonical,
        orders,
        delivery,
        cancel,
        successRate,
        source: highestTrustSource,
      });
    }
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

export interface SignalInputPayload {
  phoneHash: string;
  emailHash?: string | null;
  ipHash?: string | null;
  deviceProviderId?: string | null;
  browserSignalId?: string | null;
  vpnProxy?: 'detected' | 'clean' | 'unknown';
  bot?: 'detected' | 'clean' | 'unknown';
  incognito?: boolean;
  privacyBrowser?: boolean;
  sameDeviceConfidence?: number;
  crossStoreEdges?: SignalGraphEdgeRecord[];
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
  fromCache?: boolean;
}): RiskScoringResult {
  const { consolidated, outcomes, signalInput, fromCache } = params;
  const minSafe = params.minSafeCourierRatePct ?? 65;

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
  const edges = signalInput.crossStoreEdges ?? [];
  const distinctTenants = new Set(edges.map((e) => e.tenantId)).size;
  const failedEdges = edges.filter((e) => e.outcome === 'failed_order' || e.outcome === 'blocked').length;

  if (distinctTenants >= 3 && failedEdges >= 2) {
    addCat('shared_network_risk', `shared_network_failed_across_${distinctTenants}_stores`);
    strongSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 14);
  } else if (distinctTenants >= 2) {
    addCat('shared_network_risk', `shared_network_observed_${distinctTenants}_stores`);
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 7);
  }

  if (signalInput.deviceProviderId && failedEdges >= 2) {
    addCat('device_risk', 'device_linked_to_previous_failures');
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 8);
  }

  if (signalInput.vpnProxy === 'detected') {
    addCat('vpn_proxy_risk', 'vpn_or_proxy_detected');
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 5);
  }

  if (signalInput.bot === 'detected') {
    addCat('bot_automation_risk', 'automation_signal_detected');
    mediumSignals += 1;
    baseCourierScore = Math.min(99, baseCourierScore + 10);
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
  const riskLevel: RiskSeverity = riskScore >= 70 ? 'HIGH' : riskScore >= 42 ? 'MEDIUM' : 'LOW';

  // Policy: never auto-block on VPN, incognito, shared IP, or single weak signal alone;
  // Require multiple independent signals or strong confirmed courier evidence.
  let decision: FraudDecision = 'allow';
  if (dataStatus === 'unverified') {
    decision = 'review';
  } else if (
    (strongSignals >= 2 && confidence >= 0.45) ||
    (effectiveOrders >= 4 && consolidated.successRate < 40 && strongSignals >= 1) ||
    (strongSignals >= 1 && mediumSignals >= 2 && riskScore >= 75)
  ) {
    decision = 'block';
  } else if (strongSignals >= 1 || mediumSignals >= 2 || riskScore >= 48 || dataStatus === 'degraded') {
    decision = 'review';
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
