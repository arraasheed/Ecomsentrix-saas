# BD Courier Fraud Checker — 4-Source Real-Time Scraping Engine (Handoff & Prompt for Gemini)

> **Purpose of this document:** This file extracts **only** the working 4-source backend courier scraping engine from our production `Ai Fraud Checker` (`src/courierEngine.js`), explains how each source works (including the **API-key-free auto-resetting Pixahunt BD Courier scraper**), and provides a ready-to-use **Master Prompt** for **Google AI Studio (Gemini)** so it can upgrade your new SaaS Live Fraud Checker to match this exact scraping accuracy within a **5–7 second max** real-time SLA.

---

## PART 1: Copy-Paste Prompt for Google AI Studio (Gemini)

Copy everything inside the quote/code block below and paste it into Google AI Studio along with this `.md` file (or paste this entire `.md` file as context):

```text
You are upgrading the backend courier fraud-checking engine of our SaaS Live Fraud Checker.
Currently, our SaaS fraud checker (built earlier) fails to properly scrape all 4 Bangladeshi courier data sources and is too slow.

Attached/below is the exact, battle-tested 4-source scraping engine from our working production tool (`src/courierEngine.js`). Study it carefully and port/adapt ONLY the scraping, aggregation, and real-time execution logic into our SaaS backend.

### What You Must Implement & Preserve:
1. **All 4 Direct HTTP/API Sources (NO Puppeteer/Headless Browser!):**
   - **Source 1 — EliteMart (`fetchEliteMartApi`):** Direct `POST` to `https://elitemart.com.bd/fraud-check-2/lookup` with `{ phone }`.
   - **Source 2 — FraudChecker.link (`fetchFraudCheckerApi`):** Direct `POST` to `https://fraudchecker.link/api/free-check.php` with `{ phone, website_url_hp: '' }` and required `Origin` / `Referer` headers.
   - **Source 3 — Pixahunt Auto-Resetting Guest Session (`spawnPixahuntGuestSession` + `fetchPixahuntApi`):**
     - **CRITICAL:** Pixahunt pulls from the **exact same upstream source as BD Courier** and allows **10 free checks per guest account**, meaning **NO BD Courier API key is required**.
     - How it works: It fetches `GET https://www.pixahunt.com/register` to grab initial cookies + `_token` CSRF, auto-registers a random guest user via `POST https://www.pixahunt.com/register`, loads `GET https://www.pixahunt.com/tools/courier-fraud-checker` to extract the `<meta name="csrf-token">`, and caches `{ csrf, cookies, fetchedAt }` in memory.
     - It then queries `POST https://www.pixahunt.com/tools/courier-fraud-checker/check` with `{ phone }`, `X-CSRF-TOKEN`, and `Cookie`.
     - **Auto-Reset:** Whenever Pixahunt returns HTTP `419` (session/CSRF expired) or `429` (10-check limit reached), it immediately calls `spawnPixahuntGuestSession()` to create a fresh guest session and retries the check automatically.
   - **Source 4 — BD Courier Official API (`fetchBdCourierApi`):** Optional pool-based `POST` to `https://api.bdcourier.com/courier-check` with `Bearer` token and an in-memory cooldown (`bdCourierExhaustedUntil`) on 401/429 so exhausted keys never slow down requests.

2. **Aggregation & Normalization Logic:**
   - Normalize BD phone numbers to 11-digit `01XXXXXXXXX` format (strip non-digits, strip leading `880`, ensure leading `0`).
   - Run all active sources **in parallel** using `Promise.allSettled(...)`.
   - Map courier names canonically (`Steadfast`, `Pathao`, `RedX`, `CarryBee`, `Paperfly`, `ParcelDex`, etc.).
   - Use the **Maximum-per-courier merge rule**: when multiple sources report the same courier, keep the record with the highest `orders` count (`r.orders > courierMap[name].orders`) so incomplete caches never overwrite fuller data.

3. **Real-Time Performance Target (Strict 5–7 Seconds Max Total):**
   - **Never run sources sequentially.** Always use `Promise.allSettled` with strict per-request timeouts (`3500ms–4500ms` max per source).
   - **Use HTTP Keep-Alive** (`new https.Agent({ keepAlive: true })`) on `axios` to avoid repeated TLS handshake overhead (~300–500ms saved per request).
   - **Pre-warm & Proactive Reset for Pixahunt:** Warm up `spawnPixahuntGuestSession()` on server startup (and optionally track a `checkCount` in memory so after 9 checks or on `419`/`429`, a fresh session is spawned asynchronously without blocking the user).
   - **Global Hard Deadline (`Promise.race`):** Wrap the parallel batch in a `6000ms` (6-second) deadline fallback if any single source hangs, returning whatever sources have already resolved.
   - **Frontend Auto-Start:** In our Live Fraud Checker UI, auto-trigger the check (with a 300ms debounce + `AbortController` to cancel stale requests) as soon as a valid 11-digit BD number (`/^01[3-9]\d{8}$/`) is entered or pasted.

Please inspect our current SaaS fraud checker code and replace its scraping/fetching layer with this clean, modular, 5–7s real-time implementation.
```

---

## PART 2: How the 4-Source Architecture Works (Technical Overview)

Instead of slow Puppeteer browser scraping (which takes 15–30+ seconds), this engine uses **direct HTTP `POST` requests via `axios`** executed **concurrently** with `Promise.allSettled`:

| # | Source | Endpoint | Auth / Session Mechanism | Timeout |
|---|--------|----------|--------------------------|---------|
| 1 | **EliteMart** | `POST https://elitemart.com.bd/fraud-check-2/lookup` | None (JSON `{ phone }`) | `5000ms` |
| 2 | **FraudChecker.link** | `POST https://fraudchecker.link/api/free-check.php` | None (JSON `{ phone, website_url_hp: '' }` + `Origin`/`Referer` headers) | `5000ms` |
| 3 | **Pixahunt (BD Courier Mirror)** | `POST https://www.pixahunt.com/tools/courier-fraud-checker/check` | **Auto-spawning guest session** (registers random user, extracts CSRF + cookies, auto-resets on `419`/`429` after 10 free checks) | `5000ms` (check) / `6000ms` (register) |
| 4 | **BD Courier Official API** | `POST https://api.bdcourier.com/courier-check` | Optional `Bearer <key>` from DB pool with 1-hour cooldown on `401`/`429` | `4500ms` |

### Why 5–7 Seconds Real-Time Is Achievable
1. **Parallel Execution (`Promise.allSettled`)**: All 3–4 HTTP calls fire at `t = 0ms`. Total wait time equals the slowest responding source (typically **1.5s–4.0s**), not the sum of all 4.
2. **Failure Isolation**: If one site is down or times out at `4500ms`, the other 2–3 sources still return their data cleanly.
3. **Recommended Enhancements for SaaS Production** (not yet in the raw snippet below, add these in the SaaS):
   - Pass a shared `httpsAgent = new https.Agent({ keepAlive: true })` to `axios` instances.
   - Call `spawnPixahuntGuestSession()` once on server boot so the very first user check doesn't wait for registration.
   - Add a `Promise.race` 6-second hard cap around the scraper batch if strict 5–7s SLA is required even under network stalls.
   - Cache positive results (`totalOrders > 0`) in your SaaS DB/Redis for e.g. 6–24 hours for instant `<50ms` repeat lookups.

---

## PART 3: Exact Working Production Code (`src/courierEngine.js`)

Below is the exact backend scraping & aggregation code from `C:\laragon\www\Ai Fraud Checker\src\courierEngine.js` (dependencies: `axios`, plus your DB helper for optional BD Courier API keys and caching).

```javascript
const axios = require('axios');

// ============================================================================
// 1. BD COURIER OFFICIAL API (OPTIONAL - WITH AUTO-COOLDOWN FALLBACK)
// ============================================================================
let bdCourierExhaustedUntil = 0; // In-memory cooldown timestamp

/**
 * Calls BD Courier official check API.
 * Replace `getActiveApiKey`, `incrementApiKeyUsage`, and `markKeyExhausted`
 * with your SaaS database/key-pool functions (or skip if using only free sources).
 */
async function fetchBdCourierApi(phone, getActiveApiKey, incrementApiKeyUsage, markKeyExhausted) {
    if (Date.now() < bdCourierExhaustedUntil) {
        return { success: false, data: [] };
    }

    const keyObj = getActiveApiKey ? await getActiveApiKey('BD Courier') : null;
    if (!keyObj) {
        return { success: false, data: [] };
    }

    try {
        const response = await axios.post(
            'https://api.bdcourier.com/courier-check',
            { phone: phone },
            {
                headers: {
                    'Authorization': `Bearer ${keyObj.key_value}`,
                    'Content-Type': 'application/json'
                },
                timeout: 4500
            }
        );

        if (incrementApiKeyUsage) await incrementApiKeyUsage(keyObj.id);

        const rows = [];
        if (response.data && response.data.status === 'success') {
            const apiData = response.data.data;
            if (apiData) {
                for (const [key, stat] of Object.entries(apiData)) {
                    if (key === 'summary') continue;
                    rows.push({
                        courier: stat.name || key,
                        orders: parseInt(stat.total_parcel) || 0,
                        delivery: parseInt(stat.success_parcel) || 0,
                        cancel: parseInt(stat.cancelled_parcel) || 0,
                        rate: stat.success_ratio ? parseFloat(stat.success_ratio) : 0
                    });
                }
            }
        }
        return { success: true, data: rows };
    } catch (err) {
        const status = err.response?.status;
        const msg = err.response?.data?.message || err.message;
        if (status === 429 || status === 401 || (typeof msg === 'string' && msg.includes('limit'))) {
            console.log('[CourierEngine] BD Courier key exhausted or disabled. Auto-switching to 3-source scraping mode.');
            if (markKeyExhausted) await markKeyExhausted(keyObj.id);
            bdCourierExhaustedUntil = Date.now() + 60 * 60 * 1000; // 1-hour memory cooldown
        }
        return { success: false, data: [] };
    }
}

// ============================================================================
// 2. ELITEMART REAL-TIME API
// ============================================================================
async function fetchEliteMartApi(phone) {
    try {
        const response = await axios.post(
            'https://elitemart.com.bd/fraud-check-2/lookup',
            { phone: phone },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                },
                timeout: 5000
            }
        );
        if (response.data && response.data.success && response.data.data && Array.isArray(response.data.data.couriers)) {
            const rows = [];
            response.data.data.couriers.forEach(c => {
                const orders = parseInt(c.orders) || 0;
                const delivery = parseInt(c.delivered) || 0;
                const cancel = parseInt(c.cancelled) || 0;
                if (orders > 0 || delivery > 0 || cancel > 0) {
                    rows.push({
                        courier: c.courier_name || 'Other',
                        orders,
                        delivery,
                        cancel
                    });
                }
            });
            return { success: true, data: rows };
        }
        return { success: false, data: [] };
    } catch (e) {
        return { success: false, data: [] };
    }
}

// ============================================================================
// 3. FRAUDCHECKER.LINK REAL-TIME API
// ============================================================================
async function fetchFraudCheckerApi(phone) {
    try {
        const response = await axios.post(
            'https://fraudchecker.link/api/free-check.php',
            { phone: phone, website_url_hp: '' },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Origin': 'https://fraudchecker.link',
                    'Referer': 'https://fraudchecker.link/free-fraud-checker-bd/'
                },
                timeout: 5000
            }
        );
        if (response.data && response.data.success && response.data.data && Array.isArray(response.data.data.couriers)) {
            const rows = [];
            response.data.data.couriers.forEach(c => {
                const orders = parseInt(c.orders) || 0;
                const delivery = parseInt(c.delivered) || 0;
                const cancel = parseInt(c.cancelled) || 0;
                if (orders > 0 || delivery > 0 || cancel > 0) {
                    rows.push({
                        courier: c.name || 'Other',
                        orders,
                        delivery,
                        cancel
                    });
                }
            });
            return { success: true, data: rows };
        }
        return { success: false, data: [] };
    } catch (e) {
        return { success: false, data: [] };
    }
}

// ============================================================================
// 4. PIXAHUNT AUTO-RESETTING UNLIMITED GUEST SESSION (BD COURIER SOURCE)
//    - Gives 10 free checks per guest session, then auto-resets on 419/429
//    - No API key required!
// ============================================================================
function mergeCookies(existingCookies, newCookieHeaders) {
    const map = {};
    if (existingCookies) {
        existingCookies.split(';').forEach(c => {
            const [k, ...v] = c.trim().split('=');
            if (k) map[k] = v.join('=');
        });
    }
    if (newCookieHeaders) {
        newCookieHeaders.forEach(c => {
            const part = c.split(';')[0];
            const [k, ...v] = part.trim().split('=');
            if (k) map[k] = v.join('=');
        });
    }
    return Object.entries(map).map(([k, v]) => `${k}=${v}`).join('; ');
}

let pixahuntSession = {
    csrf: null,
    cookies: '',
    fetchedAt: 0,
    isUnlimited: false
};

/**
 * Automatically spawns a fresh unlimited guest session in the background
 * without requiring any manual user interaction or credentials.
 */
async function spawnPixahuntGuestSession() {
    try {
        const pageRes = await axios.get('https://www.pixahunt.com/register', {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            timeout: 6000
        });
        let cookies = mergeCookies('', pageRes.headers['set-cookie']);
        const tokenMatch = pageRes.data.match(/name=["']_token["']\s+value=["']([^"']+)["']/i);
        const csrf = tokenMatch ? tokenMatch[1] : null;

        if (!csrf) return false;

        const rand = Math.random().toString(36).substring(2, 9);
        const username = 'usr_' + rand;
        const email = `usr_${rand}@tempmail.org`;
        const pwd = 'Pass#' + rand;

        const bodyParams = new URLSearchParams();
        bodyParams.append('_token', csrf);
        bodyParams.append('auth_type', 'email');
        bodyParams.append('username', username);
        bodyParams.append('fullname', 'Auto Visitor');
        bodyParams.append('email', email);
        bodyParams.append('password', pwd);
        bodyParams.append('password_confirmation', pwd);

        const regRes = await axios.post('https://www.pixahunt.com/register', bodyParams.toString(), {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Cookie': cookies,
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Origin': 'https://www.pixahunt.com',
                'Referer': 'https://www.pixahunt.com/register'
            },
            maxRedirects: 0,
            validateStatus: s => s >= 200 && s < 400,
            timeout: 6000
        });

        cookies = mergeCookies(cookies, regRes.headers['set-cookie']);

        const toolRes = await axios.get('https://www.pixahunt.com/tools/courier-fraud-checker', {
            headers: {
                'Cookie': cookies,
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 6000
        });
        cookies = mergeCookies(cookies, toolRes.headers['set-cookie']);

        const csrf2Match = toolRes.data.match(/meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i);
        const csrf2 = csrf2Match ? csrf2Match[1] : null;

        if (csrf2) {
            pixahuntSession = {
                csrf: csrf2,
                cookies: cookies,
                fetchedAt: Date.now(),
                isUnlimited: true
            };
            return true;
        }
        return false;
    } catch (e) {
        return false;
    }
}

/**
 * Calls Pixahunt real-time check API with auto-resetting unlimited guest sessions.
 */
async function fetchPixahuntApi(phone) {
    try {
        const now = Date.now();
        // Refresh session if missing or older than 2 hours
        if (!pixahuntSession.isUnlimited || !pixahuntSession.csrf || (now - pixahuntSession.fetchedAt) > 2 * 60 * 60 * 1000) {
            await spawnPixahuntGuestSession();
        }

        if (!pixahuntSession.csrf) return { success: false, data: [] };

        let apiRes = null;
        try {
            apiRes = await axios.post(
                'https://www.pixahunt.com/tools/courier-fraud-checker/check',
                { phone: phone },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'X-CSRF-TOKEN': pixahuntSession.csrf,
                        'Cookie': pixahuntSession.cookies,
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Origin': 'https://www.pixahunt.com',
                        'Referer': 'https://www.pixahunt.com/tools/courier-fraud-checker'
                    },
                    timeout: 5000
                }
            );
        } catch (postErr) {
            // If session expired (419) or 10-check limit reached (429), auto-respawn immediately and retry
            if (postErr.response?.status === 419 || postErr.response?.status === 429) {
                await spawnPixahuntGuestSession();
                if (pixahuntSession.csrf) {
                    apiRes = await axios.post(
                        'https://www.pixahunt.com/tools/courier-fraud-checker/check',
                        { phone: phone },
                        {
                            headers: {
                                'Content-Type': 'application/json',
                                'Accept': 'application/json',
                                'X-CSRF-TOKEN': pixahuntSession.csrf,
                                'Cookie': pixahuntSession.cookies,
                                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                                'Origin': 'https://www.pixahunt.com',
                                'Referer': 'https://www.pixahunt.com/tools/courier-fraud-checker'
                            },
                            timeout: 5000
                        }
                    );
                }
            }
        }

        if (apiRes && apiRes.data && apiRes.data.success && apiRes.data.couriers) {
            const rows = [];
            for (const [slug, c] of Object.entries(apiRes.data.couriers)) {
                const orders = parseInt(c.parcels) || 0;
                const delivery = parseInt(c.delivered) || 0;
                const cancel = parseInt(c.cancelled) || parseInt(c.returned) || 0;
                if (orders > 0 || delivery > 0 || cancel > 0) {
                    rows.push({
                        courier: c.name || slug,
                        orders,
                        delivery,
                        cancel
                    });
                }
            }
            return { success: true, data: rows };
        }
        return { success: false, data: [] };
    } catch (e) {
        return { success: false, data: [] };
    }
}

// ============================================================================
// 5. PARALLEL AGGREGATION & MAXIMUM-PER-COURIER MERGE
// ============================================================================
const STANDARD_COURIERS = [
    { name: 'Steadfast', defaultStatus: 'ডাটা নেই' },
    { name: 'Pathao', defaultStatus: 'ডাটা নেই' },
    { name: 'RedX', defaultStatus: 'ডাটা নেই' },
    { name: 'CarryBee', defaultStatus: 'ডাটা নেই' },
    { name: 'Paperfly', defaultStatus: 'ডাটা নেই' },
    { name: 'ParcelDex', defaultStatus: 'ডাটা নেই' }
];

function normalizeBDPhone(phone) {
    const cleanPhone = phone.toString().replace(/[^0-9]/g, '');
    let formattedPhone = cleanPhone;
    if (formattedPhone.startsWith('880')) formattedPhone = formattedPhone.substring(2);
    if (!formattedPhone.startsWith('0')) formattedPhone = '0' + formattedPhone;
    return formattedPhone;
}

async function checkCustomerFraud(phone, options = {}) {
    const formattedPhone = normalizeBDPhone(phone);

    const tasks = [
        fetchEliteMartApi(formattedPhone),
        fetchPixahuntApi(formattedPhone),
        fetchFraudCheckerApi(formattedPhone)
    ];

    // Optionally include BD Courier Official API if an active key pool is provided
    if (options.getActiveApiKey && Date.now() >= bdCourierExhaustedUntil) {
        tasks.push(
            fetchBdCourierApi(
                formattedPhone,
                options.getActiveApiKey,
                options.incrementApiKeyUsage,
                options.markKeyExhausted
            )
        );
    }

    // Execute all sources concurrently
    const results = await Promise.allSettled(tasks);

    const rawRows = [];
    results.forEach(res => {
        if (res.status === 'fulfilled' && res.value?.data && Array.isArray(res.value.data)) {
            rawRows.push(...res.value.data);
        }
    });

    // Combine courier data with Maximum-per-courier logic
    const courierMap = {};
    rawRows.forEach(r => {
        const name = (r.courier || '').toLowerCase();
        let canonicalName = r.courier;
        if (name.includes('steadfast')) canonicalName = 'Steadfast';
        else if (name.includes('pathao')) canonicalName = 'Pathao';
        else if (name.includes('redx')) canonicalName = 'RedX';
        else if (name.includes('carrybee')) canonicalName = 'CarryBee';
        else if (name.includes('paperfly')) canonicalName = 'Paperfly';
        else if (name.includes('parceldex')) canonicalName = 'ParcelDex';

        if (!courierMap[canonicalName] || r.orders > courierMap[canonicalName].orders) {
            courierMap[canonicalName] = {
                orders: r.orders,
                delivery: r.delivery,
                cancel: r.cancel
            };
        }
    });

    // Build standard breakdown & totals
    let totalOrders = 0;
    let totalDelivery = 0;
    let totalCancel = 0;

    const breakdownTable = STANDARD_COURIERS.map(c => {
        const found = courierMap[c.name];
        if (found && found.orders > 0) {
            totalOrders += found.orders;
            totalDelivery += found.delivery;
            totalCancel += found.cancel;
            const rate = ((found.delivery / found.orders) * 100).toFixed(2);
            return {
                courier: c.name,
                status: 'ভেরিফায়েড',
                orders: found.orders,
                delivery: found.delivery,
                cancel: found.cancel,
                rate: `${rate}%`
            };
        }
        return {
            courier: c.name,
            status: c.defaultStatus,
            orders: 0,
            delivery: 0,
            cancel: 0,
            rate: '—'
        };
    });

    for (const [name, stats] of Object.entries(courierMap)) {
        if (!STANDARD_COURIERS.some(sc => sc.name === name)) {
            totalOrders += stats.orders;
            totalDelivery += stats.delivery;
            totalCancel += stats.cancel;
            const rate = stats.orders > 0 ? ((stats.delivery / stats.orders) * 100).toFixed(2) : '0.00';
            breakdownTable.push({
                courier: name,
                status: 'সক্রিয়',
                orders: stats.orders,
                delivery: stats.delivery,
                cancel: stats.cancel,
                rate: `${rate}%`
            });
        }
    }

    const overallRate = totalOrders > 0 ? Math.round((totalDelivery / totalOrders) * 100) : 0;

    return {
        phone: formattedPhone,
        totalOrders,
        totalDelivery,
        totalCancel,
        successRate: `${overallRate}%`,
        successRateNumber: overallRate,
        courierBreakdown: breakdownTable
    };
}

module.exports = {
    checkCustomerFraud,
    fetchEliteMartApi,
    fetchFraudCheckerApi,
    fetchPixahuntApi,
    fetchBdCourierApi,
    spawnPixahuntGuestSession,
    normalizeBDPhone
};
```
