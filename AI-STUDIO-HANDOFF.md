# AI-STUDIO-HANDOFF — Ecomsentrix

> **এই ফাইলটা কী:** পুরো প্রজেক্টের A → Z ম্যাপ। নতুন AI Studio সেশন/অ্যাকাউন্টে রেপো ইমপোর্ট করার পর
> **শুধু এই একটা ফাইল পড়লেই** কোড না পড়ে পুরো সিস্টেম বোঝা যাবে (৩০–৬০ সেকেন্ড)।
>
> **কীভাবে ব্যবহার করবে:**
> 1. রেপো ইমপোর্ট করার পর `AI-STUDIO-HANDOFF.md` খোলো।
> 2. নিচের **§12 COPY-PASTE PROMPT** ব্লকটা কপি করে চ্যাটে পাঠাও।
> 3. তারপর যা করতে চাও লিখো (`continue`, `Phase 7.1 শুরু করো`, ইত্যাদি)।
>
> **গুরুত্বপূর্ণ:** এই ফাইলটাই সত্য। কোড আর এই ফাইল একমত না হলে কোড বিশ্বাস করো, তারপর এই ফাইল আপডেট করো।
> অন্য দুটো ডক (`PROGRESS.md`, `ARCHITECTURE.md`) ডিটেইল রেফারেন্স — শুধু দরকার হলে পড়ো।

---

## 1. What this product is (one paragraph)

**Ecomsentrix** — a multi-tenant e-commerce **SaaS for Bangladesh**, built as one Angular 21 app with four surfaces:
**public marketing/landing (`/`) · super-admin control plane (`/super-admin`) · merchant ERP/store admin (`/admin`) ·
customer storefront (`/store/:slug`)**. Differentiators: COD-first checkout, live BD courier **fraud check**,
**Meta Pixel Isolate** + CAPI outbox, courier booking (Steadfast/Pathao/RedX), Bangla/English i18n + font engine,
plug-and-play theme builder, and a full accounts/inventory ERP. Backend = **Firebase** (Auth + Firestore)
plus an **Express SSR server** (`src/server.ts`) exposing `/api/v1/*` proxies so merchant API keys never reach the browser.

---

## 2. Read order (do NOT read all 95 TS files)

| # | File | Why |
|---|------|-----|
| 1 | **this file** | whole-system map, state, pitfalls |
| 2 | `PROGRESS.md` | phase-by-phase checklist; **what is done / next** |
| 3 | `ARCHITECTURE.md` | locked V1/V2 scope + the eight-pillar rules design |
| 4 | `src/app/app.routes.ts` | the complete route tree (read this instead of every page) |
| 5 | `firebase-blueprint.json` | the data model |
| 6 | `PROJECT_PLAN.md` | 62-module benchmark spec (only when a feature's intent is unclear) |

Everything else: open on demand. `src/server.ts` is **3,026 lines** — never read it whole; grep the route you need.

---

## 3. Stack, size, commands

- **Angular 21** — standalone components, **zoneless**, **signals**, SSR (`@angular/ssr`), PWA service worker.
- **Tailwind CSS v4** + `@angular/cdk` / `@angular/material` (overlays only), `motion`, `qrcode`, `mammoth`.
- **Firebase JS SDK** (Auth + Firestore, named database) · **Express** SSR + REST.
- 95 TS files · ~107 files in `src/` (~9 MB) · 227 images in `public/assets/aistudio/` (~103 MB).

```bash
npm install                 # 853 packages
npm run build               # ng build  → dist/app/{browser,server}
npm run serve:ssr:app       # node dist/app/server/server.mjs   (production-ish, port from env/PORT)
npx ng serve                # dev server → http://localhost:3000  ✅ use this
```

> ⚠️ **`npm run dev` is broken on Windows** — its script contains bash-only `${DISABLE_HMR:+--live-reload=false}`
> and cmd.exe passes it literally. Always use `npx ng serve`.
> ⚠️ **`npx ng serve --allowed-hosts all` also fails** (CLI parses `all` as a project name). Set it in `angular.json` instead
> (`serve.options.allowedHosts: ["localhost","127.0.0.1"]`).

---

## 4. Firebase (production project — already live, do not recreate)

| Key | Value |
|---|---|
| Project ID | `master-pilot-bdrm3` |
| Firestore **database id** | `ai-studio-ecomsentrixsaas-d5971594-dd8d-41e3-b997-33a5152407a9` (not `(default)`) |
| Region | `asia-southeast1` |
| Web API key | `AIzaSyA_1wKdI6YCmOL7l9DmDdTdk-Her-jtJT0` |
| Auth domain | `master-pilot-bdrm3.firebaseapp.com` |
| Config file | `firebase-applet-config.json` (committed — this is why the app "just works" after import) |
| Rules | `firestore.rules` — 2,019 lines, **already deployed & verified** |
| Schema | `firebase-blueprint.json` (60 KB) |

**"Firebase carries over" — how it actually works:**
- The *config* is committed, so a freshly imported app connects to the **same live database**. No migration, no seed.
- The *Google project ownership* does **not** travel. If the new account needs the Firebase console:
  **Firebase console → ⚙ Project settings → Users and permissions → Add member** (Editor/Owner) for the new Google account.
  Not needed just to run the app.
- Firestore **security rules are the real gate** — never loosen them to make something "work".

**Auth model is dual** (this trips people up):
1. **Firebase Auth** (email/password + Google) — used by the client SDK, `request.auth` in rules.
2. **Server session** — `/api/v1/auth/*` in `src/server.ts` keeps `merchantAccountsByUid` / `activeSessionsByHash`,
   persists to `.data/` on disk, sets an httpOnly cookie. Merchant/API routes check **this**, not the Firebase token.
   → After a server restart, disk state under `.data/` is what keeps you logged in.

**Known super admins** (require `request.auth.token.email_verified == true`):
`shopnohinbalokbd@gmail.com`, `ahmedbijoybd@gmail.com`.

**`.env` is NOT in the repo** (gitignored) — copy `.env.example`. All keys are optional;
missing keys degrade gracefully (e.g. blank `RESEND_API_KEY` ⇒ email OTP falls back to on-screen `PREVIEW` mode).
**The original production secrets are masked in AI Studio and cannot be recovered.**

---

## 5. Runtime architecture

```
Browser ──Angular SSR──> Express (src/server.ts)
   │                        ├─ renders Angular per request
   │                        ├─ /api/v1/*  (auth, merchant, super-admin, storefront, fraud, pixel, SEO)
   │                        └─ proxies external APIs (courier fraud, Meta CAPI, SMS/WhatsApp)
   └──Firebase SDK──> Firestore + Auth  (named DB, rules-enforced)
```

**Important server facts**
- Tenant resolution: `/store/:slug` → `tenants` doc by slug; custom-domain support exists via host header.
- `src/server/fraud/` — the "Fraud Shield" engine (`fraud-engine.ts` 49 KB, `risk-signals.ts`,
  `verification-channels.ts`, `courier-api-manager.ts`, `routes.ts`, `db.ts`, `telegram.ts`).
  Uses a local encrypted DB (`FRAUD_KEY_ENC_SECRET`, stored under `.data/`) + provider pool; each key in `.env` auto-activates a provider.
- `src/server/pixel/` — Meta Pixel Isolate (CAPI outbox: `HELD → Delivered`).
- Route groups: `auth/*`, `merchant/stores*`, `merchant/subscription-requests`, `merchant/support-tickets`,
  `super-admin/{tenants,notifications,subscription-requests,support-tickets}`, `storefront/{fraud-check,client-fingerprint,stores/:slug/*,orders,reviews}`,
  `catalog/:slug/feed.csv`, `seo/:slug/{sitemap.xml,robots.txt}`, `pixel/dispatch`, `health`.

---

## 6. Directory map

```
src/
├─ server.ts                  # Express: SSR + all /api/v1 routes (3,026 lines — grep, don't read)
├─ server/fraud/              # Fraud Shield engine, providers, courier API manager
├─ server/pixel/              # Meta Pixel Isolate + CAPI outbox
├─ main.ts / main.server.ts   # browser / server bootstrap
├─ app/
│  ├─ app.routes.ts           # ENTIRE route tree (storefront, admin, super-admin) ← read this
│  ├─ app.config.ts           # providers, service worker (ngsw, dev-disabled)
│  ├─ core/
│  │  ├─ firebase/firebase.service.ts          # Firestore wrapper: subscribeCollection(), testConnection(), auth helpers
│  │  ├─ services/saas-store.service.ts        # 88 KB: tenants, packages, features, signup, bootstrap
│  │  ├─ services/admin-i18n.service.ts        # EN/বাংলা dictionary
│  │  ├─ services/font-engine.service.ts       # Bangla/English font presets
│  │  ├─ models/saas.models.ts                 # TS interfaces for all collections
│  │  └─ utils/                                # fraud-client-signals, formatters, guards
│  ├─ features/
│  │  ├─ landing/              # public marketing page
│  │  ├─ auth/                 # signin / signup (+ OTP)
│  │  ├─ super-admin/          # control plane (tenants, packages, billing, CMS, fonts)
│  │  ├─ store-admin/          # 39 files: dashboard, orders, products, ERP, fraud, marketing, settings…
│  │  └─ storefront/           # 15 files: theme engine, cart, COD checkout, fraud modal, policies/blog
│  └─ shared/                  # UI kit (buttons, cards, modals, tables, skeletons)
public/assets/aistudio/       # 227 project images that the code imports
```

Conventions: components are **standalone**, state via **signals**, no `NgZone`, styles by Tailwind utilities +
a few global classes in `styles.css` (`.metric-card`, `.custom-curved-btn`, `BtnBubbles`).
Brand tokens: primary `#032679`, accent `#f37700` — **runtime-configurable** via `platformSettings`.

---

## 7. Data model (top level)

`admins/{uid}` · `platformSettings/{docId}` · `packages/{id}` · `features/{key}` · `tenants/{id}`
· `tenants/{id}/private/secrets` · `tenants/{id}/members/{uid}` · `customFonts` · `themeTemplates` · `themeBlocks`
· `subscriptionRequests` · `supportTickets` · `changelogs` · `tutorials`
and per tenant: `products` · `categories` · `orders` · `incompleteOrders` · `customers` · `stockMovements`
· `pixelIsolateEvents` · `notifications` · `customerBroadcasts`.

Live values in `platformSettings/global`: `freeTrialEnabled: true`, `trialPackageId: "starter"`, `trialDays: 14`,
`adminVersion: "v1.1.0"` (drives the PWA "Update available" prompt).
**Real tenant slugs in the live DB:** `bdeshio`, `abc`, `xyz`, `tech-smart`, `tech-smart-9264`.
There is **no** `demo` tenant — but `features/landing/landing.page.ts` still links to `/store/demo` (known 404).

---

## 8. Status (as of this handoff)

**Done:** Phases 0–6 — infra + rules, super admin, store admin core, orders/incomplete carts, products,
settings hub, accounts/inventory ERP, suppliers/purchases, staff RBAC & i18n, storefront theme engine + PWA,
landing-page builder, offers/coupons, integrations (TikTok/GTM/catalog feed), content/blog/reviews/policies,
Fraud Shield, Pixel Isolate, dashboard analytics, brand theme engine, OTA/versioning.

**Next up (unfinished):**
- **Phase 7** — Agent Office Attendance & Follow-up app: `7.1` punch-in/out + monthly salary ledger
  (`/admin/staff/office-management`), `7.2` multi-store stock checker for call agents, `7.3` 5-day call-back desk.
- **Phase 8** — loyalty points, ePBX webhook, Bizmation ERP sync, Play Store wrapper over `/api/v1/*`.

**Open nits:** landing hard-codes `/store/demo`; `firebase.service.ts` uses no `persistentLocalCache` (every reload re-reads);
`tenant-admin.service.ts::bindTenantStreams()` opens ~10 live `onSnapshot` listeners at once.

---

## 9. Pitfalls that already cost hours (do not repeat)

1. **No timeout/error UI** — if the SSR server is down, pages sit on skeletons forever. "Hang" usually = server dead,
   not Firestore slow. Check `GET /api/v1/health` first.
2. **`ng serve` must be detached** — if it runs as a child of a shell that dies, the app dies silently.
3. **Windows**: no bash `${VAR:+…}`, no `&&`-style env prefixes in npm scripts.
4. **AI Studio quota** is a hard wall — a long "continue" can be killed mid-edit leaving the app unbuildable.
   Keep edits small, verify with a build after each change.
5. **`localhost` must stay in Auth → Settings → Authorized domains** (it is).
6. Firestore rules are strict by design: e.g. super-admin reads require `email_verified`. Don't bypass; fix the token.
7. Images live in `public/assets/aistudio/` and are imported by path — renaming/moving breaks the build.

---

## 10. Working agreement (for the AI)

- **This is a finished, large codebase.** Change the smallest correct thing; **never** rewrite whole files or
  "refactor while fixing". Match the surrounding style, keep Bangla strings intact (UTF-8, no mojibake).
- Every task ends with: (a) a successful `npm run build`, (b) `PROGRESS.md` updated (`[x]`/`[~]`/`[ ]`),
  (c) `ARCHITECTURE.md` updated only if the architecture changed.
- New Firestore collection/field ⇒ update **both** `firebase-blueprint.json` and `firestore.rules`, then deploy rules.
- Never commit `.env`, `.data/`, `node_modules/`, `dist/`.
- Ask before deleting files that look unused — several are lazily referenced from `app.routes.ts`.

---

## 11. Running locally (optional, for the human)

```bash
npm install
cp .env.example .env        # optional keys
npx ng serve                # http://localhost:3000
```
Routes to sanity-check: `/` · `/login` · `/signup` · `/admin` · `/super-admin` · `/store/bdeshio`.
If a page never leaves its skeleton → server is down → `GET http://localhost:3000/api/v1/health`.

---

## 12. COPY-PASTE PROMPT (start every new session with this)

```text
You are continuing an existing, nearly-finished production app: "Ecomsentrix" — a multi-tenant
Bangladesh e-commerce SaaS (Angular 21 zoneless SSR + Firebase + Express /api/v1).

Before writing any code, read these in order and treat them as the source of truth:
1. AI-STUDIO-HANDOFF.md   (whole-system map — read this completely, it is short)
2. PROGRESS.md            (phase checklist: what is done, what is next)
3. ARCHITECTURE.md        (locked scope + security-rules design)
4. src/app/app.routes.ts  (the full route tree — read instead of opening every page)

Do NOT read all 95 TS files and do NOT read src/server.ts top-to-bottom (3,026 lines; grep the route you need).

Non-negotiables:
- Keep the existing architecture, naming, and file layout. No rewrites, no "while I'm here" refactors.
- Firestore: project master-pilot-bdrm3, named DB ai-studio-ecomsentrixsaas-d5971594-dd8d-41e3-b997-33a5152407a9.
  Config is in firebase-applet-config.json. Rules are strict and already deployed — never loosen them.
- Bangla/English bilingual UI; all Bengali text must stay valid UTF-8.
- After every change: run a build, then update PROGRESS.md.
- If something hangs in preview, it is almost always the dev server, not Firestore.

Confirm in 3-5 lines that you have the state (current phase, next item, stack), then wait for my instruction.
```

---

*End of handoff. If you learn something that would have saved you 10 minutes, add it to §9.*
