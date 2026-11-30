import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  CustomerBroadcast,
  FraudCheckResult,
  PaymentMethod,
  ProductReview,
  ProductVariant,
  StoreCategory,
  StoreOffer,
  StoreProduct,
  Tenant,
  VisitorCampaign,
} from '../../../core/models/saas.models';
import {
  getBrowserPushPermission,
  requestBrowserPushPermission,
} from '../../../core/utils/push-sound.util';
import {
  BD_PAYMENT_METHODS,
  BuilderSectionId,
  DEFAULT_HOME_SECTION_ORDER,
  DeviceVisibility,
  HomeReorderableSectionId,
  LinkTarget,
  StorefrontPageView,
  ThemeBuilderConfig,
  ViewportMode,
  deriveFooterSurface,
  derivePrimarySoftSurface,
  getSectionDeviceVisibility,
  isSectionVisibleOnDevice,
  mixHexColors,
} from '../../../core/models/theme-builder.models';
import { SentrixAuthModals } from './sentrix-auth-modals';
import { SentrixBrandLogo } from './sentrix-brand-logo';
import { CanvasSectionQuickAction, SentrixCanvasSectionBar } from './sentrix-canvas-section-bar';
import {
  BdOnlineGatewayId,
  SentrixCartLine,
  SentrixCheckoutAndConfirm,
  SentrixConfirmedOrderView,
} from './sentrix-checkout-and-confirm';
import { SentrixCountdown } from './sentrix-countdown';
import { CustomerPortalTab, SentrixCustomerAuth } from './sentrix-customer-auth';
import { SentrixCustomerPortal } from './sentrix-customer-portal';
import { SentrixMobileDrawer } from './sentrix-mobile-drawer';
import { SentrixProductCard } from './sentrix-product-card';
import { StorefrontCampaignOverlay } from '../storefront-campaign-overlay';

@Component({
  selector: 'app-sentrix-commerce-storefront',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatIconModule,
    SentrixBrandLogo,
    SentrixCanvasSectionBar,
    SentrixProductCard,
    SentrixCheckoutAndConfirm,
    SentrixMobileDrawer,
    SentrixCountdown,
    SentrixAuthModals,
    SentrixCustomerPortal,
    StorefrontCampaignOverlay,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      @keyframes sentrix-marquee-left {
        0% { transform: translate3d(0, 0, 0); }
        100% { transform: translate3d(-50%, 0, 0); }
      }
      @keyframes sentrix-marquee-right {
        0% { transform: translate3d(-50%, 0, 0); }
        100% { transform: translate3d(0, 0, 0); }
      }
      .sentrix-ticker-track {
        display: flex;
        width: max-content;
        will-change: transform;
        animation: sentrix-marquee-left var(--ticker-speed, 28s) linear infinite;
      }
      .sentrix-ticker-track.dir-right {
        animation-name: sentrix-marquee-right;
      }
      .sentrix-ticker-track.pause-hover:hover {
        animation-play-state: paused;
      }
      .sentrix-auto-marquee {
        display: flex;
        width: max-content;
        will-change: transform;
        animation: sentrix-marquee-left var(--marquee-speed, 20s) linear infinite;
      }
      .sentrix-auto-marquee:hover,
      .sentrix-auto-marquee:active {
        animation-play-state: paused;
      }
      .sc-icon-hover {
        transition: color 0.18s ease, border-color 0.18s ease, background-color 0.18s ease, transform 0.18s ease;
      }
      .sc-icon-hover:hover {
        color: var(--sc-primary) !important;
        border-color: var(--sc-primary) !important;
        background-color: var(--sc-primary-soft) !important;
      }
      .builder-section-frame {
        position: relative;
        transition: outline-color 0.16s ease, box-shadow 0.16s ease;
      }
      .builder-section-frame.is-preview-clickable {
        cursor: pointer;
      }
      .builder-section-frame.is-preview-clickable:hover {
        outline: 2px dashed rgba(243, 119, 0, 0.78);
        outline-offset: -2px;
      }
      .builder-section-frame.is-preview-clickable:not(.is-selected)[data-builder-label]:hover::before {
        content: '✎ Edit ' attr(data-builder-label);
        position: absolute;
        top: 6px;
        left: 6px;
        z-index: 35;
        pointer-events: none;
        background: rgba(15, 23, 42, 0.88);
        color: #ffffff;
        font-size: 10px;
        font-weight: 700;
        line-height: 1;
        padding: 4px 8px;
        border-radius: 6px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
        letter-spacing: 0.01em;
      }
      .builder-section-frame.is-selected {
        outline: 2.5px solid #f37700;
        outline-offset: -2px;
      }
    `,
  ],
  template: `
    <div
      class="min-h-screen flex flex-col transition-colors duration-200 storefront-typography"
      [class.dark]="effectiveDarkMode()"
      [style.background-color]="pageCanvasBg()"
      [style.color]="pageTextColor()"
      [style.--sc-primary]="primaryColor()"
      [style.--sc-primary-soft]="primarySoft()"
      [style.--sc-accent]="accentColor()"
    >
      <!-- ==================== 1. TOP UTILITY / ANNOUNCEMENT BAR (DESKTOP OR MOBILE-ENABLED) ==================== -->
      @if (cfg().sections.announcementBar.visible && isVisibleOnCurrentDevice('announcementBar')) {
        <div
          class="builder-section-frame border-b text-[11px]"
          [class.is-preview-clickable]="previewMode()"
          [class.is-selected]="previewMode() && selectedSection() === 'announcementBar'"
          [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-200/75'"
          [style.background-color]="announcementBg()"
          [style.color]="announcementText()"
          [style.font-size.px]="cfg().sections.announcementBar.style.fontSize"
          data-builder-section="announcementBar"
          data-builder-label="Announcement bar"
          tabindex="0"
          (click)="onPreviewSectionClick('announcementBar', $event)"
          (keydown.enter)="onPreviewSectionClick('announcementBar', $event)"
        >
          @if (previewMode() && selectedSection() === 'announcementBar') {
            <app-sentrix-canvas-section-bar
              label="Announcement bar"
              [deviceScope]="sectionDeviceScope('announcementBar')"
              (action)="emitSectionQuickAction('announcementBar', $event)"
            />
          }
          @if (isMobileView()) {
            <div class="w-full px-3 py-1.5 flex items-center justify-center gap-1.5 text-center text-[10.5px] font-semibold truncate">
              @if (cfg().sections.announcementBar.content.emoji) {
                <span>{{ cfg().sections.announcementBar.content.emoji }}</span>
              }
              <span class="truncate">{{ cfg().sections.announcementBar.content.message }}</span>
            </div>
          } @else {
            <div [class]="containerClass() + ' flex items-center justify-between gap-4 py-2'">
              <!-- Left Customizable Trust Utility Items -->
              <div class="flex items-center gap-3 min-w-0 truncate">
                @for (item of resolvedAnnouncementItems(); track item.id; let idx = $index) {
                  @if (idx > 0) {
                    <span class="hidden lg:inline opacity-25">|</span>
                  }
                  <span
                    class="items-center gap-1.5 whitespace-nowrap"
                    [class]="idx === 0 ? 'inline-flex font-semibold truncate' : 'hidden lg:inline-flex font-medium opacity-85'"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5 shrink-0" [style.color]="primaryColor()">{{ item.icon || 'local_shipping' }}</mat-icon>
                    <span class="truncate">{{ item.text }}</span>
                  </span>
                }
              </div>

              <!-- Right Customizable Quick Links (Language & Dark Mode moved to Main Header!) -->
              @if (cfg().sections.announcementBar.advanced.showHotline && resolvedAnnouncementRightLinks().length > 0) {
                <div class="flex items-center gap-4 shrink-0">
                  @for (rl of resolvedAnnouncementRightLinks(); track rl.id) {
                    <button
                      type="button"
                      (click)="handleAnnouncementLink(rl.target)"
                      class="hidden md:inline-flex items-center gap-1 font-semibold opacity-85 hover:opacity-100 transition-opacity whitespace-nowrap"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5" [style.color]="primaryColor()">{{ rl.icon || 'local_fire_department' }}</mat-icon>
                      <span>{{ rl.label }}</span>
                    </button>
                  }
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- ==================== 2. HEADER (DESKTOP 2-ROW / MOBILE APP BAR) ==================== -->
      @if (cfg().sections.header.visible && isVisibleOnCurrentDevice('header')) {
        <header
          class="builder-section-frame sticky top-0 z-30 border-b backdrop-blur-md transition-colors"
          [class.is-preview-clickable]="previewMode()"
          [class.is-selected]="previewMode() && selectedSection() === 'header'"
          [class]="effectiveDarkMode() ? 'border-white/10 bg-[#0d1017]/95' : 'border-slate-200/75 bg-white/96'"
          data-builder-section="header"
          data-builder-label="Header"
          tabindex="0"
          (click)="onPreviewSectionClick('header', $event)"
          (keydown.enter)="onPreviewSectionClick('header', $event)"
        >
          @if (previewMode() && selectedSection() === 'header') {
            <app-sentrix-canvas-section-bar
              label="Header & navigation"
              [deviceScope]="sectionDeviceScope('header')"
              (action)="emitSectionQuickAction('header', $event)"
            />
          }

          @if (isMobileView()) {
            <!-- ======== MOBILE APP HEADER (REFERENCE IMAGE 2) ======== -->
            <div class="px-3.5 pt-2.5 pb-2.5 space-y-2.5">
              <!-- Row 1: Hamburger + Brand Lockup + Wishlist / Cart / Theme -->
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    (click)="mobileDrawerOpen.set(true)"
                    [attr.aria-label]="isBn() ? 'মেনু খুলুন' : 'Open navigation menu'"
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors"
                    [class]="effectiveDarkMode() ? 'text-slate-100 hover:bg-white/10' : 'text-slate-800 hover:bg-slate-100'"
                  >
                    <mat-icon class="!text-[23px] !w-6 !h-6">menu</mat-icon>
                  </button>

                  <button type="button" (click)="openHome()" class="min-w-0 focus:outline-none">
                    <app-sentrix-brand-logo
                      [brandName]="resolvedBrandName()"
                      [logoUrl]="cfg().sections.header.logoUrl"
                      [brandDisplay]="cfg().sections.header.brandDisplay"
                      [logoHeight]="34"
                      [primaryColor]="primaryColor()"
                      [darkSurface]="effectiveDarkMode()"
                      [inlineName]="true"
                      [tagline]="isBn() ? 'বিশ্বস্ত অনলাইন শপ' : 'Your Trusted Online Store'"
                    />
                  </button>
                </div>

                <!-- Mobile Header Right Icons: Notifications + Cart + Light/Dark Mode -->
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    (click)="openNotifDrawer()"
                    [attr.aria-label]="isBn() ? 'আপডেট ও অফার' : 'Store Updates & Offers'"
                    class="sc-icon-hover relative flex h-9 w-9 items-center justify-center rounded-full border"
                    [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.05] text-slate-200' : 'border-slate-200/90 bg-white text-slate-700'"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">notifications_none</mat-icon>
                    @if (unreadBroadcastCount() > 0) {
                      <span
                        class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-bold text-white tabular-nums"
                        [style.background-color]="primaryColor()"
                      >
                        {{ unreadBroadcastCount() }}
                      </span>
                    }
                  </button>

                  <button
                    type="button"
                    (click)="cartDrawerOpen.set(true)"
                    [attr.aria-label]="isBn() ? 'কার্ট' : 'Open cart'"
                    class="sc-icon-hover relative flex h-9 w-9 items-center justify-center rounded-full border"
                    [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.05] text-slate-200' : 'border-slate-200/90 bg-white text-slate-700'"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">shopping_cart</mat-icon>
                    <span
                      class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-bold text-white tabular-nums"
                      [style.background-color]="primaryColor()"
                    >
                      {{ cartCount() }}
                    </span>
                  </button>

                  <button
                    type="button"
                    (click)="toggleStoreThemeMode()"
                    [attr.aria-label]="effectiveDarkMode() ? 'Light mode' : 'Dark mode'"
                    class="sc-icon-hover flex h-9 w-9 items-center justify-center rounded-full border"
                    [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.06] text-amber-300' : 'border-slate-200/90 bg-white text-slate-700'"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                      {{ effectiveDarkMode() ? 'light_mode' : 'dark_mode' }}
                    </mat-icon>
                  </button>
                </div>
              </div>

              <!-- Row 2: Full-Width Pill Search Input with Right Primary Search Button -->
              <div
                class="flex items-center overflow-hidden rounded-full border shadow-2xs"
                [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821]' : 'border-slate-200 bg-slate-50/90'"
              >
                <span class="pl-3.5 pr-1.5 flex items-center" [style.color]="primaryColor()">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">search</mat-icon>
                </span>
                <input
                  type="search"
                  [value]="searchQuery()"
                  (input)="onSearchInput($any($event.target).value)"
                  (keydown.enter)="openCatalog()"
                  [placeholder]="isBn() ? 'পণ্য, ব্র্যান্ড খুঁজুন...' : 'Search products, brands and more...'"
                  class="flex-1 min-w-0 bg-transparent py-2 pr-2 text-xs focus:outline-none"
                  [class]="effectiveDarkMode() ? 'text-white placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-400'"
                />
                <button
                  type="button"
                  (click)="openCatalog()"
                  [attr.aria-label]="isBn() ? 'খুঁজুন' : 'Search'"
                  class="flex h-9 w-12 shrink-0 items-center justify-center text-white transition-opacity hover:opacity-90"
                  [style.background-color]="primaryColor()"
                >
                  <mat-icon class="!text-[19px] !w-5 !h-5">search</mat-icon>
                </button>
              </div>
            </div>
          } @else {
            <!-- ======== DESKTOP HEADER ROW 1: LOGO + PILL SEARCH + ICON CIRCLES (REF 1) ======== -->
            <div [class]="containerClass() + ' flex items-center justify-between gap-6 py-3'">
              <button
                type="button"
                (click)="openHome()"
                class="shrink-0 focus:outline-none"
                [class.mx-auto]="cfg().sections.header.logoPosition === 'center'"
              >
                <app-sentrix-brand-logo
                  [brandName]="resolvedBrandName()"
                  [logoUrl]="cfg().sections.header.logoUrl"
                  [brandDisplay]="cfg().sections.header.brandDisplay"
                  [logoHeight]="cfg().sections.header.logoHeight"
                  [primaryColor]="primaryColor()"
                  [darkSurface]="effectiveDarkMode()"
                />
              </button>

              <!-- Center Rounded Pill Search Bar -->
              <div class="flex-1 max-w-xl">
                <div
                  class="flex w-full items-center overflow-hidden rounded-full border p-1 transition-colors"
                  [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821] focus-within:border-white/30' : 'border-slate-200/90 bg-slate-50/90 focus-within:bg-white focus-within:border-slate-300'"
                >
                  <input
                    type="search"
                    [value]="searchQuery()"
                    (input)="onSearchInput($any($event.target).value)"
                    (keydown.enter)="openCatalog()"
                    [placeholder]="isBn() ? 'পণ্য, ব্র্যান্ড বা ক্যাটাগরি খুঁজুন...' : 'Search for products, brands and more...'"
                    class="flex-1 min-w-0 bg-transparent pl-4 pr-3 py-1.5 text-xs sm:text-sm focus:outline-none"
                    [class]="effectiveDarkMode() ? 'text-white placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-400'"
                  />
                  <button
                    type="button"
                    (click)="openCatalog()"
                    [attr.aria-label]="isBn() ? 'খুঁজুন' : 'Search'"
                    class="flex h-8 w-12 shrink-0 items-center justify-center rounded-full text-white transition-opacity hover:opacity-90"
                    [style.background-color]="primaryColor()"
                  >
                    <mat-icon class="!text-[19px] !w-5 !h-5">search</mat-icon>
                  </button>
                </div>
              </div>

              <!-- Right Action Cluster: Language + Dark Mode + Wishlist + Cart + Customer Account -->
              <div class="flex items-center gap-2 shrink-0">
                @if (cfg().sections.header.showHotline && cfg().sections.header.hotlinePosition === 'header') {
                  <a
                    [href]="'tel:' + cfg().sections.header.hotlineNumber"
                    class="hidden xl:flex items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition-colors"
                    [class]="effectiveDarkMode() ? 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]' : 'border-slate-200 bg-white hover:bg-slate-50'"
                  >
                    <span
                      class="flex h-7 w-7 items-center justify-center rounded-lg"
                      [style.background-color]="primarySoft()"
                      [style.color]="primaryColor()"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4">call</mat-icon>
                    </span>
                    <span class="leading-tight">
                      <span class="block text-[9.5px] font-semibold opacity-65">{{ cfg().sections.header.hotlineLabel }}</span>
                      <span class="block text-xs font-extrabold tabular-nums">{{ cfg().sections.header.hotlineNumber }}</span>
                    </span>
                  </a>
                }

                <!-- Language Switcher (Moved to Main Header for Permanent Visibility) -->
                <button
                  type="button"
                  (click)="toggleLanguage.emit()"
                  [title]="isBn() ? 'ভাষা পরিবর্তন করুন' : 'Switch Language'"
                  class="sc-icon-hover inline-flex h-10 items-center gap-1 rounded-xl border px-2.5 text-[11.5px] font-bold whitespace-nowrap"
                  [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200' : 'border-slate-200/90 bg-white text-slate-700'"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 opacity-80">translate</mat-icon>
                  <span>{{ isBn() ? 'বাংলা' : 'EN' }}</span>
                </button>

                <!-- Dark / Light Mode Toggle (Moved to Main Header) -->
                <button
                  type="button"
                  (click)="toggleStoreThemeMode()"
                  [attr.aria-label]="effectiveDarkMode() ? 'Switch to light mode' : 'Switch to dark mode'"
                  [title]="effectiveDarkMode() ? (isBn() ? 'লাইট মোড' : 'Light Mode') : (isBn() ? 'ডার্ক মোড' : 'Dark Mode')"
                  class="sc-icon-hover flex h-10 w-10 items-center justify-center rounded-full border"
                  [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.06] text-amber-300' : 'border-slate-200/90 bg-white text-slate-700'"
                >
                  <mat-icon class="!text-[19px] !w-5 !h-5">
                    {{ effectiveDarkMode() ? 'light_mode' : 'dark_mode' }}
                  </mat-icon>
                </button>

                <!-- Store Updates & Offers Bell -->
                <button
                  type="button"
                  (click)="openNotifDrawer()"
                  [attr.aria-label]="isBn() ? 'আপডেট ও অফার' : 'Store Updates & Offers'"
                  [title]="isBn() ? 'আপডেট ও অফার' : 'Store Updates & Offers'"
                  class="sc-icon-hover relative flex h-10 w-10 items-center justify-center rounded-full border"
                  [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200' : 'border-slate-200/90 bg-white text-slate-700'"
                >
                  <mat-icon class="!text-[19px] !w-5 !h-5">notifications_none</mat-icon>
                  @if (unreadBroadcastCount() > 0) {
                    <span
                      class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums"
                      [style.background-color]="primaryColor()"
                    >
                      {{ unreadBroadcastCount() }}
                    </span>
                  }
                </button>

                <!-- Wishlist -->
                <button
                  type="button"
                  (click)="toggleWishlistFilter()"
                  [attr.aria-label]="isBn() ? 'উইশলিস্ট' : 'Wishlist'"
                  class="sc-icon-hover relative flex h-10 w-10 items-center justify-center rounded-full border"
                  [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200' : 'border-slate-200/90 bg-white text-slate-700'"
                >
                  <mat-icon class="!text-[19px] !w-5 !h-5">favorite_border</mat-icon>
                  <span
                    class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums"
                    [style.background-color]="primaryColor()"
                  >
                    {{ wishlistIds().size }}
                  </span>
                </button>

                <!-- Cart -->
                <button
                  type="button"
                  (click)="cartDrawerOpen.set(true)"
                  [attr.aria-label]="isBn() ? 'কার্ট দেখুন' : 'Open cart'"
                  class="sc-icon-hover relative flex h-10 w-10 items-center justify-center rounded-full border"
                  [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200' : 'border-slate-200/90 bg-white text-slate-700'"
                >
                  <mat-icon class="!text-[19px] !w-5 !h-5">shopping_cart</mat-icon>
                  <span
                    class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums"
                    [style.background-color]="primaryColor()"
                  >
                    {{ cartCount() }}
                  </span>
                </button>

                <!-- Customer Account / Profile Dropdown -->
                <div class="relative">
                  @if (customerAuth.isLoggedIn()) {
                    <button
                      type="button"
                      (click)="accountDropdownOpen.set(!accountDropdownOpen())"
                      class="flex h-10 items-center gap-2 rounded-xl border px-2.5 text-left transition-all"
                      [class]="
                        accountDropdownOpen()
                          ? ''
                          : effectiveDarkMode()
                            ? 'border-white/15 bg-white/[0.04] hover:border-white/25'
                            : 'border-slate-200/90 bg-white hover:border-slate-300'
                      "
                      [style.background-color]="accountDropdownOpen() ? primarySoft() : ''"
                      [style.border-color]="accountDropdownOpen() ? primaryColor() : ''"
                    >
                      <span
                        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                        [style.background-color]="primaryColor()"
                      >
                        {{ customerAuth.initials() }}
                      </span>
                      <span class="hidden sm:block leading-tight max-w-[105px]">
                        <span class="block text-[11.5px] font-bold truncate" [style.color]="primaryColor()">
                          {{ customerAuth.displayName() }}
                        </span>
                        <span class="block text-[10px] opacity-65">
                          {{ isBn() ? 'আমার অ্যাকাউন্ট' : 'My Account' }}
                        </span>
                      </span>
                      <mat-icon class="!text-[16px] !w-4 !h-4 opacity-70">
                        {{ accountDropdownOpen() ? 'expand_less' : 'expand_more' }}
                      </mat-icon>
                    </button>

                    @if (accountDropdownOpen()) {
                      <div
                        class="absolute right-0 top-12 z-50 w-52 rounded-2xl border py-2 shadow-xl"
                        [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821] text-slate-100' : 'border-slate-200/90 bg-white text-slate-800'"
                      >
                        <button
                          type="button"
                          (click)="openCustomerPortal('dashboard')"
                          class="flex w-full items-center gap-2.5 px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                        >
                          <mat-icon class="!text-[17px] !w-4 !h-4 opacity-75">grid_view</mat-icon>
                          <span>{{ isBn() ? 'ড্যাশবোর্ড' : 'Dashboard' }}</span>
                        </button>
                        <button
                          type="button"
                          (click)="openCustomerPortal('orders')"
                          class="flex w-full items-center gap-2.5 px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                        >
                          <mat-icon class="!text-[17px] !w-4 !h-4 opacity-75">inventory_2</mat-icon>
                          <span>{{ isBn() ? 'অর্ডার হিস্ট্রি' : 'Order History' }}</span>
                        </button>
                        <button
                          type="button"
                          (click)="openCustomerPortal('profile')"
                          class="flex w-full items-center gap-2.5 px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                        >
                          <mat-icon class="!text-[17px] !w-4 !h-4 opacity-75">person_outline</mat-icon>
                          <span>{{ isBn() ? 'আমার প্রোফাইল' : 'My Profile' }}</span>
                        </button>
                        <button
                          type="button"
                          (click)="openCustomerPortal('password')"
                          class="flex w-full items-center gap-2.5 px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
                        >
                          <mat-icon class="!text-[17px] !w-4 !h-4 opacity-75">vpn_key</mat-icon>
                          <span>{{ isBn() ? 'পাসওয়ার্ড পরিবর্তন' : 'Change Password' }}</span>
                        </button>
                        <div class="my-1 border-t" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'"></div>
                        <button
                          type="button"
                          (click)="openAuthModal('logout')"
                          class="flex w-full items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-rose-500 transition-colors hover:bg-rose-500/10"
                        >
                          <mat-icon class="!text-[17px] !w-4 !h-4">logout</mat-icon>
                          <span>{{ isBn() ? 'লগআউট' : 'Log Out' }}</span>
                        </button>
                      </div>
                    }
                  } @else {
                    <button
                      type="button"
                      (click)="openAuthModal('login')"
                      [attr.aria-label]="isBn() ? 'লগইন / অ্যাকাউন্ট' : 'Sign In / Account'"
                      [title]="isBn() ? 'লগইন / সাইন আপ' : 'Sign In / Sign Up'"
                      class="sc-icon-hover flex h-10 w-10 items-center justify-center rounded-full border"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200' : 'border-slate-200/90 bg-white text-slate-700'"
                    >
                      <mat-icon class="!text-[19px] !w-5 !h-5">person_outline</mat-icon>
                    </button>
                  }
                </div>
              </div>
            </div>

            <!-- ======== DESKTOP HEADER ROW 2: ALL CATEGORIES (SLEEK ROUNDED-XL) + NAV LINKS + HOTLINE ======== -->
            <div class="border-t" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
              <div [class]="containerClass() + ' flex items-center justify-between gap-4 py-2'">
                <div class="flex items-center gap-6 overflow-x-auto no-scrollbar">
                  @if (cfg().sections.header.showCategoriesDropdown) {
                    <div class="relative shrink-0">
                      <button
                        type="button"
                        (click)="catDropdownOpen.set(!catDropdownOpen())"
                        class="inline-flex items-center justify-between gap-4 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
                        [style.background-color]="cfg().sections.header.navBarColor || primaryColor()"
                      >
                        <span class="inline-flex items-center gap-2">
                          <mat-icon class="!text-[16px] !w-4 !h-4">grid_view</mat-icon>
                          <span>{{ cfg().sections.header.dropdownLabel || (isBn() ? 'সব ক্যাটাগরি' : 'All Categories') }}</span>
                        </span>
                        <mat-icon class="!text-[16px] !w-4 !h-4">expand_more</mat-icon>
                      </button>
                    </div>
                  }

                  <nav class="flex items-center gap-6 text-[13px] font-semibold whitespace-nowrap">
                    @for (nav of resolvedNavLinks(); track nav.label) {
                      <button
                        type="button"
                        (click)="navigateTarget(nav.target)"
                        class="relative py-1.5 transition-colors whitespace-nowrap shrink-0"
                        [class]="
                          isNavActive(nav.target)
                            ? ''
                            : effectiveDarkMode()
                              ? 'text-slate-300 hover:text-white'
                              : 'text-slate-700 hover:text-slate-950'
                        "
                        [style.color]="isNavActive(nav.target) ? primaryColor() : ''"
                      >
                        <span>{{ nav.label }}</span>
                        @if (isNavActive(nav.target)) {
                          <span
                            class="absolute bottom-0 left-0 right-0 h-0.5 rounded-full"
                            [style.background-color]="primaryColor()"
                          ></span>
                        }
                      </button>
                    }
                  </nav>
                </div>

                @if (cfg().sections.header.showHotline && (cfg().sections.header.hotlinePosition === 'main_nav' || cfg().sections.header.hotlinePosition === 'both')) {
                  <a
                    [href]="'tel:' + cfg().sections.header.hotlineNumber"
                    class="hidden lg:inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-1.5 transition-colors whitespace-nowrap shrink-0"
                    [class]="effectiveDarkMode() ? 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]' : 'border-slate-200/90 bg-white shadow-2xs hover:bg-slate-50'"
                  >
                    <span
                      class="flex h-7 w-7 items-center justify-center rounded-lg"
                      [style.background-color]="primarySoft()"
                      [style.color]="primaryColor()"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4">call</mat-icon>
                    </span>
                    <span class="leading-tight text-left">
                      <span class="block text-[9.5px] font-semibold opacity-65">{{ cfg().sections.header.hotlineLabel }}</span>
                      <span class="block text-xs font-extrabold tabular-nums" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                        {{ cfg().sections.header.hotlineNumber }}
                      </span>
                    </span>
                  </a>
                }
              </div>
            </div>

            <!-- Dropdown Popover for All Categories -->
            @if (catDropdownOpen()) {
              <div [class]="containerClass() + ' relative'">
                <div
                  class="absolute left-4 top-0 z-40 w-64 rounded-2xl border shadow-xl py-2"
                  [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821]' : 'border-slate-200 bg-white'"
                >
                  @for (cat of categories().slice(0, 10); track cat.id) {
                    <button
                      type="button"
                      (click)="selectCategoryAndBrowse(cat.id)"
                      class="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium transition-colors"
                      [class]="effectiveDarkMode() ? 'text-slate-200 hover:bg-white/[0.06]' : 'text-slate-700 hover:bg-slate-50'"
                    >
                      <span class="flex items-center gap-2.5 min-w-0">
                        @if (cat.imageUrl) {
                          <img [src]="cat.imageUrl" [alt]="cat.name" class="h-6 w-6 rounded-full object-cover shrink-0" referrerpolicy="no-referrer" />
                        } @else {
                          <mat-icon class="!text-[15px] !w-4 !h-4 shrink-0" [style.color]="primaryColor()">category</mat-icon>
                        }
                        <span class="truncate">{{ cat.name }}</span>
                      </span>
                      <mat-icon class="!text-[15px] !w-4 !h-4 opacity-45 shrink-0">chevron_right</mat-icon>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="selectCategoryAndBrowse('ALL')"
                    class="mt-1 flex w-full items-center gap-2 border-t px-4 py-2.5 text-xs font-bold"
                    [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'"
                    [style.color]="primaryColor()"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">grid_view</mat-icon>
                    <span>{{ isBn() ? 'সব ক্যাটাগরি দেখুন' : 'View All Categories' }}</span>
                  </button>
                </div>
              </div>
            }
          }
        </header>
      }

      <!-- ==================== 3. OPTIONAL NEWS TICKER ==================== -->
      @if (cfg().sections.newsTicker.visible && isVisibleOnCurrentDevice('newsTicker') && cfg().sections.newsTicker.content.messages.length > 0 && activePage() === 'home') {
        <div
          class="builder-section-frame overflow-hidden py-2 text-xs font-semibold"
          [class.is-preview-clickable]="previewMode()"
          [class.is-selected]="previewMode() && selectedSection() === 'newsTicker'"
          [style.background-color]="cfg().sections.newsTicker.style.bgColor"
          [style.color]="cfg().sections.newsTicker.style.textColor"
          [style.--ticker-speed]="cfg().sections.newsTicker.style.speedSeconds + 's'"
          data-builder-section="newsTicker"
          data-builder-label="News ticker"
          tabindex="0"
          (click)="onPreviewSectionClick('newsTicker', $event)"
          (keydown.enter)="onPreviewSectionClick('newsTicker', $event)"
        >
          @if (previewMode() && selectedSection() === 'newsTicker') {
            <app-sentrix-canvas-section-bar
              label="News ticker"
              [deviceScope]="sectionDeviceScope('newsTicker')"
              (action)="emitSectionQuickAction('newsTicker', $event)"
            />
          }
          <div
            class="sentrix-ticker-track gap-10"
            [class.dir-right]="cfg().sections.newsTicker.advanced.direction === 'right'"
            [class.pause-hover]="cfg().sections.newsTicker.advanced.pauseOnHover"
          >
            @for (msg of tickerRepeatedMessages(); track $index) {
              <span class="whitespace-nowrap inline-flex items-center gap-2">{{ msg }}</span>
            }
          </div>
        </div>
      }

      <!-- ==================== MAIN STOREFRONT BODY ==================== -->
      <main [class]="(isMobileView() ? 'w-full px-3.5' : containerClass()) + ' flex-1 w-full'">
        @if (activePage() === 'home') {
          <!-- ======================================================== -->
          <!-- PAGE 1: SENTRIX COMMERCE HOMEPAGE (DESKTOP REF 1 + MOBILE REF 2) -->
          <!-- ======================================================== -->
          <div [class]="isMobileView() ? 'py-3 space-y-6' : 'py-5 space-y-9'">
            @for (secId of orderedHomeSections(); track secId) {
              @switch (secId) {
                <!-- ==================== 1. HERO BENTO ==================== -->
                @case ('hero') {
                  @if (cfg().sections.hero.visible && isVisibleOnCurrentDevice('hero')) {
                    <section
                      class="builder-section-frame"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'hero'"
                      data-builder-section="hero"
                      data-builder-label="Hero"
                      tabindex="0"
                      (click)="onPreviewSectionClick('hero', $event)"
                      (keydown.enter)="onPreviewSectionClick('hero', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'hero') {
                        <app-sentrix-canvas-section-bar
                          label="Hero"
                          [reorderable]="true"
                          [deviceScope]="sectionDeviceScope('hero')"
                          (action)="emitSectionQuickAction('hero', $event)"
                        />
                      }

                      <div
                        class="grid gap-3.5 items-stretch"
                        [class]="isMobileView() ? 'grid-cols-1' : 'grid-cols-12'"
                      >
                        <!-- Main Hero Banner -->
                        <div
                          [class]="
                            isMobileView()
                              ? 'col-span-1'
                              : cfg().sections.hero.content.showSideBanners
                                ? 'col-span-12 lg:col-span-8'
                                : 'col-span-12'
                          "
                          class="relative overflow-hidden rounded-2xl flex items-center shadow-sm"
                          [style.min-height.px]="isMobileView() ? (cfg().sections.hero.advanced.mobileSectionHeight || 215) : (cfg().sections.hero.advanced.sectionHeight || 390)"
                        >
                          <img
                            [src]="resolvedHeroImage()"
                            [alt]="cfg().sections.hero.content.title"
                            fetchpriority="high"
                            decoding="async"
                            class="absolute inset-0 h-full w-full object-cover"
                            [style.object-position]="resolvedHeroObjectPosition()"
                            referrerpolicy="no-referrer"
                          />
                          <div
                            class="absolute inset-0"
                            [style.background-color]="cfg().sections.hero.style.overlayColor"
                            [style.opacity]="cfg().sections.hero.style.overlayOpacity / 100"
                          ></div>
                          <div class="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent"></div>

                          <div
                            class="relative z-10 w-full"
                            [class]="
                              (isMobileView() ? 'p-4 pb-8 space-y-2.5 max-w-[76%]' : 'p-8 sm:p-10 pb-11 space-y-4') +
                              ' ' +
                              (cfg().sections.hero.style.contentAlign === 'center'
                                ? 'text-center mx-auto flex flex-col items-center'
                                : cfg().sections.hero.style.contentAlign === 'right'
                                  ? 'text-right ml-auto flex flex-col items-end'
                                  : 'text-left')
                            "
                            [class.max-w-md]="!isMobileView() && cfg().sections.hero.style.textWidth === 'narrow'"
                            [class.max-w-lg]="!isMobileView() && cfg().sections.hero.style.textWidth === 'standard'"
                          >
                            @if (cfg().sections.hero.content.showBadge && cfg().sections.hero.content.badgeText) {
                              <span
                                class="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-xs"
                                [style.background-color]="cfg().sections.hero.style.badgeColor || primaryColor()"
                              >
                                <mat-icon class="!text-[13px] !w-3.5 !h-3.5">local_fire_department</mat-icon>
                                <span>{{ cfg().sections.hero.content.badgeText }}</span>
                              </span>
                            }

                            <h1
                              class="font-extrabold tracking-tight leading-[1.1] text-balance"
                              [style.color]="cfg().sections.hero.style.titleColor"
                              [style.font-size.px]="isMobileView() ? (cfg().sections.hero.style.mobileTitleSize || 23) : cfg().sections.hero.style.titleSize"
                              [style.text-shadow]="cfg().sections.hero.style.textShadow ? '0 2px 14px rgba(0,0,0,0.45)' : 'none'"
                            >
                              {{ cfg().sections.hero.content.title }}
                            </h1>

                            <p
                              class="leading-relaxed"
                              [class]="isMobileView() ? 'text-[11px] line-clamp-2' : 'text-xs sm:text-sm max-w-md'"
                              [style.color]="cfg().sections.hero.style.subtitleColor"
                            >
                              {{ cfg().sections.hero.content.subtitle }}
                            </p>

                            <div class="pt-0.5">
                              <button
                                type="button"
                                (click)="navigateTarget(cfg().sections.hero.content.buttonTarget)"
                                class="inline-flex items-center gap-1.5 rounded-xl font-bold text-white shadow-md transition-transform hover:scale-[1.02]"
                                [class]="isMobileView() ? 'px-4 py-1.5 text-[11.5px]' : 'px-6 py-2.5 text-xs sm:text-sm'"
                                [style.background-color]="heroButtonColor()"
                              >
                                @if (!isMobileView()) {
                                  <mat-icon class="!text-[17px] !w-4 !h-4">shopping_cart</mat-icon>
                                }
                                <span>{{ cfg().sections.hero.content.buttonText || (isBn() ? 'শপিং করুন' : 'Shop Now') }}</span>
                                @if (isMobileView()) {
                                  <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                                }
                              </button>
                            </div>
                          </div>

                          <!-- Carousel Pagination Dots -->
                          <div class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5">
                            <span class="h-1.5 w-5 rounded-full" [style.background-color]="primaryColor()"></span>
                            <span class="h-1.5 w-1.5 rounded-full bg-white/60"></span>
                            <span class="h-1.5 w-1.5 rounded-full bg-white/40"></span>
                          </div>
                        </div>

                        <!-- 2 Side Promo Banners -->
                        @if (cfg().sections.hero.content.showSideBanners && cfg().sections.hero.content.sideBanners.length > 0 && (!isMobileView() || cfg().sections.hero.content.showSideBannersOnMobile !== false)) {
                          <div
                            class="grid gap-3"
                            [class]="isMobileView() ? 'grid-cols-2' : 'col-span-12 lg:col-span-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-1'"
                          >
                            @for (sb of cfg().sections.hero.content.sideBanners.slice(0, 2); track sb.id) {
                              <button
                                type="button"
                                (click)="navigateTarget(sb.target)"
                                class="group relative overflow-hidden rounded-2xl border text-left flex flex-col justify-between transition-transform hover:-translate-y-0.5"
                                [class]="
                                  (isMobileView() ? 'p-3 min-h-[118px]' : 'p-5 min-h-[185px]') +
                                  ' ' +
                                  (effectiveDarkMode() ? 'border-white/10' : 'border-slate-200/75')
                                "
                                [style.background-color]="effectiveDarkMode() ? '#171b26' : sb.bgTone"
                              >
                                <img
                                  [src]="sb.imageUrl"
                                  [alt]="sb.title"
                                  loading="lazy"
                                  decoding="async"
                                  class="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                  referrerpolicy="no-referrer"
                                />
                                <div
                                  class="absolute inset-0"
                                  [class]="effectiveDarkMode() ? 'bg-gradient-to-r from-[#0d1017]/92 via-[#0d1017]/72 to-transparent' : 'bg-gradient-to-r from-white/94 via-white/72 to-transparent'"
                                ></div>
                                <div class="relative z-10 space-y-1" [class]="isMobileView() ? 'max-w-[78%]' : 'max-w-[66%]'">
                                  <span
                                    class="inline-block font-extrabold uppercase tracking-wider"
                                    [class]="isMobileView() ? 'text-[8.5px]' : 'text-[10px]'"
                                    [style.color]="primaryColor()"
                                  >
                                    {{ sb.tag }}
                                  </span>
                                  <h3
                                    class="font-extrabold leading-tight"
                                    [class]="(isMobileView() ? 'text-[13px]' : 'text-lg') + ' ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                                  >
                                    {{ sb.title }}
                                  </h3>
                                  <p
                                    class="font-medium line-clamp-1"
                                    [class]="(isMobileView() ? 'text-[9.5px]' : 'text-xs') + ' ' + (effectiveDarkMode() ? 'text-slate-300' : 'text-slate-600')"
                                  >
                                    {{ sb.subtitle }}
                                  </p>
                                </div>
                                <div class="relative z-10 mt-2.5 flex flex-wrap items-center gap-1.5">
                                  <span
                                    class="rounded-lg font-extrabold text-white"
                                    [class]="isMobileView() ? 'px-2 py-0.5 text-[8.5px]' : 'px-2.5 py-0.5 text-[10px]'"
                                    [style.background-color]="primaryColor()"
                                  >
                                    {{ sb.discountBadge }}
                                  </span>
                                  <span
                                    class="inline-flex items-center gap-0.5 font-bold underline underline-offset-2"
                                    [class]="(isMobileView() ? 'text-[9.5px]' : 'text-xs') + ' ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                                  >
                                    <span>{{ sb.ctaLabel }}</span>
                                    <mat-icon class="!text-[12px] !w-3 !h-3">arrow_forward</mat-icon>
                                  </span>
                                </div>
                              </button>
                            }
                          </div>
                        }
                      </div>
                    </section>
                  }
                }

                <!-- ==================== 2. TRUST BADGES STRIP (MULTI-COLOR ICONS + SOFT BOTTOM SHADOW + MOBILE GPU MARQUEE) ==================== -->
                @case ('trustBadges') {
                  @if (cfg().sections.trustBadges.visible && isVisibleOnCurrentDevice('trustBadges') && cfg().sections.trustBadges.badges.length > 0) {
                    <section
                      class="builder-section-frame rounded-2xl border overflow-hidden"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'trustBadges'"
                      [class]="
                        (isMobileView() ? 'py-3' : 'px-3 py-3.5') +
                        ' ' +
                        (effectiveDarkMode()
                          ? 'border-white/10 bg-[#151821] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)]'
                          : 'border-slate-200/80 bg-white shadow-[0_10px_26px_-8px_rgba(15,23,42,0.10)]')
                      "
                      data-builder-section="trustBadges"
                      data-builder-label="Trust badges"
                      tabindex="0"
                      (click)="onPreviewSectionClick('trustBadges', $event)"
                      (keydown.enter)="onPreviewSectionClick('trustBadges', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'trustBadges') {
                        <app-sentrix-canvas-section-bar
                          label="Trust badges"
                          [reorderable]="true"
                          [deviceScope]="sectionDeviceScope('trustBadges')"
                          (action)="emitSectionQuickAction('trustBadges', $event)"
                        />
                      }

                      @if (isMobileView()) {
                        <!-- Mobile GPU Infinite Right-to-Left Auto-Marquee (No 3 bullet dots!) -->
                        <div class="overflow-hidden">
                          <div class="sentrix-auto-marquee items-center" style="--marquee-speed: 22s;">
                            @for (b of repeatedTrustBadges(); track $index; let idx = $index) {
                              @let palette = trustBadgePalette(idx % cfg().sections.trustBadges.badges.length);
                              <div
                                class="flex items-center gap-2 border-r px-3.5 shrink-0"
                                [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-200/80'"
                              >
                                <span
                                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                                  [style.background-color]="effectiveDarkMode() ? palette.darkBg : palette.lightBg"
                                  [style.color]="effectiveDarkMode() ? palette.darkFg : palette.lightFg"
                                >
                                  <mat-icon class="!text-[16px] !w-4 !h-4">{{ b.icon }}</mat-icon>
                                </span>
                                <div class="min-w-0">
                                  <p class="text-[11px] font-extrabold leading-tight whitespace-nowrap" [class]="effectiveDarkMode() ? 'text-slate-100' : 'text-slate-800'">
                                    {{ b.title }}
                                  </p>
                                  <p class="text-[9.5px] leading-tight whitespace-nowrap opacity-65">
                                    {{ b.subtitle }}
                                  </p>
                                </div>
                              </div>
                            }
                          </div>
                        </div>
                      } @else {
                        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x" [class]="effectiveDarkMode() ? 'divide-white/10' : 'divide-slate-200/75'">
                          @for (b of cfg().sections.trustBadges.badges; track b.id; let idx = $index) {
                            @let palette = trustBadgePalette(idx);
                            <div class="flex items-center justify-center gap-3 px-3 py-1.5">
                              <span
                                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                                [style.background-color]="effectiveDarkMode() ? palette.darkBg : palette.lightBg"
                                [style.color]="effectiveDarkMode() ? palette.darkFg : palette.lightFg"
                              >
                                <mat-icon class="!text-[19px] !w-5 !h-5">{{ b.icon }}</mat-icon>
                              </span>
                              <div class="min-w-0">
                                <p class="text-xs font-extrabold truncate" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                                  {{ b.title }}
                                </p>
                                <p class="text-[11px] truncate" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                                  {{ b.subtitle }}
                                </p>
                              </div>
                            </div>
                          }
                        </div>
                      }
                    </section>
                  }
                }

                <!-- ==================== 3. SHOP BY CATEGORIES (MOBILE AUTO-SLIDE WHEN > 4) ==================== -->
                @case ('categories') {
                  @if (cfg().sections.categories.visible && isVisibleOnCurrentDevice('categories') && displayCategories().length > 0) {
                    <section
                      class="builder-section-frame space-y-4"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'categories'"
                      data-builder-section="categories"
                      data-builder-label="Categories"
                      tabindex="0"
                      (click)="onPreviewSectionClick('categories', $event)"
                      (keydown.enter)="onPreviewSectionClick('categories', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'categories') {
                        <app-sentrix-canvas-section-bar
                          label="Categories"
                          [reorderable]="true"
                          [offsetTop]="true"
                          [deviceScope]="sectionDeviceScope('categories')"
                          (action)="emitSectionQuickAction('categories', $event)"
                        />
                      }
                      <div class="flex items-center justify-between gap-4">
                        <div>
                          <h2
                            class="font-extrabold tracking-tight"
                            [class]="(isMobileView() ? 'text-[16px]' : 'text-lg sm:text-xl') + ' ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                          >
                            {{ cfg().sections.sectionHeadings.categories.heading }}
                          </h2>
                          @if (cfg().sections.sectionHeadings.categories.subtitle) {
                            <p class="text-xs mt-0.5" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                              {{ cfg().sections.sectionHeadings.categories.subtitle }}
                            </p>
                          }
                        </div>
                        <button
                          type="button"
                          (click)="selectCategoryAndBrowse('ALL')"
                          class="inline-flex items-center gap-1 text-xs font-bold transition-colors hover:underline whitespace-nowrap"
                          [style.color]="primaryColor()"
                        >
                          <span>{{ cfg().sections.sectionHeadings.categories.linkLabel }}</span>
                          <mat-icon class="!text-[15px] !w-4 !h-4">{{ isMobileView() ? 'chevron_right' : 'arrow_forward' }}</mat-icon>
                        </button>
                      </div>

                      @if (isMobileView()) {
                        @if (displayCategories().length > 4) {
                          <!-- Mobile Smooth GPU Infinite Marquee when > 4 categories -->
                          <div class="overflow-hidden -mx-1 px-1">
                            <div class="sentrix-auto-marquee items-start gap-3" style="--marquee-speed: 24s;">
                              @for (cat of repeatedCategories(); track $index) {
                                <button
                                  type="button"
                                  (click)="selectCategoryAndBrowse(cat.id)"
                                  class="group flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center focus:outline-none"
                                >
                                  <span
                                    class="flex h-14 w-14 items-center justify-center rounded-full border p-1 shadow-2xs overflow-hidden transition-transform group-hover:scale-105"
                                    [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821]' : 'border-slate-200/90 bg-white'"
                                  >
                                    @if (cat.imageUrl) {
                                      <img [src]="cat.imageUrl" [alt]="cat.name" loading="lazy" decoding="async" class="h-full w-full object-cover rounded-full" referrerpolicy="no-referrer" />
                                    } @else {
                                      <mat-icon class="!text-[22px] !w-6 !h-6" [style.color]="primaryColor()">category</mat-icon>
                                    }
                                  </span>
                                  <span class="text-[10.5px] font-semibold leading-tight line-clamp-1 w-full" [class]="effectiveDarkMode() ? 'text-slate-200' : 'text-slate-700'">
                                    {{ cat.name }}
                                  </span>
                                </button>
                              }
                            </div>
                          </div>
                        } @else {
                          <!-- Static 5-Slot Row when <= 4 Categories -->
                          <div class="grid grid-cols-5 gap-2">
                            @for (cat of displayCategories(); track cat.id) {
                              <button
                                type="button"
                                (click)="selectCategoryAndBrowse(cat.id)"
                                class="group flex flex-col items-center gap-1.5 text-center focus:outline-none"
                              >
                                <span
                                  class="flex h-14 w-14 items-center justify-center rounded-full border p-1 shadow-2xs overflow-hidden transition-transform group-hover:scale-105"
                                  [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821]' : 'border-slate-200/90 bg-white'"
                                >
                                  @if (cat.imageUrl) {
                                    <img [src]="cat.imageUrl" [alt]="cat.name" loading="lazy" decoding="async" class="h-full w-full object-cover rounded-full" referrerpolicy="no-referrer" />
                                  } @else {
                                    <mat-icon class="!text-[22px] !w-6 !h-6" [style.color]="primaryColor()">category</mat-icon>
                                  }
                                </span>
                                <span class="text-[10.5px] font-semibold leading-tight line-clamp-1" [class]="effectiveDarkMode() ? 'text-slate-200' : 'text-slate-700'">
                                  {{ cat.name }}
                                </span>
                              </button>
                            }
                            <button
                              type="button"
                              (click)="selectCategoryAndBrowse('ALL')"
                              class="group flex flex-col items-center gap-1.5 text-center focus:outline-none"
                            >
                              <span
                                class="flex h-14 w-14 items-center justify-center rounded-full border p-1 shadow-2xs transition-transform group-hover:scale-105"
                                [style.background-color]="primarySoft()"
                                [class]="effectiveDarkMode() ? 'border-white/15' : 'border-black/[0.05]'"
                              >
                                <mat-icon class="!text-[24px] !w-6 !h-6" [style.color]="primaryColor()">grid_view</mat-icon>
                              </span>
                              <span class="text-[10.5px] font-semibold leading-tight" [class]="effectiveDarkMode() ? 'text-slate-200' : 'text-slate-700'">
                                {{ isBn() ? 'আরও' : 'More' }}
                              </span>
                            </button>
                          </div>
                        }
                      } @else {
                        <!-- Desktop Circular Framed Rings -->
                        <div class="flex flex-wrap items-start gap-5 sm:gap-7">
                          @for (cat of displayCategories(); track cat.id) {
                            <button
                              type="button"
                              (click)="selectCategoryAndBrowse(cat.id)"
                              class="group flex w-[92px] sm:w-[104px] flex-col items-center gap-2.5 text-center focus:outline-none"
                            >
                              <span
                                class="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full border p-1.5 shadow-xs transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-md overflow-hidden"
                                [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821] group-hover:border-white/30' : 'border-slate-200/90 bg-white'"
                              >
                                @if (cat.imageUrl) {
                                  <img [src]="cat.imageUrl" [alt]="cat.name" loading="lazy" decoding="async" class="h-full w-full object-cover rounded-full" referrerpolicy="no-referrer" />
                                } @else {
                                  <mat-icon class="!text-[30px] !w-8 !h-8" [style.color]="primaryColor()">category</mat-icon>
                                }
                              </span>
                              <span
                                class="text-xs font-bold leading-tight line-clamp-2"
                                [class]="effectiveDarkMode() ? 'text-slate-200 group-hover:text-white' : 'text-slate-800 group-hover:text-slate-950'"
                              >
                                {{ cat.name }}
                              </span>
                            </button>
                          }
                        </div>
                      }
                    </section>
                  }
                }

                <!-- ==================== 4. FLASH SALE (ISOLATED SENTRIX COUNTDOWN COMPONENT) ==================== -->
                @case ('flashSale') {
                  @if (cfg().sections.flashSale.visible && isVisibleOnCurrentDevice('flashSale')) {
                    <section
                      id="flash-sale"
                      class="builder-section-frame space-y-7"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'flashSale'"
                      data-builder-section="flashSale"
                      data-builder-label="Flash sale"
                      tabindex="0"
                      (click)="onPreviewSectionClick('flashSale', $event)"
                      (keydown.enter)="onPreviewSectionClick('flashSale', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'flashSale') {
                        <app-sentrix-canvas-section-bar
                          label="Flash sale"
                          [reorderable]="true"
                          [offsetTop]="true"
                          [deviceScope]="sectionDeviceScope('flashSale')"
                          (action)="emitSectionQuickAction('flashSale', $event)"
                        />
                      }

                      @if (isMobileView()) {
                        <div
                          class="relative overflow-hidden rounded-2xl px-4 py-4 text-white shadow-md"
                          [style.background]="'linear-gradient(115deg, ' + primaryColor() + ' 0%, ' + flashBannerDeepColor() + ' 55%, ' + primaryColor() + ' 100%)'"
                        >
                          <div class="relative z-10 flex items-center justify-between gap-3">
                            <div class="min-w-0 space-y-1">
                              <h2 class="inline-flex items-center gap-1 text-lg font-black tracking-tight leading-none">
                                <mat-icon class="!text-[19px] !w-5 !h-5 text-amber-300">bolt</mat-icon>
                                <span>{{ cfg().sections.flashSale.bannerTitle }}</span>
                              </h2>
                              <p class="text-[10.5px] text-white/90 line-clamp-1">
                                {{ cfg().sections.flashSale.bannerSubtitle }}
                              </p>
                            </div>

                            <app-sentrix-countdown
                              [endTime]="cfg().sections.flashSale.endTime"
                              [primaryColor]="primaryColor()"
                              [isBn]="isBn()"
                              variant="mobile_banner"
                            />
                          </div>

                          <div class="relative z-10 mt-3 flex justify-center">
                            <button
                              type="button"
                              (click)="openCatalogOnSale()"
                              class="inline-flex items-center gap-1 rounded-xl bg-white px-5 py-1.5 text-xs font-extrabold shadow-sm transition-transform hover:scale-[1.02]"
                              [style.color]="primaryColor()"
                            >
                              <span>{{ cfg().sections.flashSale.cardCtaLabel || (isBn() ? 'শপিং করুন' : 'Shop Now') }}</span>
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">arrow_forward</mat-icon>
                            </button>
                          </div>
                        </div>
                      } @else {
                        @if (cfg().sections.flashSale.showTopBanner) {
                          <div
                            class="relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10 sm:py-9 text-center text-white shadow-md"
                            [style.background]="'linear-gradient(110deg, ' + primaryColor() + ' 0%, ' + flashBannerDeepColor() + ' 55%, ' + primaryColor() + ' 100%)'"
                          >
                            <div class="relative z-10 mx-auto max-w-2xl space-y-2.5">
                              <h2 class="text-2xl sm:text-4xl font-black tracking-tight">
                                {{ cfg().sections.flashSale.bannerTitle }}
                              </h2>
                              <p class="text-xs sm:text-sm text-white/90">
                                {{ cfg().sections.flashSale.bannerSubtitle }}
                              </p>

                              <app-sentrix-countdown
                                [endTime]="cfg().sections.flashSale.endTime"
                                [primaryColor]="primaryColor()"
                                [isBn]="isBn()"
                                variant="desktop_banner"
                              />
                            </div>
                          </div>
                        }

                        @if (flashSaleProducts().length > 0) {
                          <div class="space-y-4">
                            <div class="flex items-center justify-between">
                              <h2 class="text-lg sm:text-xl font-extrabold tracking-tight" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                                {{ isBn() ? 'ফ্ল্যাশ সেল' : 'Flash Sale' }}
                              </h2>
                              <button
                                type="button"
                                (click)="openCatalogOnSale()"
                                class="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                                [style.color]="primaryColor()"
                              >
                                <span>{{ isBn() ? 'সব দেখুন' : 'View All' }}</span>
                                <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                              </button>
                            </div>

                            <div class="grid gap-4 grid-cols-12 items-stretch">
                              <div class="col-span-12 lg:col-span-3 relative overflow-hidden rounded-2xl bg-[#14151a] p-5 text-white flex flex-col justify-between min-h-[340px]">
                                <img
                                  [src]="cfg().sections.flashSale.cardBackdropImage"
                                  alt="Flash Sale"
                                  loading="lazy"
                                  decoding="async"
                                  class="absolute inset-0 h-full w-full object-cover opacity-45"
                                  referrerpolicy="no-referrer"
                                />
                                <div class="absolute inset-0 bg-gradient-to-b from-black/75 via-black/55 to-black/88"></div>

                                <div class="relative z-10 space-y-3">
                                  <span class="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 text-[10.5px] font-bold text-slate-900 shadow-xs">
                                    <mat-icon class="!text-[13px] !w-3.5 !h-3.5" [style.color]="primaryColor()">bolt</mat-icon>
                                    <span>{{ cfg().sections.flashSale.cardBadge }}</span>
                                  </span>
                                  <h3 class="text-2xl font-black tracking-tight leading-none">
                                    {{ cfg().sections.flashSale.cardTitle }}
                                  </h3>
                                  <p class="text-xs leading-relaxed text-white/80">
                                    {{ cfg().sections.flashSale.cardDescription }}
                                  </p>
                                </div>

                                <div class="relative z-10 mt-5 space-y-3.5">
                                  <app-sentrix-countdown
                                    [endTime]="cfg().sections.flashSale.endTime"
                                    [primaryColor]="primaryColor()"
                                    [isBn]="isBn()"
                                    variant="desktop_card"
                                  />

                                  <button
                                    type="button"
                                    (click)="openCatalogOnSale()"
                                    class="flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-95 shadow-sm"
                                    [style.background-color]="primaryColor()"
                                  >
                                    <span>{{ cfg().sections.flashSale.cardCtaLabel }}</span>
                                    <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                                  </button>
                                </div>
                              </div>

                              <div class="col-span-12 lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                                @for (entry of flashSaleProducts().slice(0, 3); track entry.product.id) {
                                  <app-sentrix-product-card
                                    [product]="entry.product"
                                    [overridePrice]="entry.dealPrice"
                                    [currency]="currency()"
                                    [primaryColor]="primaryColor()"
                                    [darkMode]="effectiveDarkMode()"
                                    [isBn]="isBn()"
                                    [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                                    variant="flash"
                                    [ratingAvg]="ratingFor(entry.product.id).avg"
                                    [ratingCount]="ratingFor(entry.product.id).count"
                                    [soldCount]="soldCountFor(entry.product)"
                                    [wishlisted]="wishlistIds().has(entry.product.id)"
                                    (viewProduct)="openProductDetail($event)"
                                    (addToCart)="addProductToCart.emit($event)"
                                    (buyNow)="handleBuyNow($event)"
                                    (toggleWishlist)="toggleWishlist($event)"
                                  />
                                }
                              </div>
                            </div>
                          </div>
                        }
                      }
                    </section>
                  }
                }

                <!-- ==================== 5. FEATURED / POPULAR PRODUCTS ==================== -->
                @case ('featuredProducts') {
                  @if (cfg().sections.featuredProducts.visible && isVisibleOnCurrentDevice('featuredProducts') && featuredList().length > 0) {
                    <section
                      id="popular-products"
                      class="builder-section-frame space-y-4"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'featuredProducts'"
                      data-builder-section="featuredProducts"
                      data-builder-label="Featured products"
                      tabindex="0"
                      (click)="onPreviewSectionClick('featuredProducts', $event)"
                      (keydown.enter)="onPreviewSectionClick('featuredProducts', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'featuredProducts') {
                        <app-sentrix-canvas-section-bar
                          label="Featured products"
                          [reorderable]="true"
                          [offsetTop]="true"
                          [deviceScope]="sectionDeviceScope('featuredProducts')"
                          (action)="emitSectionQuickAction('featuredProducts', $event)"
                        />
                      }
                      <div class="flex items-center justify-between gap-4">
                        <div>
                          <h2
                            class="font-extrabold tracking-tight"
                            [class]="(isMobileView() ? 'text-[16px]' : 'text-lg sm:text-xl') + ' ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                          >
                            {{ cfg().sections.sectionHeadings.featured.heading }}
                          </h2>
                          @if (!isMobileView() && cfg().sections.sectionHeadings.featured.subtitle) {
                            <p class="text-xs mt-0.5" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                              {{ cfg().sections.sectionHeadings.featured.subtitle }}
                            </p>
                          }
                        </div>
                        <button
                          type="button"
                          (click)="openCatalog()"
                          class="inline-flex items-center gap-1 text-xs font-bold hover:underline whitespace-nowrap"
                          [style.color]="primaryColor()"
                        >
                          <span>{{ cfg().sections.sectionHeadings.featured.linkLabel }}</span>
                          <mat-icon class="!text-[15px] !w-4 !h-4">{{ isMobileView() ? 'chevron_right' : 'arrow_forward' }}</mat-icon>
                        </button>
                      </div>

                      <div [class]="isMobileView() ? 'grid grid-cols-2 gap-2.5' : desktopProductGridClass()">
                        @for (p of isMobileView() ? featuredList().slice(0, 4) : featuredList(); track p.id) {
                          <app-sentrix-product-card
                            [product]="p"
                            [currency]="currency()"
                            [primaryColor]="primaryColor()"
                            [darkMode]="effectiveDarkMode()"
                            [isBn]="isBn()"
                            [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                            [showArrowOnBuy]="isMobileView()"
                            [ratingAvg]="ratingFor(p.id).avg"
                            [ratingCount]="ratingFor(p.id).count"
                            [soldCount]="soldCountFor(p)"
                            [wishlisted]="wishlistIds().has(p.id)"
                            (viewProduct)="openProductDetail($event)"
                            (addToCart)="addProductToCart.emit($event)"
                            (buyNow)="handleBuyNow($event)"
                            (toggleWishlist)="toggleWishlist($event)"
                          />
                        }
                      </div>
                    </section>
                  }
                }

                <!-- ==================== 6. BEST DEAL / SALE ==================== -->
                @case ('sale') {
                  @if (cfg().sections.sale.visible && isVisibleOnCurrentDevice('sale') && saleList().length > 0) {
                    <section
                      id="best-deal"
                      class="builder-section-frame space-y-4"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'sale'"
                      data-builder-section="sale"
                      data-builder-label="Best Deals"
                      tabindex="0"
                      (click)="onPreviewSectionClick('sale', $event)"
                      (keydown.enter)="onPreviewSectionClick('sale', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'sale') {
                        <app-sentrix-canvas-section-bar
                          label="Sale & Best Deal"
                          [reorderable]="true"
                          [offsetTop]="true"
                          [deviceScope]="sectionDeviceScope('sale')"
                          (action)="emitSectionQuickAction('sale', $event)"
                        />
                      }
                      <div class="flex items-center justify-between gap-4">
                        <h2
                          class="font-extrabold tracking-tight"
                          [class]="(isMobileView() ? 'text-[16px]' : 'text-lg sm:text-xl') + ' ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                        >
                          {{ cfg().sections.sectionHeadings.bestDeal.heading }}
                        </h2>
                        <button
                          type="button"
                          (click)="openCatalogOnSale()"
                          class="inline-flex items-center gap-1 text-xs font-bold hover:underline whitespace-nowrap"
                          [style.color]="primaryColor()"
                        >
                          <span>{{ cfg().sections.sectionHeadings.bestDeal.linkLabel }}</span>
                          <mat-icon class="!text-[15px] !w-4 !h-4">{{ isMobileView() ? 'chevron_right' : 'arrow_forward' }}</mat-icon>
                        </button>
                      </div>

                      <div [class]="isMobileView() ? 'grid grid-cols-2 gap-2.5' : desktopProductGridClass()">
                        @for (p of isMobileView() ? saleList().slice(0, 4) : saleList(); track p.id) {
                          <app-sentrix-product-card
                            [product]="p"
                            [currency]="currency()"
                            [primaryColor]="primaryColor()"
                            [darkMode]="effectiveDarkMode()"
                            [isBn]="isBn()"
                            [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                            [showArrowOnBuy]="isMobileView()"
                            [ratingAvg]="ratingFor(p.id).avg"
                            [ratingCount]="ratingFor(p.id).count"
                            [soldCount]="soldCountFor(p)"
                            [wishlisted]="wishlistIds().has(p.id)"
                            (viewProduct)="openProductDetail($event)"
                            (addToCart)="addProductToCart.emit($event)"
                            (buyNow)="handleBuyNow($event)"
                            (toggleWishlist)="toggleWishlist($event)"
                          />
                        }
                      </div>
                    </section>
                  }
                }

                <!-- ==================== 7. DEAL OF THE DAY ==================== -->
                @case ('dealOfTheDay') {
                  @if (cfg().sections.dealOfTheDay.visible && isVisibleOnCurrentDevice('dealOfTheDay') && dealProduct(); as dp) {
                    <section
                      class="builder-section-frame rounded-3xl border p-5 sm:p-8"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'dealOfTheDay'"
                      [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'"
                      [style.background-image]="cfg().sections.dealOfTheDay.bgStyle === 'gradient'
                        ? 'linear-gradient(120deg, ' + primarySoft() + ' 0%, transparent 65%)'
                        : ''"
                      data-builder-section="dealOfTheDay"
                      data-builder-label="Deal of the Day"
                      tabindex="0"
                      (click)="onPreviewSectionClick('dealOfTheDay', $event)"
                      (keydown.enter)="onPreviewSectionClick('dealOfTheDay', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'dealOfTheDay') {
                        <app-sentrix-canvas-section-bar
                          label="Deal of the Day"
                          [reorderable]="true"
                          [deviceScope]="sectionDeviceScope('dealOfTheDay')"
                          (action)="emitSectionQuickAction('dealOfTheDay', $event)"
                        />
                      }
                      <div class="grid gap-6 md:grid-cols-12 items-center">
                        <div class="md:col-span-5 flex items-center justify-center rounded-2xl p-5" [class]="effectiveDarkMode() ? 'bg-white/[0.04]' : 'bg-slate-50'">
                          @if (dp.desktopImage) {
                            <img [src]="dp.desktopImage" [alt]="dp.name" loading="lazy" decoding="async" class="h-52 w-full object-cover rounded-xl" referrerpolicy="no-referrer" />
                          } @else {
                            <mat-icon class="!text-[64px] text-slate-400">local_offer</mat-icon>
                          }
                        </div>
                        <div class="md:col-span-7 space-y-3">
                          <span
                            class="inline-block rounded-lg px-3 py-1 text-[11px] font-extrabold text-white"
                            [style.background-color]="primaryColor()"
                          >
                            {{ cfg().sections.dealOfTheDay.badgeText }}
                          </span>
                          <h2 class="text-xl sm:text-3xl font-extrabold" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                            {{ cfg().sections.dealOfTheDay.title || dp.name }}
                          </h2>
                          <p class="text-xs sm:text-sm" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-600'">
                            {{ cfg().sections.dealOfTheDay.subtitle }}
                          </p>
                          <div class="flex items-baseline gap-3 pt-1 tabular-nums">
                            <span class="text-2xl font-black" [style.color]="primaryColor()">{{ currency() }}{{ dp.salePrice | number }}</span>
                            @if (dp.regularPrice > dp.salePrice) {
                              <span class="text-sm line-through opacity-55">{{ currency() }}{{ dp.regularPrice | number }}</span>
                            }
                          </div>
                          <div class="flex flex-wrap gap-3 pt-2">
                            <button
                              type="button"
                              (click)="handleBuyNow(dp)"
                              class="rounded-xl px-6 py-2.5 text-xs sm:text-sm font-bold text-white"
                              [style.background-color]="primaryColor()"
                            >
                              {{ isBn() ? 'এখনই কিনুন' : 'Buy Now' }}
                            </button>
                            <button
                              type="button"
                              (click)="openProductDetail(dp)"
                              class="rounded-xl border px-5 py-2.5 text-xs sm:text-sm font-semibold"
                              [class]="effectiveDarkMode() ? 'border-white/15 text-slate-200' : 'border-slate-200 text-slate-700'"
                            >
                              {{ isBn() ? 'বিস্তারিত দেখুন' : 'View Details' }}
                            </button>
                          </div>
                        </div>
                      </div>
                    </section>
                  }
                }

                <!-- ==================== 8. SHOP BY CATEGORY ROWS ==================== -->
                @case ('shopByCategory') {
                  @if (cfg().sections.shopByCategory.visible && isVisibleOnCurrentDevice('shopByCategory') && shopByCategoryRows().length > 0) {
                    <section
                      class="builder-section-frame space-y-7"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'shopByCategory'"
                      data-builder-section="shopByCategory"
                      data-builder-label="Shop by Category"
                      tabindex="0"
                      (click)="onPreviewSectionClick('shopByCategory', $event)"
                      (keydown.enter)="onPreviewSectionClick('shopByCategory', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'shopByCategory') {
                        <app-sentrix-canvas-section-bar
                          label="Shop by Category"
                          [reorderable]="true"
                          [offsetTop]="true"
                          [deviceScope]="sectionDeviceScope('shopByCategory')"
                          (action)="emitSectionQuickAction('shopByCategory', $event)"
                        />
                      }
                      @for (row of shopByCategoryRows(); track row.category.id) {
                        <div class="space-y-3.5">
                          <div class="flex items-center justify-between">
                            <h3 class="text-base sm:text-lg font-extrabold" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                              {{ row.category.name }}
                            </h3>
                            <button
                              type="button"
                              (click)="selectCategoryAndBrowse(row.category.id)"
                              class="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                              [style.color]="primaryColor()"
                            >
                              <span>{{ isBn() ? 'সব দেখুন' : 'View All' }}</span>
                              <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                            </button>
                          </div>
                          <div [class]="isMobileView() ? 'grid grid-cols-2 gap-2.5' : desktopProductGridClass()">
                            @for (p of row.items; track p.id) {
                              <app-sentrix-product-card
                                [product]="p"
                                [currency]="currency()"
                                [primaryColor]="primaryColor()"
                                [darkMode]="effectiveDarkMode()"
                                [isBn]="isBn()"
                                [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                                [ratingAvg]="ratingFor(p.id).avg"
                                [ratingCount]="ratingFor(p.id).count"
                                [soldCount]="soldCountFor(p)"
                                [wishlisted]="wishlistIds().has(p.id)"
                                (viewProduct)="openProductDetail($event)"
                                (addToCart)="addProductToCart.emit($event)"
                                (buyNow)="handleBuyNow($event)"
                                (toggleWishlist)="toggleWishlist($event)"
                              />
                            }
                          </div>
                        </div>
                      }
                    </section>
                  }
                }

                <!-- ==================== 9. NEW ARRIVALS ==================== -->
                @case ('newArrivals') {
                  @if (cfg().sections.newArrivals.visible && isVisibleOnCurrentDevice('newArrivals') && newArrivalsList().length > 0) {
                    <section
                      id="new-arrivals"
                      class="builder-section-frame space-y-4"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'newArrivals'"
                      data-builder-section="newArrivals"
                      data-builder-label="New arrivals"
                      tabindex="0"
                      (click)="onPreviewSectionClick('newArrivals', $event)"
                      (keydown.enter)="onPreviewSectionClick('newArrivals', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'newArrivals') {
                        <app-sentrix-canvas-section-bar
                          label="New arrivals"
                          [reorderable]="true"
                          [offsetTop]="true"
                          [deviceScope]="sectionDeviceScope('newArrivals')"
                          (action)="emitSectionQuickAction('newArrivals', $event)"
                        />
                      }
                      <div class="flex items-center justify-between">
                        <div>
                          <h2 class="text-base sm:text-xl font-extrabold" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                            {{ cfg().sections.sectionHeadings.newArrivals.heading }}
                          </h2>
                          @if (cfg().sections.sectionHeadings.newArrivals.subtitle) {
                            <p class="text-xs mt-0.5 opacity-70">{{ cfg().sections.sectionHeadings.newArrivals.subtitle }}</p>
                          }
                        </div>
                        <button
                          type="button"
                          (click)="openCatalog()"
                          class="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                          [style.color]="primaryColor()"
                        >
                          <span>{{ cfg().sections.sectionHeadings.newArrivals.linkLabel }}</span>
                          <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                        </button>
                      </div>
                      <div [class]="isMobileView() ? 'grid grid-cols-2 gap-2.5' : desktopProductGridClass()">
                        @for (p of newArrivalsList(); track p.id) {
                          <app-sentrix-product-card
                            [product]="p"
                            [currency]="currency()"
                            [primaryColor]="primaryColor()"
                            [darkMode]="effectiveDarkMode()"
                            [isBn]="isBn()"
                            [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                            [ratingAvg]="ratingFor(p.id).avg"
                            [ratingCount]="ratingFor(p.id).count"
                            [soldCount]="soldCountFor(p)"
                            [wishlisted]="wishlistIds().has(p.id)"
                            (viewProduct)="openProductDetail($event)"
                            (addToCart)="addProductToCart.emit($event)"
                            (buyNow)="handleBuyNow($event)"
                            (toggleWishlist)="toggleWishlist($event)"
                          />
                        }
                      </div>
                    </section>
                  }
                }

                <!-- ==================== 10. PROMO BANNER ==================== -->
                @case ('promoBanner') {
                  @if (cfg().sections.promoBanner.visible && isVisibleOnCurrentDevice('promoBanner')) {
                    <section
                      class="builder-section-frame rounded-3xl p-6 sm:p-9 text-white"
                      [class.is-preview-clickable]="previewMode()"
                      [class.is-selected]="previewMode() && selectedSection() === 'promoBanner'"
                      [style.background]="'linear-gradient(120deg, ' + primaryColor() + ' 0%, ' + flashBannerDeepColor() + ' 100%)'"
                      data-builder-section="promoBanner"
                      data-builder-label="Promo banner"
                      tabindex="0"
                      (click)="onPreviewSectionClick('promoBanner', $event)"
                      (keydown.enter)="onPreviewSectionClick('promoBanner', $event)"
                    >
                      @if (previewMode() && selectedSection() === 'promoBanner') {
                        <app-sentrix-canvas-section-bar
                          label="Promo banner"
                          [reorderable]="true"
                          [deviceScope]="sectionDeviceScope('promoBanner')"
                          (action)="emitSectionQuickAction('promoBanner', $event)"
                        />
                      }
                      <div class="grid gap-6 lg:grid-cols-12 items-center">
                        <div class="lg:col-span-6 space-y-3">
                          <span class="text-xs font-semibold uppercase tracking-wider text-white/85">
                            {{ cfg().sections.promoBanner.tagline }}
                          </span>
                          <h2 class="text-2xl sm:text-3xl font-extrabold">{{ cfg().sections.promoBanner.title }}</h2>
                          <p class="text-xs sm:text-sm text-white/90">{{ cfg().sections.promoBanner.description }}</p>
                          <button
                            type="button"
                            (click)="navigateTarget(cfg().sections.promoBanner.buttonTarget)"
                            class="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2.5 text-xs font-bold shadow-sm transition-transform hover:scale-[1.02]"
                            [style.color]="primaryColor()"
                          >
                            <span>{{ cfg().sections.promoBanner.buttonLabel }}</span>
                            <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                          </button>
                        </div>
                        <div class="lg:col-span-6 grid grid-cols-2 gap-3">
                          @for (hl of cfg().sections.promoBanner.highlights.slice(0, 4); track hl.id) {
                            <div class="rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 p-4">
                              <p class="text-sm font-bold">{{ hl.title }}</p>
                              <p class="mt-0.5 text-[11px] text-white/85">{{ hl.subtitle }}</p>
                            </div>
                          }
                        </div>
                      </div>
                    </section>
                  }
                }
              }
            }

            <!-- ==================== FEATURED COLLECTIONS ==================== -->
            @if (displayCategories().length > 0) {
              <section id="featured-collections" class="space-y-4">
                <div class="flex items-center justify-between">
                  <h2
                    class="font-extrabold tracking-tight"
                    [class]="(isMobileView() ? 'text-[16px]' : 'text-lg sm:text-xl') + ' ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                  >
                    {{ isBn() ? 'ফিচার্ড কালেকশন' : 'Featured Collections' }}
                  </h2>
                  <button
                    type="button"
                    (click)="selectCategoryAndBrowse('ALL')"
                    class="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                    [style.color]="primaryColor()"
                  >
                    <span>{{ isBn() ? 'সব দেখুন' : 'View All' }}</span>
                    <mat-icon class="!text-[15px] !w-4 !h-4">{{ isMobileView() ? 'chevron_right' : 'arrow_forward' }}</mat-icon>
                  </button>
                </div>

                @if (isMobileView()) {
                  <div class="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                    @for (cat of displayCategories().slice(0, 6); track cat.id; let idx = $index) {
                      <button
                        type="button"
                        (click)="selectCategoryAndBrowse(cat.id)"
                        class="flex min-w-[162px] shrink-0 items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-transform active:scale-[0.98]"
                        [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-black/[0.04]'"
                        [style.background-color]="effectiveDarkMode() ? '' : collectionChipBg(idx)"
                      >
                        <span
                          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border p-0.5 overflow-hidden bg-white"
                          [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-white shadow-2xs'"
                        >
                          @if (cat.imageUrl) {
                            <img [src]="cat.imageUrl" [alt]="cat.name" loading="lazy" decoding="async" class="h-full w-full object-cover rounded-full" referrerpolicy="no-referrer" />
                          } @else {
                            <mat-icon class="!text-[20px] !w-5 !h-5" [style.color]="primaryColor()">auto_awesome</mat-icon>
                          }
                        </span>
                        <span class="min-w-0">
                          <span class="block text-xs font-extrabold leading-tight line-clamp-2" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                            {{ cat.name }}
                          </span>
                          <span class="block text-[10px] mt-0.5 tabular-nums" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                            {{ countInCategory(cat.id) || 7 }} {{ isBn() ? 'টি পণ্য' : 'Products' }}
                          </span>
                        </span>
                      </button>
                    }
                  </div>
                } @else {
                  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    @for (cat of displayCategories().slice(0, 6); track cat.id) {
                      <div
                        class="flex items-center gap-4 rounded-2xl border p-4 transition-all hover:-translate-y-0.5"
                        [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821] hover:border-white/20' : 'border-slate-200/80 bg-white shadow-2xs hover:shadow-md'"
                      >
                        <span
                          class="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border p-1 overflow-hidden"
                          [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.05]' : 'border-slate-200 bg-slate-50'"
                        >
                          @if (cat.imageUrl) {
                            <img [src]="cat.imageUrl" [alt]="cat.name" loading="lazy" decoding="async" class="h-full w-full object-cover rounded-full" referrerpolicy="no-referrer" />
                          } @else {
                            <mat-icon class="!text-[26px] !w-7 !h-7" [style.color]="primaryColor()">auto_awesome</mat-icon>
                          }
                        </span>

                        <div class="min-w-0 flex-1 space-y-1">
                          <div class="flex items-center gap-1 text-[11px] font-bold text-amber-500 tabular-nums">
                            <mat-icon class="!text-[13px] !w-3.5 !h-3.5">star</mat-icon>
                            <span>4.9</span>
                          </div>
                          <h3 class="text-sm font-extrabold truncate" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                            {{ cat.name }}
                          </h3>
                          <p class="text-[11px] tabular-nums" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                            {{ countInCategory(cat.id) || 7 }} {{ isBn() ? 'টি পণ্য' : 'Products' }}
                          </p>
                          <button
                            type="button"
                            (click)="selectCategoryAndBrowse(cat.id)"
                            class="mt-1.5 inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-1 text-[11px] font-bold transition-colors hover:opacity-85"
                            [style.border-color]="primaryColor()"
                            [style.color]="primaryColor()"
                          >
                            <span>{{ isBn() ? 'কালেকশন দেখুন' : 'Explore' }}</span>
                            <mat-icon class="!text-[13px] !w-3.5 !h-3.5">arrow_forward</mat-icon>
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </section>
            }

            <!-- ==================== JUST FOR YOU (DESKTOP + MOBILE) ==================== -->
            <section class="space-y-4">
              <div class="flex items-center justify-between gap-4">
                <h2
                  class="font-extrabold tracking-tight"
                  [class]="(isMobileView() ? 'text-[16px]' : 'text-lg sm:text-xl') + ' ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                >
                  {{ cfg().sections.sectionHeadings.justForYou.heading }}
                </h2>
                <button
                  type="button"
                  (click)="openCatalog()"
                  class="inline-flex items-center gap-1 text-xs font-bold hover:underline whitespace-nowrap"
                  [style.color]="primaryColor()"
                >
                  <span>{{ isBn() ? 'সব দেখুন' : 'View All' }}</span>
                  <mat-icon class="!text-[15px] !w-4 !h-4">{{ isMobileView() ? 'chevron_right' : 'arrow_forward' }}</mat-icon>
                </button>
              </div>

              <div [class]="isMobileView() ? 'grid grid-cols-2 gap-2.5' : desktopProductGridClass()">
                @for (p of justForYouList(); track p.id) {
                  <app-sentrix-product-card
                    [product]="p"
                    [currency]="currency()"
                    [primaryColor]="primaryColor()"
                    [darkMode]="effectiveDarkMode()"
                    [isBn]="isBn()"
                    [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                    [showArrowOnBuy]="isMobileView()"
                    [ratingAvg]="ratingFor(p.id).avg"
                    [ratingCount]="ratingFor(p.id).count"
                    [soldCount]="soldCountFor(p)"
                    [wishlisted]="wishlistIds().has(p.id)"
                    (viewProduct)="openProductDetail($event)"
                    (addToCart)="addProductToCart.emit($event)"
                    (buyNow)="handleBuyNow($event)"
                    (toggleWishlist)="toggleWishlist($event)"
                  />
                }
              </div>

              @if (products().length > justForYouLimit()) {
                <div class="flex justify-center pt-2">
                  <button
                    type="button"
                    (click)="justForYouLimit.set(justForYouLimit() + 12)"
                    class="rounded-full border px-8 py-2.5 text-xs sm:text-sm font-bold transition-colors"
                    [style.border-color]="primaryColor()"
                    [style.color]="primaryColor()"
                  >
                    {{ cfg().sections.sectionHeadings.justForYou.linkLabel || (isBn() ? 'আরও পণ্য দেখুন' : 'Load More Products') }}
                  </button>
                </div>
              }
            </section>
          </div>
        } @else if (activePage() === 'catalog') {
          <!-- ======================================================== -->
          <!-- PAGE 2: CATEGORY / ALL PRODUCTS PAGE (EXACT SCREENSHOT 2) -->
          <!-- ======================================================== -->
          <section [class]="isMobileView() ? 'py-3 space-y-3.5' : 'py-5 sm:py-7 space-y-5'">
            <!-- Breadcrumb -->
            <nav class="flex items-center gap-1.5 text-xs" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
              <button type="button" (click)="openHome()" class="inline-flex items-center gap-1 hover:underline">
                <mat-icon class="!text-[15px] !w-4 !h-4">home</mat-icon>
                <span>{{ isBn() ? 'হোম' : 'Home' }}</span>
              </button>
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">chevron_right</mat-icon>
              <span class="font-semibold truncate" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                {{ activeCategoryTitle() }}
              </span>
            </nav>

            @if (isMobileView()) {
              <!-- ===== MOBILE CATALOG LAYOUT (COMPACT HEADER + FILTER CHIPS + 2-COL GRID + DRAWER) ===== -->
              <div class="space-y-3">
                <!-- Title + Filter Trigger + View Mode -->
                <div class="flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <h1 class="text-lg font-extrabold tracking-tight truncate" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                      {{ activeCategoryTitle() }}
                    </h1>
                    <p class="text-[11px] tabular-nums" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                      {{ filteredCatalogProducts().length }} {{ isBn() ? 'টি পণ্য পাওয়া গেছে' : 'products' }}
                    </p>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      (click)="mobileCatalogFilterOpen.set(true)"
                      class="inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821] text-slate-200' : 'border-slate-200 bg-white text-slate-800'"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4" [style.color]="primaryColor()">tune</mat-icon>
                      <span>{{ isBn() ? 'ফিল্টার' : 'Filter' }}</span>
                      @if (activeCatalogFilterCount() > 0) {
                        <span
                          class="flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-extrabold text-white tabular-nums"
                          [style.background-color]="primaryColor()"
                        >
                          {{ activeCatalogFilterCount() }}
                        </span>
                      }
                    </button>

                    <div
                      class="inline-flex items-center rounded-xl border p-0.5"
                      [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'"
                    >
                      <button
                        type="button"
                        (click)="catalogLayout.set('grid')"
                        [attr.aria-label]="'Grid view'"
                        class="flex h-7 w-7 items-center justify-center rounded-lg transition-colors"
                        [style.background-color]="catalogLayout() === 'grid' ? primarySoft() : ''"
                        [style.color]="catalogLayout() === 'grid' ? primaryColor() : ''"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4">grid_view</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="catalogLayout.set('list')"
                        [attr.aria-label]="'List view'"
                        class="flex h-7 w-7 items-center justify-center rounded-lg transition-colors"
                        [style.background-color]="catalogLayout() === 'list' ? primarySoft() : ''"
                        [style.color]="catalogLayout() === 'list' ? primaryColor() : ''"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4">view_list</mat-icon>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Quick Horizontal Filter Chips -->
                <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                  <button
                    type="button"
                    (click)="selectCategoryAndBrowse('ALL')"
                    class="shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors"
                    [class]="
                      selectedCategoryIds().size === 0 && !filterOnSaleOnly() && !filterWishlistOnly()
                        ? 'text-white border-transparent'
                        : effectiveDarkMode()
                          ? 'border-white/15 bg-[#151821] text-slate-300'
                          : 'border-slate-200 bg-white text-slate-700'
                    "
                    [style.background-color]="selectedCategoryIds().size === 0 && !filterOnSaleOnly() && !filterWishlistOnly() ? primaryColor() : ''"
                  >
                    {{ isBn() ? 'সব' : 'All' }}
                  </button>

                  <button
                    type="button"
                    (click)="openCatalogOnSale()"
                    class="shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors"
                    [class]="
                      filterOnSaleOnly() && !filterWishlistOnly()
                        ? 'text-white border-transparent'
                        : effectiveDarkMode()
                          ? 'border-white/15 bg-[#151821] text-slate-300'
                          : 'border-slate-200 bg-white text-slate-700'
                    "
                    [style.background-color]="filterOnSaleOnly() && !filterWishlistOnly() ? primaryColor() : ''"
                  >
                    {{ isBn() ? 'অফার / ডিল' : 'On Sale' }}
                  </button>

                  <button
                    type="button"
                    (click)="filterInStockOnly.set(!filterInStockOnly()); catalogPage.set(1)"
                    class="shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors"
                    [class]="
                      filterInStockOnly()
                        ? 'text-white border-transparent'
                        : effectiveDarkMode()
                          ? 'border-white/15 bg-[#151821] text-slate-300'
                          : 'border-slate-200 bg-white text-slate-700'
                    "
                    [style.background-color]="filterInStockOnly() ? primaryColor() : ''"
                  >
                    {{ isBn() ? 'স্টকে আছে' : 'In Stock' }}
                  </button>

                  @for (cat of categories().slice(0, 8); track cat.id) {
                    <button
                      type="button"
                      (click)="toggleFilterCategory(cat.id)"
                      class="shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors"
                      [class]="
                        selectedCategoryIds().has(cat.id)
                          ? 'text-white border-transparent'
                          : effectiveDarkMode()
                            ? 'border-white/15 bg-[#151821] text-slate-300'
                            : 'border-slate-200 bg-white text-slate-700'
                      "
                      [style.background-color]="selectedCategoryIds().has(cat.id) ? primaryColor() : ''"
                    >
                      {{ cat.name }}
                    </button>
                  }
                </div>

                <!-- Compact Sort & Clear Bar -->
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 flex-1 min-w-0">
                    <span class="text-[11px] font-semibold shrink-0" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                      {{ isBn() ? 'সাজান:' : 'Sort:' }}
                    </span>
                    <select
                      aria-label="Sort products"
                      [value]="catalogSort()"
                      (change)="catalogSort.set($any($event.target).value)"
                      class="min-w-0 max-w-[175px] rounded-lg border px-2 py-1 text-[11px] font-semibold focus:outline-none"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821] text-white' : 'border-slate-200 bg-white text-slate-900'"
                    >
                      <option value="default">{{ isBn() ? 'ডিফল্ট' : 'Default' }}</option>
                      <option value="price_asc">{{ isBn() ? 'দাম: কম → বেশি' : 'Price: Low → High' }}</option>
                      <option value="price_desc">{{ isBn() ? 'দাম: বেশি → কম' : 'Price: High → Low' }}</option>
                      <option value="discount">{{ isBn() ? 'সর্বোচ্চ ছাড়' : 'Top Discount' }}</option>
                    </select>
                  </div>

                  @if (activeCatalogFilterCount() > 0) {
                    <button
                      type="button"
                      (click)="clearCatalogFilters()"
                      class="text-[11px] font-bold hover:underline shrink-0"
                      [style.color]="primaryColor()"
                    >
                      {{ isBn() ? 'রিসেট' : 'Clear All' }}
                    </button>
                  }
                </div>

                @if (paginatedCatalogProducts().length === 0) {
                  <div
                    class="rounded-2xl border p-8 text-center space-y-3"
                    [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'"
                  >
                    <mat-icon class="!text-[36px] opacity-40">
                      {{ filterWishlistOnly() ? 'favorite_border' : 'search_off' }}
                    </mat-icon>
                    <p class="text-xs font-bold">
                      {{ filterWishlistOnly()
                        ? (isBn() ? 'আপনার ফেভারিট তালিকা এখনো খালি' : 'No favorite products saved yet')
                        : (isBn() ? 'কোনো পণ্য পাওয়া যায়নি' : 'No matching products found') }}
                    </p>
                    <button
                      type="button"
                      (click)="clearCatalogFilters()"
                      class="rounded-xl px-4 py-2 text-xs font-bold text-white"
                      [style.background-color]="primaryColor()"
                    >
                      {{ filterWishlistOnly()
                        ? (isBn() ? 'সব পণ্য দেখুন' : 'Browse All Products')
                        : (isBn() ? 'ফিল্টার রিসেট করুন' : 'Reset Filters') }}
                    </button>
                  </div>
                } @else {
                  <div [class]="catalogLayout() === 'list' ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'">
                    @for (p of paginatedCatalogProducts(); track p.id) {
                      <app-sentrix-product-card
                        [product]="p"
                        [currency]="currency()"
                        [primaryColor]="primaryColor()"
                        [darkMode]="effectiveDarkMode()"
                        [isBn]="isBn()"
                        [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                        [layout]="catalogLayout()"
                        [ratingAvg]="ratingFor(p.id).avg"
                        [ratingCount]="ratingFor(p.id).count"
                        [soldCount]="soldCountFor(p)"
                        [wishlisted]="wishlistIds().has(p.id)"
                        (viewProduct)="openProductDetail($event)"
                        (addToCart)="addProductToCart.emit($event)"
                        (buyNow)="handleBuyNow($event)"
                        (toggleWishlist)="toggleWishlist($event)"
                      />
                    }
                  </div>

                  <!-- Compact Pagination -->
                  @if (catalogPageNumbers().length > 1) {
                    <div class="flex items-center justify-center gap-1.5 pt-2 tabular-nums">
                      @for (pg of catalogPageNumbers(); track pg) {
                        <button
                          type="button"
                          (click)="catalogPage.set(pg)"
                          class="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold transition-colors"
                          [class]="
                            catalogPage() === pg
                              ? 'text-white shadow-xs'
                              : effectiveDarkMode()
                                ? 'bg-white/[0.06] text-slate-300'
                                : 'bg-slate-100 text-slate-700'
                          "
                          [style.background-color]="catalogPage() === pg ? primaryColor() : ''"
                        >
                          {{ pg }}
                        </button>
                      }
                    </div>
                  }
                }
              </div>

              <!-- Mobile Filter Bottom Sheet Modal -->
              @if (mobileCatalogFilterOpen()) {
                <div class="fixed inset-0 z-50 flex items-end justify-center">
                  <button
                    type="button"
                    aria-label="Close filters"
                    (click)="mobileCatalogFilterOpen.set(false)"
                    class="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
                  ></button>
                  <div
                    class="relative z-10 flex max-h-[82vh] w-full flex-col rounded-t-3xl border-t shadow-2xl overflow-hidden"
                    [class]="effectiveDarkMode() ? 'border-white/10 bg-[#12151e] text-white' : 'border-slate-200 bg-white text-slate-900'"
                  >
                    <div class="flex items-center justify-between border-b px-4 py-3.5" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                      <h2 class="text-sm font-extrabold">{{ isBn() ? 'ফিল্টার ও সর্টিং' : 'Filter & Sort' }}</h2>
                      <button
                        type="button"
                        (click)="mobileCatalogFilterOpen.set(false)"
                        aria-label="Close"
                        class="flex h-8 w-8 items-center justify-center rounded-full"
                        [class]="effectiveDarkMode() ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-700'"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
                      </button>
                    </div>

                    <div class="flex-1 overflow-y-auto p-4 space-y-4">
                      <!-- Price Filter -->
                      <div class="space-y-2.5 border-b pb-4" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                        <div class="flex items-center justify-between text-xs font-bold">
                          <span>{{ isBn() ? 'সর্বোচ্চ মূল্য' : 'Max Price' }}</span>
                          <span class="tabular-nums" [style.color]="primaryColor()">{{ currency() }}{{ filterMaxPrice() | number }}</span>
                        </div>
                        <input
                          type="range"
                          aria-label="Maximum price"
                          min="0"
                          [max]="catalogMaxBound()"
                          [value]="filterMaxPrice()"
                          (input)="filterMaxPrice.set(+$any($event.target).value)"
                          class="w-full accent-current"
                          [style.color]="primaryColor()"
                        />
                        <div class="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            aria-label="Minimum price"
                            min="0"
                            [value]="filterMinPrice()"
                            (input)="filterMinPrice.set(+$any($event.target).value || 0)"
                            class="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums focus:outline-none"
                            [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                          />
                          <input
                            type="number"
                            aria-label="Maximum price input"
                            min="0"
                            [value]="filterMaxPrice()"
                            (input)="filterMaxPrice.set(+$any($event.target).value || catalogMaxBound())"
                            class="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums focus:outline-none"
                            [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                          />
                        </div>
                      </div>

                      <!-- Switches -->
                      <div class="space-y-3 border-b pb-4" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                        <div class="flex items-center justify-between text-xs font-semibold">
                          <span>{{ isBn() ? 'শুধু স্টকে আছে' : 'In Stock Only' }}</span>
                          <button
                            type="button"
                            role="switch"
                            [attr.aria-checked]="filterInStockOnly()"
                            [attr.aria-label]="isBn() ? 'শুধু স্টকে আছে' : 'In Stock Only'"
                            (click)="filterInStockOnly.set(!filterInStockOnly())"
                            class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                            [style.background-color]="filterInStockOnly() ? primaryColor() : (effectiveDarkMode() ? '#334155' : '#cbd5e1')"
                          >
                            <span
                              class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                              [class.translate-x-4]="filterInStockOnly()"
                              [class.translate-x-1]="!filterInStockOnly()"
                            ></span>
                          </button>
                        </div>

                        <div class="flex items-center justify-between text-xs font-semibold">
                          <span>{{ isBn() ? 'ডিসকাউন্ট / সেল পণ্য' : 'On Sale Products' }}</span>
                          <button
                            type="button"
                            role="switch"
                            [attr.aria-checked]="filterOnSaleOnly()"
                            [attr.aria-label]="isBn() ? 'ডিসকাউন্ট / সেল পণ্য' : 'On Sale Products'"
                            (click)="toggleOnSaleSwitch()"
                            class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                            [style.background-color]="filterOnSaleOnly() ? primaryColor() : (effectiveDarkMode() ? '#334155' : '#cbd5e1')"
                          >
                            <span
                              class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                              [class.translate-x-4]="filterOnSaleOnly()"
                              [class.translate-x-1]="!filterOnSaleOnly()"
                            ></span>
                          </button>
                        </div>

                        <div class="flex items-center justify-between text-xs font-semibold">
                          <span>{{ isBn() ? 'শুধু ফেভারিট' : 'Favorites Only' }}</span>
                          <button
                            type="button"
                            role="switch"
                            [attr.aria-checked]="filterWishlistOnly()"
                            [attr.aria-label]="isBn() ? 'শুধু ফেভারিট' : 'Favorites Only'"
                            (click)="toggleWishlistSwitch()"
                            class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                            [style.background-color]="filterWishlistOnly() ? primaryColor() : (effectiveDarkMode() ? '#334155' : '#cbd5e1')"
                          >
                            <span
                              class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                              [class.translate-x-4]="filterWishlistOnly()"
                              [class.translate-x-1]="!filterWishlistOnly()"
                            ></span>
                          </button>
                        </div>
                      </div>

                      <!-- Categories -->
                      <div class="space-y-2">
                        <p class="text-xs font-bold">{{ isBn() ? 'ক্যাটাগরি' : 'Categories' }}</p>
                        <div class="grid grid-cols-2 gap-1.5">
                          @for (cat of categories(); track cat.id) {
                            <label
                              class="flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs cursor-pointer"
                              [class]="effectiveDarkMode() ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/70'"
                            >
                              <span class="flex items-center gap-1.5 min-w-0">
                                <input
                                  type="checkbox"
                                  [checked]="selectedCategoryIds().has(cat.id)"
                                  (change)="toggleFilterCategory(cat.id)"
                                  class="h-3.5 w-3.5 rounded accent-current"
                                  [style.color]="primaryColor()"
                                />
                                <span class="truncate">{{ cat.name }}</span>
                              </span>
                              <span class="text-[10px] opacity-60 tabular-nums">{{ countInCategory(cat.id) }}</span>
                            </label>
                          }
                        </div>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 border-t p-3.5" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                      <button
                        type="button"
                        (click)="clearCatalogFilters()"
                        class="flex-1 rounded-xl border py-2.5 text-xs font-bold"
                        [class]="effectiveDarkMode() ? 'border-white/15 text-slate-200' : 'border-slate-200 text-slate-700'"
                      >
                        {{ isBn() ? 'রিসেট' : 'Reset' }}
                      </button>
                      <button
                        type="button"
                        (click)="catalogPage.set(1); mobileCatalogFilterOpen.set(false)"
                        class="flex-[1.5] rounded-xl py-2.5 text-xs font-bold text-white"
                        [style.background-color]="primaryColor()"
                      >
                        {{ isBn() ? 'দেখুন' : 'Show' }} ({{ filteredCatalogProducts().length }})
                      </button>
                    </div>
                  </div>
                </div>
              }
            } @else {
              <!-- ===== DESKTOP & TABLET CATALOG LAYOUT (12-COL SIDEBAR + PRODUCT GRID) ===== -->
              <div class="grid gap-6 lg:grid-cols-12 items-start">
                <!-- Left Filter Sidebar -->
                <aside
                  class="lg:col-span-3 rounded-2xl border p-4 sm:p-5 space-y-5"
                  [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-white'"
                >
                  <div class="flex items-center justify-between border-b pb-3" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                    <h2 class="text-sm font-extrabold" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                      {{ isBn() ? 'ফিল্টার করুন' : 'Filter By' }}
                    </h2>
                    <button
                      type="button"
                      (click)="clearCatalogFilters()"
                      class="text-xs font-bold hover:underline"
                      [style.color]="primaryColor()"
                    >
                      {{ isBn() ? 'রিসেট' : 'Clear All' }}
                    </button>
                  </div>

                  <!-- Product Price Filter -->
                  <div class="space-y-3 border-b pb-4" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                    <p class="text-xs font-bold" [class]="effectiveDarkMode() ? 'text-slate-200' : 'text-slate-800'">
                      {{ isBn() ? 'পণ্যের মূল্য (৳)' : 'Product Price' }}
                    </p>
                    <input
                      type="range"
                      aria-label="Maximum product price"
                      min="0"
                      [max]="catalogMaxBound()"
                      [value]="filterMaxPrice()"
                      (input)="filterMaxPrice.set(+$any($event.target).value)"
                      class="w-full accent-current"
                      [style.color]="primaryColor()"
                    />
                    <div class="flex items-center gap-2">
                      <input
                        type="number"
                        aria-label="Minimum price"
                        min="0"
                        [value]="filterMinPrice()"
                        (input)="filterMinPrice.set(+$any($event.target).value || 0)"
                        class="w-20 rounded-lg border px-2 py-1.5 text-xs tabular-nums focus:outline-none"
                        [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                      />
                      <span class="text-xs opacity-60">{{ isBn() ? 'থেকে' : 'To' }}</span>
                      <input
                        type="number"
                        aria-label="Maximum price"
                        min="0"
                        [value]="filterMaxPrice()"
                        (input)="filterMaxPrice.set(+$any($event.target).value || catalogMaxBound())"
                        class="w-20 rounded-lg border px-2 py-1.5 text-xs tabular-nums focus:outline-none"
                        [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                      />
                      <button
                        type="button"
                        (click)="catalogPage.set(1)"
                        class="rounded-lg px-2.5 py-1.5 text-xs font-bold text-white shrink-0"
                        [style.background-color]="primaryColor()"
                      >
                        {{ isBn() ? 'সেট' : 'Apply' }}
                      </button>
                    </div>
                  </div>

                  <!-- Sort By -->
                  <div class="space-y-2 border-b pb-4" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                    <label for="sc-sort" class="block text-xs font-bold" [class]="effectiveDarkMode() ? 'text-slate-200' : 'text-slate-800'">
                      {{ isBn() ? 'সাজান (Sort By)' : 'Sort By' }}
                    </label>
                    <select
                      id="sc-sort"
                      [value]="catalogSort()"
                      (change)="catalogSort.set($any($event.target).value)"
                      class="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                    >
                      <option value="default">{{ isBn() ? 'ডিফল্ট সর্টিং' : 'Default Sorting' }}</option>
                      <option value="price_asc">{{ isBn() ? 'দাম: কম থেকে বেশি' : 'Price: Low to High' }}</option>
                      <option value="price_desc">{{ isBn() ? 'দাম: বেশি থেকে কম' : 'Price: High to Low' }}</option>
                      <option value="discount">{{ isBn() ? 'সর্বোচ্চ ডিসকাউন্ট' : 'Biggest Discount' }}</option>
                    </select>
                  </div>

                  <!-- Toggle Switches (In Stock / On Sale / Wishlist Only) -->
                  <div class="space-y-3 border-b pb-4" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                    <div class="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span>{{ isBn() ? 'শুধু স্টকে আছে' : 'In Stock Only' }}</span>
                      <button
                        type="button"
                        role="switch"
                        [attr.aria-checked]="filterInStockOnly()"
                        [attr.aria-label]="isBn() ? 'শুধু স্টকে আছে' : 'In Stock Only'"
                        (click)="filterInStockOnly.set(!filterInStockOnly())"
                        class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                        [style.background-color]="filterInStockOnly() ? primaryColor() : (effectiveDarkMode() ? '#334155' : '#cbd5e1')"
                      >
                        <span
                          class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                          [class.translate-x-4]="filterInStockOnly()"
                          [class.translate-x-1]="!filterInStockOnly()"
                        ></span>
                      </button>
                    </div>

                    <div class="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span>{{ isBn() ? 'ডিসকাউন্ট / সেল পণ্য' : 'On Sale Products' }}</span>
                      <button
                        type="button"
                        role="switch"
                        [attr.aria-checked]="filterOnSaleOnly()"
                        [attr.aria-label]="isBn() ? 'ডিসকাউন্ট / সেল পণ্য' : 'On Sale Products'"
                        (click)="filterOnSaleOnly.set(!filterOnSaleOnly())"
                        class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                        [style.background-color]="filterOnSaleOnly() ? primaryColor() : (effectiveDarkMode() ? '#334155' : '#cbd5e1')"
                      >
                        <span
                          class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                          [class.translate-x-4]="filterOnSaleOnly()"
                          [class.translate-x-1]="!filterOnSaleOnly()"
                        ></span>
                      </button>
                    </div>

                    <div class="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span>{{ isBn() ? 'আমার উইশলিস্ট' : 'Wishlist Only' }}</span>
                      <button
                        type="button"
                        role="switch"
                        [attr.aria-checked]="filterWishlistOnly()"
                        [attr.aria-label]="isBn() ? 'আমার উইশলিস্ট' : 'Wishlist Only'"
                        (click)="filterWishlistOnly.set(!filterWishlistOnly())"
                        class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                        [style.background-color]="filterWishlistOnly() ? primaryColor() : (effectiveDarkMode() ? '#334155' : '#cbd5e1')"
                      >
                        <span
                          class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                          [class.translate-x-4]="filterWishlistOnly()"
                          [class.translate-x-1]="!filterWishlistOnly()"
                        ></span>
                      </button>
                    </div>
                  </div>

                  <!-- Categories Checklist -->
                  <div class="space-y-2.5">
                    <p class="text-xs font-bold" [class]="effectiveDarkMode() ? 'text-slate-200' : 'text-slate-800'">
                      {{ isBn() ? 'ক্যাটাগরি' : 'Categories' }}
                    </p>
                    <div class="space-y-1.5">
                      @for (cat of visibleFilterCategories(); track cat.id) {
                        <label class="flex items-center justify-between gap-2 text-xs cursor-pointer py-1">
                          <span class="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              [checked]="selectedCategoryIds().has(cat.id)"
                              (change)="toggleFilterCategory(cat.id)"
                              class="h-3.5 w-3.5 rounded accent-current"
                              [style.color]="primaryColor()"
                            />
                            <span class="truncate" [class]="effectiveDarkMode() ? 'text-slate-300' : 'text-slate-700'">
                              {{ cat.name }}
                            </span>
                          </span>
                          <span class="text-[11px] tabular-nums opacity-55">{{ countInCategory(cat.id) }}</span>
                        </label>
                      }
                    </div>
                    @if (categories().length > 6) {
                      <button
                        type="button"
                        (click)="showAllFilterCats.set(!showAllFilterCats())"
                        class="text-xs font-bold hover:underline"
                        [style.color]="primaryColor()"
                      >
                        {{ showAllFilterCats() ? (isBn() ? 'কম দেখুন' : 'Show Less') : (isBn() ? 'আরও দেখুন' : 'View More') }}
                      </button>
                    }
                  </div>
                </aside>

                <!-- Right Main Product Listing -->
                <div class="lg:col-span-9 space-y-5">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 class="text-xl sm:text-2xl font-extrabold" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                        {{ activeCategoryTitle() }}
                      </h1>
                      <p class="text-xs mt-0.5 tabular-nums" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                        {{ filteredCatalogProducts().length }} {{ isBn() ? 'টি পণ্য পাওয়া গেছে' : 'products' }}
                      </p>
                    </div>

                    <!-- Grid / List View Switcher -->
                    <div
                      class="inline-flex items-center rounded-xl border p-1"
                      [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'"
                    >
                      <button
                        type="button"
                        (click)="catalogLayout.set('grid')"
                        [attr.aria-label]="'Grid view'"
                        class="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
                        [style.background-color]="catalogLayout() === 'grid' ? primarySoft() : ''"
                        [style.color]="catalogLayout() === 'grid' ? primaryColor() : ''"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">grid_view</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="catalogLayout.set('list')"
                        [attr.aria-label]="'List view'"
                        class="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
                        [style.background-color]="catalogLayout() === 'list' ? primarySoft() : ''"
                        [style.color]="catalogLayout() === 'list' ? primaryColor() : ''"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">view_list</mat-icon>
                      </button>
                    </div>
                  </div>

                  @if (paginatedCatalogProducts().length === 0) {
                    <div
                      class="rounded-2xl border p-12 text-center space-y-3"
                      [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'"
                    >
                      <mat-icon class="!text-[40px] opacity-40">search_off</mat-icon>
                      <p class="text-sm font-bold">{{ isBn() ? 'কোনো পণ্য পাওয়া যায়নি' : 'No matching products found' }}</p>
                      <button
                        type="button"
                        (click)="clearCatalogFilters()"
                        class="rounded-xl px-4 py-2 text-xs font-bold text-white"
                        [style.background-color]="primaryColor()"
                      >
                        {{ isBn() ? 'ফিল্টার রিসেট করুন' : 'Reset Filters' }}
                      </button>
                    </div>
                  } @else {
                    <div
                      [class]="
                        catalogLayout() === 'list'
                          ? 'grid grid-cols-1 gap-4'
                          : isTabletView()
                            ? 'grid grid-cols-2 sm:grid-cols-3 gap-3.5'
                            : 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4'
                      "
                    >
                      @for (p of paginatedCatalogProducts(); track p.id) {
                        <app-sentrix-product-card
                          [product]="p"
                          [currency]="currency()"
                          [primaryColor]="primaryColor()"
                          [darkMode]="effectiveDarkMode()"
                          [isBn]="isBn()"
                          [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                          [layout]="catalogLayout()"
                          [ratingAvg]="ratingFor(p.id).avg"
                          [ratingCount]="ratingFor(p.id).count"
                          [soldCount]="soldCountFor(p)"
                          [wishlisted]="wishlistIds().has(p.id)"
                          (viewProduct)="openProductDetail($event)"
                          (addToCart)="addProductToCart.emit($event)"
                          (buyNow)="handleBuyNow($event)"
                          (toggleWishlist)="toggleWishlist($event)"
                        />
                      }
                    </div>

                    <!-- Bottom Show [20] & Pagination -->
                    <div class="flex flex-wrap items-center justify-between gap-4 pt-3">
                      <div class="flex items-center gap-2 text-xs">
                        <span [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-600'">{{ isBn() ? 'দেখান' : 'Show' }}</span>
                        <select
                          aria-label="Products per page"
                          [value]="catalogPerPage()"
                          (change)="catalogPerPage.set(+$any($event.target).value); catalogPage.set(1)"
                          class="rounded-lg border px-2.5 py-1 text-xs font-semibold focus:outline-none"
                          [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821] text-white' : 'border-slate-200 bg-white text-slate-900'"
                        >
                          <option [value]="12">12</option>
                          <option [value]="20">20</option>
                          <option [value]="40">40</option>
                        </select>
                      </div>

                      <div class="flex items-center gap-1.5 tabular-nums">
                        @for (pg of catalogPageNumbers(); track pg) {
                          <button
                            type="button"
                            (click)="catalogPage.set(pg)"
                            class="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold transition-colors"
                            [class]="
                              catalogPage() === pg
                                ? 'text-white shadow-xs'
                                : effectiveDarkMode()
                                  ? 'bg-white/[0.06] text-slate-300 hover:bg-white/12'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            "
                            [style.background-color]="catalogPage() === pg ? primaryColor() : ''"
                          >
                            {{ pg }}
                          </button>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            }
          </section>
        } @else if (activePage() === 'product' && activeProduct(); as prod) {
          <!-- ======================================================== -->
          <!-- PAGE 3: SINGLE PRODUCT DETAILS PAGE (EXACT SCREENSHOT 3) -->
          <!-- ======================================================== -->
          <section [class]="isMobileView() ? 'py-3 space-y-6' : 'py-5 sm:py-8 space-y-10'">
            <!-- Breadcrumb -->
            <nav class="flex flex-wrap items-center gap-1.5 text-xs" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
              <button type="button" (click)="openHome()" class="inline-flex items-center gap-1 hover:underline">
                <mat-icon class="!text-[15px] !w-4 !h-4">home</mat-icon>
                <span>{{ isBn() ? 'হোম' : 'Home' }}</span>
              </button>
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">chevron_right</mat-icon>
              @if (prod.categoryName) {
                <button type="button" (click)="selectCategoryAndBrowse(prod.categoryId || 'ALL')" class="hover:underline">
                  {{ prod.categoryName }}
                </button>
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">chevron_right</mat-icon>
              }
              <span class="font-semibold truncate max-w-[200px] sm:max-w-xs" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                {{ prod.name }}
              </span>
            </nav>

            <!-- 2-Column Product Hero -->
            <div [class]="isMobileView() ? 'grid grid-cols-1 gap-4 items-start' : 'grid gap-8 lg:grid-cols-12 items-start'">
              <!-- Left Image Gallery -->
              <div [class]="isMobileView() ? 'space-y-2.5' : 'lg:col-span-5 space-y-3'">
                <div
                  class="relative aspect-square w-full overflow-hidden rounded-2xl border flex items-center justify-center"
                  [class]="(isMobileView() ? 'p-3 ' : 'p-6 ') + (effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-white')"
                >
                  @if (pdpDiscountPct(prod) > 0) {
                    <span
                      class="absolute top-3 left-3 rounded-lg px-2.5 py-1 text-xs font-extrabold text-white tabular-nums"
                      [style.background-color]="primaryColor()"
                    >
                      {{ pdpDiscountPct(prod) }}% OFF
                    </span>
                  }
                  @if (pdpMainImage(prod)) {
                    <img
                      [src]="pdpMainImage(prod)"
                      [alt]="prod.name"
                      class="h-full w-full object-contain"
                      referrerpolicy="no-referrer"
                    />
                  } @else {
                    <mat-icon class="!text-[72px] opacity-30">inventory_2</mat-icon>
                  }
                </div>

                <!-- Thumbnails -->
                <div class="flex items-center gap-2.5">
                  @for (thumb of pdpGalleryImages(prod); track $index) {
                    <button
                      type="button"
                      (click)="pdpSelectedThumbIdx.set($index)"
                      class="h-18 w-18 overflow-hidden rounded-xl border p-1.5 transition-all"
                      [class]="effectiveDarkMode() ? 'bg-[#151821]' : 'bg-white'"
                      [style.border-color]="pdpSelectedThumbIdx() === $index ? primaryColor() : (effectiveDarkMode() ? 'rgba(255,255,255,0.12)' : '#e2e8f0')"
                    >
                      <img [src]="thumb" [alt]="prod.name" class="h-full w-full object-contain" referrerpolicy="no-referrer" />
                    </button>
                  }
                </div>
              </div>

              <!-- Right Contiguous Purchase Module -->
              <div [class]="isMobileView() ? 'space-y-4' : 'lg:col-span-7 space-y-5'">
                <div class="flex items-start justify-between gap-3">
                  <div class="space-y-1 min-w-0">
                    <span class="text-xs font-bold" [style.color]="primaryColor()">
                      {{ prod.categoryName || resolvedBrandName() }}
                    </span>
                    <h1
                      class="font-extrabold tracking-tight"
                      [class]="(isMobileView() ? 'text-lg leading-snug ' : 'text-xl sm:text-2xl lg:text-3xl ') + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')"
                    >
                      {{ prod.name }}
                    </h1>
                    @if (prod.description) {
                      <p class="text-xs sm:text-sm line-clamp-2" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                        {{ prod.description }}
                      </p>
                    }
                  </div>

                  <!-- Wishlist + Share Circular Buttons -->
                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      (click)="toggleWishlist(prod.id)"
                      [attr.aria-label]="isBn() ? 'উইশলিস্ট' : 'Wishlist'"
                      class="flex h-9 w-9 items-center justify-center rounded-full border transition-colors"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.04]' : 'border-slate-200 bg-white'"
                      [style.color]="wishlistIds().has(prod.id) ? primaryColor() : ''"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                        {{ wishlistIds().has(prod.id) ? 'favorite' : 'favorite_border' }}
                      </mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="shareProduct(prod)"
                      [attr.aria-label]="isBn() ? 'শেয়ার করুন' : 'Share product'"
                      class="flex h-9 w-9 items-center justify-center rounded-full border transition-colors"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-white/[0.04] text-slate-300' : 'border-slate-200 bg-white text-slate-600'"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">share</mat-icon>
                    </button>
                  </div>
                </div>

                <!-- Stars + Reviews + Sold -->
                <div class="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <div class="flex items-center text-amber-500">
                    <mat-icon class="!text-[16px] !w-4 !h-4">star</mat-icon>
                    <mat-icon class="!text-[16px] !w-4 !h-4">star</mat-icon>
                    <mat-icon class="!text-[16px] !w-4 !h-4">star</mat-icon>
                    <mat-icon class="!text-[16px] !w-4 !h-4">star</mat-icon>
                    <mat-icon class="!text-[16px] !w-4 !h-4">star_half</mat-icon>
                  </div>
                  <span class="font-bold">{{ ratingFor(prod.id).avg }}</span>
                  <span class="opacity-55">|</span>
                  <span class="opacity-70">({{ pdpReviews().length }} {{ isBn() ? 'রিভিউ' : 'reviews' }})</span>
                  <span class="opacity-55">|</span>
                  <span class="opacity-70">{{ soldCountFor(prod) }}+ {{ isBn() ? 'বিক্রিত' : 'sold' }}</span>
                </div>

                <!-- Price Line -->
                <div class="flex items-baseline gap-3 border-y py-4 tabular-nums" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-200/80'">
                  <span class="text-2xl sm:text-3xl font-black" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-950'">
                    {{ currency() }}{{ pdpEffectivePrice(prod) | number }}
                  </span>
                  @if (prod.regularPrice > pdpEffectivePrice(prod)) {
                    <span class="text-base line-through" [class]="effectiveDarkMode() ? 'text-slate-500' : 'text-slate-400'">
                      {{ currency() }}{{ prod.regularPrice | number }}
                    </span>
                  }
                </div>

                <!-- Variants Selector (Size / Color) -->
                @if (prod.variants && prod.variants.length > 0) {
                  <div class="flex flex-wrap items-center gap-3">
                    <span class="text-xs font-semibold w-16" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                      {{ isBn() ? 'ভ্যারিয়েন্ট:' : 'Size / Opt:' }}
                    </span>
                    <div class="flex flex-wrap gap-2">
                      @for (v of prod.variants; track v.sku) {
                        <button
                          type="button"
                          (click)="pdpSelectedVariant.set(v)"
                          class="rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-all"
                          [class]="
                            pdpSelectedVariant()?.sku === v.sku
                              ? ''
                              : effectiveDarkMode()
                                ? 'border-white/15 bg-white/[0.04] text-slate-300'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          "
                          [style.border-color]="pdpSelectedVariant()?.sku === v.sku ? primaryColor() : ''"
                          [style.color]="pdpSelectedVariant()?.sku === v.sku ? primaryColor() : ''"
                          [style.background-color]="pdpSelectedVariant()?.sku === v.sku ? primarySoft() : ''"
                        >
                          {{ v.size }}{{ v.color ? ' · ' + v.color : '' }}
                        </button>
                      }
                    </div>
                  </div>
                }

                <!-- Quantity Stepper + Stock Status -->
                <div class="flex items-center gap-4">
                  <span class="text-xs font-semibold w-16" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                    {{ isBn() ? 'পরিমাণ:' : 'Quantity:' }}
                  </span>
                  <div class="inline-flex items-center rounded-xl border" [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821]' : 'border-slate-200 bg-white'">
                    <button
                      type="button"
                      (click)="pdpQty.set(pdpQty() > 1 ? pdpQty() - 1 : 1)"
                      class="flex h-9 w-9 items-center justify-center text-sm font-bold"
                    >
                      −
                    </button>
                    <span class="w-10 text-center text-sm font-bold tabular-nums">{{ pdpQty() }}</span>
                    <button
                      type="button"
                      (click)="pdpQty.set(pdpQty() + 1)"
                      class="flex h-9 w-9 items-center justify-center text-sm font-bold"
                    >
                      +
                    </button>
                  </div>
                  <span
                    class="text-xs font-bold"
                    [class]="prod.stockQty > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'"
                  >
                    {{ prod.stockQty > 0 ? (isBn() ? 'স্টকে আছে' : 'In Stock') : (isBn() ? 'স্টক শেষ' : 'Out of Stock') }}
                  </span>
                </div>

                <!-- Dual Primary CTAs: Solid Add to Cart + Outlined Buy Now -->
                <div [class]="isMobileView() ? 'grid grid-cols-2 gap-2.5 pt-1' : 'flex flex-wrap items-center gap-3 pt-1'">
                  <button
                    type="button"
                    (click)="addPdpToCart(prod, false)"
                    [class]="isMobileView()
                      ? 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95'
                      : 'inline-flex flex-1 sm:flex-none sm:min-w-[185px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95'"
                    [style.background-color]="primaryColor()"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">shopping_bag</mat-icon>
                    <span>{{ isBn() ? 'কার্টে যোগ করুন' : 'Add to Cart' }}</span>
                  </button>

                  @if (cfg().themeSettings.storeSettings.showBuyNowButton) {
                    <button
                      type="button"
                      (click)="addPdpToCart(prod, true)"
                      [class]="isMobileView()
                        ? 'inline-flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-bold transition-colors'
                        : 'inline-flex flex-1 sm:flex-none sm:min-w-[185px] items-center justify-center gap-2 rounded-xl border-2 px-6 py-2.5 text-xs sm:text-sm font-bold transition-colors'"
                      [style.border-color]="primaryColor()"
                      [style.color]="primaryColor()"
                    >
                      <span>{{ isBn() ? 'এখনই কিনুন' : 'Buy Now' }}</span>
                    </button>
                  }
                </div>

                <!-- Store Assurance Card (Single-Store Adaptation of Screenshot 3) -->
                <div
                  class="rounded-2xl border p-4 space-y-2.5"
                  [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-slate-50/70'"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5">
                      <span
                        class="flex h-9 w-9 items-center justify-center rounded-xl text-white font-bold text-xs"
                        [style.background-color]="primaryColor()"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">verified</mat-icon>
                      </span>
                      <div>
                        <p class="text-[11px]" [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                          {{ isBn() ? 'অফিশিয়াল স্টোর' : 'Official Store' }}
                        </p>
                        <p class="text-xs sm:text-sm font-bold flex items-center gap-1" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                          <span>{{ resolvedBrandName() }}</span>
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-blue-500">verified</mat-icon>
                        </p>
                      </div>
                    </div>
                    <span class="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                      <mat-icon class="!text-[15px] !w-4 !h-4">star</mat-icon>
                      <span>4.9</span>
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-200/80'">
                    <button type="button" (click)="openCatalog()" class="font-bold hover:underline" [style.color]="primaryColor()">
                      {{ isBn() ? 'স্টোরের সব পণ্য দেখুন' : 'Visit Store' }}
                    </button>
                    <span [class]="effectiveDarkMode() ? 'text-slate-400' : 'text-slate-500'">
                      {{ isBn() ? 'সম্ভাব্য ডেলিভারি:' : 'Est. delivery:' }}
                      {{ tenant()?.deliveryConfig?.estimatedDaysInside || '1-3 days' }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Tabs: Description | Reviews | Delivery & Return -->
            <div class="space-y-4">
              <div
                class="flex items-center border-b overflow-x-auto whitespace-nowrap [scrollbar-width:none]"
                [class]="(isMobileView() ? 'gap-4 ' : 'gap-6 ') + (effectiveDarkMode() ? 'border-white/10' : 'border-slate-200')"
              >
                <button
                  type="button"
                  (click)="pdpTab.set('desc')"
                  class="pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors"
                  [style.border-color]="pdpTab() === 'desc' ? primaryColor() : 'transparent'"
                  [style.color]="pdpTab() === 'desc' ? primaryColor() : ''"
                >
                  {{ isBn() ? 'বিস্তারিত বিবরণ' : 'Description' }}
                </button>
                <button
                  type="button"
                  (click)="pdpTab.set('reviews')"
                  class="pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors"
                  [style.border-color]="pdpTab() === 'reviews' ? primaryColor() : 'transparent'"
                  [style.color]="pdpTab() === 'reviews' ? primaryColor() : ''"
                >
                  {{ isBn() ? 'রিভিউ' : 'Reviews' }} ({{ pdpReviews().length }})
                </button>
                <button
                  type="button"
                  (click)="pdpTab.set('delivery')"
                  class="pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors"
                  [style.border-color]="pdpTab() === 'delivery' ? primaryColor() : 'transparent'"
                  [style.color]="pdpTab() === 'delivery' ? primaryColor() : ''"
                >
                  {{ isBn() ? 'ডেলিভারি ও রিটার্ন' : 'Delivery & Return' }}
                </button>
              </div>

              @if (pdpTab() === 'desc') {
                <div class="max-w-3xl space-y-3 text-xs sm:text-sm leading-relaxed" [class]="effectiveDarkMode() ? 'text-slate-300' : 'text-slate-600'">
                  <h3 class="text-sm font-extrabold" [class]="effectiveDarkMode() ? 'text-white' : 'text-slate-900'">
                    {{ isBn() ? 'পণ্যের সারসংক্ষেপ' : 'Summary' }}
                  </h3>
                  <p>
                    {{ prod.description || (isBn()
                      ? 'উচ্চমানের উপকরণ ও নিখুঁত ফিনিশিংয়ে তৈরি এই পণ্যটি দৈনন্দিন ব্যবহারের জন্য নির্ভরযোগ্য। সারা বাংলাদেশে দ্রুত ক্যাশ অন ডেলিভারি সুবিধা রয়েছে।'
                      : 'Crafted with premium materials and strict quality inspection for everyday reliability. Available with fast nationwide Cash on Delivery across Bangladesh.') }}
                  </p>
                </div>
              } @else if (pdpTab() === 'reviews') {
                <div [class]="isMobileView() ? 'grid grid-cols-1 gap-4' : 'grid gap-6 lg:grid-cols-12'">
                  <div [class]="isMobileView() ? 'space-y-3' : 'lg:col-span-7 space-y-3'">
                    @if (pdpReviews().length === 0) {
                      <p class="text-xs opacity-70">{{ isBn() ? 'এখনো কোনো রিভিউ নেই — প্রথম রিভিউ দিন!' : 'No reviews yet. Be the first to review this product!' }}</p>
                    } @else {
                      @for (rev of pdpReviews(); track rev.id) {
                        <div class="rounded-xl border p-4 space-y-1.5" [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'">
                          <div class="flex items-center justify-between">
                            <span class="text-xs font-bold">{{ rev.reviewerName }}</span>
                            <span class="text-xs font-bold text-amber-500">★ {{ rev.rating }}/5</span>
                          </div>
                          <p class="text-xs opacity-80">{{ rev.comment }}</p>
                        </div>
                      }
                    }
                  </div>
                  <div
                    class="rounded-2xl border p-4 space-y-3"
                    [class]="(isMobileView() ? '' : 'lg:col-span-5 ') + (effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white')"
                  >
                    <p class="text-xs font-bold">{{ isBn() ? 'আপনার রিভিউ লিখুন' : 'Write a Review' }}</p>
                    <input
                      type="text"
                      [value]="reviewName()"
                      (input)="reviewName.set($any($event.target).value)"
                      [placeholder]="isBn() ? 'আপনার নাম' : 'Your name'"
                      class="w-full rounded-lg border px-3 py-2 text-xs focus:outline-none"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                    />
                    <textarea
                      rows="3"
                      [value]="reviewComment()"
                      (input)="reviewComment.set($any($event.target).value)"
                      [placeholder]="isBn() ? 'পণ্যটি কেমন লেগেছে লিখুন...' : 'Share your experience...'"
                      class="w-full rounded-lg border px-3 py-2 text-xs focus:outline-none"
                      [class]="effectiveDarkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                    ></textarea>
                    <button
                      type="button"
                      (click)="onSubmitReview(prod)"
                      class="rounded-xl px-4 py-2 text-xs font-bold text-white"
                      [style.background-color]="primaryColor()"
                    >
                      {{ isBn() ? 'রিভিউ জমা দিন' : 'Submit Review' }}
                    </button>
                  </div>
                </div>
              } @else {
                <div [class]="isMobileView() ? 'grid grid-cols-1 gap-3 text-xs' : 'grid gap-4 sm:grid-cols-2 max-w-3xl text-xs'">
                  <div class="rounded-xl border p-4 space-y-1" [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'">
                    <p class="font-bold">{{ isBn() ? 'ঢাকার ভেতরে ডেলিভারি' : 'Inside Dhaka Delivery' }}</p>
                    <p class="opacity-75">{{ currency() }}{{ tenant()?.deliveryConfig?.insideDhakaCharge ?? 60 }} · {{ tenant()?.deliveryConfig?.estimatedDaysInside || '1-2 Days' }}</p>
                  </div>
                  <div class="rounded-xl border p-4 space-y-1" [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'">
                    <p class="font-bold">{{ isBn() ? 'ঢাকার বাইরে ডেলিভারি' : 'Outside Dhaka Delivery' }}</p>
                    <p class="opacity-75">{{ currency() }}{{ tenant()?.deliveryConfig?.outsideDhakaCharge ?? 120 }} · {{ tenant()?.deliveryConfig?.estimatedDaysOutside || '2-5 Days' }}</p>
                  </div>
                </div>
              }
            </div>

            <!-- You May Also Like (4-Column Desktop / 2-Column Mobile Related Products Grid) -->
            @if (relatedProducts().length > 0) {
              <div class="space-y-3.5 pt-2">
                <div class="flex items-center justify-between">
                  <h2 [class]="(isMobileView() ? 'text-base ' : 'text-lg ') + 'font-extrabold ' + (effectiveDarkMode() ? 'text-white' : 'text-slate-900')">
                    {{ isBn() ? 'আপনার আরও পছন্দ হতে পারে' : 'You may also like' }}
                  </h2>
                  <button
                    type="button"
                    (click)="openCatalog()"
                    class="text-xs font-bold hover:underline"
                    [style.color]="primaryColor()"
                  >
                    {{ isBn() ? 'সব দেখুন' : 'View all' }}
                  </button>
                </div>
                <div [class]="isMobileView() ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-2 sm:grid-cols-4 gap-4'">
                  @for (rp of relatedProducts(); track rp.id) {
                    <app-sentrix-product-card
                      [product]="rp"
                      [currency]="currency()"
                      [primaryColor]="primaryColor()"
                      [darkMode]="effectiveDarkMode()"
                      [isBn]="isBn()"
                      [showBuyNow]="cfg().themeSettings.storeSettings.showBuyNowButton"
                      [ratingAvg]="ratingFor(rp.id).avg"
                      [ratingCount]="ratingFor(rp.id).count"
                      [soldCount]="soldCountFor(rp)"
                      [wishlisted]="wishlistIds().has(rp.id)"
                      (viewProduct)="openProductDetail($event)"
                      (addToCart)="addProductToCart.emit($event)"
                      (buyNow)="handleBuyNow($event)"
                      (toggleWishlist)="toggleWishlist($event)"
                    />
                  }
                </div>
              </div>
            }
          </section>
        } @else if (activePage() === 'account') {
          <!-- ======================================================== -->
          <!-- PAGE 6: CUSTOMER ACCOUNT PORTAL (LAZY-LOADED VIA @DEFER) -->
          <!-- ======================================================== -->
          @defer {
            <app-sentrix-customer-portal
              [storeName]="resolvedBrandName()"
              [currency]="currency()"
              [primaryColor]="primaryColor()"
              [primarySoft]="primarySoft()"
              [darkMode]="effectiveDarkMode()"
              [isBn]="isBn()"
              [isMobileView]="isMobileView()"
              [initialTab]="activePortalTab()"
              [products]="products()"
              [wishlistIds]="wishlistIds()"
              [cart]="cart()"
              [cartCount]="cartCount()"
              (goHome)="openHome()"
              (openCheckout)="openCheckout()"
              (viewProduct)="openProductDetail($event)"
              (addToCart)="addProductToCart.emit($event)"
              (buyNow)="handleBuyNow($event)"
              (toggleWishlist)="toggleWishlist($event)"
              (logoutRequested)="openAuthModal('logout')"
            />
          } @placeholder {
            <div class="py-16 text-center space-y-2 opacity-70">
              <div class="mx-auto h-8 w-8 rounded-full border-2 border-current border-t-transparent animate-spin" [style.color]="primaryColor()"></div>
              <p class="text-xs font-semibold">{{ isBn() ? 'অ্যাকাউন্ট ড্যাশবোর্ড লোড হচ্ছে...' : 'Loading your account portal...' }}</p>
            </div>
          }
        } @else {
          <!-- ======================================================== -->
          <!-- PAGE 4 (CHECKOUT) & PAGE 5 (ORDER CONFIRMED WELCOME)     -->
          <!-- ======================================================== -->
          <app-sentrix-checkout-and-confirm
            [mode]="activePage() === 'confirmed' ? 'confirmed' : 'checkout'"
            [tenant]="tenant()"
            [storeName]="resolvedBrandName()"
            [hotline]="cfg().sections.header.hotlineNumber"
            [currency]="currency()"
            [primaryColor]="primaryColor()"
            [primarySoft]="primarySoft()"
            [darkMode]="effectiveDarkMode()"
            [isBn]="isBn()"
            [isMobileView]="isMobileView()"
            [cart]="cart()"
            [checkoutForm]="checkoutForm()"
            [subtotal]="cartSubtotal()"
            [deliveryCharge]="deliveryCharge()"
            [discountAmount]="discountAmount()"
            [grandTotal]="grandTotal()"
            [offers]="offers()"
            [appliedOffer]="appliedOffer()"
            [liveFraudResult]="liveFraudResult()"
            [codRestricted]="codRestricted()"
            [shieldBlockReason]="shieldBlockReason()"
            [submitting]="submittingOrder()"
            [customerEmail]="customerEmail()"
            [addressTag]="addressTag()"
            [selectedAreaId]="selectedAreaId()"
            [selectedGateway]="selectedGateway()"
            [trxReference]="trxReference()"
            [confirmedOrder]="confirmedOrderView()"
            [autoAccountCreated]="customerAuth.lastAutoAccountBanner()"
            (goHome)="openHome()"
            (goCatalog)="openCatalog()"
            (openDashboard)="openCustomerPortal('orders')"
            (qtyChange)="updateCartQty.emit($event)"
            (zoneChange)="checkoutZoneChange.emit($event)"
            (areaChange)="onCheckoutAreaChange($event)"
            (addressTagChange)="addressTag.set($event)"
            (customerEmailChange)="customerEmail.set($event)"
            (paymentMethodChange)="onCheckoutPaymentChange($event)"
            (trxReferenceChange)="onTrxReferenceChange($event)"
            (applyCoupon)="applyCoupon.emit($event)"
            (clearCoupon)="clearCoupon.emit()"
            (submitRequested)="submitOrderRequested.emit()"
          />
        }
      </main>

      <!-- ==================== SIGNATURE SOFT-TINTED FOOTER (EXACT REF 1 LAYOUT) ==================== -->
      @if (cfg().sections.footer.visible && isVisibleOnCurrentDevice('footer')) {
        <footer
          id="store-footer"
          class="builder-section-frame relative mt-10 border-t overflow-hidden"
          [class.is-preview-clickable]="previewMode()"
          [class.is-selected]="previewMode() && selectedSection() === 'footer'"
          [class.pb-20]="isMobileView()"
          [class]="effectiveDarkMode() ? 'border-white/10' : 'border-black/[0.05]'"
          [style.background-color]="footerBgColor()"
          [style.color]="effectiveDarkMode() ? '#cbd5e1' : cfg().sections.footer.textColor"
          data-builder-section="footer"
          data-builder-label="Footer"
          tabindex="0"
          (click)="onPreviewSectionClick('footer', $event)"
          (keydown.enter)="onPreviewSectionClick('footer', $event)"
        >
          @if (previewMode() && selectedSection() === 'footer') {
            <app-sentrix-canvas-section-bar
              label="Footer"
              [deviceScope]="sectionDeviceScope('footer')"
              (action)="emitSectionQuickAction('footer', $event)"
            />
          }

          @if (isMobileView()) {
            <!-- ==================== COMPACT MOBILE FOOTER ==================== -->
            <div class="w-full px-4 py-5 space-y-4">
              <!-- Compact Brand + Socials Row -->
              @if (cfg().sections.footer.showCompanyInfo) {
                <div class="flex items-center justify-between gap-3">
                  <app-sentrix-brand-logo
                    [brandName]="resolvedBrandName()"
                    [logoUrl]="cfg().sections.footer.logoUrl || cfg().sections.header.logoUrl"
                    [brandDisplay]="cfg().sections.header.brandDisplay"
                    [logoHeight]="30"
                    [primaryColor]="primaryColor()"
                    [darkSurface]="effectiveDarkMode()"
                    [inlineName]="true"
                  />
                  @if (cfg().sections.footer.showSocialLinks) {
                    <div class="flex items-center gap-1.5 shrink-0">
                      <a
                        [href]="whatsappUrl()"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="WhatsApp"
                        class="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">chat</mat-icon>
                      </a>
                      <a
                        [href]="messengerUrl()"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Messenger"
                        class="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">forum</mat-icon>
                      </a>
                      <a
                        [href]="'mailto:' + (cfg().sections.footer.contactEmail || 'support@sentrixcommerce.com')"
                        aria-label="Email"
                        class="flex h-7 w-7 items-center justify-center rounded-full"
                        [style.background-color]="primarySoft()"
                        [style.color]="primaryColor()"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">mail</mat-icon>
                      </a>
                    </div>
                  }
                </div>

                @if (cfg().sections.footer.contactPhone) {
                  <div
                    class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                    [class]="effectiveDarkMode() ? 'border-white/10 bg-white/[0.03]' : 'border-black/[0.06] bg-white/80'"
                  >
                    <a
                      [href]="'tel:' + cfg().sections.footer.contactPhone"
                      class="inline-flex items-center gap-2 min-w-0"
                    >
                      <span
                        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                        [style.background-color]="primarySoft()"
                        [style.color]="primaryColor()"
                      >
                        <mat-icon class="!text-[15px] !w-4 !h-4">call</mat-icon>
                      </span>
                      <span class="min-w-0 leading-tight">
                        <span class="block text-[9.5px] font-semibold opacity-65">{{ cfg().sections.header.hotlineLabel || 'Hotline' }}</span>
                        <span
                          class="block text-xs font-extrabold tabular-nums truncate"
                          [style.color]="effectiveDarkMode() ? '#ffffff' : cfg().sections.footer.headingColor"
                        >
                          {{ cfg().sections.footer.contactPhone }}
                        </span>
                      </span>
                    </a>
                    @if (cfg().sections.footer.businessHours) {
                      <span class="text-[9.5px] opacity-65 text-right truncate max-w-[140px]">
                        {{ cfg().sections.footer.businessHours }}
                      </span>
                    }
                  </div>
                }
              }

              <!-- Clean 2-Column Essential Links Grid (Trimmed for Zero Vertical Bloat) -->
              <div class="grid grid-cols-2 gap-4 pt-0.5">
                @for (col of mobileCompactFooterColumns(); track col.id) {
                  <div class="space-y-1.5">
                    <h3
                      class="text-[11.5px] font-extrabold"
                      [style.color]="effectiveDarkMode() ? '#ffffff' : cfg().sections.footer.headingColor"
                    >
                      {{ col.title }}
                    </h3>
                    <ul class="space-y-1 text-[11px]">
                      @for (lnk of col.links; track lnk.label) {
                        <li>
                          <button
                            type="button"
                            (click)="navigateTarget(lnk.target)"
                            class="inline-flex items-center gap-1 opacity-85 hover:opacity-100 text-left leading-snug"
                          >
                            <mat-icon class="!text-[11px] !w-3 !h-3 opacity-65" [style.color]="primaryColor()">chevron_right</mat-icon>
                            <span class="truncate">{{ lnk.label }}</span>
                          </button>
                        </li>
                      }
                    </ul>
                  </div>
                }
              </div>

              <!-- Side-by-Side Compact Quick Action Pills -->
              @if (cfg().sections.footer.showAppLinks) {
                <div class="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    (click)="openCatalog()"
                    class="flex items-center gap-2 rounded-xl bg-slate-950 px-2.5 py-2 text-left text-white"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px] shrink-0">phone_iphone</mat-icon>
                    <span class="min-w-0 leading-tight">
                      <span class="block text-[8px] opacity-75">Web App</span>
                      <span class="block text-[10.5px] font-bold truncate">Instant Store</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    (click)="openCheckout()"
                    class="flex items-center gap-2 rounded-xl bg-slate-950 px-2.5 py-2 text-left text-white"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px] shrink-0">local_shipping</mat-icon>
                    <span class="min-w-0 leading-tight">
                      <span class="block text-[8px] opacity-75">Express COD</span>
                      <span class="block text-[10.5px] font-bold truncate">64 Districts</span>
                    </span>
                  </button>
                </div>
              }

              <!-- Compact Payment Strip + Single Copyright Line -->
              <div
                class="space-y-2.5 border-t pt-3.5"
                [class]="effectiveDarkMode() ? 'border-white/10' : 'border-black/[0.06]'"
              >
                @if (cfg().sections.footer.showPaymentMethods) {
                  @if (cfg().sections.footer.customPaymentImage) {
                    <img
                      [src]="cfg().sections.footer.customPaymentImage"
                      alt="Accepted Payment Methods"
                      loading="lazy"
                      decoding="async"
                      class="max-h-8 w-auto object-contain"
                      referrerpolicy="no-referrer"
                    />
                  } @else {
                    <div class="flex flex-wrap items-center gap-1">
                      @for (pm of activeFooterPaymentBadges(); track pm.id) {
                        <span
                          class="inline-flex items-center justify-center rounded border px-1.5 py-0.5 text-[9.5px] font-extrabold"
                          [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white'"
                          [style.color]="pm.color"
                        >
                          {{ pm.short }}
                        </span>
                      }
                    </div>
                  }
                }
                <p class="text-[10px] opacity-75 leading-snug">
                  <span>{{ cfg().sections.footer.copyrightText }}</span>
                  @if (cfg().sections.footer.designerCredit) {
                    <span class="mx-1.5 opacity-45">|</span>
                    <span class="font-semibold">{{ cfg().sections.footer.designerCredit }}</span>
                  }
                </p>
              </div>
            </div>
          } @else {
            <!-- ==================== DESKTOP 6-COLUMN FOOTER ==================== -->
            <div [class]="containerClass() + ' py-10 space-y-7'">
              <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
                <!-- Column 1: Brand Info & Socials -->
                @if (cfg().sections.footer.showCompanyInfo) {
                  <div class="space-y-3">
                    <app-sentrix-brand-logo
                      [brandName]="resolvedBrandName()"
                      [logoUrl]="cfg().sections.footer.logoUrl || cfg().sections.header.logoUrl"
                      [brandDisplay]="cfg().sections.header.brandDisplay"
                      [logoHeight]="cfg().sections.footer.logoHeight"
                      [primaryColor]="primaryColor()"
                      [darkSurface]="effectiveDarkMode()"
                      [inlineName]="true"
                    />
                    <p class="text-[11.5px] leading-relaxed opacity-80">
                      {{ cfg().sections.footer.tagline }}
                    </p>
                    @if (cfg().sections.footer.showSocialLinks) {
                      <div class="flex flex-wrap items-center gap-2 pt-0.5">
                        <a
                          [href]="whatsappUrl()"
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="WhatsApp"
                          class="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors"
                        >
                          <mat-icon class="!text-[15px] !w-4 !h-4">chat</mat-icon>
                        </a>
                        <a
                          [href]="messengerUrl()"
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Messenger"
                          class="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-500 hover:text-white transition-colors"
                        >
                          <mat-icon class="!text-[15px] !w-4 !h-4">forum</mat-icon>
                        </a>
                        <a
                          [href]="'mailto:' + (cfg().sections.footer.contactEmail || 'support@sentrixcommerce.com')"
                          aria-label="Email"
                          class="flex h-7 w-7 items-center justify-center rounded-full transition-colors"
                          [style.background-color]="primarySoft()"
                          [style.color]="primaryColor()"
                        >
                          <mat-icon class="!text-[15px] !w-4 !h-4">mail</mat-icon>
                        </a>
                      </div>
                    }
                  </div>

                  <!-- Column 2: Prominent Hotline & Business Hours (Ref 1) -->
                  <div class="space-y-2.5 lg:border-r lg:pr-4" [class]="effectiveDarkMode() ? 'lg:border-white/10' : 'lg:border-black/[0.06]'">
                    @if (cfg().sections.footer.contactPhone) {
                      <div class="flex items-start gap-2.5">
                        <span
                          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                          [style.background-color]="primarySoft()"
                          [style.color]="primaryColor()"
                        >
                          <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">call</mat-icon>
                        </span>
                        <div class="min-w-0">
                          <p class="text-[10.5px] font-semibold opacity-70">{{ cfg().sections.header.hotlineLabel || 'Hotline' }}</p>
                          <a
                            [href]="'tel:' + cfg().sections.footer.contactPhone"
                            class="block text-sm font-extrabold tabular-nums hover:underline"
                            [style.color]="effectiveDarkMode() ? '#ffffff' : cfg().sections.footer.headingColor"
                          >
                            {{ cfg().sections.footer.contactPhone }}
                          </a>
                        </div>
                      </div>
                    }
                    @if (cfg().sections.footer.businessHours) {
                      <p class="text-[11px] opacity-75 leading-snug">
                        {{ cfg().sections.footer.businessHours }}
                      </p>
                    }
                    @if (cfg().sections.footer.contactEmail) {
                      <p class="text-[11px] font-medium opacity-80 truncate">
                        {{ cfg().sections.footer.contactEmail }}
                      </p>
                    }
                  </div>
                }

                <!-- Columns 3–5: Dynamic Footer Navigation Links -->
                @for (col of cfg().sections.footer.columns.slice(0, 3); track col.id) {
                  <div class="space-y-2.5">
                    <h3
                      class="text-xs sm:text-[13px] font-extrabold"
                      [style.color]="effectiveDarkMode() ? '#ffffff' : cfg().sections.footer.headingColor"
                    >
                      {{ col.title }}
                    </h3>
                    <ul class="space-y-1.5 text-[11.5px]">
                      @for (lnk of col.links; track lnk.label) {
                        <li>
                          <button
                            type="button"
                            (click)="navigateTarget(lnk.target)"
                            class="inline-flex items-center gap-1 opacity-85 hover:opacity-100 hover:underline transition-opacity text-left"
                          >
                            <mat-icon class="!text-[12px] !w-3 !h-3 opacity-70" [style.color]="primaryColor()">chevron_right</mat-icon>
                            <span>{{ lnk.label }}</span>
                          </button>
                        </li>
                      }
                    </ul>
                  </div>
                }

                <!-- Column 6: Shop On The Go -->
                @if (cfg().sections.footer.showAppLinks) {
                  <div class="space-y-2.5">
                    <h3
                      class="text-xs sm:text-[13px] font-extrabold"
                      [style.color]="effectiveDarkMode() ? '#ffffff' : cfg().sections.footer.headingColor"
                    >
                      {{ isBn() ? 'মোবাইলে শপিং করুন' : 'Shop On The Go' }}
                    </h3>
                    <p class="text-[11px] opacity-80 leading-snug">
                      {{ isBn() ? 'যেকোনো মোবাইল থেকে দ্রুত অর্ডার ও ট্র্যাকিং করুন।' : 'Fast mobile shopping & real-time order updates across Bangladesh.' }}
                    </p>
                    <div class="flex flex-col gap-2 max-w-[155px]">
                      <button
                        type="button"
                        (click)="openCatalog()"
                        class="flex items-center gap-2 rounded-xl bg-slate-950 px-3 py-1.5 text-left text-white hover:bg-slate-800 transition-colors"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">phone_iphone</mat-icon>
                        <span class="leading-tight">
                          <span class="block text-[8.5px] opacity-75">Web App</span>
                          <span class="block text-[11px] font-bold">Instant Store</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        (click)="openCheckout()"
                        class="flex items-center gap-2 rounded-xl bg-slate-950 px-3 py-1.5 text-left text-white hover:bg-slate-800 transition-colors"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">local_shipping</mat-icon>
                        <span class="leading-tight">
                          <span class="block text-[8.5px] opacity-75">Express COD</span>
                          <span class="block text-[11px] font-bold">64 Districts</span>
                        </span>
                      </button>
                    </div>
                  </div>
                }
              </div>

              <!-- Bottom Split Row: Accepted Payment Methods Left | Copyright Right (Ref 1) -->
              <div
                class="flex flex-col md:flex-row md:items-end justify-between gap-4 border-t pt-5"
                [class]="effectiveDarkMode() ? 'border-white/10' : 'border-black/[0.06]'"
              >
                @if (cfg().sections.footer.showPaymentMethods) {
                  <div class="space-y-2">
                    <p
                      class="text-[11px] font-extrabold"
                      [style.color]="effectiveDarkMode() ? '#f8fafc' : cfg().sections.footer.headingColor"
                    >
                      {{ isBn() ? 'গ্রহণযোগ্য পেমেন্ট মেথড' : 'Accepted Payment Methods' }}
                    </p>
                    @if (cfg().sections.footer.customPaymentImage) {
                      <img
                        [src]="cfg().sections.footer.customPaymentImage"
                        alt="Accepted Payment Methods"
                        loading="lazy"
                        decoding="async"
                        class="max-h-10 w-auto object-contain"
                        referrerpolicy="no-referrer"
                      />
                    } @else {
                      <div class="flex flex-wrap items-center gap-1.5">
                        @for (pm of activeFooterPaymentBadges(); track pm.id) {
                          <span
                            class="inline-flex items-center justify-center rounded-md border px-2.5 py-1 text-[10px] font-extrabold shadow-2xs"
                            [class]="effectiveDarkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white'"
                            [style.color]="pm.color"
                          >
                            {{ pm.short }}
                          </span>
                        }
                      </div>
                    }
                  </div>
                }

                <div class="text-[11px] opacity-80 md:text-right">
                  <span>{{ cfg().sections.footer.copyrightText }}</span>
                  @if (cfg().sections.footer.designerCredit) {
                    <span class="mx-2 opacity-45">|</span>
                    <span class="font-semibold">{{ cfg().sections.footer.designerCredit }}</span>
                  }
                </div>
              </div>
            </div>
          }
        </footer>
      }

      <!-- ==================== MOBILE FIXED BOTTOM TAB BAR (EXACT REF 2) ==================== -->
      @if (isMobileView()) {
        <nav
          aria-label="Mobile Bottom Navigation"
          class="fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md shadow-[0_-4px_20px_rgba(15,23,42,0.08)]"
          [class]="effectiveDarkMode() ? 'border-white/10 bg-[#0d1017]/95' : 'border-slate-200/85 bg-white/96'"
        >
          <div class="grid grid-cols-5 items-center px-1.5 py-1.5">
            <!-- Home -->
            <button
              type="button"
              (click)="openHome()"
              class="flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-colors"
              [style.background-color]="activePage() === 'home' ? primarySoft() : ''"
              [style.color]="activePage() === 'home' ? primaryColor() : ''"
              [class]="activePage() === 'home' ? 'font-bold' : (effectiveDarkMode() ? 'text-slate-400' : 'text-slate-600')"
            >
              <mat-icon class="!text-[21px] !w-5 !h-5">home</mat-icon>
              <span class="text-[10px] leading-none">{{ isBn() ? 'হোম' : 'Home' }}</span>
            </button>

            <!-- Categories -->
            <button
              type="button"
              (click)="selectCategoryAndBrowse('ALL')"
              class="flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-colors"
              [style.background-color]="activePage() === 'catalog' && !filterOnSaleOnly() && !filterWishlistOnly() ? primarySoft() : ''"
              [style.color]="activePage() === 'catalog' && !filterOnSaleOnly() && !filterWishlistOnly() ? primaryColor() : ''"
              [class]="activePage() === 'catalog' && !filterOnSaleOnly() && !filterWishlistOnly() ? 'font-bold' : (effectiveDarkMode() ? 'text-slate-400' : 'text-slate-600')"
            >
              <mat-icon class="!text-[21px] !w-5 !h-5">grid_view</mat-icon>
              <span class="text-[10px] leading-none">{{ isBn() ? 'ক্যাটাগরি' : 'Categories' }}</span>
            </button>

            <!-- Deals -->
            <button
              type="button"
              (click)="openCatalogOnSale()"
              class="relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-colors"
              [style.background-color]="activePage() === 'catalog' && filterOnSaleOnly() && !filterWishlistOnly() ? primarySoft() : ''"
              [style.color]="activePage() === 'catalog' && filterOnSaleOnly() && !filterWishlistOnly() ? primaryColor() : ''"
              [class]="activePage() === 'catalog' && filterOnSaleOnly() && !filterWishlistOnly() ? 'font-bold' : (effectiveDarkMode() ? 'text-slate-400' : 'text-slate-600')"
            >
              <span class="relative">
                <mat-icon class="!text-[21px] !w-5 !h-5">bolt</mat-icon>
                <span
                  class="absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full"
                  [style.background-color]="primaryColor()"
                ></span>
              </span>
              <span class="text-[10px] leading-none">{{ isBn() ? 'ডিলস' : 'Deals' }}</span>
            </button>

            <!-- Favorite -->
            <button
              type="button"
              (click)="toggleWishlistFilter()"
              class="relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-colors"
              [style.background-color]="(activePage() === 'catalog' && filterWishlistOnly()) || (activePage() === 'account' && activePortalTab() === 'wishlist') ? primarySoft() : ''"
              [style.color]="(activePage() === 'catalog' && filterWishlistOnly()) || (activePage() === 'account' && activePortalTab() === 'wishlist') ? primaryColor() : ''"
              [class]="(activePage() === 'catalog' && filterWishlistOnly()) || (activePage() === 'account' && activePortalTab() === 'wishlist') ? 'font-bold' : (effectiveDarkMode() ? 'text-slate-400' : 'text-slate-600')"
            >
              <span class="relative">
                <mat-icon class="!text-[21px] !w-5 !h-5">{{ (activePage() === 'catalog' && filterWishlistOnly()) || (activePage() === 'account' && activePortalTab() === 'wishlist') ? 'favorite' : 'favorite_border' }}</mat-icon>
                @if (wishlistIds().size > 0) {
                  <span
                    class="absolute -top-1 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-[8.5px] font-bold text-white tabular-nums"
                    [style.background-color]="primaryColor()"
                  >
                    {{ wishlistIds().size }}
                  </span>
                }
              </span>
              <span class="text-[10px] leading-none">{{ isBn() ? 'ফেভারিট' : 'Favorite' }}</span>
            </button>

            <!-- Account -->
            <button
              type="button"
              (click)="customerAuth.isLoggedIn() ? openCustomerPortal('dashboard') : openAuthModal('login')"
              class="flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-colors"
              [style.background-color]="activePage() === 'account' && activePortalTab() !== 'wishlist' ? primarySoft() : ''"
              [style.color]="activePage() === 'account' && activePortalTab() !== 'wishlist' ? primaryColor() : ''"
              [class]="activePage() === 'account' && activePortalTab() !== 'wishlist' ? 'font-bold' : (effectiveDarkMode() ? 'text-slate-400' : 'text-slate-600')"
            >
              <mat-icon class="!text-[21px] !w-5 !h-5">{{ customerAuth.isLoggedIn() ? 'account_circle' : 'person_outline' }}</mat-icon>
              <span class="text-[10px] leading-none">{{ isBn() ? 'অ্যাকাউন্ট' : 'Account' }}</span>
            </button>
          </div>
        </nav>
      }

      <!-- ==================== MOBILE NAVIGATION DRAWER (EXACT REF 3) ==================== -->
      @if (mobileDrawerOpen()) {
        <app-sentrix-mobile-drawer
          [brandName]="resolvedBrandName()"
          [logoUrl]="cfg().sections.header.logoUrl"
          [storeSlug]="storeSlug()"
          [primaryColor]="primaryColor()"
          [primarySoft]="primarySoft()"
          [darkMode]="effectiveDarkMode()"
          [isBn]="isBn()"
          [activePage]="activePage()"
          [wishlistCount]="wishlistIds().size"
          [customerName]="customerAuth.isLoggedIn() ? customerAuth.displayName() : ''"
          [customerInitials]="customerAuth.initials()"
          (closed)="mobileDrawerOpen.set(false)"
          (toggleLanguage)="toggleLanguage.emit()"
          (toggleDarkMode)="toggleStoreThemeMode()"
          (navigateAction)="handleMobileDrawerAction($event)"
        />
      }

      <!-- ==================== RIGHT-EDGE FLOATING MINI-CART PILL (DESKTOP ONLY) ==================== -->
      @if (cfg().themeSettings.storeSettings.showFloatingCart && !previewMode() && !miniaturePreview() && !isMobileView()) {
        <button
          type="button"
          (click)="cartDrawerOpen.set(true)"
          class="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center overflow-hidden rounded-l-xl border border-r-0 shadow-lg transition-transform hover:-translate-x-0.5"
          [class]="effectiveDarkMode() ? 'border-white/15 bg-[#151821]' : 'border-slate-200 bg-white'"
        >
          <span class="flex flex-col items-center px-2.5 py-2">
            <mat-icon class="!text-[19px] !w-5 !h-5" [style.color]="primaryColor()">shopping_bag</mat-icon>
            <span class="mt-0.5 text-[10px] font-bold tabular-nums" [class]="effectiveDarkMode() ? 'text-slate-200' : 'text-slate-700'">
              {{ cartCount() }} {{ isBn() ? 'টি' : 'items' }}
            </span>
          </span>
          <span
            class="w-full px-2.5 py-1 text-[10px] font-extrabold text-white tabular-nums"
            [style.background-color]="primaryColor()"
          >
            {{ currency() }}{{ cartSubtotal() | number }}
          </span>
        </button>
      }

      <!-- ==================== FLOATING SOCIAL WIDGET (WHATSAPP / MESSENGER) ==================== -->
      @if (cfg().themeSettings.socialWidget.enabled && !miniaturePreview() && !isMobileView() && (tenant()?.chatWidgetConfig?.whatsappNumber || tenant()?.chatWidgetConfig?.messengerPageId)) {
        <div
          class="fixed bottom-5 z-40 flex flex-col gap-2"
          [class]="cfg().themeSettings.socialWidget.position === 'bottom-left' ? 'left-5' : 'right-5'"
        >
          @if (tenant()?.chatWidgetConfig?.whatsappNumber) {
            <a
              [href]="whatsappUrl()"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp Support"
              class="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg transition-transform hover:scale-105"
            >
              <mat-icon class="!text-[22px] !w-5 !h-5">chat</mat-icon>
            </a>
          }
          @if (tenant()?.chatWidgetConfig?.messengerPageId) {
            <a
              [href]="messengerUrl()"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Messenger Support"
              class="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg transition-transform hover:scale-105"
            >
              <mat-icon class="!text-[22px] !w-5 !h-5">forum</mat-icon>
            </a>
          }
        </div>
      }

      <!-- ==================== QUICK CART SLIDE-OVER DRAWER ==================== -->
      @if (cartDrawerOpen()) {
        <div class="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close cart drawer"
            (click)="cartDrawerOpen.set(false)"
            class="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          ></button>
          <aside
            class="relative z-10 flex h-full w-full max-w-md flex-col border-l shadow-2xl"
            [class]="effectiveDarkMode() ? 'border-white/10 bg-[#12151e] text-white' : 'border-slate-200 bg-white text-slate-900'"
          >
            <div class="flex items-center justify-between border-b px-5 py-4" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
              <div class="flex items-center gap-2">
                <mat-icon class="!text-[20px]" [style.color]="primaryColor()">shopping_bag</mat-icon>
                <h2 class="text-sm font-extrabold">
                  {{ isBn() ? 'শপিং ব্যাগ' : 'Shopping Cart' }} ({{ cartCount() }})
                </h2>
              </div>
              <button
                type="button"
                (click)="cartDrawerOpen.set(false)"
                aria-label="Close"
                class="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <mat-icon class="!text-[19px]">close</mat-icon>
              </button>
            </div>

            <div class="flex-1 overflow-y-auto p-5 space-y-3">
              @if (cart().length === 0) {
                <div class="py-16 text-center space-y-2 opacity-65">
                  <mat-icon class="!text-[40px]">remove_shopping_cart</mat-icon>
                  <p class="text-xs font-semibold">{{ isBn() ? 'কার্টে এখনো কোনো পণ্য নেই' : 'Your cart is empty' }}</p>
                </div>
              } @else {
                @for (line of cart(); track line.key) {
                  <div
                    class="flex items-center gap-3 rounded-xl border p-3"
                    [class]="effectiveDarkMode() ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/50'"
                  >
                    <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border p-1" [class]="effectiveDarkMode() ? 'border-white/10 bg-[#0d1017]' : 'border-slate-200 bg-white'">
                      @if (line.product.desktopImage) {
                        <img [src]="line.product.desktopImage" [alt]="line.product.name" class="h-full w-full object-contain" referrerpolicy="no-referrer" />
                      } @else {
                        <mat-icon class="!text-[20px] opacity-40">inventory_2</mat-icon>
                      }
                    </div>
                    <div class="min-w-0 flex-1">
                      <p class="text-xs font-bold truncate">{{ line.product.name }}</p>
                      <p class="text-xs font-extrabold tabular-nums mt-0.5" [style.color]="primaryColor()">
                        {{ currency() }}{{ line.unitPrice * line.qty | number }}
                      </p>
                      <div class="mt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          (click)="updateCartQty.emit({ key: line.key, delta: -1 })"
                          class="flex h-6 w-6 items-center justify-center rounded border text-xs font-bold"
                          [class]="effectiveDarkMode() ? 'border-white/15' : 'border-slate-200'"
                        >
                          −
                        </button>
                        <span class="w-6 text-center text-xs font-bold tabular-nums">{{ line.qty }}</span>
                        <button
                          type="button"
                          (click)="updateCartQty.emit({ key: line.key, delta: 1 })"
                          class="flex h-6 w-6 items-center justify-center rounded border text-xs font-bold"
                          [class]="effectiveDarkMode() ? 'border-white/15' : 'border-slate-200'"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                }
              }
            </div>

            @if (cart().length > 0) {
              <div class="border-t p-5 space-y-3" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
                <div class="flex items-center justify-between text-sm font-extrabold tabular-nums">
                  <span>{{ isBn() ? 'সাবটোটাল' : 'Subtotal' }}</span>
                  <span [style.color]="primaryColor()">{{ currency() }}{{ cartSubtotal() | number }}</span>
                </div>
                <button
                  type="button"
                  (click)="proceedToCheckoutFromDrawer()"
                  class="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-95"
                  [style.background-color]="primaryColor()"
                >
                  <span>{{ isBn() ? 'চেকআউট করুন' : 'Proceed to Checkout' }}</span>
                  <mat-icon class="!text-[17px] !w-4 !h-4">arrow_forward</mat-icon>
                </button>
              </div>
            }
          </aside>
        </div>
      }

      <!-- ==================== CUSTOMER UPDATES & PUSH NOTIFICATIONS DRAWER ==================== -->
      @if (notifDrawerOpen()) {
        <div class="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close notifications drawer"
            (click)="closeNotifDrawer()"
            class="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          ></button>
          <aside
            class="relative z-10 flex h-full w-full max-w-md flex-col border-l shadow-2xl"
            [class]="effectiveDarkMode() ? 'border-white/10 bg-[#12151e] text-white' : 'border-slate-200 bg-white text-slate-900'"
          >
            <div class="flex items-center justify-between border-b px-5 py-4" [class]="effectiveDarkMode() ? 'border-white/10' : 'border-slate-100'">
              <div class="flex items-center gap-2">
                <mat-icon class="!text-[20px]" [style.color]="primaryColor()">notifications_active</mat-icon>
                <h2 class="text-sm font-extrabold">
                  {{ isBn() ? 'স্টোর আপডেট ও অফার' : 'Store Updates & Offers' }}
                </h2>
              </div>
              <button
                type="button"
                (click)="closeNotifDrawer()"
                aria-label="Close notifications"
                class="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <mat-icon class="!text-[19px]">close</mat-icon>
              </button>
            </div>

            <!-- Browser Push Opt-In Strip -->
            <div class="border-b px-5 py-3 flex items-center justify-between gap-3 text-xs" [class]="effectiveDarkMode() ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50/70'">
              <div class="min-w-0">
                <p class="font-bold">{{ isBn() ? 'তাৎক্ষণিক ব্রাউজার পুশ' : 'Instant Offer Alerts' }}</p>
                <p class="text-[11px] opacity-70 truncate">
                  @if (browserPushStatus() === 'granted') {
                    {{ isBn() ? 'অ্যালার্ট চালু আছে' : 'Push alerts active on this browser' }}
                  } @else if (browserPushStatus() === 'denied') {
                    {{ isBn() ? 'ব্রাউজারে নোটিফিকেশন ব্লক করা' : 'Notifications blocked in browser settings' }}
                  } @else {
                    {{ isBn() ? 'নতুন ডিল ও ডিসকাউন্ট পান' : 'Get notified of flash deals & launches' }}
                  }
                </p>
              </div>
              @if (browserPushStatus() !== 'granted' && browserPushStatus() !== 'denied' && browserPushStatus() !== 'unsupported') {
                <button
                  type="button"
                  (click)="enableCustomerBrowserPush()"
                  class="shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold text-white transition-opacity hover:opacity-90"
                  [style.background-color]="primaryColor()"
                >
                  {{ isBn() ? 'চালু করুন' : 'Enable Push' }}
                </button>
              } @else if (browserPushStatus() === 'granted') {
                <span class="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5">check_circle</mat-icon>
                  {{ isBn() ? 'চালু' : 'Active' }}
                </span>
              }
            </div>

            <!-- Broadcasts List -->
            <div class="flex-1 overflow-y-auto p-5 space-y-3">
              @if (customerBroadcasts().length === 0) {
                <div class="py-16 text-center space-y-2 opacity-65">
                  <mat-icon class="!text-[40px]">notifications_paused</mat-icon>
                  <p class="text-xs font-semibold">{{ isBn() ? 'এই মুহূর্তে কোনো নতুন আপডেট নেই' : 'No new store updates right now' }}</p>
                </div>
              } @else {
                @for (b of customerBroadcasts(); track b.id) {
                  <div
                    class="rounded-2xl border p-4 space-y-2"
                    [class]="effectiveDarkMode() ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200/90 bg-slate-50/60'"
                  >
                    <div class="flex items-start justify-between gap-2">
                      <p class="text-xs sm:text-sm font-extrabold">{{ b.title }}</p>
                      @if (b.badgeText) {
                        <span
                          class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          [style.background-color]="primaryColor()"
                        >
                          {{ b.badgeText }}
                        </span>
                      }
                    </div>
                    <p class="text-xs leading-relaxed opacity-85">{{ b.body }}</p>
                    @if (b.actionUrl || b.actionLabel) {
                      <button
                        type="button"
                        (click)="handleBroadcastCta(b)"
                        class="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                        [style.color]="primaryColor()"
                      >
                        <span>{{ b.actionLabel || (isBn() ? 'অফার দেখুন' : 'Shop Now') }}</span>
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">arrow_forward</mat-icon>
                      </button>
                    }
                  </div>
                }
              }
            </div>
          </aside>
        </div>
      }

      <!-- ==================== CUSTOMER AUTH MODALS (LAZY-LOADED VIA @DEFER) ==================== -->
      @if (authModalMode(); as modalMode) {
        @defer {
          <app-sentrix-auth-modals
            [mode]="modalMode"
            [primaryColor]="primaryColor()"
            [primarySoft]="primarySoft()"
            [darkMode]="effectiveDarkMode()"
            [isBn]="isBn()"
            [promptReason]="authPromptReason()"
            (closed)="authModalMode.set(null); authPromptReason.set(''); pendingWishlistProductId.set(null)"
            (authenticated)="onAuthSuccess()"
            (loggedOut)="onLoggedOut()"
          />
        }
      }

      <!-- ==================== VISITOR CAMPAIGNS OVERLAY ==================== -->
      @if (!previewMode() && !miniaturePreview() && campaigns().length > 0) {
        <app-storefront-campaign-overlay
          [campaigns]="campaigns()"
          [tenant]="tenant()"
          [currentPage]="activePage()"
          [currentPath]="'/store/' + storeSlug()"
          [isLoggedIn]="customerAuth.isLoggedIn()"
          [isBn]="isBn()"
          [previewDisabled]="previewMode() || miniaturePreview()"
          (applyCouponCode)="applyCoupon.emit($event)"
          (navigateAction)="handleCampaignNavigation($event)"
          (campaignShown)="campaignShown.emit($event)"
          (campaignClicked)="campaignClicked.emit($event)"
        />
      }
    </div>
  `,
})
export class SentrixCommerceStorefront implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  readonly customerAuth = inject(SentrixCustomerAuth);

  readonly tenant = input<Tenant | null>(null);
  readonly storeSlug = input<string>('');
  readonly builderConfig = input.required<ThemeBuilderConfig>();
  readonly previewMode = input<boolean>(false);
  readonly miniaturePreview = input<boolean>(false);
  readonly categories = input<StoreCategory[]>([]);
  readonly products = input<StoreProduct[]>([]);
  readonly offers = input<StoreOffer[]>([]);
  readonly reviews = input<ProductReview[]>([]);
  readonly customerBroadcasts = input<CustomerBroadcast[]>([]);
  readonly campaigns = input<VisitorCampaign[]>([]);
  readonly productRatings = input<Record<string, { avg: number; count: number }>>({});

  readonly isBn = input<boolean>(false);
  readonly cart = input<SentrixCartLine[]>([]);
  readonly cartCount = input<number>(0);
  readonly cartSubtotal = input<number>(0);
  readonly deliveryCharge = input<number>(60);
  readonly discountAmount = input<number>(0);
  readonly grandTotal = input<number>(0);
  readonly appliedOffer = input<StoreOffer | null>(null);
  readonly checkoutForm = input.required<FormGroup>();
  readonly liveFraudResult = input<FraudCheckResult | null>(null);
  readonly codRestricted = input<boolean>(false);
  readonly shieldBlockReason = input<string | null>(null);
  readonly submittingOrder = input<boolean>(false);
  readonly lastSubmittedOrder = input<SentrixConfirmedOrderView | null>(null);
  readonly externalPage = input<StorefrontPageView | null>(null);
  readonly externalSelectedSection = input<BuilderSectionId | null>(null);
  readonly externalDarkMode = input<'light' | 'dark' | null>(null);
  readonly previewViewport = input<ViewportMode | null>(null);

  readonly toggleLanguage = output<void>();
  readonly addProductToCart = output<StoreProduct>();
  readonly addVariantToCart = output<{ product: StoreProduct; variant?: ProductVariant; qty: number }>();
  readonly updateCartQty = output<{ key: string; delta: number }>();
  readonly checkoutZoneChange = output<'INSIDE_DHAKA' | 'OUTSIDE_DHAKA'>();
  readonly checkoutPaymentChange = output<{ method: PaymentMethod; gatewayLabel: string; trxRef: string }>();
  readonly applyCoupon = output<string>();
  readonly clearCoupon = output<void>();
  readonly submitOrderRequested = output<void>();
  readonly submitReviewRequested = output<{ product: StoreProduct; name: string; comment: string }>();
  readonly sectionSelected = output<BuilderSectionId>();
  readonly sectionQuickAction = output<{ sectionId: BuilderSectionId; action: CanvasSectionQuickAction }>();
  readonly campaignShown = output<VisitorCampaign>();
  readonly campaignClicked = output<VisitorCampaign>();

  // Live preview override signals (updated via postMessage when inside 3-Pane Theme Customizer iframe)
  private readonly liveConfigOverride = signal<ThemeBuilderConfig | null>(null);
  readonly selectedSection = signal<BuilderSectionId | null>(null);

  // Storefront page router state (5 complete pages!)
  readonly activePage = signal<StorefrontPageView>('home');
  readonly activeProduct = signal<StoreProduct | null>(null);

  // Light / Dark Mode override (initializes from Theme Builder defaultThemeMode)
  private readonly userThemeModeOverride = signal<'light' | 'dark' | null>(null);

  // Responsive viewport detection (supports both real mobile/tablet browsers AND Theme Customizer viewport switcher!)
  private readonly windowWidth = signal<number>(1280);
  readonly isMobileView = computed<boolean>(() => {
    const pv = this.previewViewport();
    if (pv) return pv === 'mobile';
    return this.windowWidth() < 768;
  });
  readonly isTabletView = computed<boolean>(() => {
    const pv = this.previewViewport();
    if (pv) return pv === 'tablet';
    const w = this.windowWidth();
    return w >= 768 && w < 1024;
  });
  readonly desktopProductGridClass = computed<string>(() =>
    this.isTabletView()
      ? 'grid grid-cols-2 sm:grid-cols-3 gap-3.5'
      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4',
  );

  // Interactive UI State
  readonly searchQuery = signal('');
  readonly selectedCategoryId = signal<string>('ALL');
  readonly selectedCategoryIds = signal<Set<string>>(new Set());
  readonly filterMinPrice = signal<number>(0);
  readonly filterMaxPrice = signal<number>(50000);
  readonly filterInStockOnly = signal<boolean>(false);
  readonly filterOnSaleOnly = signal<boolean>(false);
  readonly filterWishlistOnly = signal<boolean>(false);
  readonly showAllFilterCats = signal<boolean>(false);
  readonly catalogSort = signal<'default' | 'price_asc' | 'price_desc' | 'discount'>('default');
  readonly catalogLayout = signal<'grid' | 'list'>('grid');
  readonly catalogPerPage = signal<number>(12);
  readonly catalogPage = signal<number>(1);
  readonly justForYouLimit = signal<number>(10);

  readonly catDropdownOpen = signal(false);
  readonly cartDrawerOpen = signal(false);
  readonly notifDrawerOpen = signal(false);
  readonly seenBroadcastIds = signal<Set<string>>(new Set());
  readonly browserPushStatus = signal<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  readonly unreadBroadcastCount = computed(() =>
    this.customerBroadcasts().filter((b) => !this.seenBroadcastIds().has(b.id)).length,
  );
  readonly mobileDrawerOpen = signal(false);
  readonly mobileCatalogFilterOpen = signal(false);
  readonly wishlistIds = signal<Set<string>>(new Set());

  readonly activeCatalogFilterCount = computed<number>(() => {
    let count = this.selectedCategoryIds().size;
    if (this.filterInStockOnly()) count++;
    if (this.filterOnSaleOnly()) count++;
    if (this.filterWishlistOnly()) count++;
    if (this.filterMinPrice() > 0 || this.filterMaxPrice() < this.catalogMaxBound()) count++;
    if (this.catalogSort() !== 'default') count++;
    return count;
  });
  readonly accountDropdownOpen = signal(false);
  readonly activePortalTab = signal<CustomerPortalTab>('dashboard');
  readonly authModalMode = signal<'login' | 'signup' | 'logout' | null>(null);
  readonly authPromptReason = signal('');
  readonly pendingWishlistProductId = signal<string | null>(null);

  // PDP State
  readonly pdpSelectedThumbIdx = signal(0);
  readonly pdpSelectedVariant = signal<ProductVariant | null>(null);
  readonly pdpQty = signal(1);
  readonly pdpTab = signal<'desc' | 'reviews' | 'delivery'>('desc');
  readonly reviewName = signal('');
  readonly reviewComment = signal('');

  // Checkout auxiliary UI state
  readonly customerEmail = signal('');
  readonly addressTag = signal<'HOME' | 'OFFICE' | 'OTHER'>('HOME');
  readonly selectedAreaId = signal('dhaka_metro');
  readonly selectedAreaLabel = signal('Dhaka City (Inside Dhaka)');
  readonly selectedGateway = signal<BdOnlineGatewayId>('BKASH');
  readonly selectedPaymentMethod = signal<PaymentMethod>('COD');
  readonly selectedPaymentLabel = signal('Cash on Delivery (COD)');
  readonly trxReference = signal('');

  private boundMessageHandler: ((ev: MessageEvent) => void) | null = null;
  private boundResizeHandler: (() => void) | null = null;

  readonly cfg = computed<ThemeBuilderConfig>(() => this.liveConfigOverride() ?? this.builderConfig());

  readonly effectiveDarkMode = computed<boolean>(() => {
    const ext = this.externalDarkMode();
    if (ext) return ext === 'dark';
    const ov = this.userThemeModeOverride();
    if (ov) return ov === 'dark';
    const mode = this.cfg().themeSettings.storeSettings.defaultThemeMode;
    if (mode === 'dark') return true;
    if (mode === 'auto' && isPlatformBrowser(this.platformId)) {
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    }
    return false;
  });

  readonly primaryColor = computed(() => this.cfg().themeSettings.colours.primary || '#EE2B55');
  readonly accentColor = computed(() => this.cfg().themeSettings.colours.accent || this.primaryColor());
  readonly primarySoft = computed(() => derivePrimarySoftSurface(this.primaryColor(), this.effectiveDarkMode()));
  readonly flashBannerDeepColor = computed(() => mixHexColors(this.primaryColor(), '#111827', 0.42));

  readonly pageCanvasBg = computed(() => {
    if (this.effectiveDarkMode()) return '#0B0D13';
    return this.cfg().themeSettings.colours.background || '#FFFFFF';
  });

  readonly pageTextColor = computed(() => {
    if (this.effectiveDarkMode()) return '#F1F5F9';
    return this.cfg().themeSettings.colours.foreground || '#0F172A';
  });

  readonly announcementBg = computed(() => {
    const custom = this.cfg().sections.announcementBar.style.bgColor;
    if (this.effectiveDarkMode()) {
      return custom && custom.toLowerCase() !== '#ffffff' ? custom : '#12151E';
    }
    return custom || '#FFFFFF';
  });

  readonly announcementText = computed(() => {
    const custom = this.cfg().sections.announcementBar.style.textColor;
    if (this.effectiveDarkMode()) {
      return custom && custom.toLowerCase() !== '#475569' ? custom : '#CBD5E1';
    }
    return custom || '#475569';
  });

  readonly footerBgColor = computed(() =>
    deriveFooterSurface(
      this.primaryColor(),
      this.cfg().sections.footer.bgColor,
      this.cfg().sections.footer.darkBgColor,
      this.effectiveDarkMode(),
    ),
  );

  readonly containerClass = computed(() =>
    this.cfg().themeSettings.layout.mode === 'full_width'
      ? 'w-full px-4 sm:px-8'
      : 'mx-auto w-full max-w-[1360px] px-4 sm:px-6',
  );

  readonly currency = computed(() => this.tenant()?.currencySymbol || '৳');

  readonly resolvedBrandName = computed(() => {
    const ov = this.cfg().sections.header.brandNameOverride?.trim();
    if (ov) return ov;
    return this.tenant()?.name || 'Sentrix Commerce';
  });

  readonly heroButtonColor = computed(() => {
    const style = this.cfg().sections.hero.style.buttonStyle;
    if (style === 'secondary') return this.cfg().themeSettings.colours.secondary || '#1E293B';
    if (style === 'accent') return this.accentColor();
    return this.primaryColor();
  });

  readonly resolvedNavLinks = computed(() => {
    const h = this.cfg().sections.header;
    if (h.useDbCategories && this.categories().length > 0) {
      return [
        { label: this.isBn() ? 'হোম' : 'Home', target: { type: 'page' as const, value: 'home' } },
        ...this.categories()
          .slice(0, 6)
          .map((c) => ({ label: c.name, target: { type: 'category' as const, value: c.id } })),
      ];
    }
    return h.navLinks;
  });

  readonly resolvedAnnouncementItems = computed(() => {
    const ab = this.cfg().sections.announcementBar.content;
    if (ab.utilityItems && ab.utilityItems.length > 0) return ab.utilityItems;
    return [
      { id: 'u1', icon: 'local_shipping', text: ab.message || (this.isBn() ? '৳১,৫০০+ অর্ডারে ফ্রি ডেলিভারি' : 'Free Delivery on orders over ৳1,500') },
      { id: 'u2', icon: 'verified_user', text: this.isBn() ? 'অথেনটিক পণ্য' : 'Authentic Products' },
      { id: 'u3', icon: 'autorenew', text: this.isBn() ? 'সহজ রিটার্ন' : 'Easy Returns' },
    ];
  });

  readonly resolvedAnnouncementRightLinks = computed(() => {
    const ab = this.cfg().sections.announcementBar.content;
    if (ab.rightLinks && ab.rightLinks.length > 0) return ab.rightLinks;
    return [
      { id: 'r1', icon: 'local_fire_department', label: this.isBn() ? 'ডেইলি ডিলস' : 'Daily Deals', target: '#flash-sale' },
      { id: 'r2', icon: 'help_outline', label: this.isBn() ? 'হেল্প সেন্টার' : 'Help Center', target: '#store-footer' },
    ];
  });

  readonly orderedHomeSections = computed<HomeReorderableSectionId[]>(() => {
    const raw = this.cfg().sectionOrder;
    const valid = new Set<HomeReorderableSectionId>(DEFAULT_HOME_SECTION_ORDER);
    const ordered: HomeReorderableSectionId[] = [];
    if (Array.isArray(raw)) {
      for (const id of raw) {
        if (valid.has(id) && !ordered.includes(id)) ordered.push(id);
      }
    }
    for (const fallbackId of DEFAULT_HOME_SECTION_ORDER) {
      if (!ordered.includes(fallbackId)) ordered.push(fallbackId);
    }
    return ordered;
  });

  readonly repeatedTrustBadges = computed(() => {
    const badges = this.cfg().sections.trustBadges.badges;
    return [...badges, ...badges];
  });

  readonly tickerRepeatedMessages = computed(() => {
    const msgs = this.cfg().sections.newsTicker.content.messages;
    return [...msgs, ...msgs];
  });

  readonly sidebarCategories = computed(() => this.categories().slice(0, 8));

  readonly displayCategories = computed(() => {
    const picked = this.cfg().sections.categories.categoryIds;
    const all = this.categories();
    if (!picked || picked.length === 0) return all.slice(0, 8);
    const map = new Map(all.map((c) => [c.id, c]));
    const resolved = picked.map((id) => map.get(id)).filter((c): c is StoreCategory => Boolean(c));
    return resolved.length > 0 ? resolved : all.slice(0, 8);
  });

  readonly repeatedCategories = computed(() => {
    const cats = this.displayCategories();
    return [...cats, ...cats];
  });

  readonly mobileCompactFooterColumns = computed(() => {
    const cols = this.cfg().sections.footer.columns;
    const shopCol = cols[0] ?? { id: 'shop', title: this.isBn() ? 'শপ' : 'Shop', links: [] };
    const helpLinks = [
      ...(cols[1]?.links ?? []).slice(0, 2),
      ...(cols[2]?.links ?? []).slice(0, 2),
    ].slice(0, 4);
    return [
      { id: shopCol.id, title: shopCol.title, links: shopCol.links.slice(0, 4) },
      {
        id: 'help_compact',
        title: this.isBn() ? 'সাপোর্ট ও নীতি' : 'Help & Policies',
        links: helpLinks.length > 0 ? helpLinks : (cols[1]?.links ?? []).slice(0, 4),
      },
    ];
  });

  readonly flashSaleProducts = computed<{ product: StoreProduct; dealPrice: number | null }[]>(() => {
    const items = this.cfg().sections.flashSale.items;
    const all = this.products();
    if (items && items.length > 0) {
      const map = new Map(all.map((p) => [p.id, p]));
      const out = items
        .map((it) => {
          const p = map.get(it.productId);
          return p ? { product: p, dealPrice: it.dealPrice > 0 ? it.dealPrice : null } : null;
        })
        .filter((x): x is { product: StoreProduct; dealPrice: number | null } => Boolean(x));
      if (out.length > 0) return out.slice(0, 6);
    }
    const discounted = all.filter((p) => p.regularPrice > p.salePrice);
    const fallback = discounted.length > 0 ? discounted : all;
    return fallback.slice(0, 6).map((product) => ({ product, dealPrice: null }));
  });

  readonly featuredList = computed(() => {
    const ids = this.cfg().sections.featuredProducts.productIds;
    const all = this.products();
    if (ids && ids.length > 0) {
      const map = new Map(all.map((p) => [p.id, p]));
      const resolved = ids.map((id) => map.get(id)).filter((p): p is StoreProduct => Boolean(p));
      if (resolved.length > 0) return resolved.slice(0, 10);
    }
    return all.slice(0, 6);
  });

  readonly saleList = computed(() => {
    const ids = this.cfg().sections.sale.productIds;
    const all = this.products();
    if (ids && ids.length > 0) {
      const map = new Map(all.map((p) => [p.id, p]));
      const resolved = ids.map((id) => map.get(id)).filter((p): p is StoreProduct => Boolean(p));
      if (resolved.length > 0) return resolved.slice(0, 10);
    }
    const discounted = all.filter((p) => p.regularPrice > p.salePrice);
    return (discounted.length > 0 ? discounted : all).slice(0, 6);
  });

  readonly newArrivalsList = computed(() => {
    const ids = this.cfg().sections.newArrivals.productIds;
    const all = this.products();
    if (ids && ids.length > 0) {
      const map = new Map(all.map((p) => [p.id, p]));
      const resolved = ids.map((id) => map.get(id)).filter((p): p is StoreProduct => Boolean(p));
      if (resolved.length > 0) return resolved.slice(0, 10);
    }
    return [...all].reverse().slice(0, 6);
  });

  readonly dealProduct = computed<StoreProduct | null>(() => {
    const pid = this.cfg().sections.dealOfTheDay.productId;
    const all = this.products();
    return all.find((p) => p.id === pid) ?? all[0] ?? null;
  });

  readonly shopByCategoryRows = computed(() => {
    const ids = this.cfg().sections.shopByCategory.categoryIds;
    const cats = this.categories();
    const chosenCats = ids.length > 0 ? cats.filter((c) => ids.includes(c.id)) : cats.slice(0, 2);
    return chosenCats
      .map((category) => ({
        category,
        items: this.products().filter((p) => p.categoryId === category.id).slice(0, 6),
      }))
      .filter((r) => r.items.length > 0);
  });

  readonly justForYouList = computed(() => this.products().slice(0, this.justForYouLimit()));

  readonly catalogMaxBound = computed(() => {
    const prices = this.products().map((p) => Math.max(p.regularPrice, p.salePrice));
    return Math.max(5000, ...prices);
  });

  readonly visibleFilterCategories = computed(() =>
    this.showAllFilterCats() ? this.categories() : this.categories().slice(0, 6),
  );

  readonly activeCategoryTitle = computed(() => {
    const chosen = this.selectedCategoryIds();
    if (chosen.size === 1) {
      const onlyId = Array.from(chosen)[0];
      const c = this.categories().find((x) => x.id === onlyId);
      if (c) return c.name;
    }
    if (this.filterWishlistOnly()) return this.isBn() ? 'আমার উইশলিস্ট' : 'My Wishlist';
    if (this.filterOnSaleOnly()) return this.isBn() ? 'সেল ও অফার পণ্য' : 'Flash Sale & Deals';
    return this.isBn() ? 'সকল পণ্য' : 'All Products';
  });

  readonly filteredCatalogProducts = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const catSet = this.selectedCategoryIds();
    const minP = this.filterMinPrice();
    const maxP = this.filterMaxPrice();
    const inStock = this.filterInStockOnly();
    const onSale = this.filterOnSaleOnly();
    const wishOnly = this.filterWishlistOnly();
    const wishSet = this.wishlistIds();

    let list = this.products().filter((p) => {
      const price = p.salePrice > 0 ? p.salePrice : p.regularPrice;
      if (price < minP || price > maxP) return false;
      if (inStock && p.stockQty <= 0) return false;
      if (onSale && p.regularPrice <= p.salePrice) return false;
      if (wishOnly && !wishSet.has(p.id)) return false;
      if (catSet.size > 0 && (!p.categoryId || !catSet.has(p.categoryId))) return false;
      if (q) {
        const hay = `${p.name} ${p.categoryName || ''} ${p.sku || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sort = this.catalogSort();
    if (sort === 'price_asc') {
      list = [...list].sort((a, b) => a.salePrice - b.salePrice);
    } else if (sort === 'price_desc') {
      list = [...list].sort((a, b) => b.salePrice - a.salePrice);
    } else if (sort === 'discount') {
      list = [...list].sort((a, b) => (b.regularPrice - b.salePrice) - (a.regularPrice - a.salePrice));
    }
    return list;
  });

  readonly catalogPageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredCatalogProducts().length / this.catalogPerPage())),
  );

  readonly catalogPageNumbers = computed(() =>
    Array.from({ length: this.catalogPageCount() }, (_, i) => i + 1),
  );

  readonly paginatedCatalogProducts = computed(() => {
    const page = Math.min(this.catalogPage(), this.catalogPageCount());
    const start = (page - 1) * this.catalogPerPage();
    return this.filteredCatalogProducts().slice(start, start + this.catalogPerPage());
  });

  readonly pdpReviews = computed(() => {
    const prod = this.activeProduct();
    if (!prod) return [];
    return this.reviews().filter((r) => r.productId === prod.id);
  });

  readonly relatedProducts = computed(() => {
    const prod = this.activeProduct();
    if (!prod) return [];
    const sameCat = this.products().filter((p) => p.id !== prod.id && p.categoryId === prod.categoryId);
    const others = this.products().filter((p) => p.id !== prod.id && p.categoryId !== prod.categoryId);
    return [...sameCat, ...others].slice(0, 4);
  });

  readonly confirmedOrderView = computed<SentrixConfirmedOrderView | null>(() => {
    const real = this.lastSubmittedOrder();
    if (real) return real;
    // Preview fallback so merchants can inspect Page 5 inside Theme Builder!
    if (this.previewMode() && this.activePage() === 'confirmed') {
      const sample = this.products()[0];
      const price = sample ? sample.salePrice : 1490;
      const dc = this.tenant()?.deliveryConfig?.insideDhakaCharge ?? 60;
      return {
        orderNumber: 'ORD-84920',
        customerName: 'Tanvir Ahmed',
        customerPhone: '01712-345678',
        customerAddress: 'House 14, Road 7, Dhanmondi, Dhaka',
        areaLabel: 'Dhaka City (Inside Dhaka)',
        addressTag: 'HOME',
        paymentMethodLabel: 'Cash on Delivery (COD)',
        items: [
          {
            productId: sample?.id || 'demo',
            name: sample?.name || 'Premium Chronograph Watch',
            variantLabel: 'Standard',
            qty: 1,
            unitCostSnapshot: Math.round(price * 0.6),
            unitSaleSnapshot: price,
            imageUrl: sample?.desktopImage,
          },
        ],
        subtotal: price,
        deliveryCharge: dc,
        discount: 0,
        grandTotal: price + dc,
        placedAt: new Date().toLocaleString(),
        estimatedDelivery: '1–2 business days',
      };
    }
    return null;
  });

  readonly activeFooterPaymentBadges = computed(() => {
    const enabled = new Set(this.cfg().sections.footer.paymentMethods);
    const filtered = BD_PAYMENT_METHODS.filter((m) => enabled.has(m.id));
    return filtered.length > 0 ? filtered : BD_PAYMENT_METHODS.slice(0, 6);
  });

  readonly whatsappUrl = computed(() => {
    const num = (this.tenant()?.chatWidgetConfig?.whatsappNumber || this.cfg().sections.header.hotlineNumber || '').replace(/\D/g, '');
    return num ? `https://wa.me/${num}` : '#store-footer';
  });

  readonly messengerUrl = computed(() => {
    const pg = (this.tenant()?.chatWidgetConfig?.messengerPageId || '').trim();
    return pg ? `https://m.me/${pg}` : '#store-footer';
  });

  constructor() {
    // Initialize single-store customer session storage whenever store slug resolves
    effect(() => {
      const slug = this.storeSlug() || this.tenant()?.slug || 'sentrix-commerce';
      this.customerAuth.initForStore(slug);
      if (isPlatformBrowser(this.platformId)) {
        try {
          const raw = localStorage.getItem(`ecomsentrix_seen_broadcasts_${slug}`);
          const parsed = raw ? (JSON.parse(raw) as unknown) : [];
          if (Array.isArray(parsed)) {
            this.seenBroadcastIds.set(new Set(parsed.filter((x): x is string => typeof x === 'string')));
          } else {
            this.seenBroadcastIds.set(new Set());
          }
        } catch {
          this.seenBroadcastIds.set(new Set());
        }
      }
    });

    // Automatically attach/create customer account & switch to Page 5 (Order Confirmed) when a real order completes!
    effect(() => {
      const done = this.lastSubmittedOrder();
      if (done) {
        this.customerAuth.autoCreateOrAttachFromOrder(done);
        this.activePage.set('confirmed');
        this.cartDrawerOpen.set(false);
        this.scrollTop();
      }
    });

    // Keep max price filter aligned when products load
    effect(() => {
      const bound = this.catalogMaxBound();
      if (this.filterMaxPrice() < bound && this.filterMaxPrice() === 50000) {
        this.filterMaxPrice.set(bound);
      }
    });

    // Direct reactive sync when rendered inline inside ThemeCustomizerShell
    effect(() => {
      const page = this.externalPage();
      if (page) {
        if (page === 'product' && !this.activeProduct() && this.products().length > 0) {
          this.activeProduct.set(this.products()[0]);
        }
        this.activePage.set(page);
      }
    });

    effect(() => {
      const sec = this.externalSelectedSection();
      if (this.previewMode()) {
        this.selectedSection.set(sec);
      }
    });
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.browserPushStatus.set(getBrowserPushPermission());

    if (!this.miniaturePreview()) {
      this.windowWidth.set(window.innerWidth);
      this.boundResizeHandler = () => this.windowWidth.set(window.innerWidth);
      window.addEventListener('resize', this.boundResizeHandler);
    }

    if (this.previewMode()) {
      this.boundMessageHandler = (ev: MessageEvent) => {
        if (ev.origin !== window.location.origin) return;
        const data = ev.data as {
          type?: string;
          config?: ThemeBuilderConfig;
          sectionId?: BuilderSectionId | null;
          page?: StorefrontPageView;
          darkMode?: 'light' | 'dark' | null;
        };
        if (!data || typeof data !== 'object') return;
        if (data.type === 'THEME_BUILDER_CONFIG_UPDATE' && data.config) {
          this.liveConfigOverride.set(data.config);
        } else if (data.type === 'THEME_BUILDER_SELECT_SECTION') {
          this.selectedSection.set(data.sectionId ?? null);
        } else if (data.type === 'THEME_BUILDER_SWITCH_PAGE' && data.page) {
          if (data.page === 'product' && !this.activeProduct() && this.products().length > 0) {
            this.activeProduct.set(this.products()[0]);
          }
          this.activePage.set(data.page);
          this.scrollTop();
        } else if (data.type === 'THEME_BUILDER_SET_DARK') {
          this.userThemeModeOverride.set(data.darkMode ?? null);
        }
      };
      window.addEventListener('message', this.boundMessageHandler);
      window.parent?.postMessage({ type: 'THEME_BUILDER_PREVIEW_READY' }, window.location.origin);
    }
  }

  ngOnDestroy(): void {
    if (this.boundMessageHandler && isPlatformBrowser(this.platformId)) {
      window.removeEventListener('message', this.boundMessageHandler);
    }
    if (this.boundResizeHandler && isPlatformBrowser(this.platformId)) {
      window.removeEventListener('resize', this.boundResizeHandler);
    }
  }

  handleMobileDrawerAction(
    action:
      | 'home'
      | 'categories'
      | 'flash-sale'
      | 'best-deals'
      | 'collections'
      | 'new-arrivals'
      | 'popular'
      | 'account'
      | 'orders'
      | 'wishlist'
      | 'support',
  ): void {
    this.mobileDrawerOpen.set(false);
    switch (action) {
      case 'home':
        this.openHome();
        break;
      case 'categories':
        this.selectCategoryAndBrowse('ALL');
        break;
      case 'flash-sale':
        if (this.activePage() !== 'home') {
          this.openHome();
          setTimeout(() => this.scrollToSection('flash-sale'), 90);
        } else {
          this.scrollToSection('flash-sale');
        }
        break;
      case 'best-deals':
        this.openCatalogOnSale();
        break;
      case 'collections':
        if (this.activePage() !== 'home') {
          this.openHome();
          setTimeout(() => this.scrollToSection('featured-collections'), 90);
        } else {
          this.scrollToSection('featured-collections');
        }
        break;
      case 'new-arrivals':
        this.openCatalog();
        break;
      case 'popular':
        if (this.activePage() !== 'home') {
          this.openHome();
          setTimeout(() => this.scrollToSection('popular-products'), 90);
        } else {
          this.scrollToSection('popular-products');
        }
        break;
      case 'wishlist':
        this.toggleWishlistFilter();
        break;
      case 'account':
        this.openCustomerPortal('dashboard');
        break;
      case 'orders':
        this.openCustomerPortal('orders');
        break;
      case 'support':
        this.scrollToSection('store-footer');
        break;
    }
  }

  trustBadgePalette(index: number): { lightBg: string; lightFg: string; darkBg: string; darkFg: string } {
    const palettes = [
      { lightBg: '#F3E8FF', lightFg: '#7C3AED', darkBg: 'rgba(139, 92, 246, 0.16)', darkFg: '#C4B5FD' },
      { lightBg: '#DCFCE7', lightFg: '#16A34A', darkBg: 'rgba(34, 197, 94, 0.16)', darkFg: '#86EFAC' },
      { lightBg: '#FFEDD5', lightFg: '#EA580C', darkBg: 'rgba(249, 115, 22, 0.16)', darkFg: '#FDBA74' },
      { lightBg: '#CCFBF1', lightFg: '#0D9488', darkBg: 'rgba(20, 184, 166, 0.16)', darkFg: '#5EEAD4' },
      { lightBg: '#DBEAFE', lightFg: '#2563EB', darkBg: 'rgba(59, 130, 246, 0.16)', darkFg: '#93C5FD' },
    ];
    return palettes[index % palettes.length];
  }

  handleAnnouncementLink(target: string | LinkTarget): void {
    if (typeof target !== 'string') {
      this.navigateTarget(target);
      return;
    }
    const t = (target || '').trim();
    if (!t) return;
    if (t.startsWith('#')) {
      const id = t.slice(1);
      if (this.activePage() !== 'home' && id !== 'store-footer') {
        this.activePage.set('home');
        setTimeout(() => this.scrollToSection(id), 90);
      } else {
        this.scrollToSection(id);
      }
      return;
    }
    if (t === 'catalog') {
      this.openCatalog();
    } else if (t === 'home') {
      this.openHome();
    } else if (t === 'checkout') {
      this.openCheckout();
    } else {
      this.openCatalogOnSale();
    }
  }

  openAuthModal(mode: 'login' | 'signup' | 'logout', reason = ''): void {
    this.accountDropdownOpen.set(false);
    this.mobileDrawerOpen.set(false);
    this.authPromptReason.set(reason);
    this.authModalMode.set(mode);
  }

  onAuthSuccess(): void {
    const pendingId = this.pendingWishlistProductId();
    this.authModalMode.set(null);
    this.authPromptReason.set('');
    this.pendingWishlistProductId.set(null);
    if (pendingId) {
      this.wishlistIds.update((prev) => {
        const next = new Set(prev);
        next.add(pendingId);
        return next;
      });
    }
  }

  onLoggedOut(): void {
    this.authModalMode.set(null);
    this.accountDropdownOpen.set(false);
    if (this.activePage() === 'account') {
      this.openHome();
    }
  }

  openCustomerPortal(tab: CustomerPortalTab): void {
    this.accountDropdownOpen.set(false);
    this.catDropdownOpen.set(false);
    if (!this.customerAuth.isLoggedIn()) {
      this.openAuthModal(
        'login',
        this.isBn() ? 'আপনার অ্যাকাউন্ট দেখতে অনুগ্রহ করে লগইন করুন।' : 'Please sign in to access your customer dashboard.',
      );
      return;
    }
    this.activePortalTab.set(tab);
    this.activePage.set('account');
    this.scrollTop();
  }

  collectionChipBg(index: number): string {
    const palette = ['#EEF2FF', this.primarySoft(), '#FFF7ED', '#ECFDF5', '#F5F3FF', '#F0F9FF'];
    return palette[index % palette.length];
  }

  onPreviewSectionClick(sectionId: BuilderSectionId, ev: Event): void {
    if (!this.previewMode()) return;
    ev.stopPropagation();
    this.selectedSection.set(sectionId);
    this.sectionSelected.emit(sectionId);
    if (isPlatformBrowser(this.platformId)) {
      window.parent?.postMessage({ type: 'THEME_BUILDER_SECTION_CLICKED', sectionId }, window.location.origin);
    }
  }

  emitSectionQuickAction(sectionId: BuilderSectionId, action: CanvasSectionQuickAction): void {
    if (!this.previewMode()) return;
    this.sectionQuickAction.emit({ sectionId, action });
  }

  sectionDeviceScope(sectionId: BuilderSectionId): DeviceVisibility {
    return getSectionDeviceVisibility(this.cfg(), sectionId);
  }

  isVisibleOnCurrentDevice(sectionId: BuilderSectionId): boolean {
    return isSectionVisibleOnDevice(this.cfg(), sectionId, this.isMobileView());
  }

  resolvedHeroImage(): string {
    const hc = this.cfg().sections.hero.content;
    if (this.isMobileView() && hc.mobileBgImage) {
      return hc.mobileBgImage;
    }
    return hc.bgImage;
  }

  resolvedHeroObjectPosition(): string {
    const hc = this.cfg().sections.hero.content;
    if (this.isMobileView() && hc.mobileBgImage) {
      return `${hc.mobileFocalX ?? 55}% ${hc.mobileFocalY ?? 50}%`;
    }
    return `${hc.focalX}% ${hc.focalY}%`;
  }

  toggleStoreThemeMode(): void {
    this.userThemeModeOverride.set(this.effectiveDarkMode() ? 'light' : 'dark');
  }

  openHome(): void {
    this.catDropdownOpen.set(false);
    this.accountDropdownOpen.set(false);
    this.activePage.set('home');
    this.scrollTop();
  }

  openCatalog(): void {
    this.catDropdownOpen.set(false);
    this.accountDropdownOpen.set(false);
    this.mobileCatalogFilterOpen.set(false);
    this.activePage.set('catalog');
    this.catalogPage.set(1);
    this.scrollTop();
  }

  openCatalogOnSale(): void {
    this.selectedCategoryIds.set(new Set());
    this.filterOnSaleOnly.set(true);
    this.filterWishlistOnly.set(false);
    this.openCatalog();
  }

  toggleOnSaleSwitch(): void {
    const next = !this.filterOnSaleOnly();
    this.filterOnSaleOnly.set(next);
    if (next) this.filterWishlistOnly.set(false);
    this.catalogPage.set(1);
  }

  toggleWishlistSwitch(): void {
    const next = !this.filterWishlistOnly();
    this.filterWishlistOnly.set(next);
    if (next) this.filterOnSaleOnly.set(false);
    this.catalogPage.set(1);
  }

  openCheckout(): void {
    this.catDropdownOpen.set(false);
    this.accountDropdownOpen.set(false);
    this.activePage.set('checkout');
    this.scrollTop();
  }

  openProductDetail(product: StoreProduct): void {
    this.catDropdownOpen.set(false);
    this.accountDropdownOpen.set(false);
    this.customerAuth.trackRecentlyViewed(product.id);
    this.activeProduct.set(product);
    this.pdpSelectedThumbIdx.set(0);
    this.pdpSelectedVariant.set(product.variants?.[0] ?? null);
    this.pdpQty.set(1);
    this.pdpTab.set('desc');
    this.activePage.set('product');
    this.scrollTop();
  }

  selectCategoryAndBrowse(categoryId: string): void {
    this.catDropdownOpen.set(false);
    this.selectedCategoryId.set(categoryId);
    if (categoryId === 'ALL') {
      this.selectedCategoryIds.set(new Set());
    } else {
      this.selectedCategoryIds.set(new Set([categoryId]));
    }
    this.filterOnSaleOnly.set(false);
    this.filterWishlistOnly.set(false);
    this.openCatalog();
  }

  onHeaderCategorySelect(categoryId: string): void {
    this.selectedCategoryId.set(categoryId);
    if (categoryId === 'ALL') {
      this.selectedCategoryIds.set(new Set());
    } else {
      this.selectedCategoryIds.set(new Set([categoryId]));
    }
  }

  onSearchInput(val: string): void {
    this.searchQuery.set(val);
    if (val.trim().length > 0 && this.activePage() === 'home') {
      this.activePage.set('catalog');
      this.catalogPage.set(1);
    }
  }

  toggleFilterCategory(categoryId: string): void {
    this.selectedCategoryIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
    this.catalogPage.set(1);
  }

  clearCatalogFilters(): void {
    this.searchQuery.set('');
    this.selectedCategoryId.set('ALL');
    this.selectedCategoryIds.set(new Set());
    this.filterMinPrice.set(0);
    this.filterMaxPrice.set(this.catalogMaxBound());
    this.filterInStockOnly.set(false);
    this.filterOnSaleOnly.set(false);
    this.filterWishlistOnly.set(false);
    this.catalogSort.set('default');
    this.catalogPage.set(1);
  }

  toggleWishlist(productId: string): void {
    if (!this.previewMode() && !this.customerAuth.isLoggedIn()) {
      this.pendingWishlistProductId.set(productId);
      this.openAuthModal(
        'login',
        this.isBn() ? 'উইশলিস্টে সেভ করতে অনুগ্রহ করে লগইন করুন।' : 'Please sign in to save items to your wishlist.',
      );
      return;
    }
    this.wishlistIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  toggleWishlistFilter(): void {
    if (!this.previewMode() && !this.customerAuth.isLoggedIn()) {
      this.openAuthModal(
        'login',
        this.isBn() ? 'আপনার উইশলিস্ট দেখতে অনুগ্রহ করে লগইন করুন।' : 'Please sign in to view your saved wishlist.',
      );
      return;
    }
    if (this.customerAuth.isLoggedIn()) {
      this.openCustomerPortal('wishlist');
      return;
    }
    this.selectedCategoryIds.set(new Set());
    this.filterOnSaleOnly.set(false);
    this.filterWishlistOnly.set(true);
    this.openCatalog();
  }

  handleBuyNow(product: StoreProduct): void {
    this.addProductToCart.emit(product);
    this.openCheckout();
  }

  addPdpToCart(product: StoreProduct, goDirectCheckout: boolean): void {
    this.addVariantToCart.emit({
      product,
      variant: this.pdpSelectedVariant() ?? undefined,
      qty: this.pdpQty(),
    });
    if (goDirectCheckout) {
      this.openCheckout();
    } else {
      this.cartDrawerOpen.set(true);
    }
  }

  proceedToCheckoutFromDrawer(): void {
    this.cartDrawerOpen.set(false);
    this.openCheckout();
  }

  onCheckoutAreaChange(ev: { id: string; label: string; zone: 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA' }): void {
    this.selectedAreaId.set(ev.id);
    this.selectedAreaLabel.set(ev.label);
  }

  onCheckoutPaymentChange(ev: { method: PaymentMethod; gatewayLabel: string; gatewayId?: BdOnlineGatewayId }): void {
    if (ev.gatewayId) this.selectedGateway.set(ev.gatewayId);
    this.selectedPaymentMethod.set(ev.method);
    this.selectedPaymentLabel.set(ev.gatewayLabel);
    this.checkoutPaymentChange.emit({
      method: ev.method,
      gatewayLabel: ev.gatewayLabel,
      trxRef: this.trxReference(),
    });
  }

  onTrxReferenceChange(trx: string): void {
    this.trxReference.set(trx);
    this.checkoutPaymentChange.emit({
      method: this.selectedPaymentMethod(),
      gatewayLabel: this.selectedPaymentLabel(),
      trxRef: trx,
    });
  }

  onSubmitReview(product: StoreProduct): void {
    const name = this.reviewName().trim();
    const comment = this.reviewComment().trim();
    if (!name || !comment) return;
    this.submitReviewRequested.emit({ product, name, comment });
    this.reviewName.set('');
    this.reviewComment.set('');
  }

  shareProduct(product: StoreProduct): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const url = window.location.href;
    if (navigator.share) {
      void navigator.share({ title: product.name, url }).catch(() => undefined);
    } else if (navigator.clipboard) {
      void navigator.clipboard.writeText(url).catch(() => undefined);
    }
  }

  navigateTarget(target?: LinkTarget): void {
    if (!target) return;
    if (target.type === 'page') {
      if (target.value === 'home') this.openHome();
      else if (target.value === 'catalog') this.openCatalog();
      else if (target.value === 'checkout') this.openCheckout();
      else this.openCatalog();
      return;
    }
    if (target.type === 'category' && target.value) {
      this.selectCategoryAndBrowse(target.value);
      return;
    }
    if (target.type === 'product' && target.value) {
      const prod = this.products().find((p) => p.id === target.value);
      if (prod) this.openProductDetail(prod);
      return;
    }
    if (target.type === 'custom' && target.value?.startsWith('#')) {
      if (this.activePage() !== 'home') {
        this.activePage.set('home');
        setTimeout(() => this.scrollToSection(target.value.slice(1)), 80);
      } else {
        this.scrollToSection(target.value.slice(1));
      }
    }
  }

  isNavActive(target: LinkTarget): boolean {
    if (target.type === 'page' && target.value === this.activePage()) return true;
    return false;
  }

  scrollToSection(elId: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    document.getElementById(elId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private scrollTop(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  ratingFor(productId: string): { avg: number; count: number } {
    return this.productRatings()[productId] ?? { avg: 4.8, count: 3 };
  }

  soldCountFor(product: StoreProduct): number {
    const seed = product.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    return 140 + (seed % 48);
  }

  countInCategory(categoryId: string): number {
    return this.products().filter((p) => p.categoryId === categoryId).length;
  }

  pdpEffectivePrice(product: StoreProduct): number {
    const v = this.pdpSelectedVariant();
    if (v && v.price > 0) return v.price;
    return product.salePrice > 0 ? product.salePrice : product.regularPrice;
  }

  pdpDiscountPct(product: StoreProduct): number {
    const eff = this.pdpEffectivePrice(product);
    if (product.regularPrice <= eff || product.regularPrice <= 0) return 0;
    return Math.round(((product.regularPrice - eff) / product.regularPrice) * 100);
  }

  pdpGalleryImages(product: StoreProduct): string[] {
    const base = product.desktopImage || '/src/assets/images/product_watch_chronograph_1795042506793.jpg';
    return [base];
  }

  pdpMainImage(product: StoreProduct): string {
    const imgs = this.pdpGalleryImages(product);
    return imgs[this.pdpSelectedThumbIdx()] ?? imgs[0] ?? '';
  }

  openNotifDrawer(): void {
    this.notifDrawerOpen.set(true);
    const allIds = this.customerBroadcasts().map((b) => b.id);
    if (allIds.length > 0) {
      const next = new Set(this.seenBroadcastIds());
      for (const id of allIds) next.add(id);
      this.seenBroadcastIds.set(next);
      if (isPlatformBrowser(this.platformId)) {
        const slug = this.storeSlug() || this.tenant()?.slug || 'sentrix-commerce';
        localStorage.setItem(
          `ecomsentrix_seen_broadcasts_${slug}`,
          JSON.stringify(Array.from(next).slice(-100)),
        );
      }
    }
  }

  closeNotifDrawer(): void {
    this.notifDrawerOpen.set(false);
  }

  async enableCustomerBrowserPush(): Promise<void> {
    const perm = await requestBrowserPushPermission();
    this.browserPushStatus.set(perm);
    if (this.customerAuth.isLoggedIn()) {
      this.customerAuth.updateProfile({ notifyApp: perm === 'granted' });
    }
  }

  handleBroadcastCta(b: CustomerBroadcast): void {
    this.notifDrawerOpen.set(false);
    const url = (b.actionUrl || '').trim();
    if (!url || url === '#deals' || url === 'catalog') {
      this.openCatalogOnSale();
      return;
    }
    if (url.startsWith('#')) {
      this.handleAnnouncementLink(url);
      return;
    }
    if (url === 'checkout') {
      this.openCheckout();
      return;
    }
    if (isPlatformBrowser(this.platformId) && /^https?:\/\//i.test(url)) {
      window.location.assign(url);
    } else {
      this.openCatalog();
    }
  }

  handleCampaignNavigation(target: string): void {
    const clean = (target || '').trim();
    if (!clean || clean === 'home' || clean === '/') {
      this.openHome();
      return;
    }
    if (clean === 'catalog' || clean === '/catalog') {
      this.openCatalog();
      return;
    }
    if (clean === 'deals' || clean === '/deals' || clean === 'offers') {
      this.openCatalogOnSale();
      return;
    }
    if (clean === 'checkout' || clean === '/checkout') {
      this.openCheckout();
      return;
    }
    if (clean.startsWith('product:')) {
      const prodId = clean.slice('product:'.length);
      const prod = this.products().find((p) => p.id === prodId);
      if (prod) this.openProductDetail(prod);
      else this.openCatalog();
      return;
    }
    if (clean.startsWith('category:')) {
      this.selectCategoryAndBrowse(clean.slice('category:'.length));
      return;
    }
    if (clean.startsWith('lp:')) {
      const lpSlug = clean.slice('lp:'.length);
      const slug = this.storeSlug() || this.tenant()?.slug || '';
      if (isPlatformBrowser(this.platformId) && slug && lpSlug) {
        window.location.assign(`/store/${encodeURIComponent(slug)}/lp/${encodeURIComponent(lpSlug)}`);
      }
      return;
    }
    if (clean.startsWith('#')) {
      this.handleAnnouncementLink(clean);
      return;
    }
    if (isPlatformBrowser(this.platformId) && /^https?:\/\//i.test(clean)) {
      window.location.assign(clean);
      return;
    }
    this.openCatalog();
  }
}
