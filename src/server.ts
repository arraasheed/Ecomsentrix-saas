import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { computeFraudTokenHash } from './app/core/models/saas.models';
import {
  addApiKey,
  addTenantCredits,
  decryptSecret,
  encryptSecret,
  getTenantUsageSummary,
  listMaskedApiKeys,
  revokeApiKey,
  setTenantDailyQuota,
  updateApiKey,
} from './server/courier-api-manager';
import {
  FraudEngineStoreState,
  isValidBdMobile,
  normalizeBdPhoneServer,
  recordManualFraudDecision,
  runFraudCheck,
  toMerchantFraudView,
  toShopperFraudView,
  toSuperAdminFraudView,
} from './server/fraud-engine';
import {
  assertVerificationChannel,
  confirmVerificationChallenge,
  getPublicVerificationPolicy,
  isVerifiedChallengeForDestination,
  sendVerificationChallenge,
  toggleChannelByStoreAdmin,
  updateChannelBySuperAdmin,
} from './server/verification-channels';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const angularApp = new AngularNodeAppEngine();

/**
 * Mobile & PWA API Readiness: Health Endpoint
 */
app.get('/api/v1/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'bd-commerce-saas-api',
    version: '1.1.0',
    timestamp: new Date().toISOString(),
  });
});

/**
 * Storefront Visitor IP & Device Shield Fingerprint (Zero-PII Hash Matching)
 */
app.post('/api/v1/storefront/client-fingerprint', (req, res) => {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : Array.isArray(forwarded)
        ? String(forwarded[0] || '').trim()
        : req.ip || '127.0.0.1';
  const cleanIp = rawIp.replace(/^::ffff:/, '').trim() || '127.0.0.1';
  const phone = typeof req.body?.phone === 'string' ? normalizeBdPhoneServer(req.body.phone) : '';
  const deviceToken = typeof req.body?.deviceToken === 'string' ? req.body.deviceToken.trim() : '';

  res.json({
    ipHash: computeFraudTokenHash('IP', cleanIp),
    phoneHash: phone ? computeFraudTokenHash('PHONE', phone) : null,
    deviceHash: deviceToken ? computeFraudTokenHash('DEVICE', deviceToken) : null,
    checkedAt: new Date().toISOString(),
  });
});

/**
 * Meta Pixel Isolate Conversions API (CAPI) Outbound Proxy
 * Dispatches verified Delivered Purchase events strictly server-to-server to Meta Graph API.
 */
app.post('/api/v1/pixel/dispatch', async (req, res) => {
  const pixelId = typeof req.body?.pixelId === 'string' ? req.body.pixelId.trim() : '';
  const accessToken =
    typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
  const eventId = typeof req.body?.eventId === 'string' ? req.body.eventId : '';
  const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber : '';
  const value = Number(req.body?.value ?? 0);
  const currency = typeof req.body?.currency === 'string' ? req.body.currency : 'BDT';
  const fbp = typeof req.body?.fbp === 'string' ? req.body.fbp : undefined;
  const fbc = typeof req.body?.fbc === 'string' ? req.body.fbc : undefined;
  const testEventCode =
    typeof req.body?.testEventCode === 'string' ? req.body.testEventCode.trim() : undefined;

  if (!pixelId || !accessToken) {
    res.status(422).json({
      dispatched: false,
      reason: 'Pixel ID and Meta CAPI Access Token are required in Store Secrets to dispatch live events.',
    });
    return;
  }

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId || orderNumber,
        action_source: 'website',
        user_data: {
          ...(fbp ? { fbp } : {}),
          ...(fbc ? { fbc } : {}),
        },
        custom_data: {
          currency,
          value,
          order_id: orderNumber,
        },
      },
    ],
    ...(testEventCode ? { test_event_code: testEventCode } : {}),
  };

  try {
    const graphUrl = `https://graph.facebook.com/v20.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`;
    const graphRes = await fetch(graphUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const bodyText = await graphRes.text();
    res.status(graphRes.ok ? 200 : 502).json({
      dispatched: graphRes.ok,
      statusCode: graphRes.status,
      metaResponse: bodyText.slice(0, 280),
    });
  } catch (error) {
    res.status(502).json({
      dispatched: false,
      reason: error instanceof Error ? error.message : 'Meta Graph API unreachable',
    });
  }
});

function csvEscape(val: string | number | undefined): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Dynamic Facebook / Meta Advantage+ Product Catalog CSV Feed
 * Publicly fetches active products for an active store slug for Meta Commerce Manager sync.
 */
app.get('/api/v1/catalog/:slug/feed.csv', async (req, res) => {
  const slug = String(req.params.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!slug) {
    res.status(400).send('Invalid store slug');
    return;
  }

  let fbCfg: { projectId?: string; firestoreDatabaseId?: string } = {};
  try {
    fbCfg = JSON.parse(readFileSync(join(process.cwd(), 'firebase-applet-config.json'), 'utf8'));
  } catch {
    res.status(500).send('Missing firebase config');
    return;
  }

  const projectId = fbCfg.projectId;
  const dbId = fbCfg.firestoreDatabaseId || '(default)';
  if (!projectId) {
    res.status(500).send('Invalid firebase config');
    return;
  }

  try {
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${encodeURIComponent(dbId)}/documents`;
    const runQueryUrl = `${baseUrl}:runQuery`;

    const tenantRes = await fetch(runQueryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'tenants' }],
          where: {
            compositeFilter: {
              op: 'AND',
              filters: [
                { fieldFilter: { field: { fieldPath: 'slug' }, op: 'EQUAL', value: { stringValue: slug } } },
                { fieldFilter: { field: { fieldPath: 'active' }, op: 'EQUAL', value: { booleanValue: true } } },
              ],
            },
          },
          limit: 1,
        },
      }),
    });

    const tenantRows = (await tenantRes.json()) as { document?: { name: string; fields?: Record<string, { stringValue?: string }> } }[];
    const tenantDoc = tenantRows.find((r) => r.document)?.document;
    if (!tenantDoc) {
      res.status(404).send('Store not found');
      return;
    }

    const tenantId = tenantDoc.name.split('/').pop() || '';
    const brandName = tenantDoc.fields?.['name']?.stringValue || slug;
    const origin = `${req.protocol}://${req.get('host')}`;

    const prodRes = await fetch(`${baseUrl}/tenants/${encodeURIComponent(tenantId)}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'products' }],
          where: {
            fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'ACTIVE' } },
          },
          limit: 250,
        },
      }),
    });

    interface FsProdDoc {
      document?: {
        name: string;
        fields?: Record<string, { stringValue?: string; integerValue?: string; doubleValue?: number }>;
      };
    }

    const prodRows = (await prodRes.json()) as FsProdDoc[];
    const lines = ['id,title,description,availability,condition,price,link,image_link,brand'];

    for (const row of prodRows) {
      const f = row.document?.fields;
      if (!f) continue;
      const id = f['id']?.stringValue || row.document?.name.split('/').pop() || '';
      const title = f['name']?.stringValue || 'Product';
      const desc = f['description']?.stringValue || title;
      const stockQty = Number(f['stockQty']?.integerValue ?? f['stockQty']?.doubleValue ?? 0);
      const salePrice = Number(f['salePrice']?.integerValue ?? f['salePrice']?.doubleValue ?? 0);
      const image = f['desktopImage']?.stringValue || '';
      const fullImage = image.startsWith('http') ? image : `${origin}${image.startsWith('/') ? image : `/${image}`}`;

      lines.push(
        [
          csvEscape(id),
          csvEscape(title),
          csvEscape(desc),
          csvEscape(stockQty > 0 ? 'in stock' : 'out of stock'),
          csvEscape('new'),
          csvEscape(`${salePrice} BDT`),
          csvEscape(`${origin}/store/${slug}`),
          csvEscape(fullImage),
          csvEscape(brandName),
        ].join(','),
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="${slug}-facebook-catalog.csv"`);
    res.send(lines.join('\n'));
  } catch (err) {
    res.status(500).send(err instanceof Error ? err.message : 'Failed to generate catalog CSV');
  }
});

// =============================================================================
// MERCHANT EMAIL/PASSWORD AUTH & EMAIL OTP VERIFICATION API
// =============================================================================

interface ServerMerchantAccount {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  mobile: string;
  passwordSalt: string;
  passwordHash: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
}

interface PendingEmailOtp {
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

interface ServerMerchantCatalog {
  categories: Record<string, unknown>[];
  products: Record<string, unknown>[];
  orders: Record<string, unknown>[];
  reviews: Record<string, unknown>[];
  offers: Record<string, unknown>[];
  blogs: Record<string, unknown>[];
}

interface ServerSessionRecord {
  tokenHash: string;
  uid: string;
  email: string;
  expiresAt: number;
}

interface PersistedMerchantDatabase {
  version: 1;
  accounts: ServerMerchantAccount[];
  sessions: ServerSessionRecord[];
  stores: Record<string, unknown>[];
  catalogs: Record<string, ServerMerchantCatalog>;
  subscriptionRequests: Record<string, unknown>[];
  platformSettings?: Record<string, unknown> | null;
  packages?: Record<string, unknown>[];
  features?: Record<string, unknown>[];
  themeTemplates?: Record<string, unknown>[];
  themeBlocks?: Record<string, unknown>[];
  customFonts?: Record<string, unknown>[];
  tutorials?: Record<string, unknown>[];
  changelogs?: Record<string, unknown>[];
  supportTickets?: Record<string, unknown>[];
  tenantSecretsEncrypted?: Record<string, string>;
  fraudEngine?: FraudEngineStoreState;
}

const SESSION_SIGNING_KEY = process.env['SESSION_SECRET']?.trim() || randomBytes(32).toString('hex');
const MERCHANT_SESSION_COOKIE = 'es_merchant_sid';
const MERCHANT_DATA_FILE = join(process.cwd(), '.data', 'merchant-store.json');
const SUPER_ADMIN_EMAILS_SERVER = new Set([
  'shopnohinbalokbd@gmail.com',
  'ahmedbijoybd@gmail.com',
]);
let cachedFirebaseApiKey: string | null = null;
let lastLoadedMtimeMs = -1;

function getFirebaseWebApiKey(): string | null {
  if (cachedFirebaseApiKey !== null) return cachedFirebaseApiKey || null;
  const candidates = [
    join(process.cwd(), 'firebase-applet-config.json'),
    join(import.meta.dirname, '../../../firebase-applet-config.json'),
  ];
  for (const cfgPath of candidates) {
    try {
      if (!existsSync(cfgPath)) continue;
      const cfg = JSON.parse(readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      if (typeof cfg.apiKey === 'string' && cfg.apiKey.trim()) {
        cachedFirebaseApiKey = cfg.apiKey.trim();
        return cachedFirebaseApiKey;
      }
    } catch {
      // Try next path candidate
    }
  }
  cachedFirebaseApiKey = '';
  return null;
}

async function verifyFirebaseIdToken(
  req: express.Request,
  tokenOverride?: string,
): Promise<{ uid: string; email: string; displayName: string; emailVerified: boolean } | null> {
  const authHeader = req.headers.authorization;
  const rawToken =
    typeof tokenOverride === 'string' && tokenOverride.trim()
      ? tokenOverride.trim()
      : authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
  if (!rawToken || rawToken.length > 4096) return null;
  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) return null;
  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: rawToken }),
      },
    );
    if (!lookupRes.ok) return null;
    const data = (await lookupRes.json()) as {
      users?: { localId?: string; email?: string; displayName?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (!user?.localId || !user.email) return null;
    const normalizedEmail = user.email.trim().toLowerCase();
    return {
      uid: user.localId,
      email: normalizedEmail,
      displayName: (user.displayName || normalizedEmail.split('@')[0] || 'Merchant').trim().slice(0, 80),
      emailVerified: user.emailVerified === true,
    };
  } catch {
    return null;
  }
}

async function verifySuperAdminFirebaseToken(
  req: express.Request,
): Promise<{ uid: string; email: string } | null> {
  const verified = await verifyFirebaseIdToken(req);
  if (!verified || !verified.emailVerified) return null;
  if (!SUPER_ADMIN_EMAILS_SERVER.has(verified.email)) return null;
  return { uid: verified.uid, email: verified.email };
}

const merchantAccountsByEmail = new Map<string, ServerMerchantAccount>();
const merchantAccountsByUid = new Map<string, ServerMerchantAccount>();
const activeSessionsByHash = new Map<string, ServerSessionRecord>();
const pendingEmailOtps = new Map<string, PendingEmailOtp>();
const merchantStoresByUid = new Map<string, Record<string, unknown>[]>();
const merchantStoresById = new Map<string, Record<string, unknown>>();
const merchantStoresBySlug = new Map<string, Record<string, unknown>>();
const merchantCatalogByTenantId = new Map<string, ServerMerchantCatalog>();
let serverSubscriptionRequests: Record<string, unknown>[] = [];
let serverPlatformSettings: Record<string, unknown> | null = null;
let serverPackages: Record<string, unknown>[] = [];
let serverFeatures: Record<string, unknown>[] = [];
let serverThemeTemplates: Record<string, unknown>[] = [];
let serverThemeBlocks: Record<string, unknown>[] = [];
let serverCustomFonts: Record<string, unknown>[] = [];
let serverTutorials: Record<string, unknown>[] = [];
let serverChangelogs: Record<string, unknown>[] = [];
let serverSupportTickets: Record<string, unknown>[] = [];
let tenantSecretsEncryptedByTenantId: Record<string, string> = {};

function createDefaultFraudEngineState(): FraudEngineStoreState {
  return {
    apiKeys: [],
    tenantQuotas: {},
    creditGrants: [],
    verificationChannels: {},
    verificationChallenges: [],
    fraudProfiles: {},
    fraudCheckEvents: [],
    signalEdges: [],
    fraudDecisions: [],
  };
}

let fraudEngineState: FraudEngineStoreState = createDefaultFraudEngineState();

function syncServerStoreRecord(updatedStore: Record<string, unknown>): void {
  const storeId = String(updatedStore['id'] || '');
  const slugKey = String(updatedStore['slug'] || '').toLowerCase();
  const ownerUid = String(updatedStore['ownerUid'] || '');
  if (!storeId) return;
  merchantStoresById.set(storeId, updatedStore);
  if (slugKey) {
    merchantStoresBySlug.set(slugKey, updatedStore);
  }
  if (ownerUid) {
    const list = merchantStoresByUid.get(ownerUid) ?? [];
    const exists = list.some((s) => s['id'] === storeId);
    merchantStoresByUid.set(
      ownerUid,
      exists ? list.map((s) => (s['id'] === storeId ? updatedStore : s)) : [updatedStore, ...list],
    );
  }
}

function loadStoreFromDiskIfChanged(): void {
  try {
    if (!existsSync(MERCHANT_DATA_FILE)) return;
    const st = statSync(MERCHANT_DATA_FILE);
    if (st.mtimeMs === lastLoadedMtimeMs) return;

    const raw = readFileSync(MERCHANT_DATA_FILE, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as Partial<PersistedMerchantDatabase>;
    const now = Date.now();

    merchantAccountsByEmail.clear();
    merchantAccountsByUid.clear();
    if (Array.isArray(parsed.accounts)) {
      for (const acc of parsed.accounts) {
        if (acc && typeof acc.uid === 'string' && typeof acc.email === 'string') {
          const emailKey = acc.email.trim().toLowerCase();
          merchantAccountsByEmail.set(emailKey, acc);
          merchantAccountsByUid.set(acc.uid, acc);
        }
      }
    }

    activeSessionsByHash.clear();
    if (Array.isArray(parsed.sessions)) {
      for (const sess of parsed.sessions) {
        if (
          sess &&
          typeof sess.tokenHash === 'string' &&
          typeof sess.uid === 'string' &&
          typeof sess.expiresAt === 'number' &&
          sess.expiresAt > now
        ) {
          activeSessionsByHash.set(sess.tokenHash, sess);
        }
      }
    }

    merchantStoresById.clear();
    merchantStoresBySlug.clear();
    merchantStoresByUid.clear();
    if (Array.isArray(parsed.stores)) {
      for (const store of parsed.stores) {
        if (store && typeof store === 'object') {
          syncServerStoreRecord(store);
        }
      }
    }

    merchantCatalogByTenantId.clear();
    if (parsed.catalogs && typeof parsed.catalogs === 'object') {
      for (const [tenantId, cat] of Object.entries(parsed.catalogs)) {
        if (cat && typeof cat === 'object') {
          merchantCatalogByTenantId.set(tenantId, cat);
        }
      }
    }

    serverSubscriptionRequests = Array.isArray(parsed.subscriptionRequests)
      ? parsed.subscriptionRequests.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverPlatformSettings =
      parsed.platformSettings && typeof parsed.platformSettings === 'object' ? parsed.platformSettings : null;
    serverPackages = Array.isArray(parsed.packages)
      ? parsed.packages.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverFeatures = Array.isArray(parsed.features)
      ? parsed.features.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverThemeTemplates = Array.isArray(parsed.themeTemplates)
      ? parsed.themeTemplates.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverThemeBlocks = Array.isArray(parsed.themeBlocks)
      ? parsed.themeBlocks.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverCustomFonts = Array.isArray(parsed.customFonts)
      ? parsed.customFonts.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverTutorials = Array.isArray(parsed.tutorials)
      ? parsed.tutorials.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverChangelogs = Array.isArray(parsed.changelogs)
      ? parsed.changelogs.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    serverSupportTickets = Array.isArray(parsed.supportTickets)
      ? parsed.supportTickets.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      : [];
    tenantSecretsEncryptedByTenantId =
      parsed.tenantSecretsEncrypted && typeof parsed.tenantSecretsEncrypted === 'object'
        ? { ...parsed.tenantSecretsEncrypted }
        : {};
    if (parsed.fraudEngine && typeof parsed.fraudEngine === 'object') {
      const fe = parsed.fraudEngine as Partial<FraudEngineStoreState>;
      fraudEngineState = {
        apiKeys: Array.isArray(fe.apiKeys) ? fe.apiKeys : [],
        tenantQuotas: fe.tenantQuotas && typeof fe.tenantQuotas === 'object' ? fe.tenantQuotas : {},
        creditGrants: Array.isArray(fe.creditGrants) ? fe.creditGrants : [],
        verificationChannels:
          fe.verificationChannels && typeof fe.verificationChannels === 'object' ? fe.verificationChannels : {},
        verificationChallenges: Array.isArray(fe.verificationChallenges) ? fe.verificationChallenges : [],
        fraudProfiles: fe.fraudProfiles && typeof fe.fraudProfiles === 'object' ? fe.fraudProfiles : {},
        fraudCheckEvents: Array.isArray(fe.fraudCheckEvents) ? fe.fraudCheckEvents : [],
        signalEdges: Array.isArray(fe.signalEdges) ? fe.signalEdges : [],
        fraudDecisions: Array.isArray(fe.fraudDecisions) ? fe.fraudDecisions : [],
      };
    }

    lastLoadedMtimeMs = st.mtimeMs;
  } catch (err) {
    console.error('Failed to load persisted merchant store:', err);
  }
}

function persistStoreToDisk(): void {
  try {
    const dir = dirname(MERCHANT_DATA_FILE);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const now = Date.now();
    for (const [hash, sess] of activeSessionsByHash.entries()) {
      if (sess.expiresAt <= now) {
        activeSessionsByHash.delete(hash);
      }
    }
    const snapshot: PersistedMerchantDatabase = {
      version: 1,
      accounts: Array.from(merchantAccountsByUid.values()),
      sessions: Array.from(activeSessionsByHash.values()),
      stores: Array.from(merchantStoresById.values()),
      catalogs: Object.fromEntries(merchantCatalogByTenantId.entries()),
      subscriptionRequests: serverSubscriptionRequests,
      platformSettings: serverPlatformSettings,
      packages: serverPackages,
      features: serverFeatures,
      themeTemplates: serverThemeTemplates,
      themeBlocks: serverThemeBlocks,
      customFonts: serverCustomFonts,
      tutorials: serverTutorials,
      changelogs: serverChangelogs,
      supportTickets: serverSupportTickets,
      tenantSecretsEncrypted: tenantSecretsEncryptedByTenantId,
      fraudEngine: fraudEngineState,
    };
    const tmpPath = `${MERCHANT_DATA_FILE}.${process.pid}.${Date.now()}.${randomBytes(3).toString('hex')}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmpPath, MERCHANT_DATA_FILE);
    lastLoadedMtimeMs = statSync(MERCHANT_DATA_FILE).mtimeMs;
  } catch (err) {
    console.error('Failed to persist merchant store to disk:', err);
  }
}

// Initial hydration + keep synchronized across Vite SSR module reloads
loadStoreFromDiskIfChanged();
app.use('/api/v1', (_req, _res, next) => {
  loadStoreFromDiskIfChanged();
  next();
});
app.use('/v1', (_req, _res, next) => {
  loadStoreFromDiskIfChanged();
  next();
});

const ALLOWED_MERCHANT_PATCH_KEYS = new Set([
  'name',
  'customDomain',
  'themeConfig',
  'storeFontEn',
  'storeFontBn',
  'currencySymbol',
  'deliveryConfig',
  'paymentMethodsPublic',
  'orderSettings',
  'productSettings',
  'invoiceSettings',
  'chatWidgetConfig',
  'pixelPublicConfig',
  'fraudPublicConfig',
  'marketingConfig',
  'policyPages',
]);

function sanitizeSafeAssetUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function buildStarterServerCatalog(tenantId: string, ownerUid: string): ServerMerchantCatalog {
  const nowIso = new Date().toISOString();
  return {
    categories: [
      {
        id: 'cat_menswear',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Artisan Menswear',
        slug: 'artisan-menswear',
        imageUrl: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        priority: 1,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'cat_watches',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Timepieces',
        slug: 'timepieces',
        imageUrl: '/src/assets/images/product_watch_chronograph_1795042506793.jpg',
        priority: 2,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'cat_leather',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Leather Goods',
        slug: 'leather-goods',
        imageUrl: '/src/assets/images/product_leather_bag_1795042507765.jpg',
        priority: 3,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    products: [
      {
        id: 'prod_panjabi_navy',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Dhakai Combed Cotton Panjabi — Midnight Navy',
        slug: 'dhakai-cotton-panjabi-navy',
        categoryId: 'cat_menswear',
        categoryName: 'Artisan Menswear',
        sku: 'PNJ-NVY-01',
        regularPrice: 2650,
        salePrice: 2150,
        purchaseCost: 1180,
        stockQty: 42,
        openingStock: 42,
        lowStockThreshold: 6,
        desktopImage: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        description: '100% long-staple Egyptian cotton Panjabi with subtle tonal collar embroidery.',
        tags: ['Eid Collection', 'Cotton'],
        variants: [
          { sku: 'PNJ-NVY-M', size: 'M (40)', color: 'Navy', price: 2150, stock: 16 },
          { sku: 'PNJ-NVY-L', size: 'L (42)', color: 'Navy', price: 2150, stock: 18 },
          { sku: 'PNJ-NVY-XL', size: 'XL (44)', color: 'Navy', price: 2150, stock: 8 },
        ],
        status: 'ACTIVE',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'prod_watch_steel',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Kotha Minimalist Brushed-Steel Watch',
        slug: 'kotha-steel-watch',
        categoryId: 'cat_watches',
        categoryName: 'Timepieces',
        sku: 'WTC-STL-04',
        regularPrice: 4200,
        salePrice: 3490,
        purchaseCost: 2050,
        stockQty: 18,
        openingStock: 18,
        lowStockThreshold: 4,
        desktopImage: '/src/assets/images/product_watch_chronograph_1795042506793.jpg',
        description: '316L brushed stainless steel 40mm case with calfskin strap.',
        tags: ['Bestseller', 'Gift'],
        variants: [{ sku: 'WTC-STL-BRN', size: '40mm', color: 'Espresso', price: 3490, stock: 18 }],
        status: 'ACTIVE',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'prod_leather_bag',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Savar Full-Grain Crossbody Messenger',
        slug: 'savar-leather-crossbody',
        categoryId: 'cat_leather',
        categoryName: 'Leather Goods',
        sku: 'LTH-MSG-09',
        regularPrice: 3800,
        salePrice: 3250,
        purchaseCost: 1750,
        stockQty: 14,
        openingStock: 14,
        lowStockThreshold: 5,
        desktopImage: '/src/assets/images/product_leather_bag_1795042507765.jpg',
        description: 'Vegetable-tanned Bangladeshi full-grain leather crossbody messenger fitted with solid brass buckles.',
        tags: ['Handcrafted', 'Leather'],
        variants: [{ sku: 'LTH-MSG-ESP', size: '11-inch', color: 'Espresso', price: 3250, stock: 14 }],
        status: 'ACTIVE',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    orders: [
      {
        id: 'ord_1001',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        orderNumber: 'ORD-1001',
        customerName: 'Tanvir Ahmed',
        customerPhone: '01711223344',
        customerAddress: 'House 14, Road 6, Dhanmondi, Dhaka',
        deliveryZone: 'INSIDE_DHAKA',
        isRepeatCustomer: false,
        previousOrderCount: 0,
        fraudSuccessRate: 94,
        fraudRiskLevel: 'LOW',
        items: [
          {
            productId: 'prod_panjabi_navy',
            name: 'Dhakai Combed Cotton Panjabi — Midnight Navy',
            sku: 'PNJ-NVY-L',
            variantLabel: 'L (42) / Navy',
            qty: 1,
            unitCostSnapshot: 1180,
            unitSaleSnapshot: 2150,
            imageUrl: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
          },
        ],
        subtotalCostSnapshot: 1180,
        subtotalSaleSnapshot: 2150,
        deliveryCharge: 60,
        discount: 0,
        grandTotal: 2210,
        paymentMethod: 'COD',
        paymentStatus: 'UNPAID',
        orderStatus: 'PENDING',
        isRead: false,
        isPreOrder: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    reviews: [],
    offers: [],
    blogs: [],
  };
}

function toPublicStorefrontTenant(store: Record<string, unknown>): Record<string, unknown> {
  return {
    id: store['id'],
    name: store['name'],
    slug: store['slug'],
    customDomain: store['customDomain'] ?? '',
    domainVerified: Boolean(store['domainVerified']),
    ownerUid: store['ownerUid'],
    staffUids: [],
    packageId: store['packageId'],
    packageName: store['packageName'],
    subscriptionStatus: store['subscriptionStatus'],
    grantedFeatures: store['grantedFeatures'] ?? [],
    revokedFeatures: store['revokedFeatures'] ?? [],
    unlockedThemeIds: store['unlockedThemeIds'] ?? [],
    unlockedBlockIds: store['unlockedBlockIds'] ?? [],
    themeConfig: store['themeConfig'],
    storeFontEn: store['storeFontEn'],
    storeFontBn: store['storeFontBn'],
    currencySymbol: store['currencySymbol'] ?? '৳',
    deliveryConfig: store['deliveryConfig'],
    paymentMethodsPublic: store['paymentMethodsPublic'],
    orderSettings: store['orderSettings'],
    productSettings: store['productSettings'],
    invoiceSettings: store['invoiceSettings'],
    chatWidgetConfig: store['chatWidgetConfig'],
    pixelPublicConfig: store['pixelPublicConfig'],
    fraudPublicConfig: store['fraudPublicConfig'],
    marketingConfig: store['marketingConfig'],
    policyPages: store['policyPages'],
    active: Boolean(store['active'] ?? true),
    createdAt: store['createdAt'],
    updatedAt: store['updatedAt'],
  };
}

function hashPasswordScrypt(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString('hex');
}

function verifyPasswordScrypt(password: string, salt: string, storedHex: string): boolean {
  const derived = Buffer.from(hashPasswordScrypt(password, salt), 'hex');
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return timingSafeEqual(derived, stored);
}

function hashOtpCode(uid: string, code: string): string {
  return createHmac('sha256', SESSION_SIGNING_KEY).update(`${uid}:${code}`).digest('hex');
}

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function extractCookie(req: express.Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return part.slice(eq + 1).trim();
      }
    }
  }
  return null;
}

function isHttpsRequest(req: express.Request): boolean {
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || fwdProto === 'https';
}

function setSessionCookie(req: express.Request, res: express.Response, token: string, maxAgeSec: number): void {
  const parts = [
    `${MERCHANT_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const parts = [
    `${MERCHANT_SESSION_COOKIE}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function isSameOriginMutationSafe(req: express.Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (!origin || !expectedHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function createOpaqueSession(
  account: ServerMerchantAccount,
  rememberMe: boolean,
): { token: string; maxAgeSec: number } {
  const maxAgeSec = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  activeSessionsByHash.set(tokenHash, {
    tokenHash,
    uid: account.uid,
    email: account.email,
    expiresAt: Date.now() + maxAgeSec * 1000,
  });
  persistStoreToDisk();
  return { token, maxAgeSec };
}

function resolveSessionToken(req: express.Request): { token: string; viaCookie: boolean } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && bearer.length <= 256) {
      return { token: bearer, viaCookie: false };
    }
  }
  const cookieToken = extractCookie(req, MERCHANT_SESSION_COOKIE);
  if (cookieToken && cookieToken.length <= 256) {
    return { token: cookieToken, viaCookie: true };
  }
  return null;
}

function verifyBearerRequest(req: express.Request): ServerMerchantAccount | null {
  const resolved = resolveSessionToken(req);
  if (!resolved) return null;
  if (resolved.viaCookie && req.method !== 'GET' && req.method !== 'HEAD' && !isSameOriginMutationSafe(req)) {
    return null;
  }
  const tokenHash = hashSessionToken(resolved.token);
  const sess = activeSessionsByHash.get(tokenHash);
  if (!sess || sess.expiresAt < Date.now()) {
    if (sess) {
      activeSessionsByHash.delete(tokenHash);
      persistStoreToDisk();
    }
    return null;
  }
  return merchantAccountsByUid.get(sess.uid) ?? null;
}

function toPublicMerchantUser(acc: ServerMerchantAccount) {
  return {
    uid: acc.uid,
    email: acc.email,
    displayName: acc.displayName,
    phoneNumber: acc.mobile,
    emailVerified: acc.emailVerified,
    phoneVerified: acc.phoneVerified,
  };
}

async function issueEmailVerificationOtp(
  acc: ServerMerchantAccount,
): Promise<{ deliveryMode: 'EMAIL' | 'PREVIEW'; previewOtp?: string }> {
  const code = String(randomInt(100000, 999999));
  pendingEmailOtps.set(acc.uid, {
    codeHash: hashOtpCode(acc.uid, code),
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
  });

  const resendApiKey = process.env['RESEND_API_KEY']?.trim();
  const emailFrom = process.env['EMAIL_FROM']?.trim() || 'EcomSentrix <onboarding@resend.dev>';
  if (resendApiKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [acc.email],
          subject: 'Verify your EcomSentrix email address',
          text: `Your EcomSentrix verification code is ${code}. It expires in 10 minutes.`,
        }),
      });
      if (resp.ok) {
        return { deliveryMode: 'EMAIL' };
      }
    } catch {
      // Fallback to preview code if external SMTP/Resend provider is unreachable
    }
  }
  return { deliveryMode: 'PREVIEW', previewOtp: code };
}

function isStrongPassword(pw: string): boolean {
  return pw.length >= 8 && /[A-Z]/.test(pw) && /[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw);
}

app.post('/api/v1/auth/signup', async (req, res) => {
  const firstName = typeof req.body?.firstName === 'string' ? req.body.firstName.trim().slice(0, 40) : '';
  const lastName = typeof req.body?.lastName === 'string' ? req.body.lastName.trim().slice(0, 40) : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
  const rawMobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!firstName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid name and email address.' });
    return;
  }
  if (!isStrongPassword(password)) {
    res.status(400).json({
      error: 'Password must be at least 8 characters with 1 uppercase letter, 1 number, and 1 special symbol.',
    });
    return;
  }
  if (merchantAccountsByEmail.has(email)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
    return;
  }

  const normalizedPhone = normalizeBdPhoneServer(rawMobile);
  const mobile = normalizedPhone.startsWith('01')
    ? normalizedPhone
    : normalizedPhone.startsWith('1') && normalizedPhone.length === 10
      ? `0${normalizedPhone}`
      : rawMobile.slice(0, 20);

  const salt = randomBytes(16).toString('hex');
  const account: ServerMerchantAccount = {
    uid: `merch_${randomBytes(10).toString('hex')}`,
    email,
    firstName,
    lastName,
    displayName: `${firstName} ${lastName}`.trim(),
    mobile,
    passwordSalt: salt,
    passwordHash: hashPasswordScrypt(password, salt),
    emailVerified: false,
    phoneVerified: false,
    createdAt: new Date().toISOString(),
  };

  merchantAccountsByEmail.set(email, account);
  merchantAccountsByUid.set(account.uid, account);

  const session = createOpaqueSession(account, true);
  setSessionCookie(req, res, session.token, session.maxAgeSec);
  const otpInfo = await issueEmailVerificationOtp(account);

  res.status(201).json({
    token: session.token,
    user: toPublicMerchantUser(account),
    verification: {
      emailVerified: false,
      phoneVerified: false,
      phoneVerificationEnabled: false,
      deliveryMode: otpInfo.deliveryMode,
      ...(otpInfo.previewOtp ? { previewOtp: otpInfo.previewOtp } : {}),
    },
  });
});

app.post('/api/v1/auth/signin', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rememberMe = req.body?.rememberMe !== false;

  if (!email || !password) {
    res.status(400).json({ error: 'Please enter both email and password.' });
    return;
  }

  const account = merchantAccountsByEmail.get(email);
  if (!account || !verifyPasswordScrypt(password, account.passwordSalt, account.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password. Please check your credentials and try again.' });
    return;
  }

  const session = createOpaqueSession(account, rememberMe);
  setSessionCookie(req, res, session.token, session.maxAgeSec);
  let otpInfo: { deliveryMode: 'EMAIL' | 'PREVIEW'; previewOtp?: string } | null = null;
  if (!account.emailVerified) {
    otpInfo = await issueEmailVerificationOtp(account);
  }

  res.json({
    token: session.token,
    user: toPublicMerchantUser(account),
    verification: {
      emailVerified: account.emailVerified,
      phoneVerified: account.phoneVerified,
      phoneVerificationEnabled: false,
      deliveryMode: otpInfo?.deliveryMode ?? 'PREVIEW',
      ...(otpInfo?.previewOtp ? { previewOtp: otpInfo.previewOtp } : {}),
    },
  });
});

app.post('/api/v1/auth/firebase-bridge', async (req, res) => {
  const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken : undefined;
  const verified = await verifyFirebaseIdToken(req, bodyToken);
  if (!verified) {
    res.status(401).json({ error: 'Valid Firebase session token is required.' });
    return;
  }

  let account =
    merchantAccountsByUid.get(verified.uid) ?? merchantAccountsByEmail.get(verified.email);
  if (!account) {
    const nameParts = verified.displayName.split(/\s+/);
    const firstName = nameParts[0] || 'Merchant';
    const lastName = nameParts.slice(1).join(' ');
    const salt = randomBytes(16).toString('hex');
    account = {
      uid: verified.uid,
      email: verified.email,
      firstName: firstName.slice(0, 40),
      lastName: lastName.slice(0, 40),
      displayName: verified.displayName,
      mobile: '',
      passwordSalt: salt,
      passwordHash: hashPasswordScrypt(randomBytes(24).toString('hex'), salt),
      emailVerified: verified.emailVerified,
      phoneVerified: false,
      createdAt: new Date().toISOString(),
    };
    merchantAccountsByEmail.set(verified.email, account);
    merchantAccountsByUid.set(account.uid, account);
  } else if (verified.emailVerified && !account.emailVerified) {
    account.emailVerified = true;
  }

  const session = createOpaqueSession(account, true);
  setSessionCookie(req, res, session.token, session.maxAgeSec);
  let otpInfo: { deliveryMode: 'EMAIL' | 'PREVIEW'; previewOtp?: string } | null = null;
  if (!account.emailVerified) {
    otpInfo = await issueEmailVerificationOtp(account);
  } else {
    persistStoreToDisk();
  }

  res.json({
    token: session.token,
    user: toPublicMerchantUser(account),
    verification: {
      emailVerified: account.emailVerified,
      phoneVerified: account.phoneVerified,
      phoneVerificationEnabled: false,
      deliveryMode: otpInfo?.deliveryMode ?? 'PREVIEW',
      ...(otpInfo?.previewOtp ? { previewOtp: otpInfo.previewOtp } : {}),
    },
  });
});

app.get('/api/v1/auth/session', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const resolved = resolveSessionToken(req);
  if (!resolved) {
    res.json({ authenticated: false, user: null });
    return;
  }
  const tokenHash = hashSessionToken(resolved.token);
  const sess = activeSessionsByHash.get(tokenHash);
  if (!sess || sess.expiresAt < Date.now()) {
    if (sess) {
      activeSessionsByHash.delete(tokenHash);
      persistStoreToDisk();
    }
    clearSessionCookie(req, res);
    res.json({ authenticated: false, user: null });
    return;
  }
  const account = merchantAccountsByUid.get(sess.uid);
  if (!account) {
    activeSessionsByHash.delete(tokenHash);
    persistStoreToDisk();
    clearSessionCookie(req, res);
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    token: resolved.token,
    user: toPublicMerchantUser(account),
  });
});

app.post('/api/v1/auth/signout', (req, res) => {
  const resolved = resolveSessionToken(req);
  if (resolved) {
    if (resolved.viaCookie && !isSameOriginMutationSafe(req)) {
      res.status(403).json({ error: 'Cross-origin signout blocked.' });
      return;
    }
    const tokenHash = hashSessionToken(resolved.token);
    if (activeSessionsByHash.delete(tokenHash)) {
      persistStoreToDisk();
    }
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/v1/auth/send-email-otp', async (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const otpInfo = await issueEmailVerificationOtp(account);
  res.json({
    ok: true,
    deliveryMode: otpInfo.deliveryMode,
    ...(otpInfo.previewOtp ? { previewOtp: otpInfo.previewOtp } : {}),
  });
});

app.post('/api/v1/auth/verify-email-otp', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '').slice(0, 6) : '';
  if (code.length !== 6) {
    res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    return;
  }

  const pending = pendingEmailOtps.get(account.uid);
  if (!pending || pending.expiresAt < Date.now()) {
    pendingEmailOtps.delete(account.uid);
    res.status(400).json({ error: 'Verification code expired. Please resend a new code.' });
    return;
  }
  if (pending.attempts >= 5) {
    pendingEmailOtps.delete(account.uid);
    res.status(429).json({ error: 'Too many invalid attempts. Please request a new verification code.' });
    return;
  }

  pending.attempts += 1;
  const candidateBuf = Buffer.from(hashOtpCode(account.uid, code), 'hex');
  const storedBuf = Buffer.from(pending.codeHash, 'hex');
  if (candidateBuf.length !== storedBuf.length || !timingSafeEqual(candidateBuf, storedBuf)) {
    res.status(400).json({ error: 'Incorrect verification code. Please try again.' });
    return;
  }

  pendingEmailOtps.delete(account.uid);
  account.emailVerified = true;
  persistStoreToDisk();
  res.json({
    verified: true,
    user: toPublicMerchantUser(account),
  });
});

app.post('/api/v1/auth/reset-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  // Always return a generic response so registered emails cannot be enumerated
  res.json({
    ok: true,
    message: `If an account exists for ${email}, password reset instructions have been prepared.`,
  });
});

app.get('/api/v1/merchant/stores', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!account.emailVerified) {
    res.status(403).json({ error: 'Please verify your email address first.' });
    return;
  }
  res.json({ stores: merchantStoresByUid.get(account.uid) ?? [] });
});

app.post('/api/v1/merchant/stores', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!account.emailVerified) {
    res.status(403).json({ error: 'Please verify your email address before creating a store.' });
    return;
  }

  const tenant = req.body?.tenant;
  if (
    !tenant ||
    typeof tenant !== 'object' ||
    typeof tenant.id !== 'string' ||
    typeof tenant.name !== 'string' ||
    typeof tenant.slug !== 'string'
  ) {
    res.status(400).json({ error: 'Invalid store payload.' });
    return;
  }

  let cleanSlug = tenant.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  if (cleanSlug.length < 2) {
    res.status(400).json({ error: 'Invalid store URL slug.' });
    return;
  }
  const existingSlugStore = merchantStoresBySlug.get(cleanSlug);
  if (existingSlugStore && existingSlugStore['ownerUid'] !== account.uid) {
    cleanSlug = `${cleanSlug}-${Date.now().toString().slice(-4)}`;
  }

  const storeId = `store_${cleanSlug}`;
  const rawTheme =
    tenant.themeConfig && typeof tenant.themeConfig === 'object'
      ? { ...(tenant.themeConfig as Record<string, unknown>) }
      : undefined;
  if (rawTheme && 'heroImageUrl' in rawTheme) {
    rawTheme['heroImageUrl'] = sanitizeSafeAssetUrl(rawTheme['heroImageUrl']);
  }

  const subscriptionMode =
    req.body?.subscriptionMode === 'PAID_PENDING' ? 'PAID_PENDING' : 'TRIAL';
  const requestedTrialDays = Math.min(
    90,
    Math.max(1, Math.floor(Number(tenant.subscriptionDaysLeft) || 14)),
  );
  const isPaidPending = subscriptionMode === 'PAID_PENDING';

  const nowIso = new Date().toISOString();
  const sanitizedTenant: Record<string, unknown> = {
    ...(tenant as Record<string, unknown>),
    id: storeId,
    slug: cleanSlug,
    name: tenant.name.trim().slice(0, 80),
    ownerUid: account.uid,
    staffUids: [account.uid],
    domainVerified: false,
    grantedFeatures: [],
    revokedFeatures: [],
    unlockedThemeIds: [],
    unlockedBlockIds: [],
    subscriptionStatus: isPaidPending ? 'EXPIRED' : 'TRIAL',
    subscriptionDaysLeft: isPaidPending ? 0 : requestedTrialDays,
    active: !isPaidPending,
    storageSource: 'SERVER',
    ...(rawTheme ? { themeConfig: rawTheme } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  syncServerStoreRecord(sanitizedTenant);
  const seedSample = req.body?.seedSampleCatalog !== false;
  if (!merchantCatalogByTenantId.has(storeId)) {
    merchantCatalogByTenantId.set(
      storeId,
      seedSample
        ? buildStarterServerCatalog(storeId, account.uid)
        : { categories: [], products: [], orders: [], reviews: [], offers: [], blogs: [] },
    );
  }
  persistStoreToDisk();
  res.status(201).json({ store: sanitizedTenant });
});

app.patch('/api/v1/merchant/stores/:storeId', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!account.emailVerified) {
    res.status(403).json({ error: 'Please verify your email address first.' });
    return;
  }

  const storeId = String(req.params['storeId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing || existing['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }

  const patch = req.body?.patch;
  if (!patch || typeof patch !== 'object') {
    res.status(400).json({ error: 'Invalid update payload.' });
    return;
  }

  const filteredPatch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (!ALLOWED_MERCHANT_PATCH_KEYS.has(key)) continue;
    if (key === 'name' && typeof value === 'string') {
      const trimmed = value.trim().slice(0, 80);
      if (trimmed.length >= 2) filteredPatch['name'] = trimmed;
    } else if (key === 'themeConfig' && value && typeof value === 'object') {
      const themeCopy = { ...(value as Record<string, unknown>) };
      if ('heroImageUrl' in themeCopy) {
        themeCopy['heroImageUrl'] = sanitizeSafeAssetUrl(themeCopy['heroImageUrl']);
      }
      filteredPatch['themeConfig'] = themeCopy;
    } else {
      filteredPatch[key] = value;
    }
  }

  const updatedStore: Record<string, unknown> = {
    ...existing,
    ...filteredPatch,
    id: existing['id'],
    slug: existing['slug'],
    ownerUid: account.uid,
    subscriptionStatus: existing['subscriptionStatus'],
    active: Boolean(existing['active']),
    storageSource: 'SERVER',
    updatedAt: new Date().toISOString(),
  };

  syncServerStoreRecord(updatedStore);
  persistStoreToDisk();
  res.json({ store: updatedStore });
});

app.get('/api/v1/merchant/subscription-requests', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const mine = serverSubscriptionRequests.filter((r) => r['requesterUid'] === account.uid);
  res.json({ subscriptionRequests: mine });
});

app.post('/api/v1/merchant/subscription-requests', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const body = req.body as Record<string, unknown> | undefined;
  const tenantId = typeof body?.['tenantId'] === 'string' ? body['tenantId'].trim().slice(0, 128) : '';
  const store = merchantStoresById.get(tenantId);
  if (!store || store['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }

  const allowedTypes = new Set(['PACKAGE_UPGRADE', 'FEATURE_UNLOCK', 'THEME_UNLOCK', 'BLOCK_UNLOCK']);
  const requestType =
    typeof body?.['requestType'] === 'string' && allowedTypes.has(body['requestType'])
      ? body['requestType']
      : 'PACKAGE_UPGRADE';
  const targetKey =
    typeof body?.['targetKey'] === 'string'
      ? body['targetKey'].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : '';
  const targetLabel =
    typeof body?.['targetLabel'] === 'string' ? body['targetLabel'].trim().slice(0, 100) : targetKey;
  const amountBdt = Math.min(1000000, Math.max(0, Number(body?.['amountBdt']) || 0));
  const allowedPay = new Set(['BKASH_MANUAL', 'NAGAD_MANUAL', 'BANK_TRANSFER', 'AUTO_GATEWAY']);
  const paymentMethod =
    typeof body?.['paymentMethod'] === 'string' && allowedPay.has(body['paymentMethod'])
      ? body['paymentMethod']
      : 'BKASH_MANUAL';
  const trxId = typeof body?.['trxId'] === 'string' ? body['trxId'].trim().slice(0, 64) : '';
  const senderPhone =
    typeof body?.['senderPhone'] === 'string' ? body['senderPhone'].trim().slice(0, 24) : '';
  const rawCycleMonths = Number(body?.['billingCycleMonths']);
  const billingCycleMonths =
    Number.isFinite(rawCycleMonths) && rawCycleMonths >= 1 && rawCycleMonths <= 36
      ? Math.floor(rawCycleMonths)
      : undefined;

  if (!targetKey || trxId.length < 4) {
    res.status(400).json({ error: 'Please provide a valid package/target and payment Transaction ID (min 4 chars).' });
    return;
  }

  const nowIso = new Date().toISOString();
  const reqRecord: Record<string, unknown> = {
    id: `sub_${Date.now()}_${randomBytes(3).toString('hex')}`,
    tenantId,
    tenantName: String(store['name'] || tenantId),
    requesterUid: account.uid,
    requestType,
    targetKey,
    targetLabel,
    amountBdt,
    paymentMethod,
    trxId,
    senderPhone,
    ...(billingCycleMonths ? { billingCycleMonths } : {}),
    status: 'PENDING_REVIEW',
    storageSource: 'SERVER',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  serverSubscriptionRequests.unshift(reqRecord);
  persistStoreToDisk();
  res.status(201).json({ request: reqRecord });
});

// =============================================================================
// SUPER ADMIN SERVER-BACKED TENANT & BILLING MANAGEMENT API
// =============================================================================

app.get('/api/v1/super-admin/tenants', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const stores = Array.from(merchantStoresById.values()).map((s) => ({
    ...s,
    storageSource: 'SERVER',
  }));
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    stores,
    subscriptionRequests: serverSubscriptionRequests,
  });
});

app.patch('/api/v1/super-admin/tenants/:storeId', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const storeId = String(req.params['storeId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing) {
    res.status(404).json({ error: 'Server store not found.' });
    return;
  }
  const patch = req.body?.patch as Record<string, unknown> | undefined;
  if (!patch || typeof patch !== 'object') {
    res.status(400).json({ error: 'Invalid update payload.' });
    return;
  }

  const allowedStatuses = new Set(['ACTIVE', 'TRIAL', 'SUSPENDED', 'EXPIRED']);
  const next: Record<string, unknown> = { ...existing };

  if (typeof patch['packageId'] === 'string' && patch['packageId'].trim()) {
    next['packageId'] = patch['packageId'].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  }
  if (typeof patch['packageName'] === 'string' && patch['packageName'].trim()) {
    next['packageName'] = patch['packageName'].trim().slice(0, 80);
  }
  if (typeof patch['subscriptionStatus'] === 'string' && allowedStatuses.has(patch['subscriptionStatus'])) {
    next['subscriptionStatus'] = patch['subscriptionStatus'];
    next['active'] = patch['subscriptionStatus'] === 'ACTIVE' || patch['subscriptionStatus'] === 'TRIAL';
    if (patch['subscriptionStatus'] === 'ACTIVE' && Number(next['subscriptionDaysLeft'] ?? 0) <= 0) {
      next['subscriptionDaysLeft'] = 30;
      next['subscriptionExpiresAt'] = new Date(Date.now() + 30 * 86_400_000).toISOString();
    }
  }
  if (typeof patch['subscriptionDaysLeft'] === 'number' && Number.isFinite(patch['subscriptionDaysLeft'])) {
    const clampedDays = Math.max(0, Math.min(3650, Math.floor(patch['subscriptionDaysLeft'])));
    next['subscriptionDaysLeft'] = clampedDays;
    next['subscriptionExpiresAt'] = new Date(Date.now() + clampedDays * 86_400_000).toISOString();
  }
  if (typeof patch['subscriptionExpiresAt'] === 'string' && patch['subscriptionExpiresAt'].trim()) {
    next['subscriptionExpiresAt'] = patch['subscriptionExpiresAt'].trim().slice(0, 40);
  }
  if (typeof patch['billingCycleMonths'] === 'number' && Number.isFinite(patch['billingCycleMonths'])) {
    next['billingCycleMonths'] = Math.max(1, Math.min(36, Math.floor(patch['billingCycleMonths'])));
  }
  if (typeof patch['domainVerified'] === 'boolean') {
    next['domainVerified'] = patch['domainVerified'];
  }
  if (Array.isArray(patch['grantedFeatures'])) {
    next['grantedFeatures'] = patch['grantedFeatures']
      .filter((k): k is string => typeof k === 'string')
      .slice(0, 64);
  }
  if (Array.isArray(patch['revokedFeatures'])) {
    next['revokedFeatures'] = patch['revokedFeatures']
      .filter((k): k is string => typeof k === 'string')
      .slice(0, 64);
  }
  if (Array.isArray(patch['unlockedThemeIds'])) {
    next['unlockedThemeIds'] = patch['unlockedThemeIds']
      .filter((k): k is string => typeof k === 'string')
      .slice(0, 32);
  }
  if (Array.isArray(patch['unlockedBlockIds'])) {
    next['unlockedBlockIds'] = patch['unlockedBlockIds']
      .filter((k): k is string => typeof k === 'string')
      .slice(0, 64);
  }
  if (typeof patch['active'] === 'boolean') {
    next['active'] = patch['active'];
  }

  next['storageSource'] = 'SERVER';
  next['updatedAt'] = new Date().toISOString();
  syncServerStoreRecord(next);
  persistStoreToDisk();
  res.json({ store: next });
});

app.post('/api/v1/super-admin/subscription-requests/:reqId/review', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const reqId = String(req.params['reqId'] || '').trim();
  const idx = serverSubscriptionRequests.findIndex((r) => r['id'] === reqId);
  if (idx < 0) {
    res.status(404).json({ error: 'Subscription request not found.' });
    return;
  }
  const current = serverSubscriptionRequests[idx];
  if (current['status'] !== 'PENDING_REVIEW') {
    res.status(409).json({ error: 'This subscription request has already been processed.' });
    return;
  }

  const decision = req.body?.decision === 'APPROVED' ? 'APPROVED' : req.body?.decision === 'REJECTED' ? 'REJECTED' : null;
  if (!decision) {
    res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
    return;
  }

  const reviewNote =
    typeof req.body?.reviewNote === 'string'
      ? req.body.reviewNote.trim().slice(0, 240)
      : decision === 'APPROVED'
        ? 'Verified & unlocked by Super Admin'
        : 'TrxID could not be verified. Contact billing support.';
  const nowIso = new Date().toISOString();

  const updatedReq: Record<string, unknown> = {
    ...current,
    status: decision,
    reviewNote,
    updatedAt: nowIso,
  };
  serverSubscriptionRequests[idx] = updatedReq;

  let updatedStore: Record<string, unknown> | null = null;
  if (decision === 'APPROVED') {
    const storeId = String(current['tenantId'] || '');
    const store = merchantStoresById.get(storeId);
    if (store) {
      const targetKey = String(current['targetKey'] || '');
      const nextStore: Record<string, unknown> = { ...store, storageSource: 'SERVER', updatedAt: nowIso };
      if (current['requestType'] === 'PACKAGE_UPGRADE') {
        const cycleMonths = Number(current['billingCycleMonths']) || 1;
        const addDays = cycleMonths === 12 ? 365 : cycleMonths === 6 ? 180 : cycleMonths === 3 ? 90 : 30;
        const nowMs = Date.now();
        const existingExpMs =
          typeof store['subscriptionExpiresAt'] === 'string' ? Date.parse(store['subscriptionExpiresAt']) : NaN;
        const isRenewalOfActive =
          store['subscriptionStatus'] === 'ACTIVE' &&
          Number.isFinite(existingExpMs) &&
          existingExpMs > nowMs &&
          String(store['packageId'] || '') === targetKey;
        const baseMs = isRenewalOfActive ? existingExpMs : nowMs;
        const nextExpiresMs = baseMs + addDays * 86_400_000;
        const totalDaysLeft = Math.max(1, Math.ceil((nextExpiresMs - nowMs) / 86_400_000));

        nextStore['packageId'] = targetKey;
        nextStore['packageName'] =
          typeof req.body?.packageName === 'string' && req.body.packageName.trim()
            ? req.body.packageName.trim().slice(0, 80)
            : String(current['targetLabel'] || targetKey);
        nextStore['subscriptionStatus'] = 'ACTIVE';
        nextStore['subscriptionDaysLeft'] = totalDaysLeft;
        nextStore['subscriptionExpiresAt'] = new Date(nextExpiresMs).toISOString();
        nextStore['billingCycleMonths'] = cycleMonths;
        nextStore['active'] = true;
      } else if (current['requestType'] === 'FEATURE_UNLOCK') {
        const grants = Array.isArray(store['grantedFeatures'])
          ? (store['grantedFeatures'] as string[])
          : [];
        const revokes = Array.isArray(store['revokedFeatures'])
          ? (store['revokedFeatures'] as string[])
          : [];
        nextStore['grantedFeatures'] = Array.from(new Set([...grants, targetKey]));
        nextStore['revokedFeatures'] = revokes.filter((k) => k !== targetKey);
      } else if (current['requestType'] === 'THEME_UNLOCK') {
        const themes = Array.isArray(store['unlockedThemeIds'])
          ? (store['unlockedThemeIds'] as string[])
          : [];
        nextStore['unlockedThemeIds'] = Array.from(new Set([...themes, targetKey]));
      } else if (current['requestType'] === 'BLOCK_UNLOCK') {
        const blocks = Array.isArray(store['unlockedBlockIds'])
          ? (store['unlockedBlockIds'] as string[])
          : [];
        nextStore['unlockedBlockIds'] = Array.from(new Set([...blocks, targetKey]));
      }
      syncServerStoreRecord(nextStore);
      updatedStore = nextStore;
    }
  }

  persistStoreToDisk();
  res.json({ request: updatedReq, store: updatedStore });
});

function sanitizeHexColorServer(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toLowerCase()}`;
  return fallback;
}

const VALID_BUTTON_EFFECTS_SERVER = new Set([
  'RISING_BUBBLES',
  'SOFT_SPARKLE',
  'SHIMMER_SWEEP',
  'GENTLE_DRIFT',
]);

function sanitizePlatformSettingsPayload(
  raw: Record<string, unknown>,
  existing?: Record<string, unknown> | null,
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const primaryColor = sanitizeHexColorServer(
    raw['primaryColor'] ?? existing?.['primaryColor'],
    '#032679',
  );
  const accentColor = sanitizeHexColorServer(
    raw['accentColor'] ?? existing?.['accentColor'],
    '#f37700',
  );
  const menuActiveColor = sanitizeHexColorServer(
    raw['menuActiveColor'] ?? existing?.['menuActiveColor'],
    primaryColor,
  );
  const rawMenuRadius = Number(raw['menuBorderRadiusPx'] ?? existing?.['menuBorderRadiusPx'] ?? 11);
  const menuBorderRadiusPx =
    Number.isFinite(rawMenuRadius) && rawMenuRadius >= 0
      ? Math.min(999, Math.round(rawMenuRadius))
      : 11;
  const rawTrialDays = Number(raw['trialDays'] ?? existing?.['trialDays'] ?? 14);
  const trialDays =
    Number.isFinite(rawTrialDays) ? Math.min(90, Math.max(1, Math.floor(rawTrialDays))) : 14;
  const rawGraceDays = Number(raw['gracePeriodDays'] ?? existing?.['gracePeriodDays'] ?? 2);
  const gracePeriodDays =
    Number.isFinite(rawGraceDays) ? Math.min(30, Math.max(0, Math.floor(rawGraceDays))) : 2;
  const rawEffectStyle = String(raw['buttonEffectStyle'] ?? existing?.['buttonEffectStyle'] ?? 'RISING_BUBBLES');
  const buttonEffectStyle = VALID_BUTTON_EFFECTS_SERVER.has(rawEffectStyle)
    ? rawEffectStyle
    : 'RISING_BUBBLES';

  return {
    ...(existing ?? {}),
    id: 'global',
    brandName: String(raw['brandName'] ?? existing?.['brandName'] ?? 'Ecomsentrix').trim().slice(0, 80) || 'Ecomsentrix',
    tagline: String(raw['tagline'] ?? existing?.['tagline'] ?? 'Bangladesh Multi-Tenant E-Commerce & Store Admin SaaS').trim().slice(0, 180),
    heroTitle: String(raw['heroTitle'] ?? existing?.['heroTitle'] ?? 'Launch, Protect & Scale Your Bangladesh E-Commerce Brand').trim().slice(0, 160),
    heroSubtitle: String(raw['heroSubtitle'] ?? existing?.['heroSubtitle'] ?? '').trim().slice(0, 360),
    heroCtaText: String(raw['heroCtaText'] ?? existing?.['heroCtaText'] ?? 'Create Your Store Free').trim().slice(0, 48),
    adminVersion: String(raw['adminVersion'] ?? existing?.['adminVersion'] ?? 'v1.1.0').trim().slice(0, 24) || 'v1.1.0',
    lastUpdatedLabel: String(raw['lastUpdatedLabel'] ?? existing?.['lastUpdatedLabel'] ?? '20 Nov 2026').trim().slice(0, 32),
    platformEnFontId: String(raw['platformEnFontId'] ?? existing?.['platformEnFontId'] ?? 'en_plus_jakarta').slice(0, 64),
    platformBnFontId: String(raw['platformBnFontId'] ?? existing?.['platformBnFontId'] ?? 'bn_anek_bangla').slice(0, 64),
    platformEnFontFamily: String(raw['platformEnFontFamily'] ?? existing?.['platformEnFontFamily'] ?? 'Plus Jakarta Sans').slice(0, 120),
    platformBnFontFamily: String(raw['platformBnFontFamily'] ?? existing?.['platformBnFontFamily'] ?? 'Anek Bangla').slice(0, 120),
    platformEnFontUrl: sanitizeSafeAssetUrl(raw['platformEnFontUrl'] ?? existing?.['platformEnFontUrl'] ?? ''),
    platformBnFontUrl: sanitizeSafeAssetUrl(raw['platformBnFontUrl'] ?? existing?.['platformBnFontUrl'] ?? ''),
    primaryColor,
    accentColor,
    menuActiveColor,
    menuBorderRadiusPx,
    buttonEffectEnabled:
      typeof raw['buttonEffectEnabled'] === 'boolean'
        ? raw['buttonEffectEnabled']
        : typeof existing?.['buttonEffectEnabled'] === 'boolean'
          ? existing['buttonEffectEnabled']
          : true,
    buttonEffectStyle,
    manualBkashNumber: String(raw['manualBkashNumber'] ?? existing?.['manualBkashNumber'] ?? '').trim().slice(0, 32),
    manualNagadNumber: String(raw['manualNagadNumber'] ?? existing?.['manualNagadNumber'] ?? '').trim().slice(0, 32),
    supportWhatsapp: String(raw['supportWhatsapp'] ?? existing?.['supportWhatsapp'] ?? '').trim().slice(0, 32),
    freeTrialEnabled:
      typeof raw['freeTrialEnabled'] === 'boolean'
        ? raw['freeTrialEnabled']
        : typeof existing?.['freeTrialEnabled'] === 'boolean'
          ? existing['freeTrialEnabled']
          : true,
    trialPackageId: String(raw['trialPackageId'] ?? existing?.['trialPackageId'] ?? 'starter').trim().slice(0, 64) || 'starter',
    trialDays,
    gracePeriodEnabled:
      typeof raw['gracePeriodEnabled'] === 'boolean'
        ? raw['gracePeriodEnabled']
        : typeof existing?.['gracePeriodEnabled'] === 'boolean'
          ? existing['gracePeriodEnabled']
          : true,
    gracePeriodDays,
    updatedAt: nowIso,
  };
}

function sanitizePackagePayload(
  pkgId: string,
  raw: Record<string, unknown>,
  existing?: Record<string, unknown> | null,
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const base = existing ?? {};
  const mode =
    raw['buttonColorMode'] === 'SOLID' || raw['buttonColorMode'] === 'GRADIENT'
      ? raw['buttonColorMode']
      : base['buttonColorMode'] === 'SOLID' || base['buttonColorMode'] === 'GRADIENT'
        ? base['buttonColorMode']
        : 'GRADIENT';
  const colorStart = sanitizeHexColorServer(raw['buttonColorStart'] ?? base['buttonColorStart'], '#032679');
  const colorEnd = sanitizeHexColorServer(raw['buttonColorEnd'] ?? base['buttonColorEnd'], '#f37700');
  const borderColor = sanitizeHexColorServer(raw['buttonBorderColor'] ?? base['buttonBorderColor'], colorEnd);
  const rawRadius = Number(raw['buttonBorderRadiusPx'] ?? base['buttonBorderRadiusPx'] ?? 14);
  const buttonBorderRadiusPx =
    Number.isFinite(rawRadius) && rawRadius >= 0 ? Math.min(999, Math.round(rawRadius)) : 14;
  const rawStyle = String(raw['buttonEffectStyle'] ?? base['buttonEffectStyle'] ?? 'RISING_BUBBLES');
  const buttonEffectStyle = VALID_BUTTON_EFFECTS_SERVER.has(rawStyle) ? rawStyle : 'RISING_BUBBLES';

  return {
    id: pkgId,
    name: String(raw['name'] ?? base['name'] ?? pkgId).trim().slice(0, 80) || pkgId,
    nameBn: String(raw['nameBn'] ?? base['nameBn'] ?? '').trim().slice(0, 80),
    icon: String(raw['icon'] ?? base['icon'] ?? 'rocket_launch').trim().slice(0, 48) || 'rocket_launch',
    audience: String(raw['audience'] ?? base['audience'] ?? 'Subscription plan').trim().slice(0, 120),
    monthlyPriceBdt: Math.max(0, Number(raw['monthlyPriceBdt'] ?? base['monthlyPriceBdt'] ?? 0) || 0),
    yearlyPriceBdt: Math.max(0, Number(raw['yearlyPriceBdt'] ?? base['yearlyPriceBdt'] ?? 0) || 0),
    productLimit: Math.max(1, Math.floor(Number(raw['productLimit'] ?? base['productLimit'] ?? 100) || 100)),
    monthlyOrderLimit: Math.max(1, Math.floor(Number(raw['monthlyOrderLimit'] ?? base['monthlyOrderLimit'] ?? 500) || 500)),
    staffLimit: Math.max(1, Math.floor(Number(raw['staffLimit'] ?? base['staffLimit'] ?? 2) || 2)),
    featureKeys: Array.isArray(raw['featureKeys'])
      ? raw['featureKeys'].filter((k): k is string => typeof k === 'string').slice(0, 50)
      : Array.isArray(base['featureKeys'])
        ? (base['featureKeys'] as string[])
        : [],
    isPopular: typeof raw['isPopular'] === 'boolean' ? raw['isPopular'] : Boolean(base['isPopular']),
    sortOrder:
      typeof raw['sortOrder'] === 'number' && Number.isFinite(raw['sortOrder'])
        ? raw['sortOrder']
        : typeof base['sortOrder'] === 'number'
          ? base['sortOrder']
          : 10,
    buttonColorMode: mode,
    buttonColorStart: colorStart,
    buttonColorEnd: colorEnd,
    buttonBorderColor: borderColor,
    buttonBorderRadiusPx,
    buttonEffectEnabled:
      typeof raw['buttonEffectEnabled'] === 'boolean'
        ? raw['buttonEffectEnabled']
        : typeof base['buttonEffectEnabled'] === 'boolean'
          ? base['buttonEffectEnabled']
          : true,
    buttonEffectStyle,
    active: typeof raw['active'] === 'boolean' ? raw['active'] : typeof base['active'] === 'boolean' ? base['active'] : true,
    createdAt: base['createdAt'] ?? nowIso,
    updatedAt: nowIso,
  };
}

function upsertCatalogRecord(
  list: Record<string, unknown>[],
  record: Record<string, unknown>,
  keyField: string,
): Record<string, unknown>[] {
  const key = String(record[keyField] || '');
  const exists = list.some((item) => item[keyField] === key);
  return exists ? list.map((item) => (item[keyField] === key ? record : item)) : [...list, record];
}

app.get('/api/v1/public/platform-catalog', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    platformSettings: serverPlatformSettings,
    packages: serverPackages,
    features: serverFeatures,
    themeTemplates: serverThemeTemplates,
    themeBlocks: serverThemeBlocks,
    customFonts: serverCustomFonts,
    tutorials: serverTutorials,
    changelogs: serverChangelogs,
  });
});

app.put('/api/v1/super-admin/platform-settings', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const raw = req.body as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object') {
    res.status(400).json({ error: 'Invalid platform settings payload.' });
    return;
  }
  serverPlatformSettings = sanitizePlatformSettingsPayload(raw, serverPlatformSettings);
  persistStoreToDisk();
  res.json({ platformSettings: serverPlatformSettings });
});

app.put('/api/v1/super-admin/packages/:pkgId', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const pkgId = String(req.params['pkgId'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!pkgId) {
    res.status(400).json({ error: 'Invalid package ID.' });
    return;
  }
  const raw = req.body as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object') {
    res.status(400).json({ error: 'Invalid package payload.' });
    return;
  }
  const existing = serverPackages.find((p) => p['id'] === pkgId) ?? null;
  const saved = sanitizePackagePayload(pkgId, raw, existing);
  serverPackages = upsertCatalogRecord(serverPackages, saved, 'id');
  persistStoreToDisk();
  res.json({ package: saved });
});

app.put('/api/v1/super-admin/features/:key', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const key = String(req.params['key'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const raw = req.body as Record<string, unknown> | undefined;
  if (!key || !raw || typeof raw !== 'object') {
    res.status(400).json({ error: 'Invalid feature payload.' });
    return;
  }
  const existing = serverFeatures.find((f) => f['key'] === key) ?? {};
  const allowedCats = new Set([
    'CORE_OPERATIONS',
    'LOGISTICS',
    'PAYMENTS',
    'MARKETING_PIXEL',
    'FRAUD_SECURITY',
    'DESIGN_BRANDING',
    'ACCOUNTS_ERP',
  ]);
  const catRaw = String(raw['category'] ?? existing['category'] ?? 'CORE_OPERATIONS');
  const saved: Record<string, unknown> = {
    ...existing,
    key,
    name: String(raw['name'] ?? existing['name'] ?? key).trim().slice(0, 80) || key,
    category: allowedCats.has(catRaw) ? catRaw : 'CORE_OPERATIONS',
    description: String(raw['description'] ?? existing['description'] ?? '').trim().slice(0, 400),
    icon: String(raw['icon'] ?? existing['icon'] ?? 'extension').trim().slice(0, 48),
    routePath: String(raw['routePath'] ?? existing['routePath'] ?? '/admin/settings/all-settings').trim().slice(0, 120),
    addonPriceBdt: Math.max(0, Number(raw['addonPriceBdt'] ?? existing['addonPriceBdt'] ?? 0) || 0),
    billingCycle: raw['billingCycle'] === 'ONE_TIME' ? 'ONE_TIME' : 'MONTHLY',
    previewSummary: String(raw['previewSummary'] ?? raw['description'] ?? existing['previewSummary'] ?? '').trim().slice(0, 240),
    sortOrder: Number(raw['sortOrder'] ?? existing['sortOrder'] ?? serverFeatures.length + 1) || 1,
    active: typeof raw['active'] === 'boolean' ? raw['active'] : true,
    updatedAt: new Date().toISOString(),
  };
  serverFeatures = upsertCatalogRecord(serverFeatures, saved, 'key');
  persistStoreToDisk();
  res.json({ feature: saved });
});

app.put('/api/v1/super-admin/theme-blocks/:blockId', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const blockId = String(req.params['blockId'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const raw = req.body as Record<string, unknown> | undefined;
  if (!blockId || !raw || typeof raw !== 'object') {
    res.status(400).json({ error: 'Invalid theme block payload.' });
    return;
  }
  const existing = serverThemeBlocks.find((b) => b['id'] === blockId) ?? {};
  const allowedSlots = new Set(['HEADER', 'SLIDER', 'CATEGORY', 'PRODUCT_CARD', 'FOOTER']);
  const allowedTiers = new Set(['FREE', 'PACKAGE', 'PREMIUM']);
  const slot = String(raw['slot'] ?? existing['slot'] ?? 'HEADER');
  const tier = String(raw['tier'] ?? existing['tier'] ?? 'FREE');
  const saved: Record<string, unknown> = {
    ...existing,
    id: blockId,
    slot: allowedSlots.has(slot) ? slot : 'HEADER',
    variantKey: String(raw['variantKey'] ?? existing['variantKey'] ?? blockId).slice(0, 64),
    name: String(raw['name'] ?? existing['name'] ?? blockId).trim().slice(0, 80) || blockId,
    description: String(raw['description'] ?? existing['description'] ?? '').trim().slice(0, 240),
    tier: allowedTiers.has(tier) ? tier : 'FREE',
    unlockPriceBdt: Math.max(0, Number(raw['unlockPriceBdt'] ?? existing['unlockPriceBdt'] ?? 0) || 0),
    active: typeof raw['active'] === 'boolean' ? raw['active'] : true,
    updatedAt: new Date().toISOString(),
  };
  serverThemeBlocks = upsertCatalogRecord(serverThemeBlocks, saved, 'id');
  persistStoreToDisk();
  res.json({ block: saved });
});

app.put('/api/v1/super-admin/custom-fonts/:fontId', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const fontId = String(req.params['fontId'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const raw = req.body as Record<string, unknown> | undefined;
  if (!fontId || !raw || typeof raw !== 'object') {
    res.status(400).json({ error: 'Invalid font payload.' });
    return;
  }
  const existing = serverCustomFonts.find((f) => f['id'] === fontId) ?? {};
  const fontUrl = sanitizeSafeAssetUrl(raw['fontUrl'] ?? existing['fontUrl']);
  if (!fontUrl) {
    res.status(400).json({ error: 'Valid http/https or relative font URL is required.' });
    return;
  }
  const saved: Record<string, unknown> = {
    ...existing,
    id: fontId,
    scope: 'PLATFORM',
    language: raw['language'] === 'EN' ? 'EN' : 'BN',
    familyName: String(raw['familyName'] ?? existing['familyName'] ?? fontId).trim().slice(0, 80),
    sourceType: raw['sourceType'] === 'GOOGLE' ? 'GOOGLE' : 'WOFF2_URL',
    fontUrl,
    active: typeof raw['active'] === 'boolean' ? raw['active'] : true,
    createdAt: existing['createdAt'] ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  serverCustomFonts = upsertCatalogRecord(serverCustomFonts, saved, 'id');
  persistStoreToDisk();
  res.json({ font: saved });
});

app.post('/api/v1/super-admin/bootstrap-catalog', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid bootstrap payload.' });
    return;
  }
  const nowIso = new Date().toISOString();

  if (body['platformSettings'] && typeof body['platformSettings'] === 'object') {
    serverPlatformSettings = sanitizePlatformSettingsPayload(
      body['platformSettings'] as Record<string, unknown>,
      serverPlatformSettings,
    );
  }
  if (Array.isArray(body['packages'])) {
    for (const rawPkg of body['packages']) {
      if (!rawPkg || typeof rawPkg !== 'object') continue;
      const p = rawPkg as Record<string, unknown>;
      const id = String(p['id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id) continue;
      const existing = serverPackages.find((x) => x['id'] === id);
      if (existing) {
        serverPackages = upsertCatalogRecord(
          serverPackages,
          sanitizePackagePayload(id, existing, p),
          'id',
        );
      } else {
        serverPackages = upsertCatalogRecord(
          serverPackages,
          sanitizePackagePayload(id, p, null),
          'id',
        );
      }
    }
  }
  if (Array.isArray(body['features'])) {
    for (const rawFeat of body['features']) {
      if (!rawFeat || typeof rawFeat !== 'object') continue;
      const f = rawFeat as Record<string, unknown>;
      const key = String(f['key'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!key) continue;
      const existing = serverFeatures.find((x) => x['key'] === key);
      serverFeatures = upsertCatalogRecord(
        serverFeatures,
        { ...f, ...(existing ?? {}), key, updatedAt: nowIso },
        'key',
      );
    }
  }
  if (Array.isArray(body['themeBlocks'])) {
    for (const rawBlock of body['themeBlocks']) {
      if (!rawBlock || typeof rawBlock !== 'object') continue;
      const b = rawBlock as Record<string, unknown>;
      const id = String(b['id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id) continue;
      const existing = serverThemeBlocks.find((x) => x['id'] === id);
      serverThemeBlocks = upsertCatalogRecord(
        serverThemeBlocks,
        { ...b, ...(existing ?? {}), id, updatedAt: nowIso },
        'id',
      );
    }
  }
  if (Array.isArray(body['themeTemplates'])) {
    for (const rawTheme of body['themeTemplates']) {
      if (!rawTheme || typeof rawTheme !== 'object') continue;
      const t = rawTheme as Record<string, unknown>;
      const id = String(t['id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id) continue;
      const existing = serverThemeTemplates.find((x) => x['id'] === id);
      serverThemeTemplates = upsertCatalogRecord(
        serverThemeTemplates,
        { ...t, ...(existing ?? {}), id, updatedAt: nowIso },
        'id',
      );
    }
  }
  if (Array.isArray(body['customFonts'])) {
    for (const rawFont of body['customFonts']) {
      if (!rawFont || typeof rawFont !== 'object') continue;
      const fn = rawFont as Record<string, unknown>;
      const id = String(fn['id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id) continue;
      const existing = serverCustomFonts.find((x) => x['id'] === id);
      serverCustomFonts = upsertCatalogRecord(
        serverCustomFonts,
        { ...fn, ...(existing ?? {}), id, updatedAt: nowIso },
        'id',
      );
    }
  }
  if (Array.isArray(body['tutorials'])) {
    for (const rawTut of body['tutorials']) {
      if (!rawTut || typeof rawTut !== 'object') continue;
      const tu = rawTut as Record<string, unknown>;
      const id = String(tu['id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id) continue;
      const existing = serverTutorials.find((x) => x['id'] === id);
      serverTutorials = upsertCatalogRecord(
        serverTutorials,
        { ...tu, ...(existing ?? {}), id, updatedAt: nowIso },
        'id',
      );
    }
  }
  if (Array.isArray(body['changelogs'])) {
    for (const rawChg of body['changelogs']) {
      if (!rawChg || typeof rawChg !== 'object') continue;
      const ch = rawChg as Record<string, unknown>;
      const id = String(ch['id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!id) continue;
      const existing = serverChangelogs.find((x) => x['id'] === id);
      serverChangelogs = upsertCatalogRecord(
        serverChangelogs,
        { ...ch, ...(existing ?? {}), id, updatedAt: nowIso },
        'id',
      );
    }
  }

  persistStoreToDisk();
  res.json({
    ok: true,
    platformSettings: serverPlatformSettings,
    packages: serverPackages,
    features: serverFeatures,
    themeTemplates: serverThemeTemplates,
    themeBlocks: serverThemeBlocks,
    customFonts: serverCustomFonts,
    tutorials: serverTutorials,
    changelogs: serverChangelogs,
  });
});

app.get('/api/v1/merchant/support-tickets', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const mine = serverSupportTickets.filter((t) => t['authorUid'] === account.uid);
  res.json({ supportTickets: mine });
});

app.post('/api/v1/merchant/support-tickets', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const body = req.body as Record<string, unknown> | undefined;
  const tenantId = typeof body?.['tenantId'] === 'string' ? body['tenantId'].trim().slice(0, 128) : '';
  const store = merchantStoresById.get(tenantId);
  if (!store || store['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }
  const subject = typeof body?.['subject'] === 'string' ? body['subject'].trim().slice(0, 160) : '';
  const message = typeof body?.['message'] === 'string' ? body['message'].trim().slice(0, 2000) : '';
  const priorityRaw = String(body?.['priority'] ?? 'NORMAL');
  const priority = ['LOW', 'NORMAL', 'URGENT'].includes(priorityRaw) ? priorityRaw : 'NORMAL';
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }
  const nowIso = new Date().toISOString();
  const ticket: Record<string, unknown> = {
    id: `tkt_${Date.now()}_${randomBytes(3).toString('hex')}`,
    tenantId,
    tenantName: String(store['name'] || tenantId),
    authorUid: account.uid,
    subject,
    message,
    priority,
    status: 'OPEN',
    adminReply: '',
    storageSource: 'SERVER',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  serverSupportTickets.unshift(ticket);
  persistStoreToDisk();
  res.status(201).json({ ticket });
});

app.get('/api/v1/super-admin/support-tickets', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    supportTickets: serverSupportTickets.map((t) => ({ ...t, storageSource: 'SERVER' })),
  });
});

app.patch('/api/v1/super-admin/support-tickets/:id', async (req, res) => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const ticketId = String(req.params['id'] || '').trim();
  const idx = serverSupportTickets.findIndex((t) => t['id'] === ticketId);
  if (idx < 0) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }
  const allowedStatuses = new Set(['OPEN', 'IN_PROGRESS', 'RESOLVED']);
  const nextStatus =
    typeof req.body?.status === 'string' && allowedStatuses.has(req.body.status)
      ? req.body.status
      : 'RESOLVED';
  const adminReply =
    typeof req.body?.adminReply === 'string'
      ? req.body.adminReply.trim().slice(0, 600)
      : 'Reviewed by Super Admin engineering team and resolved.';
  const updated: Record<string, unknown> = {
    ...serverSupportTickets[idx],
    status: nextStatus,
    adminReply,
    storageSource: 'SERVER',
    updatedAt: new Date().toISOString(),
  };
  serverSupportTickets[idx] = updated;
  persistStoreToDisk();
  res.json({ ticket: updated });
});

app.get('/api/v1/merchant/stores/:storeId/catalog', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!account.emailVerified) {
    res.status(403).json({ error: 'Please verify your email address first.' });
    return;
  }
  const storeId = String(req.params['storeId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing || existing['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }
  let catalog = merchantCatalogByTenantId.get(storeId);
  if (!catalog) {
    catalog = buildStarterServerCatalog(storeId, account.uid);
    merchantCatalogByTenantId.set(storeId, catalog);
  }
  res.json({
    categories: catalog.categories,
    products: catalog.products,
    orders: catalog.orders,
    reviews: catalog.reviews,
  });
});

app.post('/api/v1/merchant/stores/:storeId/products', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const storeId = String(req.params['storeId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing || existing['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }
  const prod = req.body?.product;
  if (!prod || typeof prod !== 'object' || typeof prod.id !== 'string' || typeof prod.name !== 'string') {
    res.status(400).json({ error: 'Invalid product payload.' });
    return;
  }
  let catalog = merchantCatalogByTenantId.get(storeId);
  if (!catalog) {
    catalog = buildStarterServerCatalog(storeId, account.uid);
    merchantCatalogByTenantId.set(storeId, catalog);
  }
  const nowIso = new Date().toISOString();
  const safeId = prod.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  if (!safeId) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const existingIdx = catalog.products.findIndex((p) => p['id'] === safeId);
  const existingProd = existingIdx >= 0 ? catalog.products[existingIdx] : null;
  const statusRaw = typeof prod.status === 'string' ? prod.status : 'ACTIVE';
  const safeStatus = ['ACTIVE', 'DRAFT', 'INACTIVE'].includes(statusRaw) ? statusRaw : 'ACTIVE';
  const sanitizedProd: Record<string, unknown> = {
    id: safeId,
    tenantId: storeId,
    ownerUid: account.uid,
    staffUids: [account.uid],
    name: prod.name.trim().slice(0, 140),
    slug:
      typeof prod.slug === 'string'
        ? prod.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 100)
        : safeId,
    categoryId: typeof prod.categoryId === 'string' ? prod.categoryId.slice(0, 100) : '',
    categoryName: typeof prod.categoryName === 'string' ? prod.categoryName.trim().slice(0, 80) : '',
    sku: typeof prod.sku === 'string' ? prod.sku.trim().slice(0, 64) : '',
    regularPrice: Math.max(0, Number(prod.regularPrice) || 0),
    salePrice: Math.max(0, Number(prod.salePrice) || 0),
    purchaseCost: Math.max(0, Number(prod.purchaseCost) || 0),
    stockQty: Math.max(0, Math.floor(Number(prod.stockQty) || 0)),
    openingStock:
      existingProd && typeof existingProd['openingStock'] === 'number'
        ? existingProd['openingStock']
        : Math.max(0, Math.floor(Number(prod.stockQty) || 0)),
    lowStockThreshold: Math.max(0, Math.floor(Number(prod.lowStockThreshold) || 5)),
    desktopImage:
      sanitizeSafeAssetUrl(prod.desktopImage) ||
      '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
    description: typeof prod.description === 'string' ? prod.description.trim().slice(0, 2000) : '',
    tags: Array.isArray(prod.tags)
      ? prod.tags.filter((t: unknown): t is string => typeof t === 'string').slice(0, 12)
      : (existingProd?.['tags'] ?? []),
    variants: Array.isArray(prod.variants)
      ? prod.variants.slice(0, 30)
      : (existingProd?.['variants'] ?? []),
    status: safeStatus,
    updatedAt: nowIso,
    createdAt: existingProd?.['createdAt'] || nowIso,
  };
  if (existingIdx >= 0) {
    catalog.products[existingIdx] = sanitizedProd;
  } else {
    catalog.products = [sanitizedProd, ...catalog.products];
  }
  persistStoreToDisk();
  res.json({ product: sanitizedProd, products: catalog.products });
});

app.post('/api/v1/merchant/stores/:storeId/categories', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const storeId = String(req.params['storeId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing || existing['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }
  const cat = req.body?.category;
  if (!cat || typeof cat !== 'object' || typeof cat.id !== 'string' || typeof cat.name !== 'string') {
    res.status(400).json({ error: 'Invalid category payload.' });
    return;
  }
  const safeCatId = cat.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  if (!safeCatId) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  let catalog = merchantCatalogByTenantId.get(storeId);
  if (!catalog) {
    catalog = buildStarterServerCatalog(storeId, account.uid);
    merchantCatalogByTenantId.set(storeId, catalog);
  }
  const nowIso = new Date().toISOString();
  const sanitizedCat: Record<string, unknown> = {
    id: safeCatId,
    tenantId: storeId,
    ownerUid: account.uid,
    staffUids: [account.uid],
    name: cat.name.trim().slice(0, 80),
    slug:
      typeof cat.slug === 'string'
        ? cat.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 80)
        : safeCatId,
    imageUrl:
      sanitizeSafeAssetUrl(cat.imageUrl) ||
      '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
    priority: Math.max(1, Math.floor(Number(cat.priority) || catalog.categories.length + 1)),
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  catalog.categories = [...catalog.categories.filter((c) => c['id'] !== safeCatId), sanitizedCat];
  persistStoreToDisk();
  res.json({ category: sanitizedCat, categories: catalog.categories });
});

app.patch('/api/v1/merchant/stores/:storeId/orders/:orderId', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const storeId = String(req.params['storeId'] || '').trim();
  const orderId = String(req.params['orderId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing || existing['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }
  const catalog = merchantCatalogByTenantId.get(storeId);
  if (!catalog) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const idx = catalog.orders.findIndex((o) => o['id'] === orderId);
  if (idx < 0) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const allowedStatuses = new Set([
    'PENDING',
    'HOLD',
    'CONFIRMED',
    'PACKAGING',
    'SHIPPED',
    'IN_COURIER',
    'DELIVERED',
    'CANCELLED',
    'RETURN',
  ]);
  const nextStatus =
    typeof req.body?.orderStatus === 'string' && allowedStatuses.has(req.body.orderStatus)
      ? req.body.orderStatus
      : undefined;
  const updatedOrder: Record<string, unknown> = {
    ...catalog.orders[idx],
    ...(nextStatus ? { orderStatus: nextStatus } : {}),
    ...(typeof req.body?.courierName === 'string' ? { courierName: req.body.courierName.slice(0, 64) } : {}),
    ...(typeof req.body?.trackingCode === 'string' ? { trackingCode: req.body.trackingCode.slice(0, 64) } : {}),
    ...(typeof req.body?.note === 'string' ? { note: req.body.note.slice(0, 300) } : {}),
    isRead: true,
    updatedAt: new Date().toISOString(),
  };
  catalog.orders[idx] = updatedOrder;
  persistStoreToDisk();
  res.json({ order: updatedOrder });
});

app.get('/api/v1/storefront/stores/:slug', (req, res) => {
  const slug = String(req.params['slug'] || '').trim().toLowerCase();
  const store = merchantStoresBySlug.get(slug);
  if (!store || store['active'] === false) {
    res.status(404).json({ error: 'Storefront not found.' });
    return;
  }
  const storeId = String(store['id']);
  const catalog = merchantCatalogByTenantId.get(storeId) ?? buildStarterServerCatalog(storeId, String(store['ownerUid']));
  res.json({
    store: toPublicStorefrontTenant(store),
    categories: catalog.categories.filter((c) => c['active'] !== false),
    products: catalog.products.filter((p) => p['status'] === 'ACTIVE'),
    offers: catalog.offers.filter((o) => o['active'] !== false),
    reviews: catalog.reviews.filter((r) => r['status'] === 'APPROVED'),
    blogs: catalog.blogs.filter((b) => b['status'] === 'PUBLISHED'),
  });
});

// =============================================================================
// STEP 2 FRAUD CHECKER ENGINE, KEY POOL, TENANT QUOTAS & VERIFICATION CHANNELS
// =============================================================================

interface FraudActorContext {
  role: 'super_admin' | 'merchant' | 'shopper';
  uid?: string;
  email?: string;
  verifiedByFirebase?: boolean;
}

const fraudRateBuckets = new Map<string, { count: number; resetAtMs: number }>();

function extractClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : Array.isArray(forwarded)
        ? String(forwarded[0] || '').trim()
        : req.ip || '127.0.0.1';
  return rawIp.replace(/^::ffff:/, '').trim() || '127.0.0.1';
}

function checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cur = fraudRateBuckets.get(bucketKey);
  if (!cur || now > cur.resetAtMs) {
    fraudRateBuckets.set(bucketKey, { count: 1, resetAtMs: now + windowMs });
    return true;
  }
  if (cur.count >= maxRequests) return false;
  cur.count += 1;
  return true;
}

async function resolveFraudActor(req: express.Request): Promise<FraudActorContext> {
  const superAdmin = await verifySuperAdminFirebaseToken(req);
  if (superAdmin) {
    return { role: 'super_admin', uid: superAdmin.uid, email: superAdmin.email, verifiedByFirebase: true };
  }
  const serverMerchant = verifyBearerRequest(req);
  if (serverMerchant && serverMerchant.emailVerified) {
    return { role: 'merchant', uid: serverMerchant.uid, email: serverMerchant.email, verifiedByFirebase: false };
  }
  const fbUser = await verifyFirebaseIdToken(req);
  if (fbUser && fbUser.emailVerified) {
    return { role: 'merchant', uid: fbUser.uid, email: fbUser.email, verifiedByFirebase: true };
  }
  return { role: 'shopper' };
}

function actorCanAccessTenant(actor: FraudActorContext, tenantId: string): boolean {
  if (actor.role === 'super_admin') return true;
  if (actor.role !== 'merchant' || !actor.uid) return false;
  if (!tenantId) return false;
  const serverStore = merchantStoresById.get(tenantId);
  if (serverStore) {
    const staff = Array.isArray(serverStore['staffUids']) ? (serverStore['staffUids'] as string[]) : [];
    return serverStore['ownerUid'] === actor.uid || staff.includes(actor.uid);
  }
  // Firestore-backed tenants rely on verified Firebase token + strict tenantId query scoping
  return Boolean(actor.verifiedByFirebase);
}

function getTenantSecretsMap(tenantId: string): Record<string, unknown> {
  const enc = tenantSecretsEncryptedByTenantId[tenantId];
  if (!enc) return {};
  const raw = decryptSecret(enc);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getTenantOrdersForCheck(tenantId: string | null): Record<string, unknown>[] {
  if (!tenantId) return [];
  return merchantCatalogByTenantId.get(tenantId)?.orders ?? [];
}

// Merchant encrypted secrets endpoints (keeps server-backed store secrets persisted cleanly)
app.get('/api/v1/merchant/stores/:storeId/secrets', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const storeId = String(req.params['storeId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing || existing['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }
  res.json({ secrets: getTenantSecretsMap(storeId) });
});

app.post('/api/v1/merchant/stores/:storeId/secrets', (req, res) => {
  const account = verifyBearerRequest(req);
  if (!account || !account.emailVerified) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const storeId = String(req.params['storeId'] || '').trim();
  const existing = merchantStoresById.get(storeId);
  if (!existing || existing['ownerUid'] !== account.uid) {
    res.status(404).json({ error: 'Store not found or access denied.' });
    return;
  }
  const patch = req.body?.patch;
  if (!patch || typeof patch !== 'object') {
    res.status(400).json({ error: 'Invalid secrets payload.' });
    return;
  }
  const allowedFields = new Set([
    'fraudApiKey',
    'steadfastApiKey',
    'steadfastSecretKey',
    'pathaoClientId',
    'pathaoClientSecret',
    'bkashAppKey',
    'bkashAppSecret',
    'nagadMerchantId',
    'sslcommerzStoreId',
    'smsApiKey',
    'smsSenderId',
    'metaCapiAccessToken',
    'metaTestEventCode',
    'tiktokAccessToken',
  ]);
  const prev = getTenantSecretsMap(storeId);
  const next: Record<string, unknown> = {
    ...prev,
    tenantId: storeId,
    ownerUid: account.uid,
    ownerEmail: account.email,
    updatedAt: new Date().toISOString(),
  };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (allowedFields.has(k) && typeof v === 'string') {
      next[k] = v.trim().slice(0, 500);
    }
  }
  tenantSecretsEncryptedByTenantId[storeId] = encryptSecret(JSON.stringify(next));
  persistStoreToDisk();
  res.json({ secrets: next });
});

// Unified Fraud Check handler (Public storefront / Store Admin / Super Admin)
const handleFraudCheck = async (req: express.Request, res: express.Response): Promise<void> => {
  const clientIp = extractClientIp(req);
  if (!checkRateLimit(`fchk:ip:${clientIp}`, 35, 60_000)) {
    res.status(429).json({ error: 'Too many fraud check requests. Please slow down.' });
    return;
  }

  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const phone = normalizeBdPhoneServer(rawPhone);
  if (!isValidBdMobile(phone)) {
    res.status(400).json({
      error: 'Invalid Bangladesh mobile number. Expected 11 digits starting with 01.',
    });
    return;
  }

  const actor = await resolveFraudActor(req);
  const requestedTenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim().slice(0, 128) : '';
  const tenantId = requestedTenantId || null;

  // Never trust arbitrary client apiKey from unauthenticated shoppers
  let tenantPurchasedApiKey: string | null = null;
  if (tenantId) {
    const ledger = getTenantUsageSummary(fraudEngineState, tenantId);
    const vaulted = getTenantSecretsMap(tenantId);
    if (ledger.allowOwnApiKey && typeof vaulted['fraudApiKey'] === 'string' && vaulted['fraudApiKey'].trim()) {
      tenantPurchasedApiKey = vaulted['fraudApiKey'].trim();
    } else if (actor.role !== 'shopper' && typeof req.body?.apiKey === 'string' && req.body.apiKey.trim()) {
      // Allow store-admin key test ONLY when authenticated
      tenantPurchasedApiKey = req.body.apiKey.trim();
    }
  }

  try {
    const result = await runFraudCheck(
      fraudEngineState,
      {
        phone,
        tenantId,
        orderRef: typeof req.body?.orderRef === 'string' ? req.body.orderRef.trim().slice(0, 80) : null,
        courierFilter: typeof req.body?.courierFilter === 'string' ? req.body.courierFilter.trim().slice(0, 60) : null,
        email: typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 120) : null,
        ipAddress: clientIp,
        deviceProviderId: typeof req.body?.deviceProviderId === 'string' ? req.body.deviceProviderId.trim().slice(0, 120) : null,
        browserSignalId: typeof req.body?.browserSignalId === 'string' ? req.body.browserSignalId.trim().slice(0, 120) : null,
        incognito: Boolean(req.body?.incognito),
        privacyBrowser: Boolean(req.body?.privacyBrowser),
        vpnProxy: req.body?.vpnProxy === 'detected' ? 'detected' : 'unknown',
        bot: req.body?.bot === 'detected' ? 'detected' : 'unknown',
        sharedCarrierIp: Boolean(req.body?.sharedCarrierIp),
        tenantPurchasedApiKey,
        tenantOrders: tenantId && actor.role !== 'shopper' ? getTenantOrdersForCheck(tenantId) : [],
        forceRefresh: Boolean(req.body?.forceRefresh && actor.role !== 'shopper'),
      },
      SESSION_SIGNING_KEY,
    );
    persistStoreToDisk();

    if (actor.role === 'super_admin') {
      res.json(toSuperAdminFraudView(result));
      return;
    }
    if (actor.role === 'merchant' && (!tenantId || actorCanAccessTenant(actor, tenantId))) {
      res.json(toMerchantFraudView(result));
      return;
    }
    res.json(toShopperFraudView(result));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to evaluate fraud check.' });
  }
};

app.post('/api/v1/storefront/fraud-check', handleFraudCheck);
app.post('/api/v1/fraud/check', handleFraudCheck);
app.post('/v1/fraud/check', handleFraudCheck);

// Customer Fraud Profile (Authenticated Merchant or Super Admin only)
const handleGetFraudProfile = async (req: express.Request, res: express.Response): Promise<void> => {
  const actor = await resolveFraudActor(req);
  if (actor.role === 'shopper') {
    res.status(401).json({ error: 'Merchant or Admin authentication required.' });
    return;
  }
  const phone = normalizeBdPhoneServer(req.params['phone']);
  if (!isValidBdMobile(phone)) {
    res.status(400).json({ error: 'Invalid Bangladesh mobile number.' });
    return;
  }
  const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
  if (actor.role === 'merchant' && tenantId && !actorCanAccessTenant(actor, tenantId)) {
    res.status(403).json({ error: 'Access denied for this store.' });
    return;
  }
  const profile = fraudEngineState.fraudProfiles[phone] ?? null;
  const tenantOrders = tenantId
    ? getTenantOrdersForCheck(tenantId).filter((o) => normalizeBdPhoneServer(o['customerPhone']) === phone)
    : [];
  const manualDecision = tenantId
    ? fraudEngineState.fraudDecisions.find((d) => d.tenantId === tenantId && d.phone === phone) ?? null
    : null;
  const verificationPolicy = tenantId ? getPublicVerificationPolicy(fraudEngineState, tenantId) : null;
  const challenges = tenantId
    ? fraudEngineState.verificationChallenges
        .filter((c) => c.tenantId === tenantId)
        .slice(0, 10)
        .map((c) => {
          const copy = { ...c } as Partial<typeof c>;
          delete copy.codeHash;
          return copy;
        })
    : [];

  res.json({
    phone,
    profile,
    manualDecision,
    tenantOrderCount: tenantOrders.length,
    tenantOrders: tenantOrders.slice(0, 20),
    verificationPolicy,
    recentChallenges: challenges,
  });
};
app.get('/api/v1/fraud/profile/:phone', handleGetFraudProfile);
app.get('/v1/fraud/profile/:phone', handleGetFraudProfile);

// Phone check history (Tenant-isolated for Store Admin; global for Super Admin)
const handleGetFraudChecks = async (req: express.Request, res: express.Response): Promise<void> => {
  const actor = await resolveFraudActor(req);
  if (actor.role === 'shopper') {
    res.status(401).json({ error: 'Merchant or Admin authentication required.' });
    return;
  }
  const phone = normalizeBdPhoneServer(req.params['phone']);
  if (!isValidBdMobile(phone)) {
    res.status(400).json({ error: 'Invalid Bangladesh mobile number.' });
    return;
  }
  const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
  if (actor.role === 'merchant' && (!tenantId || !actorCanAccessTenant(actor, tenantId))) {
    res.status(403).json({ error: 'Valid store access required to inspect check history.' });
    return;
  }
  const events = fraudEngineState.fraudCheckEvents
    .filter((e) => e.phone === phone && (actor.role === 'super_admin' ? !tenantId || e.tenantId === tenantId : e.tenantId === tenantId))
    .slice(0, 50)
    .map((e) =>
      actor.role === 'super_admin'
        ? e
        : {
            id: e.id,
            tenantId: e.tenantId,
            phone: e.phone,
            orderRef: e.orderRef,
            riskScore: e.riskScore,
            confidence: e.confidence,
            decision: e.decision,
            dataStatus: e.dataStatus,
            successRate: e.successRate,
            totalParcels: e.totalParcels,
            delivered: e.delivered,
            cancelled: e.cancelled,
            categories: e.categories,
            reasons: e.reasons,
            couriers: e.couriers,
            latencyMs: e.latencyMs,
            cached: e.cached,
            createdAt: e.createdAt,
          },
    );
  res.json({ phone, checks: events });
};
app.get('/api/v1/fraud/checks/:phone', handleGetFraudChecks);
app.get('/v1/fraud/checks/:phone', handleGetFraudChecks);

// Tenant Fraud Summary & Live Dashboard Hydration (replaces hardcoded UI KPIs/queues safely)
const handleGetFraudSummary = async (req: express.Request, res: express.Response): Promise<void> => {
  const actor = await resolveFraudActor(req);
  if (actor.role === 'shopper') {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
  if (actor.role === 'merchant' && (!tenantId || !actorCanAccessTenant(actor, tenantId))) {
    res.status(403).json({ error: 'Store access denied.' });
    return;
  }

  const events = fraudEngineState.fraudCheckEvents.filter((e) =>
    actor.role === 'super_admin' && !tenantId ? true : e.tenantId === tenantId,
  );
  const decisions = fraudEngineState.fraudDecisions.filter((d) =>
    actor.role === 'super_admin' && !tenantId ? true : d.tenantId === tenantId,
  );
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayEvents = events.filter((e) => e.createdAt.startsWith(todayStr));
  const avgLatencyMs =
    events.length > 0
      ? Math.round(events.slice(0, 50).reduce((s, e) => s + e.latencyMs, 0) / Math.min(events.length, 50))
      : 0;
  const verifiedRatio =
    events.length > 0
      ? Math.round(
          (events.slice(0, 50).filter((e) => e.dataStatus === 'verified' || e.dataStatus === 'cached').length /
            Math.min(events.length, 50)) *
            1000,
        ) / 10
      : 100;

  const quota = tenantId ? getTenantUsageSummary(fraudEngineState, tenantId) : null;
  const channels = tenantId ? getPublicVerificationPolicy(fraudEngineState, tenantId) : null;

  res.json({
    totalChecksToday: todayEvents.length,
    totalChecksAllTime: events.length,
    providerUptimePct: verifiedRatio,
    avgResponseMs: avgLatencyMs,
    recentEvents: events.slice(0, 40),
    decisions: decisions.slice(0, 50),
    quota,
    verificationChannels: channels,
  });
};
app.get('/api/v1/fraud/summary', handleGetFraudSummary);
app.get('/v1/fraud/summary', handleGetFraudSummary);

// Manual Review Decision Persistence
const handlePostFraudDecision = async (req: express.Request, res: express.Response): Promise<void> => {
  const actor = await resolveFraudActor(req);
  if (actor.role === 'shopper' || !actor.uid) {
    res.status(401).json({ error: 'Merchant or Admin authentication required.' });
    return;
  }
  const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const decisionRaw = typeof req.body?.decision === 'string' ? req.body.decision.toLowerCase() : '';
  const orderRef = typeof req.body?.orderRef === 'string' ? req.body.orderRef.trim().slice(0, 80) : null;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';

  if (!tenantId || !actorCanAccessTenant(actor, tenantId)) {
    res.status(403).json({ error: 'Access denied for this store.' });
    return;
  }
  if (!['allow', 'review', 'block'].includes(decisionRaw)) {
    res.status(400).json({ error: 'Decision must be allow, review, or block.' });
    return;
  }

  try {
    const rec = recordManualFraudDecision(fraudEngineState, {
      tenantId,
      phone,
      decision: decisionRaw as 'allow' | 'review' | 'block',
      orderRef,
      note,
      actorUid: actor.uid,
      actorEmail: actor.email || actor.uid,
      pepper: SESSION_SIGNING_KEY,
    });
    persistStoreToDisk();
    res.json({ decision: rec });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save decision.' });
  }
};
app.post('/api/v1/fraud/decision', handlePostFraudDecision);
app.post('/v1/fraud/decision', handlePostFraudDecision);

// Store Quota Summary (read-only)
const handleGetFraudQuota = async (req: express.Request, res: express.Response): Promise<void> => {
  const actor = await resolveFraudActor(req);
  if (actor.role === 'shopper') {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
  if (!tenantId || !actorCanAccessTenant(actor, tenantId)) {
    res.status(403).json({ error: 'Access denied for this store.' });
    return;
  }
  const usage = getTenantUsageSummary(fraudEngineState, tenantId);
  persistStoreToDisk();
  res.json(usage);
};
app.get('/api/v1/fraud/quota', handleGetFraudQuota);
app.get('/v1/fraud/quota', handleGetFraudQuota);

// Verification Channels Policy & Toggle (Store Admin sees masked config only)
const handleGetVerificationChannels = async (req: express.Request, res: express.Response): Promise<void> => {
  const actor = await resolveFraudActor(req);
  const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
  if (!tenantId) {
    res.status(400).json({ error: 'tenantId is required.' });
    return;
  }
  if (actor.role === 'shopper') {
    // Public shopper view sees ONLY enabled channel names, no sender/limits/secrets
    const policy = getPublicVerificationPolicy(fraudEngineState, tenantId);
    res.json({ enabledChannels: policy.enabledChannels, fallbackOrder: policy.fallbackOrder });
    return;
  }
  if (!actorCanAccessTenant(actor, tenantId)) {
    res.status(403).json({ error: 'Access denied for this store.' });
    return;
  }
  const policy = getPublicVerificationPolicy(fraudEngineState, tenantId);
  persistStoreToDisk();
  res.json(policy);
};
app.get('/api/v1/fraud/verification-channels', handleGetVerificationChannels);
app.get('/v1/fraud/verification-channels', handleGetVerificationChannels);

const handleToggleVerificationChannel = async (req: express.Request, res: express.Response): Promise<void> => {
  const actor = await resolveFraudActor(req);
  if (actor.role === 'shopper' || !actor.uid) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
  if (!tenantId || !actorCanAccessTenant(actor, tenantId)) {
    res.status(403).json({ error: 'Access denied for this store.' });
    return;
  }
  try {
    const channel = assertVerificationChannel(String(req.params['channel'] || ''));
    const enabled = Boolean(req.body?.enabled);
    const updated = toggleChannelByStoreAdmin(fraudEngineState, tenantId, channel, actor.uid, enabled);
    persistStoreToDisk();
    res.json({ channel: updated, policy: getPublicVerificationPolicy(fraudEngineState, tenantId) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update channel.' });
  }
};
app.put('/api/v1/fraud/verification-channels/:channel', handleToggleVerificationChannel);
app.put('/v1/fraud/verification-channels/:channel', handleToggleVerificationChannel);

// Verification OTP Send & Confirm (NEVER returns plaintext OTP)
const handleSendVerification = async (req: express.Request, res: express.Response): Promise<void> => {
  const clientIp = extractClientIp(req);
  if (!checkRateLimit(`verify:send:${clientIp}`, 12, 60_000)) {
    res.status(429).json({ error: 'Too many verification requests. Please try again shortly.' });
    return;
  }
  const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? normalizeBdPhoneServer(req.body.phone) : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 120) : '';
  const preferredRaw = typeof req.body?.channel === 'string' ? req.body.channel.trim().toLowerCase() : '';
  if (!tenantId || (!phone && !email)) {
    res.status(400).json({ error: 'tenantId and a phone or email destination are required.' });
    return;
  }
  let preferred: 'sms' | 'whatsapp' | 'email' | null = null;
  if (preferredRaw) {
    try {
      preferred = assertVerificationChannel(preferredRaw);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid channel.' });
      return;
    }
  }
  const result = await sendVerificationChallenge(fraudEngineState, {
    tenantId,
    preferredChannel: preferred,
    destination: phone || email,
    phone,
    email,
    purpose: typeof req.body?.purpose === 'string' ? req.body.purpose : 'fraud_review',
    orderRef: typeof req.body?.orderRef === 'string' ? req.body.orderRef.slice(0, 80) : undefined,
    pepper: SESSION_SIGNING_KEY,
  });
  persistStoreToDisk();
  res.status(result.sent ? 200 : 422).json(result);
};
app.post('/api/v1/fraud/verify/send', handleSendVerification);
app.post('/v1/fraud/verify/send', handleSendVerification);

const handleConfirmVerification = async (req: express.Request, res: express.Response): Promise<void> => {
  const clientIp = extractClientIp(req);
  if (!checkRateLimit(`verify:confirm:${clientIp}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many verification attempts.' });
    return;
  }
  const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
  const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!tenantId || !challengeId || !code) {
    res.status(400).json({ error: 'tenantId, challengeId, and code are required.' });
    return;
  }
  const result = confirmVerificationChallenge(fraudEngineState, {
    tenantId,
    challengeId,
    code,
    pepper: SESSION_SIGNING_KEY,
  });
  persistStoreToDisk();
  res.status(result.verified ? 200 : 400).json(result);
};
app.post('/api/v1/fraud/verify/confirm', handleConfirmVerification);
app.post('/v1/fraud/verify/confirm', handleConfirmVerification);

// -----------------------------------------------------------------------------
// SUPER ADMIN KEY POOL, TENANT QUOTAS & CENTRAL INTELLIGENCE ENDPOINTS
// -----------------------------------------------------------------------------

const handleAdminListApiKeys = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const courier = typeof req.query['courier'] === 'string' ? req.query['courier'] : undefined;
  const { keys, changed } = listMaskedApiKeys(fraudEngineState, courier);
  if (changed) persistStoreToDisk();
  res.json({ keys });
};
app.get('/api/v1/admin/api-keys', handleAdminListApiKeys);
app.get('/v1/admin/api-keys', handleAdminListApiKeys);

const handleAdminAddApiKey = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const courierName = typeof req.body?.courierName === 'string' ? req.body.courierName.trim() : 'BD Courier';
  const keyValue = typeof req.body?.keyValue === 'string' ? req.body.keyValue.trim() : '';
  if (!keyValue || keyValue.length < 6) {
    res.status(400).json({ error: 'Valid courier API key is required.' });
    return;
  }
  const key = addApiKey(fraudEngineState, {
    courierName,
    keyValue,
    tenantId: typeof req.body?.tenantId === 'string' && req.body.tenantId.trim() ? req.body.tenantId.trim() : null,
    allocationType: req.body?.allocationType === 'purchased' ? 'purchased' : 'platform',
    planReference: typeof req.body?.planReference === 'string' ? req.body.planReference.trim().slice(0, 80) : null,
    dailyLimit: Number(req.body?.dailyLimit) || 50,
  });
  persistStoreToDisk();
  res.status(201).json({ key });
};
app.post('/api/v1/admin/api-keys', handleAdminAddApiKey);
app.post('/v1/admin/api-keys', handleAdminAddApiKey);

const handleAdminPatchApiKey = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const keyId = String(req.params['id'] || '').trim();
  const updated = updateApiKey(fraudEngineState, keyId, {
    status: req.body?.status,
    dailyLimit: req.body?.dailyLimit !== undefined ? Number(req.body.dailyLimit) : undefined,
    tenantId: req.body?.tenantId,
    allocationType: req.body?.allocationType,
    planReference: req.body?.planReference,
  });
  if (!updated) {
    res.status(404).json({ error: 'API key not found.' });
    return;
  }
  persistStoreToDisk();
  res.json({ key: updated });
};
app.patch('/api/v1/admin/api-keys/:id', handleAdminPatchApiKey);
app.patch('/v1/admin/api-keys/:id', handleAdminPatchApiKey);

const handleAdminDeleteApiKey = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const keyId = String(req.params['id'] || '').trim();
  const revoked = revokeApiKey(fraudEngineState, keyId);
  if (!revoked) {
    res.status(404).json({ error: 'API key not found.' });
    return;
  }
  persistStoreToDisk();
  res.json({ key: revoked });
};
app.delete('/api/v1/admin/api-keys/:id', handleAdminDeleteApiKey);
app.delete('/v1/admin/api-keys/:id', handleAdminDeleteApiKey);

const handleAdminSetTenantQuota = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const tenantId = String(req.params['tenantId'] || '').trim();
  const dailyLimit = Number(req.body?.dailyLimit);
  if (!tenantId || !Number.isFinite(dailyLimit) || dailyLimit < 0) {
    res.status(400).json({ error: 'Valid tenantId and non-negative dailyLimit are required.' });
    return;
  }
  setTenantDailyQuota(
    fraudEngineState,
    tenantId,
    dailyLimit,
    admin.email,
    typeof req.body?.allowOwnApiKey === 'boolean' ? req.body.allowOwnApiKey : undefined,
  );
  persistStoreToDisk();
  res.json({ usage: getTenantUsageSummary(fraudEngineState, tenantId) });
};
app.post('/api/v1/admin/tenants/:tenantId/quota', handleAdminSetTenantQuota);
app.post('/v1/admin/tenants/:tenantId/quota', handleAdminSetTenantQuota);

const handleAdminAddTenantCredits = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const tenantId = String(req.params['tenantId'] || '').trim();
  const credits = Number(req.body?.credits);
  if (!tenantId || !Number.isFinite(credits) || credits <= 0) {
    res.status(400).json({ error: 'Valid tenantId and positive credits are required.' });
    return;
  }
  const { grant } = addTenantCredits(fraudEngineState, {
    tenantId,
    credits,
    planReference: typeof req.body?.planReference === 'string' ? req.body.planReference : 'CREDIT_TOPUP',
    grantedBy: admin.email,
    expiresAt: typeof req.body?.expiresAt === 'string' ? req.body.expiresAt : null,
    allocationType: req.body?.allocationType === 'platform' ? 'platform' : 'purchased',
  });
  persistStoreToDisk();
  res.status(201).json({ grant, usage: getTenantUsageSummary(fraudEngineState, tenantId) });
};
app.post('/api/v1/admin/tenants/:tenantId/credits', handleAdminAddTenantCredits);
app.post('/v1/admin/tenants/:tenantId/credits', handleAdminAddTenantCredits);

const handleAdminGetTenantUsage = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const tenantId = String(req.params['tenantId'] || '').trim();
  const usage = getTenantUsageSummary(fraudEngineState, tenantId);
  persistStoreToDisk();
  res.json(usage);
};
app.get('/api/v1/admin/tenants/:tenantId/usage', handleAdminGetTenantUsage);
app.get('/v1/admin/tenants/:tenantId/usage', handleAdminGetTenantUsage);

const handleAdminGetTenantChannels = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const tenantId = String(req.params['tenantId'] || '').trim();
  const policy = getPublicVerificationPolicy(fraudEngineState, tenantId);
  persistStoreToDisk();
  res.json(policy);
};
app.get('/api/v1/admin/tenants/:tenantId/verification-channels', handleAdminGetTenantChannels);
app.get('/v1/admin/tenants/:tenantId/verification-channels', handleAdminGetTenantChannels);

const handleAdminPutTenantChannel = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  const tenantId = String(req.params['tenantId'] || '').trim();
  try {
    const channel = assertVerificationChannel(String(req.params['channel'] || ''));
    const updated = updateChannelBySuperAdmin(fraudEngineState, tenantId, channel, admin.email, {
      allowedBySuperAdmin: req.body?.allowedBySuperAdmin,
      provider: req.body?.provider,
      sender: req.body?.sender,
      endpoint: req.body?.endpoint,
      secretRef: req.body?.secretRef,
      templateId: req.body?.templateId,
      dailyLimit: req.body?.dailyLimit !== undefined ? Number(req.body.dailyLimit) : undefined,
      cooldownSeconds: req.body?.cooldownSeconds !== undefined ? Number(req.body.cooldownSeconds) : undefined,
      enabled: req.body?.enabled,
      paused: req.body?.paused,
    });
    persistStoreToDisk();
    res.json({ channel: updated, policy: getPublicVerificationPolicy(fraudEngineState, tenantId) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update verification channel.' });
  }
};
app.put('/api/v1/admin/tenants/:tenantId/verification-channels/:channel', handleAdminPutTenantChannel);
app.put('/v1/admin/tenants/:tenantId/verification-channels/:channel', handleAdminPutTenantChannel);

const handleAdminFraudEvents = async (req: express.Request, res: express.Response): Promise<void> => {
  const admin = await verifySuperAdminFirebaseToken(req);
  if (!admin) {
    res.status(403).json({ error: 'Super Admin authentication required.' });
    return;
  }
  res.json({
    events: fraudEngineState.fraudCheckEvents.slice(0, 100),
    profilesCount: Object.keys(fraudEngineState.fraudProfiles).length,
    crossStoreEdges: fraudEngineState.signalEdges.slice(0, 100),
  });
};
app.get('/api/v1/admin/fraud/events', handleAdminFraudEvents);
app.get('/v1/admin/fraud/events', handleAdminFraudEvents);

app.post('/api/v1/storefront/stores/:slug/orders', async (req, res) => {
  const slug = String(req.params['slug'] || '').trim().toLowerCase();
  const store = merchantStoresBySlug.get(slug);
  if (!store || store['active'] === false) {
    res.status(404).json({ error: 'Storefront not found.' });
    return;
  }
  const order = req.body?.order;
  if (
    !order ||
    typeof order !== 'object' ||
    typeof order.customerName !== 'string' ||
    typeof order.customerPhone !== 'string' ||
    typeof order.customerAddress !== 'string' ||
    !Array.isArray(order.items) ||
    order.items.length === 0
  ) {
    res.status(400).json({ error: 'Invalid order details.' });
    return;
  }
  const phone = normalizeBdPhoneServer(order.customerPhone);
  if (!isValidBdMobile(phone)) {
    res.status(400).json({ error: 'Valid 11-digit Bangladesh phone number is required.' });
    return;
  }

  const storeId = String(store['id']);
  let catalog = merchantCatalogByTenantId.get(storeId);
  if (!catalog) {
    catalog = buildStarterServerCatalog(storeId, String(store['ownerUid']));
    merchantCatalogByTenantId.set(storeId, catalog);
  }

  // Server-side Shield Blocklist check + Final Fraud Decision Enforcement
  const clientIp = extractClientIp(req);
  const deviceToken = typeof req.body?.deviceToken === 'string' ? req.body.deviceToken.trim() : '';
  const verificationChallengeId =
    typeof req.body?.verificationChallengeId === 'string' ? req.body.verificationChallengeId.trim() : '';
  const fraudCfg = (store['fraudPublicConfig'] ?? {}) as Record<string, unknown>;
  const blockedHashes = new Set(
    Array.isArray(fraudCfg['blockedHashes']) ? (fraudCfg['blockedHashes'] as string[]) : [],
  );
  const candidateHashes = [
    computeFraudTokenHash('IP', clientIp),
    computeFraudTokenHash('PHONE', phone),
    ...(deviceToken ? [computeFraudTokenHash('DEVICE', deviceToken)] : []),
  ];
  const chatCfg = (store['chatWidgetConfig'] ?? {}) as Record<string, unknown>;
  const whatsappNumber = typeof chatCfg['whatsappNumber'] === 'string' ? chatCfg['whatsappNumber'] : '';

  if (candidateHashes.some((h) => blockedHashes.has(h))) {
    res.status(403).json({
      error: 'Unable to complete order online. Please contact store support for assistance.',
      blocked: true,
      decision: 'block',
      whatsappNumber,
    });
    return;
  }

  let serverDecision: 'allow' | 'review' | 'block' = 'allow';
  let serverSuccessRate = 100;
  let serverRiskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN' = 'UNKNOWN';
  let holdForManualReview = false;
  let verifiedViaOtp = false;

  if (fraudCfg['enabled'] !== false) {
    const ledger = getTenantUsageSummary(fraudEngineState, storeId);
    const vaulted = getTenantSecretsMap(storeId);
    const tenantApiKey =
      ledger.allowOwnApiKey && typeof vaulted['fraudApiKey'] === 'string' ? vaulted['fraudApiKey'] : null;

    const fraudEval = await runFraudCheck(
      fraudEngineState,
      {
        phone,
        tenantId: storeId,
        ipAddress: clientIp,
        deviceProviderId: deviceToken || null,
        tenantPurchasedApiKey: tenantApiKey,
        tenantOrders: catalog.orders,
      },
      SESSION_SIGNING_KEY,
    );
    persistStoreToDisk();

    serverDecision = fraudEval.decision;
    serverSuccessRate = fraudEval.successRate;
    serverRiskLevel = fraudEval.riskLevel;

    if (serverDecision === 'block') {
      res.status(403).json({
        error: 'Unable to complete order online. Please contact store support via WhatsApp to place this order.',
        blocked: true,
        decision: 'block',
        whatsappNumber,
      });
      return;
    }

    if (serverDecision === 'review') {
      const otpValid =
        verificationChallengeId &&
        isVerifiedChallengeForDestination(fraudEngineState, {
          tenantId: storeId,
          challengeId: verificationChallengeId,
          destination: phone,
          pepper: SESSION_SIGNING_KEY,
        });
      if (otpValid) {
        verifiedViaOtp = true;
      } else if (fraudEval.availableChannels.length > 0) {
        res.status(409).json({
          error: 'Additional verification is required to confirm this order.',
          verificationRequired: true,
          decision: 'review',
          availableChannels: fraudEval.availableChannels,
        });
        return;
      } else {
        // Risky/unverified orders must NEVER be silently approved as safe when no channels are available
        holdForManualReview = true;
      }
    }
  }

  // Recompute order line items and totals server-side from catalog prices
  const sanitizedItems: Record<string, unknown>[] = [];
  let subtotalSale = 0;
  let subtotalCost = 0;
  for (const rawItem of order.items.slice(0, 30)) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const prodId = typeof rawItem.productId === 'string' ? rawItem.productId : '';
    const catalogProd = catalog.products.find((p) => p['id'] === prodId);
    const qty = Math.min(99, Math.max(1, Math.floor(Number(rawItem.qty) || 1)));
    const unitSale = catalogProd
      ? Math.max(0, Number(catalogProd['salePrice']) || 0)
      : Math.max(0, Number(rawItem.unitSaleSnapshot) || 0);
    const unitCost = catalogProd
      ? Math.max(0, Number(catalogProd['purchaseCost']) || 0)
      : Math.max(0, Number(rawItem.unitCostSnapshot) || 0);
    subtotalSale += unitSale * qty;
    subtotalCost += unitCost * qty;
    sanitizedItems.push({
      productId: prodId.slice(0, 100),
      name: String(catalogProd?.['name'] ?? rawItem.name ?? 'Product').slice(0, 140),
      sku: String(catalogProd?.['sku'] ?? rawItem.sku ?? '').slice(0, 64),
      ...(typeof rawItem.variantLabel === 'string'
        ? { variantLabel: rawItem.variantLabel.slice(0, 80) }
        : {}),
      qty,
      unitCostSnapshot: unitCost,
      unitSaleSnapshot: unitSale,
      imageUrl: sanitizeSafeAssetUrl(catalogProd?.['desktopImage'] ?? rawItem.imageUrl),
    });
  }
  if (sanitizedItems.length === 0) {
    res.status(400).json({ error: 'Order must contain at least one valid item.' });
    return;
  }

  const deliveryZone = order.deliveryZone === 'OUTSIDE_DHAKA' ? 'OUTSIDE_DHAKA' : 'INSIDE_DHAKA';
  const delCfg = (store['deliveryConfig'] ?? {}) as Record<string, unknown>;
  const freeAbove = Number(delCfg['freeDeliveryAbove'] ?? 0);
  const deliveryCharge =
    freeAbove > 0 && subtotalSale >= freeAbove
      ? 0
      : deliveryZone === 'INSIDE_DHAKA'
        ? Number(delCfg['insideDhakaCharge'] ?? 60)
        : Number(delCfg['outsideDhakaCharge'] ?? 120);
  const grandTotal = subtotalSale + deliveryCharge;

  const allowedPay = new Set(['COD', 'BKASH', 'NAGAD', 'SSLCOMMERZ']);
  const paymentMethod =
    typeof order.paymentMethod === 'string' && allowedPay.has(order.paymentMethod)
      ? order.paymentMethod
      : 'COD';

  const nowIso = new Date().toISOString();
  const ordId = `ord_${Date.now()}`;
  const invCfg = (store['invoiceSettings'] ?? {}) as Record<string, unknown>;
  const prefix = typeof invCfg['prefix'] === 'string' ? invCfg['prefix'].slice(0, 8) : 'ORD';
  const ordNum =
    typeof order.orderNumber === 'string' && /^[A-Z0-9-]{3,24}$/.test(order.orderNumber)
      ? order.orderNumber
      : `${prefix}-${Date.now().toString().slice(-5)}`;

  const safeOrder: Record<string, unknown> = {
    id: ordId,
    tenantId: storeId,
    ownerUid: store['ownerUid'],
    staffUids: [store['ownerUid']],
    orderNumber: ordNum,
    customerName: order.customerName.trim().slice(0, 100),
    customerPhone: phone,
    customerAddress: order.customerAddress.trim().slice(0, 300),
    deliveryZone,
    isRepeatCustomer: false,
    previousOrderCount: 0,
    fraudSuccessRate: serverSuccessRate,
    fraudRiskLevel: serverRiskLevel,
    fraudDecision: serverDecision,
    fraudVerificationStatus: verifiedViaOtp
      ? 'OTP_VERIFIED'
      : holdForManualReview
        ? 'MANUAL_REVIEW_REQUIRED'
        : 'NONE',
    items: sanitizedItems,
    subtotalCostSnapshot: subtotalCost,
    subtotalSaleSnapshot: subtotalSale,
    deliveryCharge,
    discount: 0,
    grandTotal,
    paymentMethod,
    paymentStatus: 'UNPAID',
    orderStatus: holdForManualReview ? 'HOLD' : 'PENDING',
    note: holdForManualReview
      ? 'Held for manual verification (verification channel unavailable).'
      : typeof order.note === 'string'
        ? order.note.slice(0, 300)
        : undefined,
    isRead: false,
    isPreOrder: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  catalog.orders = [safeOrder, ...catalog.orders];
  persistStoreToDisk();
  res.status(201).json({ order: safeOrder, requiresManualReview: holdForManualReview });
});

app.post('/api/v1/storefront/stores/:slug/reviews', (req, res) => {
  const slug = String(req.params['slug'] || '').trim().toLowerCase();
  const store = merchantStoresBySlug.get(slug);
  if (!store || store['active'] === false) {
    res.status(404).json({ error: 'Storefront not found.' });
    return;
  }
  const review = req.body?.review;
  if (
    !review ||
    typeof review !== 'object' ||
    typeof review.productId !== 'string' ||
    typeof review.reviewerName !== 'string' ||
    typeof review.comment !== 'string'
  ) {
    res.status(400).json({ error: 'Invalid review payload.' });
    return;
  }
  const storeId = String(store['id']);
  let catalog = merchantCatalogByTenantId.get(storeId);
  if (!catalog) {
    catalog = buildStarterServerCatalog(storeId, String(store['ownerUid']));
    merchantCatalogByTenantId.set(storeId, catalog);
  }
  const nowIso = new Date().toISOString();
  const safeReview: Record<string, unknown> = {
    id: `rev_${Date.now()}`,
    tenantId: storeId,
    ownerUid: store['ownerUid'],
    staffUids: [store['ownerUid']],
    productId: review.productId.slice(0, 128),
    productName: typeof review.productName === 'string' ? review.productName.slice(0, 140) : '',
    reviewerName: review.reviewerName.trim().slice(0, 80),
    reviewerCity: typeof review.reviewerCity === 'string' ? review.reviewerCity.trim().slice(0, 64) : '',
    rating: Math.min(5, Math.max(1, Number(review.rating) || 5)),
    comment: review.comment.trim().slice(0, 1000),
    merchantReply: '',
    status: 'PENDING',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  catalog.reviews = [safeReview, ...catalog.reviews];
  persistStoreToDisk();
  res.status(201).json({ review: safeReview });
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT']) || 3000;
  app.listen(port, '0.0.0.0', (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
