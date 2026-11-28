import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { decryptSecret, encryptSecret, maskSecretPreview, todayDhaka } from './courier-api-manager';

export const VERIFICATION_CHANNELS = ['sms', 'whatsapp', 'email'] as const;
export type VerificationChannelName = (typeof VERIFICATION_CHANNELS)[number];

export const CHANNEL_STATUSES = [
  'configured',
  'disabled',
  'paused',
  'quota_exhausted',
  'needs_configuration',
] as const;
export type ChannelStatusType = (typeof CHANNEL_STATUSES)[number];

export interface VerificationChannelConfig {
  tenantId: string;
  channel: VerificationChannelName;
  allowedBySuperAdmin: boolean;
  provider: string;
  sender: string;
  endpoint: string;
  encryptedSecretRef: string;
  secretConfigured: boolean;
  secretPreview: string;
  templateId: string;
  enabled: boolean;
  status: ChannelStatusType;
  dailyLimit: number;
  usedToday: number;
  lastResetDate: string;
  cooldownSeconds: number;
  updatedBy: string;
  updatedAt: string;
}

export interface PublicVerificationChannelView {
  channel: VerificationChannelName;
  allowedBySuperAdmin: boolean;
  provider: string;
  sender: string;
  endpointConfigured: boolean;
  secretConfigured: boolean;
  secretPreview: string;
  templateId: string;
  enabled: boolean;
  status: ChannelStatusType;
  statusLabel: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  cooldownSeconds: number;
  updatedAt: string;
}

export interface VerificationChallengeRecord {
  id: string;
  tenantId: string;
  channel: VerificationChannelName;
  destinationHash: string;
  maskedDestination: string;
  purpose: string;
  orderRef?: string;
  codeHash: string;
  status: 'pending' | 'verified' | 'expired' | 'failed' | 'cancelled' | 'delivery_failed';
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  verifiedAt: string | null;
  lastError?: string | null;
  createdAt: string;
}

export interface VerificationStoreState {
  verificationChannels: Record<string, Record<VerificationChannelName, VerificationChannelConfig>>;
  verificationChallenges: VerificationChallengeRecord[];
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
];

export function assertVerificationChannel(channel: string): VerificationChannelName {
  const norm = String(channel ?? '').trim().toLowerCase();
  if (!VERIFICATION_CHANNELS.includes(norm as VerificationChannelName)) {
    throw new Error(`Unsupported verification channel: ${channel}`);
  }
  return norm as VerificationChannelName;
}

export function isSafePublicHttpsUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function computeChannelStatus(cfg: VerificationChannelConfig): ChannelStatusType {
  const today = todayDhaka();
  const used = cfg.lastResetDate === today ? cfg.usedToday : 0;
  const remaining = Math.max(0, cfg.dailyLimit - used);

  const hasValidEndpoint = cfg.channel === 'email' && cfg.provider.toLowerCase() === 'resend'
    ? true
    : Boolean(cfg.endpoint && isSafePublicHttpsUrl(cfg.endpoint));
  const hasSecret = Boolean(cfg.secretConfigured && cfg.encryptedSecretRef);

  if (!cfg.allowedBySuperAdmin) {
    return 'disabled';
  }
  if (!cfg.provider || !hasSecret || !hasValidEndpoint) {
    return 'needs_configuration';
  }
  if (cfg.status === 'paused') {
    return 'paused';
  }
  if (cfg.dailyLimit <= 0 || remaining <= 0) {
    return 'quota_exhausted';
  }
  return cfg.enabled ? 'configured' : 'disabled';
}

function statusToLabel(status: ChannelStatusType): string {
  switch (status) {
    case 'configured':
      return 'Configured';
    case 'paused':
      return 'Paused';
    case 'quota_exhausted':
      return 'Quota exhausted';
    case 'needs_configuration':
      return 'Needs configuration';
    default:
      return 'Disabled';
  }
}

export function getOrInitTenantChannels(
  state: VerificationStoreState,
  tenantId: string,
): Record<VerificationChannelName, VerificationChannelConfig> {
  const today = todayDhaka();
  if (!state.verificationChannels[tenantId]) {
    const nowIso = new Date().toISOString();
    const envResendConfigured = Boolean(process.env['RESEND_API_KEY']?.trim());
    const emailFrom = process.env['EMAIL_FROM']?.trim() || 'no-reply@ecomsentrix.app';

    const makeDefault = (channel: VerificationChannelName): VerificationChannelConfig => {
      const isEnvEmailReady = channel === 'email' && envResendConfigured;
      const cfg: VerificationChannelConfig = {
        tenantId,
        channel,
        allowedBySuperAdmin: isEnvEmailReady,
        provider: isEnvEmailReady ? 'resend' : '',
        sender: isEnvEmailReady ? emailFrom : '',
        endpoint: isEnvEmailReady ? 'https://api.resend.com/emails' : '',
        encryptedSecretRef: isEnvEmailReady ? encryptSecret('ENV_RESEND_API_KEY') : '',
        secretConfigured: isEnvEmailReady,
        secretPreview: isEnvEmailReady ? 'ENV_****_KEY' : '',
        templateId: 'fraud_otp_v1',
        enabled: false,
        status: isEnvEmailReady ? 'disabled' : 'needs_configuration',
        dailyLimit: isEnvEmailReady ? 100 : 0,
        usedToday: 0,
        lastResetDate: today,
        cooldownSeconds: 60,
        updatedBy: 'system',
        updatedAt: nowIso,
      };
      cfg.status = computeChannelStatus(cfg);
      return cfg;
    };

    state.verificationChannels[tenantId] = {
      sms: makeDefault('sms'),
      whatsapp: makeDefault('whatsapp'),
      email: makeDefault('email'),
    };
  }

  const group = state.verificationChannels[tenantId];
  for (const ch of VERIFICATION_CHANNELS) {
    const cfg = group[ch];
    if (cfg.lastResetDate !== today) {
      cfg.usedToday = 0;
      cfg.lastResetDate = today;
    }
    cfg.status = computeChannelStatus(cfg);
  }
  return group;
}

export function publicChannelView(cfg: VerificationChannelConfig): PublicVerificationChannelView {
  const computedStatus = computeChannelStatus(cfg);
  const today = todayDhaka();
  const used = cfg.lastResetDate === today ? cfg.usedToday : 0;
  const remaining = Math.max(0, cfg.dailyLimit - used);

  return {
    channel: cfg.channel,
    allowedBySuperAdmin: cfg.allowedBySuperAdmin,
    provider: cfg.provider,
    sender: cfg.sender,
    endpointConfigured: Boolean(cfg.endpoint),
    secretConfigured: cfg.secretConfigured,
    secretPreview: cfg.secretPreview,
    templateId: cfg.templateId,
    enabled: Boolean(cfg.enabled && computedStatus === 'configured'),
    status: computedStatus,
    statusLabel: statusToLabel(computedStatus),
    dailyLimit: cfg.dailyLimit,
    usedToday: used,
    remainingToday: remaining,
    cooldownSeconds: cfg.cooldownSeconds,
    updatedAt: cfg.updatedAt,
  };
}

export function getPublicVerificationPolicy(
  state: VerificationStoreState,
  tenantId: string,
): {
  sms: PublicVerificationChannelView;
  whatsapp: PublicVerificationChannelView;
  email: PublicVerificationChannelView;
  fallbackOrder: VerificationChannelName[];
  enabledChannels: VerificationChannelName[];
} {
  const group = getOrInitTenantChannels(state, tenantId);
  const sms = publicChannelView(group.sms);
  const whatsapp = publicChannelView(group.whatsapp);
  const email = publicChannelView(group.email);
  const fallbackOrder: VerificationChannelName[] = ['whatsapp', 'sms', 'email'];
  const enabledChannels = fallbackOrder.filter((c) => {
    const view = c === 'sms' ? sms : c === 'whatsapp' ? whatsapp : email;
    return view.enabled && view.status === 'configured' && view.remainingToday > 0;
  });
  return {
    sms,
    whatsapp,
    email,
    fallbackOrder,
    enabledChannels,
  };
}

export function updateChannelBySuperAdmin(
  state: VerificationStoreState,
  tenantId: string,
  channel: VerificationChannelName,
  actorEmail: string,
  patch: {
    allowedBySuperAdmin?: boolean;
    provider?: string;
    sender?: string;
    endpoint?: string;
    secretRef?: string;
    templateId?: string;
    dailyLimit?: number;
    cooldownSeconds?: number;
    enabled?: boolean;
    paused?: boolean;
  },
): PublicVerificationChannelView {
  const group = getOrInitTenantChannels(state, tenantId);
  const cur = group[channel];

  if (patch.endpoint !== undefined && patch.endpoint.trim()) {
    if (!isSafePublicHttpsUrl(patch.endpoint.trim())) {
      throw new Error('Provider endpoint must be a valid public HTTPS URL.');
    }
    cur.endpoint = patch.endpoint.trim().slice(0, 300);
  } else if (patch.endpoint === '') {
    cur.endpoint = '';
  }

  if (typeof patch.allowedBySuperAdmin === 'boolean') {
    cur.allowedBySuperAdmin = patch.allowedBySuperAdmin;
    if (!cur.allowedBySuperAdmin) {
      cur.enabled = false;
    }
  }
  if (patch.provider !== undefined) {
    cur.provider = patch.provider.trim().slice(0, 80);
  }
  if (patch.sender !== undefined) {
    cur.sender = patch.sender.trim().slice(0, 120);
  }
  if (patch.templateId !== undefined) {
    cur.templateId = patch.templateId.trim().slice(0, 80) || 'fraud_otp_v1';
  }
  if (patch.dailyLimit !== undefined) {
    cur.dailyLimit = Math.max(0, Math.min(100000, Math.floor(Number(patch.dailyLimit) || 0)));
  }
  if (patch.cooldownSeconds !== undefined) {
    cur.cooldownSeconds = Math.max(15, Math.min(600, Math.floor(Number(patch.cooldownSeconds) || 60)));
  }
  if (patch.secretRef !== undefined && patch.secretRef.trim()) {
    const raw = patch.secretRef.trim();
    cur.encryptedSecretRef = encryptSecret(raw);
    cur.secretConfigured = true;
    cur.secretPreview = maskSecretPreview(raw);
  }
  if (patch.paused === true) {
    cur.status = 'paused';
    cur.enabled = false;
  } else if (patch.paused === false && cur.status === 'paused') {
    cur.status = 'disabled';
  }
  if (typeof patch.enabled === 'boolean') {
    if (patch.enabled) {
      const nextStatus = computeChannelStatus({ ...cur, enabled: true, status: 'configured' });
      if (nextStatus !== 'configured') {
        throw new Error(`Cannot enable ${channel}: channel status is ${statusToLabel(nextStatus)}.`);
      }
    }
    cur.enabled = patch.enabled;
  }

  cur.updatedBy = actorEmail;
  cur.updatedAt = new Date().toISOString();
  cur.status = cur.status === 'paused' ? 'paused' : computeChannelStatus(cur);
  return publicChannelView(cur);
}

export function toggleChannelByStoreAdmin(
  state: VerificationStoreState,
  tenantId: string,
  channel: VerificationChannelName,
  actorUid: string,
  enabled: boolean,
): PublicVerificationChannelView {
  const group = getOrInitTenantChannels(state, tenantId);
  const cur = group[channel];

  if (!cur.allowedBySuperAdmin) {
    throw new Error('This verification channel has not been enabled by Super Admin for your store.');
  }
  if (enabled) {
    const candidate = computeChannelStatus({ ...cur, enabled: true, status: 'configured' });
    if (candidate !== 'configured') {
      throw new Error(`Channel ${channel.toUpperCase()} cannot be enabled (${statusToLabel(candidate)}).`);
    }
  }
  cur.enabled = Boolean(enabled);
  cur.updatedBy = actorUid;
  cur.updatedAt = new Date().toISOString();
  cur.status = computeChannelStatus(cur);
  return publicChannelView(cur);
}

function hashDestination(destination: string, pepper: string): string {
  return createHash('sha256')
    .update(`${pepper}::dest::${destination.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
}

function maskDestination(channel: VerificationChannelName, dest: string): string {
  const clean = dest.trim();
  if (channel === 'email') {
    const [local, domain] = clean.split('@');
    if (!domain) return '***';
    return `${(local || '').slice(0, 2)}***@${domain}`;
  }
  if (clean.length <= 5) return '***';
  return `${clean.slice(0, 4)}****${clean.slice(-2)}`;
}

function hashChallengeOtp(challengeId: string, otpCode: string, pepper: string): string {
  return createHmac('sha256', pepper).update(`${challengeId}::${otpCode}`).digest('hex');
}

async function dispatchProviderOtp(
  cfg: VerificationChannelConfig,
  destination: string,
  otpCode: string,
  purpose: string,
): Promise<{ ok: boolean; error?: string }> {
  const secretRaw = decryptSecret(cfg.encryptedSecretRef);
  if (!secretRaw) {
    return { ok: false, error: 'Channel credential could not be decrypted.' };
  }

  // Real Resend email transport
  if (cfg.channel === 'email' && cfg.provider.toLowerCase() === 'resend') {
    const apiKey =
      secretRaw === 'ENV_RESEND_API_KEY' ? process.env['RESEND_API_KEY']?.trim() || '' : secretRaw;
    if (!apiKey) {
      return { ok: false, error: 'Email verification key (RESEND_API_KEY) is not configured.' };
    }
    try {
      const fromAddr = cfg.sender || process.env['EMAIL_FROM']?.trim() || 'no-reply@ecomsentrix.app';
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [destination],
          subject: 'Order Verification Code',
          text: `Your verification code is ${otpCode}. It expires in 5 minutes (${purpose}).`,
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) {
        return { ok: false, error: `Email provider returned HTTP ${resp.status}.` };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Email provider unreachable.' };
    }
  }

  // Configured public HTTPS SMS / WhatsApp gateway webhook
  if (!isSafePublicHttpsUrl(cfg.endpoint)) {
    return { ok: false, error: 'Channel endpoint is invalid or not HTTPS.' };
  }

  try {
    const resp = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secretRaw}`,
      },
      body: JSON.stringify({
        channel: cfg.channel,
        provider: cfg.provider,
        sender: cfg.sender,
        templateId: cfg.templateId,
        to: destination,
        code: otpCode,
        purpose,
      }),
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) {
      return { ok: false, error: `${cfg.channel.toUpperCase()} provider returned HTTP ${resp.status}.` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Provider request timed out.' };
  }
}

export async function sendVerificationChallenge(
  state: VerificationStoreState,
  params: {
    tenantId: string;
    preferredChannel?: VerificationChannelName | null;
    destination: string;
    email?: string;
    phone?: string;
    purpose?: string;
    orderRef?: string;
    pepper: string;
  },
): Promise<{
  sent: boolean;
  challengeId?: string;
  channel?: VerificationChannelName;
  maskedDestination?: string;
  expiresAt?: string;
  fallbackToManualReview: boolean;
  attemptedChannels: { channel: VerificationChannelName; ok: boolean; error?: string }[];
  error?: string;
}> {
  const policy = getPublicVerificationPolicy(state, params.tenantId);
  const group = getOrInitTenantChannels(state, params.tenantId);
  const nowMs = Date.now();
  const purpose = (params.purpose || 'fraud_review').slice(0, 64);

  const orderedChannels: VerificationChannelName[] = params.preferredChannel
    ? Array.from(new Set([params.preferredChannel, ...policy.fallbackOrder]))
    : [...policy.fallbackOrder];

  const candidateChannels = orderedChannels.filter((ch) => {
    const view = policy[ch];
    if (!view.enabled || view.status !== 'configured' || view.remainingToday <= 0) return false;
    if (ch === 'email') return Boolean(params.email && params.email.includes('@'));
    return Boolean(params.phone || params.destination);
  });

  if (candidateChannels.length === 0) {
    return {
      sent: false,
      fallbackToManualReview: true,
      attemptedChannels: [],
      error:
        'No enabled verification channel is currently available for this destination. Order requires manual verification.',
    };
  }

  const attemptedChannels: { channel: VerificationChannelName; ok: boolean; error?: string }[] = [];

  for (const ch of candidateChannels) {
    const cfg = group[ch];
    const targetDest = ch === 'email' ? (params.email || params.destination).trim() : (params.phone || params.destination).trim();
    if (!targetDest) continue;

    const destHash = hashDestination(targetDest, params.pepper);

    // Cooldown & spam rate check
    const recentForDest = state.verificationChallenges.find(
      (c) =>
        c.tenantId === params.tenantId &&
        c.destinationHash === destHash &&
        c.channel === ch &&
        nowMs - Date.parse(c.createdAt) < cfg.cooldownSeconds * 1000 &&
        c.status === 'pending',
    );
    if (recentForDest) {
      return {
        sent: false,
        challengeId: recentForDest.id,
        channel: ch,
        maskedDestination: recentForDest.maskedDestination,
        expiresAt: recentForDest.expiresAt,
        fallbackToManualReview: false,
        attemptedChannels,
        error: `Please wait ${cfg.cooldownSeconds}s before requesting another code on ${ch.toUpperCase()}.`,
      };
    }

    // Generate 6-digit OTP; store ONLY HMAC hash, never plaintext
    const otpCode = String(randomInt(100000, 999999));
    const challengeId = `vch_${Date.now()}_${randomBytes(3).toString('hex')}`;
    const expiresAt = new Date(nowMs + 5 * 60 * 1000).toISOString();

    const dispatch = await dispatchProviderOtp(cfg, targetDest, otpCode, purpose);
    if (!dispatch.ok) {
      attemptedChannels.push({ channel: ch, ok: false, error: dispatch.error });
      const failedRecord: VerificationChallengeRecord = {
        id: challengeId,
        tenantId: params.tenantId,
        channel: ch,
        destinationHash: destHash,
        maskedDestination: maskDestination(ch, targetDest),
        purpose,
        orderRef: params.orderRef,
        codeHash: hashChallengeOtp(challengeId, otpCode, params.pepper),
        status: 'delivery_failed',
        attempts: 0,
        maxAttempts: 5,
        expiresAt,
        verifiedAt: null,
        lastError: dispatch.error || 'Delivery failed',
        createdAt: new Date(nowMs).toISOString(),
      };
      state.verificationChallenges = [failedRecord, ...state.verificationChallenges].slice(0, 2000);
      continue;
    }

    // Increment daily channel quota usage
    cfg.usedToday += 1;
    cfg.status = computeChannelStatus(cfg);

    const record: VerificationChallengeRecord = {
      id: challengeId,
      tenantId: params.tenantId,
      channel: ch,
      destinationHash: destHash,
      maskedDestination: maskDestination(ch, targetDest),
      purpose,
      orderRef: params.orderRef,
      codeHash: hashChallengeOtp(challengeId, otpCode, params.pepper),
      status: 'pending',
      attempts: 0,
      maxAttempts: 5,
      expiresAt,
      verifiedAt: null,
      lastError: null,
      createdAt: new Date(nowMs).toISOString(),
    };
    state.verificationChallenges = [record, ...state.verificationChallenges].slice(0, 2000);
    attemptedChannels.push({ channel: ch, ok: true });

    return {
      sent: true,
      challengeId,
      channel: ch,
      maskedDestination: record.maskedDestination,
      expiresAt,
      fallbackToManualReview: false,
      attemptedChannels,
    };
  }

  return {
    sent: false,
    fallbackToManualReview: true,
    attemptedChannels,
    error: attemptedChannels.map((a) => `${a.channel}: ${a.error}`).join('; ') || 'Verification delivery failed.',
  };
}

export function confirmVerificationChallenge(
  state: VerificationStoreState,
  params: {
    tenantId: string;
    challengeId: string;
    code: string;
    pepper: string;
  },
): {
  verified: boolean;
  status: VerificationChallengeRecord['status'];
  error?: string;
} {
  const challenge = state.verificationChallenges.find(
    (c) => c.id === params.challengeId && c.tenantId === params.tenantId,
  );
  if (!challenge) {
    return { verified: false, status: 'failed', error: 'Verification challenge not found.' };
  }
  if (challenge.status === 'verified') {
    return { verified: true, status: 'verified' };
  }
  if (challenge.status !== 'pending') {
    return { verified: false, status: challenge.status, error: `Challenge is ${challenge.status}.` };
  }
  if (Date.now() > Date.parse(challenge.expiresAt)) {
    challenge.status = 'expired';
    return { verified: false, status: 'expired', error: 'Verification code has expired. Request a new code.' };
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    challenge.status = 'failed';
    return { verified: false, status: 'failed', error: 'Maximum verification attempts exceeded.' };
  }

  challenge.attempts += 1;
  const suppliedHash = hashChallengeOtp(challenge.id, String(params.code ?? '').trim(), params.pepper);
  const aBuf = Buffer.from(suppliedHash, 'hex');
  const bBuf = Buffer.from(challenge.codeHash, 'hex');
  const matches = aBuf.length === bBuf.length && timingSafeEqual(aBuf, bBuf);

  if (!matches) {
    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.status = 'failed';
    }
    return {
      verified: false,
      status: challenge.status,
      error:
        challenge.status === 'failed'
          ? 'Too many incorrect codes. Verification locked.'
          : `Incorrect verification code. ${challenge.maxAttempts - challenge.attempts} attempt(s) left.`,
    };
  }

  challenge.status = 'verified';
  challenge.verifiedAt = new Date().toISOString();
  return { verified: true, status: 'verified' };
}

export function isVerifiedChallengeForDestination(
  state: VerificationStoreState,
  params: {
    tenantId: string;
    challengeId: string;
    destination: string;
    pepper: string;
  },
): boolean {
  const challenge = state.verificationChallenges.find(
    (c) => c.id === params.challengeId && c.tenantId === params.tenantId && c.status === 'verified',
  );
  if (!challenge) return false;
  const destHash = hashDestination(params.destination, params.pepper);
  if (challenge.destinationHash !== destHash) return false;
  // Valid for 15 minutes from verification
  const verifiedAtMs = challenge.verifiedAt ? Date.parse(challenge.verifiedAt) : 0;
  return verifiedAtMs > 0 && Date.now() - verifiedAtMs <= 15 * 60 * 1000;
}
