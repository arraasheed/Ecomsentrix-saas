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
  loadFraudDb,
  persistFraudDb,
} from './db';
import { applyManualFraudDecision, runFraudCheckEngine } from './fraud-engine';
import {
  hashSignalIdentifier,
  isValidBdPhone,
  normalizeBdPhoneCanonical,
} from './risk-signals';
import type { FraudDecision, VerificationChannelName } from './types';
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

export function extractClientIpHash(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : Array.isArray(forwarded)
        ? String(forwarded[0] || '').trim()
        : req.ip || '127.0.0.1';
  const cleanIp = rawIp.replace(/^::ffff:/, '').trim() || '127.0.0.1';
  return hashSignalIdentifier('IP', cleanIp, FRAUD_HASH_SALT);
}

export function createFraudApiRouter(deps: FraudRouterDeps): express.Router {
  const router = express.Router();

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
    const ipHash = extractClientIpHash(req);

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

    res.json({
      events: tenantEvents,
      rules,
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

  return router;
}
