# Technical Architecture & Execution Proposal
## Multi-Tenant Bangladesh E-Commerce SaaS + ERP Platform

> **Purpose of This Document:** This is a complete engineering blueprint, architectural rationale, feature specification, and execution plan prepared for independent peer review. Another AI model or senior architect can evaluate whether this is the right technical approach, identify edge cases, or suggest improvements before coding begins.

---

## 1. Executive Summary & Product Vision

We are building a **Multi-Tenant E-Commerce SaaS + ERP Platform** tailored specifically for the **Bangladesh e-commerce ecosystem**. In Bangladesh, merchants are highly price-sensitive ("low cost, maximum practical features"), heavily reliant on **Facebook/Meta Ads** and **Cash on Delivery (COD)**, and require modern, fast, mobile-first storefronts alongside full back-office inventory/order management.

### Three Core Applications Under One Unified Architecture
1. **Super Admin Control Plane** — Platform owner panel for managing tenants (stores), subscription packages, dynamic add-on features, per-store custom feature overrides, and custom domain/DNS routing.
2. **Store Admin Panel (ERP + Operations)** — Full merchant operations dashboard inspired structurally by **Dropex** workflows (Dashboard, Overview, Orders, Products, Catalog, Inventory/Suppliers/Requisition/Stock Adjustment/Damage, Landing Page Builder, Reports, Notifications, and a modular Settings/Features Grid), redesigned in a clean, modern **ShadCN-style Enterprise UI**.
3. **Customer Storefront (Multi-Template PWA)** — High-speed, SSR-rendered, installable PWA storefronts resolved dynamically by subdomain or custom domain, offering **5–10 customizable Bangladesh-market storefront templates** (Fashion, Gadgets, Grocery, Cosmetics, Single-Product Landing Pages, etc.).

### Future Mobile App Readiness (Play Store / App Store)
All business logic and data access will be built **API-First** under versioned REST endpoints (`/api/v1/...`) with stateless token/session authentication. This ensures future **Flutter / React Native / Kotlin Android** apps for merchants or shoppers can connect directly to the exact same backend and database without rewriting server logic.

---

## 2. Recommended Tech Stack & Architectural Rationale

| Layer | Technology Choice | Why This Is the Right Choice |
| :--- | :--- | :--- |
| **Frontend Framework** | **Angular 21+ (Zoneless, Signals, Standalone Components, SSR)** | Future-proof reactive state with Signals, strict TypeScript safety, lazy-loaded route isolation per module, and Angular SSR for storefront SEO & fast initial paint on mobile networks in BD. |
| **PWA Architecture** | **Angular Service Worker + Web App Manifest** | Enables offline-resilient storefront/admin shell caching and "Add to Home Screen" installability for merchants and shoppers. |
| **UI & Design System** | **Tailwind CSS v4 + Shared ShadCN-Style Angular Component Kit** | Avoids cluttered/inconsistent legacy admin themes. A single centralized UI kit (`Button`, `Card`, `DataTable`, `Drawer`, `Modal`, `Form Controls`, `Empty/Loading States`) guarantees visual consistency across 25+ pages. |
| **Backend & API** | **Node.js + Express (`/api/v1/...`)** | Unified TypeScript across server and client, clean REST contracts for future mobile apps, easy webhook/proxy integration for external services (Fraud Checker, Couriers, Meta CAPI, Chat Desk). |
| **Database & ORM** | **PostgreSQL (Cloud SQL) + Drizzle ORM** | Relational integrity is critical for ERP modules (Orders, Order Items, Stock Adjustments, Suppliers, Purchases, Ledger/Profit calculations, Subscriptions). Type-safe queries prevent runtime schema drift. |
| **Multi-Tenancy Model** | **Shared Database, Shared Schema + Strict `tenant_id` Scoping** | Ideal for a high-volume, affordable SaaS model in BD: zero per-tenant database overhead, instant schema upgrades across all stores, unified connection pooling, and easy Super Admin analytics/overrides. |

---

## 3. Core Multi-Tenancy, Package & Feature-Gating Architecture

A major business requirement is **dynamic feature monetization** managed from Super Admin:

### A. Dynamic Feature Registry & Package Locking
- **Central Feature Registry (`features` table):** Every tool in the Store Admin Settings/Features grid (e.g., `sms_gateway`, `courier_steadfast`, `meta_pixel_isolate`, `live_fraud_checker`, `tiktok_pixel`, `epbx_autocall`, `reward_points`, `landing_page_builder`, `ip_block`, etc.) is registered as a first-class feature key with metadata (`key`, `name`, `category`, `is_active`).
- **Subscription Packages (`packages` + `package_features`):** Super Admin creates packages (e.g., *Light*, *Growth*, *Pro*) and maps which features are included (e.g., 10 out of 20 features unlocked).
- **Per-Tenant Custom Overrides (`tenant_feature_overrides`):** Super Admin can grant bonus features or restrict features for any specific store regardless of their active package.
- **Effective Feature Resolution Formula:**
  ```text
  EffectiveFeatures(tenant) = (PackageFeatures(tenant.package_id) ∪ CustomGrants(tenant)) - CustomRevokes(tenant)
  ```
- **Enforcement on Both Layers:**
  - **UI Layer:** Store Admin sees all features in the Settings/Features grid; locked features display a **Lock icon** with a clean Upgrade prompt rather than disappearing completely (driving organic upgrades).
  - **API Middleware (`requireFeature('feature_key')`):** Server-side middleware strictly rejects unauthorized API calls (`403 Feature Locked`) so client-side bypass is impossible.

### B. Custom Domain & Subdomain Resolution
- Incoming requests pass through a **Tenant Resolver Middleware** inspecting `req.hostname` (and `X-Forwarded-Host` behind Cloudflare/proxy):
  - `*.platformdomain.com` -> resolves by `subdomain`.
  - Custom domains (`merchantbrand.com`) -> resolves by verified `custom_domain` lookup (cached in memory/Redis-like TTL cache to avoid DB hit on every asset).
- Production DNS/SSL will be fronted by **Cloudflare** (Wildcard DNS + SSL for SaaS / Custom Hostnames).

---

## 4. Signature Market Differentiators (Bangladesh COD & Ads Protection)

These two features are the primary competitive moat (and the user already has external logic/services built for Fraud Checking and Desk Chat that we will integrate cleanly):

### 1. Live Fraud Checker (Pre-Confirmation COD Protection)
- **Trigger:** Inside the Storefront checkout form, as soon as the customer finishes typing an **11-digit Bangladeshi mobile number** (`01XXXXXXXXX`)—*before* clicking the Confirm Order button.
- **Workflow:**
  1. Debounced frontend request hits our backend proxy (`/api/v1/storefront/fraud-check`) with `{ tenantId, phone }` (never exposing third-party keys or scraper endpoints to the browser).
  2. Backend checks a short-lived cache (e.g., 10–15 min TTL for the same phone) or calls the user's **External Fraud Checker API** (which aggregates delivery/cancellation ratios across 2–3 BD courier networks within ~4–5 seconds).
  3. Backend evaluates the returned `success_rate` / `cancel_rate` against the store's configured threshold (e.g., block if success rate `< 60%` or total cancelled `>= X`).
  4. **Dual Enforcement:** UI immediately informs/blocks ineligible COD checkout (or forces advance partial payment if configured), AND the `/api/v1/storefront/orders` creation endpoint re-validates the fraud score server-side before committing the order.

### 2. Meta Pixel Isolate (Pixel Block + Server-Side CAPI)
- **Problem Solved:** In Bangladesh COD e-commerce, impulsive or fake users click "Order" and later cancel or reject delivery. Standard browser pixels fire `Purchase` immediately on button click, poisoning Meta Ads optimization and wasting ad budget.
- **Workflow:**
  1. **Checkout Interception:** When a customer places an order, the browser pixel is **prevented from firing `Purchase`**. Instead, depending on store configuration, either no purchase event fires or a safe upper-funnel event (e.g., `AddToCart` / `InitiateCheckout`) is sent, and an `event_id` is generated.
  2. **Pixel Isolate Hold Queue (`pixel_isolate_events` table):** The order + attribution metadata (`fbp`, `fbc`, `event_id`, `client_ip`, `user_agent`, `value`, `currency: 'BDT'`, `content_ids`) is saved in Store Admin under a dedicated **Meta Pixel Isolate** page with status `HELD`.
  3. **Verified Conversion Dispatch:** Only when the merchant confirms parcel **Delivery** (manually or via courier webhook), the merchant clicks **Approve / Fire Purchase** (or triggers auto-dispatch on `Delivered` status), and the backend sends an authentic server-side `Purchase` event directly to **Meta Conversions API (CAPI)** using the store's Pixel ID & CAPI Access Token, updating status to `SENT`.

### 3. Self-Configured Payment Gateways & External Chat Desk
- **Payment Gateways:** Store Admins configure their own merchant credentials for **bKash, Nagad, SSLCommerz**, or manual Advance Payment inside Settings. Checkout dynamically renders only the payment methods enabled and configured by that tenant.
- **In-Built Notifications + External Helpdesk/Chat:** Role-based notification inbox/bell across Super Admin & Store Admin, plus API/Webhook/Embed integration for the user's pre-built external Chat/Desk system.

---

## 5. Complete Functional Module Inventory

### Store Admin Modules (Dropex-Inspired Structure, Modernized UI)
1. **Analytics & Overview:** Dashboard, Extended Overview KPIs (Today Orders, Courier Orders, Confirmed, Pending, Cancelled + Cancel Rate, Hold, Delivered, Read/Unread, Return Orders, Low Stock, Total Orders, Total Cost/Sale Price, Expenses, Damage Amount, Net Profit, Total Income), Profit & Sales Revenue Charts (Weekly/Monthly/Yearly), Active Package Status Banner.
2. **Order & Fulfillment:** Order List, Order Status Pipeline (Pending -> Confirmed -> Hold -> Courier -> Delivered -> Cancelled -> Returned), Bulk Courier Booking, Invoice Print, Order Settings.
3. **Catalog & Inventory ERP:** Products, Categories/Catalog, Requisition, Suppliers, Purchase History, Stock Adjustment, Damage Tracking.
4. **Storefront Builder & Marketing:** Theme Selector (5–10 BD Templates), Customization, Landing Page Builder, Manage Offers/Coupons, Gallery, Blog Settings, Additional Pages, Reward Points.
5. **Customer & Security:** Customer Directory, Reviews, IP Block, Admin Control (Staff Roles & Permissions).
6. **Settings & Integrations Grid (Package-Gated):** Delivery Charge, Advance Payment, SMS, Courier, Fraud Check API, Payment Methods (bKash/Nagad/SSLCommerz), Social Login, Facebook Pixel / Meta Pixel Isolate, TikTok Pixel, GTM & Data Layer, Facebook Catalog, Google Search Console, Chat Manage, Shop Currency & Country, Domain Manage, Product/Order/Invoice Settings, ePBX Auto Call, Bizmation Sync, App Setup, Tutorials, New Release, Profile.

---

## 6. Engineering Methodology & Zero-Breakage Protocol

Large multi-tenant SaaS apps fail when built ad-hoc ("Module A works, Module B breaks Module A, or UI looks inconsistent"). To guarantee production reliability from the start:

1. **Phase 0 — Complete Visual & Functional Discovery (Before Coding):**
   - Review all core screenshots (Order Page, Dashboard, Overview, ERP pages) and Dropex page/component list.
   - Lock `ARCHITECTURE.md` and `schema.ts` before writing UI pages.
2. **Design System First:**
   - Build the unified ShadCN-style Angular UI library (`ui-button`, `ui-card`, `ui-table`, `ui-modal`, `ui-drawer`, `ui-input`, `ui-tabs`) before individual admin pages so every module shares identical spacing, typography, accessibility, and light/clean aesthetic.
3. **Zero-Mock Policy & Strict Tenant Middleware:**
   - Every UI screen connects directly to real PostgreSQL tables via `/api/v1/...`. Every query is scoped by `tenant_id`.
4. **Atomic Sub-Tasks + Mandatory Quality Gates:**
   - Each module is split into small atomic steps (`Schema -> API + Vitest -> Lazy-Loaded Angular UI`).
   - After **every** sub-task:
     - Run `ng build` + `ng lint` (zero type or template regressions).
     - Run `vitest` API & tenant-isolation tests.
     - Update `PROGRESS.md` immediately so if daily usage limits require switching user accounts (via Export/Import), the next model session knows the exact file, state, and next step without searching blindly.
     - Verify visually in Desktop Browser (`Development App URL` in a full browser tab, not just narrow mobile preview).

---

## 7. Phased Roadmap & Realistic Time Estimate

Because of the breadth of the ERP (~25–30 admin screens, Super Admin, 5–10 storefront templates, Fraud Checker, Meta CAPI, Notifications, and API-First REST design), rushing everything into one giant prompt degrades quality.

**Realistic Active Build Time: ~15 to 20 Hours Total** (comfortably executable within a **24–48 hour focused schedule** across iterative review rounds):

- **Phase 0: Blueprint & Screenshot Alignment (~1 hr)**
  - Review remaining screenshots (Orders, Dashboard, Overview, Dropex list) -> Finalize `ARCHITECTURE.md` & DB Schema.
- **Phase 1: Core SaaS Foundation (~3–4 hrs)**
  - PostgreSQL Schema (Drizzle), Auth & RBAC, Tenant Resolver & Feature-Gate Middleware, Shared ShadCN Angular UI Kit, Super Admin (Packages, Feature Registry, Overrides), In-built Notifications core.
- **Phase 2: Store Admin ERP & Differentiators (~6–8 hrs)**
  - Dashboard & Overview KPIs + Charts, Orders & Courier Pipeline, Products/Catalog/Suppliers/Requisition/Stock Adjustment/Damage, Settings Grid with Lock/Unlock state, Live Fraud Checker proxy & rules, Meta Pixel Isolate + CAPI dispatcher, Payment Gateway settings (bKash/Nagad/SSLCommerz), External Desk/Chat hooks.
- **Phase 3: Customer Storefront, Templates, PWA & QA (~5–6 hrs)**
  - Shared Storefront Engine, 5–10 BD Storefront Templates, Landing Page Builder rendering, Checkout (Fraud Check + Pixel Isolate), PWA Service Worker/Manifest, Custom Domain testing, full E2E verification.

---

## 8. Peer Review Questions (For Second Opinion Evaluation)

If you are reviewing this proposal as a second AI model or architect, please critique:
1. **Multi-Tenancy Choice:** Is Shared DB + Shared Schema with strict `tenant_id` middleware + Drizzle ORM the optimal choice over schema-per-tenant for a BD SaaS targeting thousands of budget-conscious merchants?
2. **Meta Pixel Isolate Edge Cases:** What deduplication (`event_id`), attribution window (7-day click / 28-day view), or CAPI retry/dead-letter queue mechanisms should we add so held COD conversions still attribute reliably in Meta Ads Manager?
3. **Live Fraud Checker UX & Resilience:** How should checkout gracefully handle the 4–5 second external courier scraping latency (e.g., optimistic pre-fetch on 11th digit + inline verification state + fallback policy if an external courier scraper times out)?
4. **Storefront Template Architecture:** What is the cleanest way in Angular 21 SSR to support 5–10 visually distinct storefront templates while keeping cart, checkout, fraud check, and pixel isolation 100% DRY?
5. **AI Studio / Multi-Session Workflow:** Given daily rate limits and account transfers, is the Atomic Sub-Task + `PROGRESS.md` + API-First modular structure sufficient to prevent regressions across sessions?
