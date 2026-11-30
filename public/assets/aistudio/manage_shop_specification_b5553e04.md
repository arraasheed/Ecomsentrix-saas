# SaaS Manage Shop Module — Complete Specification

> **Purpose:** This document describes the complete **Manage Shop** module (`/dashboard/shop`) across all 4 tabs (`Settings`, `Domain`, `Integrations`, `Policies`) and all Integration modals so that **Google AI Studio (Gemini)** can build an identical, production-ready Store Configuration & Integration Hub for our Multi-Tenant SaaS E-Commerce Store Admin.

---

## 1. Page Header & 4-Tab Navigation

- **Page Title:** `Manage Shop`
- **Subtitle:** `Manage your shop settings.`
- **4 Horizontal Tabs:** `Settings` | `Domain` | `Integrations` | `Policies`

---

## 2. Tab 1: `Settings` (4 Modular Cards)

### 2.1 `Store profile` (Top-Left Card, Status: `● Named`)
- **Logo Upload:** Square image (`512×512px` or larger) used in header, checkout, and order emails (`Upload logo` button).
- **Shop name:** Text input
- **Contact email:** Email input (defaults to owner email if empty)
- **Shop description:** Textarea (`0/200` character counter)
- **Phone number:** Tel input (`+880 1712-345678`)
- **Footer:** Save status (`All changes saved`) + `Save profile` button

### 2.2 `Checkout & tax` (Top-Right Card, Status: `● No tax`)
- **Phone verification:**
  - `Require phone verification` toggle switch (*"Saves instantly"* — sends 6-digit SMS OTP before guest order placement)
  - Collapsible `How phone verification works` info link
- **Tax / VAT rate:**
  - Store-wide `%` number input (empty = no tax; individual products can override)
  - `Save tax rate` button

### 2.3 `Delivery & zones` (Bottom-Left Card, Status: `● Delivery on`)
- **Delivery charge:** `Charge a delivery fee` toggle switch (turn off for free delivery) + `Manage COD ↗` link
- **Base delivery zone:** District selector (default `Dhaka`)
- **Inside Dhaka (`৳`):** Number input (default `70`)
- **Outside Dhaka (`৳`):** Number input (default `130`)
- **Custom zones (`0 zones`):** `Add zone` button — extra pricing tiers for specific districts (one zone per district), `How delivery zones work` guide, and `Save delivery settings` button.

### 2.4 `Store maintenance` (Bottom-Right Card, Status: `● Off`)
- **Maintenance mode:** `Enable maintenance mode` toggle switch (*"Saves instantly"* — takes public storefront offline while dashboard keeps working)
- **Visitor announcement:** Textarea (`0/500` counter) + `Live preview` button
- **Quick presets (4 one-click chips):**
  - `🛠️ We're performing scheduled system upgrades. Back soon!`
  - `📦 Taking a short break for inventory restock. Visit us again shortly!`
  - `✨ Reimagining our storefront with fresh new looks!`
  - `🚀 Launching our new collection soon. Stay tuned!`
- **Action:** `Save announcement` button

![Manage Shop Settings](screenshots/01_tab_settings.png)

---

## 3. Tab 2: `Domain`

### 3.1 `Store name & public URL`
- **Store name:** Text input (shown in storefront header)
- **Public store URL:** Prefix `https://` + editable slug input + suffix `.ourdomain.com` (only store owner can change slug)
- **Action:** `Save store name & URL` button

### 3.2 `Custom domain`
- **Custom Domain:** Text input (placeholder `www.yourstore.com`; recommends `www` so both root `@` A-record and `www` CNAME resolve with auto-SSL)
- **Action:** `Start verification` primary button
- **Setup Guide & Registrar Instructions (Collapsible):**
  - Tabs/pills for `cPanel / Local BD`, `Hostinger`, `Cloudflare`, `Namecheap`, `GoDaddy`, `Other`
  - Step-by-step DNS records (`A` record `@`, `CNAME` record `www`, `TXT` verification record) + `English Docs` / `বাংলা গাইড` / `Video Guide`.

![Manage Shop Domain](screenshots/02_tab_domain.png)

---

## 4. Tab 3: `Integrations`

Grouped into **4 Categories** (`Delivery`, `Marketing`, `Analytics`, `Email`), each row showing Provider Icon, Name, Description, Status Pill (`● Not connected` / `● Connected` / `Coming soon`), and `Connect` or `View URLs` button.

### 4.1 `Delivery` (Courier Partners)
1. **RedX:** `Environment` (`Production (Live)` / `Sandbox`), `API Base URL` (`https://openapi.redx.com.bd/v1.0.0-beta`), `Bearer Token` (password)
2. **Pathao (OAuth 2.0):** `Environment`, `API Base URL` (`https://api-hermes.pathao.com`), `Client ID`, `Client Secret`, `Username (Email)`, `Password`
3. **Steadfast:** `Environment`, `API Base URL` (`https://portal.packzy.com/api/v1`), `API Key`, `Secret Key`
4. **CarryBee:** `Environment`, `API Base URL` (`https://developers.carrybee.com`), `Client-ID`, `Client-Secret`, `Client-Context`

### 4.2 `Marketing`
5. **Meta Pixel & Conversions API:** `Pixel ID`, `Conversions API access token` (optional, server-side deduplication), `Test event code`, and `Product catalog feed` URL with copy button (`/facebook-feed.xml`)
6. **TikTok Pixel & Events API:** `TikTok Pixel ID`, `Events API access token` (optional), `Test event code`
7. **Google Search Console:** Automated 1-click OAuth (`Connect with Google Search Console`) + Manual verification meta-tag input + Copy `Sitemap URL` & `Robots Directive URL`
8. **SEO & Product Catalog (`● Connected` -> `View URLs` modal):** Live auto-updating URLs for `sitemap.xml`, `robots.txt`, and `facebook-feed.xml`

### 4.3 `Analytics` & `Email`
9. **Google Tag Manager:** `Enable on storefront` toggle + `Container ID` (`GTM-ABCDEFG`) — storefront only, never loads on admin
10. **Google Analytics (GA4):** `Enable on storefront` toggle + `Measurement ID (GA4)` (`G-XXXXXXXXXX`)
11. **Mailchimp:** `Coming soon` badge

````carousel
![Integrations Tab](screenshots/03_tab_integrations.png)
<!-- slide -->
![RedX Modal](screenshots/05_redx_modal.png)
<!-- slide -->
![Pathao Modal](screenshots/06_pathao_modal.png)
<!-- slide -->
![Steadfast Modal](screenshots/07_steadfast_modal.png)
<!-- slide -->
![CarryBee Modal](screenshots/08_carrybee_modal.png)
<!-- slide -->
![Meta Pixel Modal](screenshots/09_meta_pixel_modal.png)
<!-- slide -->
![TikTok Pixel Modal](screenshots/10_tiktok_pixel_modal.png)
<!-- slide -->
![Google Search Console Modal](screenshots/11_gsc_modal.png)
<!-- slide -->
![Google Tag Manager Modal](screenshots/012_integration_modal.png)
<!-- slide -->
![Google Analytics Modal](screenshots/013_integration_modal.png)
<!-- slide -->
![SEO & Catalog URLs Modal](screenshots/12_seo_catalog_modal.png)
````

---

## 5. Tab 4: `Policies`

2-column grid with 4 cards:
1. **`Shop Policy`:** `Return Policy` (textarea), `Shipping Policy` (textarea), `Privacy Policy` (textarea) + `Update Policies` button.
2. **`Social Links`:** `Facebook`, `Instagram`, `Twitter`, `YouTube`, `WhatsApp Number`, `LinkedIn` + `Save Social Links` button (also feeds the storefront Footer & Social Floating Widget).
3. **`SMS Support` (`Coming Soon`):** `SMS Notifications` toggle, `SMS Provider` select, `Configure SMS` button.
4. **`Chat Support` (`Coming Soon`):** `Live Chat` toggle, `Chat Provider` select, `Configure Chat` button.

![Manage Shop Policies](screenshots/04_tab_policies.png)

---

## 6. Ready-to-Use Prompt for Google AI Studio (Gemini)

> *"Build the **Manage Shop** module (`/dashboard/shop`) inside our SaaS Store Admin (matching our Dark Mode design system) using the specification above and the attached screenshots:*
> *1. **4 Tabs:** `Settings`, `Domain`, `Integrations`, `Policies`.*
> *2. **Settings Tab:** 4 cards — `Store profile` (logo, name, email, 200-char description, phone), `Checkout & tax` (instant SMS phone verification toggle + store-wide Tax/VAT %), `Delivery & zones` (delivery toggle, base district, Inside/Outside rates, custom district zones), and `Store maintenance` (instant maintenance toggle + 500-char announcement with 4 quick presets & live preview).*
> *3. **Domain Tab:** Store slug (`slug.ourplatform.com`) + Custom Domain verification with registrar DNS setup guides (`cPanel`, `Hostinger`, `Cloudflare`, `Namecheap`, `GoDaddy`).*
> *4. **Integrations Tab:** Delivery couriers (`RedX`, `Pathao`, `Steadfast`, `CarryBee`), Marketing (`Meta Pixel + CAPI`, `TikTok Pixel + Events API`, `Google Search Console`, `SEO & Product Catalog` auto-URLs), and Analytics (`GTM`, `GA4`), each with its exact configuration modal.*
> *5. **Policies Tab:** `Return / Shipping / Privacy` policy editors, `Social Links` (`Facebook`, `Instagram`, `Twitter`, `YouTube`, `WhatsApp`, `LinkedIn`), and `SMS / Chat Support` placeholders."*
