# SaaS Visitor Campaigns Module — Complete Specification

> **Purpose:** This document describes the complete **Campaigns** module (Dashboard + Campaign Builder + Live Preview + Storefront Trigger Engine) so that **Google AI Studio (Gemini)** can build an identical, production-ready Visitor Campaigns system for our Multi-Tenant SaaS E-Commerce Store Admin.

---

## 1. Campaigns Dashboard (`/dashboard/campaigns`)

### 1.1 Header & KPI Cards
- **Page Header:** Title `Campaigns`, subtitle `Create and manage visitor campaigns.`, and primary CTA button `+ New campaign` (routes to `/dashboard/campaigns/new`).
- **4 KPI Stat Cards** (each with icon badge, metric label, large value, sub-label, and mini SVG sparkline):
  1. **Running now** — Active campaigns count (`Active campaigns`)
  2. **Times shown** — Total impressions (`Total impressions`)
  3. **Clicked** — Total clicks (`Total clicks`)
  4. **Click rate** — CTR percentage (`100.0% of views`)

### 1.2 Filter Bar & Campaigns Table
- **Status Filter Tabs (with live badge counts):** `All`, `Active`, `Scheduled`, `Draft`, `Expired`
- **Search & Sort:** `Search campaigns...` input + Sort dropdown (`Newest first`, `Oldest first`, `Most shown`, `Highest CTR`)
- **Table Columns:**
  - `Campaign` — Thumbnail preview + Campaign Name + Format & relative time (`Corner toast · Created yesterday`)
  - `Status` — Pill badge (`● Live`, `Paused`, `Scheduled`, `Draft`, `Expired`)
  - `Shown` — Impression count
  - `Clicked` — Click count
  - `CTR` — Click-through rate (`100.0%`)
  - `Schedule` — Date range or `No end date`
  - `Actions` — Expand row details chevron (`⌄`), instant `Active/Paused` toggle switch, and `⋮` context menu (`Edit`, `Duplicate`, `Delete`).

![Campaigns Dashboard](screenshots/01_campaigns_dashboard.png)

---

## 2. Campaign Builder (`/dashboard/campaigns/new`)

### 2.1 Top Action Bar
- **Left:** `←` Back to Campaigns, Campaign Title (`Untitled campaign`), subtitle (`Design and launch a smart campaign`).
- **Right:** Status pill (`draft` / `Unsaved changes`), `Save draft` button, and **Split Primary CTA**:
  - `Create campaign` (publishes immediately)
  - Dropdown `More create options`: `Create, but keep it paused`

### 2.2 Left Column — 4-Step Configuration Cards

#### Step 1: `1. Campaign name`
*"Only you see this. It is how you will find the campaign in your list."*
- **Name `*`:** Text input (placeholder: `e.g. Eid Sale Announcement`, helper: *"An internal label — shoppers never see it."*).

#### Step 2: `2. Format`
*"What kind of message this is. Everything below follows from it."*
2-column selectable radio cards:
1. **Centred dialog** — *"Takes over the screen. Best for offers you want read."*
2. **Corner toast** — *"Sits in a corner. Best for news that can be ignored."*

#### Step 3: `3. Content`
- **Banner shape (Aspect Ratio Pills):** `Wide 16:9`, `Banner 2:1`, `Photo 3:2`, `Standard 4:3`, `Square 1:1`, `Portrait 4:5`
  - *"Sets the crop the image is fitted to. Wider shapes leave more room for your text."*
- **Image `(optional)`:** Upload box (`PNG, JPG or WEBP · pick the shape while cropping`) with live thumbnail preview.
- **Headline:** Text input (`0 / 80` character counter, placeholder `Eid Offer is Live! 🎉`) + inline alignment buttons (`Left` | `Centre` | `Right`).
- **Message:** Textarea (`0 / 200` character counter, placeholder `Celebrate Eid with up to 30% OFF on all products.`) + inline alignment buttons (`Left` | `Centre` | `Right`).
- **Format-Specific Layout Controls:**
  - *If `Centred dialog`:* **Text placement** (`Align text`: `Left` | `Centre` | `Right`) + **Popup width** slider (`440px` default, responsive up to `640px`).
  - *If `Corner toast`:* **Toast width** slider (`360px` default, responsive up to `460px` — *"Narrower screens shrink it to fit, so even 460px stays inside a phone"*).
- **Show a coupon code** (Toggle Switch):
  - Reveals **Coupon code** input (placeholder `EID25`, helper: *"Must match a code you created in Discounts — this only displays it."*) + alignment (`Left` | `Centre` | `Right`).
  - Renders a copy-to-clipboard coupon badge in the live preview.
- **Add a button** (Toggle Switch):
  - Reveals **Button text** (`Shop Now`), **Button goes to** link picker (`Homepage (/)`, Product, Category, Page, or Custom URL), **Button colour** (color picker + hex input; *"Blank follows your store theme"*), **Button style** (`Solid` | `Outline` | `Text`), and alignment (`Left` | `Centre` | `Right`).

#### Step 4: `4. When and who sees it`
4 clean rule rows:
1. **Show:** Trigger timing (e.g., `After a few seconds`, `Immediately`, `On exit intent`, `On scroll`)
2. **Where:** Page targeting (e.g., `All pages`, `Homepage only`, `Product pages`, `Specific URLs`)
3. **Who sees it:** Audience targeting (e.g., `Everyone`, `New visitors`, `Returning visitors`, `Logged-in customers`)
4. **Show again:** Frequency capping (e.g., `Once, ever`, `Once per session`, `Once per day`, `Every visit`)

### 2.3 Right Column — Sticky Live Preview & More Options
- **Live preview Header:**
  - Zoom controls: `Zoom out (-)` | `100%` | `Zoom in (+)`
  - Device Switcher: `Mac preview` (Desktop) | `iPad preview` (Tablet) | `iPhone preview` (Mobile)
- **Device Frame Canvas:** Renders the storefront frame with the `Corner toast` or `Centred dialog` overlay, close `×` button, image, headline, message, copyable coupon chip, and styled CTA button in real time.
- **More options (Collapsible Accordion below preview):**
  - `Wait (seconds)`: Number input (`default: 2`, `min: 0`)
  - `Stay away after a close (days)`: Number input (`default: 0`, *"Closing it is an answer. 0 keeps the rule above in charge."*)
  - `Starts` (`datetime-local`) & `Ends` (`datetime-local`) campaign scheduling.

### Screenshots Included (`screenshots/`)
- `01_campaigns_dashboard.png` — Campaigns Dashboard (KPI cards, tabs, search, table)
- `02_new_campaign_corner_toast.png` — Builder with Corner toast format
- `03_new_campaign_centred_dialog.png` — Builder with Centred dialog format
- `04_content_coupon_and_button.png` — Coupon code & CTA button controls expanded
- `05_when_and_who_expanded.png` — Targeting rules section
- `06_more_options_expanded.png` — Delay, close cooldown & Start/End schedule
- `07_preview_tablet.png` — iPad / Tablet live preview
- `08_preview_mobile.png` — iPhone / Mobile live preview
- `09_create_campaign_menu.png` — Split create button menu (`Create, but keep it paused`)

---

## 3. Core `Campaign` TypeScript Schema (For AI Studio Gemini)

```ts
export type CampaignFormat = 'centred_dialog' | 'corner_toast';
export type BannerShape = '16:9' | '2:1' | '3:2' | '4:3' | '1:1' | '4:5';
export type TextAlign = 'left' | 'center' | 'right';
export type ButtonStyle = 'solid' | 'outline' | 'text';
export type CampaignStatus = 'draft' | 'active' | 'paused' | 'scheduled' | 'expired';

export interface Campaign {
  id: string;
  storeId: string;
  name: string;
  status: CampaignStatus;
  format: CampaignFormat;
  content: {
    bannerShape: BannerShape;
    imageUrl?: string;
    headline: string;
    headlineAlign: TextAlign;
    message: string;
    messageAlign: TextAlign;
    textAlign?: TextAlign; // For centred_dialog
    widthPx: number; // 360px default for toast, 440px default for dialog
    showCoupon: boolean;
    couponCode?: string;
    couponAlign?: TextAlign;
    showButton: boolean;
    buttonText?: string;
    buttonTarget?: string;
    buttonColor?: string;
    buttonStyle?: ButtonStyle;
    buttonAlign?: TextAlign;
  };
  targeting: {
    showTrigger: 'after_seconds' | 'immediately' | 'exit_intent' | 'scroll';
    waitSeconds: number; // default 2
    wherePages: 'all' | 'home' | 'products' | 'custom';
    whoAudience: 'everyone' | 'new_visitors' | 'returning' | 'logged_in';
    showAgain: 'once_ever' | 'once_per_session' | 'once_per_day' | 'every_visit';
    stayAwayAfterCloseDays: number; // default 0
    startsAt?: string;
    endsAt?: string;
  };
  analytics: {
    shownCount: number;
    clickedCount: number;
  };
}
```

---

## 4. Ready-to-Use Prompt & Architecture Advice for Google AI Studio (Gemini)

> *"Build the complete **Visitor Campaigns** module inside our SaaS Store Admin (matching our Dark Mode design system) using the specification above and the attached screenshots:*
> *1. **Campaigns Dashboard (`/dashboard/campaigns`):** 4 KPI cards (`Running now`, `Times shown`, `Clicked`, `Click rate` with sparklines), status tabs (`All`, `Active`, `Scheduled`, `Draft`, `Expired`), search + sort, and a table with quick-pause toggle switch, CTR calculation, and schedule display.*
> *2. **Campaign Builder (`/dashboard/campaigns/new`):** 2-column layout with the 4-step editor on the left (`1. Campaign name`, `2. Format: Centred dialog | Corner toast`, `3. Content` with banner aspect ratio cropper, headline/message with per-block alignment, width slider, coupon code toggle, CTA button toggle + style/color, `4. When and who sees it` targeting rules) and a sticky **Live Preview** on the right (Mac/iPad/iPhone switcher, zoom `+/-`, and `More options` for delay seconds, close cooldown days, and Start/End schedule).*
> *3. **Storefront Runtime Engine:** Render active campaigns on the tenant storefront respecting `waitSeconds`, `wherePages`, `showAgain` + `stayAwayAfterCloseDays` (persisted in `localStorage`), and fire impression/click tracking events to update `shownCount` and `clickedCount`."*
