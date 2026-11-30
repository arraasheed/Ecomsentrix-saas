# SaaS Storefront Theme Builder & Template Customizer — Complete Specification

> **Purpose:** This document describes the full architecture, UI/UX layout, responsive preview controls, and every single section & setting of the **Storefront Theme Customizer / Theme Builder** so that **Google AI Studio (Gemini)** can build an identical, plug-and-play Theme Builder for our Multi-Tenant SaaS E-Commerce Store Admin.

---

## 1. Overall 3-Pane Editor Architecture

The Theme Customizer opens as a full-screen editor (`fixed inset-0 z-50`, `100vw × 100vh`) with four distinct zones:

1. **Top Toolbar (`59px` height):**
   - **Left:** `← Back to store templates` button, Template Name (e.g., `CyberStore`), and live save status indicator (`✓ All changes saved` / `Saving...`).
   - **Center (Viewport & Zoom Controls):**
     - **Device Switcher (Segmented Radio Group):**
       - `Desktop` (`1920px` wide)
       - `Tablet / iPad` (`768px` wide)
       - `Mobile` (`375px` wide)
     - **Zoom Selector (Dropdown):** `50%`, `75%`, `100%` (default), `125%`, `150%` — scales the center preview iframe smoothly using CSS `transform: scale(...)`.
   - **Right (Actions):** `Preview store` (opens live preview in new tab), `Discard` (reverts unsaved changes), and `Publish` (primary CTA button to push draft config to live storefront).

2. **Left Sidebar (`270px` width — Sections & Settings Navigator):**
   - **Search Input:** `Search sections...` to filter sections in real time.
   - **Group 1: `Home page (15)`** — Ordered list of 15 homepage sections. Each row has:
     - Section icon + label
     - Clickable selection state (highlighted)
     - **Eye toggle button** (`Show / Hide <section> on the storefront`) on sections that support visibility toggling.
   - **Group 2: `Theme settings (4)`** — Global theme settings (`Social widget`, `Colours`, `Layout`, `Store settings`).
   - **Group 3: `Not shown in this template`** — Displays sections configured in other templates (e.g., `Homepage banners`) with the note: *"Your settings for these are kept and come back if you switch to a template that shows them."*

3. **Center Canvas (Live Interactive Storefront Preview):**
   - Renders the storefront inside a responsive `<iframe>` scaled to the selected device width (`1920px`, `768px`, or `375px`) and zoom percentage (`50%–150%`).
   - **Click-to-Inspect:** Clicking any section inside the preview iframe highlights it and opens that section in the Right Inspector.
   - **Real-time Updates:** Any change in the Right Inspector immediately updates the preview via `postMessage` or shared React state without a full page reload.

4. **Right Sidebar (`~340px–380px` width — Section Inspector):**
   - **Inspector Header:** Section Title, short subtitle, **Visibility Switch** (`Show <Section>`), `Reset to default` icon button, and `Close inspector (×)` button.
   - **Sub-tabs (where applicable):** `Content` | `Style` | `Advanced` segmented control.

### Responsive Preview Screenshots

````carousel
![Tablet Preview 768px](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/20_preview_tablet.png)
<!-- slide -->
![Mobile Preview 375px](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/21_preview_mobile.png)
````

---

## 2. Home Page Sections (1–15)

### 2.1 Announcement bar
*"Message strip at the very top"* — Visibility toggle: Yes. Tabs: `Content`, `Style`, `Advanced`.

- **Content Tab:**
  - **Quick presets:** `🔥 Sale`, `🚚 Free shipping`, `🎉 Festival` (one-click fill)
  - **Message:** Text input with character counter (`0/80`)
  - **Emoji Picker:** Quick emoji grid (`🎉`, `🎊`, `🚀`, `⭐`, `🔥`, `💰`, `🎁`, `📢`, `🛒`, `💎`, `⚡`, `🏆`)
  - **Link label (optional):** Text input (placeholder: `Learn more`)
  - **Link URL (optional):** Target type selector (`Product` | `Category` | `Page` | `Custom`) + searchable picker (`Choose a product` / URL input)
- **Style Tab:**
  - **Background Color:** Color picker + hex input (default `#2563eb`)
  - **Text Color:** Color picker + hex input (default `#ffffff`)
  - **Font Size:** Slider/selector (`14px`)
- **Advanced Tab:**
  - **Hide on Scroll:** Toggle switch
  - **Show Hotline Phone:** Toggle switch

````carousel
![Announcement bar Content](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/01_announcement_bar.png)
<!-- slide -->
![Announcement bar Style](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/announcement_bar_style.png)
<!-- slide -->
![Announcement bar Advanced](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/announcement_bar_advanced.png)
````

---

### 2.2 Header & navigation
*"Your logo, menu links and hotline"* — Visibility toggle: Yes.

- **Nav Bar Color:** Color picker + hex input (default `#1e40af`)
- **Brand display:** Segmented control (`Logo` | `Logo + name` | `Name`) — applies consistently to header & footer
- **Header branding image:** Image upload (`file`) + URL input (`Paste a logo image URL`)
- **Logo Position:** `Left` | `Center`
- **Logo Height (px):** Range slider (`20` to `100`, default `40`)
- **Show Categories Dropdown:** Toggle + **Dropdown Label** input (default `All Categories`)
- **Main Navigation:** Dynamic link list with `Use DB Categories` toggle (auto-populates top-level categories from DB) + `Add Navigation Link` button
- **Show Hotline Number:** Toggle + **Hotline Label** (`Hotline`) + **Hotline Number** (`01700-000000`) + **Hotline Position** (`Header` | `Main Nav` | `Both`)

![Header & navigation](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/02_header_navigation.png)

---

### 2.3 Hero
*"The big opening block of your homepage"* — Visibility toggle: Yes. Tabs: `Content`, `Style`, `Advanced`.

- **Content Tab:**
  - **Background image:** Upload (`Replace`), Crop/Focal-point (`Adjust` — drag box for `1920 × 750` aspect ratio), `Remove`, or **Or choose a sample** (6 built-in sample hero images)
  - **Title:** Text input with character counter (`0/60`)
  - **Subtitle:** Text input with character counter (`0/140`)
  - **Button text:** Text input (default `Shop Now`)
  - **Button goes to:** Target type (`Product` | `Category` | `Page` | `Custom`) + URL/picker
  - **Show badge:** Toggle + Badge text input (default `Special Offer`)
- **Style Tab:**
  - **Overlay:** Color picker (`#0f172a`) + Opacity slider (`70%`)
  - **Title color** (`#ffffff`) & **Subtitle color** (`#f1f5f9`)
  - **Title size:** (`48px`)
  - **Button style:** `Primary` | `Secondary` | `Accent`
  - **Content alignment:** `Left` | `Center` | `Right`
  - **Text width:** `Narrow` | `Standard` | `Full`
  - **Badge colour:** Color picker (`#dc2626`)
  - **Text shadow:** Toggle switch
- **Advanced Tab:**
  - **Section height:** (`750px`)
  - **Section width:** `Full` | `Contained`

````carousel
![Hero Content](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/03_hero.png)
<!-- slide -->
![Hero Style](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/hero_style.png)
<!-- slide -->
![Hero Advanced](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/hero_advanced.png)
````

---

### 2.4 News ticker
*"Scrolling strip of short messages"* — Visibility toggle: Yes. Tabs: `Content`, `Style`, `Advanced`.

- **Content Tab:**
  - **Messages list** (with `↑` Move Up, `↓` Move Down, `×` Remove buttons per item)
  - **Add new message** text input + `Add message` button + `Add Suggested Message` button
- **Style Tab:**
  - **Background Color** (`#1e40af`), **Text Color** (`#ffffff`), **Animation Speed** (`30s`, lower = faster)
- **Advanced Tab:**
  - **Direction:** `Left` | `Right`
  - **Pause on hover:** Toggle switch

````carousel
![News ticker Content](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/04_news_ticker.png)
<!-- slide -->
![News ticker Style](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/news_ticker_style.png)
<!-- slide -->
![News ticker Advanced](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/news_ticker_advanced.png)
````

---

### 2.5 Categories & 2.6 Shop by Category
- **Categories:** *"Which categories shoppers see first"* — Pick up to `6` categories from store database in display order (`6 slots left`).
- **Shop by Category:** *"Horizontal product rows per category"* — `Add category` button to add horizontal scrollable product rows (arrows on desktop, swipe on mobile).

````carousel
![Categories](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/05_categories.png)
<!-- slide -->
![Shop by Category](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/06_shop_by_category.png)
````

---

### 2.7 Featured products & 2.8 Section headings
- **Featured products:** *"The handpicked row on your homepage"* — Select up to `10` products from `Available Store Products`.
- **Section headings:** *"Edit titles, subtitles and 'View All' labels"* — Editable `Heading`, `Subtitle`, and `Link label` (`View All`) for:
  1. `Categories Section`
  2. `Featured Products Section`
  3. `New Arrivals Section`

````carousel
![Featured products](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/07_featured_products.png)
<!-- slide -->
![Section headings](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/08_section_headings.png)
````

---

### 2.9 New arrivals, 2.10 Sale & 2.11 Flash sale
- **New arrivals:**
  - `Show New Arrivals section on homepage` toggle
  - **New arrival banners** (`0 of 3 used`, `Add banner`, drag-to-reorder) + **Banner Display Settings**: `Show banner section` toggle, `Position` (`Above` | `Below` | `Standalone`), `Width` (`Contained` | `Full width`), `Overlay` (`Text & button overlay` toggle)
  - **New arrival products:** Pick up to `10` products (`Newest First`)
- **Sale:** `Show Sale section on homepage` toggle + pick up to `10` discounted products.
- **Flash sale:** `Show Flash Sale section on homepage` toggle + select discounted items with custom deal price, start/end times, and optional quantity limit (`10 slots left`).

````carousel
![New arrivals](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/09_new_arrivals.png)
<!-- slide -->
![Sale](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/10_sale.png)
<!-- slide -->
![Flash sale](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/11_flash_sale.png)
````

---

### 2.12 Deal of the Day, 2.13 Trust badges & 2.14 Promo banner
- **Deal of the Day:** Visibility toggle + searchable `Choose a product`, `Custom Title`, `Custom Subtitle`, `Badge Text` (`HOT DEAL`), `Background Style` (`Default` | `Gradient` | `Bordered` | `Card`), `Deal End Time` (`datetime-local`), `Show countdown timer` toggle, `Show discount percentage` toggle.
- **Trust badges:** Visibility toggle + Repeater list of badges (default 4: `Fast Delivery`, `Secure Payment`, `Customer Support`, `Quality Assurance`), each with Icon selector (`Truck`, `Shield`, `Headphones`, `Clock`, etc.), `Title`, `Subtitle`, `Remove`, and `Add badge` button.
- **Promo banner:** Visibility toggle + `Tagline`, `Main Title`, `Description` (textarea), `Button Label`, `Button link` (`Product` | `Category` | `Page` | `Custom`) + `Highlights & Offers` repeater (up to 4 cards with `Title` & `Subtitle`, `Add` / `Remove`).

````carousel
![Deal of the Day](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/12_deal_of_the_day.png)
<!-- slide -->
![Trust badges](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/13_trust_badges.png)
<!-- slide -->
![Promo banner](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/14_promo_banner.png)
````

---

### 2.15 Footer
*"Columns, social links and payment logos"* — Visibility toggle: Yes.

- **Footer Layout:** `2 col` | `3 col` | `4 col`
- **Footer Columns Builder:** Reorderable columns (`↑` / `↓`), `Column Title`, dynamic links per column (each with `Link text` + `Goes to`: `Product` | `Category` | `Page` | `Custom` + `Add Link`), `Add a footer column` / `Quick links` preset, `Restore missing default columns`.
- **Colors:** `Background` (`#0f172a`), `Text Color` (`#cbd5e1`), `Heading` (`#ffffff`).
- **Payment Methods:** `Show Payment Methods` toggle + multi-select chips (`Visa`, `Mastercard`, `bKash`, `Nagad`, `Rocket`, `Cash on Delivery`, `Upay`) + optional `Custom Payment Graphic` URL/upload override.
- **Company Info Block:** `Show Company Info Block` toggle, `Footer branding image` upload/URL, `Logo Alignment` (`Left` | `Center` | `Right`), `Logo Height (px)` slider (`20–100`), `Tagline / Description`, `Business Hours`.
- **Bottom Bar:** `Show Social Links` toggle, `Copyright Text`, `Designer Credit (Optional)`.

![Footer](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/15_footer.png)

---

## 3. Global Theme Settings (1–4)

1. **Social widget:**
   - `Show floating chat widget` toggle (Messenger & WhatsApp floating button).
   - `Position`: `Bottom right` | `Bottom left`.
   - Link to `Shop settings → Social links`.
2. **Colours:**
   - **8 One-Click Color Presets:** `Default`, `StarTech`, `Dark Tech`, `Ocean`, `Forest`, `Sunset`, `Purple`, `Rose` + `Generate Website Palette` button.
   - **5 Custom Color Pickers with Live WCAG Contrast Ratio Checker** (e.g., `Contrast 4.4:1 — hard to read, aim for 4.5:1 or higher` / `readable`):
     - `Primary`, `Secondary`, `Accent`, `Background`, `Foreground` + `Reset to Default`.
3. **Layout:**
   - Layout Mode segmented control: `Contained` (centered max-width) | `Full Width` (edge-to-edge).
4. **Store settings:**
   - **Default Theme Mode:** `Light` | `Dark` | `Auto` (saved with template customization).
   - **Show "Buy Now" button:** Toggle switch (allows customers to bypass cart and go straight to checkout on product pages).

````carousel
![Social widget](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/16_social_widget.png)
<!-- slide -->
![Colours](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/17_colours.png)
<!-- slide -->
![Layout](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/18_layout.png)
<!-- slide -->
![Store settings](C:/Users/arraa/.gemini/antigravity/brain/1d39ebe2-c341-4310-a857-fee9c9e395d1/screenshots/19_store_settings.png)
````

---

## 4. Core `ThemeConfig` TypeScript Schema (For AI Studio Gemini)

```ts
export type ViewportMode = 'desktop' | 'tablet' | 'mobile'; // 1920px | 768px | 375px
export type ZoomLevel = 50 | 75 | 100 | 125 | 150;
export type LinkTargetType = 'product' | 'category' | 'page' | 'custom';

export interface LinkTarget {
  type: LinkTargetType;
  value: string;
  label?: string;
}

export interface ThemeConfig {
  templateId: string;
  version: number;
  sections: {
    announcementBar: {
      visible: boolean;
      content: { message: string; emoji: string; linkLabel?: string; linkUrl?: LinkTarget };
      style: { bgColor: string; textColor: string; fontSize: number };
      advanced: { hideOnScroll: boolean; showHotline: boolean };
    };
    header: {
      visible: boolean;
      navBarColor: string;
      brandDisplay: 'logo' | 'logo_and_name' | 'name';
      logoUrl?: string;
      logoPosition: 'left' | 'center';
      logoHeight: number; // 20 - 100
      showCategoriesDropdown: boolean;
      dropdownLabel: string;
      useDbCategories: boolean;
      navLinks: Array<{ label: string; target: LinkTarget }>;
      showHotline: boolean;
      hotlineLabel: string;
      hotlineNumber: string;
      hotlinePosition: 'header' | 'main_nav' | 'both';
    };
    hero: {
      visible: boolean;
      content: {
        bgImage: string;
        title: string;
        subtitle: string;
        buttonText: string;
        buttonTarget: LinkTarget;
        showBadge: boolean;
        badgeText: string;
      };
      style: {
        overlayColor: string;
        overlayOpacity: number;
        titleColor: string;
        subtitleColor: string;
        titleSize: number;
        buttonStyle: 'primary' | 'secondary' | 'accent';
        contentAlign: 'left' | 'center' | 'right';
        textWidth: 'narrow' | 'standard' | 'full';
        badgeColor: string;
        textShadow: boolean;
      };
      advanced: { sectionHeight: number; sectionWidth: 'full' | 'contained' };
    };
    newsTicker: {
      visible: boolean;
      content: { messages: string[] };
      style: { bgColor: string; textColor: string; speedSeconds: number };
      advanced: { direction: 'left' | 'right'; pauseOnHover: boolean };
    };
    categories: { categoryIds: string[] }; // max 6
    shopByCategory: { categoryIds: string[] };
    featuredProducts: { productIds: string[] }; // max 10
    sectionHeadings: {
      categories: { heading: string; subtitle?: string; linkLabel: string };
      featured: { heading: string; subtitle: string; linkLabel: string };
      newArrivals: { heading: string; subtitle: string; linkLabel: string };
    };
    newArrivals: {
      visible: boolean;
      showBanners: boolean;
      bannerPosition: 'above' | 'below' | 'standalone';
      bannerWidth: 'contained' | 'full';
      bannerOverlay: boolean;
      banners: Array<{ imageUrl: string; link?: LinkTarget }>; // max 3
      productIds: string[]; // max 10
    };
    sale: { visible: boolean; productIds: string[] };
    flashSale: {
      visible: boolean;
      items: Array<{ productId: string; dealPrice: number; startsAt: string; endsAt: string; qtyLimit?: number }>;
    };
    dealOfTheDay: {
      visible: boolean;
      productId?: string;
      title: string;
      subtitle: string;
      badgeText: string;
      bgStyle: 'default' | 'gradient' | 'bordered' | 'card';
      endTime: string;
      showCountdown: boolean;
      showDiscountPercent: boolean;
    };
    trustBadges: {
      visible: boolean;
      badges: Array<{ icon: string; title: string; subtitle: string }>;
    };
    promoBanner: {
      visible: boolean;
      tagline: string;
      title: string;
      description: string;
      buttonLabel: string;
      buttonTarget: LinkTarget;
      highlights: Array<{ title: string; subtitle: string }>; // max 4
    };
    footer: {
      visible: boolean;
      columnsCount: 2 | 3 | 4;
      columns: Array<{ type: 'categories' | 'links' | 'contact'; title: string; links?: Array<{ label: string; target: LinkTarget }> }>;
      bgColor: string;
      textColor: string;
      headingColor: string;
      showPaymentMethods: boolean;
      paymentMethods: string[];
      customPaymentImage?: string;
      showCompanyInfo: boolean;
      logoUrl?: string;
      logoAlign: 'left' | 'center' | 'right';
      logoHeight: number;
      tagline: string;
      businessHours: string;
      showSocialLinks: boolean;
      copyrightText: string;
      designerCredit?: string;
    };
  };
  themeSettings: {
    socialWidget: { enabled: boolean; position: 'bottom-right' | 'bottom-left' };
    colours: {
      preset: string;
      primary: string;
      secondary: string;
      accent: string;
      background: string;
      foreground: string;
    };
    layout: { mode: 'contained' | 'full_width' };
    storeSettings: { defaultThemeMode: 'light' | 'dark' | 'auto'; showBuyNowButton: boolean };
  };
}
```

---

## 5. Ready-to-Use Prompt for Google AI Studio (Gemini)

> *"Build a full-screen 3-Pane **Storefront Theme Builder** inside our SaaS Store Admin (matching our Dark Mode design system). Implement the exact architecture, sections, and controls documented above + in the attached screenshots:*
> *1. **Top Toolbar:** Back button, Template name, Save status (`All changes saved`), Responsive Device Switcher (`Desktop 1920px`, `Tablet 768px`, `Mobile 375px`), Zoom dropdown (`50%`, `75%`, `100%`, `125%`, `150%`), `Preview store`, `Discard`, and `Publish`.*
> *2. **Left Sidebar:** Section search, `Home page (15)` sections with eye visibility toggles, `Theme settings (4)` (`Social widget`, `Colours`, `Layout`, `Store settings`), and `Not shown in this template` preserved state.*
> *3. **Center Live Preview:** Interactive scaled storefront canvas where clicking any section opens its inspector on the right and updates live.*
> *4. **Right Inspector:** Header with visibility toggle, `Reset to default`, close button, `Content / Style / Advanced` tabs, color pickers with WCAG contrast checker, image upload/sample pickers, drag/arrow reorder lists, and `ThemeConfig` JSON persistence."*
