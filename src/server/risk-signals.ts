import { createHash } from 'node:crypto';

export const RISK_CATEGORIES = [
  'phone_risk',
  'ip_risk',
  'device_risk',
  'vpn_proxy_risk',
  'email_risk',
  'shared_network_risk',
  'bot_automation_risk',
  'courier_history_risk',
  'privacy_context',
] as const;

export type RiskCategory = (typeof RISK_CATEGORIES)[number];
export type RiskTier = 'none' | 'low' | 'medium' | 'high';
export type FraudDecision = 'allow' | 'review' | 'block';
export type FraudDataStatus = 'verified' | 'cached' | 'unverified' | 'degraded';

export type SignalEdgeType =
  | 'phone_hash'
  | 'email_hash'
  | 'ip_hash'
  | 'device_provider_id'
  | 'browser_signal_id';

export interface SignalInput {
  phoneRisk?: RiskTier;
  ipRisk?: RiskTier;
  deviceRisk?: RiskTier;
  emailRisk?: RiskTier;
  sharedNetworkRisk?: RiskTier;
  courierRisk?: RiskTier;
  vpnProxy?: 'none' | 'detected' | 'unknown';
  bot?: 'none' | 'detected' | 'unknown';
  incognito?: boolean;
  privacyBrowser?: boolean;
  sharedCarrierIp?: boolean;
  deviceProviderId?: string;
  browserSignalId?: string;
  userAgent?: string;
  provider?: string;
  confidence?: number;
  riskScore?: number;
  dataStatus?: FraudDataStatus;
}

export interface SignalClassification {
  decision: FraudDecision;
  categories: RiskCategory[];
  reasons: string[];
  confidence: number;
  riskScore: number;
}

export interface SignalRecord {
  tenantId: string | null;
  profileId: string | null;
  phoneHash: string | null;
  emailHash: string | null;
  ipHash: string | null;
  provider: string;
  deviceProviderId: string | null;
  browserSignalId: string | null;
  vpnProxy: 'none' | 'detected' | 'unknown';
  bot: 'none' | 'detected' | 'unknown';
  incognito: boolean;
  privacyBrowser: boolean;
  observedAt: string;
}

export interface SignalEdgeRecord {
  id: string;
  signalType: SignalEdgeType;
  signalHash: string;
  tenantId: string;
  customerProfileId: string;
  firstSeenAt: string;
  lastSeenAt: string;
  seenCount: number;
  outcome: 'clean' | 'review' | 'high_risk' | 'cancelled' | 'blocked';
  confidence: number;
  source: string;
}

export interface CrossStoreNetworkSummary {
  matchedStoresCount: number;
  highRiskLinkedStoresCount: number;
  sharedSignalsCount: number;
  sharedNetworkRisk: RiskTier;
  sameDeviceLikely: boolean;
  sameDeviceConfidence: number;
  /** Populated ONLY for Super Admin / auditor endpoints */
  rawEdges?: SignalEdgeRecord[];
}

export function normalizeSignalValue(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export function hashSignalIdentifier(namespace: string, rawValue: unknown, pepper: string): string | null {
  const norm = normalizeSignalValue(rawValue);
  if (!norm) return null;
  return createHash('sha256').update(`${pepper}::${namespace}::${norm}`).digest('hex').slice(0, 32);
}

/**
 * Classifies multi-provider risk signals with strict anti-false-positive guarantees:
 * - Privacy/incognito/shared carrier IP/VPN alone NEVER triggers auto-block.
 * - Unavailable/degraded verification returns 'review', never blind 'allow'.
 */
export function classifySignals(input: SignalInput = {}): SignalClassification {
  const categories: RiskCategory[] = [];
  const reasons: string[] = [];

  const add = (category: RiskCategory, reason?: string): void => {
    if (!categories.includes(category)) categories.push(category);
    if (reason && !reasons.includes(reason)) reasons.push(reason);
  };

  if (input.phoneRisk === 'high' || input.phoneRisk === 'medium') {
    add('phone_risk', input.phoneRisk === 'high' ? 'high_phone_risk' : 'elevated_phone_risk');
  }
  if (input.ipRisk === 'high') {
    add('ip_risk', input.sharedCarrierIp ? 'shared_carrier_ip_activity' : 'high_ip_risk');
  }
  if (input.deviceRisk === 'high' || input.deviceRisk === 'medium') {
    add('device_risk', input.deviceRisk === 'high' ? 'high_device_risk' : 'elevated_device_risk');
  }
  if (input.emailRisk === 'high' || input.emailRisk === 'medium') {
    add('email_risk', input.emailRisk === 'high' ? 'high_email_risk' : 'elevated_email_risk');
  }
  if (input.sharedNetworkRisk === 'high' || input.sharedNetworkRisk === 'medium') {
    add(
      'shared_network_risk',
      input.sharedNetworkRisk === 'high' ? 'repeated_cross_store_link' : 'cross_store_overlap',
    );
  }
  if (input.vpnProxy === 'detected') {
    add('vpn_proxy_risk', 'vpn_or_proxy_detected');
  }
  if (input.bot === 'detected') {
    add('bot_automation_risk', 'automation_signal_detected');
  }
  if (input.courierRisk === 'high' || input.courierRisk === 'medium') {
    add(
      'courier_history_risk',
      input.courierRisk === 'high' ? 'high_courier_return_history' : 'moderate_courier_return_history',
    );
  }

  // Privacy/incognito signals are context only and must never independently block.
  if (input.incognito === true || input.privacyBrowser === true) {
    add('privacy_context', 'privacy_mode_detected');
  }

  const strongSignals = [
    input.phoneRisk,
    input.courierRisk,
    input.sharedNetworkRisk,
    input.deviceRisk,
  ].filter((value) => value === 'high').length;

  const mediumSignals = [
    input.ipRisk === 'high' && !input.sharedCarrierIp ? 'high' : 'low',
    input.emailRisk,
    input.courierRisk === 'medium' ? 'medium' : 'low',
    input.sharedNetworkRisk === 'medium' ? 'medium' : 'low',
    input.vpnProxy,
    input.bot,
  ].filter((value) => value === 'high' || value === 'medium' || value === 'detected').length;

  const confidence = Number.isFinite(Number(input.confidence))
    ? Math.max(0, Math.min(1, Number(input.confidence)))
    : 0;
  const riskScore = Number.isFinite(Number(input.riskScore))
    ? Math.max(0, Math.min(100, Math.round(Number(input.riskScore))))
    : 0;

  let decision: FraudDecision = 'allow';
  if (input.dataStatus === 'degraded' || input.dataStatus === 'unverified') {
    // Strong confirmed fraud phone evidence can still block if trusted evidence exists, otherwise never silently allow
    if (strongSignals >= 2 && confidence >= 0.65) {
      decision = 'block';
    } else {
      decision = 'review';
    }
  } else if (
    strongSignals >= 2 ||
    (strongSignals >= 1 && mediumSignals >= 2 && confidence >= 0.55) ||
    (input.courierRisk === 'high' && riskScore >= 75 && confidence >= 0.7)
  ) {
    decision = 'block';
  } else if (strongSignals === 1 || mediumSignals >= 2 || riskScore >= 45) {
    decision = 'review';
  }

  return {
    decision,
    categories,
    reasons,
    confidence: Number(confidence.toFixed(2)),
    riskScore,
  };
}

export function buildSignalRecord(params: {
  tenantId?: string | null;
  profileId?: string | null;
  phoneHash?: string | null;
  emailHash?: string | null;
  ipHash?: string | null;
  provider?: string;
  input?: Partial<SignalInput>;
}): SignalRecord {
  const input = params.input ?? {};
  return {
    tenantId: params.tenantId ?? null,
    profileId: params.profileId ?? null,
    phoneHash: params.phoneHash ?? null,
    emailHash: params.emailHash ?? null,
    ipHash: params.ipHash ?? null,
    provider: params.provider || 'first_party',
    deviceProviderId: normalizeSignalValue(input.deviceProviderId) || null,
    browserSignalId: normalizeSignalValue(input.browserSignalId) || null,
    vpnProxy: input.vpnProxy || 'unknown',
    bot: input.bot || 'unknown',
    incognito: Boolean(input.incognito),
    privacyBrowser: Boolean(input.privacyBrowser),
    observedAt: new Date().toISOString(),
  };
}

export function upsertSignalEdges(
  existingEdges: SignalEdgeRecord[],
  params: {
    tenantId: string;
    customerProfileId: string;
    phoneHash?: string | null;
    emailHash?: string | null;
    ipHash?: string | null;
    deviceProviderId?: string | null;
    browserSignalId?: string | null;
    outcome: SignalEdgeRecord['outcome'];
    confidence: number;
    source: string;
    pepper: string;
  },
): SignalEdgeRecord[] {
  const nowIso = new Date().toISOString();
  const candidates: { signalType: SignalEdgeType; signalHash: string }[] = [];

  if (params.phoneHash) {
    candidates.push({ signalType: 'phone_hash', signalHash: params.phoneHash });
  }
  if (params.emailHash) {
    candidates.push({ signalType: 'email_hash', signalHash: params.emailHash });
  }
  if (params.ipHash) {
    candidates.push({ signalType: 'ip_hash', signalHash: params.ipHash });
  }
  if (params.deviceProviderId) {
    const devHash = hashSignalIdentifier('device', params.deviceProviderId, params.pepper);
    if (devHash) candidates.push({ signalType: 'device_provider_id', signalHash: devHash });
  }
  if (params.browserSignalId) {
    const brHash = hashSignalIdentifier('browser', params.browserSignalId, params.pepper);
    if (brHash) candidates.push({ signalType: 'browser_signal_id', signalHash: brHash });
  }

  let next = [...existingEdges];
  for (const item of candidates) {
    const idx = next.findIndex(
      (e) =>
        e.tenantId === params.tenantId &&
        e.signalType === item.signalType &&
        e.signalHash === item.signalHash,
    );
    if (idx >= 0) {
      const prev = next[idx];
      next[idx] = {
        ...prev,
        lastSeenAt: nowIso,
        seenCount: prev.seenCount + 1,
        outcome: params.outcome === 'clean' && prev.outcome !== 'clean' ? prev.outcome : params.outcome,
        confidence: Math.max(prev.confidence, Number(params.confidence.toFixed(2))),
      };
    } else {
      next.unshift({
        id: `edge_${item.signalType}_${item.signalHash.slice(0, 10)}_${params.tenantId.slice(0, 12)}`,
        signalType: item.signalType,
        signalHash: item.signalHash,
        tenantId: params.tenantId,
        customerProfileId: params.customerProfileId,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        seenCount: 1,
        outcome: params.outcome,
        confidence: Number(params.confidence.toFixed(2)),
        source: params.source,
      });
    }
  }

  // Keep edge store bounded cleanly
  if (next.length > 4000) {
    next = next.slice(0, 4000);
  }
  return next;
}

export function summarizeCrossStoreNetwork(
  allEdges: SignalEdgeRecord[],
  currentTenantId: string | null,
  signalHashes: {
    phoneHash?: string | null;
    emailHash?: string | null;
    ipHash?: string | null;
    deviceHash?: string | null;
    browserHash?: string | null;
  },
  includeRawCrossStore = false,
): CrossStoreNetworkSummary {
  const hashSet = new Set(
    [
      signalHashes.phoneHash,
      signalHashes.emailHash,
      signalHashes.ipHash,
      signalHashes.deviceHash,
      signalHashes.browserHash,
    ].filter((x): x is string => Boolean(x)),
  );

  if (hashSet.size === 0) {
    return {
      matchedStoresCount: 0,
      highRiskLinkedStoresCount: 0,
      sharedSignalsCount: 0,
      sharedNetworkRisk: 'none',
      sameDeviceLikely: false,
      sameDeviceConfidence: 0,
    };
  }

  const matched = allEdges.filter((e) => hashSet.has(e.signalHash));
  const externalTenants = new Set<string>();
  const highRiskExternalTenants = new Set<string>();
  let deviceMatches = 0;
  let browserMatches = 0;

  for (const edge of matched) {
    if (!currentTenantId || edge.tenantId !== currentTenantId) {
      externalTenants.add(edge.tenantId);
      if (edge.outcome === 'high_risk' || edge.outcome === 'blocked' || edge.outcome === 'cancelled') {
        highRiskExternalTenants.add(edge.tenantId);
      }
    }
    if (edge.signalType === 'device_provider_id') deviceMatches += 1;
    if (edge.signalType === 'browser_signal_id') browserMatches += 1;
  }

  const matchedStoresCount = externalTenants.size;
  const highRiskLinkedStoresCount = highRiskExternalTenants.size;

  let sharedNetworkRisk: RiskTier = 'none';
  if (highRiskLinkedStoresCount >= 2) {
    sharedNetworkRisk = 'high';
  } else if (highRiskLinkedStoresCount === 1 || matchedStoresCount >= 3) {
    sharedNetworkRisk = 'medium';
  } else if (matchedStoresCount >= 1) {
    sharedNetworkRisk = 'low';
  }

  const sameDeviceLikely = deviceMatches > 0 || browserMatches > 0;
  const sameDeviceConfidence = deviceMatches > 0 ? 0.78 : browserMatches > 0 ? 0.56 : 0;

  return {
    matchedStoresCount,
    highRiskLinkedStoresCount,
    sharedSignalsCount: matched.length,
    sharedNetworkRisk,
    sameDeviceLikely,
    sameDeviceConfidence,
    ...(includeRawCrossStore
      ? {
          rawEdges: matched.slice(0, 50),
        }
      : {}),
  };
}
