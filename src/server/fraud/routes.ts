import express from 'express';
import {
  addTenantCreditPackage,
  allocateTenantDailyQuota,
  createApiKeyRecord,
  getLiveProviderCatalog,
  getTenantQuotaSummary,
  getTenantUsageReport,
  listMaskedApiKeys,
  updateApiKeyRecord,
} from './courier-api-manager';
import {
  ensureTenantShieldRules,
  FRAUD_HASH_SALT,
  getPublicTenantTelegramConfig,
  getTenantThresholdPolicy,
  loadFraudDb,
  persistFraudDb,
  upsertTenantTelegramConfig,
  upsertTenantThresholdPolicy,
} from './db';
import { applyManualFraudDecision, runFraudCheckEngine, warmPixahuntSessionInBackground } from './fraud-engine';
import {
  hashSignalIdentifier,
  isValidBdPhone,
  normalizeBdPhoneCanonical,
} from './risk-signals';
import { sendTenantTelegramAlert } from './telegram';
import type { FraudDecision, TenantShieldRuleRecord, VerificationChannelName } from './types';
import {
  getPublicTenantChannelsAndPolicy,
  issueVerificationChallenge,
  storeAdminSaveVerificationPolicy,
  storeAdminToggleChannel,
  superAdminUpdateChannelConfig,
  testChannelConnectivity,
  verifyChallengeCode,
  verifyProofToken,
} from './verification-channels';

export interface ResolvedFraudActor {
  uid: string;
  email: string;
  isSuperAdmin: boolean;
  authorizeTenant: (tenantId: string) => Promise<boolean>;
}

export interface FraudRouterDeps {
  resolveAuthenticatedActor: (req: express.Request) => Promise<ResolvedFraudActor | null>;
  verifySuperAdmin: (req: express.Request) => Promise<{ uid: string; email: string } | null>;
}

// Per-IP rate limiter for public checkout & verification endpoints
const publicRateWindows = new Map<string, number[]>();

function checkPublicIpRateLimit(ipHash: string, maxRequests = 35, windowMs = 5 * 60_000): boolean {
  const now = Date.now();
  const hits = (publicRateWindows.get(ipHash) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= maxRequests) return false;
  hits.push(now);
  publicRateWindows.set(ipHash, hits);
  return true;
}

export function extractRawClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : Array.isArray(forwarded)
        ? String(forwarded[0] || '').trim()
        : req.ip || '127.0.0.1';
  return rawIp.replace(/^::ffff:/, '').trim() || '127.0.0.1';
}

export function extractClientIpHash(req: express.Request): string {
  return hashSignalIdentifier('IP', extractRawClientIp(req), FRAUD_HASH_SALT);
}

export function createFraudApiRouter(deps: FraudRouterDeps): express.Router {
  const router = express.Router();
  warmPixahuntSessionInBackground();

  // =========================================================================
  // 1. PUBLIC CHECKOUT + STORE ADMIN FRAUD CHECK
  // POST /v1/fraud/check & POST /api/v1/fraud/check
  // =========================================================================
  router.post('/fraud/check', async (req, res) => {
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
    const tenantId = typeof req.body?.tenantId === 'string' && req.body.tenantId.trim()
      ? req.body.tenantId.trim().slice(0, 80)
      : 'default_store';
    const orderRef = typeof req.body?.orderRef === 'string' ? req.body.orderRef.trim().slice(0, 64) : null;
    const requestedMode = req.body?.mode === 'admin' ? 'admin' : 'checkout';
    const rawIp = extractRawClientIp(req);
    const ipHash = hashSignalIdentifier('IP', rawIp, FRAUD_HASH_SALT);

    if (requestedMode === 'admin') {
      const actor = await deps.resolveAuthenticatedActor(req);
      if (!actor || !(await actor.authorizeTenant(tenantId))) {
        res.status(401).json({ error: 'Authenticated store admin session required.' });
        return;
      }

      const engineRes = await runFraudCheckEngine({
        rawPhone,
        tenantId,
        actorUid: actor.uid,
        orderRef,
        mode: 'admin',
        checkType: 'manual',
        email: typeof req.body?.email === 'string' ? req.body.email : null,
        rawIp,
        ipHash,
        deviceProviderId:
          typeof req.body?.deviceProviderId === 'string' ? req.body.deviceProviderId.slice(0, 120) : null,
        browserSignalId:
          typeof req.body?.browserSignalId === 'string' ? req.body.browserSignalId.slice(0, 120) : null,
        vpnProxy: req.body?.vpnProxy,
        bot: req.body?.bot,
        incognito: req.body?.incognito === true,
        privacyBrowser: req.body?.privacyBrowser === true,
        forceRefresh: req.body?.forceRefresh === true,
      });

      if (!engineRes.ok) {
        res.status(engineRes.statusCode).json({ error: engineRes.error, quotaExceeded: Boolean(engineRes.quotaExceeded) });
        return;
      }

      const { channels, policy } = getPublicTenantChannelsAndPolicy(tenantId);
      const quota = getTenantQuotaSummary(tenantId);

      res.json({
        ok: true,
        ...engineRes.result,
        verification: {
          enabledChannels: channels.filter((c) => c.enabled && c.remainingToday > 0).map((c) => c.channel),
          preferredChannel: policy.preferredChannel,
          enableManualFallback: policy.enableManualFallback,
        },
        quota,
        checkedAt: new Date().toISOString(),
      });
      return;
    }

    // Public Storefront Checkout path (strict IP rate-limit & strictly sanitized neutral output)
    if (!checkPublicIpRateLimit(ipHash, 40, 5 * 60_000)) {
      res.status(429).json({ error: 'Too many verification checks. Please wait a moment.' });
      return;
    }

    const actor = await deps.resolveAuthenticatedActor(req);
    const engineRes = await runFraudCheckEngine({
      rawPhone,
      tenantId,
      actorUid: actor?.uid ?? null,
      orderRef,
      mode: 'checkout',
      checkType: req.body?.checkType === 'order_confirm' ? 'order_confirm' : 'checkout',
      email: typeof req.body?.email === 'string' ? req.body.email : null,
      customerName: typeof req.body?.customerName === 'string' ? req.body.customerName : null,
      customerAddress: typeof req.body?.customerAddress === 'string' ? req.body.customerAddress : null,
      rawIp,
      ipHash,
      deviceProviderId:
        typeof req.body?.deviceProviderId === 'string' ? req.body.deviceProviderId.slice(0, 120) : null,
      browserSignalId:
        typeof req.body?.browserSignalId === 'string' ? req.body.browserSignalId.slice(0, 120) : null,
      vpnProxy: req.body?.vpnProxy,
      bot: req.body?.bot,
      incognito: req.body?.incognito === true,
      privacyBrowser: req.body?.privacyBrowser === true,
    });

    if (!engineRes.ok) {
      res.status(engineRes.statusCode).json({ error: engineRes.error });
      return;
    }

    const r = engineRes.result;
    const { channels, policy } = getPublicTenantChannelsAndPolicy(tenantId);
    const enabledChannels = channels
      .filter((c) => c.enabled && c.allowedBySuperAdmin && c.secretConfigured && c.remainingToday > 0)
      .map((c) => ({
        channel: c.channel,
        displayName: c.displayName,
        cooldownSeconds: c.cooldownSeconds,
        maxAttempts: c.maxAttempts,
      }));

    const verificationProof =
      typeof req.body?.verificationProof === 'string' ? req.body.verificationProof.trim() : '';
    const verificationProofValid = Boolean(
      verificationProof && verifyProofToken(verificationProof, tenantId, r.phoneHash),
    );

    const effectiveDecision: FraudDecision =
      r.decision === 'review' && verificationProofValid ? 'allow' : r.decision;

    // Neutral checkout response: NEVER expose fraud score, return count, or courier table to shopper
    res.json({
      ok: true,
      maskedPhone: r.maskedPhone,
      decision: effectiveDecision,
      riskBand: r.riskLevel,
      requirePartialAdvanceOnRisk: Boolean(r.requirePartialAdvanceOnRisk),
      requiresVerification: effectiveDecision === 'review' && !verificationProofValid,
      verificationProofValid,
      enabledChannels,
      preferredChannel: policy.preferredChannel,
      enableManualFallback: policy.enableManualFallback,
      neutralMessage:
        effectiveDecision === 'block'
          ? 'This order requires manual confirmation from our customer care team.'
          : effectiveDecision === 'review'
            ? 'Please verify your contact channel to complete this order.'
            : 'Ready to confirm order.',
      checkedAt: new Date().toISOString(),
    });
  });

  // Lightweight checkout telemetry hook for store Telegram notifications (incomplete checkout / Firestore order)
  router.post('/fraud/alerts/checkout-event', async (req, res) => {
    const ipHash = extractClientIpHash(req);
    if (!checkPublicIpRateLimit(ipHash, 30, 5 * 60_000)) {
      res.status(429).json({ ok: false });
      return;
    }
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim().slice(0, 80) : '';
    const kind = req.body?.kind === 'new_order' ? 'new_order' : req.body?.kind === 'incomplete_order' ? 'incomplete_order' : null;
    if (!tenantId || !kind) {
      res.status(400).json({ ok: false });
      return;
    }
    const phone = normalizeBdPhoneCanonical(typeof req.body?.phone === 'string' ? req.body.phone : '');
    const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim().slice(0, 80) : 'Customer';
    const total = Number(req.body?.total ?? 0);
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 140) : '';
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().slice(0, 32) : '';

    void sendTenantTelegramAlert({
      tenantId,
      kind,
      title: kind === 'new_order' ? `New Order ${orderNumber || ''}`.trim() : 'Incomplete Checkout Alert',
      lines: [
        `Customer: ${customerName || 'Guest'}`,
        ...(phone ? [`Phone: ${phone}`] : []),
        ...(Number.isFinite(total) && total > 0 ? [`Total: ৳${Math.round(total)}`] : []),
        ...(summary ? [`Items: ${summary}`] : []),
      ],
    });
    res.json({ ok: true });
  });

  // =========================================================================
  // 2. CUSTOMER PROFILE, CHECK HISTORY & MANUAL DECISION (STORE ADMIN ISOLATED)
  // =========================================================================
  router.get('/fraud/profile/:phone', async (req, res) => {
    const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || (tenantId && !(await actor.authorizeTenant(tenantId)))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const canonical = normalizeBdPhoneCanonical(String(req.params['phone'] || ''));
    if (!isValidBdPhone(canonical)) {
      res.status(400).json({ error: 'Invalid Bangladesh mobile number.' });
      return;
    }
    const phoneHash = hashSignalIdentifier('PHONE', canonical, FRAUD_HASH_SALT);
    const db = loadFraudDb();
    const profile = db.profiles.find((p) => p.phoneHash === phoneHash);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found yet for this phone number.' });
      return;
    }

    // Tenant isolation: non-Super-Admin gets profile metrics + tenant-scoped events only
    const events = db.events
      .filter((e) => e.phoneHash === phoneHash && (actor.isSuperAdmin || e.tenantId === tenantId))
      .slice(0, 25);

    res.json({
      profile: {
        id: profile.id,
        maskedPhone: profile.maskedPhone,
        totalOrders: profile.totalOrders,
        totalDelivery: profile.totalDelivery,
        totalCancel: profile.totalCancel,
        successRate: profile.successRate,
        riskScore: profile.riskScore,
        confidence: profile.confidence,
        riskLevel: profile.riskLevel,
        decision: profile.manualDecision ?? profile.decision,
        manualDecision: profile.manualDecision,
        manualDecisionNote: profile.manualDecisionNote,
        dataStatus: profile.dataStatus,
        categories: profile.categories,
        reasons: profile.reasons,
        courierSummary: profile.courierSummary,
        lastCheckedAt: profile.lastCheckedAt,
        ...(actor.isSuperAdmin ? { lastProviders: profile.lastProviders } : {}),
      },
      events,
    });
  });

  router.get('/fraud/checks/:phone', async (req, res) => {
    const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || (!actor.isSuperAdmin && (!tenantId || !(await actor.authorizeTenant(tenantId))))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const canonical = normalizeBdPhoneCanonical(String(req.params['phone'] || ''));
    if (!isValidBdPhone(canonical)) {
      res.status(400).json({ error: 'Invalid Bangladesh mobile number.' });
      return;
    }
    const phoneHash = hashSignalIdentifier('PHONE', canonical, FRAUD_HASH_SALT);
    const db = loadFraudDb();
    const checks = db.events
      .filter((e) => e.phoneHash === phoneHash && (actor.isSuperAdmin || e.tenantId === tenantId))
      .slice(0, 50);
    res.json({ checks });
  });

  router.post('/fraud/decision', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const rawDecision = String(req.body?.decision || '').toLowerCase();
    if (!['allow', 'review', 'block'].includes(rawDecision)) {
      res.status(400).json({ error: 'Decision must be allow, review, or block.' });
      return;
    }
    const outcome = applyManualFraudDecision({
      rawPhone: typeof req.body?.phone === 'string' ? req.body.phone : '',
      tenantId,
      decision: rawDecision as FraudDecision,
      note: typeof req.body?.note === 'string' ? req.body.note : '',
      actorUid: actor.uid,
      isSuperAdmin: actor.isSuperAdmin,
    });
    if (!outcome.ok) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    res.json(outcome);
  });

  // =========================================================================
  // 3. STORE QUOTA, DASHBOARD & VERIFICATION CHANNELS
  // =========================================================================
  router.get('/fraud/quota', async (req, res) => {
    const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    res.json({ quota: getTenantQuotaSummary(tenantId) });
  });

  router.get('/fraud/dashboard', async (req, res) => {
    const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const db = loadFraudDb();
    const tenantEvents = db.events.filter((e) => e.tenantId === tenantId).slice(0, 80);
    const rules = ensureTenantShieldRules(tenantId);
    const { channels, policy } = getPublicTenantChannelsAndPolicy(tenantId);
    const quota = getTenantQuotaSummary(tenantId);
    const maskedKeys = listMaskedApiKeys(undefined, tenantId);
    const providerCatalog = getLiveProviderCatalog(tenantId);
    const policyConfig = getTenantThresholdPolicy(tenantId);
    const telegramConfig = getPublicTenantTelegramConfig(tenantId);

    res.json({
      events: tenantEvents,
      rules,
      policyConfig,
      telegramConfig,
      verificationChannels: channels,
      verificationPolicy: policy,
      quota,
      tenantKeys: maskedKeys,
      providerCatalog,
    });
  });

  router.get('/fraud/verification/channels', async (req, res) => {
    const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    res.json(getPublicTenantChannelsAndPolicy(tenantId));
  });

  router.patch('/fraud/verification/channels/:channel', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const channel = String(req.params['channel'] || '').toLowerCase() as VerificationChannelName;
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const result = storeAdminToggleChannel(tenantId, channel, actor.uid, {
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
      cooldownSeconds:
        req.body?.cooldownSeconds !== undefined ? Number(req.body.cooldownSeconds) : undefined,
      maxAttempts: req.body?.maxAttempts !== undefined ? Number(req.body.maxAttempts) : undefined,
    });
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, channel: result.channel });
  });

  router.put('/fraud/verification/policy', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const policy = storeAdminSaveVerificationPolicy(tenantId, actor.uid, req.body || {});
    res.json({ ok: true, policy });
  });

  router.post('/fraud/verification/channels/:channel/test', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const channel = String(req.params['channel'] || '').toLowerCase() as VerificationChannelName;
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const result = await testChannelConnectivity(tenantId, channel);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Test failed' });
    }
  });

  // Neutral customer OTP issue & verify endpoints (used by checkout & review verification)
  router.post('/fraud/verification/send', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const destination = typeof req.body?.destination === 'string' ? req.body.destination.trim() : '';
    const preferredChannel =
      typeof req.body?.channel === 'string'
        ? (req.body.channel.toLowerCase() as VerificationChannelName)
        : undefined;
    const purpose = req.body?.purpose === 'fraud_review' ? 'fraud_review' : 'checkout_verify';

    if (!tenantId || !destination) {
      res.status(400).json({ error: 'tenantId and destination are required.' });
      return;
    }

    const ipHash = extractClientIpHash(req);
    if (!checkPublicIpRateLimit(ipHash, 20, 10 * 60_000)) {
      res.status(429).json({ error: 'Too many verification attempts. Try again later.' });
      return;
    }

    const canonical = preferredChannel === 'email' ? destination : normalizeBdPhoneCanonical(destination);
    const result = await issueVerificationChallenge({
      tenantId,
      preferredChannel,
      destination: canonical,
      purpose,
      ipHash,
    });
    res.status(result.ok ? 200 : 422).json(result);
  });

  router.post('/fraud/verification/verify', (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
    const canonicalPhone = normalizeBdPhoneCanonical(rawPhone);
    const phoneHash = hashSignalIdentifier('PHONE', canonicalPhone, FRAUD_HASH_SALT);

    if (!tenantId || !challengeId || !code) {
      res.status(400).json({ error: 'tenantId, challengeId, and verification code are required.' });
      return;
    }

    const out = verifyChallengeCode({ tenantId, challengeId, code, phoneHash });
    res.status(out.ok ? 200 : 400).json(out);
  });

  // =========================================================================
  // 4. SUPER ADMIN API KEY POOL, QUOTA & CHANNEL ALLOCATION
  // =========================================================================
  router.get('/admin/api-keys', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const courierName = typeof req.query['courierName'] === 'string' ? req.query['courierName'] : undefined;
    res.json({ keys: listMaskedApiKeys(courierName) });
  });

  router.post('/admin/api-keys', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const rawKey = typeof req.body?.keyValue === 'string' ? req.body.keyValue.trim() : '';
    if (!rawKey || rawKey.length < 6) {
      res.status(400).json({ error: 'Valid API key value is required.' });
      return;
    }
    const created = createApiKeyRecord({
      courierName: typeof req.body?.courierName === 'string' ? req.body.courierName : 'BD Courier',
      rawKey,
      tenantId: typeof req.body?.tenantId === 'string' && req.body.tenantId.trim() ? req.body.tenantId.trim() : null,
      allocationType: req.body?.allocationType === 'purchased' ? 'purchased' : 'platform',
      planReference: typeof req.body?.planReference === 'string' ? req.body.planReference : null,
      dailyLimit: Number(req.body?.dailyLimit ?? 50),
      actorEmail: superUser.email,
    });
    res.status(201).json({ key: created });
  });

  router.patch('/admin/api-keys/:id', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const updated = updateApiKeyRecord(
      String(req.params['id'] || ''),
      {
        status: ['active', 'paused', 'revoked'].includes(String(req.body?.status))
          ? req.body.status
          : undefined,
        dailyLimit: req.body?.dailyLimit !== undefined ? Number(req.body.dailyLimit) : undefined,
        tenantId: req.body?.tenantId !== undefined ? req.body.tenantId : undefined,
        allocationType:
          req.body?.allocationType === 'purchased' || req.body?.allocationType === 'platform'
            ? req.body.allocationType
            : undefined,
      },
      superUser.email,
    );
    if (!updated) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    res.json({ key: updated });
  });

  router.delete('/admin/api-keys/:id', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const revoked = updateApiKeyRecord(String(req.params['id'] || ''), { status: 'revoked' }, superUser.email);
    if (!revoked) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    res.json({ ok: true, key: revoked });
  });

  router.post('/admin/tenants/:tenantId/quota', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const tenantId = String(req.params['tenantId'] || '').trim();
    const summary = allocateTenantDailyQuota({
      tenantId,
      dailyLimit: Number(req.body?.dailyLimit ?? 30),
      allowTenantPurchasedKeys:
        typeof req.body?.allowTenantPurchasedKeys === 'boolean'
          ? req.body.allowTenantPurchasedKeys
          : undefined,
      actorEmail: superUser.email,
    });
    res.json({ quota: summary });
  });

  router.post('/admin/tenants/:tenantId/credits', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const tenantId = String(req.params['tenantId'] || '').trim();
    const resData = addTenantCreditPackage({
      tenantId,
      credits: Number(req.body?.credits ?? 100),
      planReference: typeof req.body?.planReference === 'string' ? req.body.planReference : 'CREDIT_PACK',
      expiresAt: typeof req.body?.expiresAt === 'string' ? req.body.expiresAt : null,
      actorEmail: superUser.email,
    });
    res.status(201).json(resData);
  });

  router.get('/admin/tenants/:tenantId/usage', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const tenantId = String(req.params['tenantId'] || '').trim();
    res.json(getTenantUsageReport(tenantId));
  });

  router.get('/admin/fraud-channels/:tenantId', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const tenantId = String(req.params['tenantId'] || '').trim();
    res.json(getPublicTenantChannelsAndPolicy(tenantId));
  });

  router.put('/admin/fraud-channels/:tenantId/:channel', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const tenantId = String(req.params['tenantId'] || '').trim();
    const channel = String(req.params['channel'] || '').toLowerCase() as VerificationChannelName;
    const out = superAdminUpdateChannelConfig(tenantId, channel, superUser.email, req.body || {});
    if (!out.ok) {
      res.status(400).json({ error: out.error });
      return;
    }
    res.json({ ok: true, channel: out.channel });
  });

  router.get('/admin/shared-network/:phone', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const canonical = normalizeBdPhoneCanonical(String(req.params['phone'] || ''));
    if (!isValidBdPhone(canonical)) {
      res.status(400).json({ error: 'Invalid Bangladesh phone number.' });
      return;
    }
    const phoneHash = hashSignalIdentifier('PHONE', canonical, FRAUD_HASH_SALT);
    const db = loadFraudDb();
    const edges = db.signalEdges.filter((e) => e.signalHash === phoneHash);
    const events = db.events.filter((e) => e.phoneHash === phoneHash).slice(0, 50);
    const audits = db.auditLogs.slice(0, 50);
    res.json({ phoneHash, edges, events, audits });
  });

  // Update shield rule active state for tenant
  router.patch('/fraud/rules/:ruleId', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const db = loadFraudDb();
    const rule = db.shieldRules.find((r) => r.id === req.params['ruleId'] && r.tenantId === tenantId);
    if (!rule) {
      res.status(404).json({ error: 'Rule not found.' });
      return;
    }
    if (req.body?.status === 'Active' || req.body?.status === 'Paused') {
      rule.status = req.body.status;
    }
    rule.updatedAt = new Date().toISOString();
    persistFraudDb();
    res.json({ ok: true, rule });
  });

  // Create shield rule for tenant
  router.post('/fraud/rules', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const condition = typeof req.body?.condition === 'string' ? req.body.condition.trim().slice(0, 200) : '';
    if (!name || !condition) {
      res.status(400).json({ error: 'Rule name and condition are required.' });
      return;
    }
    const rawAction = String(req.body?.action || 'review').toLowerCase();
    const action: FraudDecision =
      rawAction === 'block' ? 'block' : rawAction === 'allow' ? 'allow' : 'review';
    const rawSig = String(req.body?.signalType || '');
    const signalType: TenantShieldRuleRecord['signalType'] =
      rawSig === 'Device / Browser' || rawSig === 'Device'
        ? 'Device / Browser'
        : rawSig === 'Shared Network' || rawSig === 'Network'
          ? 'Shared Network'
          : rawSig === 'IP / VPN' || rawSig === 'IP / Network'
            ? 'IP / VPN'
            : 'Phone / Courier';

    const db = loadFraudDb();
    const rule: TenantShieldRuleRecord = {
      id: `rule_${Date.now()}`,
      tenantId,
      name,
      signalType,
      condition,
      threshold: typeof req.body?.threshold === 'string' ? req.body.threshold.slice(0, 60) : 'Custom',
      action,
      status: req.body?.status === 'Paused' ? 'Paused' : 'Active',
      triggersCount: 0,
      updatedAt: new Date().toISOString(),
    };
    db.shieldRules.unshift(rule);
    persistFraudDb();
    res.status(201).json({ ok: true, rule });
  });

  // Delete shield rule for tenant
  router.delete('/fraud/rules/:ruleId', async (req, res) => {
    const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const db = loadFraudDb();
    const before = db.shieldRules.length;
    db.shieldRules = db.shieldRules.filter(
      (r) => !(r.id === req.params['ruleId'] && r.tenantId === tenantId),
    );
    if (db.shieldRules.length === before) {
      res.status(404).json({ error: 'Rule not found.' });
      return;
    }
    persistFraudDb();
    res.json({ ok: true });
  });

  // Persist tenant fraud threshold configuration (read by runFraudCheckEngine)
  router.put('/fraud/policy', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const updated = upsertTenantThresholdPolicy(tenantId, req.body || {});
    res.json({ ok: true, policyConfig: updated });
  });

  // Store Admin Telegram Instant Alert Config
  router.put('/fraud/telegram', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const saved = upsertTenantTelegramConfig(tenantId, {
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
      botToken: typeof req.body?.botToken === 'string' ? req.body.botToken : undefined,
      chatId: typeof req.body?.chatId === 'string' ? req.body.chatId : undefined,
      notifyNewOrder: typeof req.body?.notifyNewOrder === 'boolean' ? req.body.notifyNewOrder : undefined,
      notifyIncompleteOrder:
        typeof req.body?.notifyIncompleteOrder === 'boolean' ? req.body.notifyIncompleteOrder : undefined,
      notifyBlockedFraud:
        typeof req.body?.notifyBlockedFraud === 'boolean' ? req.body.notifyBlockedFraud : undefined,
    });
    res.json({ ok: true, telegramConfig: saved });
  });

  router.post('/fraud/telegram/test', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const out = await sendTenantTelegramAlert({
      tenantId,
      kind: 'test',
      title: 'Ecomsentrix Telegram Alert Connected',
      lines: [
        `Store: ${tenantId}`,
        'Instant alerts for New Orders, Incomplete Checkouts & Blocked Fraud are active.',
      ],
    });
    res.status(out.ok ? 200 : 400).json(out);
  });

  // Optional store-owned 3rd-party courier token (strictly isolated to tenantId)
  router.post('/fraud/tenant-keys', async (req, res) => {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const rawKey = typeof req.body?.keyValue === 'string' ? req.body.keyValue.trim() : '';
    if (rawKey.length < 6) {
      res.status(400).json({ error: 'Valid third-party API token required.' });
      return;
    }
    const created = createApiKeyRecord({
      courierName: 'Steadfast Packzy',
      rawKey,
      tenantId,
      allocationType: 'purchased',
      planReference: 'TENANT_BYOK',
      dailyLimit: Math.max(10, Math.min(10_000, Number(req.body?.dailyLimit ?? 250))),
      actorEmail: actor.email,
    });
    res.status(201).json({ ok: true, key: created });
  });

  router.delete('/fraud/tenant-keys/:id', async (req, res) => {
    const tenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor || !tenantId || !(await actor.authorizeTenant(tenantId))) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const db = loadFraudDb();
    const target = db.apiKeys.find((k) => k.id === req.params['id'] && k.tenantId === tenantId);
    if (!target) {
      res.status(404).json({ error: 'Store key not found.' });
      return;
    }
    const revoked = updateApiKeyRecord(target.id, { status: 'revoked' }, actor.email);
    res.json({ ok: true, key: revoked });
  });

  // =========================================================================
  // 5. SUPER ADMIN MAIN FRAUD HUB & GLOBAL CUSTOMER INTELLIGENCE DATABASE
  // =========================================================================
  router.get('/admin/fraud-hub/database', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const filterTenantId = typeof req.query['tenantId'] === 'string' ? req.query['tenantId'].trim() : '';
    const filterRisk = typeof req.query['riskLevel'] === 'string' ? req.query['riskLevel'].trim().toUpperCase() : '';
    const filterDecision = typeof req.query['decision'] === 'string' ? req.query['decision'].trim().toLowerCase() : '';
    const searchQ = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';

    const db = loadFraudDb();
    const tenantStatsMap = new Map<
      string,
      { tenantId: string; totalChecks: number; blockedCount: number; reviewCount: number; lastCheckAt: string }
    >();
    const profileStoresMap = new Map<string, Set<string>>();

    for (const evt of db.events) {
      let st = tenantStatsMap.get(evt.tenantId);
      if (!st) {
        st = {
          tenantId: evt.tenantId,
          totalChecks: 0,
          blockedCount: 0,
          reviewCount: 0,
          lastCheckAt: evt.createdAt,
        };
        tenantStatsMap.set(evt.tenantId, st);
      }
      st.totalChecks += 1;
      if (evt.decision === 'block') st.blockedCount += 1;
      if (evt.decision === 'review') st.reviewCount += 1;
      if (evt.createdAt > st.lastCheckAt) st.lastCheckAt = evt.createdAt;

      const set = profileStoresMap.get(evt.phoneHash) ?? new Set<string>();
      set.add(evt.tenantId);
      profileStoresMap.set(evt.phoneHash, set);
    }

    const filteredProfiles = db.profiles
      .filter((p) => {
        const storesSet = profileStoresMap.get(p.phoneHash) ?? new Set<string>();
        if (filterTenantId && !storesSet.has(filterTenantId)) return false;
        if (filterRisk && ['HIGH', 'MEDIUM', 'LOW'].includes(filterRisk) && p.riskLevel !== filterRisk) {
          return false;
        }
        const effectiveDecision = p.manualDecision ?? p.decision;
        if (filterDecision && ['allow', 'review', 'block'].includes(filterDecision) && effectiveDecision !== filterDecision) {
          return false;
        }
        if (searchQ) {
          const hit =
            p.phone.toLowerCase().includes(searchQ) ||
            p.maskedPhone.toLowerCase().includes(searchQ) ||
            p.courierSummary.some((c) => c.courier.toLowerCase().includes(searchQ));
          if (!hit) return false;
        }
        return true;
      })
      .slice(0, 120)
      .map((p) => ({
        id: p.id,
        phone: p.phone,
        maskedPhone: p.maskedPhone,
        totalOrders: p.totalOrders,
        totalDelivery: p.totalDelivery,
        totalCancel: p.totalCancel,
        successRate: p.successRate,
        riskScore: p.riskScore,
        riskLevel: p.riskLevel,
        decision: p.manualDecision ?? p.decision,
        manualDecision: p.manualDecision,
        dataStatus: p.dataStatus,
        categories: p.categories,
        reasons: p.reasons,
        courierSummary: p.courierSummary,
        lastProviders: p.lastProviders,
        storesChecked: Array.from(profileStoresMap.get(p.phoneHash) ?? []),
        lastCheckedAt: p.lastCheckedAt,
      }));

    const bdKeys = db.apiKeys.filter(
      (k) => k.courierName.toLowerCase().includes('bd courier') && k.status === 'active',
    );
    const bdCapacity = bdKeys.reduce((acc, k) => acc + k.dailyLimit, 0);
    const bdUsed = bdKeys.reduce((acc, k) => acc + k.usageCount, 0);

    const recentEvents = db.events
      .filter((e) => !filterTenantId || e.tenantId === filterTenantId)
      .slice(0, 80);

    res.json({
      stats: {
        totalProfiles: db.profiles.length,
        totalChecks: db.events.length,
        highRiskCount: db.profiles.filter((p) => p.riskLevel === 'HIGH').length,
        blockedCount: db.profiles.filter((p) => (p.manualDecision ?? p.decision) === 'block').length,
        activeBdCourierKeys: bdKeys.length,
        bdCourierCapacityToday: bdCapacity,
        bdCourierRemainingToday: Math.max(0, bdCapacity - bdUsed),
        activeStoresCount: tenantStatsMap.size,
      },
      profiles: filteredProfiles,
      events: recentEvents,
      storeBreakdown: Array.from(tenantStatsMap.values()).sort((a, b) => b.totalChecks - a.totalChecks),
    });
  });

  router.post('/admin/fraud-hub/decision', async (req, res) => {
    const superUser = await deps.verifySuperAdmin(req);
    if (!superUser) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return;
    }
    const rawDecision = String(req.body?.decision || '').toLowerCase();
    if (!['allow', 'review', 'block'].includes(rawDecision)) {
      res.status(400).json({ error: 'Decision must be allow, review, or block.' });
      return;
    }
    const out = applyManualFraudDecision({
      rawPhone: typeof req.body?.phone === 'string' ? req.body.phone : '',
      tenantId: typeof req.body?.tenantId === 'string' && req.body.tenantId.trim() ? req.body.tenantId.trim() : 'platform_hub',
      decision: rawDecision as FraudDecision,
      note: typeof req.body?.note === 'string' ? req.body.note : 'Super Admin Master Hub override',
      actorUid: superUser.email,
      isSuperAdmin: true,
    });
    res.status(out.ok ? 200 : out.statusCode).json(out);
  });

  return router;
}

