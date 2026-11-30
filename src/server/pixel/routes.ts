import express from 'express';
import type { ResolvedFraudActor } from '../fraud/routes';
import { extractRawClientIp } from '../fraud/routes';
import {
  dispatchPixelEventById,
  getMaskedPixelSettings,
  getTenantPixelSettings,
  handleOrderLifecycleMilestone,
  listTenantPixelEvents,
  recordOrderPixelEvent,
  startPixelRetryScheduler,
  toggleTenantPixelIsolation,
  upsertTenantPixelSettings,
} from './engine';
import { MetaCapiError, sendMetaPurchase } from './meta-client';
import type { DelayCapiMilestone } from './types';

export interface PixelRouterDeps {
  resolveAuthenticatedActor: (req: express.Request) => Promise<ResolvedFraudActor | null>;
}

function cleanId(raw: unknown, maxLen = 128): string {
  return typeof raw === 'string' ? raw.replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, maxLen) : '';
}

export function createPixelApiRouter(deps: PixelRouterDeps): express.Router {
  const router = express.Router();
  startPixelRetryScheduler();

  async function requireAuthorizedTenant(
    req: express.Request,
    res: express.Response,
    tenantIdRaw: unknown,
  ): Promise<{ actor: ResolvedFraudActor; tenantId: string } | null> {
    const actor = await deps.resolveAuthenticatedActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return null;
    }
    const tenantId = cleanId(tenantIdRaw);
    if (!tenantId) {
      res.status(400).json({ error: 'Valid tenantId is required.' });
      return null;
    }
    const allowed = await actor.authorizeTenant(tenantId);
    if (!allowed) {
      res.status(403).json({ error: 'Cross-tenant Pixel Isolate access denied.' });
      return null;
    }
    return { actor, tenantId };
  }

  // 1. Get masked Pixel & CAPI settings (NEVER returns raw accessToken)
  router.get('/pixel/settings', async (req, res) => {
    const ctx = await requireAuthorizedTenant(req, res, req.query['tenantId']);
    if (!ctx) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ settings: getMaskedPixelSettings(ctx.tenantId) });
  });

  // 2. Save Pixel & CAPI settings (Write-only encrypted token storage)
  router.post('/pixel/settings', async (req, res) => {
    const ctx = await requireAuthorizedTenant(req, res, req.body?.tenantId);
    if (!ctx) return;

    const pixelId = typeof req.body?.pixelId === 'string' ? req.body.pixelId.trim() : undefined;
    if (pixelId && !/^\d{5,32}$/.test(pixelId)) {
      res.status(400).json({ error: 'Meta Pixel ID must be numeric (5-32 digits).' });
      return;
    }
    const rawMilestone = req.body?.delayCapiUntil;
    const delayCapiUntil: DelayCapiMilestone | undefined =
      rawMilestone === 'delivery_confirm' || rawMilestone === 'order_confirm'
        ? rawMilestone
        : undefined;

    const saved = upsertTenantPixelSettings({
      tenantId: ctx.tenantId,
      pixelId,
      accessToken: typeof req.body?.accessToken === 'string' ? req.body.accessToken : undefined,
      clearAccessToken: req.body?.clearAccessToken === true,
      testEventCode:
        typeof req.body?.testEventCode === 'string' ? req.body.testEventCode : undefined,
      isolationEnabled:
        typeof req.body?.isolationEnabled === 'boolean' ? req.body.isolationEnabled : undefined,
      delayCapiUntil,
    });

    res.json({ status: 'saved', settings: saved });
  });

  // 3. Master On/Off Isolation Toggle
  router.post('/pixel/toggle', async (req, res) => {
    const ctx = await requireAuthorizedTenant(req, res, req.body?.tenantId);
    if (!ctx) return;
    const explicit =
      typeof req.body?.isolationEnabled === 'boolean' ? req.body.isolationEnabled : undefined;
    const settings = toggleTenantPixelIsolation(ctx.tenantId, explicit);
    res.json({ status: 'ok', isolationEnabled: settings.isolationEnabled, settings });
  });

  // 4. Live Meta Test Event Verifier (uses vaulted encrypted token or newly supplied test token)
  router.post('/pixel/test-event', async (req, res) => {
    const ctx = await requireAuthorizedTenant(req, res, req.body?.tenantId);
    if (!ctx) return;

    const existing = getTenantPixelSettings(ctx.tenantId);
    const pixelId = String(req.body?.pixelId || existing?.pixelId || '').trim();
    const testEventCode = String(
      req.body?.testEventCode ?? existing?.testEventCode ?? '',
    ).trim();
    const rawUnsavedToken =
      typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    const masked = getMaskedPixelSettings(ctx.tenantId);

    // Prefer vaulted token; if user supplied unsaved token, save/encrypt it first or use it safely
    let tokenToUse = '';
    if (rawUnsavedToken) {
      upsertTenantPixelSettings({
        tenantId: ctx.tenantId,
        ...(pixelId ? { pixelId } : {}),
        accessToken: rawUnsavedToken,
        ...(testEventCode ? { testEventCode } : {}),
      });
      tokenToUse = rawUnsavedToken;
    } else if (existing?.accessTokenEnc) {
      const { decryptServerSecret } = await import('../fraud/db');
      tokenToUse = decryptServerSecret(existing.accessTokenEnc);
    }

    if (!pixelId || !tokenToUse) {
      res.status(422).json({
        ok: false,
        hasAccessToken: masked.hasAccessToken,
        reason: 'Save both Meta Pixel ID and CAPI Access Token before sending a test event.',
      });
      return;
    }

    try {
      const clientIp = extractRawClientIp(req);
      const userAgent =
        typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
      const testOrderId = `TEST-${Date.now().toString().slice(-6)}`;
      const response = await sendMetaPurchase(
        {
          eventId: `meta_test:${ctx.tenantId}:${Date.now()}`,
          eventTime: new Date().toISOString(),
          eventSourceUrl: `${req.protocol}://${req.get('host')}/admin/pixel-isolate`,
          phone: '01712345678',
          customerName: 'Ecomsentrix Test Buyer',
          clientIp,
          clientUserAgent: userAgent,
          currency: 'BDT',
          orderValue: 1250,
          orderId: testOrderId,
          orderNumber: testOrderId,
        },
        {
          pixelId,
          accessToken: tokenToUse,
          testEventCode: testEventCode || 'TEST12345',
        },
      );
      res.json({
        ok: true,
        statusCode: response.status,
        eventsReceived: response.eventsReceived ?? 1,
        fbtraceId: response.fbtraceId,
        testEventCodeUsed: testEventCode || 'TEST12345',
      });
    } catch (err) {
      const metaErr =
        err instanceof MetaCapiError
          ? err
          : new MetaCapiError(err instanceof Error ? err.message : 'Test event failed', 502);
      res.status(502).json({
        ok: false,
        statusCode: metaErr.status ?? 502,
        fbtraceId: metaErr.fbtraceId,
        reason: metaErr.message,
      });
    }
  });

  // 5. List Server-Persisted Events & Metrics for Tenant
  router.get('/pixel/events', async (req, res) => {
    const ctx = await requireAuthorizedTenant(req, res, req.query['tenantId']);
    if (!ctx) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      settings: getMaskedPixelSettings(ctx.tenantId),
      ...listTenantPixelEvents(ctx.tenantId),
    });
  });

  // 6. Storefront Checkout Hold Capture (Public checkout creates held/queued event + captures server IP/UA)
  router.post('/pixel/orders/:orderId/hold', async (req, res) => {
    const tenantId = cleanId(req.body?.tenantId);
    const orderId = cleanId(req.params['orderId']);
    if (!tenantId || !orderId) {
      res.status(400).json({ error: 'Valid tenantId and orderId are required.' });
      return;
    }

    const clientIp = extractRawClientIp(req);
    const ua =
      typeof req.body?.userAgent === 'string' && req.body.userAgent.trim()
        ? req.body.userAgent.trim()
        : typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : '';

    const recorded = recordOrderPixelEvent({
      tenantId,
      orderId,
      orderNumber:
        typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.slice(0, 40) : orderId,
      value: Number(req.body?.value ?? 0),
      currency: typeof req.body?.currency === 'string' ? req.body.currency : 'BDT',
      customerEmail: typeof req.body?.email === 'string' ? req.body.email : undefined,
      customerPhone: typeof req.body?.phone === 'string' ? req.body.phone : undefined,
      customerName: typeof req.body?.customerName === 'string' ? req.body.customerName : undefined,
      fbp: typeof req.body?.fbp === 'string' ? req.body.fbp : undefined,
      fbc: typeof req.body?.fbc === 'string' ? req.body.fbc : undefined,
      clientIp,
      clientUserAgent: ua,
      eventSourceUrl:
        typeof req.body?.eventSourceUrl === 'string' ? req.body.eventSourceUrl : undefined,
      eventTime: typeof req.body?.eventTime === 'string' ? req.body.eventTime : undefined,
      pixelIdOverride: typeof req.body?.pixelId === 'string' ? req.body.pixelId : undefined,
      isolationOverride:
        typeof req.body?.isolationEnabled === 'boolean' ? req.body.isolationEnabled : undefined,
      delayCapiUntilOverride:
        req.body?.delayCapiUntil === 'delivery_confirm' || req.body?.delayCapiUntil === 'order_confirm'
          ? req.body.delayCapiUntil
          : undefined,
    });

    if (recorded.shouldDispatchImmediately) {
      void dispatchPixelEventById(tenantId, recorded.event.id).catch((e) => {
        console.error('[PixelDirectDispatch]', e);
      });
    }

    res.json({
      status: 'ok',
      isolationEnabled: recorded.event.isolationEnabled,
      browserAction: recorded.event.isolationEnabled ? 'FIRE_FAKE_HOLD_EVENT' : 'FIRE_PURCHASE',
      customEventName: 'OrderReceivedHold',
      eventId: recorded.event.eventId,
      state: recorded.event.state,
      clientIpCaptured: Boolean(clientIp),
      event: recorded.event,
    });
  });

  // 7. Authenticated Dispatch (Send Now / Auto Milestone Dispatch using server encrypted vault)
  router.post('/pixel/dispatch', async (req, res) => {
    const tenantId = cleanId(req.body?.tenantId);
    if (!tenantId) {
      res.status(400).json({ error: 'tenantId is required.' });
      return;
    }
    const ctx = await requireAuthorizedTenant(req, res, tenantId);
    if (!ctx) return;

    const orderId = cleanId(req.body?.orderId || req.body?.eventId);
    const eventOrOrderId = cleanId(req.body?.eventId || req.body?.orderId);
    if (!eventOrOrderId) {
      res.status(400).json({ error: 'eventId or orderId is required.' });
      return;
    }

    const result = await dispatchPixelEventById(ctx.tenantId, eventOrOrderId, {
      overridePixelId: typeof req.body?.pixelId === 'string' ? req.body.pixelId : undefined,
      overrideAccessToken:
        typeof req.body?.accessToken === 'string' ? req.body.accessToken : undefined,
      overrideTestEventCode:
        typeof req.body?.testEventCode === 'string' ? req.body.testEventCode : undefined,
      forceManual: true,
      seedEventIfMissing: orderId
        ? {
            orderId,
            orderNumber:
              typeof req.body?.orderNumber === 'string' ? req.body.orderNumber : orderId,
            value: Number(req.body?.value ?? 0),
            currency: typeof req.body?.currency === 'string' ? req.body.currency : 'BDT',
            customerPhone: typeof req.body?.phone === 'string' ? req.body.phone : undefined,
            customerName:
              typeof req.body?.customerName === 'string' ? req.body.customerName : undefined,
            customerEmail: typeof req.body?.email === 'string' ? req.body.email : undefined,
            fbp: typeof req.body?.fbp === 'string' ? req.body.fbp : undefined,
            fbc: typeof req.body?.fbc === 'string' ? req.body.fbc : undefined,
            clientIp:
              typeof req.body?.clientIp === 'string'
                ? req.body.clientIp
                : extractRawClientIp(req),
            clientUserAgent:
              typeof req.body?.clientUserAgent === 'string'
                ? req.body.clientUserAgent
                : typeof req.headers['user-agent'] === 'string'
                  ? req.headers['user-agent']
                  : undefined,
            eventSourceUrl:
              typeof req.body?.eventSourceUrl === 'string' ? req.body.eventSourceUrl : undefined,
            eventTime: typeof req.body?.eventTime === 'string' ? req.body.eventTime : undefined,
          }
        : undefined,
    });

    res.status(result.dispatched ? 200 : result.statusCode === 422 ? 422 : 200).json({
      dispatched: result.dispatched,
      statusCode: result.statusCode,
      fbtraceId: result.fbtraceId,
      eventsReceived: result.eventsReceived,
      metaResponse: result.reason,
      reason: result.reason,
      event: result.event,
    });
  });

  // 8. Manual Retry Endpoint
  router.post('/pixel/events/:eventId/retry', async (req, res) => {
    const ctx = await requireAuthorizedTenant(req, res, req.body?.tenantId);
    if (!ctx) return;
    const eventId = cleanId(req.params['eventId']);
    if (!eventId) {
      res.status(400).json({ error: 'Valid eventId is required.' });
      return;
    }
    const result = await dispatchPixelEventById(ctx.tenantId, eventId, { forceManual: true });
    res.json({
      dispatched: result.dispatched,
      statusCode: result.statusCode,
      fbtraceId: result.fbtraceId,
      eventsReceived: result.eventsReceived,
      reason: result.reason,
      event: result.event,
    });
  });

  // 9. Lifecycle Milestone Hook (CONFIRMED / DELIVERED / CANCELLED / RETURN)
  router.post('/pixel/orders/:orderId/milestone', async (req, res) => {
    const ctx = await requireAuthorizedTenant(req, res, req.body?.tenantId);
    if (!ctx) return;
    const orderId = cleanId(req.params['orderId']);
    const orderStatus = String(req.body?.orderStatus || '').trim().toUpperCase();
    if (!orderId || !orderStatus) {
      res.status(400).json({ error: 'orderId and orderStatus are required.' });
      return;
    }

    const outcome = await handleOrderLifecycleMilestone({
      tenantId: ctx.tenantId,
      orderId,
      orderStatus,
      seedOrder: req.body?.order
        ? {
            orderId,
            orderNumber: String(req.body.order.orderNumber || orderId),
            value: Number(req.body.order.grandTotal ?? req.body.order.value ?? 0),
            currency: 'BDT',
            customerPhone: req.body.order.customerPhone,
            customerName: req.body.order.customerName,
            fbp: req.body.order.fbp,
            fbc: req.body.order.fbc,
            eventTime: req.body.order.createdAt,
          }
        : undefined,
    });
    res.json(outcome);
  });

  return router;
}
