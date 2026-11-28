import { randomBytes } from 'node:crypto';
import {
  ApiKeyStoreState,
  claimApiKey,
  claimTenantCheckQuota,
  markApiKeyProviderStatus,
  releaseApiKeyQuota,
} from './courier-api-manager';
import {
  CrossStoreNetworkSummary,
  FraudDataStatus,
  FraudDecision,
  RiskCategory,
  SignalEdgeRecord,
  classifySignals,
  hashSignalIdentifier,
  summarizeCrossStoreNetwork,
  upsertSignalEdges,
} from './risk-signals';
import { VerificationChannelName, VerificationStoreState, getPublicVerificationPolicy } from './verification-channels';

export type ProviderStatusCode =
  | 'success'
  | 'empty'
  | 'timeout'
  | 'blocked'
  | 'schema_changed'
  | 'error'
  | 'provider_quota_exhausted';

export interface CourierStatRow {
  courier: string;
  orders: number;
  delivery: number;
  cancel: number;
  rate: string;
}

export interface ProviderExecutionReport {
  provider: 'bd_courier_api' | 'elitemart' | 'fraudchecker_link' | 'central_intelligence';
  status: ProviderStatusCode;
  latencyMs: number;
  trustWeight: number;
  rows: CourierStatRow[];
  message?: string;
}

export interface FraudProfileRecord {
  phone: string;
  phoneHash: string;
  riskScore: number;
  confidence: number;
  decision: FraudDecision;
  dataStatus: FraudDataStatus;
  successRate: number;
  totalParcels: number;
  delivered: number;
  cancelled: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
  categories: RiskCategory[];
  reasons: string[];
  couriers: {
    name: string;
    total: number;
    delivered: number;
    cancelled: number;
    successRate: number;
  }[];
  providerStatuses: Record<string, { status: ProviderStatusCode; latencyMs: number; message?: string }>;
  lastCheckedAt: string;
  expiresAtMs: number;
}

export interface FraudCheckEventRecord {
  id: string;
  tenantId: string | null;
  phone: string;
  phoneHash: string;
  orderRef?: string | null;
  riskScore: number;
  confidence: number;
  decision: FraudDecision;
  dataStatus: FraudDataStatus;
  successRate: number;
  totalParcels: number;
  delivered: number;
  cancelled: number;
  categories: RiskCategory[];
  reasons: string[];
  couriers: FraudProfileRecord['couriers'];
  providerStatuses: FraudProfileRecord['providerStatuses'];
  latencyMs: number;
  cached: boolean;
  createdAt: string;
}

export interface FraudDecisionRecord {
  id: string;
  tenantId: string;
  phone: string;
  phoneHash: string;
  orderRef?: string | null;
  decision: FraudDecision;
  note: string;
  actorUid: string;
  actorEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface FraudEngineStoreState extends ApiKeyStoreState, VerificationStoreState {
  fraudProfiles: Record<string, FraudProfileRecord>;
  fraudCheckEvents: FraudCheckEventRecord[];
  signalEdges: SignalEdgeRecord[];
  fraudDecisions: FraudDecisionRecord[];
}

export interface CheckFraudInput {
  phone: string;
  tenantId?: string | null;
  orderRef?: string | null;
  courierFilter?: string | null;
  email?: string | null;
  ipAddress?: string | null;
  deviceProviderId?: string | null;
  browserSignalId?: string | null;
  incognito?: boolean;
  privacyBrowser?: boolean;
  vpnProxy?: 'none' | 'detected' | 'unknown';
  bot?: 'none' | 'detected' | 'unknown';
  sharedCarrierIp?: boolean;
  tenantPurchasedApiKey?: string | null;
  tenantOrders?: Record<string, unknown>[];
  forceRefresh?: boolean;
}

export interface FraudCheckFullResult {
  phone: string;
  phoneHash: string;
  successRate: number;
  totalParcels: number;
  delivered: number;
  cancelled: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
  source: 'LIVE_API' | 'CENTRAL_CACHE' | 'MULTI_SOURCE' | 'UNVERIFIED';
  riskScore: number;
  confidence: number;
  decision: FraudDecision;
  dataStatus: FraudDataStatus;
  categories: RiskCategory[];
  reasons: string[];
  verificationRequired: boolean;
  availableChannels: VerificationChannelName[];
  couriers: FraudProfileRecord['couriers'];
  providerStatuses: FraudProfileRecord['providerStatuses'];
  sourceRows?: ProviderExecutionReport[];
  crossStoreSummary: CrossStoreNetworkSummary;
  quotaExceeded?: boolean;
  latencyMs: number;
  checkedAt: string;
}

const BENGALI_TO_ASCII: Record<string, string> = {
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

const CACHE_TTL_MS = 15 * 60 * 1000;
const PER_PROVIDER_TIMEOUT_MS = 3200;
const HARD_TOTAL_DEADLINE_MS = 5000;

interface CircuitBreakerState {
  failures: number;
  openUntilMs: number;
}

const circuitBreakers = new Map<string, CircuitBreakerState>();
const inFlightLookups = new Map<string, Promise<FraudCheckFullResult>>();

function isCircuitOpen(provider: string): boolean {
  const st = circuitBreakers.get(provider);
  if (!st) return false;
  if (Date.now() > st.openUntilMs) {
    circuitBreakers.delete(provider);
    return false;
  }
  return true;
}

function recordProviderSuccess(provider: string): void {
  circuitBreakers.delete(provider);
}

function recordProviderFailure(provider: string): void {
  const prev = circuitBreakers.get(provider) ?? { failures: 0, openUntilMs: 0 };
  const nextFailures = prev.failures + 1;
  circuitBreakers.set(provider, {
    failures: nextFailures,
    openUntilMs: nextFailures >= 4 ? Date.now() + 60_000 : 0,
  });
}

export function normalizeBdPhoneServer(raw: unknown): string {
  const mapped = String(raw ?? '').replace(/[০-৯]/g, (ch) => BENGALI_TO_ASCII[ch] ?? ch);
  const digits = mapped.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith('008801') && digits.length === 15) {
    return digits.slice(4);
  }
  return digits;
}

export function isValidBdMobile(phone: string): boolean {
  return /^01[3-9]\d{8}$/.test(phone);
}

export function normalizeCourierAlias(rawName: string): string {
  const clean = String(rawName ?? '').trim().toLowerCase();
  if (!clean) return 'Other';
  if (clean.includes('steadfast')) return 'Steadfast';
  if (clean.includes('pathao')) return 'Pathao';
  if (clean.includes('redx') || clean.includes('red-x') || clean.includes('red x')) return 'RedX';
  if (clean.includes('sundarban')) return 'Sundarban';
  if (clean.includes('paperfly')) return 'Paperfly';
  if (clean.includes('carrybee') || clean.includes('carry bee')) return 'Carrybee';
  if (clean.includes('ecourier')) return 'eCourier';
  if (clean.includes('sa paribahan') || clean.includes('s.a')) return 'SA Paribahan';
  if (clean.includes('dex') || clean.includes('daraz')) return 'Daraz Express';
  return rawName
    .trim()
    .replace(/\bcourier\b/gi, '')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Other';
}

function parseTableRowsFromHtml(html: string, tableClassHint?: string): { rows: CourierStatRow[]; schemaMatched: boolean } {
  const lower = html.toLowerCase();
  const hasTable = tableClassHint ? lower.includes(tableClassHint.toLowerCase()) || lower.includes('<table') : lower.includes('<table');
  if (!hasTable) {
    return { rows: [], schemaMatched: false };
  }

  const rows: CourierStatRow[] = [];
  const tbodyMatch = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const bodyHtml = tbodyMatch ? tbodyMatch[1] : html;
  const trMatches = bodyHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);

  for (const tr of trMatches) {
    const cells: string[] = [];
    for (const td of tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)) {
      const stripped = td[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      cells.push(stripped);
    }
    if (cells.length >= 4) {
      const courier = normalizeCourierAlias(cells[0]);
      const orders = Math.max(0, parseInt(cells[1].replace(/[^\d]/g, ''), 10) || 0);
      const delivery = Math.max(0, parseInt(cells[2].replace(/[^\d]/g, ''), 10) || 0);
      const cancel = Math.max(0, parseInt(cells[3].replace(/[^\d]/g, ''), 10) || 0);
      const rate = cells[4] ? cells[4] : `${orders > 0 ? Math.round((delivery / orders) * 100) : 0}%`;
      if (courier && (orders > 0 || delivery > 0 || cancel > 0)) {
        rows.push({ courier, orders, delivery, cancel, rate });
      }
    }
  }
  return { rows, schemaMatched: true };
}

async function runBdCourierApiProvider(
  state: FraudEngineStoreState,
  phone: string,
  tenantId: string | null,
  tenantPurchasedApiKey?: string | null,
): Promise<ProviderExecutionReport> {
  const started = Date.now();
  const provider: ProviderExecutionReport['provider'] = 'bd_courier_api';

  if (isCircuitOpen(provider)) {
    return {
      provider,
      status: 'blocked',
      latencyMs: Date.now() - started,
      trustWeight: 1.0,
      rows: [],
      message: 'Circuit breaker open due to recent upstream errors.',
    };
  }

  let claimedKeyId: string | null = null;
  let token = (tenantPurchasedApiKey || '').trim();
  const maxKeyAttempts = token ? 1 : 2;

  for (let attempt = 0; attempt < maxKeyAttempts; attempt++) {
    let usePackzyPortal = false;
    if (!token) {
      const claimed = claimApiKey(state, 'BD Courier', tenantId);
      if (claimed) {
        claimedKeyId = claimed.id;
        token = claimed.keyValue;
      } else if (attempt === 0) {
        const envKey = process.env['BD_COURIER_API_KEY']?.trim() || '';
        if (envKey) {
          token = envKey;
        }
      }
    }

    if (!token) {
      const hasAnyKeys = state.apiKeys.some(
        (k) => k.courierName.toLowerCase() === 'bd courier' && k.status !== 'revoked',
      );
      return {
        provider,
        status: hasAnyKeys ? 'provider_quota_exhausted' : 'error',
        latencyMs: Date.now() - started,
        trustWeight: 1.0,
        rows: [],
        message: hasAnyKeys
          ? 'All active BD Courier API keys reached daily quota.'
          : 'No BD Courier API key configured in platform pool or store secrets.',
      };
    }

    if (token.startsWith('pk_') || token.toLowerCase().includes('packzy')) {
      usePackzyPortal = true;
    }

    try {
      const endpoint = usePackzyPortal
        ? 'https://portal.packzy.com/api/v1/fraud_check'
        : 'https://api.bdcourier.com/courier-check';

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone }),
        signal: AbortSignal.timeout(PER_PROVIDER_TIMEOUT_MS),
      });

      if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
        if (claimedKeyId) {
          markApiKeyProviderStatus(state, claimedKeyId, resp.status);
          // Rotate cleanly to next available key on next iteration
          if (attempt + 1 < maxKeyAttempts) {
            claimedKeyId = null;
            token = '';
            continue;
          }
        }
        return {
          provider,
          status: resp.status === 429 ? 'provider_quota_exhausted' : 'blocked',
          latencyMs: Date.now() - started,
          trustWeight: 1.0,
          rows: [],
          message: `Official API returned HTTP ${resp.status}.`,
        };
      }

      if (!resp.ok) {
        if (claimedKeyId) releaseApiKeyQuota(state, claimedKeyId);
        recordProviderFailure(provider);
        return {
          provider,
          status: 'error',
          latencyMs: Date.now() - started,
          trustWeight: 1.0,
          rows: [],
          message: `Official API HTTP ${resp.status}.`,
        };
      }

      const data = (await resp.json()) as Record<string, unknown>;
      recordProviderSuccess(provider);
      const rows: CourierStatRow[] = [];

      if (usePackzyPortal) {
        const total = Math.max(0, Number(data['total_parcels'] ?? data['total'] ?? 0));
        const delivered = Math.max(0, Number(data['total_delivered'] ?? data['delivered'] ?? 0));
        const cancelled = Math.max(0, Number(data['total_cancel'] ?? data['cancelled'] ?? 0));
        if (total > 0 || delivered > 0 || cancelled > 0) {
          rows.push({
            courier: 'Steadfast',
            orders: total,
            delivery: delivered,
            cancel: cancelled,
            rate: `${total > 0 ? Math.round((delivered / total) * 100) : 0}%`,
          });
        }
      } else if (data['status'] === 'success' && data['data'] && typeof data['data'] === 'object') {
        for (const [key, val] of Object.entries(data['data'] as Record<string, Record<string, unknown>>)) {
          if (key === 'summary' || !val || typeof val !== 'object') continue;
          const orders = Math.max(0, Number(val['total_parcel'] ?? 0));
          const delivery = Math.max(0, Number(val['success_parcel'] ?? 0));
          const cancel = Math.max(0, Number(val['cancelled_parcel'] ?? 0));
          if (orders > 0 || delivery > 0 || cancel > 0) {
            rows.push({
              courier: normalizeCourierAlias(String(val['name'] || key)),
              orders,
              delivery,
              cancel,
              rate: `${val['success_ratio'] ?? 0}%`,
            });
          }
        }
      }

      return {
        provider,
        status: rows.length > 0 ? 'success' : 'empty',
        latencyMs: Date.now() - started,
        trustWeight: 1.0,
        rows,
      };
    } catch (err) {
      if (claimedKeyId) releaseApiKeyQuota(state, claimedKeyId);
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      if (!isTimeout) recordProviderFailure(provider);
      return {
        provider,
        status: isTimeout ? 'timeout' : 'error',
        latencyMs: Date.now() - started,
        trustWeight: 1.0,
        rows: [],
        message: isTimeout ? 'Official API request timed out.' : (err instanceof Error ? err.message : 'Network error'),
      };
    }
  }

  return {
    provider,
    status: 'provider_quota_exhausted',
    latencyMs: Date.now() - started,
    trustWeight: 1.0,
    rows: [],
    message: 'No usable BD Courier API keys available after rotation.',
  };
}

async function runEliteMartHttpProvider(phone: string): Promise<ProviderExecutionReport> {
  const started = Date.now();
  const provider: ProviderExecutionReport['provider'] = 'elitemart';

  if (isCircuitOpen(provider)) {
    return {
      provider,
      status: 'blocked',
      latencyMs: Date.now() - started,
      trustWeight: 0.65,
      rows: [],
      message: 'Circuit breaker open.',
    };
  }

  try {
    const resp = await fetch(`https://elitemart.com.bd/fraud-check-2?phone=${encodeURIComponent(phone)}`, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; EcomsentrixGuard/1.1)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(PER_PROVIDER_TIMEOUT_MS),
    });

    if (resp.status === 403 || resp.status === 429) {
      return {
        provider,
        status: 'blocked',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: `EliteMart blocked request (HTTP ${resp.status}).`,
      };
    }
    if (!resp.ok) {
      recordProviderFailure(provider);
      return {
        provider,
        status: 'error',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: `EliteMart HTTP ${resp.status}.`,
      };
    }

    const html = await resp.text();
    recordProviderSuccess(provider);
    const lower = html.toLowerCase();
    if (lower.includes('cf-browser-verification') || lower.includes('just a moment') || lower.includes('attention required')) {
      return {
        provider,
        status: 'blocked',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: 'Cloudflare challenge presented.',
      };
    }

    const parsed = parseTableRowsFromHtml(html, 'fc2-courier-table');
    if (!parsed.schemaMatched) {
      return {
        provider,
        status: 'schema_changed',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: 'Courier table selector not present in static response.',
      };
    }

    return {
      provider,
      status: parsed.rows.length > 0 ? 'success' : 'empty',
      latencyMs: Date.now() - started,
      trustWeight: 0.65,
      rows: parsed.rows,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    if (!isTimeout) recordProviderFailure(provider);
    return {
      provider,
      status: isTimeout ? 'timeout' : 'error',
      latencyMs: Date.now() - started,
      trustWeight: 0.65,
      rows: [],
      message: isTimeout ? 'EliteMart request timed out.' : (err instanceof Error ? err.message : 'Request failed'),
    };
  }
}

async function runFraudCheckerLinkHttpProvider(phone: string): Promise<ProviderExecutionReport> {
  const started = Date.now();
  const provider: ProviderExecutionReport['provider'] = 'fraudchecker_link';

  if (isCircuitOpen(provider)) {
    return {
      provider,
      status: 'blocked',
      latencyMs: Date.now() - started,
      trustWeight: 0.65,
      rows: [],
      message: 'Circuit breaker open.',
    };
  }

  try {
    const resp = await fetch(`https://fraudchecker.link/free-fraud-checker-bd/?phone=${encodeURIComponent(phone)}`, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; EcomsentrixGuard/1.1)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(PER_PROVIDER_TIMEOUT_MS),
    });

    if (resp.status === 403 || resp.status === 429) {
      return {
        provider,
        status: 'blocked',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: `FraudChecker.link blocked request (HTTP ${resp.status}).`,
      };
    }
    if (!resp.ok) {
      recordProviderFailure(provider);
      return {
        provider,
        status: 'error',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: `FraudChecker.link HTTP ${resp.status}.`,
      };
    }

    const html = await resp.text();
    recordProviderSuccess(provider);
    const lower = html.toLowerCase();
    if (lower.includes('cf-browser-verification') || lower.includes('just a moment')) {
      return {
        provider,
        status: 'blocked',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: 'Anti-bot challenge detected.',
      };
    }

    const parsed = parseTableRowsFromHtml(html);
    if (!parsed.schemaMatched) {
      return {
        provider,
        status: 'schema_changed',
        latencyMs: Date.now() - started,
        trustWeight: 0.65,
        rows: [],
        message: 'Result table requires dynamic JS form submission.',
      };
    }

    return {
      provider,
      status: parsed.rows.length > 0 ? 'success' : 'empty',
      latencyMs: Date.now() - started,
      trustWeight: 0.65,
      rows: parsed.rows,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    if (!isTimeout) recordProviderFailure(provider);
    return {
      provider,
      status: isTimeout ? 'timeout' : 'error',
      latencyMs: Date.now() - started,
      trustWeight: 0.65,
      rows: [],
      message: isTimeout ? 'FraudChecker.link request timed out.' : (err instanceof Error ? err.message : 'Request failed'),
    };
  }
}

function runCentralIntelligenceProvider(
  state: FraudEngineStoreState,
  phone: string,
  tenantId: string | null,
  tenantOrders: Record<string, unknown>[],
): ProviderExecutionReport {
  const started = Date.now();
  const courierMap = new Map<string, { orders: number; delivery: number; cancel: number }>();

  // Aggregate from current tenant's real historical orders (tenant-isolated!)
  for (const ord of tenantOrders) {
    const ordPhone = normalizeBdPhoneServer(ord['customerPhone']);
    if (ordPhone !== phone) continue;
    const status = String(ord['orderStatus'] || '').toUpperCase();
    const courierName = normalizeCourierAlias(String(ord['courierName'] || 'Store Orders'));
    const entry = courierMap.get(courierName) ?? { orders: 0, delivery: 0, cancel: 0 };
    entry.orders += 1;
    if (status === 'DELIVERED') entry.delivery += 1;
    if (status === 'CANCELLED' || status === 'RETURN') entry.cancel += 1;
    courierMap.set(courierName, entry);
  }

  // Also read central historical profile if previously verified (no raw store names leaked)
  const existingProfile = state.fraudProfiles[phone];
  if (existingProfile && existingProfile.totalParcels > 0 && existingProfile.couriers.length > 0) {
    for (const c of existingProfile.couriers) {
      const name = normalizeCourierAlias(c.name);
      if (!courierMap.has(name)) {
        courierMap.set(name, {
          orders: c.total,
          delivery: c.delivered,
          cancel: c.cancelled,
        });
      }
    }
  }

  const rows: CourierStatRow[] = Array.from(courierMap.entries()).map(([courier, stat]) => ({
    courier,
    orders: stat.orders,
    delivery: stat.delivery,
    cancel: stat.cancel,
    rate: `${stat.orders > 0 ? Math.round((stat.delivery / stat.orders) * 100) : 0}%`,
  }));

  // Respect manual decision if tenant recorded one
  const manualDecision = tenantId
    ? state.fraudDecisions.find((d) => d.tenantId === tenantId && d.phone === phone)
    : undefined;

  return {
    provider: 'central_intelligence',
    status: rows.length > 0 || manualDecision ? 'success' : 'empty',
    latencyMs: Date.now() - started,
    trustWeight: 0.85,
    rows,
    ...(manualDecision ? { message: `Manual review override: ${manualDecision.decision}` } : {}),
  };
}

/**
 * Consolidates normalized courier rows across all providers using trust-weighted averaging
 * and Bayesian sample-size smoothing (never naively picking the max row or treating missing data as safe).
 */
function consolidateCourierStats(
  reports: ProviderExecutionReport[],
  courierFilter?: string | null,
): {
  couriers: FraudProfileRecord['couriers'];
  totalParcels: number;
  delivered: number;
  cancelled: number;
  successRate: number;
  bayesianRiskScore: number;
  confidence: number;
  hasAnyVerifiedData: boolean;
  providerAgreement: number;
} {
  const perCourierByProvider = new Map<
    string,
    { weight: number; orders: number; delivery: number; cancel: number }[]
  >();

  for (const rep of reports) {
    if (rep.status !== 'success' || rep.rows.length === 0) continue;
    for (const row of rep.rows) {
      const name = normalizeCourierAlias(row.courier);
      if (courierFilter && courierFilter.toLowerCase() !== 'all') {
        const normFilter = normalizeCourierAlias(courierFilter);
        if (name.toLowerCase() !== normFilter.toLowerCase() && courierFilter.toLowerCase() !== 'bd courier') {
          continue;
        }
      }
      const list = perCourierByProvider.get(name) ?? [];
      list.push({
        weight: rep.trustWeight,
        orders: row.orders,
        delivery: row.delivery,
        cancel: row.cancel,
      });
      perCourierByProvider.set(name, list);
    }
  }

  const couriers: FraudProfileRecord['couriers'] = [];
  let totalParcels = 0;
  let totalDelivered = 0;
  let totalCancelled = 0;
  let rateSpreadSum = 0;
  let multiSourceCouriers = 0;

  for (const [name, entries] of perCourierByProvider.entries()) {
    const weightSum = entries.reduce((acc, e) => acc + e.weight, 0) || 1;
    const wOrders = Math.round(entries.reduce((acc, e) => acc + e.orders * e.weight, 0) / weightSum);
    const wDelivered = Math.round(entries.reduce((acc, e) => acc + e.delivery * e.weight, 0) / weightSum);
    const wCancelled = Math.round(entries.reduce((acc, e) => acc + e.cancel * e.weight, 0) / weightSum);
    const rate = wOrders > 0 ? Math.round((wDelivered / wOrders) * 100) : 0;

    if (entries.length > 1) {
      const rates = entries.map((e) => (e.orders > 0 ? e.delivery / e.orders : 0));
      const spread = Math.max(...rates) - Math.min(...rates);
      rateSpreadSum += spread;
      multiSourceCouriers += 1;
    }

    couriers.push({
      name,
      total: wOrders,
      delivered: wDelivered,
      cancelled: wCancelled,
      successRate: rate,
    });

    totalParcels += wOrders;
    totalDelivered += wDelivered;
    totalCancelled += wCancelled;
  }

  const hasAnyVerifiedData = couriers.length > 0 && totalParcels > 0;
  const rawSuccessRate = totalParcels > 0 ? Math.round((totalDelivered / totalParcels) * 100) : 0;

  // Bayesian sample-size smoothing: prior alpha=2.5 deliveries, beta=0.5 cancels
  // Prevents 1-order 0-delivery from looking identical to 15-order 12-cancel repeat fraud
  const alphaPrior = 2.5;
  const betaPrior = 0.5;
  const smoothedSuccess = (totalDelivered + alphaPrior) / (totalParcels + alphaPrior + betaPrior);
  const bayesianRiskScore = hasAnyVerifiedData
    ? Math.max(0, Math.min(100, Math.round((1 - smoothedSuccess) * 100)))
    : 50;

  const avgSpread = multiSourceCouriers > 0 ? rateSpreadSum / multiSourceCouriers : 0;
  const providerAgreement = Math.max(0.35, Math.min(1, 1 - avgSpread));

  const successfulExternal = reports.filter(
    (r) => r.provider !== 'central_intelligence' && (r.status === 'success' || r.status === 'empty'),
  ).length;
  const sampleFactor = Math.min(1, totalParcels / 8);
  const providerFactor = successfulExternal > 0 ? Math.min(1, 0.45 + successfulExternal * 0.25) : 0.25;
  const confidence = hasAnyVerifiedData
    ? Number(Math.max(0.2, Math.min(0.98, sampleFactor * 0.5 + providerFactor * 0.35 + providerAgreement * 0.15)).toFixed(2))
    : successfulExternal > 0
      ? 0.42
      : 0.15;

  return {
    couriers,
    totalParcels,
    delivered: totalDelivered,
    cancelled: totalCancelled,
    successRate: hasAnyVerifiedData ? rawSuccessRate : 0,
    bayesianRiskScore,
    confidence,
    hasAnyVerifiedData,
    providerAgreement,
  };
}

function buildFinalResponse(
  state: FraudEngineStoreState,
  params: {
    phone: string;
    phoneHash: string;
    tenantId: string | null;
    reports: ProviderExecutionReport[];
    cached: boolean;
    quotaExceeded?: boolean;
    input: CheckFraudInput;
    crossStoreSummary: CrossStoreNetworkSummary;
    latencyMs: number;
    pepper: string;
  },
): FraudCheckFullResult {
  const { phone, phoneHash, tenantId, reports, crossStoreSummary } = params;
  const consolidated = consolidateCourierStats(reports, params.input.courierFilter);

  const anySuccess = reports.some((r) => r.status === 'success' || r.status === 'empty');
  const anyFailure = reports.some(
    (r) =>
      r.status === 'timeout' ||
      r.status === 'blocked' ||
      r.status === 'error' ||
      r.status === 'schema_changed' ||
      r.status === 'provider_quota_exhausted',
  );

  let dataStatus: FraudDataStatus;
  if (params.cached) {
    dataStatus = 'cached';
  } else if (!anySuccess) {
    dataStatus = 'unverified';
  } else if (anyFailure || consolidated.providerAgreement < 0.7) {
    dataStatus = 'degraded';
  } else {
    dataStatus = 'verified';
  }

  // Derive multi-signal tiers
  let courierRisk: 'none' | 'low' | 'medium' | 'high' = 'none';
  if (consolidated.hasAnyVerifiedData) {
    if (consolidated.successRate < 45 && consolidated.totalParcels >= 3) {
      courierRisk = 'high';
    } else if (consolidated.successRate < 70 || (consolidated.cancelled >= 2 && consolidated.totalParcels >= 3)) {
      courierRisk = 'medium';
    } else {
      courierRisk = 'low';
    }
  }

  let phoneRisk: 'none' | 'low' | 'medium' | 'high' = 'none';
  if (courierRisk === 'high' && consolidated.cancelled >= 4) {
    phoneRisk = 'high';
  } else if (courierRisk === 'medium') {
    phoneRisk = 'medium';
  }

  // Check manual tenant override if exists
  const manualDecision = tenantId
    ? state.fraudDecisions.find((d) => d.tenantId === tenantId && d.phone === phone)
    : undefined;

  let compositeRiskScore = consolidated.bayesianRiskScore;
  if (crossStoreSummary.sharedNetworkRisk === 'high') compositeRiskScore = Math.min(100, compositeRiskScore + 22);
  else if (crossStoreSummary.sharedNetworkRisk === 'medium') compositeRiskScore = Math.min(100, compositeRiskScore + 12);
  if (params.input.bot === 'detected') compositeRiskScore = Math.min(100, compositeRiskScore + 15);
  if (params.input.vpnProxy === 'detected') compositeRiskScore = Math.min(100, compositeRiskScore + 6);

  const signalClassification = classifySignals({
    phoneRisk,
    courierRisk,
    sharedNetworkRisk: crossStoreSummary.sharedNetworkRisk,
    ipRisk: params.input.sharedCarrierIp ? 'low' : 'none',
    deviceRisk: 'none',
    emailRisk: 'none',
    vpnProxy: params.input.vpnProxy || 'unknown',
    bot: params.input.bot || 'unknown',
    incognito: Boolean(params.input.incognito),
    privacyBrowser: Boolean(params.input.privacyBrowser),
    sharedCarrierIp: Boolean(params.input.sharedCarrierIp),
    confidence: consolidated.confidence,
    riskScore: compositeRiskScore,
    dataStatus,
  });

  // Never allow blind clean when no data and unverified unless manually allowed by store admin
  let finalDecision: FraudDecision = signalClassification.decision;
  if (manualDecision) {
    finalDecision = manualDecision.decision;
  }

  // If external providers returned 'empty' with zero risk history and no negative signals, allow with moderate confidence
  const allExternalEmptyClean =
    !anyFailure &&
    reports.some((r) => r.provider === 'bd_courier_api' && r.status === 'empty') &&
    !consolidated.hasAnyVerifiedData &&
    crossStoreSummary.sharedNetworkRisk === 'none' &&
    params.input.bot !== 'detected';

  if (!manualDecision && allExternalEmptyClean) {
    finalDecision = 'allow';
    compositeRiskScore = 15;
  }

  const riskLevel: FraudCheckFullResult['riskLevel'] = !consolidated.hasAnyVerifiedData && !allExternalEmptyClean
    ? 'UNKNOWN'
    : finalDecision === 'block' || compositeRiskScore >= 70
      ? 'HIGH'
      : finalDecision === 'review' || compositeRiskScore >= 40
        ? 'MEDIUM'
        : 'LOW';

  const providerStatuses: FraudProfileRecord['providerStatuses'] = {};
  for (const r of reports) {
    providerStatuses[r.provider] = {
      status: r.status,
      latencyMs: r.latencyMs,
      ...(r.message ? { message: r.message } : {}),
    };
  }

  const availableChannels = tenantId
    ? getPublicVerificationPolicy(state, tenantId).enabledChannels
    : [];

  const source: FraudCheckFullResult['source'] = params.cached
    ? 'CENTRAL_CACHE'
    : !anySuccess
      ? 'UNVERIFIED'
      : reports.find((r) => r.provider === 'bd_courier_api' && r.status === 'success')
        ? 'LIVE_API'
        : 'MULTI_SOURCE';

  return {
    phone,
    phoneHash,
    successRate: consolidated.hasAnyVerifiedData ? consolidated.successRate : allExternalEmptyClean ? 100 : 0,
    totalParcels: consolidated.totalParcels,
    delivered: consolidated.delivered,
    cancelled: consolidated.cancelled,
    riskLevel,
    source,
    riskScore: compositeRiskScore,
    confidence: consolidated.confidence,
    decision: finalDecision,
    dataStatus,
    categories: signalClassification.categories,
    reasons: manualDecision ? [`manual_${manualDecision.decision}`, ...signalClassification.reasons] : signalClassification.reasons,
    verificationRequired: finalDecision === 'review',
    availableChannels,
    couriers: consolidated.couriers,
    providerStatuses,
    sourceRows: reports,
    crossStoreSummary,
    ...(params.quotaExceeded ? { quotaExceeded: true } : {}),
    latencyMs: params.latencyMs,
    checkedAt: new Date().toISOString(),
  };
}

export async function runFraudCheck(
  state: FraudEngineStoreState,
  input: CheckFraudInput,
  pepper: string,
): Promise<FraudCheckFullResult> {
  const phone = normalizeBdPhoneServer(input.phone);
  if (!isValidBdMobile(phone)) {
    throw new Error('Invalid Bangladesh mobile number. Expected 11 digits starting with 01.');
  }

  const flightKey = `${phone}::${(input.courierFilter || 'all').toLowerCase()}`;
  const existingFlight = inFlightLookups.get(flightKey);
  if (existingFlight) {
    return existingFlight;
  }

  const task = (async (): Promise<FraudCheckFullResult> => {
    const startedAt = Date.now();
    const tenantId = input.tenantId?.trim() || null;
    const phoneHash = hashSignalIdentifier('phone', phone, pepper) || phone;
    const emailHash = input.email ? hashSignalIdentifier('email', input.email, pepper) : null;
    const ipHash = input.ipAddress ? hashSignalIdentifier('ip', input.ipAddress, pepper) : null;
    const deviceHash = input.deviceProviderId ? hashSignalIdentifier('device', input.deviceProviderId, pepper) : null;
    const browserHash = input.browserSignalId ? hashSignalIdentifier('browser', input.browserSignalId, pepper) : null;

    const crossStoreSummary = summarizeCrossStoreNetwork(
      state.signalEdges,
      tenantId,
      { phoneHash, emailHash, ipHash, deviceHash, browserHash },
      true,
    );

    // 1. Fresh central cache check (< 2s guaranteed, preserves fresh results without duplicate scraping)
    const cachedProfile = state.fraudProfiles[phone];
    if (!input.forceRefresh && cachedProfile && cachedProfile.expiresAtMs > Date.now()) {
      const centralOnly = runCentralIntelligenceProvider(state, phone, tenantId, input.tenantOrders ?? []);
      const response = buildFinalResponse(state, {
        phone,
        phoneHash,
        tenantId,
        reports: [centralOnly],
        cached: true,
        input,
        crossStoreSummary,
        latencyMs: Math.max(1, Date.now() - startedAt),
        pepper,
      });
      // Append audit check even on cache hit
      state.fraudCheckEvents = [
        {
          id: `fchk_${Date.now()}_${randomBytes(3).toString('hex')}`,
          tenantId,
          phone,
          phoneHash,
          orderRef: input.orderRef || null,
          riskScore: response.riskScore,
          confidence: response.confidence,
          decision: response.decision,
          dataStatus: response.dataStatus,
          successRate: response.successRate,
          totalParcels: response.totalParcels,
          delivered: response.delivered,
          cancelled: response.cancelled,
          categories: response.categories,
          reasons: response.reasons,
          couriers: response.couriers,
          providerStatuses: response.providerStatuses,
          latencyMs: response.latencyMs,
          cached: true,
          createdAt: response.checkedAt,
        },
        ...state.fraudCheckEvents,
      ].slice(0, 5000);
      return response;
    }

    // 2. Enforce separate tenant check_quota ledger so retries/key switching cannot bypass quota
    const quotaClaim = claimTenantCheckQuota(state, tenantId);
    if (!quotaClaim.allowed) {
      const centralOnly = runCentralIntelligenceProvider(state, phone, tenantId, input.tenantOrders ?? []);
      const exhaustedRes = buildFinalResponse(state, {
        phone,
        phoneHash,
        tenantId,
        reports: [
          centralOnly,
          {
            provider: 'bd_courier_api',
            status: 'provider_quota_exhausted',
            latencyMs: 0,
            trustWeight: 1.0,
            rows: [],
            message: 'Daily tenant fraud check quota reached.',
          },
        ],
        cached: false,
        quotaExceeded: true,
        input,
        crossStoreSummary,
        latencyMs: Math.max(1, Date.now() - startedAt),
        pepper,
      });
      return exhaustedRes;
    }

    // 3. Run 4 providers in parallel under Promise.allSettled with a hard 5s total deadline
    const deadlinePromise = new Promise<'__DEADLINE__'>((resolve) =>
      setTimeout(() => resolve('__DEADLINE__'), HARD_TOTAL_DEADLINE_MS),
    );

    const providerPromises = [
      runBdCourierApiProvider(state, phone, tenantId, input.tenantPurchasedApiKey),
      runEliteMartHttpProvider(phone),
      runFraudCheckerLinkHttpProvider(phone),
      Promise.resolve(runCentralIntelligenceProvider(state, phone, tenantId, input.tenantOrders ?? [])),
    ];

    const raceOutcome = await Promise.race([
      Promise.allSettled(providerPromises),
      deadlinePromise,
    ]);

    let reports: ProviderExecutionReport[];
    if (raceOutcome === '__DEADLINE__') {
      const centralOnly = runCentralIntelligenceProvider(state, phone, tenantId, input.tenantOrders ?? []);
      reports = [
        { provider: 'bd_courier_api', status: 'timeout', latencyMs: HARD_TOTAL_DEADLINE_MS, trustWeight: 1.0, rows: [], message: 'Hard 5s deadline exceeded.' },
        { provider: 'elitemart', status: 'timeout', latencyMs: HARD_TOTAL_DEADLINE_MS, trustWeight: 0.65, rows: [], message: 'Hard 5s deadline exceeded.' },
        { provider: 'fraudchecker_link', status: 'timeout', latencyMs: HARD_TOTAL_DEADLINE_MS, trustWeight: 0.65, rows: [], message: 'Hard 5s deadline exceeded.' },
        centralOnly,
      ];
    } else {
      const names: ProviderExecutionReport['provider'][] = [
        'bd_courier_api',
        'elitemart',
        'fraudchecker_link',
        'central_intelligence',
      ];
      reports = raceOutcome.map((res, idx) =>
        res.status === 'fulfilled'
          ? res.value
          : {
              provider: names[idx],
              status: 'error',
              latencyMs: Date.now() - startedAt,
              trustWeight: 0.5,
              rows: [],
              message: res.reason instanceof Error ? res.reason.message : 'Provider rejected',
            },
      );
    }

    const totalLatency = Math.max(1, Date.now() - startedAt);
    const result = buildFinalResponse(state, {
      phone,
      phoneHash,
      tenantId,
      reports,
      cached: false,
      input,
      crossStoreSummary,
      latencyMs: totalLatency,
      pepper,
    });

    // 4. Persist EVERY check (including clean customers) to central profiles, history events, and hashed signal edges
    state.fraudProfiles[phone] = {
      phone,
      phoneHash,
      riskScore: result.riskScore,
      confidence: result.confidence,
      decision: result.decision,
      dataStatus: result.dataStatus,
      successRate: result.successRate,
      totalParcels: result.totalParcels,
      delivered: result.delivered,
      cancelled: result.cancelled,
      riskLevel: result.riskLevel,
      categories: result.categories,
      reasons: result.reasons,
      couriers: result.couriers,
      providerStatuses: result.providerStatuses,
      lastCheckedAt: result.checkedAt,
      expiresAtMs: Date.now() + CACHE_TTL_MS,
    };

    state.fraudCheckEvents = [
      {
        id: `fchk_${Date.now()}_${randomBytes(3).toString('hex')}`,
        tenantId,
        phone,
        phoneHash,
        orderRef: input.orderRef || null,
        riskScore: result.riskScore,
        confidence: result.confidence,
        decision: result.decision,
        dataStatus: result.dataStatus,
        successRate: result.successRate,
        totalParcels: result.totalParcels,
        delivered: result.delivered,
        cancelled: result.cancelled,
        categories: result.categories,
        reasons: result.reasons,
        couriers: result.couriers,
        providerStatuses: result.providerStatuses,
        latencyMs: result.latencyMs,
        cached: false,
        createdAt: result.checkedAt,
      },
      ...state.fraudCheckEvents,
    ].slice(0, 5000);

    if (tenantId) {
      const outcome =
        result.decision === 'block'
          ? 'high_risk'
          : result.decision === 'review'
            ? 'review'
            : 'clean';
      state.signalEdges = upsertSignalEdges(state.signalEdges, {
        tenantId,
        customerProfileId: phoneHash,
        phoneHash,
        emailHash,
        ipHash,
        deviceProviderId: input.deviceProviderId,
        browserSignalId: input.browserSignalId,
        outcome,
        confidence: result.confidence,
        source: result.source,
        pepper,
      });
    }

    return result;
  })();

  inFlightLookups.set(flightKey, task);
  try {
    return await task;
  } finally {
    inFlightLookups.delete(flightKey);
  }
}

export function recordManualFraudDecision(
  state: FraudEngineStoreState,
  params: {
    tenantId: string;
    phone: string;
    decision: FraudDecision;
    orderRef?: string | null;
    note?: string;
    actorUid: string;
    actorEmail: string;
    pepper: string;
  },
): FraudDecisionRecord {
  const phone = normalizeBdPhoneServer(params.phone);
  if (!isValidBdMobile(phone)) {
    throw new Error('Invalid Bangladesh mobile number.');
  }
  const phoneHash = hashSignalIdentifier('phone', phone, params.pepper) || phone;
  const nowIso = new Date().toISOString();

  const existingIdx = state.fraudDecisions.findIndex(
    (d) => d.tenantId === params.tenantId && d.phone === phone,
  );
  const record: FraudDecisionRecord = {
    id: existingIdx >= 0 ? state.fraudDecisions[existingIdx].id : `fdec_${Date.now()}_${randomBytes(3).toString('hex')}`,
    tenantId: params.tenantId,
    phone,
    phoneHash,
    orderRef: params.orderRef || null,
    decision: params.decision,
    note: String(params.note || '').trim().slice(0, 400),
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    createdAt: existingIdx >= 0 ? state.fraudDecisions[existingIdx].createdAt : nowIso,
    updatedAt: nowIso,
  };

  if (existingIdx >= 0) {
    state.fraudDecisions[existingIdx] = record;
  } else {
    state.fraudDecisions = [record, ...state.fraudDecisions].slice(0, 3000);
  }

  return record;
}

/** Public / checkout shopper safe serializer — NEVER exposes courier details or cross-store info */
export function toShopperFraudView(res: FraudCheckFullResult) {
  return {
    phone: res.phone,
    riskScore: res.riskScore,
    confidence: res.confidence,
    decision: res.decision,
    dataStatus: res.dataStatus,
    riskLevel: res.riskLevel,
    categories: res.categories,
    verificationRequired: res.verificationRequired,
    availableChannels: res.availableChannels,
    latencyMs: res.latencyMs,
    checkedAt: res.checkedAt,
  };
}

/** Store Admin serializer — exposes tenant-safe courier summary & counts, NO cross-store customer PII */
export function toMerchantFraudView(res: FraudCheckFullResult) {
  return {
    phone: res.phone,
    phoneHash: res.phoneHash,
    successRate: res.successRate,
    totalParcels: res.totalParcels,
    delivered: res.delivered,
    cancelled: res.cancelled,
    riskLevel: res.riskLevel,
    source: res.source,
    riskScore: res.riskScore,
    confidence: res.confidence,
    decision: res.decision,
    dataStatus: res.dataStatus,
    categories: res.categories,
    reasons: res.reasons,
    verificationRequired: res.verificationRequired,
    availableChannels: res.availableChannels,
    couriers: res.couriers,
    providerStatuses: res.providerStatuses,
    crossStoreMatches: res.crossStoreSummary.matchedStoresCount,
    sameDeviceLikely: res.crossStoreSummary.sameDeviceLikely,
    sameDeviceConfidence: res.crossStoreSummary.sameDeviceConfidence,
    quotaExceeded: Boolean(res.quotaExceeded),
    latencyMs: res.latencyMs,
    checkedAt: res.checkedAt,
  };
}

/** Super Admin / auditor serializer — includes cross-store edges and full provider breakdown */
export function toSuperAdminFraudView(res: FraudCheckFullResult) {
  return {
    ...toMerchantFraudView(res),
    sourceRows: res.sourceRows,
    crossStoreSummary: res.crossStoreSummary,
  };
}
