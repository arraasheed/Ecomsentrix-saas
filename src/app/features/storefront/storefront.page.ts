import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { where } from 'firebase/firestore';
import { debounceTime, distinctUntilChanged, firstValueFrom, map } from 'rxjs';
import { FirebaseService, OperationType } from '../../core/firebase/firebase.service';
import {
  CustomerBroadcast,
  FraudCheckResult,
  OrderItem,
  PaymentMethod,
  ProductReview,
  ProductVariant,
  StoreCategory,
  StoreOffer,
  StoreProduct,
  StoreThemeConfig,
  Tenant,
  VisitorCampaign,
  computeFraudTokenHash,
  deterministicMetaEventId,
  normalizeBdPhone,
} from '../../core/models/saas.models';
import { FontEngineService } from '../../core/services/font-engine.service';
import { DEFAULT_THEME_CONFIG, SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { collectCheckoutClientSignals } from '../../core/utils/fraud-client-signals';
import {
  captureBrowserPixelSignals,
  ensureMetaPixelLoaded,
  fireCheckoutPixelOutcome,
} from '../../core/utils/meta-pixel-browser';
import {
  ThemeBuilderConfig,
  mergeBuilderConfig,
} from '../../core/models/theme-builder.models';
import {
  CheckoutEnabledChannel,
  CheckoutGuardModalState,
  CheckoutVerificationModal,
} from './checkout-verification-modal';
import { SentrixConfirmedOrderView } from './sentrix-commerce/sentrix-checkout-and-confirm';
import { SentrixCommerceStorefront } from './sentrix-commerce/sentrix-commerce-storefront';
import { StorefrontCampaignOverlay } from './storefront-campaign-overlay';

interface CartLine {
  key: string;
  product: StoreProduct;
  variantLabel?: string;
  unitPrice: number;
  qty: number;
}

const FALLBACK_HERO_IMG = '/src/assets/images/hero_ecommerce_bd_1795042505868.jpg';
const FALLBACK_PROD_IMG = '/src/assets/images/product_panjabi_navy_1795042507249.jpg';

@Component({
  selector: 'app-storefront-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatIconModule,
    DecimalPipe,
    CheckoutVerificationModal,
    SentrixCommerceStorefront,
    StorefrontCampaignOverlay,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="min-h-screen flex flex-col"
      [style.font-family]="storeFontStack()"
      [style.--brand-primary]="activeAccentColor()"
      [style.--brand-accent]="activeAccentColor()"
      [style.--color-primary]="activeAccentColor()"
      [style.--color-ring]="activeAccentColor()"
    >
      @if (loading()) {
        <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 py-10 space-y-6">
          <div class="h-12 w-56 animate-pulse rounded-lg bg-zinc-200"></div>
          <div class="h-80 animate-pulse rounded-2xl bg-zinc-200"></div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div class="h-72 animate-pulse rounded-xl bg-zinc-200"></div>
            <div class="h-72 animate-pulse rounded-xl bg-zinc-200"></div>
            <div class="hidden sm:block h-72 animate-pulse rounded-xl bg-zinc-200"></div>
          </div>
        </div>
      } @else if (!tenant()) {
        <div class="mx-auto max-w-md px-6 py-24 text-center space-y-4">
          <mat-icon class="!text-[40px] text-zinc-400">store_mall_directory</mat-icon>
          <h1 class="text-xl font-bold text-zinc-950">Store not found</h1>
          <p class="text-sm text-zinc-600">No active merchant storefront matched "/store/{{ storeSlug() }}".</p>
          <a routerLink="/" class="inline-block rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white">
            Back to Platform
          </a>
        </div>
      } @else if (tenant()?.orderSettings?.maintenanceEnabled && !isThemeBuilderPreview()) {
        <div class="flex min-h-screen flex-1 flex-col items-center justify-center bg-gradient-to-b from-zinc-50 to-white px-6 py-20 text-center">
          <div class="w-full max-w-md space-y-6 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
            <div class="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50">
              @if (tenant()?.orderSettings?.shopProfile?.logoUrl) {
                <img
                  [src]="tenant()?.orderSettings?.shopProfile?.logoUrl"
                  [alt]="tenant()?.name || 'Store logo'"
                  referrerpolicy="no-referrer"
                  class="h-full w-full object-cover"
                />
              } @else {
                <mat-icon class="!text-[30px] !w-8 !h-8" [style.color]="activeAccentColor()">construction</mat-icon>
              }
            </div>
            <div class="space-y-2">
              <p class="text-xs font-semibold uppercase tracking-wider text-zinc-500">{{ tenant()?.name }}</p>
              <h1 class="text-2xl font-bold tracking-tight text-zinc-950">
                {{ isBn() ? 'আমরা খুব শীঘ্রই ফিরে আসছি' : "We'll be back shortly" }}
              </h1>
              <p class="text-sm leading-relaxed text-zinc-600">
                {{
                  tenant()?.orderSettings?.maintenanceMessage?.trim() ||
                  (isBn()
                    ? 'আপনার শপিং অভিজ্ঞতা আরও উন্নত করতে আমাদের স্টোরে আপডেট চলছে। কিছুক্ষণ পর আবার ভিজিট করুন।'
                    : "We're performing scheduled updates to improve your shopping experience. Please check back soon.")
                }}
              </p>
            </div>
            @if (tenant()?.orderSettings?.shopProfile?.phoneNumber || tenant()?.orderSettings?.shopProfile?.contactEmail) {
              <div class="flex flex-wrap items-center justify-center gap-4 border-t border-zinc-100 pt-4 text-xs text-zinc-600">
                @if (tenant()?.orderSettings?.shopProfile?.phoneNumber; as phone) {
                  <a [href]="'tel:' + phone" class="inline-flex items-center gap-1.5 font-mono font-medium hover:text-zinc-950">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-zinc-400">call</mat-icon>
                    <span>{{ phone }}</span>
                  </a>
                }
                @if (tenant()?.orderSettings?.shopProfile?.contactEmail; as email) {
                  <a [href]="'mailto:' + email" class="inline-flex items-center gap-1.5 font-medium hover:text-zinc-950">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-zinc-400">mail</mat-icon>
                    <span>{{ email }}</span>
                  </a>
                }
              </div>
            }
            <div class="pt-1">
              <a
                routerLink="/admin/settings/all-settings"
                class="text-[11px] font-medium text-zinc-400 hover:text-zinc-700 transition-colors"
              >
                {{ isBn() ? 'স্টোর অ্যাডমিন লগইন' : 'Store owner? Open Admin' }}
              </a>
            </div>
          </div>
        </div>
      } @else if (useSentrixCommerce()) {
        <app-sentrix-commerce-storefront
          [tenant]="tenant()"
          [storeSlug]="storeSlug()"
          [builderConfig]="resolvedBuilderConfig()"
          [previewMode]="isThemeBuilderPreview()"
          [categories]="categories()"
          [products]="products()"
          [offers]="activeOffers()"
          [reviews]="reviews()"
          [customerBroadcasts]="customerBroadcasts()"
          [campaigns]="activeCampaigns()"
          [productRatings]="productRatings()"
          [isBn]="isBn()"
          [cart]="cart()"
          [cartCount]="cartCount()"
          [cartSubtotal]="cartSubtotal()"
          [deliveryCharge]="deliveryCharge()"
          [discountAmount]="discountAmount()"
          [grandTotal]="grandTotal()"
          [appliedOffer]="appliedOffer()"
          [checkoutForm]="checkoutForm"
          [liveFraudResult]="liveFraudResult()"
          [codRestricted]="codRestrictedDueToRisk()"
          [shieldBlockReason]="shieldBlockReason()"
          [submittingOrder]="submittingOrder()"
          [lastSubmittedOrder]="lastSubmittedOrder()"
          (toggleLanguage)="toggleLanguage()"
          (addProductToCart)="addToCart($event, false)"
          (addVariantToCart)="onSentrixAddVariant($event)"
          (updateCartQty)="onSentrixUpdateQty($event)"
          (checkoutZoneChange)="onSentrixZoneChange($event)"
          (checkoutPaymentChange)="onSentrixPaymentChange($event)"
          (applyCoupon)="onSentrixApplyCoupon($event)"
          (clearCoupon)="onSentrixClearCoupon()"
          (submitOrderRequested)="submitOrder()"
          (submitReviewRequested)="onSentrixSubmitReview($event)"
          (campaignShown)="recordCampaignEvent($event, 'shown')"
          (campaignClicked)="recordCampaignEvent($event, 'clicked')"
        />
      } @else {
        <!-- PREVIEW BANNER (when Theme Studio Draft query params active) -->
        @if (isDraftPreview()) {
          <div class="bg-amber-950 px-4 py-2 text-center text-[11px] sm:text-xs font-medium text-amber-100">
            {{ isBn()
              ? 'লাইভ থিম স্টুডিও ড্রাফট প্রিভিউ চালু আছে — অপ্রকাশিত ব্লকগুলো এখানে দেখা যাচ্ছে।'
              : 'Live Theme Studio Draft Preview Active — Changes shown here reflect your unpublished slot selections.' }}
          </div>
        }

        <!-- ANNOUNCEMENT BAR (<= 40px slim banner) -->
        @if (themeCfg().announcementText) {
          <div
            class="px-4 py-1.5 text-center text-[11px] font-medium text-white truncate"
            [style.background-color]="activeAccentColor()"
          >
            {{ themeCfg().announcementText }}
          </div>
        }

        <!-- 1. PLUG & PLAY SLOT: HEADER (3-Zone Top Bar Contract) -->
        <header class="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
          <div class="mx-auto flex max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 py-3 sm:px-6">
            @if (activeHeaderId() === 'header_centered') {
              <!-- Zone 1: Nav Links (left desktop) -->
              <nav class="hidden md:flex items-center gap-5 text-xs font-medium text-zinc-600">
                <button
                  type="button"
                  (click)="selectedCategoryId.set('ALL')"
                  class="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
                  [class.text-zinc-950]="selectedCategoryId() === 'ALL'"
                  [class.font-semibold]="selectedCategoryId() === 'ALL'"
                >
                  {{ isBn() ? 'সকল পণ্য' : 'All' }}
                </button>
                @for (c of categories().slice(0, 3); track c.id) {
                  <button
                    type="button"
                    (click)="selectedCategoryId.set(c.id)"
                    class="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
                    [class.text-zinc-950]="selectedCategoryId() === c.id"
                    [class.font-semibold]="selectedCategoryId() === c.id"
                  >
                    {{ c.name }}
                  </button>
                }
              </nav>

              <!-- Zone 2: Centered Brand Mark -->
              <button
                type="button"
                (click)="resetCatalogFilters()"
                class="text-lg sm:text-xl font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 text-left md:text-center"
              >
                {{ tenant()?.name }}
              </button>

              <!-- Zone 3: Language + Primary Bag Action -->
              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  (click)="toggleLanguage()"
                  class="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 whitespace-nowrap shrink-0"
                >
                  {{ isBn() ? 'EN' : 'বাংলা' }}
                </button>
                <button
                  type="button"
                  (click)="cartOpen.set(true)"
                  class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                  [style.background-color]="activeAccentColor()"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">shopping_bag</mat-icon>
                  <span class="tabular-nums">{{ isBn() ? 'ব্যাগ' : 'Cart' }} ({{ cartCount() }})</span>
                </button>
              </div>
            } @else if (activeHeaderId() === 'header_search_bar') {
              <!-- Marketplace Search Header -->
              <button
                type="button"
                (click)="resetCatalogFilters()"
                class="text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
              >
                {{ tenant()?.name }}
              </button>

              <div class="hidden sm:flex flex-1 max-w-lg items-center">
                <label class="relative w-full block">
                  <span class="sr-only">{{ isBn() ? 'পণ্য খুঁজুন' : 'Search products' }}</span>
                  <mat-icon class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 !text-[16px] !w-4 !h-4 text-zinc-400">search</mat-icon>
                  <input
                    type="search"
                    [value]="searchQuery()"
                    (input)="searchQuery.set($any($event.target).value)"
                    [placeholder]="themeCfg().searchHint || (isBn() ? 'পণ্য বা ক্যাটাগরি খুঁজুন...' : 'Search products or categories...')"
                    class="w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-9 pr-3.5 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  (click)="toggleLanguage()"
                  class="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 whitespace-nowrap shrink-0"
                >
                  {{ isBn() ? 'EN' : 'বাংলা' }}
                </button>
                <button
                  type="button"
                  (click)="cartOpen.set(true)"
                  class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                  [style.background-color]="activeAccentColor()"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">shopping_bag</mat-icon>
                  <span class="tabular-nums">{{ isBn() ? 'ব্যাগ' : 'Cart' }} ({{ cartCount() }})</span>
                </button>
              </div>
            } @else {
              <!-- Default: Minimal 3-Zone Header -->
              <button
                type="button"
                (click)="resetCatalogFilters()"
                class="text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
              >
                {{ tenant()?.name }}
              </button>

              <nav class="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-600">
                <button
                  type="button"
                  (click)="selectedCategoryId.set('ALL')"
                  class="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
                  [class.text-zinc-950]="selectedCategoryId() === 'ALL'"
                  [class.font-semibold]="selectedCategoryId() === 'ALL'"
                >
                  {{ isBn() ? 'সব পণ্য' : 'All Products' }}
                </button>
                @for (c of categories().slice(0, 4); track c.id) {
                  <button
                    type="button"
                    (click)="selectedCategoryId.set(c.id)"
                    class="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-950 hover:underline underline-offset-4"
                    [class.text-zinc-950]="selectedCategoryId() === c.id"
                    [class.font-semibold]="selectedCategoryId() === c.id"
                  >
                    {{ c.name }}
                  </button>
                }
              </nav>

              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  (click)="toggleLanguage()"
                  class="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 whitespace-nowrap shrink-0"
                >
                  {{ isBn() ? 'EN' : 'বাংলা' }}
                </button>
                <button
                  type="button"
                  (click)="cartOpen.set(true)"
                  class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                  [style.background-color]="activeAccentColor()"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">shopping_bag</mat-icon>
                  <span class="tabular-nums">{{ isBn() ? 'ব্যাগ' : 'Cart' }} ({{ cartCount() }})</span>
                </button>
              </div>
            }
          </div>
        </header>

        <main class="flex-1">
          <!-- 2. PLUG & PLAY SLOT: SLIDER / HERO -->
          <section class="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
            @if (activeSliderId() === 'slider_full_bleed') {
              <!-- Full-Width Lookbook Hero -->
              <div class="relative overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-900 text-white">
                @if (!brokenImgs()['hero']) {
                  <img
                    [src]="themeCfg().heroImageUrl || fallbackHeroImg"
                    [alt]="themeCfg().heroTitle"
                    (error)="markImgBroken('hero')"
                    referrerpolicy="no-referrer"
                    class="h-80 sm:h-[420px] w-full object-cover opacity-65"
                  />
                } @else {
                  <div class="h-80 sm:h-[420px] w-full bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-950 flex items-center justify-center">
                    <mat-icon class="!text-[56px] text-zinc-700">storefront</mat-icon>
                  </div>
                }
                <div class="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6 sm:p-10">
                  <p class="text-[11px] font-medium text-zinc-300 tracking-wide">
                    {{ tenant()?.name }} · {{ isBn() ? 'দ্রুত ক্যাশ অন ডেলিভারি' : 'Express Cash on Delivery' }}
                  </p>
                  <h1 class="mt-2 max-w-2xl text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight [text-wrap:balance] leading-[1.15]">
                    {{ themeCfg().heroTitle }}
                  </h1>
                  <p class="mt-3 max-w-xl text-xs sm:text-sm text-zinc-200 leading-relaxed">{{ themeCfg().heroSubtitle }}</p>
                  <div class="mt-5 flex flex-wrap items-center gap-3">
                    <a
                      href="#catalog"
                      class="rounded-lg bg-white px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-100 transition-colors whitespace-nowrap"
                    >
                      {{ themeCfg().heroCtaText || (isBn() ? 'কালেকশন দেখুন' : 'Shop Now') }}
                    </a>
                    @if (cartCount() > 0) {
                      <button
                        type="button"
                        (click)="cartOpen.set(true)"
                        class="rounded-lg border border-white/30 bg-white/10 backdrop-blur-sm px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap"
                      >
                        {{ isBn() ? 'চেকআউট করুন' : 'Checkout Bag' }} ({{ cartCount() }})
                      </button>
                    }
                  </div>
                </div>
              </div>
            } @else if (activeSliderId() === 'slider_compact_promo') {
              <!-- Campaign Promo + Spotlight Product Split -->
              <div class="grid items-stretch gap-5 lg:grid-cols-12">
                <div class="lg:col-span-8 relative overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 text-white flex flex-col justify-end min-h-[280px] sm:min-h-[340px]">
                  @if (!brokenImgs()['hero']) {
                    <img
                      [src]="themeCfg().heroImageUrl || fallbackHeroImg"
                      [alt]="themeCfg().heroTitle"
                      (error)="markImgBroken('hero')"
                      referrerpolicy="no-referrer"
                      class="absolute inset-0 h-full w-full object-cover opacity-50"
                    />
                  }
                  <div class="relative z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-6 sm:p-9">
                    <p class="text-[11px] font-medium text-emerald-300">
                      {{ isBn() ? 'সারা বাংলাদেশে হোম ডেলিভারি' : 'Nationwide COD · 24–72h Dispatch' }}
                    </p>
                    <h1 class="mt-1.5 max-w-xl text-2xl sm:text-4xl font-bold tracking-tight [text-wrap:balance] leading-tight">
                      {{ themeCfg().heroTitle }}
                    </h1>
                    <p class="mt-2 max-w-lg text-xs sm:text-sm text-zinc-200">{{ themeCfg().heroSubtitle }}</p>
                    <div class="mt-4">
                      <a
                        href="#catalog"
                        class="inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                        [style.background-color]="activeAccentColor()"
                      >
                        <span>{{ themeCfg().heroCtaText || (isBn() ? 'অর্ডার করুন' : 'Browse Offers') }}</span>
                        <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                      </a>
                    </div>
                  </div>
                </div>

                @if (spotlightProduct(); as spot) {
                  <div class="lg:col-span-4 rounded-2xl border border-zinc-200 bg-white p-5 flex flex-col justify-between gap-4">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <p class="text-[11px] font-medium text-zinc-500">
                          {{ isBn() ? 'সর্বাধিক জনপ্রিয়' : 'Featured Pick' }} · {{ spot.categoryName || (isBn() ? 'কালেকশন' : 'Catalog') }}
                        </p>
                        <h2 class="mt-1 text-base font-bold text-zinc-950 line-clamp-2">{{ spot.name }}</h2>
                      </div>
                      <p class="font-mono text-base font-bold text-zinc-950 tabular-nums shrink-0">
                        {{ tenant()?.currencySymbol || '৳' }}{{ spot.salePrice | number }}
                      </p>
                    </div>

                    <button
                      type="button"
                      (click)="openQuickView(spot)"
                      class="block w-full aspect-[4/3] overflow-hidden rounded-xl bg-zinc-100 border border-zinc-100"
                    >
                      @if (!brokenImgs()[spot.id]) {
                        <img
                          [src]="spot.desktopImage || fallbackProdImg"
                          [alt]="spot.name"
                          (error)="markImgBroken(spot.id)"
                          referrerpolicy="no-referrer"
                          class="h-full w-full object-cover hover:scale-[1.03] transition-transform duration-300"
                        />
                      } @else {
                        <div class="h-full w-full flex items-center justify-center bg-zinc-100 text-zinc-400">
                          <mat-icon class="!text-[32px]">inventory_2</mat-icon>
                        </div>
                      }
                    </button>

                    <button
                      type="button"
                      (click)="addToCart(spot, true)"
                      [disabled]="spot.stockQty <= 0"
                      class="w-full rounded-lg py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      [style.background-color]="activeAccentColor()"
                    >
                      {{ spot.stockQty <= 0
                        ? (isBn() ? 'স্টক শেষ' : 'Out of Stock')
                        : (isBn() ? 'এখনই অর্ডার করুন' : '1-Tap Order Now') }}
                    </button>
                  </div>
                }
              </div>
            } @else {
              <!-- Default: Dhaka Minimal Editorial Split Banner -->
              <div class="grid items-stretch gap-6 overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:grid-cols-12">
                <div class="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-6">
                  <div class="space-y-4">
                    <p class="text-xs font-medium text-zinc-500">
                      {{ tenant()?.name }} · {{ isBn() ? 'ক্যাশ অন ডেলিভারি স্টোর' : 'Curated Collection' }}
                    </p>
                    <h1 class="text-2xl sm:text-4xl font-bold tracking-tight text-zinc-950 [text-wrap:balance] leading-[1.15]">
                      {{ themeCfg().heroTitle }}
                    </h1>
                    <p class="text-sm leading-relaxed text-zinc-600 max-w-lg">{{ themeCfg().heroSubtitle }}</p>
                    <div class="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href="#catalog"
                        class="rounded-lg px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 transition-opacity whitespace-nowrap"
                        [style.background-color]="activeAccentColor()"
                      >
                        {{ themeCfg().heroCtaText || (isBn() ? 'কালেকশন দেখুন' : 'Explore Catalog') }}
                      </a>
                      <button
                        type="button"
                        (click)="cartOpen.set(true)"
                        class="rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 whitespace-nowrap"
                      >
                        {{ isBn() ? 'ব্যাগ দেখুন' : 'View Bag' }} ({{ cartCount() }})
                      </button>
                    </div>
                  </div>

                  <!-- Clean editorial store terms row -->
                  <div class="grid grid-cols-3 gap-3 border-t border-zinc-100 pt-4 text-[11px] text-zinc-500">
                    <div>
                      <p class="font-semibold text-zinc-900">{{ isBn() ? 'ঢাকায় ডেলিভারি' : 'Inside Dhaka' }}</p>
                      <p class="font-mono tabular-nums mt-0.5">৳{{ tenant()?.deliveryConfig?.insideDhakaCharge ?? 60 }} · {{ tenant()?.deliveryConfig?.estimatedDaysInside || '24–48h' }}</p>
                    </div>
                    <div>
                      <p class="font-semibold text-zinc-900">{{ isBn() ? 'সারা দেশে' : 'Nationwide' }}</p>
                      <p class="font-mono tabular-nums mt-0.5">৳{{ tenant()?.deliveryConfig?.outsideDhakaCharge ?? 120 }} · {{ isBn() ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery' }}</p>
                    </div>
                    <div>
                      <p class="font-semibold text-zinc-900">{{ isBn() ? 'পণ্য যাচাই' : 'Verified Quality' }}</p>
                      <p class="mt-0.5">{{ isBn() ? 'সহজ এক্সচেঞ্জ সুবিধা' : '7-day exchange' }}</p>
                    </div>
                  </div>
                </div>

                <div class="lg:col-span-6 bg-zinc-100 min-h-[260px]">
                  @if (!brokenImgs()['hero']) {
                    <img
                      [src]="themeCfg().heroImageUrl || fallbackHeroImg"
                      [alt]="themeCfg().heroTitle"
                      (error)="markImgBroken('hero')"
                      referrerpolicy="no-referrer"
                      class="h-full w-full min-h-[260px] max-h-[420px] object-cover"
                    />
                  } @else {
                    <div class="h-full w-full min-h-[260px] flex items-center justify-center bg-zinc-100 text-zinc-400">
                      <mat-icon class="!text-[48px]">storefront</mat-icon>
                    </div>
                  }
                </div>
              </div>
            }
          </section>

          <!-- 3. PLUG & PLAY SLOT: CATEGORY SHOWCASE -->
          @if (categories().length > 0) {
            <section class="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
              <div class="flex items-center justify-between mb-4">
                <h2 class="text-sm font-bold text-zinc-950">
                  {{ isBn() ? 'ক্যাটাগরি অনুযায়ী দেখুন' : 'Shop by Category' }}
                </h2>
                @if (selectedCategoryId() !== 'ALL') {
                  <button
                    type="button"
                    (click)="selectedCategoryId.set('ALL')"
                    class="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline underline-offset-4"
                  >
                    {{ isBn() ? 'সব পণ্য দেখুন' : 'Show All Products' }}
                  </button>
                }
              </div>

              @if (activeCategoryBlockId() === 'cat_horizontal_strip') {
                <!-- Thumb-Scroll Horizontal Category Strip -->
                <div class="flex items-stretch gap-3 overflow-x-auto pb-2 snap-x">
                  <button
                    type="button"
                    (click)="selectedCategoryId.set('ALL')"
                    class="snap-start shrink-0 rounded-xl border px-4 py-3 text-left transition-colors min-w-[120px] flex flex-col justify-between"
                    [class]="selectedCategoryId() === 'ALL' ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-900 hover:border-zinc-400'"
                  >
                    <span class="text-xs font-semibold">{{ isBn() ? 'সব কালেকশন' : 'All Items' }}</span>
                    <span class="mt-1 font-mono text-[11px] opacity-75 tabular-nums">{{ products().length }}</span>
                  </button>
                  @for (cat of categories(); track cat.id) {
                    <button
                      type="button"
                      (click)="selectedCategoryId.set(cat.id)"
                      class="snap-start shrink-0 flex items-center gap-3 rounded-xl border bg-white p-2.5 pr-4 text-left transition-colors"
                      [class]="selectedCategoryId() === cat.id ? 'border-zinc-950 bg-zinc-50' : 'border-zinc-200 hover:border-zinc-400'"
                    >
                      <div class="h-11 w-11 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                        @if (!brokenImgs()['cat_' + cat.id]) {
                          <img
                            [src]="cat.imageUrl || fallbackProdImg"
                            [alt]="cat.name"
                            (error)="markImgBroken('cat_' + cat.id)"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover"
                          />
                        }
                      </div>
                      <div>
                        <p class="text-xs font-semibold text-zinc-950 whitespace-nowrap">{{ cat.name }}</p>
                        <p class="text-[11px] text-zinc-500 font-mono tabular-nums">{{ categoryProductCount(cat.id) }} {{ isBn() ? 'টি' : 'items' }}</p>
                      </div>
                    </button>
                  }
                </div>
              } @else if (activeCategoryBlockId() === 'cat_bento_featured' && categories().length >= 2) {
                <!-- Asymmetric Bento Category Showcase -->
                <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  @let leadCat = categories()[0];
                  <button
                    type="button"
                    (click)="selectedCategoryId.set(leadCat.id)"
                    class="col-span-2 row-span-2 relative overflow-hidden rounded-xl border text-left min-h-[200px] group"
                    [class]="selectedCategoryId() === leadCat.id ? 'border-zinc-950 ring-2 ring-zinc-950/20' : 'border-zinc-200'"
                  >
                    @if (!brokenImgs()['cat_' + leadCat.id]) {
                      <img
                        [src]="leadCat.imageUrl || fallbackProdImg"
                        [alt]="leadCat.name"
                        (error)="markImgBroken('cat_' + leadCat.id)"
                        referrerpolicy="no-referrer"
                        class="absolute inset-0 h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    } @else {
                      <div class="absolute inset-0 bg-zinc-800"></div>
                    }
                    <div class="relative z-10 h-full flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/30 to-transparent p-5 text-white">
                      <p class="text-[11px] text-zinc-300">{{ isBn() ? 'বিশেষ কালেকশন' : 'Featured Collection' }}</p>
                      <p class="mt-0.5 text-lg font-bold">{{ leadCat.name }}</p>
                      <p class="text-xs font-mono text-zinc-200 tabular-nums">{{ categoryProductCount(leadCat.id) }} {{ isBn() ? 'টি পণ্য' : 'products' }}</p>
                    </div>
                  </button>

                  @for (cat of categories().slice(1, 5); track cat.id) {
                    <button
                      type="button"
                      (click)="selectedCategoryId.set(cat.id)"
                      class="flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition-colors"
                      [class]="selectedCategoryId() === cat.id ? 'border-zinc-950 bg-zinc-50' : 'border-zinc-200 hover:border-zinc-400'"
                    >
                      <div class="h-14 w-14 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                        @if (!brokenImgs()['cat_' + cat.id]) {
                          <img
                            [src]="cat.imageUrl || fallbackProdImg"
                            [alt]="cat.name"
                            (error)="markImgBroken('cat_' + cat.id)"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover"
                          />
                        }
                      </div>
                      <div class="min-w-0">
                        <p class="text-xs font-semibold text-zinc-950 truncate">{{ cat.name }}</p>
                        <p class="mt-0.5 text-[11px] font-mono text-zinc-500 tabular-nums">{{ categoryProductCount(cat.id) }} {{ isBn() ? 'টি' : 'items' }}</p>
                      </div>
                    </button>
                  }
                </div>
              } @else {
                <!-- Default: 4-Column Editorial Category Grid -->
                <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  @for (cat of categories(); track cat.id) {
                    <button
                      type="button"
                      (click)="selectedCategoryId.set(cat.id)"
                      class="flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition-colors"
                      [class]="selectedCategoryId() === cat.id ? 'border-zinc-950 bg-zinc-50' : 'border-zinc-200 hover:border-zinc-400'"
                    >
                      <div class="h-12 w-12 rounded-lg bg-zinc-100 border border-zinc-100 overflow-hidden shrink-0">
                        @if (!brokenImgs()['cat_' + cat.id]) {
                          <img
                            [src]="cat.imageUrl || fallbackProdImg"
                            [alt]="cat.name"
                            (error)="markImgBroken('cat_' + cat.id)"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover"
                          />
                        }
                      </div>
                      <div class="min-w-0">
                        <span class="block text-xs font-semibold text-zinc-950 truncate">{{ cat.name }}</span>
                        <span class="block text-[11px] font-mono text-zinc-500 tabular-nums">{{ categoryProductCount(cat.id) }} {{ isBn() ? 'টি' : 'items' }}</span>
                      </div>
                    </button>
                  }
                </div>
              }
            </section>
          }

          <!-- 4. PLUG & PLAY SLOT: PRODUCT GRID (4 Card Variants) -->
          <section id="catalog" class="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <h2 class="text-base sm:text-lg font-bold tracking-tight text-zinc-950">
                  {{ isBn() ? 'আমাদের কালেকশন' : 'Featured Collection' }}
                  <span class="ml-1 font-mono text-xs font-normal text-zinc-500 tabular-nums">({{ filteredProducts().length }})</span>
                </h2>
              </div>

              <label class="block w-full sm:w-auto">
                <span class="sr-only">{{ isBn() ? 'ক্যাটালগে খুঁজুন' : 'Search catalog' }}</span>
                <input
                  type="search"
                  [value]="searchQuery()"
                  (input)="searchQuery.set($any($event.target).value)"
                  [placeholder]="isBn() ? 'পণ্যের নাম লিখে খুঁজুন...' : 'Search catalog...'"
                  class="w-full sm:w-64 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </label>
            </div>

            @if (filteredProducts().length === 0) {
              <div class="rounded-2xl border border-zinc-200 bg-white p-12 text-center space-y-3">
                <mat-icon class="!text-[36px] text-zinc-300">search_off</mat-icon>
                <p class="text-sm font-semibold text-zinc-950">
                  {{ isBn() ? 'কোনো পণ্য পাওয়া যায়নি' : 'No matching products found' }}
                </p>
                <p class="text-xs text-zinc-500">
                  {{ isBn() ? 'ফিল্টার রিসেট করে সকল পণ্য দেখুন।' : 'Clear your search or category filter to view all items.' }}
                </p>
                <button
                  type="button"
                  (click)="resetCatalogFilters()"
                  class="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  {{ isBn() ? 'সব পণ্য দেখুন' : 'Reset Filters' }}
                </button>
              </div>
            } @else {
              <div
                class="grid gap-5"
                [class]="activeCardId() === 'card_compact_dense'
                  ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6'"
              >
                @for (prod of filteredProducts(); track prod.id) {
                  @let activeVar = activeVariantFor(prod);
                  @let displayPrice = activeVar ? activeVar.price : prod.salePrice;
                  @let displayStock = activeVar ? activeVar.stock : prod.stockQty;
                  @let discPct = calcDiscountPct(prod.regularPrice, displayPrice);

                  <article class="group flex flex-col justify-between overflow-hidden rounded-xl border border-zinc-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-sm">
                    <div>
                      <!-- Studio Image Frame -->
                      <button
                        type="button"
                        (click)="openQuickView(prod)"
                        class="relative block w-full aspect-square bg-[#f4f4f2] overflow-hidden text-left"
                      >
                        @if (!brokenImgs()[prod.id]) {
                          <img
                            [src]="prod.desktopImage || fallbackProdImg"
                            [alt]="prod.name"
                            (error)="markImgBroken(prod.id)"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        } @else {
                          <div class="h-full w-full flex flex-col items-center justify-center gap-2 bg-zinc-100 text-zinc-400 p-4 text-center">
                            <mat-icon class="!text-[36px]">image_not_supported</mat-icon>
                            <span class="text-xs font-medium text-zinc-500 line-clamp-1">{{ prod.name }}</span>
                          </div>
                        }
                      </button>

                      <div [class]="activeCardId() === 'card_compact_dense' ? 'p-3 sm:p-4' : 'p-4 sm:p-5'">
                        <!-- Unboxed clean metadata -->
                        <div class="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                          <span class="truncate uppercase tracking-wide font-medium">
                            {{ prod.categoryName || (isBn() ? 'কালেকশন' : 'Featured') }}
                          </span>
                          @if (displayStock <= 0) {
                            <span class="font-medium text-red-600 shrink-0">{{ isBn() ? 'স্টক নেই' : 'Out of Stock' }}</span>
                          } @else if (discPct > 0) {
                            <span class="font-mono font-semibold text-emerald-700 shrink-0 tabular-nums">-{{ discPct }}%</span>
                          }
                        </div>

                        <button
                          type="button"
                          (click)="openQuickView(prod)"
                          class="mt-1.5 block text-left w-full"
                        >
                          <h3
                            class="font-semibold text-zinc-950 line-clamp-2 group-hover:underline underline-offset-2"
                            [class]="activeCardId() === 'card_compact_dense' ? 'text-xs sm:text-sm' : 'text-sm sm:text-[15px]'"
                          >
                            {{ prod.name }}
                          </h3>
                        </button>

                        <div class="mt-2 flex items-baseline gap-2">
                          <span class="font-mono text-base font-bold text-zinc-950 tabular-nums">
                            {{ tenant()?.currencySymbol || '৳' }}{{ displayPrice | number }}
                          </span>
                          @if (prod.regularPrice > displayPrice) {
                            <span class="font-mono text-xs text-zinc-400 line-through tabular-nums">
                              {{ tenant()?.currencySymbol || '৳' }}{{ prod.regularPrice | number }}
                            </span>
                          }
                        </div>

                        @let rSum = productRatings()[prod.id];
                        @if (rSum && rSum.count > 0) {
                          <div class="mt-1.5 flex items-center gap-1 text-[11px] text-zinc-600 tabular-nums">
                            <mat-icon class="!text-[13px] !w-3.5 !h-3.5 text-amber-500">star</mat-icon>
                            <span class="font-semibold text-zinc-900">{{ rSum.avg }}</span>
                            <span class="text-zinc-400">({{ rSum.count }})</span>
                          </div>
                        }

                        <!-- Variant Swatch Selector for card_swatches (or compact indicator if product has variants) -->
                        @if (activeCardId() === 'card_swatches' && prod.variants && prod.variants.length > 0) {
                          <div class="mt-3 flex flex-wrap gap-1.5">
                            @for (v of prod.variants.slice(0, 5); track v.sku || $index) {
                              @let vLabel = formatVariantLabel(v);
                              <button
                                type="button"
                                (click)="selectCardVariant(prod.id, v)"
                                class="rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap"
                                [class]="activeVar === v ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400'"
                              >
                                {{ vLabel }}
                              </button>
                            }
                          </div>
                        }
                      </div>
                    </div>

                    <!-- Card Actions Footer -->
                    @if (activeCardId() === 'card_compact_dense') {
                      <div class="border-t border-zinc-100 p-2.5 sm:p-3">
                        <button
                          type="button"
                          (click)="addToCart(prod, true, activeVar)"
                          [disabled]="displayStock <= 0"
                          class="w-full rounded-lg py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                          [style.background-color]="activeAccentColor()"
                        >
                          {{ displayStock <= 0
                            ? (isBn() ? 'স্টক নেই' : 'Sold Out')
                            : (isBn() ? 'অর্ডার করুন' : 'Order Now') }}
                        </button>
                      </div>
                    } @else if (activeCardId() === 'card_quick_cod') {
                      <div class="border-t border-zinc-100 p-3 space-y-2">
                        <div class="flex gap-2">
                          <button
                            type="button"
                            (click)="addToCart(prod, false, activeVar)"
                            [disabled]="displayStock <= 0"
                            class="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap"
                            [title]="isBn() ? 'ব্যাগে যোগ করুন' : 'Add to Bag'"
                          >
                            + {{ isBn() ? 'ব্যাগ' : 'Bag' }}
                          </button>
                          <button
                            type="button"
                            (click)="addToCart(prod, true, activeVar)"
                            [disabled]="displayStock <= 0"
                            class="flex-1 rounded-lg py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap inline-flex items-center justify-center gap-1"
                            [style.background-color]="activeAccentColor()"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">flash_on</mat-icon>
                            <span>{{ displayStock <= 0
                              ? (isBn() ? 'স্টক শেষ' : 'Out of Stock')
                              : (isBn() ? 'ক্যাশ অন অর্ডার' : '1-Tap Order COD') }}</span>
                          </button>
                        </div>
                      </div>
                    } @else {
                      <!-- Studio & Swatch Cards -->
                      <div class="border-t border-zinc-100 p-3 flex gap-2">
                        <button
                          type="button"
                          (click)="addToCart(prod, false, activeVar)"
                          [disabled]="displayStock <= 0"
                          class="flex-1 rounded-lg border border-zinc-200 bg-white py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap"
                        >
                          {{ isBn() ? 'ব্যাগে যোগ' : 'Add to Cart' }}
                        </button>
                        <button
                          type="button"
                          (click)="addToCart(prod, true, activeVar)"
                          [disabled]="displayStock <= 0"
                          class="flex-1 rounded-lg py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                          [style.background-color]="activeAccentColor()"
                        >
                          {{ displayStock <= 0
                            ? (isBn() ? 'স্টক নেই' : 'Out of Stock')
                            : (isBn() ? 'অর্ডার করুন' : 'Order Now') }}
                        </button>
                      </div>
                    }
                  </article>
                }
              </div>
            }
          </section>
        </main>

        <!-- 5. PLUG & PLAY SLOT: FOOTER (3 Variants) -->
        <footer class="border-t border-zinc-200 bg-white text-xs text-zinc-600" [class.pb-20]="cartCount() > 0 && !cartOpen()">
          @if (activeFooterId() === 'footer_newsletter') {
            <!-- Trust-Badge & Desk Footer -->
            <div class="border-b border-zinc-100 bg-zinc-50">
              <div class="mx-auto max-w-7xl px-4 py-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-[11px] font-medium text-zinc-700">
                <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <span class="inline-flex items-center gap-1.5">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-emerald-700">verified_user</mat-icon>
                    <span>{{ isBn() ? '১০০% আসল পণ্য ও ক্যাশ অন ডেলিভারি' : 'Verified Cash on Delivery' }}</span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-zinc-800">local_shipping</mat-icon>
                    <span>Steadfast / Pathao Express</span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-zinc-800">payments</mat-icon>
                    <span>COD · bKash · Nagad</span>
                  </span>
                </div>
                <button
                  type="button"
                  (click)="toggleLanguage()"
                  class="text-xs font-semibold text-zinc-900 underline underline-offset-4"
                >
                  {{ isBn() ? 'Switch to English' : 'বাংলায় দেখুন' }}
                </button>
              </div>
            </div>

            <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 grid gap-6 sm:grid-cols-4">
              <div>
                <p class="text-sm font-bold text-zinc-950">{{ tenant()?.name }}</p>
                <p class="mt-1.5 leading-relaxed">{{ tenant()?.invoiceSettings?.footerNote || (isBn() ? 'বিশ্বস্ত বাংলাদেশি অনলাইন শপ' : 'Authentic Bangladesh Commerce') }}</p>
              </div>
              <div>
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'তথ্য ও পলিসি' : 'Store & Policies' }}</p>
                <div class="mt-1.5 space-y-1 flex flex-col items-start">
                  <a [routerLink]="['/store', storeSlug(), 'about']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'আমাদের সম্পর্কে' : 'About Us' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'return-policy']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'রিটার্ন পলিসি' : 'Return Policy' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'terms']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'শর্তাবলী' : 'Terms & Conditions' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'blog']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'ব্লগ ও গাইড' : 'Journal & Guides' }}</a>
                </div>
              </div>
              <div>
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'ডেলিভারি চার্জ' : 'Delivery Schedule' }}</p>
                <p class="mt-1.5 font-mono tabular-nums">
                  {{ isBn() ? 'ঢাকার ভিতরে' : 'Inside Dhaka' }}: ৳{{ tenant()?.deliveryConfig?.insideDhakaCharge ?? 60 }} ({{ tenant()?.deliveryConfig?.estimatedDaysInside || '24–48h' }})
                </p>
                <p class="font-mono tabular-nums">
                  {{ isBn() ? 'ঢাকার বাইরে' : 'Outside Dhaka' }}: ৳{{ tenant()?.deliveryConfig?.outsideDhakaCharge ?? 120 }}
                </p>
              </div>
              <div class="sm:text-right">
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'সরাসরি যোগাযোগ' : 'Customer Support Desk' }}</p>
                @if (tenant()?.chatWidgetConfig?.whatsappNumber; as wa) {
                  <a
                    [href]="'https://wa.me/88' + wa"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="mt-1.5 inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">chat</mat-icon>
                    <span>WhatsApp: {{ wa }}</span>
                  </a>
                } @else {
                  <p class="mt-1.5 text-zinc-500">{{ isBn() ? 'অর্ডার সাপোর্ট ২৪/৭ চালু' : 'Daily Order Verification Desk' }}</p>
                }
              </div>
            </div>
          } @else if (activeFooterId() === 'footer_4col') {
            <!-- 4-Column Merchant Footer -->
            <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p class="text-sm font-bold text-zinc-950">{{ tenant()?.name }}</p>
                <p class="mt-1.5 leading-relaxed">{{ tenant()?.invoiceSettings?.footerNote || (isBn() ? 'মানসম্মত পণ্য ও দ্রুত হোম ডেলিভারি।' : 'Authentic Bangladesh Commerce') }}</p>
              </div>
              <div>
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'তথ্য ও পলিসি' : 'Policies & Journal' }}</p>
                <div class="mt-1.5 space-y-1 flex flex-col items-start">
                  <a [routerLink]="['/store', storeSlug(), 'about']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'আমাদের সম্পর্কে' : 'About Us' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'return-policy']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'রিটার্ন পলিসি' : 'Return Policy' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'terms']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'শর্তাবলী' : 'Terms & Conditions' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'blog']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'স্টোর ব্লগ' : 'Store Blog' }}</a>
                </div>
              </div>
              <div>
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'কুরিয়ার ও ডেলিভারি' : 'Shipping & Courier' }}</p>
                <p class="mt-1.5 font-mono tabular-nums">{{ isBn() ? 'ঢাকায়' : 'Dhaka' }}: ৳{{ tenant()?.deliveryConfig?.insideDhakaCharge ?? 60 }}</p>
                <p class="font-mono tabular-nums">{{ isBn() ? 'ঢাকার বাইরে' : 'Outside' }}: ৳{{ tenant()?.deliveryConfig?.outsideDhakaCharge ?? 120 }}</p>
                <p class="mt-1 text-zinc-500">Steadfast · Pathao · RedX</p>
              </div>
              <div>
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'সহায়তা ডেস্ক' : 'Merchant Help Desk' }}</p>
                @if (tenant()?.chatWidgetConfig?.whatsappNumber; as wa) {
                  <a
                    [href]="'https://wa.me/88' + wa"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="mt-1.5 inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">chat</mat-icon>
                    <span>WhatsApp Support</span>
                  </a>
                }
                <p class="mt-1 text-[11px] text-zinc-400">© {{ tenant()?.name }}</p>
              </div>
            </div>
          } @else {
            <!-- Default: Minimalist Store Footer -->
            <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 grid gap-6 sm:grid-cols-4">
              <div>
                <p class="text-sm font-bold text-zinc-950">{{ tenant()?.name }}</p>
                <p class="mt-1">{{ tenant()?.invoiceSettings?.footerNote || (isBn() ? 'বিশ্বস্ত অনলাইন শপ' : 'Authentic Bangladesh Commerce') }}</p>
              </div>
              <div>
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'পলিসি ও ব্লগ' : 'Policies & Blog' }}</p>
                <div class="mt-1 space-y-1 flex flex-col items-start">
                  <a [routerLink]="['/store', storeSlug(), 'about']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'আমাদের সম্পর্কে' : 'About Us' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'return-policy']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'রিটার্ন পলিসি' : 'Return Policy' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'terms']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'শর্তাবলী' : 'Terms & Conditions' }}</a>
                  <a [routerLink]="['/store', storeSlug(), 'blog']" class="hover:text-zinc-950 hover:underline">{{ isBn() ? 'ব্লগ' : 'Blog' }}</a>
                </div>
              </div>
              <div>
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'ডেলিভারি ও সাপোর্ট' : 'Delivery & Support' }}</p>
                <p class="mt-1 font-mono tabular-nums">{{ isBn() ? 'ঢাকার ভিতরে' : 'Inside Dhaka' }}: ৳{{ tenant()?.deliveryConfig?.insideDhakaCharge ?? 60 }} ({{ tenant()?.deliveryConfig?.estimatedDaysInside || '24–48h' }})</p>
                <p class="font-mono tabular-nums">{{ isBn() ? 'ঢাকার বাইরে' : 'Outside Dhaka' }}: ৳{{ tenant()?.deliveryConfig?.outsideDhakaCharge ?? 120 }}</p>
              </div>
              <div class="sm:text-right">
                <p class="font-semibold text-zinc-950">{{ isBn() ? 'কাস্টমার ডেস্ক' : 'Customer Desk' }}</p>
                @if (tenant()?.chatWidgetConfig?.whatsappNumber; as wa) {
                  <a
                    [href]="'https://wa.me/88' + wa"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="mt-1 inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">chat</mat-icon>
                    <span>WhatsApp Support</span>
                  </a>
                }
              </div>
            </div>
          }
        </footer>

        <!-- MOBILE STICKY CART BAR (< sm, shown only when cart has items — stays well below 15% mobile height cap) -->
        @if (cartCount() > 0 && !cartOpen()) {
          <div class="sm:hidden fixed inset-x-0 bottom-0 z-35 border-t border-zinc-200 bg-white/95 backdrop-blur-sm px-4 py-2.5 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[11px] text-zinc-500 tabular-nums">{{ cartCount() }} {{ isBn() ? 'টি পণ্য ব্যাগে' : 'item(s) in bag' }}</p>
              <p class="font-mono text-sm font-bold text-zinc-950 tabular-nums">৳{{ grandTotal() | number }}</p>
            </div>
            <button
              type="button"
              (click)="cartOpen.set(true)"
              class="rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
              [style.background-color]="activeAccentColor()"
            >
              {{ isBn() ? 'অর্ডার সম্পন্ন করুন' : 'Checkout Now' }}
            </button>
          </div>
        }

        <!-- FLOATING CHAT DESK WIDGET -->
        @if (tenant()?.chatWidgetConfig?.whatsappNumber; as wa) {
          <a
            [href]="'https://wa.me/88' + wa"
            target="_blank"
            rel="noopener noreferrer"
            class="fixed right-4 z-30 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-emerald-700 transition-all"
            [class]="cartCount() > 0 && !cartOpen() ? 'bottom-16 sm:bottom-5' : 'bottom-5'"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">support_agent</mat-icon>
            <span>{{ isBn() ? 'চ্যাট' : 'Chat' }}</span>
          </a>
        }
      }

      <!-- PRODUCT QUICK-VIEW / CONTIGUOUS PDP MODAL -->
      @if (quickViewProduct(); as qv) {
        @let qvVar = activeVariantFor(qv);
        @let qvPrice = qvVar ? qvVar.price : qv.salePrice;
        @let qvStock = qvVar ? qvVar.stock : qv.stockQty;
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close product quick view"
            (click)="quickViewProduct.set(null)"
            class="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          ></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl grid md:grid-cols-12">
            <div class="md:col-span-5 bg-[#f4f4f2] aspect-square md:aspect-auto">
              @if (!brokenImgs()[qv.id]) {
                <img
                  [src]="qv.desktopImage || fallbackProdImg"
                  [alt]="qv.name"
                  (error)="markImgBroken(qv.id)"
                  referrerpolicy="no-referrer"
                  class="h-full w-full object-cover"
                />
              } @else {
                <div class="h-full min-h-[240px] w-full flex items-center justify-center bg-zinc-100 text-zinc-400">
                  <mat-icon class="!text-[40px]">inventory_2</mat-icon>
                </div>
              }
            </div>

            <div class="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4 text-xs">
              <div class="space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <p class="text-[11px] font-medium text-zinc-500 uppercase tracking-wide">
                    {{ qv.categoryName || (isBn() ? 'কালেকশন' : 'Catalog') }} · {{ qvStock > 0 ? (isBn() ? 'স্টক আছে' : 'In Stock') : (isBn() ? 'স্টক শেষ' : 'Sold Out') }}
                  </p>
                  <button
                    type="button"
                    (click)="quickViewProduct.set(null)"
                    class="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                    [attr.aria-label]="isBn() ? 'বন্ধ করুন' : 'Close'"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
                  </button>
                </div>

                <h2 class="text-lg font-bold text-zinc-950 leading-snug">{{ qv.name }}</h2>

                @let qvRate = productRatings()[qv.id];
                @if (qvRate && qvRate.count > 0) {
                  <div class="flex items-center gap-1.5 text-xs text-zinc-700 tabular-nums">
                    <mat-icon class="!text-[15px] !w-4 !h-4 text-amber-500">star</mat-icon>
                    <span class="font-bold text-zinc-950">{{ qvRate.avg }}</span>
                    <span class="text-zinc-500">({{ qvRate.count }} {{ isBn() ? 'টি রিভিউ' : 'reviews' }})</span>
                  </div>
                }

                <div class="flex items-baseline gap-2.5">
                  <span class="font-mono text-xl font-bold text-zinc-950 tabular-nums">
                    {{ tenant()?.currencySymbol || '৳' }}{{ qvPrice | number }}
                  </span>
                  @if (qv.regularPrice > qvPrice) {
                    <span class="font-mono text-sm text-zinc-400 line-through tabular-nums">
                      {{ tenant()?.currencySymbol || '৳' }}{{ qv.regularPrice | number }}
                    </span>
                  }
                </div>

                @if (qv.description) {
                  <p class="text-xs leading-relaxed text-zinc-600 line-clamp-4">{{ qv.description }}</p>
                }

                @if (qv.variants && qv.variants.length > 0) {
                  <div class="pt-1 space-y-1.5">
                    <p class="font-medium text-zinc-700">{{ isBn() ? 'সাইজ / রঙ বাছাই করুন' : 'Select Variant' }}</p>
                    <div class="flex flex-wrap gap-1.5">
                      @for (v of qv.variants; track v.sku || $index) {
                        <button
                          type="button"
                          (click)="selectCardVariant(qv.id, v)"
                          class="rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors"
                          [class]="qvVar === v ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'"
                        >
                          {{ formatVariantLabel(v) }} · ৳{{ v.price | number }}
                        </button>
                      }
                    </div>
                  </div>
                }

                <!-- Verified Reviews & Submission -->
                <div class="border-t border-zinc-100 pt-3 space-y-2.5">
                  <div class="flex items-center justify-between">
                    <p class="font-semibold text-zinc-950">
                      {{ isBn() ? 'ক্রেতাদের রিভিউ' : 'Customer Reviews' }} ({{ qvReviews().length }})
                    </p>
                    <button
                      type="button"
                      (click)="showReviewForm.set(!showReviewForm())"
                      class="text-[11px] font-semibold text-zinc-900 underline underline-offset-2"
                    >
                      {{ showReviewForm()
                        ? (isBn() ? 'ফর্ম বন্ধ করুন' : 'Hide Form')
                        : (isBn() ? 'রিভিউ লিখুন' : 'Write a Review') }}
                    </button>
                  </div>

                  @if (showReviewForm()) {
                    <form [formGroup]="reviewForm" (ngSubmit)="submitProductReview()" class="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2">
                      <div class="grid grid-cols-2 gap-2">
                        <input
                          formControlName="reviewerName"
                          [placeholder]="isBn() ? 'আপনার নাম *' : 'Your Name *'"
                          class="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-950"
                        />
                        <input
                          formControlName="reviewerCity"
                          [placeholder]="isBn() ? 'শহর (ঐচ্ছিক)' : 'City (Optional)'"
                          class="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-950"
                        />
                      </div>
                      <div class="flex items-center gap-1">
                        <span class="text-[11px] text-zinc-600 mr-1">{{ isBn() ? 'রেটিং:' : 'Rating:' }}</span>
                        @for (s of [1, 2, 3, 4, 5]; track s) {
                          <button
                            type="button"
                            (click)="reviewForm.controls.rating.setValue(s)"
                            class="p-0.5 text-amber-500 hover:scale-110 transition-transform"
                            [attr.aria-label]="s + ' star rating'"
                          >
                            <mat-icon class="!text-[17px] !w-4 !h-4">
                              {{ reviewForm.controls.rating.value >= s ? 'star' : 'star_border' }}
                            </mat-icon>
                          </button>
                        }
                      </div>
                      <textarea
                        formControlName="comment"
                        rows="2"
                        [placeholder]="isBn() ? 'পণ্যটি কেমন ছিল তা লিখুন...' : 'Share your experience with this product...'"
                        class="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-950"
                      ></textarea>
                      <button
                        type="submit"
                        [disabled]="reviewForm.invalid || submittingReview()"
                        class="rounded-lg bg-zinc-950 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                      >
                        {{ submittingReview()
                          ? (isBn() ? 'জমা হচ্ছে...' : 'Submitting...')
                          : (isBn() ? 'রিভিউ জমা দিন' : 'Submit Review') }}
                      </button>
                    </form>
                  }

                  @if (qvReviews().length === 0) {
                    <p class="text-[11px] text-zinc-500">
                      {{ isBn() ? 'এই পণ্যের জন্য এখনো কোনো অনুমোদিত রিভিউ নেই।' : 'No approved reviews yet. Be the first to review!' }}
                    </p>
                  } @else {
                    <div class="space-y-2 max-h-40 overflow-y-auto pr-1">
                      @for (rev of qvReviews(); track rev.id) {
                        <div class="rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 space-y-1">
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-semibold text-zinc-900">
                              {{ rev.reviewerName }}
                              @if (rev.reviewerCity) {
                                <span class="font-normal text-zinc-500"> · {{ rev.reviewerCity }}</span>
                              }
                            </span>
                            <span class="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-amber-600 tabular-nums">
                              ★ {{ rev.rating }}
                            </span>
                          </div>
                          <p class="text-zinc-700 leading-relaxed">{{ rev.comment }}</p>
                          @if (rev.merchantReply) {
                            <p class="rounded bg-white border border-zinc-200 px-2 py-1 text-[11px] text-zinc-600">
                              <span class="font-semibold text-zinc-900">{{ tenant()?.name }}:</span> {{ rev.merchantReply }}
                            </p>
                          }
                        </div>
                      }
                    </div>
                  }
                </div>
              </div>

              <div class="border-t border-zinc-100 pt-4 flex gap-2">
                <button
                  type="button"
                  (click)="addToCart(qv, false, qvVar); quickViewProduct.set(null)"
                  [disabled]="qvStock <= 0"
                  class="flex-1 rounded-lg border border-zinc-200 bg-white py-2.5 font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-50"
                >
                  {{ isBn() ? 'ব্যাগে রাখুন' : 'Add to Bag' }}
                </button>
                <button
                  type="button"
                  (click)="addToCart(qv, true, qvVar); quickViewProduct.set(null)"
                  [disabled]="qvStock <= 0"
                  class="flex-1 rounded-lg py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  [style.background-color]="activeAccentColor()"
                >
                  {{ isBn() ? 'এখনই অর্ডার' : 'Order Now' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- CART & BILINGUAL EXPRESS CHECKOUT DRAWER -->
      @if (cartOpen()) {
        <div class="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close cart drawer"
            (click)="cartOpen.set(false)"
            class="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          ></button>
          <div
            role="dialog"
            aria-modal="true"
            class="relative z-10 h-full w-full sm:max-w-md bg-white flex flex-col text-xs shadow-2xl"
          >
            <!-- Drawer Top Header -->
            <div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4 shrink-0">
              <div class="flex items-center gap-2">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-zinc-800">shopping_bag</mat-icon>
                <h2 class="text-sm font-bold text-zinc-950">
                  {{ isBn() ? 'আপনার অর্ডার ও চেকআউট' : 'Bag & Express Checkout' }}
                </h2>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="toggleLanguage()"
                  class="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  {{ isBn() ? 'EN' : 'বাংলা' }}
                </button>
                <button
                  type="button"
                  (click)="cartOpen.set(false)"
                  class="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
                  [attr.aria-label]="isBn() ? 'বন্ধ করুন' : 'Close drawer'"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
                </button>
              </div>
            </div>

            <!-- Scrollable Drawer Body -->
            <div class="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              @if (orderConfirmedNumber()) {
                <div class="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-3">
                  <mat-icon class="!text-[40px] text-emerald-700">check_circle</mat-icon>
                  <h3 class="text-base font-bold text-zinc-950">
                    {{ isBn() ? 'আপনার অর্ডার সফল হয়েছে!' : 'Order Confirmed!' }}
                  </h3>
                  <p class="font-mono text-sm font-bold text-emerald-800">{{ orderConfirmedNumber() }}</p>
                  <p class="text-zinc-600 leading-relaxed">
                    {{ isBn()
                      ? 'আমাদের প্রতিনিধি শীঘ্রই কল বা SMS-এর মাধ্যমে ডেলিভারি নিশ্চিত করবেন।'
                      : 'Our dispatch team will verify delivery via phone/SMS shortly.' }}
                  </p>
                  <button
                    type="button"
                    (click)="orderConfirmedNumber.set(null); cartOpen.set(false)"
                    class="rounded-lg bg-zinc-950 px-5 py-2.5 font-medium text-white hover:bg-zinc-800"
                  >
                    {{ isBn() ? 'শপিং চালিয়ে যান' : 'Continue Shopping' }}
                  </button>
                </div>
              } @else if (cart().length === 0) {
                <div class="py-16 text-center space-y-3">
                  <mat-icon class="!text-[40px] text-zinc-300">shopping_bag</mat-icon>
                  <p class="font-semibold text-zinc-900">
                    {{ isBn() ? 'আপনার ব্যাগ এখনো খালি' : 'Your bag is empty' }}
                  </p>
                  <p class="text-zinc-500">
                    {{ isBn() ? 'অর্ডার করতে পছন্দের পণ্যটি ব্যাগে যোগ করুন।' : 'Select an item from the catalog to start checkout.' }}
                  </p>
                </div>
              } @else {
                <!-- Cart Items List -->
                <div class="divide-y divide-zinc-100">
                  @for (line of cart(); track line.key) {
                    <div class="flex items-center justify-between gap-3 py-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="h-12 w-12 rounded-lg bg-zinc-100 border border-zinc-100 overflow-hidden shrink-0">
                          <img
                            [src]="line.product.desktopImage || fallbackProdImg"
                            [alt]="line.product.name"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover"
                          />
                        </div>
                        <div class="min-w-0">
                          <p class="font-semibold text-zinc-950 truncate">{{ line.product.name }}</p>
                          <p class="text-[11px] text-zinc-500 font-mono tabular-nums">
                            ৳{{ line.unitPrice | number }} × {{ line.qty }}
                            @if (line.variantLabel) {
                              <span> · {{ line.variantLabel }}</span>
                            }
                          </p>
                        </div>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          (click)="updateQty(line.key, -1)"
                          class="h-8 w-8 rounded-lg border border-zinc-200 font-mono font-bold text-zinc-700 hover:bg-zinc-100"
                          [attr.aria-label]="isBn() ? 'সংখ্যা কমান' : 'Decrease qty'"
                        >
                          −
                        </button>
                        <span class="w-6 text-center font-mono font-semibold tabular-nums">{{ line.qty }}</span>
                        <button
                          type="button"
                          (click)="updateQty(line.key, 1)"
                          class="h-8 w-8 rounded-lg border border-zinc-200 font-mono font-bold text-zinc-700 hover:bg-zinc-100"
                          [attr.aria-label]="isBn() ? 'সংখ্যা বাড়ান' : 'Increase qty'"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  }
                </div>

                <!-- Express Checkout Form -->
                <form id="drawerCheckoutForm" [formGroup]="checkoutForm" (ngSubmit)="submitOrder()" class="space-y-3 border-t border-zinc-200 pt-4">
                  <label class="block font-medium text-zinc-700">
                    <span>{{ isBn() ? 'আপনার নাম *' : 'Full Name *' }}</span>
                    <input
                      formControlName="customerName"
                      [placeholder]="isBn() ? 'মোঃ তানভীর আহমেদ' : 'e.g. Tanvir Ahmed'"
                      class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                  </label>

                  <div>
                    <label class="block font-medium text-zinc-700">
                      <span>{{ isBn() ? 'মোবাইল নম্বর (১১ ডিজিট) *' : 'Mobile Number (11 Digits) *' }}</span>
                      <input
                        formControlName="customerPhone"
                        placeholder="017XXXXXXXX"
                        class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2.5 font-mono text-zinc-950 focus:border-zinc-950 focus:outline-none"
                      />
                    </label>
                    @if (shieldBlockReason(); as shieldMsg) {
                      <p class="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-medium text-amber-800">
                        {{ shieldMsg }}
                      </p>
                    } @else if (codRestrictedDueToRisk()) {
                      <p class="mt-1.5 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] font-medium text-red-700">
                        {{ isBn()
                          ? 'উচ্চ রিটার্ন ঝুঁকির কারণে এই নম্বরে ক্যাশ অন ডেলিভারি বন্ধ রয়েছে। অনুগ্রহ করে bKash অথবা Nagad নির্বাচন করুন।'
                          : 'Cash on Delivery is disabled for this number due to high return risk. Please choose bKash or Nagad.' }}
                      </p>
                    } @else if (liveFraudResult()) {
                      @if (requiresAdvanceDueToRisk()) {
                        <p class="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-medium text-amber-800">
                          {{ isBn()
                            ? 'ক্যাশ অন ডেলিভারি নিশ্চিত করতে শুধুমাত্র ডেলিভারি চার্জ (৳' + deliveryCharge() + ') অগ্রিম প্রয়োজন।'
                            : 'Advance delivery fee (৳' + deliveryCharge() + ') required for Cash on Delivery verification.' }}
                        </p>
                      }
                    }
                  </div>

                  <label class="block font-medium text-zinc-700">
                    <span>{{ isBn() ? 'সম্পূর্ণ ঠিকানা (থানা ও জেলাসহ) *' : 'Full Delivery Address *' }}</span>
                    <textarea
                      formControlName="customerAddress"
                      rows="2"
                      [placeholder]="isBn() ? 'বাড়ি/রাস্তা, এলাকা, জেলা' : 'House, Road, Thana, District'"
                      class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    ></textarea>
                  </label>

                  <div class="grid grid-cols-2 gap-2.5">
                    <label class="block font-medium text-zinc-700">
                      <span>{{ isBn() ? 'ডেলিভারি এরিয়া' : 'Delivery Area' }}</span>
                      <select formControlName="deliveryZone" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2.5 text-zinc-950">
                        <option value="INSIDE_DHAKA">
                          {{ isBn() ? 'ঢাকার ভিতরে' : 'Inside Dhaka' }} (৳{{ tenant()?.deliveryConfig?.insideDhakaCharge ?? 60 }})
                        </option>
                        <option value="OUTSIDE_DHAKA">
                          {{ isBn() ? 'ঢাকার বাইরে' : 'Outside Dhaka' }} (৳{{ tenant()?.deliveryConfig?.outsideDhakaCharge ?? 120 }})
                        </option>
                      </select>
                    </label>
                    <label class="block font-medium text-zinc-700">
                      <span>{{ isBn() ? 'পেমেন্ট মেথড' : 'Payment Method' }}</span>
                      <select
                        [value]="classicPaymentChoice()"
                        (change)="onClassicPaymentSelect($any($event.target).value)"
                        class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2.5 text-zinc-950"
                      >
                        @if (tenant()?.paymentMethodsPublic?.codEnabled ?? true) {
                          <option value="COD">{{ isBn() ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery (COD)' }}</option>
                        }
                        @if (tenant()?.paymentMethodsPublic?.bkashEnabled ?? true) {
                          <option value="BKASH">bKash</option>
                        }
                        @if (tenant()?.paymentMethodsPublic?.nagadEnabled ?? true) {
                          <option value="NAGAD">Nagad</option>
                        }
                        @if (tenant()?.paymentMethodsPublic?.aamarpayEnabled) {
                          <option value="AAMARPAY">AamarPay (Cards / MFS)</option>
                        }
                        @if (tenant()?.paymentMethodsPublic?.sslcommerzEnabled) {
                          <option value="SSLCOMMERZ">SSLCommerz (Cards / Netbanking)</option>
                        }
                        @if (tenant()?.paymentMethodsPublic?.banglaQrEnabled) {
                          <option value="BANGLA_QR">Bangla QR (NPSB Scan & Pay)</option>
                        }
                        @if (tenant()?.paymentMethodsPublic?.selfMfsEnabled) {
                          <option value="SELF_MFS">Self MFS (Direct Send Money)</option>
                        }
                        @for (gw of enabledClassicCustomGateways(); track gw.id) {
                          <option [value]="'CUSTOM:' + gw.id">{{ gw.name }}</option>
                        }
                      </select>
                    </label>
                  </div>

                  @if (classicPaymentChoice() !== 'COD') {
                    <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-2">
                      @if (classicPaymentChoice() === 'BANGLA_QR' && tenant()?.paymentMethodsPublic?.banglaQr; as bqr) {
                        <div class="text-[11px] text-zinc-700 space-y-1">
                          <p class="font-semibold text-zinc-900">
                            Bangla QR {{ bqr.merchantName ? '(' + bqr.merchantName + ')' : '' }}
                          </p>
                          @if (bqr.qrImageUrl) {
                            <img
                              [src]="bqr.qrImageUrl"
                              alt="Bangla QR"
                              referrerpolicy="no-referrer"
                              class="h-28 w-28 rounded-lg border border-zinc-200 bg-white object-contain p-1"
                            />
                          }
                          @if (bqr.instructions) {
                            <p class="text-zinc-600">{{ bqr.instructions }}</p>
                          }
                        </div>
                      }
                      @if (classicSelectedCustomGateway(); as cgw) {
                        <div class="text-[11px] text-zinc-700 space-y-1">
                          <p class="font-semibold text-zinc-900">{{ cgw.name }}</p>
                          @if (cgw.accountNumber) {
                            <p class="font-mono text-zinc-800">{{ cgw.accountLabel || 'Account' }}: {{ cgw.accountNumber }}</p>
                          }
                          @if (cgw.qrImageUrl) {
                            <img
                              [src]="cgw.qrImageUrl"
                              [alt]="cgw.name"
                              referrerpolicy="no-referrer"
                              class="h-28 w-28 rounded-lg border border-zinc-200 bg-white object-contain p-1"
                            />
                          }
                          @if (cgw.instructions) {
                            <p class="text-zinc-600">{{ cgw.instructions }}</p>
                          }
                        </div>
                      }
                      <label class="block text-[11px] font-medium text-zinc-700">
                        <span>{{ isBn() ? 'ট্রানজেকশন আইডি / রেফারেন্স (ঐচ্ছিক)' : 'Transaction ID / Reference (Optional)' }}</span>
                        <input
                          type="text"
                          [value]="selectedGatewayMeta().trxRef"
                          (input)="onClassicTrxChange($any($event.target).value)"
                          [placeholder]="isBn() ? 'যেমন: TXN8472910' : 'e.g. TXN8472910'"
                          class="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-950"
                        />
                      </label>
                    </div>
                  }

                  <!-- Promo Coupon Input -->
                  <div class="rounded-lg border border-zinc-200 p-2.5 space-y-1.5">
                    <div class="flex items-center gap-2">
                      <input
                        type="text"
                        [value]="couponInput()"
                        (input)="couponInput.set($any($event.target).value)"
                        [placeholder]="isBn() ? 'প্রোমো কোড (যেমন EID10)' : 'Promo code (e.g. EID10)'"
                        class="flex-1 rounded-md border border-zinc-200 px-2.5 py-1.5 font-mono uppercase text-zinc-950"
                      />
                      <button
                        type="button"
                        (click)="applyCouponCode()"
                        class="rounded-md bg-zinc-950 px-3 py-1.5 font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
                      >
                        {{ isBn() ? 'প্রয়োগ' : 'Apply' }}
                      </button>
                    </div>
                    @if (appliedOffer(); as off) {
                      <p class="text-[11px] font-medium text-emerald-700">
                        {{ isBn() ? 'কুপন যুক্ত হয়েছে:' : 'Applied:' }} {{ off.code }} — {{ isBn() ? 'সাশ্রয়' : 'Saved' }} ৳{{ discountAmount() | number }}!
                      </p>
                    }
                  </div>

                  <!-- Totals Summary -->
                  <div class="rounded-xl bg-zinc-50 border border-zinc-200 p-3.5 space-y-1.5 font-mono tabular-nums">
                    <div class="flex justify-between text-zinc-600">
                      <span>{{ isBn() ? 'সাবটোটাল' : 'Subtotal' }}</span>
                      <span>৳{{ cartSubtotal() | number }}</span>
                    </div>
                    @if (discountAmount() > 0) {
                      <div class="flex justify-between text-emerald-700">
                        <span>{{ isBn() ? 'অফার ছাড়' : 'Offer Discount' }}</span>
                        <span>-৳{{ discountAmount() | number }}</span>
                      </div>
                    }
                    <div class="flex justify-between text-zinc-600">
                      <span>{{ isBn() ? 'ডেলিভারি চার্জ' : 'Delivery Charge' }}</span>
                      <span>{{ deliveryCharge() === 0 ? (isBn() ? 'ফ্রি' : 'Free') : ('৳' + (deliveryCharge() | number)) }}</span>
                    </div>
                    <div class="flex justify-between border-t border-zinc-200 pt-2 text-sm font-bold text-zinc-950">
                      <span>{{ isBn() ? 'সর্বমোট প্রদেয়' : 'Payable Total' }}</span>
                      <span>৳{{ grandTotal() | number }}</span>
                    </div>
                  </div>
                </form>
              }
            </div>

            <!-- Sticky Drawer Confirm CTA Footer when cart has active items -->
            @if (cart().length > 0 && !orderConfirmedNumber()) {
              <div class="border-t border-zinc-200 bg-white px-5 py-3.5 shrink-0">
                <button
                  type="submit"
                  form="drawerCheckoutForm"
                  [disabled]="checkoutForm.invalid || submittingOrder()"
                  class="w-full rounded-xl py-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  [style.background-color]="activeAccentColor()"
                >
                  @if (submittingOrder()) {
                    {{ isBn() ? 'অর্ডার প্রসেস হচ্ছে...' : 'Placing Order...' }}
                  } @else {
                    {{ isBn() ? 'অর্ডার কনফার্ম করুন' : 'Confirm Order' }} · ৳{{ grandTotal() | number }}
                  }
                </button>
              </div>
            }
          </div>
        </div>
      }

      @if (!useSentrixCommerce() && !isDraftPreview() && !isThemeBuilderPreview() && activeCampaigns().length > 0) {
        <app-storefront-campaign-overlay
          [campaigns]="activeCampaigns()"
          [tenant]="tenant()"
          [currentPage]="'home'"
          [currentPath]="'/store/' + storeSlug()"
          [isLoggedIn]="false"
          [isBn]="isBn()"
          [previewDisabled]="isDraftPreview() || isThemeBuilderPreview()"
          (applyCouponCode)="onSentrixApplyCoupon($event)"
          (navigateAction)="onClassicCampaignNavigate($event)"
          (campaignShown)="recordCampaignEvent($event, 'shown')"
          (campaignClicked)="recordCampaignEvent($event, 'clicked')"
        />
      }

      <app-checkout-verification-modal
        [state]="checkoutGuardModal()"
        [isBn]="isBn()"
        (closed)="checkoutGuardModal.set(null)"
        (verified)="onCheckoutOtpVerified($event.verificationProof)"
      />
    </div>
  `,
})
export class StorefrontPage {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);
  private readonly fonts = inject(FontEngineService);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly formBuilder = inject(FormBuilder);

  readonly fallbackHeroImg = FALLBACK_HERO_IMG;
  readonly fallbackProdImg = FALLBACK_PROD_IMG;

  readonly storeSlug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('slug') || '')),
    { initialValue: '' },
  );

  private readonly queryParams = toSignal(this.route.queryParamMap);

  readonly loading = signal(true);
  readonly serverBackedStore = signal(false);
  readonly tenant = signal<Tenant | null>(null);
  readonly categories = signal<StoreCategory[]>([]);
  readonly products = signal<StoreProduct[]>([]);
  readonly reviews = signal<ProductReview[]>([]);
  readonly customerBroadcasts = signal<CustomerBroadcast[]>([]);
  readonly activeCampaigns = signal<VisitorCampaign[]>([]);
  readonly activeOffers = signal<StoreOffer[]>([]);
  readonly couponInput = signal<string>('');
  readonly appliedOffer = signal<StoreOffer | null>(null);
  readonly selectedCategoryId = signal<string>('ALL');
  readonly searchQuery = signal<string>('');
  readonly cart = signal<CartLine[]>([]);
  readonly cartOpen = signal(false);
  readonly submittingOrder = signal(false);
  readonly orderConfirmedNumber = signal<string | null>(null);
  readonly liveFraudResult = signal<FraudCheckResult | null>(null);
  readonly precheckGuard = signal<{
    phone: string;
    decision: 'allow' | 'review' | 'block';
    riskBand?: 'LOW' | 'MEDIUM' | 'HIGH';
    requirePartialAdvanceOnRisk?: boolean;
  } | null>(null);
  readonly clientHashes = signal<{ ipHash: string; deviceHash: string | null; phoneHash: string | null } | null>(null);
  readonly shieldBlockReason = signal<string | null>(null);
  readonly checkoutLangOverride = signal<'EN' | 'BN' | null>(null);
  readonly quickViewProduct = signal<StoreProduct | null>(null);
  readonly showReviewForm = signal(false);
  readonly submittingReview = signal(false);
  readonly selectedVariants = signal<Record<string, ProductVariant>>({});
  readonly brokenImgs = signal<Record<string, boolean>>({});
  readonly checkoutGuardModal = signal<CheckoutGuardModalState | null>(null);
  readonly verifiedCheckoutProof = signal<string | null>(null);
  readonly lastSubmittedOrder = signal<SentrixConfirmedOrderView | null>(null);
  readonly selectedGatewayMeta = signal<{ label: string; trxRef: string }>({
    label: 'Cash on Delivery (COD)',
    trxRef: '',
  });
  readonly classicPaymentChoice = signal<string>('COD');

  readonly enabledClassicCustomGateways = computed(() =>
    (this.tenant()?.paymentMethodsPublic?.customGateways ?? []).filter((g) => g.enabled),
  );

  readonly classicSelectedCustomGateway = computed(() => {
    const choice = this.classicPaymentChoice();
    if (!choice.startsWith('CUSTOM:')) return null;
    const id = choice.slice('CUSTOM:'.length);
    return this.enabledClassicCustomGateways().find((g) => g.id === id) ?? null;
  });

  readonly checkoutForm = this.formBuilder.nonNullable.group({
    customerName: ['', [Validators.required, Validators.minLength(2)]],
    customerPhone: ['', [Validators.required, Validators.minLength(11)]],
    customerAddress: ['', [Validators.required, Validators.minLength(4)]],
    note: [''],
    deliveryZone: ['INSIDE_DHAKA' as 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA'],
    paymentMethod: ['COD' as PaymentMethod],
  });

  readonly reviewForm = this.formBuilder.nonNullable.group({
    reviewerName: ['', [Validators.required, Validators.minLength(2)]],
    reviewerCity: [''],
    rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
    comment: ['', [Validators.required, Validators.minLength(2)]],
  });

  readonly checkoutZone = toSignal(this.checkoutForm.controls.deliveryZone.valueChanges, {
    initialValue: 'INSIDE_DHAKA' as 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA',
  });

  readonly isDraftPreview = computed(() => {
    const qp = this.queryParams();
    return Boolean(
      qp?.get('pHeader') ||
        qp?.get('pSlider') ||
        qp?.get('pCategory') ||
        qp?.get('pCard') ||
        qp?.get('pFooter') ||
        qp?.get('pAccent'),
    );
  });

  readonly themeCfg = computed<StoreThemeConfig>(() => {
    return this.tenant()?.themeConfig ?? DEFAULT_THEME_CONFIG;
  });

  readonly activeHeaderId = computed(
    () => this.queryParams()?.get('pHeader') || this.themeCfg().headerBlockId,
  );
  readonly activeSliderId = computed(
    () => this.queryParams()?.get('pSlider') || this.themeCfg().sliderBlockId,
  );
  readonly activeCategoryBlockId = computed(
    () => this.queryParams()?.get('pCategory') || this.themeCfg().categoryBlockId,
  );
  readonly activeCardId = computed(
    () => this.queryParams()?.get('pCard') || this.themeCfg().productCardBlockId,
  );
  readonly activeFooterId = computed(
    () => this.queryParams()?.get('pFooter') || this.themeCfg().footerBlockId,
  );
  readonly activeAccentColor = computed(
    () => this.queryParams()?.get('pAccent') || this.themeCfg().accentColor || '#18181b',
  );

  readonly isThemeBuilderPreview = computed(() => this.queryParams()?.get('preview') === 'theme_builder');
  readonly useSentrixCommerce = computed(() => this.queryParams()?.get('legacy') !== '1');

  readonly resolvedBuilderConfig = computed<ThemeBuilderConfig>(() => {
    const t = this.tenant();
    const cfg = this.themeCfg();
    const raw = this.isThemeBuilderPreview() ? (cfg.builderDraft ?? cfg.builder) : cfg.builder;
    const merged = mergeBuilderConfig(raw, {
      storeName: t?.name || 'Sentrix Commerce',
      hotline: t?.chatWidgetConfig?.whatsappNumber || '+880 1700-000000',
      checkoutLanguage: cfg.checkoutLanguage,
    });
    const qpAccent = this.queryParams()?.get('pAccent');
    if (qpAccent) {
      return {
        ...merged,
        themeSettings: {
          ...merged.themeSettings,
          colours: {
            ...merged.themeSettings.colours,
            primary: qpAccent,
            accent: qpAccent,
          },
        },
      };
    }
    return merged;
  });

  readonly checkoutLang = computed<'EN' | 'BN'>(
    () =>
      this.checkoutLangOverride() ??
      this.resolvedBuilderConfig().themeSettings.storeSettings.defaultLanguage ??
      this.themeCfg().checkoutLanguage ??
      'EN',
  );
  readonly isBn = computed(() => this.checkoutLang() === 'BN');

  readonly storeFontStack = computed(() => {
    const qp = this.queryParams();
    const en = qp?.get('pEn') || this.tenant()?.storeFontEn || 'Plus Jakarta Sans';
    const bn = qp?.get('pBn') || this.tenant()?.storeFontBn || 'Hind Siliguri';
    return `"${en}", "${bn}", sans-serif`;
  });

  readonly filteredProducts = computed(() => {
    const catId = this.selectedCategoryId();
    const q = this.searchQuery().trim().toLowerCase();
    return this.products().filter((p) => {
      if (catId !== 'ALL' && p.categoryId !== catId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  });

  readonly spotlightProduct = computed<StoreProduct | null>(() => {
    const list = this.filteredProducts();
    return list[0] ?? this.products()[0] ?? null;
  });

  readonly cartCount = computed(() => this.cart().reduce((acc, l) => acc + l.qty, 0));
  readonly cartSubtotal = computed(() => this.cart().reduce((acc, l) => acc + l.unitPrice * l.qty, 0));

  readonly deliveryCharge = computed(() => {
    const cfg = this.tenant()?.deliveryConfig;
    if (cfg && cfg.enabled === false) return 0;
    const sub = this.cartSubtotal();
    if (cfg && cfg.freeDeliveryAbove > 0 && sub >= cfg.freeDeliveryAbove) return 0;
    return this.checkoutZone() === 'INSIDE_DHAKA'
      ? (cfg?.insideDhakaCharge ?? 60)
      : (cfg?.outsideDhakaCharge ?? 120);
  });

  readonly discountAmount = computed(() => {
    const off = this.appliedOffer();
    const sub = this.cartSubtotal();
    if (!off || sub < off.minOrderBdt) return 0;
    const raw =
      off.discountType === 'PERCENT'
        ? Math.round((sub * off.discountValue) / 100)
        : off.discountValue;
    const capped = off.maxDiscountBdt && off.maxDiscountBdt > 0 ? Math.min(raw, off.maxDiscountBdt) : raw;
    return Math.min(sub, capped);
  });

  readonly grandTotal = computed(
    () => Math.max(0, this.cartSubtotal() - this.discountAmount()) + this.deliveryCharge(),
  );

  readonly requiresAdvanceDueToRisk = computed(() => {
    const t = this.tenant();
    const guard = this.precheckGuard();
    if (guard?.requirePartialAdvanceOnRisk) {
      return guard.decision !== 'allow' || guard.riskBand === 'HIGH';
    }
    if (!t || !t.paymentMethodsPublic?.advanceDeliveryOnlyOnHighRisk) return false;
    if (guard) {
      return guard.decision !== 'allow' || guard.riskBand === 'HIGH';
    }
    const fr = this.liveFraudResult();
    if (!fr) return false;
    const minRate = t.fraudPublicConfig?.minSafeSuccessRate ?? 65;
    return fr.successRate < minRate;
  });

  readonly codRestrictedDueToRisk = computed(() => {
    const t = this.tenant();
    if (!t || !t.fraudPublicConfig?.blockHighRiskCod) return false;
    const guard = this.precheckGuard();
    if (guard) {
      return guard.decision === 'block';
    }
    const fr = this.liveFraudResult();
    if (!fr) return false;
    const holdBelow = t.fraudPublicConfig.autoHoldBelowRate ?? 45;
    return fr.successRate < holdBelow;
  });

  readonly productRatings = computed<Record<string, { avg: number; count: number }>>(() => {
    const grouped: Record<string, { sum: number; count: number }> = {};
    for (const r of this.reviews()) {
      const cur = grouped[r.productId] ?? { sum: 0, count: 0 };
      cur.sum += Number(r.rating) || 0;
      cur.count += 1;
      grouped[r.productId] = cur;
    }
    const out: Record<string, { avg: number; count: number }> = {};
    for (const [pid, g] of Object.entries(grouped)) {
      out[pid] = {
        avg: Number((g.sum / g.count).toFixed(1)),
        count: g.count,
      };
    }
    return out;
  });

  readonly qvReviews = computed(() => {
    const qv = this.quickViewProduct();
    if (!qv) return [];
    return this.reviews().filter((r) => r.productId === qv.id);
  });

  private lastIncompletePhone = '';
  private phoneCheckAbort: AbortController | null = null;

  private readonly doc = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const initialTitle = isPlatformBrowser(this.platformId) ? this.doc.title : 'Ecomsentrix';
    const iconLink = isPlatformBrowser(this.platformId)
      ? (this.doc.querySelector('link[rel~="icon"]') as HTMLLinkElement | null)
      : null;
    const initialIconHref = iconLink?.getAttribute('href') || '/icon.svg';
    const initialIconType = iconLink?.getAttribute('type') || 'image/svg+xml';

    effect(() => {
      const t = this.tenant();
      if (!t || !isPlatformBrowser(this.platformId)) return;

      // 1. Dynamic Storefront Title
      if (t.name) {
        this.doc.title = t.name;
      }

      // 2. Hybrid Favicon Sync: custom faviconUrl -> fallback to shopProfile.logoUrl -> platform default
      const targetFavicon =
        t.orderSettings?.shopProfile?.faviconUrl?.trim() ||
        t.orderSettings?.shopProfile?.logoUrl?.trim() ||
        '';
      let link = this.doc.querySelector('link[rel~="icon"]') as HTMLLinkElement | null;
      if (!link) {
        link = this.doc.createElement('link');
        link.rel = 'icon';
        this.doc.head.appendChild(link);
      }
      if (targetFavicon) {
        link.href = targetFavicon;
        link.type = targetFavicon.startsWith('data:image/webp')
          ? 'image/webp'
          : targetFavicon.startsWith('data:image/png')
            ? 'image/png'
            : 'image/x-icon';
      } else {
        link.href = initialIconHref;
        link.type = initialIconType;
      }

      // 3. Google Search Console Verification Meta Tag
      const gscToken = t.marketingConfig?.googleSiteVerification?.trim() || '';
      const existingGsc = this.doc.querySelector('meta[name="google-site-verification"]') as HTMLMetaElement | null;
      if (gscToken) {
        if (existingGsc) {
          existingGsc.content = gscToken;
        } else {
          const meta = this.doc.createElement('meta');
          meta.name = 'google-site-verification';
          meta.content = gscToken;
          this.doc.head.appendChild(meta);
        }
      } else if (existingGsc) {
        existingGsc.remove();
      }
    });

    this.destroyRef.onDestroy(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      this.doc.title = initialTitle;
      const link = this.doc.querySelector('link[rel~="icon"]') as HTMLLinkElement | null;
      if (link) {
        link.href = initialIconHref;
        link.type = initialIconType;
      }
      const gsc = this.doc.querySelector('meta[name="google-site-verification"]');
      gsc?.remove();
    });

    effect(() => {
      const slug = this.storeSlug();
      if (this.fb.authReady() && slug) {
        void this.loadStore(slug);
      }
    });

    effect(() => {
      const pixelId = this.tenant()?.pixelPublicConfig?.pixelId;
      if (pixelId) {
        ensureMetaPixelLoaded(pixelId);
      }
    });

    // Live 11-digit BD phone fraud pre-fetch (instant background collection) + abandoned lead capture
    this.checkoutForm.controls.customerPhone.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged((a, b) => normalizeBdPhone(a) === normalizeBdPhone(b)),
      )
      .subscribe((raw) => {
        this.verifiedCheckoutProof.set(null);
        const phone = normalizeBdPhone(raw);
        if (phone.length === 11 && phone.startsWith('01')) {
          void this.handleValidPhoneTyped(phone);
        } else {
          this.precheckGuard.set(null);
        }
      });
  }

  private async loadStore(slug: string): Promise<void> {
    this.loading.set(true);
    this.serverBackedStore.set(false);
    try {
      const matched = await this.fb.listDocs<Tenant>(
        'tenants',
        where('slug', '==', slug),
        where('active', '==', true),
      );
      const found = matched[0] ?? null;
      if (found) {
        this.tenant.set(found);
        const qp = this.queryParams();
        this.fonts.applyStoreFonts(
          qp?.get('pEn') || found.storeFontEn,
          qp?.get('pBn') || found.storeFontBn,
          this.saas.customFonts(),
        );

        const [cats, prods, offs, revs, bcs, cmps] = await Promise.all([
          this.fb.listDocs<StoreCategory>(`tenants/${found.id}/categories`, where('active', '==', true)),
          this.fb.listDocs<StoreProduct>(`tenants/${found.id}/products`, where('status', '==', 'ACTIVE')),
          this.fb.listDocs<StoreOffer>(`tenants/${found.id}/offers`, where('active', '==', true)),
          this.fb.listDocs<ProductReview>(`tenants/${found.id}/reviews`, where('status', '==', 'APPROVED')),
          this.fb
            .listDocs<CustomerBroadcast>(`tenants/${found.id}/customerBroadcasts`, where('active', '==', true))
            .catch(() => [] as CustomerBroadcast[]),
          this.fb
            .listDocs<VisitorCampaign>(`tenants/${found.id}/campaigns`, where('status', 'in', ['active', 'scheduled']))
            .catch(() => [] as VisitorCampaign[]),
        ]);
        this.categories.set([...cats].sort((a, b) => a.priority - b.priority));
        this.products.set(prods);
        this.activeOffers.set(offs);
        this.reviews.set(revs);
        this.customerBroadcasts.set(bcs);
        this.activeCampaigns.set(cmps);
        void this.refreshClientFingerprint();
        return;
      }

      // Fallback: load stores provisioned by server-authenticated Email/Password merchants
      const resp = await fetch(`/api/v1/storefront/stores/${encodeURIComponent(slug)}`);
      if (!resp.ok) {
        this.tenant.set(null);
        return;
      }
      const data = (await resp.json()) as {
        store?: Tenant;
        categories?: StoreCategory[];
        products?: StoreProduct[];
        offers?: StoreOffer[];
        reviews?: ProductReview[];
        customerBroadcasts?: CustomerBroadcast[];
        campaigns?: VisitorCampaign[];
      };
      if (!data.store) {
        this.tenant.set(null);
        return;
      }
      this.serverBackedStore.set(true);
      this.tenant.set(data.store);
      const qp = this.queryParams();
      this.fonts.applyStoreFonts(
        qp?.get('pEn') || data.store.storeFontEn,
        qp?.get('pBn') || data.store.storeFontBn,
        this.saas.customFonts(),
      );
      this.categories.set([...(data.categories ?? [])].sort((a, b) => a.priority - b.priority));
      this.products.set(data.products ?? []);
      this.activeOffers.set(data.offers ?? []);
      this.reviews.set(data.reviews ?? []);
      this.customerBroadcasts.set(data.customerBroadcasts ?? []);
      this.activeCampaigns.set(data.campaigns ?? []);
      void this.refreshClientFingerprint();
    } finally {
      this.loading.set(false);
    }
  }

  markImgBroken(key: string): void {
    this.brokenImgs.update((m) => ({ ...m, [key]: true }));
  }

  categoryProductCount(catId: string): number {
    return this.products().filter((p) => p.categoryId === catId).length;
  }

  calcDiscountPct(regularPrice: number, salePrice: number): number {
    if (!regularPrice || regularPrice <= salePrice) return 0;
    return Math.round(((regularPrice - salePrice) / regularPrice) * 100);
  }

  formatVariantLabel(v: ProductVariant): string {
    const parts = [v.size, v.color].map((x) => x?.trim()).filter(Boolean);
    return parts.join(' / ') || v.sku || 'Variant';
  }

  activeVariantFor(prod: StoreProduct): ProductVariant | null {
    const selected = this.selectedVariants()[prod.id];
    if (selected) return selected;
    return prod.variants && prod.variants.length > 0 ? prod.variants[0] : null;
  }

  selectCardVariant(productId: string, variant: ProductVariant): void {
    this.selectedVariants.update((m) => ({ ...m, [productId]: variant }));
  }

  openQuickView(prod: StoreProduct): void {
    this.showReviewForm.set(false);
    this.quickViewProduct.set(prod);
  }

  async submitProductReview(): Promise<void> {
    const t = this.tenant();
    const qv = this.quickViewProduct();
    if (!t || !qv || this.reviewForm.invalid) return;

    this.submittingReview.set(true);
    try {
      const v = this.reviewForm.getRawValue();
      const reviewId = `rev_${Date.now()}`;
      if (this.serverBackedStore()) {
        const resp = await fetch(`/api/v1/storefront/stores/${encodeURIComponent(t.slug)}/reviews`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            review: {
              productId: qv.id,
              productName: qv.name.slice(0, 140),
              reviewerName: v.reviewerName.trim().slice(0, 80),
              reviewerCity: v.reviewerCity.trim().slice(0, 64),
              rating: Number(v.rating),
              comment: v.comment.trim().slice(0, 1000),
            },
          }),
        });
        if (!resp.ok) {
          throw new Error('Unable to submit review.');
        }
      } else {
        await this.fb.setDocData(
          `tenants/${t.id}/reviews`,
          reviewId,
          {
            id: reviewId,
            tenantId: t.id,
            ownerUid: t.ownerUid,
            staffUids: t.staffUids ?? [t.ownerUid],
            productId: qv.id,
            productName: qv.name.slice(0, 140),
            reviewerName: v.reviewerName.trim().slice(0, 80),
            ...(v.reviewerCity.trim() ? { reviewerCity: v.reviewerCity.trim().slice(0, 64) } : {}),
            rating: Number(v.rating),
            comment: v.comment.trim().slice(0, 1000),
            merchantReply: '',
            status: 'PENDING',
            createdAt: this.fb.serverTime(),
            updatedAt: this.fb.serverTime(),
          },
          OperationType.CREATE,
        );
      }
      this.reviewForm.reset({ reviewerName: '', reviewerCity: '', rating: 5, comment: '' });
      this.showReviewForm.set(false);
      this.toast.show(
        this.isBn() ? 'রিভিউ জমা হয়েছে' : 'Review submitted',
        this.isBn() ? 'স্টোর অ্যাডমিনের অনুমোদনের পর রিভিউটি দেখা যাবে।' : 'Your review will appear once approved by the store.',
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.isBn() ? 'রিভিউ ব্যর্থ হয়েছে' : 'Review failed',
        err instanceof Error ? err.message : 'Unable to submit review.',
        'danger',
      );
    } finally {
      this.submittingReview.set(false);
    }
  }

  resetCatalogFilters(): void {
    this.selectedCategoryId.set('ALL');
    this.searchQuery.set('');
  }

  applyCouponCode(): void {
    const code = this.couponInput().trim().toUpperCase();
    if (!code) {
      this.appliedOffer.set(null);
      return;
    }
    const found = this.activeOffers().find((o) => o.code.toUpperCase() === code && o.active);
    if (!found) {
      this.toast.show(
        this.isBn() ? 'ভুল কুপন কোড' : 'Invalid coupon',
        this.isBn() ? `"${code}" কুপনটি সক্রিয় নয়।` : `Promo code "${code}" is not active.`,
        'warning',
      );
      return;
    }
    if (this.cartSubtotal() < found.minOrderBdt) {
      this.toast.show(
        this.isBn() ? 'ন্যূনতম অর্ডার পূরণ হয়নি' : 'Minimum order not met',
        this.isBn()
          ? `${found.code} ব্যবহার করতে কমপক্ষে ৳${found.minOrderBdt} অর্ডার করুন।`
          : `Order at least ৳${found.minOrderBdt} to use ${found.code}.`,
        'warning',
      );
      return;
    }
    this.appliedOffer.set(found);
    this.toast.show(this.isBn() ? 'কুপন যুক্ত হয়েছে' : 'Coupon applied', found.title, 'success');
  }

  private pushDataLayer(eventName: string, payload: Record<string, unknown>): void {
    if (typeof window === 'undefined') return;
    const gtmId = this.tenant()?.marketingConfig?.gtmContainerId;
    if (!gtmId) return;
    const w = window as unknown as { dataLayer?: unknown[] };
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ event: eventName, ...payload });
  }

  toggleLanguage(): void {
    this.checkoutLangOverride.set(this.checkoutLang() === 'EN' ? 'BN' : 'EN');
  }

  addToCart(product: StoreProduct, openDrawer: boolean, variant?: ProductVariant | null): void {
    this.orderConfirmedNumber.set(null);
    const vLabel = variant ? this.formatVariantLabel(variant) : undefined;
    const unitPrice = variant ? Number(variant.price) : Number(product.salePrice);
    const lineKey = vLabel ? `${product.id}__${vLabel}` : product.id;

    this.cart.update((lines) => {
      const idx = lines.findIndex((l) => l.key === lineKey);
      if (idx >= 0) {
        return lines.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...lines, { key: lineKey, product, variantLabel: vLabel, unitPrice, qty: 1 }];
    });

    this.pushDataLayer('add_to_cart', {
      currency: 'BDT',
      value: unitPrice,
      item_id: product.id,
      item_name: product.name,
      variant: vLabel,
    });

    if (openDrawer) {
      this.cartOpen.set(true);
    } else {
      this.toast.show(
        this.isBn() ? 'ব্যাগে যোগ হয়েছে' : 'Added to bag',
        vLabel ? `${product.name} (${vLabel})` : product.name,
        'success',
      );
    }
  }

  updateQty(lineKey: string, delta: number): void {
    this.cart.update((lines) =>
      lines
        .map((l) => (l.key === lineKey ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  }

  onSentrixAddVariant(ev: { product: StoreProduct; variant?: ProductVariant; qty: number }): void {
    const count = Math.max(1, Math.min(20, Math.round(ev.qty || 1)));
    this.orderConfirmedNumber.set(null);
    const vLabel = ev.variant ? this.formatVariantLabel(ev.variant) : undefined;
    const unitPrice = ev.variant ? Number(ev.variant.price) : Number(ev.product.salePrice);
    const lineKey = vLabel ? `${ev.product.id}__${vLabel}` : ev.product.id;

    this.cart.update((lines) => {
      const idx = lines.findIndex((l) => l.key === lineKey);
      if (idx >= 0) {
        return lines.map((l, i) => (i === idx ? { ...l, qty: l.qty + count } : l));
      }
      return [...lines, { key: lineKey, product: ev.product, variantLabel: vLabel, unitPrice, qty: count }];
    });

    this.pushDataLayer('add_to_cart', {
      currency: 'BDT',
      value: unitPrice * count,
      item_id: ev.product.id,
      item_name: ev.product.name,
      variant: vLabel,
      quantity: count,
    });
    this.toast.show(
      this.isBn() ? 'ব্যাগে যোগ হয়েছে' : 'Added to cart',
      `${ev.product.name}${vLabel ? ' (' + vLabel + ')' : ''} ×${count}`,
      'success',
    );
  }

  onSentrixUpdateQty(ev: { key: string; delta: number }): void {
    this.updateQty(ev.key, ev.delta);
  }

  onSentrixZoneChange(zone: 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA'): void {
    this.checkoutForm.controls.deliveryZone.setValue(zone);
  }

  onSentrixPaymentChange(ev: { method: PaymentMethod; gatewayLabel: string; trxRef: string }): void {
    this.checkoutForm.controls.paymentMethod.setValue(ev.method);
    this.selectedGatewayMeta.set({ label: ev.gatewayLabel, trxRef: ev.trxRef });
  }

  onClassicPaymentSelect(choice: string): void {
    this.classicPaymentChoice.set(choice);
    let mappedMethod: PaymentMethod = 'SSLCOMMERZ';
    let label = choice;
    if (choice === 'COD') {
      mappedMethod = 'COD';
      label = 'Cash on Delivery (COD)';
    } else if (choice === 'BKASH') {
      mappedMethod = 'BKASH';
      label = 'bKash';
    } else if (choice === 'NAGAD') {
      mappedMethod = 'NAGAD';
      label = 'Nagad';
    } else if (choice === 'AAMARPAY') {
      mappedMethod = 'SSLCOMMERZ';
      label = 'AamarPay';
    } else if (choice === 'SSLCOMMERZ') {
      mappedMethod = 'SSLCOMMERZ';
      label = 'SSLCommerz';
    } else if (choice === 'BANGLA_QR') {
      mappedMethod = 'SSLCOMMERZ';
      label = 'Bangla QR (NPSB)';
    } else if (choice === 'SELF_MFS') {
      mappedMethod = 'BKASH';
      label = 'Self MFS (Direct Send Money)';
    } else if (choice.startsWith('CUSTOM:')) {
      const id = choice.slice('CUSTOM:'.length);
      const found = this.enabledClassicCustomGateways().find((g) => g.id === id);
      mappedMethod = 'SSLCOMMERZ';
      label = found?.name || 'Custom Gateway';
    }
    this.checkoutForm.controls.paymentMethod.setValue(mappedMethod);
    this.selectedGatewayMeta.update((prev) => ({ ...prev, label }));
  }

  onClassicTrxChange(trxRef: string): void {
    this.selectedGatewayMeta.update((prev) => ({ ...prev, trxRef }));
  }

  onSentrixApplyCoupon(code: string): void {
    this.couponInput.set(code);
    this.applyCouponCode();
  }

  onSentrixClearCoupon(): void {
    this.couponInput.set('');
    this.appliedOffer.set(null);
  }

  async onSentrixSubmitReview(ev: { product: StoreProduct; name: string; comment: string }): Promise<void> {
    this.quickViewProduct.set(ev.product);
    this.reviewForm.patchValue({
      reviewerName: ev.name,
      reviewerCity: '',
      rating: 5,
      comment: ev.comment,
    });
    await this.submitProductReview();
  }

  onClassicCampaignNavigate(target: string): void {
    const clean = (target || '').trim();
    if (!clean || clean === 'home' || clean === '/') {
      this.resetCatalogFilters();
      return;
    }
    if (clean === 'checkout' || clean === '/checkout') {
      this.cartOpen.set(true);
      return;
    }
    if (clean.startsWith('product:')) {
      const prod = this.products().find((p) => p.id === clean.slice('product:'.length));
      if (prod) this.openQuickView(prod);
      return;
    }
    if (clean.startsWith('category:')) {
      this.selectedCategoryId.set(clean.slice('category:'.length));
      return;
    }
    if (clean.startsWith('lp:')) {
      const slug = this.tenant()?.slug || this.storeSlug();
      const lpSlug = clean.slice('lp:'.length);
      if (typeof window !== 'undefined' && slug && lpSlug) {
        window.location.assign(`/store/${encodeURIComponent(slug)}/lp/${encodeURIComponent(lpSlug)}`);
      }
      return;
    }
    if (typeof window !== 'undefined' && /^https?:\/\//i.test(clean)) {
      window.location.assign(clean);
    }
  }

  recordCampaignEvent(campaign: VisitorCampaign, type: 'shown' | 'clicked'): void {
    if (this.isDraftPreview() || this.isThemeBuilderPreview()) return;
    const t = this.tenant();
    if (!t) return;
    if (this.serverBackedStore()) {
      void fetch(
        `/api/v1/storefront/stores/${encodeURIComponent(t.slug)}/campaigns/${encodeURIComponent(campaign.id)}/event`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type }),
        },
      ).catch(() => undefined);
      return;
    }
    const patch =
      type === 'clicked'
        ? { clickedCount: this.fb.serverIncrement(1), updatedAt: this.fb.serverTime() }
        : { shownCount: this.fb.serverIncrement(1), updatedAt: this.fb.serverTime() };
    void this.fb
      .updateDocData(`tenants/${t.id}/campaigns`, campaign.id, patch)
      .catch(() => undefined);
  }

  private getOrCreateDeviceToken(): string {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return '';
    let token = localStorage.getItem('ecomsentrix_device_token');
    if (!token) {
      token = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('ecomsentrix_device_token', token);
    }
    return token;
  }

  private async refreshClientFingerprint(phone?: string): Promise<void> {
    if (typeof window === 'undefined') return;
    const deviceToken = this.getOrCreateDeviceToken();
    try {
      const res = await firstValueFrom(
        this.http.post<{ ipHash: string; deviceHash: string | null; phoneHash: string | null }>(
          '/api/v1/storefront/client-fingerprint',
          { deviceToken, ...(phone ? { phone } : {}) },
        ),
      );
      this.clientHashes.set(res);
    } catch {
      const fallbackDev = deviceToken ? computeFraudTokenHash('DEVICE', deviceToken) : null;
      const fallbackPhone = phone ? computeFraudTokenHash('PHONE', phone) : null;
      this.clientHashes.set({ ipHash: '', deviceHash: fallbackDev, phoneHash: fallbackPhone });
    }
  }

  private evaluateShieldBlock(
    t: Tenant,
    phone: string,
    paymentMethod: PaymentMethod,
  ): { kind: 'BLACKLIST' | 'COOLDOWN' | 'COD_RISK'; message: string } | null {
    const blocked = new Set(t.fraudPublicConfig?.blockedHashes ?? []);
    const hashes = this.clientHashes();
    const deviceToken = this.getOrCreateDeviceToken();
    const candidateHashes = [
      hashes?.ipHash,
      hashes?.deviceHash || (deviceToken ? computeFraudTokenHash('DEVICE', deviceToken) : null),
      hashes?.phoneHash || computeFraudTokenHash('PHONE', phone),
    ].filter((x): x is string => Boolean(x));

    if (candidateHashes.some((h) => blocked.has(h))) {
      return {
        kind: 'BLACKLIST',
        message: 'FRAUD_SHIELD_WHATSAPP_REDIRECT',
      };
    }

    const cooldownMins = t.fraudPublicConfig?.duplicateCooldownMinutes ?? 0;
    if (cooldownMins > 0 && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const lastRaw = localStorage.getItem(`ecomsentrix_last_order_${t.id}_${phone}`);
      if (lastRaw) {
        const diffMs = Date.now() - Number(lastRaw);
        if (Number.isFinite(diffMs) && diffMs >= 0 && diffMs < cooldownMins * 60_000) {
          return {
            kind: 'COOLDOWN',
            message: this.isBn()
              ? `ডুপ্লিকেট সুরক্ষা: একই নম্বরে অনুগ্রহ করে ${cooldownMins} মিনিট পর আবার অর্ডার করুন।`
              : `Duplicate Protection: Please wait ${cooldownMins} minutes before placing another order with this number.`,
          };
        }
      }
    }

    const guard = this.precheckGuard();
    if (t.fraudPublicConfig?.blockHighRiskCod && paymentMethod === 'COD') {
      if (guard && guard.phone === phone && guard.decision === 'block') {
        return {
          kind: 'COD_RISK',
          message: this.isBn()
            ? 'এই নম্বরে ক্যাশ অন ডেলিভারি সীমাবদ্ধ রয়েছে। অনুগ্রহ করে অনলাইন পেমেন্ট নির্বাচন করুন অথবা সরাসরি হোয়াটসঅ্যাপে অর্ডার করুন।'
            : 'Cash on Delivery is unavailable for this request. Please choose online payment or order via WhatsApp.',
        };
      }
      const fr = this.liveFraudResult();
      const holdBelow = t.fraudPublicConfig.autoHoldBelowRate ?? 45;
      if (fr && fr.successRate < holdBelow) {
        return {
          kind: 'COD_RISK',
          message: this.isBn()
            ? 'এই নম্বরে ক্যাশ অন ডেলিভারি সীমাবদ্ধ রয়েছে। অনুগ্রহ করে অনলাইন পেমেন্ট নির্বাচন করুন অথবা সরাসরি হোয়াটসঅ্যাপে অর্ডার করুন।'
            : 'Cash on Delivery is unavailable for this request. Please choose online payment or order via WhatsApp.',
        };
      }
    }

    return null;
  }

  private openPoliteWhatsappBlockModal(
    t: Tenant,
    phone: string,
    customerName = '',
    customerAddress = '',
    maskedPhone?: string,
  ): void {
    const cartSummary = this.cart()
      .map((l) => `${l.product.name}${l.variantLabel ? ' [' + l.variantLabel + ']' : ''} ×${l.qty}`)
      .join(', ')
      .slice(0, 260);
    this.checkoutGuardModal.set({
      mode: 'block',
      phone,
      maskedPhone: maskedPhone || phone,
      tenantId: t.id,
      storeName: t.name,
      whatsappNumber:
        t.fraudPublicConfig?.fraudBlockWhatsappNumber?.trim() ||
        t.chatWidgetConfig?.whatsappNumber?.trim(),
      fallbackPhone: t.orderSettings?.shopProfile?.phoneNumber?.trim(),
      blockMessage: t.fraudPublicConfig?.fraudBlockPopupMessage?.trim(),
      customerName: customerName.trim(),
      customerAddress: customerAddress.trim(),
      cartSummary,
      grandTotal: this.grandTotal(),
      enabledChannels: [],
      preferredChannel: 'whatsapp',
      enableManualFallback: true,
    });

    if (!this.serverBackedStore() && t.orderSettings?.notificationPrefs?.notifyOnFraudBlock !== false) {
      const alertId = `notif_fraud_${Date.now()}`;
      void this.fb
        .setDocData(
          `tenants/${t.id}/notifications`,
          alertId,
          {
            id: alertId,
            tenantId: t.id,
            ownerUid: t.ownerUid,
            staffUids: t.staffUids ?? [t.ownerUid],
            type: 'FRAUD_ALERT',
            title: `Blocked Checkout (${maskedPhone || phone})`,
            body: `${customerName.trim() || 'Customer'} was politely redirected to WhatsApp (৳${this.grandTotal()}).`,
            isRead: false,
            createdAt: this.fb.serverTime(),
          },
          OperationType.CREATE,
        )
        .catch(() => undefined);
    }
  }

  private async handleValidPhoneTyped(phone: string): Promise<void> {
    const t = this.tenant();
    if (!t) return;

    this.phoneCheckAbort?.abort();
    const controller = new AbortController();
    this.phoneCheckAbort = controller;

    const deviceToken = this.getOrCreateDeviceToken();
    const [, clientSignals] = await Promise.all([
      this.refreshClientFingerprint(phone),
      collectCheckoutClientSignals(deviceToken),
    ]);
    if (controller.signal.aborted) return;

    if (t.fraudPublicConfig?.autoCheckOnCheckout !== false) {
      try {
        const resp = await fetch('/api/v1/fraud/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            phone,
            tenantId: t.id,
            mode: 'checkout',
            checkType: 'checkout',
            deviceProviderId: clientSignals.deviceProviderId,
            browserSignalId: clientSignals.browserSignalId,
            bot: clientSignals.bot,
            incognito: clientSignals.incognito,
            privacyBrowser: clientSignals.privacyBrowser,
          }),
        });
        if (resp.ok) {
          const guard = (await resp.json()) as {
            decision?: 'allow' | 'review' | 'block';
            riskBand?: 'LOW' | 'MEDIUM' | 'HIGH';
            requirePartialAdvanceOnRisk?: boolean;
          };
          if (guard.decision) {
            this.precheckGuard.set({
              phone,
              decision: guard.decision,
              riskBand: guard.riskBand,
              requirePartialAdvanceOnRisk: guard.requirePartialAdvanceOnRisk,
            });
          }
        }
      } catch {
        // Non-blocking background pre-fetch (including AbortError)
      }
    }
    if (controller.signal.aborted) return;

    const shieldCheck = this.evaluateShieldBlock(t, phone, this.checkoutForm.getRawValue().paymentMethod);
    this.shieldBlockReason.set(
      shieldCheck && shieldCheck.kind !== 'BLACKLIST' ? shieldCheck.message : null,
    );

    // Capture incomplete checkout lead silently for Store Admin Recovery tab
    if (!this.serverBackedStore() && this.cart().length > 0 && this.lastIncompletePhone !== phone) {
      this.lastIncompletePhone = phone;
      const incId = `inc_${Date.now()}`;
      const summary = this.cart()
        .map((l) => `${l.product.name}${l.variantLabel ? ' [' + l.variantLabel + ']' : ''} x${l.qty}`)
        .join(', ')
        .slice(0, 280);
      try {
        await this.fb.setDocData(
          `tenants/${t.id}/incompleteOrders`,
          incId,
          {
            id: incId,
            tenantId: t.id,
            ownerUid: t.ownerUid,
            staffUids: t.staffUids ?? [t.ownerUid],
            customerName: this.checkoutForm.getRawValue().customerName.trim().slice(0, 90),
            customerPhone: phone,
            customerAddress: this.checkoutForm.getRawValue().customerAddress.trim().slice(0, 280),
            cartSummary: summary,
            estimatedTotal: this.grandTotal(),
            status: 'ABANDONED',
            createdAt: this.fb.serverTime(),
            updatedAt: this.fb.serverTime(),
          },
          OperationType.CREATE,
        );
        void fetch('/api/v1/fraud/alerts/checkout-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: t.id,
            kind: 'incomplete_order',
            phone,
            customerName: this.checkoutForm.getRawValue().customerName.trim().slice(0, 80),
            total: this.grandTotal(),
            summary,
          }),
        }).catch(() => undefined);
      } catch {
        // Ignore silent telemetry errors during typing
      }
    }
  }

  onCheckoutOtpVerified(verificationProof: string): void {
    this.verifiedCheckoutProof.set(verificationProof);
    this.checkoutGuardModal.set(null);
    void this.submitOrder();
  }

  async submitOrder(): Promise<void> {
    const t = this.tenant();
    if (!t || this.checkoutForm.invalid || this.cart().length === 0) return;
    const v = this.checkoutForm.getRawValue();
    const phone = normalizeBdPhone(v.customerPhone);
    if (phone.length < 10) {
      this.toast.show(
        this.isBn() ? 'সঠিক নম্বর দিন' : 'Invalid phone',
        this.isBn() ? '১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন।' : 'Enter an 11-digit Bangladesh mobile number.',
        'warning',
      );
      return;
    }

    this.submittingOrder.set(true);
    try {
      await this.refreshClientFingerprint(phone);
      const shieldCheck = this.evaluateShieldBlock(t, phone, v.paymentMethod);
      if (shieldCheck) {
        if (shieldCheck.kind === 'COOLDOWN') {
          this.shieldBlockReason.set(shieldCheck.message);
          this.toast.show(
            this.isBn() ? 'কিছুক্ষণ অপেক্ষা করুন' : 'Please wait a moment',
            shieldCheck.message,
            'warning',
          );
          return;
        }
        this.shieldBlockReason.set(null);
        this.openPoliteWhatsappBlockModal(t, phone, v.customerName, v.customerAddress);
        return;
      }
      this.shieldBlockReason.set(null);

      const deviceToken = this.getOrCreateDeviceToken();
      const clientSignals = await collectCheckoutClientSignals(deviceToken);
      const proofToken = this.verifiedCheckoutProof();
      let orderHoldStatus: 'PENDING' | 'HOLD' = 'PENDING';

      // Final server-side fraud check before order confirmation (hits 15m pre-warmed cache in <50ms)
      try {
        const guardResp = await fetch('/api/v1/fraud/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone,
            tenantId: t.id,
            mode: 'checkout',
            checkType: 'order_confirm',
            customerName: v.customerName.trim().slice(0, 100),
            customerAddress: v.customerAddress.trim().slice(0, 300),
            deviceProviderId: clientSignals.deviceProviderId,
            browserSignalId: clientSignals.browserSignalId,
            bot: clientSignals.bot,
            incognito: clientSignals.incognito,
            privacyBrowser: clientSignals.privacyBrowser,
            ...(proofToken ? { verificationProof: proofToken } : {}),
          }),
        });
        if (guardResp.ok) {
          const guard = (await guardResp.json()) as {
            decision?: 'allow' | 'review' | 'block';
            riskBand?: 'LOW' | 'MEDIUM' | 'HIGH';
            requirePartialAdvanceOnRisk?: boolean;
            maskedPhone?: string;
            requiresVerification?: boolean;
            enabledChannels?: CheckoutEnabledChannel[];
            preferredChannel?: 'sms' | 'whatsapp' | 'email';
            enableManualFallback?: boolean;
          };
          if (guard.decision) {
            this.precheckGuard.set({
              phone,
              decision: guard.decision,
              riskBand: guard.riskBand,
              requirePartialAdvanceOnRisk: guard.requirePartialAdvanceOnRisk,
            });
          }
          if (guard.decision === 'block') {
            this.openPoliteWhatsappBlockModal(t, phone, v.customerName, v.customerAddress, guard.maskedPhone);
            return;
          }
          if (guard.decision === 'review' && guard.requiresVerification && !proofToken) {
            const channels = guard.enabledChannels ?? [];
            if (channels.length > 0) {
              this.checkoutGuardModal.set({
                mode: 'review',
                phone,
                maskedPhone: guard.maskedPhone || phone,
                tenantId: t.id,
                storeName: t.name,
                whatsappNumber:
                  t.fraudPublicConfig?.fraudBlockWhatsappNumber?.trim() ||
                  t.chatWidgetConfig?.whatsappNumber,
                enabledChannels: channels,
                preferredChannel: guard.preferredChannel ?? 'whatsapp',
                enableManualFallback: guard.enableManualFallback !== false,
              });
              return;
            }
            if (guard.enableManualFallback === false) {
              this.openPoliteWhatsappBlockModal(t, phone, v.customerName, v.customerAddress, guard.maskedPhone);
              return;
            }
            orderHoldStatus = 'HOLD';
          }
        }
      } catch {
        // Non-blocking fallback when offline or static preview
      }

      const ordId = `ord_${Date.now()}`;
      const ordNum = `${t.invoiceSettings?.prefix || 'ORD'}-${Date.now().toString().slice(-5)}`;
      const items: OrderItem[] = this.cart().map((l) => ({
        productId: l.product.id,
        name: l.product.name.slice(0, 140),
        sku: l.product.sku,
        variantLabel: l.variantLabel,
        qty: l.qty,
        unitCostSnapshot: Number(l.product.purchaseCost),
        unitSaleSnapshot: Number(l.unitPrice),
        imageUrl: l.product.desktopImage,
      }));
      const subtotalCost = items.reduce((s, it) => s + it.unitCostSnapshot * it.qty, 0);
      const subtotalSale = items.reduce((s, it) => s + it.unitSaleSnapshot * it.qty, 0);
      const delCharge = this.deliveryCharge();
      const discount = this.discountAmount();
      const grandTotal = Math.max(0, subtotalSale - discount) + delCharge;
      const fr = this.liveFraudResult();
      const pixelSignals = captureBrowserPixelSignals();
      const eventTimeIso = new Date().toISOString();
      const isolationEnabled = t.pixelPublicConfig?.isolateModeEnabled ?? true;
      const delayCapiUntil = t.pixelPublicConfig?.delayCapiUntil ?? 'order_confirm';
      const metaEventId = deterministicMetaEventId(t.id, ordId);

      const gwMeta = this.selectedGatewayMeta();
      const noteParts: string[] = [];
      if (this.appliedOffer()) {
        noteParts.push(`Promo: ${this.appliedOffer()!.code} (-৳${discount})`);
      }
      if (v.paymentMethod !== 'COD' && gwMeta.label) {
        noteParts.push(`Payment: ${gwMeta.label}${gwMeta.trxRef ? ' (TrxID: ' + gwMeta.trxRef + ')' : ''}`);
      }
      const combinedNote = noteParts.join(' | ').slice(0, 280);

      const orderPayload = {
        id: ordId,
        tenantId: t.id,
        ownerUid: t.ownerUid,
        staffUids: t.staffUids ?? [t.ownerUid],
        orderNumber: ordNum,
        customerName: v.customerName.trim().slice(0, 100),
        customerPhone: phone,
        customerAddress: v.customerAddress.trim().slice(0, 300),
        deliveryZone: v.deliveryZone,
        isRepeatCustomer: false,
        previousOrderCount: 0,
        fraudSuccessRate: fr?.successRate ?? 100,
        fraudRiskLevel:
          (this.precheckGuard()?.phone === phone ? this.precheckGuard()?.riskBand : undefined) ??
          fr?.riskLevel ??
          'UNKNOWN',
        items,
        subtotalCostSnapshot: subtotalCost,
        subtotalSaleSnapshot: subtotalSale,
        deliveryCharge: delCharge,
        discount,
        grandTotal,
        paymentMethod: v.paymentMethod,
        paymentStatus: this.requiresAdvanceDueToRisk() ? 'PARTIAL_ADVANCE' : 'UNPAID',
        orderStatus: orderHoldStatus,
        isRead: false,
        isPreOrder: false,
        ...(pixelSignals.fbp ? { fbp: pixelSignals.fbp } : {}),
        ...(pixelSignals.fbc ? { fbc: pixelSignals.fbc } : {}),
        ...(combinedNote ? { note: combinedNote } : {}),
      };

      if (this.serverBackedStore()) {
        const resp = await fetch(`/api/v1/storefront/stores/${encodeURIComponent(t.slug)}/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order: orderPayload,
            deviceToken,
            browserSignalId: clientSignals.browserSignalId,
            pixelSignals,
            ...(proofToken ? { verificationProof: proofToken } : {}),
          }),
        });
        const data = (await resp.json()) as {
          error?: string;
          blocked?: boolean;
          verificationRequired?: boolean;
          enabledChannels?: CheckoutEnabledChannel[];
          preferredChannel?: 'sms' | 'whatsapp' | 'email';
          enableManualFallback?: boolean;
        };
        if (resp.status === 403 && data.blocked) {
          this.openPoliteWhatsappBlockModal(t, phone, v.customerName, v.customerAddress);
          return;
        }
        if (resp.status === 422 && data.verificationRequired) {
          this.checkoutGuardModal.set({
            mode: 'review',
            phone,
            maskedPhone: phone,
            tenantId: t.id,
            storeName: t.name,
            whatsappNumber: t.chatWidgetConfig?.whatsappNumber,
            enabledChannels: data.enabledChannels ?? [],
            preferredChannel: data.preferredChannel ?? 'whatsapp',
            enableManualFallback: data.enableManualFallback !== false,
          });
          return;
        }
        if (!resp.ok) {
          throw new Error(data.error || 'Unable to place order.');
        }
      } else {
        await this.fb.setDocData(
          `tenants/${t.id}/orders`,
          ordId,
          {
            ...orderPayload,
            createdAt: this.fb.serverTime(),
            updatedAt: this.fb.serverTime(),
          },
          OperationType.CREATE,
        );

        // Hold Purchase conversion inside Meta Pixel Isolate outbox with full attribution signals
        await this.fb.setDocData(
          `tenants/${t.id}/pixelIsolateEvents`,
          `px_${ordId}`,
          {
            id: `px_${ordId}`,
            tenantId: t.id,
            ownerUid: t.ownerUid,
            staffUids: t.staffUids ?? [t.ownerUid],
            orderId: ordId,
            orderNumber: ordNum,
            pixelId: t.pixelPublicConfig?.pixelId || '',
            eventName: 'Purchase',
            eventId: metaEventId,
            eventValue: grandTotal,
            currency: 'BDT',
            status: isolationEnabled ? 'held' : 'queued',
            isolationEnabled,
            delayCapiUntil,
            customerName: v.customerName.trim().slice(0, 80),
            customerPhone: phone,
            ...(pixelSignals.fbp ? { fbp: pixelSignals.fbp } : {}),
            ...(pixelSignals.fbc ? { fbc: pixelSignals.fbc } : {}),
            ...(pixelSignals.userAgent ? { clientUserAgent: pixelSignals.userAgent.slice(0, 390) } : {}),
            ...(pixelSignals.eventSourceUrl ? { eventSourceUrl: pixelSignals.eventSourceUrl.slice(0, 490) } : {}),
            eventTime: eventTimeIso,
            retryCount: 0,
            dispatchAttempts: [],
            lastResponse: isolationEnabled
              ? `Held by Meta Pixel Isolate until ${delayCapiUntil === 'delivery_confirm' ? 'Delivery Confirmed' : 'Order Confirmed'}.`
              : 'Direct mode — server CAPI dispatch initiated.',
            createdAt: this.fb.serverTime(),
            updatedAt: this.fb.serverTime(),
          },
          OperationType.CREATE,
        );

        // Register in server Pixel engine (captures real IP + executes immediate CAPI if direct mode)
        void fetch(`/api/v1/pixel/orders/${encodeURIComponent(ordId)}/hold`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: t.id,
            orderNumber: ordNum,
            value: grandTotal,
            currency: 'BDT',
            phone,
            customerName: v.customerName.trim().slice(0, 80),
            fbp: pixelSignals.fbp,
            fbc: pixelSignals.fbc,
            userAgent: pixelSignals.userAgent,
            eventSourceUrl: pixelSignals.eventSourceUrl,
            eventTime: eventTimeIso,
            pixelId: t.pixelPublicConfig?.pixelId || '',
            isolationEnabled,
            delayCapiUntil,
          }),
        }).catch(() => undefined);

        // Push instant New Order alert to Store Admin Inbox
        const notifId = `notif_${Date.now()}`;
        await this.fb.setDocData(
          `tenants/${t.id}/notifications`,
          notifId,
          {
            id: notifId,
            tenantId: t.id,
            ownerUid: t.ownerUid,
            staffUids: t.staffUids ?? [t.ownerUid],
            type: 'NEW_ORDER',
            title: `New Order ${ordNum}`,
            body: `${v.customerName.trim()} (${phone}) placed a ৳${grandTotal} order.`,
            isRead: false,
            createdAt: this.fb.serverTime(),
          },
          OperationType.CREATE,
        );
        void fetch('/api/v1/fraud/alerts/checkout-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantId: t.id,
            kind: 'new_order',
            orderNumber: ordNum,
            phone,
            customerName: v.customerName.trim().slice(0, 80),
            total: grandTotal,
          }),
        }).catch(() => undefined);
      }

      // Enforce browser Pixel behavior:
      // - Isolated: suppress Purchase & fire OrderReceivedHold decoy event
      // - Direct: fire deduplicated Purchase with matching eventID
      fireCheckoutPixelOutcome({
        pixelId: t.pixelPublicConfig?.pixelId,
        isolationEnabled,
        orderId: ordId,
        orderNumber: ordNum,
        value: grandTotal,
        currency: 'BDT',
        paymentMethod: v.paymentMethod,
        eventId: metaEventId,
      });

      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(`ecomsentrix_last_order_${t.id}_${phone}`, String(Date.now()));
      }
      const confirmedSnapshot: SentrixConfirmedOrderView = {
        orderNumber: ordNum,
        customerName: v.customerName.trim(),
        customerPhone: phone,
        customerAddress: v.customerAddress.trim(),
        areaLabel: v.deliveryZone === 'INSIDE_DHAKA' ? 'Inside Dhaka' : 'Outside Dhaka',
        addressTag: 'HOME',
        paymentMethodLabel:
          v.paymentMethod === 'COD'
            ? 'Cash on Delivery (COD)'
            : `${gwMeta.label || v.paymentMethod}${gwMeta.trxRef ? ' · TrxID: ' + gwMeta.trxRef : ''}`,
        items,
        subtotal: subtotalSale,
        deliveryCharge: delCharge,
        discount,
        grandTotal,
        placedAt: new Date(eventTimeIso).toLocaleString('en-BD', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
        estimatedDelivery:
          v.deliveryZone === 'INSIDE_DHAKA' ? '1–2 Business Days (Dhaka)' : '2–4 Business Days (Nationwide)',
      };
      this.shieldBlockReason.set(null);
      this.verifiedCheckoutProof.set(null);
      this.cart.set([]);
      this.orderConfirmedNumber.set(ordNum);
      this.lastSubmittedOrder.set(confirmedSnapshot);
      this.toast.show(
        this.isBn() ? 'অর্ডার সফল হয়েছে' : 'Order Placed',
        `${ordNum}`,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.isBn() ? 'অর্ডার ব্যর্থ হয়েছে' : 'Order failed',
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.submittingOrder.set(false);
    }
  }
}
