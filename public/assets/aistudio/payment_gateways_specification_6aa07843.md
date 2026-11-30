# SaaS Payment Gateways Module — Complete Specification

> **Purpose:** This document describes the complete **Payment Gateways** configuration module (`/dashboard/finance/gateways`) so that **Google AI Studio (Gemini)** can build an identical, production-ready checkout payment management system for our Multi-Tenant SaaS E-Commerce Store Admin.

---

## 1. Page Layout & Header

- **Page Title:** `Payment Gateways`
- **Subtitle:** `Manage checkout payment methods.`
- **Top-Right Action:** `Save Changes` primary button (saves COD rules, Payment Note, and active gateway toggles).

---

## 2. Payment Method Cards (6-Column / Responsive Grid)

Each card displays: **Provider Logo/Icon**, **Toggle Switch** (top-right, enabled only when configured), **Title**, **Short Subtitle**, **Status Pill** (`Active` / `Not configured` / `Needs activation` / `No accounts`), and a **Footer Action** (`Configure` / `Activate wallet ↗` / `+ Add`).

### 2.1 `COD` (Cash on Delivery)
- **Subtitle:** `Cash on Delivery · on by default`
- **Status:** `Active` (green pill), toggle switch ON by default.

### 2.2 `AamarPay`
- **Subtitle:** `Cards & mobile banking`
- **Status:** `Not configured` (or `Configured` / `Active`)
- **Action:** `Configure` -> opens **AamarPay Credentials** modal:
  - **Environment:** Select (`Sandbox (Test)` | `Production (Live)`)
  - **Store ID:** Text input (placeholder: `aamarpaytest`)
  - **Signature / Store Password:** Password input (placeholder: `••••••••••••••••`)
  - **Actions:** `Cancel`, `Save`

### 2.3 `bKash`
- **Subtitle:** `Merchant API`
- **Status:** `Not configured`
- **Action:** `Configure` -> opens **bKash Credentials** modal:
  - **Environment:** Select (`Sandbox (Test)` | `Production (Live)`)
  - **App Key:** Text input (placeholder: `bKash App Key`)
  - **App Secret:** Password input (placeholder: `••••••••••••••••`)
  - **Merchant Username:** Text input (placeholder: `Merchant username`)
  - **Merchant Password:** Password input (placeholder: `Merchant password`)
  - **Actions:** `Cancel`, `Save`

### 2.4 `SSLCommerz`
- **Subtitle:** `Cards & internet banking`
- **Status:** `Not configured`
- **Action:** `Configure` -> opens **SSLCommerz Credentials** modal:
  - **Environment:** Select (`Sandbox (Test)` | `Production (Live)`)
  - **Store ID:** Text input (placeholder: `testbox`)
  - **Signature / Store Password:** Password input (placeholder: `••••••••••••••••`)
  - **Actions:** `Cancel`, `Save`

### 2.5 `Platform Wallet` (e.g., `Lokzon Wallet` -> rename to our SaaS platform wallet)
- **Subtitle:** `Platform checkout`
- **Status:** `Needs activation`
- **Action:** `Activate wallet ↗` (links to Wallet activation / onboarding page).

### 2.6 `Self MFS` (Direct Manual MFS Accounts)
- **Subtitle:** `Direct MFS accounts`
- **Status:** `No accounts` (or account count)
- **Action:** `+ Add` -> opens **Add MFS Account** modal:
  - **Provider `*`:** Select (`bKash` | `Nagad` | `Rocket` | `Upay` | `Other / Custom`)
  - **Account Type `*`:** Select (`Personal` | `Merchant` | `Agent`)
  - **Account Holder Name `*`:** Text input (placeholder: `e.g., ABC Trading`)
  - **Mobile Number `*`:** Text input (placeholder: `01XXXXXXXXX`)
  - **Display Name `(optional)`:** Text input (placeholder: `e.g., Primary bKash`)
  - **Payment Instructions `(optional)`:** Textarea (placeholder: `Send money only. Include your Order ID as reference. After payment click "I've Paid".`)
  - **QR Code `(optional, PNG/JPG, max 2MB)`:** File upload
  - **Checkboxes:** `Set as default` (checked), `Enabled` (checked)
  - **Actions:** `Cancel`, `Add Account`

---

## 3. Cash on Delivery Rules & Payment Note (2-Column Bottom Section)

### 3.1 `Cash on Delivery rules` (Left Wide Card)
- **Subtitle:** *"How customers pay in each zone — not what delivery costs. Set the delivery fee in Shop settings."*
- **Smart Validation Banner:** *"Needs an online method to collect it. Enable a payment gateway, Self MFS, or Platform Wallet above — the advance is paid online before delivery."* (Disables `Advance required` / `Prepaid only` if no online payment method is active).
- **Header Row:** `Pick what each delivery area gets.` + `Manage zones ↗` link.
- **Per-Zone Rule Rows** (e.g., `Inside Dhaka` · `৳70 delivery`, `Outside Dhaka` · `৳130 delivery`):
  - **3-Option Segmented Selector:**
    1. `No advance` (full COD)
    2. `Advance required` (customer pays delivery fee or partial amount online before COD)
    3. `Prepaid only` (COD disabled for this zone)
  - **Order Value Limit (`+ Limit by order value`):**
    - Clicking expands inline range inputs: `Only on orders [Min ৳] to [Max ৳]` + `Remove` button.

### 3.2 `Payment Note` (Right Card)
- **Subtitle:** `Shown at checkout`
- **Textarea:** `Custom message...` with live character counter (`0/255`).

---

## 4. Screenshots Included (`screenshots/`)
- `01_payment_gateways_overview.png` — Full Payment Gateways page (6 gateway cards + COD rules + Payment Note)
- `02_aamarpay_credentials.png` — AamarPay Credentials modal
- `03_bkash_credentials.png` — bKash Credentials modal
- `04_sslcommerz_credentials.png` — SSLCommerz Credentials modal
- `05_self_mfs_add_modal.png` — Add Self MFS Account modal
- `06_cod_rules_expanded.png` — COD Rules with `Limit by order value` (`Min ৳` / `Max ৳`) expanded

---

## 5. Core TypeScript Schema (For AI Studio Gemini)

```ts
export type GatewayEnv = 'sandbox' | 'production';
export type CodZoneMode = 'no_advance' | 'advance_required' | 'prepaid_only';
export type MfsProvider = 'bkash' | 'nagad' | 'rocket' | 'upay' | 'other';
export type MfsAccountType = 'personal' | 'merchant' | 'agent';

export interface SelfMfsAccount {
  id: string;
  provider: MfsProvider;
  accountType: MfsAccountType;
  holderName: string;
  mobileNumber: string;
  displayName?: string;
  instructions?: string;
  qrCodeUrl?: string;
  isDefault: boolean;
  enabled: boolean;
}

export interface CodZoneRule {
  zoneId: string;
  zoneName: string;
  deliveryFee: number;
  mode: CodZoneMode;
  minOrderValue?: number;
  maxOrderValue?: number;
}

export interface PaymentGatewaysConfig {
  cod: { enabled: boolean };
  aamarpay: {
    enabled: boolean;
    configured: boolean;
    env: GatewayEnv;
    storeId: string;
    signatureKey: string;
  };
  bkash: {
    enabled: boolean;
    configured: boolean;
    env: GatewayEnv;
    appKey: string;
    appSecret: string;
    username: string;
    password: string;
  };
  sslcommerz: {
    enabled: boolean;
    configured: boolean;
    env: GatewayEnv;
    storeId: string;
    storePassword: string;
  };
  platformWallet: {
    enabled: boolean;
    activated: boolean;
  };
  selfMfs: {
    enabled: boolean;
    accounts: SelfMfsAccount[];
  };
  codRules: CodZoneRule[];
  paymentNote: string; // max 255 chars
}
```

---

## 6. Ready-to-Use Prompt for Google AI Studio (Gemini)

> *"Build the **Payment Gateways** configuration module inside our SaaS Store Admin (matching our Dark Mode design system) using the specification above and the attached screenshots:*
> *1. **6 Gateway Cards Grid:** `COD` (active by default), `AamarPay` (Sandbox/Prod, Store ID, Signature/Store Password), `bKash` (Sandbox/Prod, App Key, App Secret, Merchant Username, Merchant Password), `SSLCommerz` (Sandbox/Prod, Store ID, Store Password), `Platform Wallet` (activation flow), and `Self MFS` (multi-account modal with Provider, Account Type, Holder Name, Mobile Number, Display Name, Instructions, QR Upload, Set as default, Enabled).*
> *2. **Cash on Delivery Rules:** Zone-based rules (`No advance` | `Advance required` | `Prepaid only`) with smart validation requiring at least one online payment method enabled before `Advance required` / `Prepaid only` can be selected, plus `+ Limit by order value` (`Min ৳` / `Max ৳`).*
> *3. **Payment Note:** `0/255` char textarea shown at storefront checkout, with top-right `Save Changes` persistence."*
