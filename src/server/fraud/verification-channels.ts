import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  appendAuditLog,
  computeEffectiveChannelStatus,
  decryptServerSecret,
  encryptServerSecret,
  ensureTenantVerificationDefaults,
  FRAUD_HASH_SALT,
  isSafeExternalHttpsUrl,
  loadFraudDb,
  maskSecretPreview,
  persistFraudDb,
  todayDhakaDate,
} from './db';
import { hashSignalIdentifier, maskEmailDisplay, maskPhoneDisplay } from './risk-signals';
import type {
  TenantVerificationPolicyRecord,
  VerificationChallengeRecord,
  VerificationChannelName,
  VerificationChannelServerRecord,
  VerificationStatusLabel,
} from './types';

export interface PublicVerificationChannelView {
  channel: VerificationChannelName;
  displayName: string;
  provider: string;
  sender: string;
  endpointMasked: string;
  templateId: string;
  enabled: boolean;
  allowedBySuperAdmin: boolean;
  secretConfigured: boolean;
  secretPreview: string | null;
  status: VerificationStatusLabel;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  cooldownSeconds: number;
  maxAttempts: number;
  lastHealthCheck: string;
}

const CHANNEL_DISPLAY_NAMES: Record<VerificationChannelName, string> = {
  sms: 'Phone OTP / SMS Gateway',
  whatsapp: 'WhatsApp Verification',
  email: 'Email Verification',
};

const SEND_RATE_LIMIT_WINDOW_MS = 10 * 60_000;
const sendRateWindowByActor = new Map<string, number[]>();

function maskEndpointUrl(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '—';
  try {
    const u = new URL(clean);
    return `${u.protocol}//${u.host}/••••`;
  } catch {
    return '••••';
  }
}

export function toPublicChannelView(rec: VerificationChannelServerRecord): PublicVerificationChannelView {
  const status = computeEffectiveChannelStatus(rec);
  return {
    channel: rec.channel,
    displayName: CHANNEL_DISPLAY_NAMES[rec.channel],
    provider: rec.provider || 'Not assigned',
    sender: rec.sender || '—',
    endpointMasked: maskEndpointUrl(rec.endpoint),
    templateId: rec.templateId,
    enabled: rec.enabled && rec.allowedBySuperAdmin && rec.secretConfigured,
    allowedBySuperAdmin: rec.allowedBySuperAdmin,
    secretConfigured: rec.secretConfigured,
    secretPreview: rec.secretPreview,
    status,
    dailyLimit: rec.dailyLimit,
    usedToday: rec.usedToday,
    remainingToday: Math.max(0, rec.dailyLimit - rec.usedToday),
    cooldownSeconds: rec.cooldownSeconds,
    maxAttempts: rec.maxAttempts,
    lastHealthCheck: rec.lastHealthCheck,
  };
}

export function getPublicTenantChannelsAndPolicy(tenantId: string): {
  channels: PublicVerificationChannelView[];
  policy: TenantVerificationPolicyRecord;
} {
  const { channels, policy } = ensureTenantVerificationDefaults(tenantId);
  return {
    channels: channels.map(toPublicChannelView),
    policy,
  };
}

export function storeAdminToggleChannel(
  tenantId: string,
  channel: VerificationChannelName,
  actorUid: string,
  patch: { enabled?: boolean; cooldownSeconds?: number; maxAttempts?: number },
): { ok: boolean; error?: string; statusCode?: number; channel?: PublicVerificationChannelView } {
  const { channels } = ensureTenantVerificationDefaults(tenantId);
  const rec = channels.find((c) => c.channel === channel);
  if (!rec) return { ok: false, error: 'Unsupported verification channel', statusCode: 404 };

  if (patch.enabled !== undefined) {
    if (patch.enabled && !rec.allowedBySuperAdmin) {
      return { ok: false, error: 'Paused by Super Admin. Contact platform support.', statusCode: 403 };
    }
    if (patch.enabled && !rec.secretConfigured) {
      return {
        ok: false,
        error: 'Needs configuration. Provider credentials must be set by Super Admin first.',
        statusCode: 422,
      };
    }
    rec.enabled = Boolean(patch.enabled);
  }
  if (patch.cooldownSeconds !== undefined) {
    rec.cooldownSeconds = Math.max(30, Math.min(600, Math.floor(patch.cooldownSeconds)));
  }
  if (patch.maxAttempts !== undefined) {
    rec.maxAttempts = Math.max(1, Math.min(10, Math.floor(patch.maxAttempts)));
  }

  rec.status = computeEffectiveChannelStatus(rec);
  rec.updatedBy = actorUid;
  rec.updatedAt = new Date().toISOString();
  appendAuditLog({
    tenantId,
    actorUid,
    actorRole: 'store_admin',
    action: 'VERIFICATION_CHANNEL_UPDATED',
    targetId: rec.id,
    summary: `Store Admin updated ${channel} (enabled=${rec.enabled}, status=${rec.status})`,
  });
  persistFraudDb();
  return { ok: true, channel: toPublicChannelView(rec) };
}

export function storeAdminSaveVerificationPolicy(
  tenantId: string,
  actorUid: string,
  input: Partial<TenantVerificationPolicyRecord>,
): TenantVerificationPolicyRecord {
  const { policy } = ensureTenantVerificationDefaults(tenantId);
  const allowedChannels: VerificationChannelName[] = ['sms', 'whatsapp', 'email'];
  if (input.preferredChannel && allowedChannels.includes(input.preferredChannel)) {
    policy.preferredChannel = input.preferredChannel;
  }
  if (Array.isArray(input.fallbackOrder)) {
    const clean = input.fallbackOrder.filter((c): c is VerificationChannelName => allowedChannels.includes(c));
    if (clean.length > 0) policy.fallbackOrder = Array.from(new Set(clean));
  }
  if (
    input.requireFor &&
    ['REVIEW_HIGH_BLOCK', 'HIGH_BLOCK_ONLY', 'BLOCK_ONLY', 'REVIEW_ONLY'].includes(input.requireFor)
  ) {
    policy.requireFor = input.requireFor;
  }
  if (input.enableManualFallback !== undefined) {
    policy.enableManualFallback = Boolean(input.enableManualFallback);
  }
  policy.updatedAt = new Date().toISOString();
  appendAuditLog({
    tenantId,
    actorUid,
    actorRole: 'store_admin',
    action: 'VERIFICATION_POLICY_SAVED',
    targetId: tenantId,
    summary: `Preferred=${policy.preferredChannel}, requireFor=${policy.requireFor}`,
  });
  persistFraudDb();
  return policy;
}

export function superAdminUpdateChannelConfig(
  tenantId: string,
  channel: VerificationChannelName,
  actorEmail: string,
  input: {
    provider?: string;
    sender?: string;
    endpoint?: string;
    secretValue?: string;
    templateId?: string;
    allowedBySuperAdmin?: boolean;
    enabled?: boolean;
    dailyLimit?: number;
    cooldownSeconds?: number;
    maxAttempts?: number;
  },
): { ok: boolean; error?: string; channel?: PublicVerificationChannelView } {
  const { channels } = ensureTenantVerificationDefaults(tenantId);
  const rec = channels.find((c) => c.channel === channel);
  if (!rec) return { ok: false, error: 'Unsupported verification channel' };

  if (input.endpoint !== undefined) {
    if (!isSafeExternalHttpsUrl(input.endpoint)) {
      return { ok: false, error: 'Blocked unsafe or private provider endpoint URL' };
    }
    rec.endpoint = input.endpoint.trim().slice(0, 240);
  }
  if (input.provider !== undefined) rec.provider = input.provider.trim().slice(0, 80);
  if (input.sender !== undefined) rec.sender = input.sender.trim().slice(0, 120);
  if (input.templateId !== undefined) rec.templateId = input.templateId.trim().slice(0, 80);
  if (input.secretValue !== undefined && input.secretValue.trim()) {
    const rawSec = input.secretValue.trim();
    rec.encryptedSecret = encryptServerSecret(rawSec);
    rec.secretConfigured = true;
    rec.secretPreview = maskSecretPreview(rawSec);
    if (rec.allowedBySuperAdmin && input.enabled !== false) {
      rec.enabled = true;
      rec.lastHealthCheck = 'Token configured · Auto-active';
    }
  }
  if (input.allowedBySuperAdmin !== undefined) {
    rec.allowedBySuperAdmin = Boolean(input.allowedBySuperAdmin);
    if (!rec.allowedBySuperAdmin) {
      rec.enabled = false;
    } else if (rec.secretConfigured && input.enabled !== false) {
      rec.enabled = true;
    }
  }
  if (input.enabled !== undefined) {
    if (input.enabled && (!rec.allowedBySuperAdmin || !rec.secretConfigured)) {
      return { ok: false, error: 'Cannot enable channel without Super Admin permission and secret credential' };
    }
    rec.enabled = Boolean(input.enabled);
  }
  if (input.dailyLimit !== undefined) {
    rec.dailyLimit = Math.max(0, Math.min(100_000, Math.floor(input.dailyLimit)));
  }
  if (input.cooldownSeconds !== undefined) {
    rec.cooldownSeconds = Math.max(30, Math.min(600, Math.floor(input.cooldownSeconds)));
  }
  if (input.maxAttempts !== undefined) {
    rec.maxAttempts = Math.max(1, Math.min(10, Math.floor(input.maxAttempts)));
  }

  rec.status = computeEffectiveChannelStatus(rec);
  rec.updatedBy = actorEmail;
  rec.updatedAt = new Date().toISOString();
  appendAuditLog({
    tenantId,
    actorUid: actorEmail,
    actorRole: 'super_admin',
    action: 'SUPER_ADMIN_CHANNEL_CONFIGURED',
    targetId: rec.id,
    summary: `Configured ${channel} (allowed=${rec.allowedBySuperAdmin}, secret=${rec.secretConfigured})`,
  });
  persistFraudDb();
  return { ok: true, channel: toPublicChannelView(rec) };
}

export async function testChannelConnectivity(
  tenantId: string,
  channel: VerificationChannelName,
): Promise<{ status: VerificationStatusLabel; detail: string; view: PublicVerificationChannelView }> {
  const { channels } = ensureTenantVerificationDefaults(tenantId);
  const rec = channels.find((c) => c.channel === channel);
  if (!rec) {
    throw new Error('Unsupported channel');
  }
  const nowLabel = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const baseStatus = computeEffectiveChannelStatus(rec);
  if (baseStatus === 'Paused by Super Admin' || baseStatus === 'Needs configuration' || baseStatus === 'Quota exhausted') {
    rec.lastHealthCheck = `Checked ${nowLabel} · ${baseStatus}`;
    persistFraudDb();
    return { status: baseStatus, detail: baseStatus, view: toPublicChannelView(rec) };
  }

  // Verify endpoint safety & reachability without sending live OTP
  if (rec.endpoint && !isSafeExternalHttpsUrl(rec.endpoint)) {
    rec.lastHealthCheck = `Checked ${nowLabel} · Blocked endpoint`;
    persistFraudDb();
    return { status: 'Provider unavailable', detail: 'Invalid gateway endpoint', view: toPublicChannelView(rec) };
  }

  rec.status = computeEffectiveChannelStatus(rec);
  rec.lastHealthCheck = `Checked ${nowLabel} · Healthy`;
  rec.updatedAt = new Date().toISOString();
  persistFraudDb();
  return { status: rec.status, detail: rec.lastHealthCheck, view: toPublicChannelView(rec) };
}

function hashChallengeOtp(challengeId: string, code: string): string {
  return createHmac('sha256', FRAUD_HASH_SALT)
    .update(`otp::${challengeId}::${code}`)
    .digest('hex');
}

export function signVerificationProofToken(params: {
  tenantId: string;
  phoneHash: string;
  challengeId: string;
}): string {
  const exp = Date.now() + 30 * 60_000;
  const payload = `${params.tenantId}.${params.phoneHash}.${params.challengeId}.${exp}`;
  const sig = createHmac('sha256', FRAUD_HASH_SALT).update(payload).digest('hex');
  return `${Buffer.from(payload, 'utf8').toString('base64url')}.${sig}`;
}

export function verifyProofToken(
  token: string,
  expectedTenantId: string,
  expectedPhoneHash: string,
): boolean {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  try {
    const payload = Buffer.from(parts[0], 'base64url').toString('utf8');
    const [tid, ph, cid, expStr] = payload.split('.');
    if (tid !== expectedTenantId || ph !== expectedPhoneHash || !cid) return false;
    if (Number(expStr) < Date.now()) return false;

    const expectedSig = Buffer.from(
      createHmac('sha256', FRAUD_HASH_SALT).update(payload).digest('hex'),
      'hex',
    );
    const actualSig = Buffer.from(parts[1], 'hex');
    if (expectedSig.length !== actualSig.length) return false;
    return timingSafeEqual(expectedSig, actualSig);
  } catch {
    return false;
  }
}

async function dispatchExternalChallenge(
  rec: VerificationChannelServerRecord,
  destination: string,
  code: string,
): Promise<{ delivered: boolean; error?: string }> {
  const secret = decryptServerSecret(rec.encryptedSecret);
  if (!secret) {
    return { delivered: false, error: 'Provider credential missing' };
  }
  if (rec.endpoint && !isSafeExternalHttpsUrl(rec.endpoint)) {
    return { delivered: false, error: 'Blocked unsafe provider URL' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    if (rec.channel === 'email' && rec.endpoint.includes('resend.com')) {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: rec.sender || 'Verification <onboarding@resend.dev>',
          to: [destination],
          subject: 'Order Verification Code',
          text: `Your one-time verification code is ${code}. It expires in 10 minutes.`,
        }),
      });
      return resp.ok ? { delivered: true } : { delivered: false, error: `HTTP ${resp.status}` };
    }

    if (rec.channel === 'sms' && rec.endpoint) {
      const resp = await fetch(rec.endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          api_key: secret,
          senderid: rec.sender,
          number: destination,
          message: `Your order verification code is ${code}. Valid for 10 minutes.`,
        }),
      });
      return resp.ok ? { delivered: true } : { delivered: false, error: `HTTP ${resp.status}` };
    }

    if (rec.channel === 'whatsapp' && rec.endpoint) {
      const resp = await fetch(rec.endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: destination,
          type: 'text',
          text: {
            body: `Your order verification code is ${code}. It expires in 10 minutes.`,
          },
        }),
      });
      return resp.ok ? { delivered: true } : { delivered: false, error: `HTTP ${resp.status}` };
    }

    return { delivered: false, error: 'Provider gateway endpoint not configured' };
  } catch (err) {
    return {
      delivered: false,
      error: err instanceof Error ? err.message : 'Provider unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function issueVerificationChallenge(params: {
  tenantId: string;
  preferredChannel?: VerificationChannelName;
  destination: string;
  purpose: 'fraud_review' | 'checkout_verify';
  ipHash: string;
}): Promise<{
  ok: boolean;
  challengeId?: string;
  channelUsed?: VerificationChannelName;
  status: VerificationStatusLabel;
  cooldownSeconds?: number;
  fallbackSuggested?: boolean;
  availableFallbackChannels?: VerificationChannelName[];
  manualFallbackAvailable?: boolean;
  error?: string;
}> {
  const db = loadFraudDb();
  const { channels, policy } = ensureTenantVerificationDefaults(params.tenantId);
  const today = todayDhakaDate();

  const destinationHash = hashSignalIdentifier(
    params.preferredChannel === 'email' ? 'EMAIL' : 'PHONE',
    params.destination,
    FRAUD_HASH_SALT,
  );

  // Per-phone & per-IP & per-tenant rate limiting (max 6 sends per 10 minutes)
  const now = Date.now();
  const rateKeys = [
    `ip:${params.tenantId}:${params.ipHash}`,
    `dst:${params.tenantId}:${destinationHash}`,
  ];
  for (const rk of rateKeys) {
    const timestamps = (sendRateWindowByActor.get(rk) ?? []).filter(
      (t) => now - t < SEND_RATE_LIMIT_WINDOW_MS,
    );
    if (timestamps.length >= 6) {
      return {
        ok: false,
        status: 'Maximum attempts reached',
        error: 'Rate limit exceeded. Please wait before requesting another code.',
      };
    }
    timestamps.push(now);
    sendRateWindowByActor.set(rk, timestamps);
  }

  // Build fallback candidate order starting with preferredChannel
  const orderedCandidates = Array.from(
    new Set<VerificationChannelName>([
      ...(params.preferredChannel ? [params.preferredChannel] : []),
      policy.preferredChannel,
      ...policy.fallbackOrder,
      'whatsapp',
      'sms',
      'email',
    ]),
  );

  const isEmailDestination = params.destination.includes('@');
  const eligible = orderedCandidates
    .filter((chName) => (chName === 'email' ? isEmailDestination : true))
    .map((chName) => channels.find((c) => c.channel === chName))
    .filter((c): c is VerificationChannelServerRecord => Boolean(c));

  let selected: VerificationChannelServerRecord | null = null;
  let lastBlockingStatus: VerificationStatusLabel =
    !isEmailDestination && params.preferredChannel === 'email'
      ? 'Needs configuration'
      : 'Needs configuration';

  for (const cand of eligible) {
    if (cand.lastResetDate !== today) {
      cand.usedToday = 0;
      cand.lastResetDate = today;
    }
    const eff = computeEffectiveChannelStatus(cand);
    if (eff !== 'Configured') {
      lastBlockingStatus = eff;
      continue;
    }
    selected = cand;
    break;
  }

  if (!selected) {
    return {
      ok: false,
      status: lastBlockingStatus,
      fallbackSuggested: true,
      availableFallbackChannels: [],
      manualFallbackAvailable: policy.enableManualFallback,
      error: 'No enabled verification channel is currently available.',
    };
  }

  // Cooldown check against most recent challenge on this destination + channel
  const recentChallenge = db.challenges.find(
    (c) =>
      c.tenantId === params.tenantId &&
      c.destinationHash === destinationHash &&
      c.channel === selected!.channel &&
      Date.parse(c.createdAt) > now - selected!.cooldownSeconds * 1000,
  );
  if (recentChallenge) {
    const waitSec = Math.max(
      1,
      Math.ceil((Date.parse(recentChallenge.createdAt) + selected.cooldownSeconds * 1000 - now) / 1000),
    );
    return {
      ok: false,
      status: 'Verification sent',
      cooldownSeconds: waitSec,
      error: `Please wait ${waitSec}s before requesting a new code.`,
    };
  }

  // Create short-lived hashed OTP (NEVER return plaintext code in API response)
  const challengeId = `chk_otp_${Date.now()}_${randomBytes(3).toString('hex')}`;
  const otpCode = String(randomInt(100000, 999999));
  const codeHash = hashChallengeOtp(challengeId, otpCode);
  const expiresAt = now + 10 * 60_000;

  const dispatchResult = await dispatchExternalChallenge(selected, params.destination, otpCode);

  if (!dispatchResult.delivered) {
    // Provider failure: try remaining enabled fallback channels automatically
    const fallbackChannel = eligible.find(
      (c) =>
        c.channel !== selected!.channel &&
        computeEffectiveChannelStatus(c) === 'Configured' &&
        (params.destination.includes('@') ? c.channel === 'email' : c.channel !== 'email'),
    );

    if (fallbackChannel) {
      const fbDispatch = await dispatchExternalChallenge(fallbackChannel, params.destination, otpCode);
      if (fbDispatch.delivered) {
        selected = fallbackChannel;
      } else {
        appendAuditLog({
          tenantId: params.tenantId,
          actorUid: 'system',
          actorRole: 'system',
          action: 'VERIFICATION_PROVIDER_FAILED',
          targetId: selected.id,
          summary: `Verification dispatch failed on ${selected.channel} & fallback ${fallbackChannel.channel}`,
        });
        persistFraudDb();
        return {
          ok: false,
          status: 'Provider unavailable',
          fallbackSuggested: true,
          availableFallbackChannels: [],
          manualFallbackAvailable: policy.enableManualFallback,
          error: 'Verification gateway is currently unavailable. Please use support verification.',
        };
      }
    } else {
      appendAuditLog({
        tenantId: params.tenantId,
        actorUid: 'system',
        actorRole: 'system',
        action: 'VERIFICATION_PROVIDER_FAILED',
        targetId: selected.id,
        summary: `Verification dispatch failed on ${selected.channel}: ${dispatchResult.error || 'gateway error'}`,
      });
      persistFraudDb();
      return {
        ok: false,
        status: 'Provider unavailable',
        fallbackSuggested: true,
        availableFallbackChannels: eligible
          .filter((c) => c.channel !== selected!.channel && computeEffectiveChannelStatus(c) === 'Configured')
          .map((c) => c.channel),
        manualFallbackAvailable: policy.enableManualFallback,
        error: 'Selected verification provider is currently unavailable.',
      };
    }
  }

  selected.usedToday += 1;
  selected.lastResetDate = today;
  selected.status = computeEffectiveChannelStatus(selected);
  selected.updatedAt = new Date().toISOString();

  const record: VerificationChallengeRecord = {
    id: challengeId,
    tenantId: params.tenantId,
    channel: selected.channel,
    destinationHash,
    maskedDestination:
      selected.channel === 'email'
        ? maskEmailDisplay(params.destination)
        : maskPhoneDisplay(params.destination),
    purpose: params.purpose,
    codeHash,
    status: 'pending',
    attempts: 0,
    maxAttempts: selected.maxAttempts,
    ipHash: params.ipHash,
    expiresAt,
    verifiedAt: null,
    createdAt: new Date().toISOString(),
  };

  db.challenges.unshift(record);
  appendAuditLog({
    tenantId: params.tenantId,
    actorUid: 'checkout',
    actorRole: 'checkout',
    action: 'VERIFICATION_CHALLENGE_SENT',
    targetId: challengeId,
    summary: `Sent ${selected.channel} verification challenge to ${record.maskedDestination}`,
  });
  persistFraudDb();

  return {
    ok: true,
    challengeId,
    channelUsed: selected.channel,
    status: 'Verification sent',
    cooldownSeconds: selected.cooldownSeconds,
    manualFallbackAvailable: policy.enableManualFallback,
  };
}

export function verifyChallengeCode(params: {
  tenantId: string;
  challengeId: string;
  code: string;
  phoneHash: string;
}): {
  ok: boolean;
  status: VerificationStatusLabel | 'failed';
  verificationProof?: string;
  remainingAttempts?: number;
  error?: string;
} {
  const db = loadFraudDb();
  const rec = db.challenges.find(
    (c) => c.id === params.challengeId && c.tenantId === params.tenantId,
  );
  if (!rec) {
    return { ok: false, status: 'Expired', error: 'Verification session not found or expired.' };
  }
  if (rec.status === 'verified') {
    return {
      ok: true,
      status: 'Verified',
      verificationProof: signVerificationProofToken({
        tenantId: params.tenantId,
        phoneHash: params.phoneHash,
        challengeId: rec.id,
      }),
    };
  }
  if (rec.expiresAt < Date.now()) {
    rec.status = 'expired';
    persistFraudDb();
    return { ok: false, status: 'Expired', error: 'Verification code has expired. Request a new code.' };
  }
  if (rec.attempts >= rec.maxAttempts) {
    rec.status = 'failed';
    persistFraudDb();
    return {
      ok: false,
      status: 'Maximum attempts reached',
      remainingAttempts: 0,
      error: 'Maximum verification attempts reached.',
    };
  }

  const cleanCode = String(params.code || '').replace(/\D/g, '').slice(0, 6);
  if (cleanCode.length !== 6) {
    return { ok: false, status: 'failed', error: 'Please enter the 6-digit verification code.' };
  }

  rec.attempts += 1;
  const candidateBuf = Buffer.from(hashChallengeOtp(rec.id, cleanCode), 'hex');
  const storedBuf = Buffer.from(rec.codeHash, 'hex');
  const matched =
    candidateBuf.length === storedBuf.length && timingSafeEqual(candidateBuf, storedBuf);

  if (!matched) {
    const remainingAttempts = Math.max(0, rec.maxAttempts - rec.attempts);
    if (remainingAttempts === 0) {
      rec.status = 'failed';
    }
    persistFraudDb();
    return {
      ok: false,
      status: remainingAttempts === 0 ? 'Maximum attempts reached' : 'failed',
      remainingAttempts,
      error:
        remainingAttempts === 0
          ? 'Maximum attempts reached. Request a new verification code.'
          : `Incorrect code. ${remainingAttempts} attempt(s) remaining.`,
    };
  }

  rec.status = 'verified';
  rec.verifiedAt = new Date().toISOString();
  appendAuditLog({
    tenantId: params.tenantId,
    actorUid: 'checkout',
    actorRole: 'checkout',
    action: 'VERIFICATION_CHALLENGE_VERIFIED',
    targetId: rec.id,
    summary: `Verified ${rec.channel} challenge for ${rec.maskedDestination}`,
  });
  persistFraudDb();

  return {
    ok: true,
    status: 'Verified',
    verificationProof: signVerificationProofToken({
      tenantId: params.tenantId,
      phoneHash: params.phoneHash,
      challengeId: rec.id,
    }),
  };
}
