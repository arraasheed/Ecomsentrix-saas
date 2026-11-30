# Pixel Isolate — Complete Architecture, Prompts & Production Code Handoff

> **Purpose:** This document combines the clean Node.js core from `Pixel Isolate` with the proven production features from `ecommercego` (`FraudPixelShield`) and `SaaS-CAPI-Courier-Isolated`. It contains:
> 1. **Master Prompt for Google AI Studio (Gemini)** — Backend + Architecture integration.
> 2. **Dedicated UI Design Prompt for ChatGPT** — Strictly aligned with Claude's security & status rules.
> 3. **Complete Modular Code (Separated by File)** — Ready to drop into your Node.js / Express + PostgreSQL + Redis backend and storefront frontend.

---

## PART 1: Master Prompt for Google AI Studio (Gemini)

Copy and paste everything inside the block below into **Google AI Studio**:

```text
You are reviewing and integrating our upgraded **Meta Pixel Isolation & Delayed CAPI Dispatch Engine** into our SaaS backend.

### Core Business Flow (What This System Must Do):
1. **At Order Creation (Checkout / Thank-You Page):**
   - Capture & persist attribution data with the order: `fbp` (`_fbp` cookie), `fbc` (`_fbc` cookie or `fbclid`), `client_ip_address`, `client_user_agent`, `event_source_url`, `event_id` (`meta_purchase:{tenantId}:{orderId}`), and original `event_time`.
   - **Browser Pixel Isolation:** When Pixel Isolation is enabled for the store, **suppress the browser `Purchase` event** on the Thank-You page. Instead, fire a decoy/hold custom event:
     `fbq('trackCustom', 'OrderReceivedHold', { order_id, value, currency, pixel_status: 'held' })`.
   - Save a durable `pixel_events` record in PostgreSQL with `state = 'held'`.

2. **Automatic Trigger on Admin Confirmation / Courier Delivery:**
   - Each store has a configurable `delay_capi_until` setting: either `'order_confirm'` or `'delivery_confirm'`.
   - When an order transitions to the configured milestone (via admin approval or courier webhook), automatically transition `held -> queued` inside a DB transaction and **after commit** enqueue the CAPI dispatch job into Redis.

3. **Server-Side Meta CAPI Dispatch Worker:**
   - **7-Day Attribution Guard:** If `order.created_at` is older than 7 days, block dispatch and mark `permanent_failed` (`Blocked by 7-Day Attribution Guard`) so Meta ad optimization is not corrupted.
   - **Deterministic Idempotency:** Use `meta_purchase:{tenantId}:{orderId}` + unique DB constraint on `(tenant_id, order_id, event_name)` so double-clicks, duplicate webhooks, or retries never fire duplicate `Purchase` events.
   - **BD Phone Normalization (Critical Fix):** Normalize Bangladeshi phone numbers to **`8801XXXXXXXXX`** (with country code `880`, no `+`) before SHA-256 hashing for maximum Meta Event Match Quality (EMQ).
   - **State Machine & Retry:** `held -> queued -> sending -> sent`. On network/429/5xx errors, transition to `retryable_failed` and retry with exponential backoff `[60s, 300s, 900s, 3600s]` up to 5 attempts. On 4xx credential/payload errors, mark `permanent_failed`.
   - **Security:** Never return `meta_capi_access_token` in any API response, frontend bundle, or log. Only return status (`held`, `queued`, `sending`, `sent`, `retryable_failed`, `permanent_failed`).

Below is the complete, modular, separated code (`db-schema.sql`, `state-machine.js`, `payload.js`, `meta-client.js`, `worker.js`, `server.js`, and `pixel-isolation-browser.js`). Please analyze this architecture and integrate it cleanly with our SaaS order lifecycle and UI.
```

---

## PART 2: Separate UI Design Prompt for ChatGPT

Copy and paste this into **ChatGPT** to generate the Admin & Store Dashboard UI (Angular / Next.js / React + Tailwind):

```text
Design a clean, modern, production-grade **Meta Pixel Isolation & CAPI Dashboard UI** for an e-commerce SaaS admin panel (supporting both English and Bengali labels).

### Strict Security & Data Rules (MUST FOLLOW):
1. **NEVER display, fetch, or store raw `meta_capi_access_token` in the frontend state or API responses.** When showing token settings, use a write-only password input with placeholder `•••••••••••••••• (Configured)` and a boolean `hasAccessToken` badge.
2. **Allowed Event States Only:** Display event badges strictly using these 6 states:
   - `held` (Amber/Yellow — "Held / অর্ডার হোল্ড")
   - `queued` (Blue — "Queued / কিউতে আছে")
   - `sending` (Indigo — "Sending...")
   - `sent` (Green — "Sent / পাঠানো হয়েছে")
   - `retryable_failed` (Orange — "Retrying / রিট্রাই হচ্ছে")
   - `permanent_failed` (Red — "Failed / ব্যর্থ")
3. **Multi-Tenant Isolation:** Store owners see only their store's events and settings; Super Admin has a tenant filter dropdown.

### Required UI Sections:
1. **Top Header & Master Isolation Toggle:**
   - Title: "Meta Pixel Isolation & CAPI Guard"
   - Live **On/Off Toggle Switch** (`Pixel Isolation Active` vs `Direct Pixel Mode`).
   - Quick Settings Card: `Meta Pixel ID` input, `CAPI Access Token` (write-only masked input), `Test Event Code` (optional), and **Dispatch Milestone Selector** (`On Order Confirm` vs `On Delivery Confirm`).
2. **4 KPI Summary Cards:**
   - `Held Orders` (Orders currently blocked from firing Purchase)
   - `Verified Dispatched` (Successfully sent to Meta CAPI)
   - `Failed / Pending Retry`
   - `Estimated Ad Spend Saved` (`heldCount * 120 BDT` — fake/cancelled CPA saved)
3. **Pixel Events & Orders Table:**
   - Columns: Order ID, Customer Phone (masked/formatted), Order Value (BDT), Attribution (`fbp`/`fbc` badge), Pixel State Badge, Created At, Dispatched At, Actions (`Send Now` for `held`, `Retry` for `failed`, `View Attempts` drawer).
   - Filter tabs by state (`All`, `Held`, `Sent`, `Failed`) + Search by Order ID/Phone.
4. **Dispatch Attempts Drawer / Modal:**
   - Clicking `View Attempts` opens a slide-over showing `pixel_dispatch_attempts`: Attempt #, HTTP Status, Meta Response Summary (`events_received`, `fbtrace_id`, or error message), and Timestamp.

Output clean, responsive components using Tailwind CSS with clear dark/light contrast and accessible status badges.
```

---

## PART 3: Complete Modular Code (Separated by File)

### File 1: `src/db-schema.sql` (PostgreSQL Schema)
```sql
-- Per-tenant Pixel & CAPI Configuration
CREATE TABLE IF NOT EXISTS pixel_settings (
    tenant_id           VARCHAR(64) PRIMARY KEY,
    pixel_id            VARCHAR(64),
    access_token_enc    TEXT,                           -- Encrypt at rest; NEVER return to UI
    test_event_code     VARCHAR(64),
    isolation_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
    delay_capi_until    VARCHAR(32) NOT NULL DEFAULT 'order_confirm', -- 'order_confirm' | 'delivery_confirm'
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Durable Pixel Events Ledger
CREATE TABLE IF NOT EXISTS pixel_events (
    id                  BIGSERIAL PRIMARY KEY,
    tenant_id           VARCHAR(64) NOT NULL,
    order_id            VARCHAR(64) NOT NULL,
    event_name          VARCHAR(32) NOT NULL DEFAULT 'Purchase',
    event_id            VARCHAR(128) NOT NULL UNIQUE,   -- Deterministic: meta_purchase:{tenantId}:{orderId}
    state               VARCHAR(32) NOT NULL DEFAULT 'held',
    isolation_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
    order_value         NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency            VARCHAR(8) NOT NULL DEFAULT 'BDT',
    -- Captured Attribution & PII (captured at checkout, never from queue context)
    customer_email      VARCHAR(255),
    customer_phone      VARCHAR(32),
    customer_name       VARCHAR(128),
    fbp                 VARCHAR(255),
    fbc                 VARCHAR(255),
    client_ip           VARCHAR(64),
    client_user_agent   TEXT,
    event_source_url    TEXT,
    -- Lifecycle Timestamps & Retry Tracking
    event_time          TIMESTAMPTZ NOT NULL,           -- Original order creation time
    confirmed_at        TIMESTAMPTZ,
    sent_at             TIMESTAMPTZ,
    retry_count         INT NOT NULL DEFAULT 0,
    next_retry_at       TIMESTAMPTZ,
    last_error          TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_order_event UNIQUE (tenant_id, order_id, event_name)
);

CREATE INDEX IF NOT EXISTS idx_pixel_events_state ON pixel_events (tenant_id, state);

-- Audit Log for Every Meta CAPI HTTP Attempt
CREATE TABLE IF NOT EXISTS pixel_dispatch_attempts (
    id                  BIGSERIAL PRIMARY KEY,
    pixel_event_id      BIGINT NOT NULL REFERENCES pixel_events(id) ON DELETE CASCADE,
    attempt_number      INT NOT NULL,
    http_status         INT,
    response_summary    JSONB,
    error_message       TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### File 2: `src/state-machine.js`
```javascript
export const STATES = Object.freeze({
    HELD: 'held',
    QUEUED: 'queued',
    SENDING: 'sending',
    SENT: 'sent',
    RETRYABLE_FAILED: 'retryable_failed',
    PERMANENT_FAILED: 'permanent_failed'
});

const transitions = {
    held: ['queued'],
    queued: ['sending'],
    sending: ['sent', 'retryable_failed', 'permanent_failed'],
    retryable_failed: ['queued'],
    permanent_failed: ['queued'], // Allow manual admin retry
    sent: []
};

export function canTransition(from, to) {
    return (transitions[from] || []).includes(to);
}

export function assertTransition(from, to) {
    if (!canTransition(from, to)) {
        throw new Error(`Invalid pixel state transition: ${from} -> ${to}`);
    }
}

export const MAX_RETRIES = 5;

export function nextBackoff(attempt) {
    // 1m, 5m, 15m, 1h
    return [60_000, 300_000, 900_000, 3_600_000][Math.max(0, Math.min(attempt - 1, 3))];
}
```

---

### File 3: `src/payload.js` (Fixed `880` Phone Format + 7-Day Guard)
```javascript
import crypto from 'node:crypto';

export function normalizeEmail(value) {
    return String(value ?? '').trim().toLowerCase();
}

/**
 * Meta CAPI requires E.164 digits WITH country code (e.g. 8801712345678, no '+').
 */
export function normalizePhone(value) {
    let digits = String(value ?? '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('01') && digits.length === 11) {
        digits = `880${digits.slice(1)}`;
    } else if (digits.startsWith('1') && digits.length === 10) {
        digits = `880${digits}`;
    }
    return digits;
}

export function sha256(value) {
    return value ? crypto.createHash('sha256').update(value).digest('hex') : undefined;
}

export function eventId(tenantId, orderId) {
    return `meta_purchase:${tenantId}:${orderId}`;
}

/**
 * 7-Day Attribution Guard: Meta rejects/penalizes Purchase events older than 7 days.
 */
export function isWithinAttributionWindow(eventTime, maxDays = 7) {
    const ageMs = Date.now() - new Date(eventTime).getTime();
    return ageMs <= maxDays * 24 * 60 * 60 * 1000;
}

export function buildPurchasePayload(event) {
    const phone = normalizePhone(event.phone);
    const email = normalizeEmail(event.email);
    const firstName = String(event.firstName ?? '').trim().toLowerCase();

    return {
        data: [{
            event_name: 'Purchase',
            event_id: event.eventId,
            event_time: Math.floor(new Date(event.eventTime).getTime() / 1000),
            event_source_url: event.eventSourceUrl || undefined,
            action_source: 'website',
            user_data: {
                em: email ? [sha256(email)] : undefined,
                ph: phone ? [sha256(phone)] : undefined,
                fn: firstName ? [sha256(firstName)] : undefined,
                fbp: event.fbp || undefined,
                fbc: event.fbc || undefined,
                client_ip_address: event.clientIp || undefined,
                client_user_agent: event.clientUserAgent || undefined
            },
            custom_data: {
                currency: event.currency || 'BDT',
                value: Number(event.value || 0),
                order_id: String(event.orderId)
            }
        }]
    };
}
```

---

### File 4: `src/meta-client.js`
```javascript
import { buildPurchasePayload } from './payload.js';

export async function sendMetaPurchase(event, config, fetchImpl = fetch) {
    if (!config.pixelId || !config.accessToken) {
        const err = new Error('Meta Pixel configuration is missing');
        err.status = 400;
        throw err;
    }

    const url = `https://graph.facebook.com/${config.apiVersion || 'v21.0'}/${encodeURIComponent(config.pixelId)}/events`;
    const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            'authorization': `Bearer ${config.accessToken}`
        },
        body: JSON.stringify({
            ...buildPurchasePayload(event),
            test_event_code: config.testEventCode || undefined
        })
    });

    const body = await response.json().catch(() => ({}));
    if (response.ok) return { status: response.status, body };

    const error = new Error(body?.error?.message || `Meta CAPI HTTP ${response.status}`);
    error.status = response.status;
    error.body = body;
    throw error;
}

export function isRetryable(error) {
    return !error.status || error.status === 408 || error.status === 429 || error.status >= 500;
}
```

---

### File 5: `src/worker.js` (Redis Queue Worker + Idempotent DB Dispatch)
```javascript
import Redis from 'ioredis';
import { Pool } from 'pg';
import { STATES, MAX_RETRIES, nextBackoff } from './state-machine.js';
import { isWithinAttributionWindow } from './payload.js';
import { sendMetaPurchase, isRetryable } from './meta-client.js';

export const QUEUE_KEY = 'pixel_isolate:dispatch_queue';
export const DELAYED_ZSET_KEY = 'pixel_isolate:delayed_queue';

export function createWorker({ pgPool, redis, decryptToken }) {
    async function processEvent(pixelEventId) {
        // 1. Atomically claim event: queued -> sending
        const client = await pgPool.connect();
        let row, settings;
        try {
            await client.query('BEGIN');
            const evRes = await client.query(
                `SELECT * FROM pixel_events WHERE id = $1 FOR UPDATE`,
                [pixelEventId]
            );
            row = evRes.rows[0];
            if (!row || row.state !== STATES.QUEUED) {
                await client.query('ROLLBACK');
                return;
            }

            // 7-Day Attribution Guard
            if (!isWithinAttributionWindow(row.event_time, 7)) {
                await client.query(
                    `UPDATE pixel_events SET state = $1, last_error = $2, updated_at = NOW() WHERE id = $3`,
                    [STATES.PERMANENT_FAILED, 'Blocked by 7-Day Attribution Guard', row.id]
                );
                await client.query('COMMIT');
                return;
            }

            const setRes = await client.query(
                `SELECT * FROM pixel_settings WHERE tenant_id = $1`,
                [row.tenant_id]
            );
            settings = setRes.rows[0];

            await client.query(
                `UPDATE pixel_events SET state = $1, updated_at = NOW() WHERE id = $2`,
                [STATES.SENDING, row.id]
            );
            await client.query('COMMIT');
        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }

        // 2. External Meta HTTP call (ALWAYS outside DB transaction)
        const attemptNumber = row.retry_count + 1;
        try {
            const accessToken = decryptToken ? decryptToken(settings?.access_token_enc) : settings?.access_token_enc;
            const res = await sendMetaPurchase(
                {
                    eventId: row.event_id,
                    eventTime: row.event_time,
                    eventSourceUrl: row.event_source_url,
                    email: row.customer_email,
                    phone: row.customer_phone,
                    firstName: row.customer_name,
                    fbp: row.fbp,
                    fbc: row.fbc,
                    clientIp: row.client_ip,
                    clientUserAgent: row.client_user_agent,
                    currency: row.currency,
                    value: row.order_value,
                    orderId: row.order_id
                },
                {
                    pixelId: settings?.pixel_id,
                    accessToken,
                    testEventCode: settings?.test_event_code
                }
            );

            await pgPool.query(
                `INSERT INTO pixel_dispatch_attempts (pixel_event_id, attempt_number, http_status, response_summary)
                 VALUES ($1, $2, $3, $4)`,
                [row.id, attemptNumber, res.status, JSON.stringify(res.body)]
            );
            await pgPool.query(
                `UPDATE pixel_events SET state = $1, sent_at = NOW(), last_error = NULL, updated_at = NOW() WHERE id = $2`,
                [STATES.SENT, row.id]
            );
        } catch (err) {
            const canRetry = isRetryable(err) && attemptNumber < MAX_RETRIES;
            const nextState = canRetry ? STATES.RETRYABLE_FAILED : STATES.PERMANENT_FAILED;
            const delayMs = canRetry ? nextBackoff(attemptNumber) : null;

            await pgPool.query(
                `INSERT INTO pixel_dispatch_attempts (pixel_event_id, attempt_number, http_status, response_summary, error_message)
                 VALUES ($1, $2, $3, $4, $5)`,
                [row.id, attemptNumber, err.status || null, JSON.stringify(err.body || {}), err.message]
            );
            await pgPool.query(
                `UPDATE pixel_events
                 SET state = $1, retry_count = $2, next_retry_at = $3, last_error = $4, updated_at = NOW()
                 WHERE id = $5`,
                [
                    nextState,
                    attemptNumber,
                    delayMs ? new Date(Date.now() + delayMs) : null,
                    err.message,
                    row.id
                ]
            );

            if (canRetry) {
                await redis.zadd(DELAYED_ZSET_KEY, Date.now() + delayMs, String(row.id));
            }
        }
    }

    // Background polling loop for Redis queue + delayed retries
    async function start() {
        setInterval(async () => {
            const now = Date.now();
            const dueIds = await redis.zrangebyscore(DELAYED_ZSET_KEY, 0, now, 'LIMIT', 0, 20);
            for (const id of dueIds) {
                if (await redis.zrem(DELAYED_ZSET_KEY, id)) {
                    await pgPool.query(
                        `UPDATE pixel_events SET state = $1, updated_at = NOW() WHERE id = $2 AND state = $3`,
                        [STATES.QUEUED, id, STATES.RETRYABLE_FAILED]
                    );
                    await redis.rpush(QUEUE_KEY, id);
                }
            }
        }, 5000);

        while (true) {
            const item = await redis.blpop(QUEUE_KEY, 5);
            if (item && item[1]) {
                await processEvent(Number(item[1])).catch(e => console.error('[PixelWorker]', e));
            }
        }
    }

    return { start, processEvent };
}
```

---

### File 6: `src/server.js` (Express API + Automatic Lifecycle Hooks)
```javascript
import express from 'express';
import { z } from 'zod';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { STATES } from './state-machine.js';
import { eventId } from './payload.js';
import { createWorker, QUEUE_KEY } from './worker.js';

const app = express();
app.use(express.json());

const pgPool = new Pool({ connectionString: process.env.DATABASE_URL });
const redis = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

// Helper: Enqueue a held event after DB commit
async function enqueueTransition(tenantId, orderId, targetMilestone) {
    const setRes = await pgPool.query(`SELECT isolation_enabled, delay_capi_until FROM pixel_settings WHERE tenant_id = $1`, [tenantId]);
    const settings = setRes.rows[0];
    if (settings && settings.delay_capi_until !== targetMilestone) {
        return { queued: false, reason: `Waiting for ${settings.delay_capi_until}` };
    }

    const upd = await pgPool.query(
        `UPDATE pixel_events
         SET state = $1, confirmed_at = NOW(), updated_at = NOW()
         WHERE tenant_id = $2 AND order_id = $3 AND state = $4
         RETURNING id, state`,
        [STATES.QUEUED, tenantId, String(orderId), STATES.HELD]
    );
    if (upd.rows.length === 0) return { queued: false, reason: 'Not in held state' };

    await redis.rpush(QUEUE_KEY, String(upd.rows[0].id));
    return { queued: true, pixelEventId: upd.rows[0].id };
}

// 1. Hold order at checkout (captures attribution, returns browser hold instruction)
app.post('/v1/pixel/orders/:orderId/hold', async (req, res) => {
    const tenantId = req.headers['x-tenant-id'] || 'default';
    const orderId = String(req.params.orderId);
    const evId = eventId(tenantId, orderId);

    const setRes = await pgPool.query(`SELECT isolation_enabled, pixel_id FROM pixel_settings WHERE tenant_id = $1`, [tenantId]);
    const isolationEnabled = setRes.rows[0]?.isolation_enabled ?? true;

    const ins = await pgPool.query(
        `INSERT INTO pixel_events (
            tenant_id, order_id, event_name, event_id, state, isolation_enabled,
            order_value, currency, customer_email, customer_phone, customer_name,
            fbp, fbc, client_ip, client_user_agent, event_source_url, event_time
        ) VALUES ($1,$2,'Purchase',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
        ON CONFLICT (tenant_id, order_id, event_name) DO NOTHING
        RETURNING id, state, event_id`,
        [
            tenantId, orderId, evId, isolationEnabled ? STATES.HELD : STATES.QUEUED, isolationEnabled,
            req.body.value || 0, req.body.currency || 'BDT',
            req.body.email, req.body.phone, req.body.firstName,
            req.body.fbp, req.body.fbc, req.body.clientIp || req.ip,
            req.body.clientUserAgent || req.headers['user-agent'],
            req.body.eventSourceUrl, req.body.eventTime || new Date()
        ]
    );

    if (!isolationEnabled && ins.rows[0]) {
        await redis.rpush(QUEUE_KEY, String(ins.rows[0].id));
    }

    res.json({
        status: 'ok',
        isolationEnabled,
        browserAction: isolationEnabled ? 'FIRE_FAKE_HOLD_EVENT' : 'FIRE_PURCHASE',
        customEventName: 'OrderReceivedHold',
        eventId: evId,
        state: ins.rows[0]?.state || STATES.HELD
    });
});

// 2. Auto-trigger on Admin Order Confirmation
app.post('/v1/pixel/orders/:orderId/confirm', async (req, res) => {
    const tenantId = req.headers['x-tenant-id'] || 'default';
    const result = await enqueueTransition(tenantId, req.params.orderId, 'order_confirm');
    res.json(result);
});

// 3. Auto-trigger on Courier Delivery Confirmation
app.post('/v1/pixel/orders/:orderId/delivered', async (req, res) => {
    const tenantId = req.headers['x-tenant-id'] || 'default';
    const result = await enqueueTransition(tenantId, req.params.orderId, 'delivery_confirm');
    res.json(result);
});

// 4. Toggle Isolation On/Off
app.post('/v1/pixel/toggle', async (req, res) => {
    const tenantId = req.headers['x-tenant-id'] || 'default';
    const r = await pgPool.query(
        `INSERT INTO pixel_settings (tenant_id, isolation_enabled) VALUES ($1, TRUE)
         ON CONFLICT (tenant_id) DO UPDATE SET isolation_enabled = NOT pixel_settings.isolation_enabled, updated_at = NOW()
         RETURNING isolation_enabled`,
        [tenantId]
    );
    res.json({ isolationEnabled: r.rows[0].isolation_enabled });
});

// 5. Save Settings (Write-only token — never returned)
app.post('/v1/pixel/settings', async (req, res) => {
    const tenantId = req.headers['x-tenant-id'] || 'default';
    const { pixelId, accessToken, testEventCode, delayCapiUntil, isolationEnabled } = req.body;
    await pgPool.query(
        `INSERT INTO pixel_settings (tenant_id, pixel_id, access_token_enc, test_event_code, delay_capi_until, isolation_enabled)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (tenant_id) DO UPDATE SET
            pixel_id = COALESCE($2, pixel_settings.pixel_id),
            access_token_enc = CASE WHEN $3 IS NOT NULL AND $3 <> '' THEN $3 ELSE pixel_settings.access_token_enc END,
            test_event_code = COALESCE($4, pixel_settings.test_event_code),
            delay_capi_until = COALESCE($5, pixel_settings.delay_capi_until),
            isolation_enabled = COALESCE($6, pixel_settings.isolation_enabled),
            updated_at = NOW()`,
        [tenantId, pixelId, accessToken, testEventCode, delayCapiUntil || 'order_confirm', isolationEnabled ?? true]
    );
    res.json({ status: 'saved' });
});

// 6. List Events & Dashboard Metrics (NEVER returns access_token)
app.get('/v1/pixel/events', async (req, res) => {
    const tenantId = req.headers['x-tenant-id'] || 'default';
    const events = await pgPool.query(
        `SELECT id, order_id, event_id, state, order_value, currency, customer_phone, fbp, fbc, retry_count, last_error, event_time, confirmed_at, sent_at
         FROM pixel_events WHERE tenant_id = $1 ORDER BY id DESC LIMIT 100`,
        [tenantId]
    );
    const heldCount = events.rows.filter(e => e.state === STATES.HELD).length;
    res.json({
        metrics: {
            totalHeld: heldCount,
            totalSent: events.rows.filter(e => e.state === STATES.SENT).length,
            estimatedAdSpendSavedBdt: heldCount * 120
        },
        events: events.rows
    });
});

// 7. Manual Retry Failed Event
app.post('/v1/pixel/events/:id/retry', async (req, res) => {
    const tenantId = req.headers['x-tenant-id'] || 'default';
    const upd = await pgPool.query(
        `UPDATE pixel_events SET state = $1, updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3 AND state IN ($4, $5) RETURNING id`,
        [STATES.QUEUED, req.params.id, tenantId, STATES.RETRYABLE_FAILED, STATES.PERMANENT_FAILED]
    );
    if (!upd.rows[0]) return res.status(404).json({ error: 'Retryable event not found' });
    await redis.rpush(QUEUE_KEY, String(upd.rows[0].id));
    res.json({ status: 'requeued' });
});

app.get('/v1/pixel/health', (_req, res) => res.json({ ok: true }));

const worker = createWorker({ pgPool, redis });
worker.start().catch(err => console.error('Worker crashed:', err));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Pixel Isolate Service running on :${PORT}`));
```

---

### File 7: `frontend/pixel-isolation-browser.js` (Checkout / Thank-You Page Script)
```javascript
/**
 * Drop-in Browser Script for Storefront Thank-You / Order Success Page.
 * Suppresses browser `Purchase` when isolation is enabled and fires `OrderReceivedHold` instead.
 */
export function fireOrderPixelEvent({ pixelId, isolationEnabled, order, eventId }) {
    if (!pixelId || typeof window.fbq !== 'function') return;

    if (isolationEnabled) {
        // Fire decoy/hold custom event — DO NOT fire Purchase
        window.fbq('trackCustom', 'OrderReceivedHold', {
            order_id: String(order.orderId),
            value: Number(order.value || 0),
            currency: order.currency || 'BDT',
            pixel_status: 'held',
            payment_method: order.paymentMethod || 'cod'
        });
    } else {
        // Isolation OFF: Fire normal deduplicated Purchase
        window.fbq('track', 'Purchase', {
            value: Number(order.value || 0),
            currency: order.currency || 'BDT',
            content_ids: [String(order.orderId)],
            content_type: 'product'
        }, { eventID: eventId });
    }
}
```
