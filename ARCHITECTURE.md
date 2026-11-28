# System Architecture & Execution Blueprint (Locked V1 -> V2)

> **Platform:** Multi-Tenant Bangladesh E-Commerce SaaS + ERP  
> **Reference Benchmark:** `/reference/SELCOM_ANGULAR_MASTER_SPEC.md` (62 Modules) & `/reference/desktop|mobile/` (gitignored)  
> **Stack:** Angular 21+ (Zoneless, Signals, SSR, Full PWA), `@angular/cdk`, Tailwind CSS v4 (Unified ShadCN Enterprise UI), Firebase Auth & Firestore (with Hardened Security Rules), Express API Proxies (`/api/v1/...`).

---

## 1. Four Surfaces Under One Unified Brand Design System

All public and admin surfaces share one cohesive design language (`Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono` for tabular numbers, plus dynamic English & Bangla Custom Font Engine supporting licensed **Li Ador Noirrit**, *Anek Bangla*, *Hind Siliguri*, *Noto Sans Bengali*, and `.woff2` font URLs):

1. **Public SaaS Marketing Landing Page (`/`, `/pricing`, `/signup`)**
   - Workdor-inspired modern SaaS landing page synced live with Super Admin packages & CMS content.
   - Merchant self-onboarding & store provisioning (`store/:slug` + ready for custom domain).
2. **Super Admin Control Plane (`/super-admin/...` — Custom Designed)**
   - **Tenants & Domains:** Create, suspend, inspect stores, verify custom domain CNAME/A-records.
   - **Dynamic Feature & Package Engine:** Register feature keys (`live_fraud_checker`, `meta_pixel_isolate`, `custom_domain`, `sms_gateway`, `courier_sync`, `accounts_erp`, etc.), compose Subscription Packages, and configure **Per-Tenant Independent Overrides** (`PackageFeatures ∪ CustomGrants - CustomRevokes`).
   - **Theme & Plug-and-Play Block Registry:** Register Ready-Made Storefront Themes & Section Blocks (Headers, Sliders, Categories, Product Cards, Footers) with Free / Package / Premium tiers.
   - **Hybrid Billing & Unlock Queue:** Manage automated gateway unlocks + review/approve manual bKash/Nagad/Bank `TrxID` unlock requests (`PENDING_REVIEW` -> `APPROVED` + auto-notify store).
   - **Platform Global Controls:** Landing Page CMS, Platform Admin Panel English/Bangla Font Control, Global Release Changelog, Support Tickets.
3. **Store Admin Panel (`/admin/...` — Sellicom Functional Parity + Modern ShadCN UI)**
   - **Dual-Mode PWA Layout:** Desktop `260px` collapsible accordion sidebar + top utility bar (`Search`, `Tutorial`, `Support`, `Language`, `Notifications`, `Package Status`, `Profile`) + version/OTA meta card (`v1.0.47`); Mobile `< 768px` compact header + **5-tab sticky bottom navigation bar** (`Dashboard`, `Product`, `Order List`, `Notification`, `Menu` full-screen drawer).
   - **Dedicated Modern Features Hub (`/admin/settings/all-settings`):** Visually upgraded 22+ feature cards grid displaying active status, **Lock icon** for unsubscribed features, **Preview** modal, and 1-click **Unlock / Pay Now** flow.
4. **Customer Storefront (`/store/:slug/...` or resolved Hostname)**
   - **1 DRY Storefront Engine:** Shared Cart, Checkout, Live Fraud Checker, Payment Methods (`COD`, `bKash`, `Nagad`, `SSLCommerz`), and Meta Pixel Isolate hooks.
   - **Modular Plug & Play Theme Builder (WoodMart / OS 2.0 Style):** JSON-driven `themeConfig` composing selectable Header, Hero Slider, Category Grid, Product Card, and Footer blocks + custom Bangla/English storefront fonts + Preview-before-unlock for locked themes/blocks.

---

## 2. V1 vs V2 Scope Lock

### V1 (Launch-Ready Core — Build Order)
- **Phase 1: Core Infrastructure, Design System & Super Admin**
  - Firestore Schema (`firebase-blueprint.json`) + Eight-Pillar Hardened `firestore.rules` + Security TDD Suite (`firestore.rules.test.ts`).
  - Firebase Auth (Google Sign-In) + Multi-Staff RBAC (`SUPER_ADMIN`, `OWNER`, `MANAGER`, `ORDER_HANDLER`, `ACCOUNTANT`).
  - Shared ShadCN Angular UI Kit (`@angular/cdk` overlays, DataTable, StatCard, Modal, Drawer, Toast, Skeletons) + Dynamic Custom Font Engine.
  - Public SaaS Landing Page + Store Signup + Super Admin Control Plane (Tenants, Packages, Feature Registry, Overrides, Theme/Block Registry, Billing Review Queue, Landing CMS, Platform Fonts).
- **Phase 2: Store Admin Core + BD Differentiators**
  - **Dashboard & Overview** (`/admin/dashboard`): 8 primary KPIs + `See More` expanded financial grid, Date filters, Sales/Profit charts, Recent Orders, Top Products.
  - **Orders Core & Incomplete Carts** (`/admin/orders`, `/admin/orders/incomplete`): Status tabs (`Unread`, `Read`, `All`, `Pending`, `Confirmed`, `Processing`, `Shipped`, `Sent to Courier`, `Delivered`, `Cancelled`, `Hold`, `Return`), `NEW ORDER` / `OLD ORDERS • N` repeat indicator, inline WhatsApp/Call, inline Fraud Success Rate + Details modal, Pre-Order toggle, Courier booking & sync, Invoice print, CSV export.
  - **Products & Catalog** (`/admin/products`, `/admin/products/add`, `/admin/catalog`): Variants matrix (Size/Color/SKU/Stock), inline stock edit, low-stock alerts, cost/sale price tracking (snapshot on orders for V2 Accounts).
  - **Settings & Features Hub** (`/admin/settings/all-settings`): Package-gated Feature Grid + Lock/Unlock payment flow + Delivery Charge, Courier (Steadfast/Pathao/RedX), Payment Methods (bKash/Nagad/SSLCommerz in isolated `private/secrets` doc), Advance Payment Rules, Fraud Check API, Facebook Pixel / **Meta Pixel Isolate (+ CAPI Outbox Queue)**, SMS, Chat Manage (External Desk hook), Custom Domain, Currency, Order/Product/Invoice Settings, Notifications Center, Support & Profile.
- **Phase 3: Plug & Play Storefront, PWA & QA**
  - Shared Storefront Engine + **3–4 Plug & Play variants per slot** (Headers, Sliders, Categories, Product Cards, Footers) + **2 complete Ready-Made Themes** + Theme Customizer (`Preview-Before-Unlock`).
  - Checkout with **Live Fraud Checker** (11-digit phone pre-check via Express proxy `/api/v1/storefront/fraud-check`) & **Meta Pixel Isolate** (`HELD` -> `Delivered` -> Express CAPI proxy `/api/v1/pixel/dispatch`).
  - Safe PWA (`@angular/service-worker` caching static shell only; bypassing `/api/v1/*`, checkout, and dynamic tenant SSR HTML) + `PWAInstallButton` + offline banner.

### V2 (Post-Launch Expansion — Prepared via V1 Hooks)
- Full Accounts & Office ERP (Suppliers, Direct Purchase, Purchase Return/History, Requisition, Stock Adjustment, Damage Inventory, Asset Valuation, Daily Expense & Staff Payroll — plugging into V1's immutable order cost/sale snapshots & `stockMovements` ledger).
- Landing Page Builder (Customizable & Fixed single-product pages), Blog, Gallery, Additional Pages, Reward Points, ePBX Auto Call, Bizmation Sync, Tutorials, New Release Changelog, and expanding Theme/Block library to 10+ variants per slot.

---

## 3. Core Firestore Collection Architecture (`firebase-blueprint.json`)

1. **Platform & Tenancy:** `admins/{uid}`, `platformSettings/{docId}`, `packages/{packageId}`, `features/{featureKey}`, `tenants/{tenantId}`, `tenants/{tenantId}/private/secrets` (PII & API secret isolation), `tenants/{tenantId}/members/{uid}`, `subscriptionRequests/{requestId}`, `supportTickets/{ticketId}`.
2. **Theme & Font Engine:** `customFonts/{fontId}`, `themeTemplates/{themeId}`, `themeBlocks/{blockId}`.
3. **Catalog & ERP Hooks:** `tenants/{tenantId}/categories/{categoryId}`, `tenants/{tenantId}/products/{productId}`, `tenants/{tenantId}/stockMovements/{movementId}`.
4. **Orders, CRM, Fraud & Pixel Outbox:** `tenants/{tenantId}/customers/{customerId}`, `tenants/{tenantId}/orders/{orderId}`, `tenants/{tenantId}/incompleteOrders/{incompleteId}`, `tenants/{tenantId}/pixelIsolateEvents/{eventId}`, `tenants/{tenantId}/notifications/{notificationId}`.
5. **Standalone Agent Office App:** `tenants/{tenantId}/attendanceShifts/{shiftId}`, `tenants/{tenantId}/followUps/{followUpId}` (strictly isolated from Accounts ERP wallets & financial ledgers).

---

## 4. Security & Multi-Tenant Rules

- **Eight-Pillar Hardened `firestore.rules`:** Master Gate (`tenants/{tenantId}` + `members/{uid}`), `isValidId()`, per-entity `isValid[Entity]()` schema checks with `.hasAll()` / `.hasOnly()` and string `.size()`, `affectedKeys().hasOnly()` action-based updates, PII split collection (`private/secrets`), O(1) `allow list` guards (`resource.data.ownerUid == request.auth.uid`), and ESLint security rules audit.
- **API Proxy Boundary (`/api/v1/...`):** Server-side Express handles external HTTP calls (BD Courier Fraud Check lookup, Meta Conversions API outbound dispatch, and health check) so merchant API keys are never called cross-origin from untrusted public clients and future Play Store mobile apps have a clean REST surface.
- **Session Handoff:** Every atomic sub-task updates `PROGRESS.md` and `ARCHITECTURE.md` and commits cleanly to local Git.
