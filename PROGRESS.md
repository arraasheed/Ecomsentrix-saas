# Ecomsentrix — Unified Master Build Plan & Progress Tracker

> **Brand / Domain:** **Ecomsentrix** (`ahmedbijoybd@gmail.com`)  
> **Hand-off & Priority Rule:** Everything lives in **this one single sequential Master List**. Whenever a new polish item, fix, or feature idea comes up, it is slotted cleanly into its matching Phase below (`[x]` Done, `[~]` In Progress, `[ ]` Pending) — **never split into competing lists and never drop earlier requirements.**

---

## Live Status Snapshot (For Session Handoff)
- **Known Open Bugs:** None (resolved `Sync Default Catalog` Firestore `createdAt` permission error, Store Admin Mobile Accordion Drawer bug, and added Super Admin Mobile 5-Tab Footer Bar & Drawer).
- **Currently Active Item (`Next Up`):** **Phase 7.1 — 7.3** (Separate Standalone Module — Agent Office Attendance & Follow-Up App).

---

## Phase 0: Discovery & Architecture Lock
- [x] **0.1** Captured 4-Surface Architecture (Public SaaS Landing, Super Admin, Store Admin, DRY Storefront PWA), Live Fraud Checker, Meta Pixel Isolate + CAPI Outbox, Dynamic Bangla/English Fonts, WoodMart Plug & Play Theme Builder, Hybrid Auto/Manual Billing, Play Store API Readiness.
- [x] **0.2** Audited Sellicom / Dropex 62-module specification & desktop/mobile screenshots (`ARCHITECTURE.md` & `PROJECT_PLAN.md`).

## Phase 1: Core Infrastructure, Security Rules & Super Admin
- [x] **1.1** Firebase Provisioning, `firebase-blueprint.json`, Eight-Pillar `firestore.rules` + Security TDD (`firestore.rules.test.ts`, ESLint Verified & Deployed).
- [x] **1.2** Shared Angular 21 Zoneless Design System (`@angular/cdk` + Tailwind v4) + Custom EN/BN Font Engine (`Li Ador Noirrit` `.woff2` & presets).
- [x] **1.3** Public SaaS Landing Page (`/`, `/pricing`, `/signup`) + Super Admin Control Plane (`/super-admin`: Tenants, Packages, Dynamic Feature Registry, Per-Tenant Overrides, Theme/Block Registry, Hybrid Billing Approval Queue, CMS & Platform Fonts).

## Phase 2: Store Admin Core & Bangladesh Differentiators
- [x] **2.1** Dashboard Overview (`/admin/dashboard`): 8 KPIs + `See More` Financials, Date Filters, Order Volume Mix, Top Catalog Items, Recent Orders.
- [x] **2.2** Orders & Incomplete Carts (`/admin/orders`, `/admin/orders/incomplete`): Status tabs, `NEW ORDER` / `OLD ORDERS • N`, inline WhatsApp/Call, inline Fraud Rate + Details Modal, Courier booking/sync, Invoice print, CSV export.
- [x] **2.3** Products & Catalog (`/admin/products`, `/admin/products/add`, `/admin/catalog`): Variant matrix, inline stock edit, cost/sale price snapshotting, Categories.
- [x] **2.4** Settings & Features Hub (`/admin/settings/all-settings`): Package-gated 24+ module grid with Lock / Live Preview / 1-Click Unlock + Delivery Charge, Courier, Fraud API Proxy (`/api/v1/storefront/fraud-check`), Meta Pixel Isolate + CAPI Outbox (`/api/v1/pixel/dispatch`), Payment Gateways (`private/secrets`), SMS, Chat Manage, Domain, Notifications, Support & Profile.

## Phase 3: Storefront DRY Engine, Theme Builder & PWA
- [x] **3.1** Shared Storefront Engine (`/store/:slug`: Cart, 1-page COD Checkout, Live Fraud Check, Pixel Isolate) + Plug & Play Theme Studio (Header/Slider/Category/Card/Footer blocks + Preview-Before-Unlock) + Safe PWA (`ngsw`).

## Phase 4: Brand Consolidation (**Ecomsentrix**) & Accounts / Inventory ERP
- [x] **4.1** Platform Rebrand to **Ecomsentrix** + Accounts & Wallets Ledger (`Cash`/`Bank`/`bKash`/`Nagad`, Double-Sided Cashbook, Operating Expenses/P&L, CSV Export).
- [x] **4.2** Suppliers & Purchases ERP (Supplier Directory, Due Settlement, Direct Stock Purchase, Purchase History/Returns, Restock Requisitions).
- [x] **4.3** Inventory Adjustments, Damage Inventory Write-Offs & Asset Valuation Report (Cost vs Retail).
- [x] **4.4** Staff RBAC (`/admin/staff`) + Optional Office Management Module Route Hook (`/admin/staff/office-management`).

## Phase 5: Marketing Stack, Shell Ergonomics & Polish *(Active Phase)*
- [x] **5.1** Campaign Landing Page Builder (`/admin/landing-pages`) + Public Single-Product Funnel (`/store/:slug/lp/:lpSlug` with Hero, Video, Benefits, BD Fraud Check, COD Checkout & Pixel Isolate).
- [x] **5.2** Offers & Promo Coupons (`/admin/marketing/offers` & `/admin/settings/manage-offer`) validated live at Storefront Cart Checkout (`PERCENT` / `FLAT`, min order, max cap).
- [x] **5.3** Dedicated Settings Integrations (`tiktok-pixel`, `google-tag-manager` GA4 `dataLayer`, `facebook-catalog` live `/api/v1/catalog/:slug/feed.csv`, `google-console`, `social-login`).
- [x] **5.4** Shell Ergonomics & Bugfixes:
  - Header layout-shift fix (`scrollbar-gutter: stable`) & Desktop Collapsible Sidebar (`260px` <-> `76px`)
  - OTA `"Update available"` modal synced to Super Admin `adminVersion` & PWA `SwUpdate`
  - Fixed `Sync Default Catalog` Firestore permissions on existing `packages` & `customFonts` (immutable `createdAt` preserved)
  - Fixed Store Admin Mobile Navigation (5-Tab Bottom Footer + Header Hamburger Trigger + Collapsible Accordion Submenus in Mobile Drawer)
  - Added Super Admin Mobile 5-Tab Bottom Footer (`Overview`, `Stores`, `Packages`, `Billing`, `Menu`) + Mobile Drawer
- [x] **5.5** Admin & Storefront Bilingual (`EN / বাংলা`) + UI Card/Table Polish:
  - [x] **5.5.1** Core `AdminI18nService` + `বাং / EN` Header Toggle + Store Admin Shell / Mobile Footer / Drawer / Super Admin / Dashboard Overview / Settings & Features Hub translated & card-polished
  - [x] **5.5.2** Extend `EN / বাংলা` translation + clean table/card visual polish to remaining Store Admin pages (`Orders`, `Incomplete Orders`, `Products & Catalog`, `Landing Pages`, `Offers`, `Theme Studio`, `Accounts & Inventory ERP`)
  - [x] **5.5.3** Visual polish pass on **Storefront Templates & Theme Builder Blocks** (`Dhaka Minimal Editorial`, `Boutique Express COD`, all 16 slot blocks, Quick-View PDP modal & mobile checkout drawer)
- [x] **5.6** **Store Admin Dashboard A-to-Z Overview & Analytics Upgrade** (24 responsive KPI cards — 6 visible on mobile / 10 on desktop with `See More / See Less` toggle including Live Fraud Detection, Meta Pixel Isolate, Inventory Cost/Retail Valuation, Damage, Expenses, Net Profit & Supplier Due — plus interactive `Profit & Sales Revenue` bar chart & `Sales by Category` donut chart)
- [x] **5.7** **Ecomsentrix Royal & Tangerine Brand Theme Engine, Bubble Buttons & Silk Mesh KPI Cards (`83e27b4` Restored + Merged):** Dynamic `primaryColor` (`#032679`) & `accentColor` (`#f37700`) synced via Firestore `PlatformSettings`, `BRAND_COLOR_PRESETS`, `BtnBubbles` curved gradient CTAs, `.metric-card` silk/mesh wave cards, collapsible Lokzon sidebar sections, `Geist`/`Manrope` font presets, and dual Super Admin access (`shopnohinbalokbd@gmail.com` & `ahmedbijoybd@gmail.com`).
- [x] **5.8** **Button Radius (`8px`), Configurable Soft Button Effects, Direct 1-Click OTA Card & Dual-Panel Floating Edge Sidebar Toggle:** Harmonized `.custom-curved-btn` corner radius to `8px`, softened bubble transparency, added Super Admin `Brand & Colors` enable/disable toggle + 4 animation styles (`RISING_BUBBLES`, `SOFT_SPARKLE`, `SHIMMER_SWEEP`, `GENTLE_DRIFT`) synced via Firestore `PlatformSettings`, redesigned Store Admin bottom OTA card with smooth pulsing dot & direct instant `Update Now` (no popup) -> green `Panel up to date` state, and added centered collapsed logo + floating vertical-border expand toggle to both Store Admin and Super Admin sidebars.

## Phase 6: Content, Trust & Security Modules *(Active Phase)*
- [x] **6.1** Blogs, Media Gallery & Storefront Policy Pages (`/about`, `/return-policy`, `/terms`, `/privacy-policy`, `/blog`) with Store Admin Content CMS, Firestore security rules & blueprint sync, and live Storefront footer wiring
- [x] **6.2** Customer Product Reviews & Ratings Moderation Queue + Storefront Star Ratings
- [x] **6.3** Fraud IP & Device Blocker + Automated Order Shield Rules
- [x] **6.4** Store Admin Video Tutorials Library & Release Changelog Viewer
- [ ] **6.5** *(Planned / Approved)* **Store Admin Orders Section Upgrade & Parity Polish:** Remove redundant top `All Orders / Incomplete Carts` switcher (sync routes cleanly), add `RETURN` filter tab & hide legacy `SHIPPED` in UI dropdown, fix `Pixel Held / Sent / Suppressed` badge to reflect live Pixel Isolate state (hidden when disabled), display order date/time (`createdAt`), add Order Details & Safe Edit Modal (address/discount/note anytime; items/qty synced safely with stock ledger), Bulk Checkboxes (Bulk Status + Bulk Invoice Print + Batch Courier), Date Filter, Admin Call Notes, Incomplete Order `Contacted / Recovered` + pre-filled `Convert to Order` + `+ Create Order` + `Advance / TrxID` verification, and full Mobile Card parity (`Call`, `WhatsApp`, `Book Parcel`, cancelled/return lock).
- [ ] **6.6** *(Planned / Approved)* **Live AI Order Confirmation Voice Call Agent (`ai_call_agent`):**
  - **Super Admin Control & Monetization:** Register `ai_call_agent` in Feature Hub as subscription add-on + prepaid Call Minute Packs (per-minute BDT rate e.g. ৳0.60–৳0.70/min via Bangladesh IPTSP SIP Trunk + Gemini Multimodal Live Audio-to-Audio bridge), central SIP Trunk / gateway settings, and global call usage ledger.
  - **Store Admin Workspace:** Subscription unlock + prepaid minute wallet with auto-deduction, natural Bangla/English persona & script customization, smart auto-call trigger rules (All COD orders vs High/Medium Fraud Risk only), live in-browser **Test Call Simulator**, and per-order call status (`Confirmed / Hold / Cancelled`), duration, audio playback & Bangla transcript inside Orders.
  - **End-to-End Automation Hooks:** Live AI function calling updates order status (`CONFIRMED` / `HOLD` / `CANCELLED`), automatically triggers Inventory Stock deduction/restoration & Meta Pixel Isolate CAPI release/suppression.
  - **Phase-2 Live Telecom:** Plug-and-play Bangladesh IPTSP SIP Trunk (Brilliant / AmberIT / Agni / MetroNet / BTCL) via `.env` / Super Admin config for live mobile calls.

## Phase 7: Separate Standalone Module — Agent Office Attendance & Follow-Up App *(Pending)*
- [ ] **7.1** Daily Agent Shift Punch-In / Punch-Out & Monthly Working-Hour Salary Ledger (`/admin/staff/office-management`)
- [ ] **7.2** Live Multi-Store Stock Checker Workspace for Call Agents
- [ ] **7.3** 5-Day Future Customer Call-Back & Re-Order Reminder Desk

## Phase 8: Future Scale & Play Store Readiness *(Pending V2+)*
- [ ] **8.1** Customer Loyalty Reward Points, ePBX Auto-Call Webhook & Bizmation ERP Sync
- [ ] **8.2** Android / Play Store Mobile App Wrapper using existing `/api/v1/*` REST Endpoints


