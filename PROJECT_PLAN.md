# Multi-Tenant BD E-Commerce SaaS & ERP — Master Project Plan (Draft)

> **Status:** Discovery & Pre-Build Planning (Screenshots & Dropex/Sellicom Reference Review in Progress)
> **Target Stack:** Angular 21+ (Zoneless, Signals, SSR, Full PWA), `@angular/cdk`, Tailwind CSS v4 (Unified ShadCN-inspired Enterprise UI), Express / Node.js REST API (`/api/v1/...`), PostgreSQL (Cloud SQL + Drizzle ORM) with strict `tenantScoped` repository isolation & AES-256 encrypted secrets.

---

## 1. Vision & Architectural Goals

- **Market Focus:** Bangladesh E-Commerce SaaS multi-tenant platform supporting high-conversion local workflows (Cash on Delivery, local courier workflows, BDT `৳`, local payment gateways).
- **Four Core Surfaces Under One Unified Brand Niche:**
  1. **Public SaaS Marketing Landing Page & Onboarding:** Platform home/marketing site (similar to Workdor/Shopify SaaS landing), live Pricing Packages (auto-synced from Super Admin), merchant store signup/provisioning, and CMS control from Super Admin.
  2. **Super Admin Control Plane (Custom-Designed):** No external reference needed—controls will be engineered directly around everything Store Admin & Storefront require: Tenant lifecycle, Subscription Packages, Dynamic Add-on/Feature Registry, Per-Package Feature Gating (lock/unlock), Custom Per-Tenant Feature Overrides, Custom Domain & DNS mapping controls, and Public Landing Page CMS.
  3. **Store Admin Panel:** Full ERP + E-Commerce operations (structurally aligned with **Sellicom / Dropex** workflows and user screenshots, redesigned in the same unified ShadCN/Enterprise SaaS brand niche).
  4. **Customer Storefront (PWA):** Tenant-resolved storefronts (custom domain / subdomain) powered by **1 DRY Storefront Engine** + customizable Bangladeshi store templates (V1: 2 high-converting templates; V2: expand to 5–10 templates).
- **Unified Brand Consistency:** Public SaaS Landing, Super Admin, and Store Admin will share one cohesive design system (typography, surface hierarchy, palette, component primitives via `@angular/cdk` + Tailwind v4) so the entire product feels like one polished SaaS brand.
- **Mobile App / Play Store Readiness:** All backend operations follow an **API-First REST architecture (`/api/v1/...`)** with token-based authentication so future React Native / Flutter / Android apps can connect directly to the same backend.
- **Phased V1-First Delivery:**
  - **V1 (Launch-Ready Core):** Multi-tenant core, Public SaaS Landing + Signup, Super Admin (Packages, Feature Gating, Overrides, Landing CMS), Store Admin Core (Dashboard, Overview, Products/Categories, Orders Pipeline, Live Fraud Checker Proxy, Meta Pixel Isolate + CAPI Outbox, AES-256 Payment/Credential Settings, Notifications), **2 BD Storefront Templates**, and safe PWA caching (bypassing `/api/v1/*` and dynamic checkout).
  - **V2 (Post-Launch Expansion):** Suppliers, Requisition, Stock Adjustment, Damage, Landing Page Builder, remaining templates (up to 10), ePBX, Bizmation.

---

## 2. Signature Differentiator Features

1. **Live Fraud Checker (COD Protection):**
   - Triggered automatically when a customer enters their 11-digit Bangladeshi phone number in the checkout order form (before clicking Confirm).
   - Queries external Fraud Checker API / courier delivery history (~4–5s response) and evaluates against the store's configured cancellation/success percentage threshold to allow or live-block fraudulent orders.
   - Integrates with the user's existing external Fraud Checker service endpoint.
2. **Meta Pixel Isolate (Pixel Block + Conversions API):**
   - Prevents fake/unconfirmed COD clicks from firing premature `Purchase` events to Meta Ads.
   - Holds the order event in a dedicated **Meta Pixel Isolate** queue in Store Admin (optionally sending a safe non-purchase event like `AddToCart` at checkout).
   - Fires the real `Purchase` event via **Meta Conversions API (CAPI)** only when the merchant marks the order as **Delivered**.
3. **Payment & Courier Self-Configuration:**
   - Store Admins configure their own credentials/keys for **bKash, Nagad, SSLCommerz**, SMS gateways, and local couriers inside Settings.
4. **In-Built Notifications & External Desk/Chat:**
   - Role-based real-time notification system across Super Admin & Store Admin.
   - Integration hooks (API/Webhook/Embed) for the user's pre-built external Helpdesk/Chat system.
5. **Dynamic Custom Font Engine (English + Bangla, Role-Scoped):**
   - Zero font lock-in: Includes user's licensed **Li Ador Noirrit**, curated presets (*Plus Jakarta Sans*, *DM Sans*, *Anek Bangla*, *Hind Siliguri*, *Noto Sans Bengali*), and custom `.woff2` font uploads with `unicode-range` pairing, `font-display: swap`, and CORS headers (`Access-Control-Allow-Origin: *`) for Safari/custom-domain safety.
   - **Super Admin Exclusive Control:** Only Super Admin can manage/change global English & Bangla fonts for the Platform Landing Page, Super Admin Panel, and Store Admin Panel UI.
   - **Store Admin Control:** Each Store Admin can independently configure or upload custom English & Bangla fonts (heading/body) for their own **Customer Storefront**.
6. **Modular "Plug & Play" Storefront Theme Builder (WoodMart / OS 2.0 Style):**
   - Instead of rigid locked templates, Storefront uses a **JSON-driven Section Composer** (`theme_config` per tenant) powered by 1 shared DRY Cart/Checkout/Fraud/Pixel engine.
   - **Composable Section Slots:** Store Admins pick & mix **Header**, **Hero/Slider**, **Category Style**, **Product Card/Grid**, and **Footer** variants, plus full content customization (images, headings, CTA button labels & links, colors, typography).
   - **Super Admin Block Registry:** Super Admin can register/enable new Header, Slider, Category, and Footer block styles over time (and optionally gate premium blocks per package), which automatically appear in Store Admin's Custom Theme Builder.
   - **Phased Variant Rollout:** V1 ships the full Section Composer engine + 3–4 variants per slot (Headers, Sliders, Categories, Footers) + live customization; V2 expands to 10+ variants per slot as added from Super Admin.
7. **Universal Monetization, Preview-Before-Unlock & Hybrid Billing Engine:**
   - **Unified Gating Across Everything:** Every Feature/Add-on, Ready-Made Theme, and Theme Block is tagged as `Free` / `Package-Included` or `Premium (Locked)`.
   - **Discoverable & Previewable Locks:** Store Admins always see newly added premium features and themes (with a clear Lock indicator). For locked Themes/Blocks, merchants can **fully preview** the live design and contents before paying—activation is blocked until unlocked.
   - **Hybrid Payment & Auto/Manual Unlock:**
     - Clicking **Unlock / Upgrade Now** opens a streamlined checkout supporting both **Package Upgrades** and **Individual Add-on / Theme Unlocks**.
     - **Auto-Pay Mode:** When platform payment gateway (SSLCommerz / bKash / Nagad webhook) is active, successful payment automatically unlocks the subscription/item immediately.
     - **Manual Review Mode:** When paying via manual transfer/TrxID, the request enters Super Admin's **Billing & Unlock Queue (`PENDING_REVIEW`)** for 1-click verification and instant unlock + notification.
   - **Super Admin Independent Overrides:** Independent of packages or payments, Super Admin can manually grant or revoke any Feature, Theme, or Theme Block for any individual Store Admin (`tenant_entitlement_overrides`).
8. **Accounts, Finance & Staff ERP Readiness (V1 Foundation -> V2 Full Plug-In):**
   - **V2 Full Scope:** Complete Store Accounts & Office ERP (Supplier Ledgers, Purchase/Sales Accounting, Stock Valuation, Daily Expenses, Cash/Bank/bKash Wallets, Staff Payroll & Office Expense Tracking—aligned with user's existing Node.js/React Accounts codebase).
   - **V1 Architectural Hooks (Built From Day 1):**
     - Orders and Order Items snapshot immutable `unit_cost_price`, `unit_sale_price`, `delivery_fee`, and `discount` at order creation so historical P&L and accounting remain accurate even if product prices change later.
     - Stock movements (`SALE`, `CANCEL_RESTORE`, `RETURN_RESTORE`, `MANUAL_ADJUST`) emit structured ledger-ready event records.
     - Multi-staff RBAC (`Owner`, `Manager`, `Order Handler`, `Accountant`) and a reserved feature-gated **Accounts** module slot are included in V1 so V2 Accounts plugs straight in without database refactoring.

---

## 3. Store Admin Modules Identified (From Initial Screenshots & Discussion)

### Cloned Reference Repository (`/reference` — gitignored)
- **Source Repo:** `https://github.com/arraasheed/saas_reference`
- `/reference/HYDROGEN_ARCHITECTURE_BLUEPRINT.md` — High-level Angular PWA & signal architecture benchmark
- `/reference/SELCOM_ANGULAR_MASTER_SPEC.md` — Exhaustive 62-module specification (routes, tables, forms, mobile PWA shell)
- `/reference/desktop/` (`01_dashboard.png` .. `62_notifications.png`) — 60+ Desktop reference views
- `/reference/mobile/` (`01_dashboard.png` .. `62_notifications.png`) — 60+ Mobile PWA reference views
- **Key Visual/Workflow Findings From Reference Inspection (`01_dashboard`, `02_orders_all`, `07_customization_theme`):**
  - **Orders:** `NEW ORDER` vs `OLD ORDERS • N` repeat-buyer indicator, inline WhatsApp & Call quick buttons, live inline Courier Fraud Success Rate (`68.28% (12)`) + `View Details`, status count tabs (`Unread`, `Read`, `All Data`, `Pending`, `Confirmed`, `On Hold`, `Processing`, `Shipped`, `Sent to Courier`), `Pre-Order` toggle, column visibility picker, and dense Mobile Order Cards.
  - **Dashboard:** 8 primary KPIs + expandable `See More` full financial grid, Date range filters, Profit & Sales Revenue chart (`Monthly | Last Week | Yearly`), Sales by Category chart, Recent Orders & Top Products.
  - **UI Modernization Upgrade:** Preserve 100% of Selcom's speed, density, and 5-tab mobile PWA ergonomics (`Dashboard`, `Product`, `Order List`, `Notification`, `Menu` + drawer), while upgrading away from dated gradient/purple Material cards into a crisp **ShadCN-style Enterprise Design System** (`@angular/cdk` + Tailwind v4 + Custom Font Engine).

### Initial Module Inventory
- **Core Operations:** Dashboard, Overview, Orders (All + Incomplete Carts), Products (List + Add/Variant Matrix), Catalog (Categories, Sub/Child Categories, Brands, Tags), Customer, Reviews
- **Growth & Storefront:** Theme Builder (Plug & Play Header/Slider/Category/Footer + Font Picker + Preview-Before-Unlock), Carousel, Landing Page Builder (V2), Manage Offer, Blog Settings, Gallery, Additional Pages
- **Inventory & ERP (V1 Hooks -> V2 Full):** Requisition, Suppliers, Direct Purchase, Purchase Return/History, Stock Adjustment, Damage, Reports (Daily Business Summary, Asset Valuation)
- **Settings / Add-on Feature Grid (Package-Gated + Hybrid Auto/Manual Unlock):**
  - Delivery Charge, Advance Payment, SMS, Courier, Fraud Check API, Payment Methods (bKash/Nagad/SSLCommerz)
  - Social Login, Facebook Pixel / Meta Pixel Isolate (+ CAPI Outbox), TikTok Pixel, Tag Manager & Data Layer, Facebook Catalog, Google Search Console
  - Chat Manage (External Desk bridge), Shop Currency & Country, Domain Manage, Order Setting, Product Setting, Invoice Settings
  - Reward Point, ePBX Auto Call, Bizmation Sync, IP Block, Admin Control (Multi-Staff RBAC), App Setup (PWA), Support, Tutorials, New Release, Profile, Notifications Center

---

## 4. Engineering Rules & Zero-Breakage Protocol

1. **Multi-Tenant Isolation First:** Every DB table, API endpoint, and repository query uses a mandatory `tenantScoped(tenantId)` Drizzle helper + middleware + `vitest` cross-tenant leak tests.
2. **Encrypted Secrets & CAPI Outbox:** Payment gateway credentials, SMS/Courier keys, and Meta CAPI tokens are encrypted at rest (`AES-256-GCM`); Meta `Purchase` dispatches use a DB-backed outbox/retry queue.
3. **Design System First:** Build a unified ShadCN-style Angular UI component kit (`@angular/cdk` overlays + Tailwind v4 primitives: Buttons, Cards, Data Tables, Modals, Drawers, Forms, Empty/Loading States) before building individual pages.
4. **Zero-Mock Policy & Safe PWA Caching:** No dead buttons or fake static dashboards; every module connects end-to-end to real PostgreSQL persistence and `/api/v1/*` REST APIs. `ngsw` caches static shell assets only and strictly bypasses `/api/v1/*`, checkout, and dynamic SSR HTML.
5. **Atomic Sub-Tasks & Session Transferability:**
   - Every task is broken into small atomic sub-tasks (Schema -> API + Vitest -> UI).
   - `PROGRESS.md` is updated immediately after every completed sub-task so work can resume seamlessly across user accounts/sessions without losing context.
   - Each module must pass `ng build`, `ng lint`, and `vitest` API tests before moving to the next module.

---

## 5. Pre-Build Discovery Checklist (Next Steps Before Final Plan)

- [x] Initial architecture, timeline, workflow, and differentiators aligned
- [x] Reference repository (`saas_reference`) cloned locally with 62-module spec & desktop/mobile screenshots
- [x] Core Dashboard, Orders (Desktop & Mobile), and Theme Customization screenshots audited
- [ ] **Lock Final V1 vs V2 Master Execution Roadmap (`ARCHITECTURE.md` + `schema.ts` blueprint)** -> User Sign-off -> Begin Phase 1 Build
