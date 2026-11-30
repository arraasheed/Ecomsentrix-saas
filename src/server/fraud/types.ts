export type FraudDecision = 'allow' | 'review' | 'block';
export type FraudDataStatus = 'verified' | 'cached' | 'unverified' | 'degraded';
export type RiskSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

export type ProviderRunStatus =
  | 'success'
  | 'empty'
  | 'awaiting_token'
  | 'timeout'
  | 'blocked'
  | 'schema_changed'
  | 'error'
  | 'provider_quota_exhausted';

export type RiskSignalCategory =
  | 'phone_risk'
  | 'ip_risk'
  | 'device_risk'
  | 'vpn_proxy_risk'
  | 'email_risk'
  | 'shared_network_risk'
  | 'bot_automation_risk'
  | 'courier_history_risk'
  | 'order_frequency_risk'
  | 'gibberish_input_risk'
  | 'privacy_context';

export type VerificationChannelName = 'sms' | 'whatsapp' | 'email';

export type VerificationStatusLabel =
  | 'Configured'
  | 'Disabled'
  | 'Paused by Super Admin'
  | 'Quota exhausted'
  | 'Auto (Awaiting Token)'
  | 'Needs configuration'
  | 'Provider unavailable'
  | 'Verification sent'
  | 'Verified'
  | 'Expired'
  | 'Maximum attempts reached';

export interface CourierStatRow {
  courier: string;
  canonicalCourier: string;
  orders: number;
  delivery: number;
  cancel: number;
  successRate: number;
  source: string;
}

export interface ProviderOutcome {
  provider: string;
  status: ProviderRunStatus;
  latencyMs: number;
  rowCount: number;
  rows: CourierStatRow[];
  note?: string;
}

export interface FraudProfileRecord {
  id: string;
  phone: string; // canonical 11-digit BD mobile (restricted to authorized admins)
  phoneHash: string;
  maskedPhone: string;
  totalOrders: number;
  totalDelivery: number;
  totalCancel: number;
  successRate: number;
  riskScore: number;
  confidence: number;
  riskLevel: RiskSeverity;
  decision: FraudDecision;
  manualDecision: FraudDecision | null;
  manualDecisionNote: string | null;
  manualDecisionBy: string | null;
  manualDecisionAt: string | null;
  dataStatus: FraudDataStatus;
  categories: RiskSignalCategory[];
  reasons: string[];
  courierSummary: CourierStatRow[];
  lastProviders: Omit<ProviderOutcome, 'rows'>[];
  lastCheckedAt: string;
  updatedAt: string;
}

export interface FraudCheckEventRecord {
  id: string;
  tenantId: string;
  actorUid: string | null;
  orderRef: string | null;
  phoneHash: string;
  maskedPhone: string;
  mode: 'admin' | 'checkout';
  checkType: 'manual' | 'checkout' | 'order_confirm';
  riskScore: number;
  confidence: number;
  decision: FraudDecision;
  dataStatus: FraudDataStatus;
  categories: RiskSignalCategory[];
  reasons: string[];
  totalOrders: number;
  totalDelivery: number;
  totalCancel: number;
  successRate: number;
  courierSummary: CourierStatRow[];
  providerStatuses: Omit<ProviderOutcome, 'rows'>[];
  latencyMs: number;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  tenantId: string | null; // null = platform pool
  courierName: string;
  encryptedKey: string;
  maskedPreview: string;
  allocationType: 'platform' | 'purchased';
  planReference: string | null;
  dailyLimit: number;
  usageCount: number;
  lastResetDate: string;
  status: 'active' | 'paused' | 'revoked';
  failureCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TenantQuotaRecord {
  tenantId: string;
  dailyLimit: number;
  purchasedCreditsRemaining: number;
  allowTenantPurchasedKeys: boolean;
  updatedAt: string;
}

export interface TenantCheckQuotaLedger {
  key: string; // `${tenantId}::${dhakaDate}`
  tenantId: string;
  date: string;
  usedCount: number;
  dailyLimitSnapshot: number;
  requestHashes: string[]; // idempotent check ledger against rapid retry bypass
  updatedAt: string;
}

export interface CreditAllocationRecord {
  id: string;
  tenantId: string;
  creditsAdded: number;
  planReference: string;
  expiresAt: string | null;
  grantedByEmail: string;
  createdAt: string;
}

export interface VerificationChannelServerRecord {
  id: string;
  tenantId: string;
  channel: VerificationChannelName;
  provider: string;
  sender: string;
  endpoint: string;
  encryptedSecret: string;
  secretConfigured: boolean;
  secretPreview: string | null;
  templateId: string;
  allowedBySuperAdmin: boolean;
  enabled: boolean;
  status: VerificationStatusLabel;
  dailyLimit: number;
  usedToday: number;
  lastResetDate: string;
  cooldownSeconds: number;
  maxAttempts: number;
  lastHealthCheck: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface TenantVerificationPolicyRecord {
  tenantId: string;
  preferredChannel: VerificationChannelName;
  fallbackOrder: VerificationChannelName[];
  requireFor: 'REVIEW_HIGH_BLOCK' | 'HIGH_BLOCK_ONLY' | 'BLOCK_ONLY' | 'REVIEW_ONLY';
  enableManualFallback: boolean;
  updatedAt: string;
}

export interface VerificationChallengeRecord {
  id: string;
  tenantId: string;
  channel: VerificationChannelName;
  destinationHash: string;
  maskedDestination: string;
  purpose: 'fraud_review' | 'checkout_verify';
  codeHash: string;
  status: 'pending' | 'verified' | 'expired' | 'failed' | 'cancelled';
  attempts: number;
  maxAttempts: number;
  ipHash: string;
  expiresAt: number;
  verifiedAt: string | null;
  createdAt: string;
}

export interface SignalGraphEdgeRecord {
  id: string;
  signalType: 'phone_hash' | 'email_hash' | 'ip_hash' | 'device_provider_id' | 'browser_signal_id';
  signalHash: string;
  tenantId: string;
  customerProfileId: string;
  outcome: 'clean' | 'review' | 'failed_order' | 'blocked';
  confidence: number;
  source: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface TenantShieldRuleRecord {
  id: string;
  tenantId: string;
  name: string;
  signalType: 'Phone / Courier' | 'Device / Browser' | 'Shared Network' | 'IP / VPN';
  condition: string;
  threshold: string;
  action: FraudDecision;
  status: 'Active' | 'Paused';
  triggersCount: number;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  tenantId: string | null;
  actorUid: string | null;
  actorRole: 'super_admin' | 'store_admin' | 'system' | 'checkout';
  action: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface TenantThresholdPolicy {
  tenantId: string;
  enableAutomatedShield: boolean;
  liveCourierCheckOnCheckout: boolean;
  autoBlockCodBelowThreshold: boolean;
  minSafeCourierRatePct: number;
  highRiskThresholdPct: number;
  mediumRiskThresholdPct: number;
  duplicateCooldownMin: number;
  highRiskAction: 'BLOCK' | 'REVIEW';
  mediumRiskAction: 'REVIEW' | 'ALLOW';
  lowRiskAction: 'ALLOW' | 'REVIEW';
  checkSharedFraudNetwork: boolean;
  logAllRiskDecisions: boolean;
  enableVpnProxyCheck: boolean;
  vpnProxyAction: 'REVIEW' | 'BLOCK';
  enableGibberishFilter: boolean;
  enableOrderFrequencyLimit: boolean;
  maxOrdersPerWindow: number;
  orderFrequencyWindowMin: number;
  requirePartialAdvanceOnRisk: boolean;
  updatedAt: string;
}

export interface TelegramStoreAlertConfig {
  tenantId: string;
  enabled: boolean;
  encryptedBotToken: string;
  maskedTokenPreview: string | null;
  chatId: string;
  notifyNewOrder: boolean;
  notifyIncompleteOrder: boolean;
  notifyBlockedFraud: boolean;
  updatedAt: string;
}

export interface OrderAttemptRecord {
  tenantId: string;
  phoneHash: string;
  ipHash: string;
  deviceHash: string | null;
  createdAtMs: number;
}

export interface FraudDatabaseSnapshot {
  version: 1;
  profiles: FraudProfileRecord[];
  events: FraudCheckEventRecord[];
  apiKeys: ApiKeyRecord[];
  tenantQuotas: TenantQuotaRecord[];
  quotaLedger: TenantCheckQuotaLedger[];
  creditAllocations: CreditAllocationRecord[];
  verificationChannels: VerificationChannelServerRecord[];
  verificationPolicies: TenantVerificationPolicyRecord[];
  challenges: VerificationChallengeRecord[];
  signalEdges: SignalGraphEdgeRecord[];
  shieldRules: TenantShieldRuleRecord[];
  tenantPolicies?: TenantThresholdPolicy[];
  telegramConfigs?: TelegramStoreAlertConfig[];
  orderAttempts?: OrderAttemptRecord[];
  auditLogs: AuditLogRecord[];
}
