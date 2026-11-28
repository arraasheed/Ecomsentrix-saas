import { Injectable, computed, inject, signal } from '@angular/core';
import { FirebaseService } from '../../../core/firebase/firebase.service';
import { FraudCheckResult, normalizeBdPhone } from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { TenantAdminService } from './tenant-admin.service';
import { TenantContentService } from './tenant-content.service';

export type FraudShieldTab = 'live_check' | 'risk_signals' | 'shield_rules' | 'review_queue' | 'providers';
export type FraudRiskLevel = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
export type FraudDataStatus = 'verified' | 'cached' | 'unverified' | 'degraded';
export type FraudDecisionAction = 'ALLOW' | 'REVIEW' | 'BLOCK';
export type RiskSignalCategory =
  | 'phone_courier'
  | 'ip_network'
  | 'device_browser'
  | 'email_identity'
  | 'shared_network';

export type VerificationChannelType = 'SMS' | 'WHATSAPP' | 'EMAIL';

export type VerificationStatus =
  | 'Configured'
  | 'Disabled'
  | 'Paused by Super Admin'
  | 'Quota exhausted'
  | 'Needs configuration'
  | 'Provider unavailable'
  | 'Verification sent'
  | 'Verified'
  | 'Expired'
  | 'Maximum attempts reached';

export type ProviderCategory = 'Courier' | 'IP / Network' | 'Device' | 'Email' | 'Identity' | 'Network';

export interface FraudQuotaSummary {
  tenantId: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  purchasedCredits: number;
  totalAvailable: number;
  allowOwnApiKey: boolean;
  resetAtDhaka: string;
}

export interface CheckSourceIndicator {
  id: string;
  label: string;
  labelBn: string;
  statusText: string;
  tone: 'emerald' | 'amber' | 'slate';
}

export interface RiskSignalItem {
  id: string;
  label: string;
  severity: FraudRiskLevel;
  category: RiskSignalCategory;
  detail?: string;
}

export interface CourierProviderStat {
  provider: string;
  status: 'Active' | 'Degraded' | 'Offline' | 'Unconfigured' | 'Quota Exhausted';
  latencyMs: number;
  live: boolean;
  message?: string;
}

export interface FraudLiveCheckResult {
  id: string;
  phone: string;
  maskedPhone: string;
  courierFilter: string;
  checkedAtLabel: string;
  latencyMs: number;
  riskScore: number;
  confidence: number;
  riskLevel: FraudRiskLevel;
  dataStatus: FraudDataStatus;
  recommendedDecision: FraudDecisionAction;
  appliedDecision?: FraudDecisionAction;
  summaryText: string;
  quotaExceeded?: boolean;
  crossStoreMatches?: number;
  sameDeviceLikely?: boolean;
  availableChannels?: ('sms' | 'whatsapp' | 'email')[];
  sources: CheckSourceIndicator[];
  courierSummary: {
    primaryProvider: string;
    deliveryRatePct: number;
    delivered: number;
    totalOrders: number;
    returnedFailed: number;
    lastDeliveryLabel: string;
  };
  providerStatuses: CourierProviderStat[];
  customerOverview: {
    customerId: string;
    name: string;
    orderId: string;
    maskedPhone: string;
    linkedEmail: string;
    locationIp: string;
    networkIsp: string;
    networkStatus: 'Normal' | 'VPN / Proxy' | 'Shared';
    deviceLabel: string;
    deviceStatus: 'Normal' | 'New Device' | 'Flagged';
  };
  keySignals: RiskSignalItem[];
  rawSource?: string;
}

export interface CustomerOrderRecord {
  orderId: string;
  dateLabel: string;
  courier: string;
  codAmountBdt: number;
  status: 'Delivered' | 'Returned' | 'Failed' | 'In Review';
}

export interface CustomerActivityItem {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  note?: string;
}

export interface CustomerVerificationItem {
  channel: VerificationChannelType;
  label: string;
  status: VerificationStatus | 'Not verified';
  timestampLabel: string;
}

export interface FraudCustomerProfile {
  customerId: string;
  orderId: string;
  name: string;
  phone: string;
  maskedPhone: string;
  email: string;
  locationIp: string;
  networkIsp: string;
  deviceLabel: string;
  riskScore: number;
  riskLevel: FraudRiskLevel;
  dataStatus?: FraudDataStatus;
  queueStatus: 'In Review' | 'Allowed' | 'Blocked' | 'Pending';
  signals: RiskSignalItem[];
  verifications: CustomerVerificationItem[];
  orderSummary: {
    totalOrders: number;
    delivered: number;
    returnedFailed: number;
    lastOrderLabel: string;
    courier: string;
    codAmountBdt: number;
  };
  orders: CustomerOrderRecord[];
  activityLog: CustomerActivityItem[];
}

export interface ReviewQueueItem {
  id: string;
  orderId: string;
  customerId: string;
  customerName: string;
  phone: string;
  maskedPhone: string;
  email: string;
  riskScore: number;
  riskLevel: FraudRiskLevel;
  keySignals: string[];
  source: 'Auto Rule' | 'Risk Engine' | 'Live Check' | 'Rule Match';
  queueAgeLabel: string;
  queueTimestamp: string;
  status: 'In Review' | 'Allowed' | 'Blocked' | 'Pending';
  codAmountBdt: number;
  courier: string;
  deliveryRatePct: number;
  totalOrders: number;
  deliveredOrders: number;
  failedOrders: number;
  locationIp: string;
  networkIsp: string;
  deviceLabel: string;
}

export interface RiskSignalDetection {
  id: string;
  timeLabel: string;
  phone: string;
  maskedPhone: string;
  courier: string;
  category: RiskSignalCategory;
  reason: string;
  riskScore: number;
  severity: FraudRiskLevel;
  actionLabel: 'Review' | 'Allow' | 'Block';
  customerId: string;
}

export interface ShieldEngineConfig {
  minSafeCourierRatePct: number;
  highRiskThresholdPct: number;
  mediumRiskThresholdPct: number;
  duplicateCooldownMin: number;
  highRiskAction: 'BLOCK' | 'REVIEW';
  mediumRiskAction: 'REVIEW' | 'ALLOW';
  lowRiskAction: 'ALLOW' | 'REVIEW';
  enableAutomatedShield: boolean;
  liveCourierCheckOnCheckout: boolean;
  autoBlockCodBelowThreshold: boolean;
  checkSharedFraudNetwork: boolean;
  logAllRiskDecisions: boolean;
}

export interface DetectionRule {
  id: string;
  name: string;
  signalType: 'Courier' | 'Network' | 'IP / Network' | 'Device' | 'Email' | 'Identity';
  condition: string;
  riskImpact: FraudRiskLevel;
  action: FraudDecisionAction;
  status: 'Active' | 'Paused';
  updatedAtLabel: string;
}

export interface RiskDataProvider {
  id: string;
  name: string;
  category: ProviderCategory;
  purpose: string;
  status: VerificationStatus;
  lastSyncLabel: string;
  maskedEndpoint: string;
  latencyMs?: number;
}

export interface VerificationChannelConfig {
  channel: VerificationChannelType;
  displayName: string;
  displayNameBn: string;
  subtitle: string;
  icon: string;
  enabled: boolean;
  status: VerificationStatus;
  provider: string;
  maskedSender: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  cooldownSeconds: number;
  maxAttempts: number;
  secretConfigured: boolean;
  lastHealthCheck: string;
  allowedBySuperAdmin: boolean;
}

export interface VerificationPolicy {
  preferredChannel: VerificationChannelType;
  fallbackOrder: string;
  requireFor: 'REVIEW_HIGH_BLOCK' | 'HIGH_BLOCK_ONLY' | 'BLOCKED_ONLY' | 'REVIEW_ONLY';
  enableManualFallback: boolean;
}

export interface VerifySendResponse {
  sent: boolean;
  challengeId?: string;
  channel: 'sms' | 'whatsapp' | 'email';
  status: string;
  expiresAt?: string;
  cooldownSeconds?: number;
  maxAttempts?: number;
  message: string;
}

export interface VerifyConfirmResponse {
  verified: boolean;
  status: string;
  attemptsRemaining?: number;
  message: string;
}

export const ALL_VERIFICATION_STATUSES: VerificationStatus[] = [
  'Configured',
  'Disabled',
  'Paused by Super Admin',
  'Quota exhausted',
  'Needs configuration',
  'Provider unavailable',
  'Verification sent',
  'Verified',
  'Expired',
  'Maximum attempts reached',
];

export function maskBdPhone(raw: string): string {
  const local = normalizeBdPhone(raw);
  if (local.length >= 10) {
    return `${local.slice(0, 5)}******${local.slice(-2)}`;
  }
  return raw;
}

interface BackendChannelItem {
  channel: 'sms' | 'whatsapp' | 'email';
  enabled: boolean;
  allowedBySuperAdmin: boolean;
  paused: boolean;
  provider: string;
  maskedSender: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  cooldownSeconds: number;
  maxAttempts: number;
  secretConfigured: boolean;
  status: string;
}

interface BackendCheckEvent {
  id: string;
  tenantId: string | null;
  phone: string;
  orderRef: string | null;
  riskScore: number;
  confidence: number;
  decision: 'allow' | 'review' | 'block';
  dataStatus: FraudDataStatus;
  successRate: number;
  totalParcels: number;
  delivered: number;
  cancelled: number;
  categories?: string[];
  reasons?: string[];
  couriers?: { name: string; total: number; delivered: number; cancelled: number; successRate: number }[];
  providerStatuses?: Record<string, { status: string; latencyMs: number; message?: string }>;
  latencyMs: number;
  cached?: boolean;
  createdAt: string;
}

interface BackendDecisionRecord {
  id: string;
  tenantId: string;
  phone: string;
  orderRef: string | null;
  decision: 'allow' | 'review' | 'block';
  note: string;
  actorEmail: string;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_CHANNEL_SHELLS: VerificationChannelConfig[] = [
  {
    channel: 'SMS',
    displayName: 'Phone OTP / SMS Gateway',
    displayNameBn: 'ফোন OTP / SMS গেটওয়ে',
    subtitle: 'OTP verification via SMS',
    icon: 'sms',
    enabled: false,
    status: 'Needs configuration',
    provider: 'SSL Wireless / Twilio BD',
    maskedSender: 'Not configured',
    dailyLimit: 0,
    usedToday: 0,
    remainingToday: 0,
    cooldownSeconds: 60,
    maxAttempts: 3,
    secretConfigured: false,
    lastHealthCheck: 'Pending setup',
    allowedBySuperAdmin: false,
  },
  {
    channel: 'WHATSAPP',
    displayName: 'WhatsApp Verification',
    displayNameBn: 'হোয়াটসঅ্যাপ ভেরিফিকেশন',
    subtitle: 'Send OTP via WhatsApp Business API',
    icon: 'chat',
    enabled: false,
    status: 'Needs configuration',
    provider: 'Meta WhatsApp Cloud',
    maskedSender: 'Not configured',
    dailyLimit: 0,
    usedToday: 0,
    remainingToday: 0,
    cooldownSeconds: 45,
    maxAttempts: 3,
    secretConfigured: false,
    lastHealthCheck: 'Pending setup',
    allowedBySuperAdmin: false,
  },
  {
    channel: 'EMAIL',
    displayName: 'Email Verification',
    displayNameBn: 'ইমেইল ভেরিফিকেশন',
    subtitle: 'OTP verification via Email Relay',
    icon: 'mail',
    enabled: false,
    status: 'Needs configuration',
    provider: 'SendGrid / SMTP Relay',
    maskedSender: 'Not configured',
    dailyLimit: 0,
    usedToday: 0,
    remainingToday: 0,
    cooldownSeconds: 90,
    maxAttempts: 5,
    secretConfigured: false,
    lastHealthCheck: 'Pending setup',
    allowedBySuperAdmin: false,
  },
];

@Injectable({ providedIn: 'root' })
export class FraudShieldService {
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly tenantContent = inject(TenantContentService);

  readonly checkingLive = signal(false);
  readonly loadingSummary = signal(false);
  readonly liveError = signal<string | null>(null);
  readonly checkHistory = signal<FraudLiveCheckResult[]>([]);
  readonly activeLiveResult = signal<FraudLiveCheckResult | null>(null);
  readonly reviewQueue = signal<ReviewQueueItem[]>([]);
  readonly recentDetections = signal<RiskSignalDetection[]>([]);
  readonly quotaSummary = signal<FraudQuotaSummary | null>(null);

  readonly resolvedTodayCount = signal(0);
  readonly totalChecksToday = signal(0);
  readonly providerUptimePct = signal(100);
  readonly avgResponseMs = signal(0);

  readonly engineConfig = signal<ShieldEngineConfig>({
    minSafeCourierRatePct: 65,
    highRiskThresholdPct: 80,
    mediumRiskThresholdPct: 50,
    duplicateCooldownMin: 15,
    highRiskAction: 'BLOCK',
    mediumRiskAction: 'REVIEW',
    lowRiskAction: 'ALLOW',
    enableAutomatedShield: true,
    liveCourierCheckOnCheckout: true,
    autoBlockCodBelowThreshold: false,
    checkSharedFraudNetwork: true,
    logAllRiskDecisions: true,
  });

  readonly detectionRules = signal<DetectionRule[]>([
    {
      id: 'rule_1',
      name: 'Low Courier Delivery Rate',
      signalType: 'Courier',
      condition: 'Delivery rate < 45%',
      riskImpact: 'HIGH',
      action: 'BLOCK',
      status: 'Active',
      updatedAtLabel: 'Built-in Policy',
    },
    {
      id: 'rule_2',
      name: 'Repeated Failed Delivery',
      signalType: 'Courier',
      condition: 'Cancelled parcels ≥ 4',
      riskImpact: 'HIGH',
      action: 'REVIEW',
      status: 'Active',
      updatedAtLabel: 'Built-in Policy',
    },
    {
      id: 'rule_3',
      name: 'Cross-Store Shared Risk Match',
      signalType: 'Network',
      condition: 'Hashed identifier flagged across ≥ 2 stores',
      riskImpact: 'MEDIUM',
      action: 'REVIEW',
      status: 'Active',
      updatedAtLabel: 'Built-in Policy',
    },
    {
      id: 'rule_4',
      name: 'VPN / Proxy / Bot Signals',
      signalType: 'IP / Network',
      condition: 'VPN, proxy, or automated bot detected',
      riskImpact: 'MEDIUM',
      action: 'REVIEW',
      status: 'Active',
      updatedAtLabel: 'Built-in Policy',
    },
  ]);

  readonly providers = signal<RiskDataProvider[]>([
    {
      id: 'prov_bd_courier',
      name: 'BD Courier API',
      category: 'Courier',
      purpose: 'Multi-courier parcel counts, delivered/cancelled rates & key pool rotation',
      status: 'Configured',
      lastSyncLabel: 'Ready',
      maskedEndpoint: 'bdcourier.com/api/courier-check',
    },
    {
      id: 'prov_elitemart',
      name: 'EliteMart Courier Check',
      category: 'Courier',
      purpose: 'Independent courier success-rate fallback & cross-verification',
      status: 'Configured',
      lastSyncLabel: 'Ready',
      maskedEndpoint: 'elitemartbd.com/wp-admin/admin-ajax.php',
    },
    {
      id: 'prov_fraudchecker',
      name: 'FraudChecker Link',
      category: 'Courier',
      purpose: 'Public parcel ratio & risk aggregation source',
      status: 'Configured',
      lastSyncLabel: 'Ready',
      maskedEndpoint: 'fraudchecker.link/free-fraud-checker',
    },
    {
      id: 'prov_central',
      name: 'Central Cross-Store Intelligence',
      category: 'Network',
      purpose: 'HMAC-hashed cross-store signal graph & store order history',
      status: 'Configured',
      lastSyncLabel: 'Built-in',
      maskedEndpoint: 'internal://central-signal-graph',
      latencyMs: 2,
    },
  ]);

  readonly verificationChannels = signal<VerificationChannelConfig[]>(DEFAULT_CHANNEL_SHELLS);

  readonly verificationPolicy = signal<VerificationPolicy>({
    preferredChannel: 'WHATSAPP',
    fallbackOrder: 'WHATSAPP → SMS → EMAIL',
    requireFor: 'REVIEW_HIGH_BLOCK',
    enableManualFallback: true,
  });

  readonly enabledVerificationChannels = computed(() =>
    this.verificationChannels().filter(
      (c) => c.enabled && c.allowedBySuperAdmin && c.secretConfigured,
    ),
  );

  readonly activeRulesCount = computed(
    () => this.detectionRules().filter((r) => r.status === 'Active').length,
  );
  readonly pausedRulesCount = computed(
    () => this.detectionRules().filter((r) => r.status === 'Paused').length,
  );

  readonly signalAnalytics = computed(() => {
    const detections = this.recentDetections();
    const total = detections.length;
    const high = detections.filter((d) => d.severity === 'HIGH').length;
    const medium = detections.filter((d) => d.severity === 'MEDIUM').length;
    const low = detections.filter((d) => d.severity === 'LOW' || d.severity === 'UNKNOWN').length;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);

    const reasonCounts = new Map<string, number>();
    for (const d of detections) {
      const key = d.reason.trim();
      if (!key) continue;
      reasonCounts.set(key, (reasonCounts.get(key) ?? 0) + 1);
    }
    const topReasons = Array.from(reasonCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([label, count]) => ({
        label,
        count,
        pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
        barWidth: total > 0 ? Math.max(8, Math.round((count / total) * 100)) : 0,
      }));

    return {
      total,
      high,
      medium,
      low,
      highPct: pct(high),
      mediumPct: pct(medium),
      lowPct: pct(low),
      sharedMatches: detections.filter((d) => d.category === 'shared_network').length,
      activeBlocks: this.reviewQueue().filter((q) => q.status === 'Blocked').length,
      topReasons,
    };
  });

  private async buildAuthHeaders(): Promise<Record<string, string>> {
    const token = this.fb.authBearerToken() || (await this.fb.getFirebaseIdToken(false));
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  /** Syncs initial tenant fraud config + hydrates live backend summary */
  syncFromTenantConfig(): void {
    const tenant = this.saas.activeTenant();
    const cfg = tenant?.fraudPublicConfig;
    if (cfg) {
      this.engineConfig.update((prev) => ({
        ...prev,
        minSafeCourierRatePct: cfg.minSafeSuccessRate ?? prev.minSafeCourierRatePct,
        duplicateCooldownMin: cfg.duplicateCooldownMinutes ?? prev.duplicateCooldownMin,
        liveCourierCheckOnCheckout: cfg.autoCheckOnCheckout ?? prev.liveCourierCheckOnCheckout,
        autoBlockCodBelowThreshold: cfg.blockHighRiskCod ?? prev.autoBlockCodBelowThreshold,
        enableAutomatedShield: cfg.enabled ?? prev.enableAutomatedShield,
      }));
    }
    if (tenant?.id) {
      void this.hydrateFromBackend(tenant.id);
    }
  }

  async hydrateFromBackend(tenantId?: string): Promise<void> {
    const tid = tenantId || this.saas.activeTenant()?.id;
    if (!tid) return;
    this.loadingSummary.set(true);
    try {
      const headers = await this.buildAuthHeaders();
      const resp = await fetch(`/api/v1/fraud/summary?tenantId=${encodeURIComponent(tid)}`, {
        method: 'GET',
        headers,
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        totalChecksToday?: number;
        providerUptimePct?: number;
        avgResponseMs?: number;
        recentEvents?: BackendCheckEvent[];
        decisions?: BackendDecisionRecord[];
        quota?: FraudQuotaSummary | null;
        verificationChannels?: { channels?: BackendChannelItem[]; fallbackOrder?: string[] } | null;
      };

      this.totalChecksToday.set(Number(data.totalChecksToday ?? 0));
      this.providerUptimePct.set(Number(data.providerUptimePct ?? 100));
      this.avgResponseMs.set(Number(data.avgResponseMs ?? 0));
      if (data.quota) {
        this.quotaSummary.set(data.quota);
      }
      if (data.verificationChannels?.channels) {
        this.applyBackendChannels(data.verificationChannels.channels);
      }

      const decisions = data.decisions ?? [];
      const decisionByPhone = new Map<string, BackendDecisionRecord>();
      for (const dec of decisions) {
        decisionByPhone.set(dec.phone, dec);
      }
      const todayPrefix = new Date().toISOString().slice(0, 10);
      this.resolvedTodayCount.set(
        decisions.filter(
          (d) =>
            (d.decision === 'allow' || d.decision === 'block') &&
            d.updatedAt.startsWith(todayPrefix),
        ).length,
      );

      const events = data.recentEvents ?? [];
      this.recentDetections.set(events.map((ev) => this.mapEventToDetection(ev)));

      // Hydrate session check history from recent backend checks
      if (events.length > 0 && this.checkHistory().length === 0) {
        this.checkHistory.set(events.slice(0, 10).map((ev) => this.mapApiResponseToLiveResult(ev)));
      }

      // Build review queue from real backend checks + manual decisions + store HOLD orders
      const queueMap = new Map<string, ReviewQueueItem>();
      for (const ev of events) {
        if (queueMap.has(ev.phone)) continue;
        const dec = decisionByPhone.get(ev.phone);
        const mappedStatus: ReviewQueueItem['status'] = dec
          ? dec.decision === 'allow'
            ? 'Allowed'
            : dec.decision === 'block'
              ? 'Blocked'
              : 'In Review'
          : ev.decision === 'allow'
            ? 'Allowed'
            : ev.decision === 'block'
              ? 'Blocked'
              : 'In Review';
        if (ev.decision === 'allow' && !dec) continue;

        queueMap.set(ev.phone, {
          id: ev.id,
          orderId: ev.orderRef || dec?.orderRef || `#CHK-${ev.phone.slice(-5)}`,
          customerId: `CUS-${ev.phone.slice(-6)}`,
          customerName: 'BD Customer',
          phone: ev.phone,
          maskedPhone: maskBdPhone(ev.phone),
          email: '—',
          riskScore: ev.riskScore,
          riskLevel: this.riskLevelFromScore(ev.riskScore, ev.dataStatus),
          keySignals: (ev.reasons && ev.reasons.length > 0 ? ev.reasons : ['Manual review triggered']).slice(0, 3),
          source: dec ? 'Auto Rule' : 'Risk Engine',
          queueAgeLabel: this.formatRelativeTime(ev.createdAt),
          queueTimestamp: this.formatShortDate(ev.createdAt),
          status: mappedStatus,
          codAmountBdt: 0,
          courier: ev.couriers?.[0]?.name || 'BD Courier',
          deliveryRatePct: Math.round(ev.successRate),
          totalOrders: ev.totalParcels,
          deliveredOrders: ev.delivered,
          failedOrders: ev.cancelled,
          locationIp: 'Bangladesh',
          networkIsp: 'BD Carrier Network',
          deviceLabel: 'Checkout / Web',
        });
      }

      for (const ord of this.tenantAdmin.orders()) {
        if (ord.orderStatus !== 'HOLD' && ord.fraudRiskLevel !== 'HIGH') continue;
        const phone = normalizeBdPhone(ord.customerPhone);
        if (!phone || queueMap.has(phone)) continue;
        const dec = decisionByPhone.get(phone);
        queueMap.set(phone, {
          id: `ord_${ord.id}`,
          orderId: `#${ord.orderNumber}`,
          customerId: `CUS-${phone.slice(-6)}`,
          customerName: ord.customerName,
          phone,
          maskedPhone: maskBdPhone(phone),
          email: '—',
          riskScore: ord.fraudSuccessRate !== undefined ? Math.max(0, 100 - Math.round(ord.fraudSuccessRate)) : 65,
          riskLevel: ord.fraudRiskLevel || 'MEDIUM',
          keySignals: [ord.note || 'Order placed on HOLD for verification'],
          source: 'Auto Rule',
          queueAgeLabel: 'Store Order',
          queueTimestamp: this.formatShortDate(ord.createdAt),
          status: dec
            ? dec.decision === 'allow'
              ? 'Allowed'
              : dec.decision === 'block'
                ? 'Blocked'
                : 'In Review'
            : 'In Review',
          codAmountBdt: ord.grandTotal,
          courier: ord.courierName || 'Pending Assignment',
          deliveryRatePct: Math.round(ord.fraudSuccessRate ?? 0),
          totalOrders: ord.previousOrderCount ?? 0,
          deliveredOrders: 0,
          failedOrders: 0,
          locationIp: 'Bangladesh',
          networkIsp: 'Checkout Session',
          deviceLabel: 'Storefront Order',
        });
      }

      this.reviewQueue.set(Array.from(queueMap.values()));
    } catch {
      // Non-fatal background hydration error
    } finally {
      this.loadingSummary.set(false);
    }
  }

  /**
   * Calls POST /api/v1/fraud/check with tenant context & auth headers.
   * Never fabricates fallback delivery counts or clean results on failure.
   */
  async runLiveCheck(phoneRaw: string, courierFilter = 'All Couriers'): Promise<FraudLiveCheckResult> {
    this.checkingLive.set(true);
    this.liveError.set(null);
    const phone = normalizeBdPhone(phoneRaw);
    const tenant = this.saas.activeTenant();
    try {
      const headers = await this.buildAuthHeaders();
      const resp = await fetch('/api/v1/fraud/check', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          phone,
          ...(tenant?.id ? { tenantId: tenant.id } : {}),
          courierFilter,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as FraudCheckResult & {
        error?: string;
        crossStoreMatches?: number;
        sameDeviceLikely?: boolean;
        quotaExceeded?: boolean;
      };
      if (!resp.ok) {
        const msg = data.error || `Fraud check failed (HTTP ${resp.status})`;
        this.liveError.set(msg);
        throw new Error(msg);
      }

      const result = this.mapApiResponseToLiveResult(data, courierFilter);
      this.activeLiveResult.set(result);
      this.checkHistory.update((list) => [
        result,
        ...list.filter((item) => item.id !== result.id).slice(0, 14),
      ]);
      this.updateProviderCatalogFromStatuses(data.providerStatuses);

      if (tenant?.id) {
        void this.hydrateFromBackend(tenant.id);
      }
      return result;
    } catch (err) {
      if (!this.liveError()) {
        this.liveError.set(err instanceof Error ? err.message : 'Unable to complete live fraud check.');
      }
      throw err;
    } finally {
      this.checkingLive.set(false);
    }
  }

  /** Maps to GET /api/v1/fraud/profile/:phone + GET /api/v1/fraud/checks/:phone */
  async fetchCustomerProfile(
    phoneRaw: string,
    fallbackItem?: ReviewQueueItem | FraudLiveCheckResult,
  ): Promise<FraudCustomerProfile> {
    const phone = normalizeBdPhone(phoneRaw);
    const tenantId = this.saas.activeTenant()?.id || '';
    const maskedPhone = maskBdPhone(phone);

    let profileData: Record<string, unknown> | null = null;
    let manualDecision: BackendDecisionRecord | null = null;
    let tenantOrders: Record<string, unknown>[] = [];
    let checks: BackendCheckEvent[] = [];
    let recentChallenges: { id: string; channel: string; status: string; createdAt: string; verifiedAt?: string | null }[] = [];

    try {
      const headers = await this.buildAuthHeaders();
      const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
      const [profResp, chkResp] = await Promise.all([
        fetch(`/api/v1/fraud/profile/${encodeURIComponent(phone)}${qs}`, { headers }),
        tenantId
          ? fetch(`/api/v1/fraud/checks/${encodeURIComponent(phone)}${qs}`, { headers })
          : Promise.resolve(null),
      ]);
      if (profResp.ok) {
        const body = (await profResp.json()) as {
          profile?: Record<string, unknown> | null;
          manualDecision?: BackendDecisionRecord | null;
          tenantOrders?: Record<string, unknown>[];
          recentChallenges?: typeof recentChallenges;
        };
        profileData = body.profile ?? null;
        manualDecision = body.manualDecision ?? null;
        tenantOrders = body.tenantOrders ?? [];
        recentChallenges = body.recentChallenges ?? [];
      }
      if (chkResp?.ok) {
        const chkBody = (await chkResp.json()) as { checks?: BackendCheckEvent[] };
        checks = chkBody.checks ?? [];
      }
    } catch {
      // Non-fatal: fallback to available live/queue object without inventing fake history
    }

    const latestCheck = checks[0];
    const riskScore =
      Number(profileData?.['riskScore'] ?? latestCheck?.riskScore ?? (fallbackItem?.riskScore ?? 0));
    const dataStatus =
      (profileData?.['dataStatus'] as FraudDataStatus | undefined) ??
      latestCheck?.dataStatus ??
      ('unverified' as FraudDataStatus);
    const riskLevel =
      (profileData?.['riskLevel'] as FraudRiskLevel | undefined) ??
      this.riskLevelFromScore(riskScore, dataStatus);

    const reasons =
      (profileData?.['reasons'] as string[] | undefined) ??
      latestCheck?.reasons ??
      (fallbackItem && 'keySignals' in fallbackItem && Array.isArray(fallbackItem.keySignals)
        ? typeof fallbackItem.keySignals[0] === 'string'
          ? (fallbackItem.keySignals as string[])
          : (fallbackItem.keySignals as RiskSignalItem[]).map((s) => s.label)
        : []);

    const signals: RiskSignalItem[] =
      reasons.length > 0
        ? reasons.map((r, idx) => ({
            id: `prof_sig_${idx}`,
            label: r,
            severity: riskLevel,
            category: this.categorizeReason(r),
          }))
        : [
            {
              id: 'prof_sig_none',
              label:
                dataStatus === 'unverified'
                  ? 'External courier telemetry unverified for this check'
                  : 'No adverse risk signals recorded',
              severity: dataStatus === 'unverified' ? 'MEDIUM' : 'LOW',
              category: 'phone_courier',
            },
          ];

    const totalOrders = Number(
      profileData?.['totalParcels'] ??
        latestCheck?.totalParcels ??
        (fallbackItem && 'orderSummary' in fallbackItem
          ? 0
          : fallbackItem && 'courierSummary' in fallbackItem
            ? fallbackItem.courierSummary.totalOrders
            : fallbackItem && 'totalOrders' in fallbackItem
              ? fallbackItem.totalOrders
              : 0),
    );
    const delivered = Number(
      profileData?.['delivered'] ??
        latestCheck?.delivered ??
        (fallbackItem && 'courierSummary' in fallbackItem
          ? fallbackItem.courierSummary.delivered
          : fallbackItem && 'deliveredOrders' in fallbackItem
            ? fallbackItem.deliveredOrders
            : 0),
    );
    const returnedFailed = Number(
      profileData?.['cancelled'] ??
        latestCheck?.cancelled ??
        Math.max(0, totalOrders - delivered),
    );

    const verifications: CustomerVerificationItem[] = (['SMS', 'WHATSAPP', 'EMAIL'] as const).map(
      (ch) => {
        const lower = ch.toLowerCase();
        const latestChallenge = recentChallenges.find((c) => c.channel === lower);
        const status: CustomerVerificationItem['status'] = latestChallenge
          ? latestChallenge.status === 'verified'
            ? 'Verified'
            : latestChallenge.status === 'sent' || latestChallenge.status === 'pending'
              ? 'Verification sent'
              : latestChallenge.status === 'expired'
                ? 'Expired'
                : 'Not verified'
          : 'Not verified';
        return {
          channel: ch,
          label: ch === 'SMS' ? 'Phone OTP / SMS' : ch === 'WHATSAPP' ? 'WhatsApp Verification' : 'Email Verification',
          status,
          timestampLabel: latestChallenge ? this.formatShortDate(latestChallenge.verifiedAt || latestChallenge.createdAt) : '—',
        };
      },
    );

    const mappedOrders: CustomerOrderRecord[] = tenantOrders.map((o) => {
      const st = String(o['orderStatus'] || 'PENDING');
      return {
        orderId: `#${String(o['orderNumber'] || o['id'] || '')}`,
        dateLabel: this.formatShortDate(o['createdAt']),
        courier: String(o['courierName'] || 'Store Order'),
        codAmountBdt: Number(o['grandTotal'] ?? 0),
        status:
          st === 'DELIVERED'
            ? 'Delivered'
            : st === 'RETURN'
              ? 'Returned'
              : st === 'CANCELLED'
                ? 'Failed'
                : 'In Review',
      };
    });

    const activityLog: CustomerActivityItem[] = [
      ...(manualDecision
        ? [
            {
              id: `dec_${manualDecision.id}`,
              timestamp: this.formatShortDate(manualDecision.updatedAt),
              actor: manualDecision.actorEmail,
              action: `Manual decision set to ${manualDecision.decision.toUpperCase()}`,
              note: manualDecision.note || undefined,
            },
          ]
        : []),
      ...checks.slice(0, 10).map((c) => ({
        id: c.id,
        timestamp: this.formatShortDate(c.createdAt),
        actor: 'Fraud Check Engine',
        action: `Score ${c.riskScore}/100 · Decision: ${c.decision.toUpperCase()} (${c.dataStatus})`,
        note: c.reasons?.[0] || `${c.latencyMs} ms`,
      })),
    ];

    const queueStatus: FraudCustomerProfile['queueStatus'] = manualDecision
      ? manualDecision.decision === 'allow'
        ? 'Allowed'
        : manualDecision.decision === 'block'
          ? 'Blocked'
          : 'In Review'
      : fallbackItem && 'status' in fallbackItem
        ? fallbackItem.status
        : 'In Review';

    return {
      customerId: `CUS-${phone.slice(-6)}`,
      orderId:
        (fallbackItem && 'orderId' in fallbackItem ? fallbackItem.orderId : '') ||
        mappedOrders[0]?.orderId ||
        `#CHK-${phone.slice(-5)}`,
      name:
        String(tenantOrders[0]?.['customerName'] || '') ||
        (fallbackItem && 'customerName' in fallbackItem ? fallbackItem.customerName : 'BD Customer'),
      phone,
      maskedPhone,
      email: fallbackItem && 'email' in fallbackItem ? fallbackItem.email : '—',
      locationIp: 'Bangladesh',
      networkIsp: 'BD Carrier Network',
      deviceLabel: 'Checkout / Web',
      riskScore,
      riskLevel,
      dataStatus,
      queueStatus,
      signals,
      verifications,
      orderSummary: {
        totalOrders,
        delivered,
        returnedFailed,
        lastOrderLabel: mappedOrders[0]?.dateLabel || this.formatShortDate(profileData?.['lastCheckedAt']),
        courier: mappedOrders[0]?.courier || 'BD Courier API',
        codAmountBdt: mappedOrders[0]?.codAmountBdt ?? 0,
      },
      orders: mappedOrders,
      activityLog,
    };
  }

  /** Maps to POST /api/v1/fraud/decision */
  async applyDecision(
    target: { customerId?: string; orderId?: string; phone?: string },
    decision: FraudDecisionAction,
    note?: string,
  ): Promise<void> {
    const tenantId = this.saas.activeTenant()?.id;
    const phone = normalizeBdPhone(target.phone || this.activeLiveResult()?.phone || '');
    if (!tenantId || !phone) {
      throw new Error('Store ID and valid BD mobile number are required.');
    }

    const headers = await this.buildAuthHeaders();
    const resp = await fetch('/api/v1/fraud/decision', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        tenantId,
        phone,
        decision: decision.toLowerCase(),
        orderRef: target.orderId,
        note: note?.trim() || '',
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    if (!resp.ok) {
      throw new Error(data.error || 'Unable to persist decision.');
    }

    const nextQueueStatus: ReviewQueueItem['status'] =
      decision === 'ALLOW' ? 'Allowed' : decision === 'BLOCK' ? 'Blocked' : 'In Review';

    this.reviewQueue.update((items) =>
      items.map((item) => {
        const match =
          (target.orderId && item.orderId === target.orderId) ||
          (target.customerId && item.customerId === target.customerId) ||
          item.phone === phone;
        return match ? { ...item, status: nextQueueStatus } : item;
      }),
    );

    const live = this.activeLiveResult();
    if (live && live.phone === phone) {
      this.activeLiveResult.set({
        ...live,
        appliedDecision: decision,
        recommendedDecision: decision,
      });
    }

    void this.hydrateFromBackend(tenantId);
  }

  async sendVerificationOtp(params: {
    phone?: string;
    email?: string;
    channel?: VerificationChannelType;
    orderRef?: string;
  }): Promise<VerifySendResponse> {
    const tenantId = this.saas.activeTenant()?.id;
    if (!tenantId) {
      throw new Error('No active store selected.');
    }
    const headers = await this.buildAuthHeaders();
    const resp = await fetch('/api/v1/fraud/verify/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        tenantId,
        ...(params.phone ? { phone: normalizeBdPhone(params.phone) } : {}),
        ...(params.email ? { email: params.email.trim() } : {}),
        ...(params.channel ? { channel: params.channel.toLowerCase() } : {}),
        ...(params.orderRef ? { orderRef: params.orderRef } : {}),
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as VerifySendResponse & { error?: string };
    if (!resp.ok && !data.status) {
      throw new Error(data.error || data.message || 'Unable to dispatch OTP.');
    }
    void this.hydrateFromBackend(tenantId);
    return data;
  }

  async confirmVerificationOtp(params: {
    challengeId: string;
    code: string;
  }): Promise<VerifyConfirmResponse> {
    const tenantId = this.saas.activeTenant()?.id;
    if (!tenantId) {
      throw new Error('No active store selected.');
    }
    const headers = await this.buildAuthHeaders();
    const resp = await fetch('/api/v1/fraud/verify/confirm', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        tenantId,
        challengeId: params.challengeId,
        code: params.code.trim(),
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as VerifyConfirmResponse & { error?: string };
    if (!resp.ok && !data.status) {
      throw new Error(data.error || data.message || 'Unable to verify OTP code.');
    }
    return data;
  }

  /** Persists Shield Engine Config to local signal + tenant fraudPublicConfig */
  async saveEngineConfig(next: ShieldEngineConfig): Promise<void> {
    this.engineConfig.set(next);
    await this.tenantContent.saveFraudShieldRules({
      enabled: next.enableAutomatedShield,
      autoCheckOnCheckout: next.liveCourierCheckOnCheckout,
      blockHighRiskCod: next.autoBlockCodBelowThreshold,
      minSafeSuccessRate: next.minSafeCourierRatePct,
      autoHoldBelowRate: Math.max(0, Math.min(95, 100 - next.highRiskThresholdPct)),
      duplicateCooldownMinutes: next.duplicateCooldownMin,
    });
  }

  toggleRuleStatus(ruleId: string): void {
    this.detectionRules.update((rules) =>
      rules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              status: r.status === 'Active' ? 'Paused' : 'Active',
              updatedAtLabel: 'Just now',
            }
          : r,
      ),
    );
  }

  addDetectionRule(rule: Omit<DetectionRule, 'id' | 'updatedAtLabel'>): void {
    this.detectionRules.update((rules) => [
      {
        ...rule,
        id: `rule_${Date.now()}`,
        updatedAtLabel: 'Just now',
      },
      ...rules,
    ]);
  }

  deleteDetectionRule(ruleId: string): void {
    this.detectionRules.update((rules) => rules.filter((r) => r.id !== ruleId));
  }

  /** Verification Channel toggle persisted via PUT /api/v1/fraud/verification-channels/:channel */
  async toggleVerificationChannel(channel: VerificationChannelType): Promise<{ ok: boolean; reason?: string }> {
    const current = this.verificationChannels().find((c) => c.channel === channel);
    if (!current) return { ok: false, reason: 'Channel not found' };
    if (!current.allowedBySuperAdmin) {
      return { ok: false, reason: 'Paused by Super Admin' };
    }
    if (!current.secretConfigured) {
      return { ok: false, reason: 'Needs configuration — Super Admin credentials required' };
    }
    const tenantId = this.saas.activeTenant()?.id;
    if (!tenantId) return { ok: false, reason: 'No active store selected' };

    const nextEnabled = !current.enabled;
    const headers = await this.buildAuthHeaders();
    const resp = await fetch(`/api/v1/fraud/verification-channels/${channel.toLowerCase()}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ tenantId, enabled: nextEnabled }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      error?: string;
      policy?: { channels?: BackendChannelItem[] };
    };
    if (!resp.ok) {
      return { ok: false, reason: data.error || 'Failed to toggle channel' };
    }
    if (data.policy?.channels) {
      this.applyBackendChannels(data.policy.channels);
    }
    return { ok: true };
  }

  updateVerificationChannel(
    channel: VerificationChannelType,
    patch: Partial<Pick<VerificationChannelConfig, 'cooldownSeconds' | 'maxAttempts' | 'provider'>>,
  ): void {
    this.verificationChannels.update((list) =>
      list.map((c) =>
        c.channel === channel
          ? {
              ...c,
              ...patch,
              lastHealthCheck: 'Updated',
            }
          : c,
      ),
    );
  }

  testVerificationChannel(channel: VerificationChannelType): VerificationStatus {
    const current = this.verificationChannels().find((c) => c.channel === channel);
    if (!current) return 'Provider unavailable';
    if (!current.allowedBySuperAdmin) return 'Paused by Super Admin';
    if (!current.secretConfigured) return 'Needs configuration';
    if (current.remainingToday <= 0) return 'Quota exhausted';
    return current.enabled ? 'Configured' : 'Disabled';
  }

  addProvider(item: Omit<RiskDataProvider, 'id' | 'lastSyncLabel'>): void {
    this.providers.update((list) => [
      {
        ...item,
        id: `prov_${Date.now()}`,
        lastSyncLabel: item.status === 'Configured' ? 'Ready' : '—',
      },
      ...list,
    ]);
  }

  async testAllProviders(): Promise<void> {
    const tenantId = this.saas.activeTenant()?.id;
    if (tenantId) {
      await this.hydrateFromBackend(tenantId);
    }
  }

  private applyBackendChannels(channels: BackendChannelItem[]): void {
    const meta: Record<VerificationChannelType, { displayName: string; displayNameBn: string; subtitle: string; icon: string }> = {
      SMS: {
        displayName: 'Phone OTP / SMS Gateway',
        displayNameBn: 'ফোন OTP / SMS গেটওয়ে',
        subtitle: 'OTP verification via SMS',
        icon: 'sms',
      },
      WHATSAPP: {
        displayName: 'WhatsApp Verification',
        displayNameBn: 'হোয়াটসঅ্যাপ ভেরিফিকেশন',
        subtitle: 'Send OTP via WhatsApp Business API',
        icon: 'chat',
      },
      EMAIL: {
        displayName: 'Email Verification',
        displayNameBn: 'ইমেইল ভেরিফিকেশন',
        subtitle: 'OTP verification via Email Relay',
        icon: 'mail',
      },
    };
    const mapped: VerificationChannelConfig[] = channels.map((c) => {
      const upper = c.channel.toUpperCase() as VerificationChannelType;
      const m = meta[upper];
      return {
        channel: upper,
        displayName: m.displayName,
        displayNameBn: m.displayNameBn,
        subtitle: m.subtitle,
        icon: m.icon,
        enabled: Boolean(c.enabled),
        status: (c.status as VerificationStatus) || 'Needs configuration',
        provider: c.provider,
        maskedSender: c.maskedSender || 'Not configured',
        dailyLimit: Number(c.dailyLimit ?? 0),
        usedToday: Number(c.usedToday ?? 0),
        remainingToday: Number(c.remainingToday ?? 0),
        cooldownSeconds: Number(c.cooldownSeconds ?? 60),
        maxAttempts: Number(c.maxAttempts ?? 3),
        secretConfigured: Boolean(c.secretConfigured),
        lastHealthCheck: c.secretConfigured ? 'Verified Config' : 'Pending setup',
        allowedBySuperAdmin: Boolean(c.allowedBySuperAdmin),
      };
    });
    this.verificationChannels.set(mapped);
  }

  private updateProviderCatalogFromStatuses(
    statuses?: Record<string, { status: string; latencyMs: number; message?: string }>,
  ): void {
    if (!statuses) return;
    const idMap: Record<string, string> = {
      bd_courier_api: 'prov_bd_courier',
      elitemart: 'prov_elitemart',
      fraudchecker_link: 'prov_fraudchecker',
      central_intelligence: 'prov_central',
    };
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    this.providers.update((list) =>
      list.map((p) => {
        const matchedEntry = Object.entries(statuses).find(([k]) => idMap[k] === p.id);
        if (!matchedEntry) return p;
        const [, info] = matchedEntry;
        const nextStatus: VerificationStatus =
          info.status === 'ok'
            ? 'Configured'
            : info.status === 'unconfigured'
              ? 'Needs configuration'
              : info.status === 'provider_quota_exhausted'
                ? 'Quota exhausted'
                : 'Provider unavailable';
        return {
          ...p,
          status: nextStatus,
          latencyMs: info.latencyMs,
          lastSyncLabel: `${nowTime} (${info.latencyMs} ms)`,
        };
      }),
    );
  }

  private mapApiResponseToLiveResult(
    apiRes: (FraudCheckResult & { crossStoreMatches?: number; sameDeviceLikely?: boolean; quotaExceeded?: boolean }) | BackendCheckEvent,
    courierFilter = 'All Couriers',
  ): FraudLiveCheckResult {
    const phone = normalizeBdPhone(apiRes.phone);
    const maskedPhone = maskBdPhone(phone);
    const latencyMs = Number(apiRes.latencyMs ?? 0);
    const totalOrders = Number(apiRes.totalParcels ?? 0);
    const delivered = Number(apiRes.delivered ?? 0);
    const returnedFailed = Number(apiRes.cancelled ?? Math.max(0, totalOrders - delivered));
    const deliveryRatePct = Math.round(Number(apiRes.successRate ?? 0));
    const dataStatus: FraudDataStatus = (apiRes.dataStatus as FraudDataStatus) || 'unverified';
    const riskScore = Math.max(0, Math.min(100, Math.round(Number(apiRes.riskScore ?? 0))));
    const confidence = Math.max(0, Math.min(100, Math.round(Number(apiRes.confidence ?? 0))));
    const riskLevel = this.riskLevelFromScore(riskScore, dataStatus);
    const recommendedDecision: FraudDecisionAction =
      apiRes.decision === 'block'
        ? 'BLOCK'
        : apiRes.decision === 'review'
          ? 'REVIEW'
          : 'ALLOW';

    const reasons = apiRes.reasons ?? [];
    const signals: RiskSignalItem[] =
      reasons.length > 0
        ? reasons.map((label, idx) => ({
            id: `sig_${Date.now()}_${idx}`,
            label,
            severity: riskLevel,
            category: this.categorizeReason(label),
          }))
        : [
            {
              id: `sig_${Date.now()}_0`,
              label:
                dataStatus === 'unverified'
                  ? 'External courier telemetry unverified — manual review recommended'
                  : 'No adverse fraud risk signals detected',
              severity: dataStatus === 'unverified' ? 'MEDIUM' : 'LOW',
              category: 'phone_courier',
            },
          ];

    const providerLabelMap: Record<string, string> = {
      bd_courier_api: 'BD Courier API',
      elitemart: 'EliteMart Courier',
      fraudchecker_link: 'FraudChecker Link',
      central_intelligence: 'Central Intelligence',
    };

    const providerStatuses: CourierProviderStat[] = Object.entries(apiRes.providerStatuses ?? {}).map(
      ([k, v]) => ({
        provider: providerLabelMap[k] || k,
        status:
          v.status === 'ok'
            ? 'Active'
            : v.status === 'timeout' || v.status === 'degraded'
              ? 'Degraded'
              : v.status === 'unconfigured'
                ? 'Unconfigured'
                : v.status === 'provider_quota_exhausted'
                  ? 'Quota Exhausted'
                  : 'Offline',
        latencyMs: Number(v.latencyMs ?? 0),
        live: v.status === 'ok',
        message: v.message,
      }),
    );

    const primaryProvider =
      courierFilter && courierFilter !== 'All Couriers'
        ? courierFilter
        : apiRes.couriers?.[0]?.name || '4-Source Fraud Engine';

    const crossMatches = 'crossStoreMatches' in apiRes ? Number(apiRes.crossStoreMatches ?? 0) : 0;
    const sameDevice = 'sameDeviceLikely' in apiRes ? Boolean(apiRes.sameDeviceLikely) : false;
    const quotaExceeded = 'quotaExceeded' in apiRes ? Boolean(apiRes.quotaExceeded) : false;
    const checkedIso = 'checkedAt' in apiRes ? apiRes.checkedAt : apiRes.createdAt;
    const checkedLabel = `${latencyMs} ms · ${this.formatShortDate(checkedIso)}`;

    const summaryText = quotaExceeded
      ? 'Daily tenant fraud check quota reached. Using central intelligence only — contact Super Admin to expand daily quota or grant credits.'
      : dataStatus === 'unverified'
        ? 'External courier providers did not return verified history (timeout/unconfigured/unavailable). Marked Unverified.'
        : recommendedDecision === 'BLOCK'
          ? reasons[0] || 'High risk detected from multi-source courier and signal evaluation.'
          : recommendedDecision === 'REVIEW'
            ? reasons[0] || 'Moderate risk or unverified signals detected. OTP verification recommended before dispatch.'
            : 'Low risk customer profile verified across active courier and central intelligence signals.';

    return {
      id: 'id' in apiRes ? apiRes.id : `chk_${Date.now()}_${phone.slice(-4)}`,
      phone,
      maskedPhone,
      courierFilter: primaryProvider,
      checkedAtLabel: checkedLabel,
      latencyMs,
      riskScore,
      confidence,
      riskLevel,
      dataStatus,
      recommendedDecision,
      summaryText,
      quotaExceeded,
      crossStoreMatches: crossMatches,
      sameDeviceLikely: sameDevice,
      availableChannels: 'availableChannels' in apiRes ? apiRes.availableChannels : undefined,
      sources: [
        {
          id: 'phone',
          label: 'Phone Format',
          labelBn: 'ফোন নম্বর',
          statusText: 'Normalized BD',
          tone: 'emerald',
        },
        {
          id: 'courier',
          label: 'Courier History',
          labelBn: 'কুরিয়ার হিস্ট্রি',
          statusText:
            dataStatus === 'verified'
              ? 'Verified'
              : dataStatus === 'cached'
                ? 'Central Cache'
                : dataStatus === 'degraded'
                  ? 'Partial'
                  : 'Unverified',
          tone: dataStatus === 'verified' || dataStatus === 'cached' ? 'emerald' : 'amber',
        },
        {
          id: 'ip',
          label: 'IP & Network',
          labelBn: 'IP ও নেটওয়ার্ক',
          statusText: riskLevel === 'HIGH' ? 'Risk Signal' : 'Checked',
          tone: riskLevel === 'HIGH' ? 'amber' : 'emerald',
        },
        {
          id: 'device',
          label: 'Device Check',
          labelBn: 'ডিভাইস চেক',
          statusText: sameDevice ? 'Device Linked' : 'Checked',
          tone: sameDevice ? 'amber' : 'slate',
        },
        {
          id: 'shared',
          label: 'Shared Network',
          labelBn: 'শেয়ার্ড নেটওয়ার্ক',
          statusText: crossMatches > 0 ? `${crossMatches} store(s)` : 'No match',
          tone: crossMatches > 0 ? 'amber' : 'emerald',
        },
      ],
      courierSummary: {
        primaryProvider,
        deliveryRatePct,
        delivered,
        totalOrders,
        returnedFailed,
        lastDeliveryLabel: this.formatShortDate(checkedIso),
      },
      providerStatuses,
      customerOverview: {
        customerId: `CUS-${phone.slice(-6)}`,
        name: 'BD Customer',
        orderId: 'orderRef' in apiRes && apiRes.orderRef ? apiRes.orderRef : `CHK-${phone.slice(-5)}`,
        maskedPhone,
        linkedEmail: '—',
        locationIp: 'Bangladesh',
        networkIsp: 'Carrier & IP Signals',
        networkStatus: 'Normal',
        deviceLabel: 'Checkout / Admin Lookup',
        deviceStatus: sameDevice ? 'Flagged' : 'Normal',
      },
      keySignals: signals,
      rawSource: 'source' in apiRes ? apiRes.source : 'CENTRAL_CACHE',
    };
  }

  private mapEventToDetection(ev: BackendCheckEvent): RiskSignalDetection {
    const firstReason = ev.reasons?.[0] || `Check status: ${ev.dataStatus}`;
    const sev = this.riskLevelFromScore(ev.riskScore, ev.dataStatus);
    return {
      id: ev.id,
      timeLabel: this.formatShortDate(ev.createdAt),
      phone: ev.phone,
      maskedPhone: maskBdPhone(ev.phone),
      courier: ev.couriers?.[0]?.name || 'BD Courier API',
      category: this.categorizeReason(firstReason),
      reason: firstReason,
      riskScore: ev.riskScore,
      severity: sev,
      actionLabel: ev.decision === 'allow' ? 'Allow' : ev.decision === 'block' ? 'Block' : 'Review',
      customerId: `CUS-${ev.phone.slice(-6)}`,
    };
  }

  private riskLevelFromScore(score: number, dataStatus?: string): FraudRiskLevel {
    if (dataStatus === 'unverified' && score < 50) return 'UNKNOWN';
    if (score >= 70) return 'HIGH';
    if (score >= 40) return 'MEDIUM';
    return 'LOW';
  }

  private categorizeReason(reason: string): RiskSignalCategory {
    const low = reason.toLowerCase();
    if (low.includes('cross-store') || low.includes('shared') || low.includes('store')) {
      return 'shared_network';
    }
    if (low.includes('device') || low.includes('browser') || low.includes('incognito')) {
      return 'device_browser';
    }
    if (low.includes('ip') || low.includes('vpn') || low.includes('proxy') || low.includes('bot')) {
      return 'ip_network';
    }
    if (low.includes('email')) {
      return 'email_identity';
    }
    return 'phone_courier';
  }

  private formatShortDate(val: unknown): string {
    if (!val) return '—';
    const ms = typeof val === 'string' || typeof val === 'number' ? Date.parse(String(val)) : Number.NaN;
    if (!Number.isFinite(ms)) return '—';
    return new Date(ms).toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private formatRelativeTime(iso: string): string {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return 'Recent';
    const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60_000));
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return `${Math.round(diffHr / 24)}d ago`;
  }
}
