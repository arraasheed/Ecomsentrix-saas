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
  getTenantThresholdPolicy,
  loadFraudDb,
  persistFraudDb,
} from './db';
import {
  consolidateProviderRows,
  detectGibberishCustomerInput,
  evaluateRiskAndDecision,
  hashSignalIdentifier,
  isValidBdPhone,
  maskPhoneDisplay,
  normalizeBdPhoneCanonical,
  normalizeCourierName,
  sha256Hex,
} from './risk-signals';
import { sendTenantTelegramAlert } from './telegram';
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
const PER_PROVIDER_TIMEOUT_MS = 4500;
const HARD_PROVIDER_DEADLINE_MS = 6000; // Strict 5-7s max SLA on cache miss
const CIRCUIT_BREAKER_THRESHOLD = 4;
const CIRCUIT_BREAKER_COOLDOWN_MS = 60_000;
const IP_INTEL_CACHE_TTL_MS = 6 * 60 * 60_000; // 6 hours

export interface FraudBlockNotificationEvent {
  tenantId: string;
  maskedPhone: string;
  riskScore: number;
  riskLevel: string;
  reasons: string[];
}

type FraudBlockListener = (event: FraudBlockNotificationEvent) => void;
const fraudBlockListeners = new Set<FraudBlockListener>();

export function registerFraudBlockListener(listener: FraudBlockListener): () => void {
  fraudBlockListeners.add(listener);
  return () => fraudBlockListeners.delete(listener);
}

function notifyFraudBlockListeners(event: FraudBlockNotificationEvent): void {
  for (const listener of fraudBlockListeners) {
    try {
      listener(event);
    } catch {
      // Non-blocking listener
    }
  }
}

interface CircuitBreakerState {
  failures: number;
  openUntil: number;
}

const providerCircuits = new Map<string, CircuitBreakerState>();
const inFlightPhoneLookups = new Map<string, Promise<LiveCheckComputation>>();
const ipIntelCache = new Map<
  string,
  { vpnProxy: 'detected' | 'clean' | 'unknown'; ispSummary: string | null; expiresAt: number }
>();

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
  requirePartialAdvanceOnRisk?: boolean;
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

const PUBLIC_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isPrivateOrLoopbackIp(rawIp: string): boolean {
  const ip = rawIp.replace(/^::ffff:/, '').trim();
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === '0.0.0.0') return true;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(ip)) return true;
  if (/^(fc|fd|fe80)/i.test(ip)) return true;
  return false;
}

/**
 * Real server-side VPN / Proxy / Datacenter IP detector (cached 6h per IP, bounded 1100ms timeout).
 */
async function resolveIpVpnIntelligence(
  rawIp: string | null | undefined,
  ipHash: string | null | undefined,
  clientHint?: 'detected' | 'clean' | 'unknown',
): Promise<{ vpnProxy: 'detected' | 'clean' | 'unknown'; ispSummary: string | null }> {
  if (clientHint === 'detected') {
    return { vpnProxy: 'detected', ispSummary: 'client_signal' };
  }
  const cleanIp = String(rawIp || '').replace(/^::ffff:/, '').trim();
  if (!cleanIp || isPrivateOrLoopbackIp(cleanIp)) {
    return { vpnProxy: clientHint ?? 'unknown', ispSummary: null };
  }

  const cacheKey = ipHash || sha256Hex(cleanIp).slice(0, 24);
  const cached = ipIntelCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { vpnProxy: cached.vpnProxy, ispSummary: cached.ispSummary };
  }

  try {
    const resp = await fetchWithDeadline(
      `http://ip-api.com/json/${encodeURIComponent(cleanIp)}?fields=status,proxy,hosting,mobile,isp,countryCode`,
      { headers: { Accept: 'application/json' } },
      1100,
    );
    if (resp.ok) {
      const data = (await resp.json().catch(() => null)) as {
        status?: string;
        proxy?: boolean;
        hosting?: boolean;
        isp?: string;
        countryCode?: string;
      } | null;
      if (data?.status === 'success') {
        const isVpnOrProxy = Boolean(data.proxy || data.hosting);
        const vpnProxy: 'detected' | 'clean' = isVpnOrProxy ? 'detected' : 'clean';
        const ispClean = [data.countryCode, data.isp]
          .filter(Boolean)
          .join('_')
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 32);
        ipIntelCache.set(cacheKey, {
          vpnProxy,
          ispSummary: ispClean || null,
          expiresAt: Date.now() + IP_INTEL_CACHE_TTL_MS,
        });
        if (ipIntelCache.size > 4000) {
          const firstKey = ipIntelCache.keys().next().value;
          if (firstKey) ipIntelCache.delete(firstKey);
        }
        return { vpnProxy, ispSummary: ispClean || null };
      }
    }
  } catch {
    // Non-blocking fallback
  }
  return { vpnProxy: clientHint ?? 'unknown', ispSummary: null };
}

/** Source 1 (Main): BD Courier Official API using atomic Super-Admin pool rotation */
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
        ? 'BD Courier daily pool quota exhausted'
        : 'Auto-standby (activates when BD Courier token is added in Super Admin)',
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
      PER_PROVIDER_TIMEOUT_MS,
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

/** Optional Store-Owned Steadfast Packzy API (runs only if tenant explicitly adds own key) */
async function queryPackzySteadfastProvider(
  phone: string,
  tenantId: string | null,
): Promise<ProviderOutcome> {
  const provider = 'Steadfast Packzy';
  const started = Date.now();
  const claimed = claimApiKey(['Steadfast Packzy', 'Steadfast', 'Packzy'], tenantId);
  if (!claimed) {
    return {
      provider,
      status: 'awaiting_token',
      latencyMs: 0,
      rowCount: 0,
      rows: [],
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
      PER_PROVIDER_TIMEOUT_MS,
    );

    if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
      handleApiKeyProviderError(claimed.id, resp.status, resp.statusText);
      const st: ProviderRunStatus = resp.status === 429 ? 'provider_quota_exhausted' : 'blocked';
      return { provider, status: st, latencyMs: Date.now() - started, rowCount: 0, rows: [] };
    }
    if (!resp.ok) {
      releaseApiKeyQuota(claimed.id);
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
    return {
      provider,
      status: rows.length > 0 ? 'success' : 'empty',
      latencyMs: Date.now() - started,
      rowCount: rows.length,
      rows,
    };
  } catch (err) {
    releaseApiKeyQuota(claimed.id);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      provider,
      status: isAbort ? 'timeout' : 'error',
      latencyMs: Date.now() - started,
      rowCount: 0,
      rows: [],
    };
  }
}

// ============================================================================
// Source 2: Pixahunt Auto-Resetting Guest Session (Pre-warmed, zero-signup fast start)
// ============================================================================
let pixahuntSession: {
  csrf: string | null;
  cookies: string;
  fetchedAt: number;
  checksUsed: number;
} = {
  csrf: null,
  cookies: '',
  fetchedAt: 0,
  checksUsed: 0,
};
let pixahuntSpawnPromise: Promise<boolean> | null = null;

function mergeSetCookies(existing: string, setCookieHeaders: string[]): string {
  const map = new Map<string, string>();
  if (existing) {
    for (const part of existing.split(';')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
      }
    }
  }
  for (const header of setCookieHeaders) {
    const first = header.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) {
      map.set(first.slice(0, idx).trim(), first.slice(idx + 1).trim());
    }
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function getSetCookiesFromResponse(resp: Response): string[] {
  const h = resp.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof h.getSetCookie === 'function') {
    return h.getSetCookie();
  }
  const raw = resp.headers.get('set-cookie');
  return raw ? [raw] : [];
}

/**
 * Spawns a clean Pixahunt session:
 * 1) Fast path: directly loads guest tool page (10 free checks without registration overhead ~1.2s).
 * 2) If guest session fails or `forceRegister` is requested after hitting 429, auto-registers a fresh guest user.
 */
async function spawnPixahuntSession(forceRegister = false): Promise<boolean> {
  if (pixahuntSpawnPromise) return pixahuntSpawnPromise;

  pixahuntSpawnPromise = (async () => {
    try {
      if (!forceRegister) {
        const guestResp = await fetchWithDeadline(
          'https://www.pixahunt.com/tools/courier-fraud-checker',
          { headers: { 'User-Agent': PUBLIC_BROWSER_UA } },
          4000,
        );
        const guestCookies = mergeSetCookies('', getSetCookiesFromResponse(guestResp));
        const guestHtml = await guestResp.text();
        const guestCsrf = guestHtml.match(/meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i)?.[1] ?? null;
        if (guestCsrf && guestCookies) {
          pixahuntSession = {
            csrf: guestCsrf,
            cookies: guestCookies,
            fetchedAt: Date.now(),
            checksUsed: 0,
          };
          return true;
        }
      }

      // Registered guest session fallback (auto-creates throwaway visitor session)
      const regPage = await fetchWithDeadline(
        'https://www.pixahunt.com/register',
        { headers: { 'User-Agent': PUBLIC_BROWSER_UA } },
        4500,
      );
      let cookies = mergeSetCookies('', getSetCookiesFromResponse(regPage));
      const regHtml = await regPage.text();
      const formToken = regHtml.match(/name=["']_token["']\s+value=["']([^"']+)["']/i)?.[1];
      if (!formToken) return false;

      const rand = randomBytes(4).toString('hex');
      const bodyParams = new URLSearchParams({
        _token: formToken,
        auth_type: 'email',
        username: `usr_${rand}`,
        fullname: 'Auto Visitor',
        email: `usr_${rand}@tempmail.org`,
        password: `Pass#${rand}`,
        password_confirmation: `Pass#${rand}`,
      });

      const regPost = await fetchWithDeadline(
        'https://www.pixahunt.com/register',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Cookie: cookies,
            'User-Agent': PUBLIC_BROWSER_UA,
            Origin: 'https://www.pixahunt.com',
            Referer: 'https://www.pixahunt.com/register',
          },
          body: bodyParams.toString(),
          redirect: 'manual',
        },
        4500,
      );
      cookies = mergeSetCookies(cookies, getSetCookiesFromResponse(regPost));

      const toolResp = await fetchWithDeadline(
        'https://www.pixahunt.com/tools/courier-fraud-checker',
        { headers: { Cookie: cookies, 'User-Agent': PUBLIC_BROWSER_UA } },
        4500,
      );
      cookies = mergeSetCookies(cookies, getSetCookiesFromResponse(toolResp));
      const toolHtml = await toolResp.text();
      const csrf2 = toolHtml.match(/meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i)?.[1] ?? null;
      if (csrf2) {
        pixahuntSession = {
          csrf: csrf2,
          cookies,
          fetchedAt: Date.now(),
          checksUsed: 0,
        };
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      pixahuntSpawnPromise = null;
    }
  })();

  return pixahuntSpawnPromise;
}

export function warmPixahuntSessionInBackground(): void {
  if (!pixahuntSession.csrf) {
    void spawnPixahuntSession(false);
  }
}

async function queryPixahuntProvider(phone: string): Promise<ProviderOutcome> {
  const provider = 'Pixahunt';
  const started = Date.now();
  if (isCircuitOpen(provider)) {
    return { provider, status: 'blocked', latencyMs: 1, rowCount: 0, rows: [], note: 'Circuit breaker open' };
  }

  try {
    const stale = !pixahuntSession.csrf || Date.now() - pixahuntSession.fetchedAt > 90 * 60_000;
    if (stale) {
      await spawnPixahuntSession(false);
    }
    if (!pixahuntSession.csrf) {
      recordProviderHealth(provider, 'error');
      return { provider, status: 'error', latencyMs: Date.now() - started, rowCount: 0, rows: [] };
    }

    const runCheck = () =>
      fetchWithDeadline(
        'https://www.pixahunt.com/tools/courier-fraud-checker/check',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CSRF-TOKEN': pixahuntSession.csrf || '',
            Cookie: pixahuntSession.cookies,
            'User-Agent': PUBLIC_BROWSER_UA,
            Origin: 'https://www.pixahunt.com',
            Referer: 'https://www.pixahunt.com/tools/courier-fraud-checker',
          },
          body: JSON.stringify({ phone }),
        },
        PER_PROVIDER_TIMEOUT_MS,
      );

    let resp = await runCheck();
    if (resp.status === 419 || resp.status === 429) {
      const respawned = await spawnPixahuntSession(resp.status === 429);
      if (respawned && pixahuntSession.csrf) {
        resp = await runCheck();
      }
    }

    if (!resp.ok) {
      const st: ProviderRunStatus = resp.status === 429 || resp.status === 403 ? 'blocked' : 'error';
      recordProviderHealth(provider, st);
      return { provider, status: st, latencyMs: Date.now() - started, rowCount: 0, rows: [], note: `HTTP ${resp.status}` };
    }

    pixahuntSession.checksUsed += 1;
    // Proactive background reset after 9 checks so next user never hits 429
    if (pixahuntSession.checksUsed >= 9) {
      void spawnPixahuntSession(true);
    }

    const body = (await resp.json().catch(() => null)) as {
      success?: boolean;
      couriers?: Record<string, { name?: string; parcels?: number; delivered?: number; cancelled?: number; returned?: number }>;
    } | null;

    if (!body?.success || !body.couriers) {
      recordProviderHealth(provider, 'empty');
      return { provider, status: 'empty', latencyMs: Date.now() - started, rowCount: 0, rows: [] };
    }

    const rows: CourierStatRow[] = [];
    for (const [slug, c] of Object.entries(body.couriers)) {
      const orders = Number(c?.parcels ?? 0) || 0;
      const delivery = Number(c?.delivered ?? 0) || 0;
      const cancel = Number(c?.cancelled ?? c?.returned ?? 0) || 0;
      if (orders <= 0 && delivery <= 0 && cancel <= 0) continue;
      const canonical = normalizeCourierName(String(c?.name || slug));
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

    const st: ProviderRunStatus = rows.length > 0 ? 'success' : 'empty';
    recordProviderHealth(provider, st);
    return { provider, status: st, latencyMs: Date.now() - started, rowCount: rows.length, rows };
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

/** Source 3: fraudchecker.pro.bd direct JSON lookup (no API key) */
async function queryFraudCheckerProBd(phone: string): Promise<ProviderOutcome> {
  const provider = 'fraudchecker.pro.bd';
  const started = Date.now();
  if (isCircuitOpen(provider)) {
    return { provider, status: 'blocked', latencyMs: 1, rowCount: 0, rows: [], note: 'Circuit breaker open' };
  }
  try {
    const resp = await fetchWithDeadline(
      `https://fraudchecker.pro.bd/api/check?phone=${encodeURIComponent(phone)}`,
      {
        headers: {
          'User-Agent': PUBLIC_BROWSER_UA,
          Accept: 'application/json',
        },
      },
      PER_PROVIDER_TIMEOUT_MS,
    );

    if (resp.status === 403 || resp.status === 429) {
      recordProviderHealth(provider, 'blocked');
      return { provider, status: 'blocked', latencyMs: Date.now() - started, rowCount: 0, rows: [], note: `HTTP ${resp.status}` };
    }
    if (!resp.ok) {
      recordProviderHealth(provider, 'error');
      return { provider, status: 'error', latencyMs: Date.now() - started, rowCount: 0, rows: [], note: `HTTP ${resp.status}` };
    }

    const body = (await resp.json().catch(() => null)) as {
      totalOrders?: number;
      successOrders?: number;
      failedOrders?: number;
      courierStats?: {
        name?: string;
        displayName?: string;
        total?: number;
        success?: number;
        failed?: number;
      }[];
    } | null;

    const stats = Array.isArray(body?.courierStats) ? body.courierStats : [];
    const rows: CourierStatRow[] = [];
    for (const c of stats) {
      const orders = Number(c?.total ?? 0) || 0;
      const delivery = Number(c?.success ?? 0) || 0;
      const cancel = Number(c?.failed ?? 0) || 0;
      if (orders <= 0 && delivery <= 0 && cancel <= 0) continue;
      const canonical = normalizeCourierName(String(c?.name || c?.displayName || 'Other Courier'));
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

    const st: ProviderRunStatus = rows.length > 0 ? 'success' : 'empty';
    recordProviderHealth(provider, st);
    return { provider, status: st, latencyMs: Date.now() - started, rowCount: rows.length, rows };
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

/** Source 4: onecodesoft.com direct XHR JSON lookup (no API key) */
async function queryOneCodeSoft(phone: string): Promise<ProviderOutcome> {
  const provider = 'onecodesoft.com';
  const started = Date.now();
  if (isCircuitOpen(provider)) {
    return { provider, status: 'blocked', latencyMs: 1, rowCount: 0, rows: [], note: 'Circuit breaker open' };
  }
  try {
    const resp = await fetchWithDeadline(
      `https://onecodesoft.com/fraudchecker?phone=${encodeURIComponent(phone)}`,
      {
        headers: {
          'User-Agent': PUBLIC_BROWSER_UA,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
        },
      },
      PER_PROVIDER_TIMEOUT_MS,
    );

    if (resp.status === 403 || resp.status === 429) {
      recordProviderHealth(provider, 'blocked');
      return { provider, status: 'blocked', latencyMs: Date.now() - started, rowCount: 0, rows: [], note: `HTTP ${resp.status}` };
    }
    if (!resp.ok) {
      recordProviderHealth(provider, 'error');
      return { provider, status: 'error', latencyMs: Date.now() - started, rowCount: 0, rows: [], note: `HTTP ${resp.status}` };
    }

    const body = (await resp.json().catch(() => null)) as {
      status?: string;
      isdata?: boolean;
      response?: {
        response?: Record<
          string,
          {
            status?: boolean;
            data?: {
              total?: number;
              success?: number;
              cancel?: number;
            };
          }
        >;
      };
    } | null;

    const courierMap = body?.response?.response;
    if (!courierMap || typeof courierMap !== 'object') {
      recordProviderHealth(provider, 'empty');
      return { provider, status: 'empty', latencyMs: Date.now() - started, rowCount: 0, rows: [] };
    }

    const rows: CourierStatRow[] = [];
    for (const [slug, entry] of Object.entries(courierMap)) {
      const d = entry?.data;
      if (!d) continue;
      const orders = Number(d.total ?? 0) || 0;
      const delivery = Number(d.success ?? 0) || 0;
      const cancel = Number(d.cancel ?? 0) || 0;
      if (orders <= 0 && delivery <= 0 && cancel <= 0) continue;
      const canonical = normalizeCourierName(slug);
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

    const st: ProviderRunStatus = rows.length > 0 ? 'success' : 'empty';
    recordProviderHealth(provider, st);
    return { provider, status: st, latencyMs: Date.now() - started, rowCount: rows.length, rows };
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
  const providerNames = ['BD Courier API', 'Pixahunt', 'fraudchecker.pro.bd', 'onecodesoft.com'];
  const providerPromises: Promise<ProviderOutcome>[] = [
    queryBdCourierProvider(phone, tenantId),
    queryPixahuntProvider(phone),
    queryFraudCheckerProBd(phone),
    queryOneCodeSoft(phone),
  ];

  // Include store-owned Steadfast Packzy ONLY if tenant explicitly added a Steadfast key
  if (tenantId && hasConfiguredApiKeyForCourier(['Steadfast Packzy', 'Steadfast', 'Packzy'], tenantId)) {
    providerNames.push('Steadfast Packzy');
    providerPromises.push(queryPackzySteadfastProvider(phone, tenantId));
  }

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

  return settledSlots.map(
    (slot, idx) =>
      slot ?? {
        provider: providerNames[idx],
        status: 'timeout',
        latencyMs: HARD_PROVIDER_DEADLINE_MS,
        rowCount: 0,
        rows: [],
        note: 'Hard 6s SLA deadline exceeded',
      },
  );
}

function checkOrderFrequencyWindow(params: {
  tenantId: string;
  phoneHash: string;
  ipHash: string | null | undefined;
  deviceHash: string | null;
  recordAttempt: boolean;
  windowMin: number;
  maxOrders: number;
  enabled: boolean;
}): { exceeded: boolean; count: number } {
  if (!params.enabled) return { exceeded: false, count: 0 };
  const db = loadFraudDb();
  db.orderAttempts ??= [];
  const nowMs = Date.now();
  const cutoff = nowMs - params.windowMin * 60_000;

  // Prune expired attempts older than 24h to keep DB slim
  const pruneCutoff = nowMs - 24 * 60 * 60_000;
  if (db.orderAttempts.length > 2500 || (db.orderAttempts[0] && db.orderAttempts[db.orderAttempts.length - 1].createdAtMs < pruneCutoff)) {
    db.orderAttempts = db.orderAttempts.filter((a) => a.createdAtMs >= pruneCutoff).slice(0, 2500);
  }

  const recentMatches = db.orderAttempts.filter(
    (a) =>
      a.tenantId === params.tenantId &&
      a.createdAtMs >= cutoff &&
      (a.phoneHash === params.phoneHash ||
        (params.ipHash && a.ipHash === params.ipHash) ||
        (params.deviceHash && a.deviceHash === params.deviceHash)),
  );

  const countBefore = recentMatches.length;
  if (params.recordAttempt) {
    db.orderAttempts.unshift({
      tenantId: params.tenantId,
      phoneHash: params.phoneHash,
      ipHash: params.ipHash || '',
      deviceHash: params.deviceHash,
      createdAtMs: nowMs,
    });
  }

  const totalCount = params.recordAttempt ? countBefore + 1 : countBefore;
  return {
    exceeded: countBefore >= params.maxOrders,
    count: totalCount,
  };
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
    edgesToUpsert.push({
      signalType: 'device_provider_id',
      signalHash: sha256Hex(params.deviceProviderId).slice(0, 32),
      confidence: 0.72,
      source: 'first_party_device',
    });
  }
  if (params.browserSignalId) {
    edgesToUpsert.push({
      signalType: 'browser_signal_id',
      signalHash: sha256Hex(params.browserSignalId).slice(0, 32),
      confidence: 0.52,
      source: 'probabilistic_browser',
    });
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
  customerName?: string | null;
  customerAddress?: string | null;
  rawIp?: string | null;
  ipHash?: string | null;
  deviceProviderId?: string | null;
  browserSignalId?: string | null;
  vpnProxy?: 'detected' | 'clean' | 'unknown';
  bot?: 'detected' | 'clean' | 'unknown';
  incognito?: boolean;
  privacyBrowser?: boolean;
  forceRefresh?: boolean;
}): Promise<
  | {
      ok: true;
      result: LiveCheckComputation;
      quotaExceeded?: false;
    }
  | {
      ok: false;
      error: string;
      statusCode: number;
      quotaExceeded?: boolean;
    }
> {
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
  const deviceHash = params.deviceProviderId ? sha256Hex(params.deviceProviderId).slice(0, 32) : null;
  const maskedPhone = maskPhoneDisplay(canonicalPhone);

  const quotaCheck = consumeTenantCheckQuota(
    params.tenantId,
    `${params.tenantId}:${phoneHash}:${params.mode}`,
  );
  if (!quotaCheck.allowed) {
    return {
      ok: false,
      statusCode: 429,
      quotaExceeded: true,
      error: 'Daily fraud check quota exhausted for this store. Upgrade plan or request credits from Super Admin.',
    };
  }

  const db = loadFraudDb();
  const existingProfile = db.profiles.find((p) => p.phoneHash === phoneHash);
  const crossStoreEdges = db.signalEdges.filter(
    (e) =>
      e.signalHash === phoneHash ||
      (deviceHash && e.signalHash === deviceHash),
  );
  const tenantPolicy = getTenantThresholdPolicy(params.tenantId);

  // Check gibberish input & order frequency window
  const gibberishCheck = tenantPolicy.enableGibberishFilter
    ? detectGibberishCustomerInput(params.customerName, params.customerAddress)
    : { suspicious: false, reason: null };

  const freqCheck = checkOrderFrequencyWindow({
    tenantId: params.tenantId,
    phoneHash,
    ipHash: params.ipHash,
    deviceHash,
    recordAttempt: params.mode === 'checkout' && params.checkType === 'order_confirm',
    windowMin: tenantPolicy.orderFrequencyWindowMin,
    maxOrders: tenantPolicy.maxOrdersPerWindow,
    enabled: params.mode === 'checkout' && tenantPolicy.enableOrderFrequencyLimit,
  });

  // Check if central DB cache is fresh (<15m) with real provider rows
  const hasCachedRealProviderData = Boolean(
    existingProfile &&
      (existingProfile.dataStatus === 'verified' ||
        (existingProfile.dataStatus === 'degraded' &&
          (existingProfile.totalOrders > 0 ||
            existingProfile.lastProviders.some((lp) => lp.status === 'success')))),
  );
  const isFresh =
    Boolean(existingProfile) &&
    !params.forceRefresh &&
    Date.now() - Date.parse(existingProfile!.lastCheckedAt) < FRESH_CACHE_TTL_MS &&
    hasCachedRealProviderData;

  if (isFresh && existingProfile) {
    const vpnIntel = await resolveIpVpnIntelligence(params.rawIp, params.ipHash, params.vpnProxy);
    const cachedOutcomes: ProviderOutcome[] = existingProfile.lastProviders.map((lp) => ({
      ...lp,
      rows: [],
    }));
    const reEvaluated = evaluateRiskAndDecision({
      consolidated: {
        totalOrders: existingProfile.totalOrders,
        totalDelivery: existingProfile.totalDelivery,
        totalCancel: existingProfile.totalCancel,
        successRate: existingProfile.successRate,
        courierSummary: existingProfile.courierSummary,
        providerDisagreement: existingProfile.dataStatus === 'degraded' ? 0.35 : 0,
        successfulProviders: cachedOutcomes.filter((o) => o.status === 'success').length,
      },
      outcomes: cachedOutcomes,
      signalInput: {
        phoneHash,
        emailHash,
        ipHash: params.ipHash,
        deviceProviderId: params.deviceProviderId,
        browserSignalId: params.browserSignalId,
        vpnProxy: vpnIntel.vpnProxy,
        vpnIspSummary: vpnIntel.ispSummary,
        bot: params.bot,
        incognito: params.incognito,
        privacyBrowser: params.privacyBrowser,
        crossStoreEdges,
        frequencyLimitExceeded: freqCheck.exceeded,
        frequencyOrderCount: freqCheck.count,
        gibberishReason: gibberishCheck.suspicious ? gibberishCheck.reason : null,
      },
      policy: tenantPolicy,
      fromCache: true,
    });
    const decision = existingProfile.manualDecision ?? reEvaluated.decision;
    const cachedResult: LiveCheckComputation = {
      canonicalPhone,
      phoneHash,
      maskedPhone,
      fromCache: true,
      totalOrders: existingProfile.totalOrders,
      totalDelivery: existingProfile.totalDelivery,
      totalCancel: existingProfile.totalCancel,
      successRate: existingProfile.successRate,
      riskScore: reEvaluated.riskScore,
      confidence: reEvaluated.confidence,
      riskLevel: reEvaluated.riskLevel,
      decision,
      dataStatus: 'cached',
      categories: reEvaluated.categories,
      reasons: reEvaluated.reasons,
      courierSummary: existingProfile.courierSummary,
      providerStatuses: existingProfile.lastProviders,
      latencyMs: Math.max(10, Date.now() - startedAt),
      requirePartialAdvanceOnRisk:
        tenantPolicy.requirePartialAdvanceOnRisk && (reEvaluated.riskLevel === 'MEDIUM' || reEvaluated.riskLevel === 'HIGH'),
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

    if (params.mode === 'checkout' && params.checkType === 'order_confirm' && decision === 'block') {
      notifyFraudBlockListeners({
        tenantId: params.tenantId,
        maskedPhone,
        riskScore: cachedResult.riskScore,
        riskLevel: cachedResult.riskLevel,
        reasons: cachedResult.reasons,
      });
      void sendTenantTelegramAlert({
        tenantId: params.tenantId,
        kind: 'blocked_fraud',
        title: 'Blocked Suspicious Order',
        lines: [
          `Phone: ${maskedPhone}`,
          `Risk Score: ${cachedResult.riskScore}% (${cachedResult.riskLevel})`,
          `Reasons: ${cachedResult.reasons.slice(0, 3).join(', ')}`,
        ],
      });
    }
    return { ok: true, result: cachedResult };
  }

  // 2. Per-phone single-flight coalescing on cache miss (runs 4 courier providers + VPN IP intel in parallel)
  let pending = inFlightPhoneLookups.get(phoneHash);
  if (!pending) {
    pending = (async (): Promise<LiveCheckComputation> => {
      const [outcomes, vpnIntel] = await Promise.all([
        runFourProvidersWithDeadline(canonicalPhone, params.tenantId),
        resolveIpVpnIntelligence(params.rawIp, params.ipHash, params.vpnProxy),
      ]);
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
          vpnProxy: vpnIntel.vpnProxy,
          vpnIspSummary: vpnIntel.ispSummary,
          bot: params.bot,
          incognito: params.incognito,
          privacyBrowser: params.privacyBrowser,
          crossStoreEdges,
          frequencyLimitExceeded: freqCheck.exceeded,
          frequencyOrderCount: freqCheck.count,
          gibberishReason: gibberishCheck.suspicious ? gibberishCheck.reason : null,
        },
        policy: tenantPolicy,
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

      // Upsert into Master Central Fraud Intelligence DB (always stores full checked profile)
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
        requirePartialAdvanceOnRisk:
          tenantPolicy.requirePartialAdvanceOnRisk && (evaluated.riskLevel === 'MEDIUM' || evaluated.riskLevel === 'HIGH'),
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

  if (params.mode === 'checkout' && params.checkType === 'order_confirm' && computed.decision === 'block') {
    notifyFraudBlockListeners({
      tenantId: params.tenantId,
      maskedPhone,
      riskScore: computed.riskScore,
      riskLevel: computed.riskLevel,
      reasons: computed.reasons,
    });
    void sendTenantTelegramAlert({
      tenantId: params.tenantId,
      kind: 'blocked_fraud',
      title: 'Blocked Suspicious Order',
      lines: [
        `Phone: ${maskedPhone}`,
        `Risk Score: ${computed.riskScore}% (${computed.riskLevel})`,
        `Reasons: ${computed.reasons.slice(0, 3).join(', ')}`,
      ],
    });
  }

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

  // Also record cross-store signal edge so manual block feeds Shared Fraud Network
  recordSignalGraphEdges({
    tenantId: params.tenantId,
    profileId: profile.id,
    phoneHash,
    decision: params.decision,
  });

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

