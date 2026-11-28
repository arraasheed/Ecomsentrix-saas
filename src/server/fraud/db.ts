import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type {
  AuditLogRecord,
  FraudDatabaseSnapshot,
  TenantShieldRuleRecord,
  TenantVerificationPolicyRecord,
  VerificationChannelName,
  VerificationChannelServerRecord,
  VerificationStatusLabel,
} from './types';

const FRAUD_DATA_FILE = join(process.cwd(), '.data', 'fraud-shield-db.json');

// Derived 32-byte AES-256 key from server-side env (never exposed to browser)
const RAW_SECRET_MATERIAL =
  process.env['FRAUD_KEY_ENC_SECRET']?.trim() ||
  process.env['SESSION_SECRET']?.trim() ||
  randomBytes(32).toString('hex');

export const FRAUD_HASH_SALT = createHash('sha256')
  .update(`salt::${RAW_SECRET_MATERIAL}`)
  .digest('hex');

const AES_KEY = createHash('sha256').update(`aes::${RAW_SECRET_MATERIAL}`).digest();

export function todayDhakaDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

export function encryptServerSecret(plaintext: string): string {
  const clean = String(plaintext || '').trim();
  if (!clean) return '';
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptServerSecret(encoded: string): string {
  if (!encoded || !encoded.includes('.')) return '';
  const parts = encoded.split('.');
  if (parts.length !== 3) return '';
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = createDecipheriv('aes-256-gcm', AES_KEY, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const plain = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecretPreview(value: string): string | null {
  const text = String(value || '').trim();
  if (!text) return null;
  if (text.length <= 8) return '••••••••';
  return `${text.slice(0, 3)}••••••••${text.slice(-3)}`;
}

/** Strict SSRF URL check for Super Admin external gateway endpoints */
export function isSafeExternalHttpsUrl(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (!clean) return true; // optional when using built-in env endpoint
  try {
    const u = new URL(clean);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    // Block RFC1918 & link-local private IPv4 ranges
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function emptyDb(): FraudDatabaseSnapshot {
  return {
    version: 1,
    profiles: [],
    events: [],
    apiKeys: [],
    tenantQuotas: [],
    quotaLedger: [],
    creditAllocations: [],
    verificationChannels: [],
    verificationPolicies: [],
    challenges: [],
    signalEdges: [],
    shieldRules: [],
    auditLogs: [],
  };
}

let dbCache: FraudDatabaseSnapshot = emptyDb();
let lastMtimeMs = -1;

export function loadFraudDb(): FraudDatabaseSnapshot {
  try {
    if (!existsSync(FRAUD_DATA_FILE)) {
      bootstrapEnvDefaults(dbCache);
      return dbCache;
    }
    const st = statSync(FRAUD_DATA_FILE);
    if (st.mtimeMs === lastMtimeMs) return dbCache;

    const raw = readFileSync(FRAUD_DATA_FILE, 'utf8');
    if (!raw.trim()) return dbCache;
    const parsed = JSON.parse(raw) as Partial<FraudDatabaseSnapshot>;
    dbCache = {
      version: 1,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : [],
      tenantQuotas: Array.isArray(parsed.tenantQuotas) ? parsed.tenantQuotas : [],
      quotaLedger: Array.isArray(parsed.quotaLedger) ? parsed.quotaLedger : [],
      creditAllocations: Array.isArray(parsed.creditAllocations) ? parsed.creditAllocations : [],
      verificationChannels: Array.isArray(parsed.verificationChannels) ? parsed.verificationChannels : [],
      verificationPolicies: Array.isArray(parsed.verificationPolicies) ? parsed.verificationPolicies : [],
      challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
      signalEdges: Array.isArray(parsed.signalEdges) ? parsed.signalEdges : [],
      shieldRules: Array.isArray(parsed.shieldRules) ? parsed.shieldRules : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
    bootstrapEnvDefaults(dbCache);
    lastMtimeMs = st.mtimeMs;
    return dbCache;
  } catch (err) {
    console.error('[FraudDB] Failed to load:', err instanceof Error ? err.message : err);
    return dbCache;
  }
}

function bootstrapEnvDefaults(db: FraudDatabaseSnapshot): void {
  const today = todayDhakaDate();
  const nowIso = new Date().toISOString();

  // Auto-sync any provider tokens configured via server env (without deactivating unconfigured slots)
  const envProviders: { id: string; envKeys: string[]; courierName: string; dailyLimit: number }[] = [
    { id: 'key_env_bdcourier', envKeys: ['BD_COURIER_API_KEY'], courierName: 'BD Courier', dailyLimit: 250 },
    {
      id: 'key_env_packzy',
      envKeys: ['PACKZY_API_KEY', 'STEADFAST_API_KEY'],
      courierName: 'Steadfast Packzy',
      dailyLimit: 250,
    },
    { id: 'key_env_iprisk', envKeys: ['IPRISK_API_KEY'], courierName: 'IPRisk Service', dailyLimit: 500 },
    { id: 'key_env_deviceid', envKeys: ['DEVICEID_API_KEY'], courierName: 'DeviceID API', dailyLimit: 500 },
    { id: 'key_env_emailrisk', envKeys: ['EMAILRISK_API_KEY'], courierName: 'EmailRisk API', dailyLimit: 500 },
  ];

  for (const spec of envProviders) {
    let rawVal = '';
    for (const ek of spec.envKeys) {
      const candidate = process.env[ek]?.trim();
      if (candidate) {
        rawVal = candidate;
        break;
      }
    }
    if (!rawVal) continue;

    const preview = maskSecretPreview(rawVal) || '••••••••';
    const existing = db.apiKeys.find((k) => k.id === spec.id);
    if (!existing) {
      db.apiKeys.push({
        id: spec.id,
        tenantId: null,
        courierName: spec.courierName,
        encryptedKey: encryptServerSecret(rawVal),
        maskedPreview: preview,
        allocationType: 'platform',
        planReference: 'ENV_DEFAULT_POOL',
        dailyLimit: spec.dailyLimit,
        usageCount: 0,
        lastResetDate: today,
        status: 'active',
        failureCount: 0,
        lastError: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } else if (existing.maskedPreview !== preview && existing.status !== 'revoked') {
      // Auto-refresh when operator updates env token
      existing.encryptedKey = encryptServerSecret(rawVal);
      existing.maskedPreview = preview;
      existing.status = 'active';
      existing.failureCount = 0;
      existing.lastError = null;
      existing.updatedAt = nowIso;
    }
  }
}

export function persistFraudDb(): void {
  try {
    const dir = dirname(FRAUD_DATA_FILE);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    // Keep bounded history windows to prevent unbounded disk bloat
    if (dbCache.events.length > 2500) {
      dbCache.events = dbCache.events.slice(0, 2500);
    }
    if (dbCache.challenges.length > 1500) {
      const now = Date.now();
      dbCache.challenges = dbCache.challenges
        .filter((c) => c.expiresAt > now - 86_400_000)
        .slice(0, 1500);
    }
    if (dbCache.auditLogs.length > 1500) {
      dbCache.auditLogs = dbCache.auditLogs.slice(0, 1500);
    }
    const tmpPath = `${FRAUD_DATA_FILE}.${process.pid}.${Date.now()}.${randomBytes(3).toString('hex')}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(dbCache, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmpPath, FRAUD_DATA_FILE);
    lastMtimeMs = statSync(FRAUD_DATA_FILE).mtimeMs;
  } catch (err) {
    console.error('[FraudDB] Persist error:', err instanceof Error ? err.message : err);
  }
}

export function appendAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): void {
  const db = loadFraudDb();
  db.auditLogs.unshift({
    ...entry,
    id: `aud_${Date.now()}_${randomBytes(3).toString('hex')}`,
    summary: entry.summary.slice(0, 320),
    createdAt: new Date().toISOString(),
  });
}

export function computeEffectiveChannelStatus(rec: VerificationChannelServerRecord): VerificationStatusLabel {
  if (!rec.allowedBySuperAdmin) return 'Paused by Super Admin';
  if (!rec.secretConfigured || !rec.provider) return 'Auto (Awaiting Token)';
  if (!rec.enabled) return 'Disabled';
  if (rec.dailyLimit > 0 && rec.usedToday >= rec.dailyLimit) return 'Quota exhausted';
  return 'Configured';
}

export function ensureTenantVerificationDefaults(tenantId: string): {
  channels: VerificationChannelServerRecord[];
  policy: TenantVerificationPolicyRecord;
} {
  const db = loadFraudDb();
  const today = todayDhakaDate();
  const nowIso = new Date().toISOString();
  let dirty = false;

  const envResendKey = process.env['RESEND_API_KEY']?.trim() || '';
  const envSmsKey = process.env['SMS_GATEWAY_API_KEY']?.trim() || '';
  const envWaKey = process.env['WHATSAPP_API_TOKEN']?.trim() || '';

  const defs: {
    channel: VerificationChannelName;
    provider: string;
    sender: string;
    endpoint: string;
    envSecret: string;
    dailyLimit: number;
    cooldownSeconds: number;
    maxAttempts: number;
  }[] = [
    {
      channel: 'sms',
      provider: process.env['SMS_GATEWAY_PROVIDER']?.trim() || 'BulkSMS BD',
      sender: process.env['SMS_SENDER_ID']?.trim() || 'STOREVERIFY',
      endpoint: process.env['SMS_GATEWAY_URL']?.trim() || 'https://api.bulksmsbd.net/api/smsapi',
      envSecret: envSmsKey,
      dailyLimit: 200,
      cooldownSeconds: 60,
      maxAttempts: 5,
    },
    {
      channel: 'whatsapp',
      provider: 'WhatsApp Business Cloud',
      sender: process.env['WHATSAPP_SENDER_LABEL']?.trim() || '+88019•••••820',
      endpoint: process.env['WHATSAPP_API_URL']?.trim() || 'https://graph.facebook.com/v20.0',
      envSecret: envWaKey,
      dailyLimit: 150,
      cooldownSeconds: 60,
      maxAttempts: 5,
    },
    {
      channel: 'email',
      provider: envResendKey ? 'Resend SMTP API' : 'SMTP Relay',
      sender: process.env['EMAIL_FROM']?.trim() || 'verify@ecomsentrix.com',
      endpoint: 'https://api.resend.com/emails',
      envSecret: envResendKey,
      dailyLimit: 500,
      cooldownSeconds: 45,
      maxAttempts: 5,
    },
  ];

  for (const def of defs) {
    let ch = db.verificationChannels.find(
      (c) => c.tenantId === tenantId && c.channel === def.channel,
    );
    if (!ch) {
      const hasSecret = Boolean(def.envSecret);
      ch = {
        id: `vch_${tenantId}_${def.channel}`,
        tenantId,
        channel: def.channel,
        provider: def.provider,
        sender: def.sender,
        endpoint: def.endpoint,
        encryptedSecret: hasSecret ? encryptServerSecret(def.envSecret) : '',
        secretConfigured: hasSecret,
        secretPreview: maskSecretPreview(def.envSecret),
        templateId: `tpl_${def.channel}_otp_v1`,
        allowedBySuperAdmin: true,
        enabled: hasSecret, // Auto-activates as soon as token/secret is present
        status: hasSecret ? 'Configured' : 'Auto (Awaiting Token)',
        dailyLimit: def.dailyLimit,
        usedToday: 0,
        lastResetDate: today,
        cooldownSeconds: def.cooldownSeconds,
        maxAttempts: def.maxAttempts,
        lastHealthCheck: hasSecret ? 'Auto-active via env' : 'Auto-standby (waiting for token)',
        updatedBy: null,
        updatedAt: nowIso,
      };
      db.verificationChannels.push(ch);
      dirty = true;
    } else {
      if (ch.lastResetDate !== today) {
        ch.usedToday = 0;
        ch.lastResetDate = today;
        ch.status = computeEffectiveChannelStatus(ch);
        dirty = true;
      }
      if (!ch.secretConfigured && def.envSecret) {
        ch.encryptedSecret = encryptServerSecret(def.envSecret);
        ch.secretConfigured = true;
        ch.secretPreview = maskSecretPreview(def.envSecret);
        if (!ch.updatedBy && ch.allowedBySuperAdmin) {
          ch.enabled = true; // Auto-activate once env secret becomes available
        }
        ch.status = computeEffectiveChannelStatus(ch);
        ch.lastHealthCheck = 'Auto-active via env';
        dirty = true;
      } else if (!ch.secretConfigured && ch.status === 'Needs configuration') {
        ch.status = 'Auto (Awaiting Token)';
        dirty = true;
      }
    }
  }

  let policy = db.verificationPolicies.find((p) => p.tenantId === tenantId);
  if (!policy) {
    policy = {
      tenantId,
      preferredChannel: 'whatsapp',
      fallbackOrder: ['whatsapp', 'sms', 'email'],
      requireFor: 'REVIEW_HIGH_BLOCK',
      enableManualFallback: true,
      updatedAt: nowIso,
    };
    db.verificationPolicies.push(policy);
    dirty = true;
  }

  if (dirty) {
    persistFraudDb();
  }

  return {
    channels: db.verificationChannels.filter((c) => c.tenantId === tenantId),
    policy,
  };
}

export function ensureTenantShieldRules(tenantId: string): TenantShieldRuleRecord[] {
  const db = loadFraudDb();
  const existing = db.shieldRules.filter((r) => r.tenantId === tenantId);
  if (existing.length > 0) return existing;

  const nowIso = new Date().toISOString();
  const defaults: TenantShieldRuleRecord[] = [
    {
      id: `rule_${tenantId}_1`,
      tenantId,
      name: 'High Delivery Failure Guard',
      signalType: 'Phone / Courier',
      condition: 'Courier success rate < 45%',
      threshold: 'Score ≥ 70',
      action: 'block',
      status: 'Active',
      triggersCount: 0,
      updatedAt: nowIso,
    },
    {
      id: `rule_${tenantId}_2`,
      tenantId,
      name: 'Shared Fraud Network Hold',
      signalType: 'Shared Network',
      condition: 'Matched in 2+ stores with returns',
      threshold: 'Review / Verify',
      action: 'review',
      status: 'Active',
      triggersCount: 0,
      updatedAt: nowIso,
    },
    {
      id: `rule_${tenantId}_3`,
      tenantId,
      name: 'VPN / Privacy Escalation',
      signalType: 'IP / VPN',
      condition: 'VPN detected + unverified customer',
      threshold: 'OTP Check',
      action: 'review',
      status: 'Active',
      triggersCount: 0,
      updatedAt: nowIso,
    },
  ];
  db.shieldRules.push(...defaults);
  persistFraudDb();
  return defaults;
}
