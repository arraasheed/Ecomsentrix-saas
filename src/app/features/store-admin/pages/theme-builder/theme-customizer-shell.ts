import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  PaymentMethod,
  StoreCategory,
  StoreProduct,
  Tenant,
} from '../../../../core/models/saas.models';
import {
  BUILDER_SECTIONS_META,
  BuilderSectionId,
  BuilderSectionMeta,
  DEFAULT_HOME_SECTION_ORDER,
  DeviceVisibility,
  HomeReorderableSectionId,
  StorefrontPageView,
  ThemeBuilderConfig,
  ViewportMode,
  ZoomLevel,
  getSectionDeviceVisibility,
} from '../../../../core/models/theme-builder.models';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { CanvasSectionQuickAction } from '../../../storefront/sentrix-commerce/sentrix-canvas-section-bar';
import { SentrixCartLine } from '../../../storefront/sentrix-commerce/sentrix-checkout-and-confirm';
import { SentrixCommerceStorefront } from '../../../storefront/sentrix-commerce/sentrix-commerce-storefront';
import { ThemeInspectorPanel } from './theme-inspector-panel';

export const PREVIEW_FALLBACK_CATEGORIES: StoreCategory[] = [
  {
    id: 'demo_cat_watches',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Watches',
    slug: 'watches',
    imageUrl: '/src/assets/images/product_watch_chronograph_1795042506793.jpg',
    priority: 1,
    active: true,
  },
  {
    id: 'demo_cat_fashion',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Fashion',
    slug: 'fashion',
    imageUrl: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
    priority: 2,
    active: true,
  },
  {
    id: 'demo_cat_bags',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Leather Bags',
    slug: 'leather-bags',
    imageUrl: '/src/assets/images/product_leather_bag_1795042507765.jpg',
    priority: 3,
    active: true,
  },
  {
    id: 'demo_cat_skincare',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Skincare',
    slug: 'skincare',
    imageUrl: '/src/assets/images/sentrix_promo_skincare_1795884695877.jpg',
    priority: 4,
    active: true,
  },
  {
    id: 'demo_cat_lifestyle',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Lifestyle',
    slug: 'lifestyle',
    imageUrl: '/src/assets/images/sentrix_promo_essentials_1795884697672.jpg',
    priority: 5,
    active: true,
  },
  {
    id: 'demo_cat_audio',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Audio Tech',
    slug: 'audio-tech',
    imageUrl: '/src/assets/images/sentrix_flash_backdrop_1795884698102.jpg',
    priority: 6,
    active: true,
  },
];

export const PREVIEW_FALLBACK_PRODUCTS: StoreProduct[] = [
  {
    id: 'demo_prod_1',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Chronograph Edition Steel Watch',
    slug: 'chronograph-steel-watch',
    sku: 'SC-WT-01',
    categoryId: 'demo_cat_watches',
    categoryName: 'Watches',
    description: 'Precision quartz movement chronograph with sapphire-coated glass and water-resistant leather strap.',
    purchaseCost: 1800,
    regularPrice: 3650,
    salePrice: 2850,
    stockQty: 24,
    desktopImage: '/src/assets/images/product_watch_chronograph_1795042506793.jpg',
    status: 'ACTIVE',
  },
  {
    id: 'demo_prod_2',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Royal Navy Embroidered Panjabi',
    slug: 'royal-navy-panjabi',
    sku: 'SC-PN-02',
    categoryId: 'demo_cat_fashion',
    categoryName: 'Fashion',
    description: 'Breathable Egyptian cotton panjabi with refined minimalist embroidery for festive evenings.',
    purchaseCost: 1100,
    regularPrice: 2490,
    salePrice: 1890,
    stockQty: 38,
    desktopImage: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
    status: 'ACTIVE',
  },
  {
    id: 'demo_prod_3',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Full-Grain Saddle Leather Messenger Bag',
    slug: 'saddle-leather-messenger',
    sku: 'SC-BG-03',
    categoryId: 'demo_cat_bags',
    categoryName: 'Leather Bags',
    description: 'Hand-stitched genuine Bangladeshi cowhide laptop messenger bag with brass buckles.',
    purchaseCost: 2400,
    regularPrice: 4800,
    salePrice: 3690,
    stockQty: 15,
    desktopImage: '/src/assets/images/product_leather_bag_1795042507765.jpg',
    status: 'ACTIVE',
  },
  {
    id: 'demo_prod_4',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Botanical Hydra Glow Serum Trio',
    slug: 'botanical-hydra-serum',
    sku: 'SC-SK-04',
    categoryId: 'demo_cat_skincare',
    categoryName: 'Skincare',
    description: 'Dermatologist-tested hyaluronic + niacinamide daily hydration skincare kit.',
    purchaseCost: 850,
    regularPrice: 1950,
    salePrice: 1450,
    stockQty: 42,
    desktopImage: '/src/assets/images/sentrix_promo_skincare_1795884695877.jpg',
    status: 'ACTIVE',
  },
  {
    id: 'demo_prod_5',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Urban Travel Essentials Bundle',
    slug: 'urban-travel-bundle',
    sku: 'SC-LF-05',
    categoryId: 'demo_cat_lifestyle',
    categoryName: 'Lifestyle',
    description: 'Curated everyday carry pouch, polarized sunglasses, and insulated stainless flask.',
    purchaseCost: 1350,
    regularPrice: 2990,
    salePrice: 2290,
    stockQty: 19,
    desktopImage: '/src/assets/images/sentrix_promo_essentials_1795884697672.jpg',
    status: 'ACTIVE',
  },
  {
    id: 'demo_prod_6',
    tenantId: 'preview',
    ownerUid: 'preview',
    staffUids: [],
    name: 'Studio ANC Pro Wireless Headphones',
    slug: 'studio-anc-headphones',
    sku: 'SC-AU-06',
    categoryId: 'demo_cat_audio',
    categoryName: 'Audio Tech',
    description: '45-hour battery hybrid active noise cancelling wireless over-ear headphones.',
    purchaseCost: 2100,
    regularPrice: 4490,
    salePrice: 3250,
    stockQty: 27,
    desktopImage: '/src/assets/images/sentrix_flash_backdrop_1795884698102.jpg',
    status: 'ACTIVE',
  },
];

@Component({
  selector: 'app-theme-customizer-shell',
  imports: [MatIconModule, ThemeInspectorPanel, SentrixCommerceStorefront],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onWindowKeydown($event)',
    '(window:resize)': 'onWindowResize()',
  },
  template: `
    <div class="fixed inset-0 z-[200] flex flex-col bg-[#F1F5F9] dark:bg-[#090B10] text-slate-900 dark:text-slate-100">
      <!-- ==================== TOP TOOLBAR (DESKTOP 58px / MOBILE COMPACT 52px) ==================== -->
      <header
        class="flex shrink-0 items-center justify-between gap-1.5 sm:gap-2 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#11141C] px-2.5 sm:px-4 select-none relative z-30"
        [class]="isMobileEditor() ? 'h-[52px]' : 'h-[58px]'"
      >
        <!-- Left: Back + (Desktop: Template Name + Status | Mobile: Undo/Redo + Compact Page Select) -->
        <div class="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <button
            type="button"
            (click)="closeRequested.emit()"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
            [title]="i18n.bi('Back to Templates', 'টেম্পলেটে ফিরুন')"
            [attr.aria-label]="i18n.bi('Back to Templates', 'টেম্পলেটে ফিরুন')"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">arrow_back</mat-icon>
          </button>

          @if (isMobileEditor()) {
            <!-- Mobile Compact Undo / Redo -->
            <div class="flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] p-0.5 shrink-0">
              <button
                type="button"
                (click)="undo()"
                [disabled]="!canUndo()"
                [attr.aria-label]="i18n.bi('Undo', 'আনডু')"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 disabled:opacity-30"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">undo</mat-icon>
              </button>
              <button
                type="button"
                (click)="redo()"
                [disabled]="!canRedo()"
                [attr.aria-label]="i18n.bi('Redo', 'রিডু')"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 disabled:opacity-30"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">redo</mat-icon>
              </button>
            </div>

            <!-- Mobile Compact Page Selector -->
            <select
              [value]="activePreviewPage()"
              (change)="onMobilePageSelect($event)"
              aria-label="Preview Page"
              class="h-8 max-w-[116px] rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#171B26] px-2 text-[11px] font-bold text-slate-800 dark:text-slate-100 focus:border-[#F37700] focus:outline-none truncate"
            >
              @for (pg of previewPages; track pg.id) {
                <option [value]="pg.id">{{ i18n.bi(pg.label, pg.labelBn) }}</option>
              }
            </select>
          } @else {
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-sm font-extrabold tracking-tight truncate">
                {{ config().templateName || 'Sentrix Commerce' }}
              </span>
              <span class="hidden sm:inline-flex items-center rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                {{ i18n.bi('Active', 'চালু') }}
              </span>
              <span class="hidden md:inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                @if (saveStatus() === 'saving') {
                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5 animate-spin text-[#F37700]">sync</mat-icon>
                  <span>{{ i18n.bi('Saving draft...', 'ড্রাফট সেভ হচ্ছে...') }}</span>
                } @else if (saveStatus() === 'saved') {
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-emerald-500">check</mat-icon>
                  <span>{{ i18n.bi('All changes saved', 'সব পরিবর্তন সংরক্ষিত') }}</span>
                } @else {
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-amber-500">edit_note</mat-icon>
                  <span>{{ i18n.bi('Editing draft', 'ড্রাফট এডিট চলছে') }}</span>
                }
              </span>
            </div>
          }
        </div>

        <!-- Center (Desktop Only): 5-Page Preview Switcher + Device Switcher + Zoom + Dark Preview -->
        @if (!isMobileEditor()) {
          <div class="hidden xl:flex items-center gap-2">
            <div class="flex items-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-0.5 text-[11px] font-semibold">
              @for (pg of previewPages; track pg.id) {
                <button
                  type="button"
                  (click)="switchPreviewPage(pg.id)"
                  class="rounded-lg px-2.5 py-1 transition-all whitespace-nowrap"
                  [class]="activePreviewPage() === pg.id ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'"
                >
                  {{ i18n.bi(pg.label, pg.labelBn) }}
                </button>
              }
            </div>

            <div class="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-0.5">
              <button
                type="button"
                (click)="viewport.set('desktop')"
                [title]="i18n.bi('Desktop View', 'ডেস্কটপ ভিউ')"
                class="flex h-7 w-8 items-center justify-center rounded-lg transition-colors"
                [class]="viewport() === 'desktop' ? 'bg-[#F37700] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4">desktop_windows</mat-icon>
              </button>
              <button
                type="button"
                (click)="viewport.set('tablet')"
                [title]="i18n.bi('Tablet (768px)', 'ট্যাবলেট')"
                class="flex h-7 w-8 items-center justify-center rounded-lg transition-colors"
                [class]="viewport() === 'tablet' ? 'bg-[#F37700] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4">tablet_mac</mat-icon>
              </button>
              <button
                type="button"
                (click)="viewport.set('mobile')"
                [title]="i18n.bi('Mobile (375px)', 'মোবাইল')"
                class="flex h-7 w-8 items-center justify-center rounded-lg transition-colors"
                [class]="viewport() === 'mobile' ? 'bg-[#F37700] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4">smartphone</mat-icon>
              </button>

              <span class="mx-0.5 h-4 w-px bg-slate-200 dark:bg-white/10"></span>

              <select
                [value]="zoom()"
                (change)="onZoomChange($event)"
                aria-label="Canvas Zoom"
                class="rounded-lg bg-transparent px-2 py-1 text-[11px] font-bold focus:outline-none cursor-pointer"
              >
                @for (z of zoomLevels; track z) {
                  <option [value]="z" class="bg-white dark:bg-[#151821]">{{ z }}%</option>
                }
              </select>

              <span class="mx-0.5 h-4 w-px bg-slate-200 dark:bg-white/10"></span>

              <button
                type="button"
                (click)="togglePreviewDarkMode()"
                [title]="previewDarkMode() ? i18n.bi('Preview in Light Mode', 'লাইট মোড প্রিভিউ') : i18n.bi('Preview in Dark Mode', 'ডার্ক মোড প্রিভিউ')"
                class="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors"
                [class]="previewDarkMode() ? 'bg-slate-800 text-amber-300' : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300'"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">{{ previewDarkMode() ? 'dark_mode' : 'light_mode' }}</mat-icon>
                <span>{{ previewDarkMode() ? 'Dark' : 'Light' }}</span>
              </button>

              <span class="mx-0.5 h-4 w-px bg-slate-200 dark:bg-white/10"></span>

              <button
                type="button"
                (click)="previewLangOverride.set(!previewLangIsBn())"
                [title]="i18n.bi('Toggle Preview Language (EN / বাংলা)', 'প্রিভিউ ভাষা পরিবর্তন করুন (EN / বাংলা)')"
                class="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors"
                [class]="previewLangIsBn() ? 'bg-[#F37700]/15 text-[#F37700]' : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300'"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">translate</mat-icon>
                <span>{{ previewLangIsBn() ? 'বাংলা' : 'EN' }}</span>
              </button>
            </div>
          </div>
        }

        <!-- Right: Actions -->
        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          @if (isMobileEditor()) {
            <!-- Mobile Light/Dark Preview Toggle -->
            <button
              type="button"
              (click)="togglePreviewDarkMode()"
              [attr.aria-label]="previewDarkMode() ? 'Light preview' : 'Dark preview'"
              class="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04]"
              [class]="previewDarkMode() ? 'text-amber-400' : 'text-slate-600 dark:text-slate-300'"
            >
              <mat-icon class="!text-[17px] !w-4 !h-4">{{ previewDarkMode() ? 'dark_mode' : 'light_mode' }}</mat-icon>
            </button>

            <!-- Mobile More Menu (Preview Live Store, Discard, Viewport Switch on Tablet) -->
            <div class="relative">
              <button
                type="button"
                (click)="mobileMoreMenuOpen.set(!mobileMoreMenuOpen())"
                [attr.aria-label]="i18n.bi('More actions', 'আরও অপশন')"
                class="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">more_vert</mat-icon>
              </button>

              @if (mobileMoreMenuOpen()) {
                <button
                  type="button"
                  aria-label="Close menu"
                  (click)="mobileMoreMenuOpen.set(false)"
                  class="fixed inset-0 z-40"
                ></button>
                <div class="absolute right-0 top-10 z-50 w-48 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171B26] p-1.5 shadow-xl space-y-0.5 text-xs">
                  @if (windowWidth() >= 640) {
                    <div class="flex items-center justify-between gap-1 px-2 py-1.5 border-b border-slate-100 dark:border-white/10 mb-1">
                      <button type="button" (click)="viewport.set('mobile'); mobileMoreMenuOpen.set(false)" class="flex-1 rounded-lg py-1 text-center font-bold" [class]="viewport() === 'mobile' ? 'bg-[#F37700] text-white' : 'text-slate-500'">Mobile</button>
                      <button type="button" (click)="viewport.set('tablet'); mobileMoreMenuOpen.set(false)" class="flex-1 rounded-lg py-1 text-center font-bold" [class]="viewport() === 'tablet' ? 'bg-[#F37700] text-white' : 'text-slate-500'">Tablet</button>
                    </div>
                  }
                  <button
                    type="button"
                    (click)="previewLangOverride.set(!previewLangIsBn()); mobileMoreMenuOpen.set(false)"
                    class="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    <span class="flex items-center gap-2">
                      <mat-icon class="!text-[16px] !w-4 !h-4 text-[#F37700]">translate</mat-icon>
                      <span>{{ i18n.bi('Preview Language', 'প্রিভিউ ভাষা') }}</span>
                    </span>
                    <span class="rounded-md bg-[#F37700]/12 px-1.5 py-0.5 text-[10px] font-extrabold text-[#F37700]">
                      {{ previewLangIsBn() ? 'বাংলা' : 'EN' }}
                    </span>
                  </button>
                  @if (tenant(); as t) {
                    <a
                      [href]="'/store/' + t.slug + '?preview=theme_builder'"
                      target="_blank"
                      rel="noopener noreferrer"
                      (click)="mobileMoreMenuOpen.set(false)"
                      class="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <mat-icon class="!text-[16px] !w-4 !h-4">open_in_new</mat-icon>
                      <span>{{ i18n.bi('Preview Live Store', 'লাইভ স্টোর দেখুন') }}</span>
                    </a>
                  }
                  <button
                    type="button"
                    (click)="mobileMoreMenuOpen.set(false); discardRequested.emit()"
                    class="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">restore</mat-icon>
                    <span>{{ i18n.bi('Discard Draft', 'ড্রাফট বাতিল করুন') }}</span>
                  </button>
                </div>
              }
            </div>

            <!-- Mobile Publish Button -->
            <button
              type="button"
              [disabled]="publishing()"
              (click)="publishRequested.emit()"
              class="inline-flex h-8 items-center gap-1 rounded-xl bg-[#F37700] px-3 text-xs font-bold text-white shadow-xs hover:bg-[#dc6b00] disabled:opacity-60"
            >
              @if (publishing()) {
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 animate-spin">sync</mat-icon>
              } @else {
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">publish</mat-icon>
              }
              <span>{{ i18n.bi('Publish', 'পাবলিশ') }}</span>
            </button>
          } @else {
            <!-- Desktop Undo / Redo Pill -->
            <div class="flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] p-0.5">
              <button
                type="button"
                (click)="undo()"
                [disabled]="!canUndo()"
                [title]="i18n.bi('Undo (Ctrl+Z)', 'আনডু (Ctrl+Z)')"
                [attr.aria-label]="i18n.bi('Undo', 'আনডু')"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 transition-colors hover:bg-white dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-35 disabled:pointer-events-none"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4">undo</mat-icon>
              </button>
              <button
                type="button"
                (click)="redo()"
                [disabled]="!canRedo()"
                [title]="i18n.bi('Redo (Ctrl+Y)', 'রিডু (Ctrl+Y)')"
                [attr.aria-label]="i18n.bi('Redo', 'রিডু')"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 transition-colors hover:bg-white dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-35 disabled:pointer-events-none"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4">redo</mat-icon>
              </button>
            </div>

            @if (tenant(); as t) {
              <a
                [href]="'/store/' + t.slug + '?preview=theme_builder'"
                target="_blank"
                rel="noopener noreferrer"
                class="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/10"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">open_in_new</mat-icon>
                <span>{{ i18n.bi('Preview store', 'প্রিভিউ') }}</span>
              </a>
            }

            <button
              type="button"
              (click)="discardRequested.emit()"
              class="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              {{ i18n.bi('Discard', 'বাতিল') }}
            </button>

            <button
              type="button"
              [disabled]="publishing()"
              (click)="publishRequested.emit()"
              class="inline-flex items-center gap-1.5 rounded-xl bg-[#F37700] px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#dc6b00] disabled:opacity-60"
            >
              @if (publishing()) {
                <mat-icon class="!text-[15px] !w-4 !h-4 animate-spin">sync</mat-icon>
                <span>{{ i18n.bi('Publishing...', 'পাবলিশ হচ্ছে...') }}</span>
              } @else {
                <span>{{ i18n.bi('Publish', 'পাবলিশ করুন') }}</span>
              }
            </button>
          }
        </div>
      </header>

      <!-- Mid-Size Desktop Sub-bar (1024px - 1279px only, never on mobile!) -->
      @if (!isMobileEditor()) {
        <div class="flex xl:hidden items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#11141C] px-3 py-1.5 overflow-x-auto shrink-0">
          <div class="flex items-center gap-1 text-[11px] font-semibold shrink-0">
            @for (pg of previewPages; track pg.id) {
              <button
                type="button"
                (click)="switchPreviewPage(pg.id)"
                class="rounded-lg px-2 py-1 whitespace-nowrap"
                [class]="activePreviewPage() === pg.id ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-500'"
              >
                {{ i18n.bi(pg.label, pg.labelBn) }}
              </button>
            }
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" (click)="viewport.set('desktop')" class="p-1 rounded" [class]="viewport() === 'desktop' ? 'bg-[#F37700] text-white' : 'text-slate-500'">
              <mat-icon class="!text-[16px] !w-4 !h-4">desktop_windows</mat-icon>
            </button>
            <button type="button" (click)="viewport.set('tablet')" class="p-1 rounded" [class]="viewport() === 'tablet' ? 'bg-[#F37700] text-white' : 'text-slate-500'">
              <mat-icon class="!text-[16px] !w-4 !h-4">tablet_mac</mat-icon>
            </button>
            <button type="button" (click)="viewport.set('mobile')" class="p-1 rounded" [class]="viewport() === 'mobile' ? 'bg-[#F37700] text-white' : 'text-slate-500'">
              <mat-icon class="!text-[16px] !w-4 !h-4">smartphone</mat-icon>
            </button>
            <button type="button" (click)="togglePreviewDarkMode()" class="p-1 rounded text-slate-600 dark:text-amber-300">
              <mat-icon class="!text-[16px] !w-4 !h-4">{{ previewDarkMode() ? 'dark_mode' : 'light_mode' }}</mat-icon>
            </button>
          </div>
        </div>
      }

      <!-- ==================== WORKSPACE: DESKTOP 3-PANE / MOBILE FULL-CANVAS + BOTTOM SHEETS ==================== -->
      <div class="relative flex flex-1 min-h-0 overflow-hidden">
        <!-- PANE 1: LEFT SECTIONS SIDEBAR (DESKTOP ONLY!) -->
        @if (!isMobileEditor()) {
          <aside class="flex w-[256px] xl:w-[264px] shrink-0 flex-col border-r border-slate-200 dark:border-white/10 bg-white dark:bg-[#11141C] select-none">
          <!-- Search Sections -->
          <div class="p-3 border-b border-slate-100 dark:border-white/[0.06]">
            <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1.5 focus-within:border-[#F37700]">
              <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-400">search</mat-icon>
              <input
                type="search"
                [value]="sectionSearch()"
                (input)="sectionSearch.set(readVal($event))"
                [placeholder]="i18n.bi('Search sections...', 'সেকশন খুঁজুন...')"
                class="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
          </div>

          <!-- Sections List (Clean Active vs Hidden Grouping — Zero Duplication!) -->
          <div class="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
            <!-- GROUP 1: ACTIVE ON PAGE (Visible sections in render order) -->
            <div class="space-y-1">
              <div class="flex items-center justify-between px-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                <span class="inline-flex items-center gap-1.5">
                  <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                  <span>{{ i18n.bi('ACTIVE ON PAGE', 'সক্রিয় সেকশন') }}</span>
                </span>
                <span class="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {{ activeHomeSections().length }}
                </span>
              </div>
              <p class="px-2 pb-1 text-[10px] text-slate-400 leading-snug">
                {{ i18n.bi('Drag ⋮⋮ to reorder or click any section on canvas.', '⋮⋮ ধরে সাজান অথবা ক্যানভাসে ক্লিক করে এডিট করুন।') }}
              </p>
              @for (sec of activeHomeSections(); track sec.id) {
                @let selected = selectedSection() === sec.id;
                @let reorderable = isReorderableSection(sec.id);
                @let isDropTarget = dragOverSectionId() === sec.id && draggedSectionId() !== sec.id;
                @let devMode = sectionDeviceVisibility(sec.id);
                @let mutedOnCurrentViewport = (devMode === 'desktop_only' && effectivePreviewViewport() === 'mobile') || (devMode === 'mobile_only' && effectivePreviewViewport() !== 'mobile');
                <div
                  class="group flex items-center justify-between gap-1 rounded-xl px-1.5 py-1.5 transition-all"
                  [attr.draggable]="reorderable ? 'true' : null"
                  (dragstart)="reorderable && onSectionDragStart(sec.id, $event)"
                  (dragover)="reorderable && onSectionDragOver(sec.id, $event)"
                  (dragleave)="onSectionDragLeave(sec.id)"
                  (drop)="reorderable && onSectionDrop(sec.id, $event)"
                  (dragend)="onSectionDragEnd()"
                  [class]="
                    (selected
                      ? 'bg-[#F37700]/12 text-[#F37700]'
                      : 'hover:bg-slate-100 dark:hover:bg-white/[0.05] text-slate-700 dark:text-slate-200') +
                    (isDropTarget ? ' ring-2 ring-[#F37700] bg-[#F37700]/10' : '') +
                    (draggedSectionId() === sec.id ? ' opacity-45' : mutedOnCurrentViewport && !selected ? ' opacity-60' : '')
                  "
                >
                  @if (reorderable) {
                    <span
                      class="flex h-5 w-4 shrink-0 cursor-grab items-center justify-center text-slate-300 group-hover:text-slate-500 dark:text-slate-600 dark:group-hover:text-slate-300 active:cursor-grabbing"
                      [title]="i18n.bi('Drag to reorder', 'ড্র্যাগ করে সাজান')"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">drag_indicator</mat-icon>
                    </span>
                  } @else {
                    <span class="w-1 shrink-0"></span>
                  }

                  <button
                    type="button"
                    (click)="selectSection(sec.id)"
                    class="flex flex-1 items-center gap-1.5 min-w-0 text-left text-xs font-semibold"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0">{{ sec.icon }}</mat-icon>
                    <span class="truncate">{{ i18n.bi(sec.title, sec.titleBn) }}</span>
                    @if (devMode === 'desktop_only') {
                      <span
                        [title]="i18n.bi('Desktop Only', 'শুধু ডেস্কটপ')"
                        class="inline-flex shrink-0 items-center gap-0.5 rounded bg-sky-500/12 px-1 py-0.5 text-[9px] font-extrabold text-sky-700 dark:text-sky-300"
                      >
                        <mat-icon class="!text-[11px] !w-2.5 !h-2.5">desktop_windows</mat-icon>
                      </span>
                    } @else if (devMode === 'mobile_only') {
                      <span
                        [title]="i18n.bi('Mobile Only', 'শুধু মোবাইল')"
                        class="inline-flex shrink-0 items-center gap-0.5 rounded bg-violet-500/12 px-1 py-0.5 text-[9px] font-extrabold text-violet-700 dark:text-violet-300"
                      >
                        <mat-icon class="!text-[11px] !w-2.5 !h-2.5">smartphone</mat-icon>
                      </span>
                    }
                  </button>

                  <div class="flex items-center gap-0.5 shrink-0">
                    @if (reorderable) {
                      <button
                        type="button"
                        (click)="moveReorderableSection(sec.id, -1, $event)"
                        [title]="i18n.bi('Move up', 'উপরে নিন')"
                        class="hidden group-hover:flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                      >
                        <mat-icon class="!text-[13px] !w-3.5 !h-3.5">keyboard_arrow_up</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="moveReorderableSection(sec.id, 1, $event)"
                        [title]="i18n.bi('Move down', 'নিচে নিন')"
                        class="hidden group-hover:flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                      >
                        <mat-icon class="!text-[13px] !w-3.5 !h-3.5">keyboard_arrow_down</mat-icon>
                      </button>
                    }

                    @if (sec.hasVisibilityToggle) {
                      <button
                        type="button"
                        (click)="quickToggleSectionVisibility(sec.id)"
                        [title]="i18n.bi('Hide section', 'লুকান')"
                        class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-rose-500"
                      >
                        <mat-icon class="!text-[15px] !w-4 !h-4">visibility</mat-icon>
                      </button>
                    } @else {
                      <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-400 shrink-0">chevron_right</mat-icon>
                    }
                  </div>
                </div>
              }
            </div>

            <!-- GROUP 2: HIDDEN / OPTIONAL SECTIONS (Cleanly separated with 1-click + Show!) -->
            @if (filteredHiddenHomeSections().length > 0) {
              <div class="space-y-1.5 rounded-2xl border border-dashed border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.02] p-2">
                <div class="flex items-center justify-between px-1.5 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                    <span>{{ i18n.bi('HIDDEN SECTIONS', 'লুকানো সেকশন') }}</span>
                  </span>
                  <span class="tabular-nums">{{ filteredHiddenHomeSections().length }}</span>
                </div>
                @for (sec of filteredHiddenHomeSections(); track sec.id) {
                  @let selected = selectedSection() === sec.id;
                  <div
                    class="flex items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 transition-colors"
                    [class]="selected ? 'bg-[#F37700]/12 text-[#F37700]' : 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-white/[0.05]'"
                  >
                    <button
                      type="button"
                      (click)="selectSection(sec.id)"
                      class="flex flex-1 items-center gap-2 text-[11.5px] font-semibold min-w-0 text-left"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4 shrink-0 opacity-75">{{ sec.icon }}</mat-icon>
                      <span class="truncate">{{ i18n.bi(sec.title, sec.titleBn) }}</span>
                    </button>
                    <button
                      type="button"
                      (click)="quickToggleSectionVisibility(sec.id)"
                      [title]="i18n.bi('Show section on page', 'পেজে দেখান')"
                      class="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500 hover:text-white transition-colors"
                    >
                      <mat-icon class="!text-[12px] !w-3 !h-3">add</mat-icon>
                      <span>{{ i18n.bi('Show', 'চালু') }}</span>
                    </button>
                  </div>
                }
              </div>
            }

            <!-- GROUP 3: THEME SETTINGS (4) -->
            <div class="space-y-1 border-t border-slate-100 dark:border-white/10 pt-3">
              <div class="flex items-center justify-between px-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                <span>{{ i18n.bi('THEME SETTINGS', 'থিম সেটিংস') }}</span>
                <span class="tabular-nums">{{ themeSettingSections().length }}</span>
              </div>
              @for (sec of themeSettingSections(); track sec.id) {
                @let selected = selectedSection() === sec.id;
                <button
                  type="button"
                  (click)="selectSection(sec.id)"
                  class="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-2 text-left text-xs font-semibold transition-colors"
                  [class]="selected ? 'bg-[#F37700]/12 text-[#F37700]' : 'hover:bg-slate-100 dark:hover:bg-white/[0.05] text-slate-700 dark:text-slate-200'"
                >
                  <span class="flex items-center gap-2.5 min-w-0">
                    <mat-icon class="!text-[17px] !w-[18px] !h-[18px] shrink-0">{{ sec.icon }}</mat-icon>
                    <span class="truncate">{{ i18n.bi(sec.title, sec.titleBn) }}</span>
                  </span>
                  <mat-icon class="!text-[15px] !w-4 !h-4 opacity-55 shrink-0">chevron_right</mat-icon>
                </button>
              }
            </div>
          </div>
          </aside>
        }

        <!-- PANE 2: CENTER INSTANT LIVE STOREFRONT CANVAS (FULL-WIDTH ON MOBILE, PHONE/TABLET/DESKTOP FRAME ON DESKTOP) -->
        <main
          #canvasScroller
          class="relative flex-1 min-w-0 overflow-auto bg-[#E2E8F0] dark:bg-[#080A0F]"
          [class]="isMobileEditor() ? (windowWidth() < 640 ? 'p-0 pb-[74px]' : 'p-3 pb-[84px]') : 'p-3 sm:p-4'"
        >
          <div class="mx-auto flex justify-center">
            <div
              class="relative origin-top transition-all duration-200 overflow-hidden bg-white dark:bg-[#0B0D13]"
              [class]="
                isMobileEditor() && windowWidth() < 640
                  ? 'w-full min-h-[calc(100vh-126px)]'
                  : (viewport() === 'desktop'
                    ? 'w-full rounded-xl border border-slate-300/90 dark:border-white/10 shadow-xl'
                    : 'rounded-[32px] border-[7px] border-slate-800 dark:border-slate-700 shadow-xl')
              "
              [style.max-width]="
                isMobileEditor() && windowWidth() < 640
                  ? '100%'
                  : (viewport() === 'desktop' ? '100%' : (viewport() === 'tablet' ? '768px' : '390px'))
              "
              [style.width]="
                isMobileEditor() && windowWidth() < 640
                  ? '100%'
                  : (viewport() === 'desktop' ? '100%' : (viewport() === 'tablet' ? '768px' : '390px'))
              "
              [style.height]="
                isMobileEditor() && windowWidth() < 640
                  ? 'auto'
                  : (viewport() === 'desktop' ? 'auto' : 'calc(100vh - 108px)')
              "
              [style.zoom]="isMobileEditor() ? '100%' : zoomScaleCss()"
              [style.font-family]="previewFontStack()"
              [style.transform]="'translateZ(0)'"
            >
              <div [class]="(isMobileEditor() && windowWidth() < 640) || viewport() === 'desktop' ? 'w-full' : 'h-full w-full overflow-y-auto overflow-x-hidden'">
                <app-sentrix-commerce-storefront
                  [tenant]="tenant()"
                  [storeSlug]="tenant()?.slug || 'sentrix-commerce'"
                  [builderConfig]="config()"
                  [previewMode]="true"
                  [previewViewport]="isMobileEditor() && windowWidth() < 640 ? 'mobile' : viewport()"
                  [externalPage]="activePreviewPage()"
                  [externalSelectedSection]="selectedSection()"
                  [externalDarkMode]="previewDarkMode() ? 'dark' : 'light'"
                  [categories]="previewCategories()"
                  [products]="previewProducts()"
                  [offers]="[]"
                  [reviews]="[]"
                  [productRatings]="{}"
                  [isBn]="previewLangIsBn()"
                  [cart]="previewCart()"
                  [cartCount]="previewCartCount()"
                  [cartSubtotal]="previewCartSubtotal()"
                  [deliveryCharge]="60"
                  [discountAmount]="0"
                  [grandTotal]="previewCartSubtotal() + 60"
                  [appliedOffer]="null"
                  [checkoutForm]="previewCheckoutForm"
                  [liveFraudResult]="null"
                  [codRestricted]="false"
                  [shieldBlockReason]="null"
                  [submittingOrder]="false"
                  [lastSubmittedOrder]="null"
                  (toggleLanguage)="previewLangOverride.set(!previewLangIsBn())"
                  (addProductToCart)="addPreviewCartItem($event)"
                  (updateCartQty)="updatePreviewCartQty($event)"
                  (sectionSelected)="onCanvasSectionClicked($event)"
                  (sectionQuickAction)="onCanvasQuickAction($event)"
                />
              </div>
            </div>
          </div>
        </main>

        <!-- PANE 3: RIGHT INSPECTOR PANEL (DESKTOP ONLY!) -->
        @if (!isMobileEditor() && selectedSection(); as activeId) {
          <div class="w-[330px] xl:w-[356px] shrink-0 h-full overflow-hidden">
            <app-theme-inspector-panel
              [sectionId]="activeId"
              [config]="config()"
              [storeName]="tenant()?.name || 'Sentrix Commerce'"
              [storePhone]="tenant()?.chatWidgetConfig?.whatsappNumber || '+880 1700-000000'"
              [categories]="previewCategories()"
              [products]="previewProducts()"
              [activeViewport]="effectivePreviewViewport()"
              [storeFontEn]="storeFontEn()"
              [storeFontBn]="storeFontBn()"
              [enFonts]="enFonts()"
              [bnFonts]="bnFonts()"
              [savingFonts]="savingFonts()"
              (configChange)="onInspectorConfigChange($event)"
              (viewportRequested)="viewport.set($event)"
              (fontsChange)="fontsChange.emit($event)"
              (saveFontsRequested)="saveFontsRequested.emit()"
              (addCustomFontRequested)="addCustomFontRequested.emit($event)"
              (closed)="selectedSection.set(null)"
            />
          </div>
        }

        <!-- ==================== MOBILE BOTTOM EDITOR DOCK (< 1024px) ==================== -->
        @if (isMobileEditor()) {
          <nav
            aria-label="Mobile Theme Editor Controls"
            class="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/90 dark:border-white/10 bg-white/95 dark:bg-[#11141C]/95 backdrop-blur-md px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
          >
            <div class="mx-auto grid max-w-lg grid-cols-3 gap-2">
              <!-- 1. Sections Sheet -->
              <button
                type="button"
                (click)="toggleMobileSheet('sections')"
                class="flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-2 text-xs font-bold transition-all"
                [class]="
                  mobileSheet() === 'sections'
                    ? 'border-[#F37700] bg-[#F37700]/12 text-[#F37700]'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200'
                "
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">layers</mat-icon>
                <span class="truncate">{{ i18n.bi('Sections', 'সেকশন') }}</span>
              </button>

              <!-- 2. Edit Active Section (Primary Orange Accent) -->
              <button
                type="button"
                (click)="openMobileInspector()"
                class="flex items-center justify-center gap-1.5 rounded-2xl py-2.5 px-2.5 text-xs font-extrabold text-white shadow-sm transition-all"
                [class]="
                  mobileSheet() === 'inspector'
                    ? 'bg-slate-900 dark:bg-white dark:text-slate-900'
                    : 'bg-[#F37700] hover:bg-[#dc6b00]'
                "
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">tune</mat-icon>
                <span class="truncate">{{ activeSectionShortLabel() }}</span>
              </button>

              <!-- 3. Style & Fonts Sheet -->
              <button
                type="button"
                (click)="toggleMobileSheet('theme')"
                class="flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-2 text-xs font-bold transition-all"
                [class]="
                  mobileSheet() === 'theme'
                    ? 'border-[#F37700] bg-[#F37700]/12 text-[#F37700]'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200'
                "
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">palette</mat-icon>
                <span class="truncate">{{ i18n.bi('Style', 'স্টাইল') }}</span>
              </button>
            </div>
          </nav>

          <!-- ==================== MOBILE SLIDE-UP BOTTOM SHEETS ==================== -->
          @if (mobileSheet() !== 'none') {
            <!-- Tap-above Backdrop (subtle on half-height inspector so user can still watch live preview!) -->
            <button
              type="button"
              aria-label="Close editor sheet"
              (click)="closeMobileSheet()"
              class="fixed inset-0 z-40 transition-opacity"
              [class]="mobileSheet() === 'inspector' && !mobileSheetExpanded() ? 'bg-black/20' : 'bg-black/45 backdrop-blur-[1px]'"
            ></button>

            <section
              class="fixed left-0 right-0 bottom-0 z-50 mx-auto flex w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] border-t border-slate-200 dark:border-white/15 bg-white dark:bg-[#11141C] shadow-[0_-12px_40px_rgba(0,0,0,0.22)] transition-all duration-200"
              [style.height]="
                mobileSheet() === 'theme'
                  ? 'auto'
                  : (mobileSheetExpanded() ? '88vh' : '56vh')
              "
              [style.max-height]="'88vh'"
            >
              <!-- Drag Handle + Sheet Controls Bar -->
              <div class="flex shrink-0 items-center justify-between border-b border-slate-100 dark:border-white/[0.06] px-4 py-2 bg-slate-50/70 dark:bg-white/[0.02]">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="h-1 w-8 rounded-full bg-slate-300 dark:bg-white/25 shrink-0"></span>
                  <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                    @if (mobileSheet() === 'sections') {
                      {{ i18n.bi('Page Sections & Order', 'পেজ সেকশন ও ক্রম') }}
                    } @else if (mobileSheet() === 'theme') {
                      {{ i18n.bi('Brand Style, Colours & Fonts', 'ব্র্যান্ড স্টাইল, কালার ও ফন্ট') }}
                    } @else {
                      {{ i18n.bi('Live Inspector · Watch Preview Above', 'লাইভ এডিটর · উপরে প্রিভিউ দেখুন') }}
                    }
                  </span>
                </div>

                <div class="flex items-center gap-1 shrink-0">
                  @if (mobileSheet() !== 'theme') {
                    <button
                      type="button"
                      (click)="mobileSheetExpanded.set(!mobileSheetExpanded())"
                      [attr.aria-label]="mobileSheetExpanded() ? 'Half height' : 'Full height'"
                      class="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4">{{ mobileSheetExpanded() ? 'close_fullscreen' : 'open_in_full' }}</mat-icon>
                      <span>{{ mobileSheetExpanded() ? i18n.bi('Half', 'অর্ধেক') : i18n.bi('Full', 'বড়') }}</span>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="closeMobileSheet()"
                    aria-label="Close panel"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">keyboard_arrow_down</mat-icon>
                  </button>
                </div>
              </div>

              <!-- SHEET 1: SECTIONS LIST (WITH SEARCH, VISIBILITY & UP/DOWN REORDER) -->
              @if (mobileSheet() === 'sections') {
                <div class="flex flex-1 min-h-0 flex-col">
                  <div class="p-3 border-b border-slate-100 dark:border-white/[0.06] shrink-0">
                    <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-3 py-2 focus-within:border-[#F37700]">
                      <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-400">search</mat-icon>
                      <input
                        type="search"
                        [value]="sectionSearch()"
                        (input)="sectionSearch.set(readVal($event))"
                        [placeholder]="i18n.bi('Search sections...', 'সেকশন খুঁজুন...')"
                        class="w-full bg-transparent text-xs focus:outline-none"
                      />
                    </div>
                  </div>

                  <div class="flex-1 overflow-y-auto px-3 py-2.5 space-y-3 pb-6">
                    <!-- Mobile Group 1: Active Sections -->
                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        <span class="inline-flex items-center gap-1.5">
                          <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                          <span>{{ i18n.bi('Active on Page', 'সক্রিয় সেকশন') }}</span>
                        </span>
                        <span class="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {{ activeHomeSections().length }}
                        </span>
                      </div>

                      @for (sec of activeHomeSections(); track sec.id) {
                        @let selected = selectedSection() === sec.id;
                        @let reorderable = isReorderableSection(sec.id);
                        @let devMode = sectionDeviceVisibility(sec.id);
                        <div
                          class="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors"
                          [class]="
                            selected
                              ? 'border-[#F37700]/50 bg-[#F37700]/10 text-[#F37700]'
                              : 'border-slate-200/70 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] text-slate-800 dark:text-slate-100'
                          "
                        >
                          <button
                            type="button"
                            (click)="selectSectionAndInspectOnMobile(sec.id)"
                            class="flex flex-1 items-center gap-2.5 min-w-0 text-left"
                          >
                            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-white/[0.06]">
                              <mat-icon class="!text-[17px] !w-4 !h-4">{{ sec.icon }}</mat-icon>
                            </span>
                            <span class="min-w-0">
                              <span class="flex items-center gap-1.5">
                                <span class="text-xs font-bold truncate">{{ i18n.bi(sec.title, sec.titleBn) }}</span>
                                @if (devMode === 'desktop_only') {
                                  <span class="inline-flex shrink-0 items-center gap-0.5 rounded bg-sky-500/12 px-1.5 py-0.5 text-[9px] font-extrabold text-sky-700 dark:text-sky-300">
                                    <mat-icon class="!text-[11px] !w-2.5 !h-2.5">desktop_windows</mat-icon>
                                    <span>{{ i18n.bi('Desktop', 'ডেস্কটপ') }}</span>
                                  </span>
                                } @else if (devMode === 'mobile_only') {
                                  <span class="inline-flex shrink-0 items-center gap-0.5 rounded bg-violet-500/12 px-1.5 py-0.5 text-[9px] font-extrabold text-violet-700 dark:text-violet-300">
                                    <mat-icon class="!text-[11px] !w-2.5 !h-2.5">smartphone</mat-icon>
                                    <span>{{ i18n.bi('Mobile', 'মোবাইল') }}</span>
                                  </span>
                                }
                              </span>
                              <span class="block text-[10px] text-slate-400 truncate">{{ i18n.bi(sec.subtitle, sec.subtitleBn) }}</span>
                            </span>
                          </button>

                          <div class="flex items-center gap-1 shrink-0">
                            @if (reorderable) {
                              <button
                                type="button"
                                (click)="moveReorderableSection(sec.id, -1, $event)"
                                [attr.aria-label]="i18n.bi('Move up', 'উপরে নিন')"
                                class="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200/80 dark:border-white/10 text-slate-500 active:bg-slate-100"
                              >
                                <mat-icon class="!text-[16px] !w-4 !h-4">keyboard_arrow_up</mat-icon>
                              </button>
                              <button
                                type="button"
                                (click)="moveReorderableSection(sec.id, 1, $event)"
                                [attr.aria-label]="i18n.bi('Move down', 'নিচে নিন')"
                                class="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200/80 dark:border-white/10 text-slate-500 active:bg-slate-100"
                              >
                                <mat-icon class="!text-[16px] !w-4 !h-4">keyboard_arrow_down</mat-icon>
                              </button>
                            }
                            @if (sec.hasVisibilityToggle) {
                              <button
                                type="button"
                                (click)="quickToggleSectionVisibility(sec.id)"
                                [attr.aria-label]="i18n.bi('Hide section', 'লুকান')"
                                class="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              >
                                <mat-icon class="!text-[16px] !w-4 !h-4">visibility</mat-icon>
                              </button>
                            }
                          </div>
                        </div>
                      }
                    </div>

                    <!-- Mobile Group 2: Hidden Sections -->
                    @if (filteredHiddenHomeSections().length > 0) {
                      <div class="space-y-1.5 rounded-2xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.02] p-2.5">
                        <div class="flex items-center justify-between px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          <span class="inline-flex items-center gap-1.5">
                            <span class="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                            <span>{{ i18n.bi('Hidden Sections', 'লুকানো সেকশন') }}</span>
                          </span>
                          <span class="tabular-nums">{{ filteredHiddenHomeSections().length }}</span>
                        </div>
                        @for (sec of filteredHiddenHomeSections(); track sec.id) {
                          <div class="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#141821] border border-slate-200/60 dark:border-white/[0.07] px-2.5 py-2">
                            <button
                              type="button"
                              (click)="selectSectionAndInspectOnMobile(sec.id)"
                              class="flex flex-1 items-center gap-2 min-w-0 text-left text-slate-500 dark:text-slate-400"
                            >
                              <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0">{{ sec.icon }}</mat-icon>
                              <span class="text-xs font-semibold truncate">{{ i18n.bi(sec.title, sec.titleBn) }}</span>
                            </button>
                            <button
                              type="button"
                              (click)="quickToggleSectionVisibility(sec.id)"
                              class="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">add</mat-icon>
                              <span>{{ i18n.bi('Show', 'চালু') }}</span>
                            </button>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- SHEET 2: STYLE & FONTS QUICK PICKER -->
              @if (mobileSheet() === 'theme') {
                <div class="grid grid-cols-2 gap-2.5 p-4 pb-6">
                  @for (sec of themeSettingSections(); track sec.id) {
                    <button
                      type="button"
                      (click)="selectSectionAndInspectOnMobile(sec.id)"
                      class="flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition-colors"
                      [class]="
                        selectedSection() === sec.id
                          ? 'border-[#F37700] bg-[#F37700]/10'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] hover:border-slate-300'
                      "
                    >
                      <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-white dark:bg-[#171B26] text-[#F37700] shadow-xs">
                        <mat-icon class="!text-[19px] !w-5 !h-5">{{ sec.icon }}</mat-icon>
                      </span>
                      <div>
                        <p class="text-xs font-extrabold text-slate-900 dark:text-white">{{ i18n.bi(sec.title, sec.titleBn) }}</p>
                        <p class="mt-0.5 text-[10px] leading-snug text-slate-500 dark:text-slate-400 line-clamp-2">
                          {{ i18n.bi(sec.subtitle, sec.subtitleBn) }}
                        </p>
                      </div>
                    </button>
                  }
                </div>
              }

              <!-- SHEET 3: LIVE INSPECTOR PANEL -->
              @if (mobileSheet() === 'inspector') {
                <div class="flex-1 min-h-0 overflow-hidden">
                  <app-theme-inspector-panel
                    [sectionId]="selectedSection() || 'hero'"
                    [config]="config()"
                    [storeName]="tenant()?.name || 'Sentrix Commerce'"
                    [storePhone]="tenant()?.chatWidgetConfig?.whatsappNumber || '+880 1700-000000'"
                    [categories]="previewCategories()"
                    [products]="previewProducts()"
                    [compactMobile]="true"
                    [activeViewport]="effectivePreviewViewport()"
                    [storeFontEn]="storeFontEn()"
                    [storeFontBn]="storeFontBn()"
                    [enFonts]="enFonts()"
                    [bnFonts]="bnFonts()"
                    [savingFonts]="savingFonts()"
                    (configChange)="onInspectorConfigChange($event)"
                    (viewportRequested)="viewport.set($event)"
                    (fontsChange)="fontsChange.emit($event)"
                    (saveFontsRequested)="saveFontsRequested.emit()"
                    (addCustomFontRequested)="addCustomFontRequested.emit($event)"
                    (closed)="closeMobileSheet()"
                  />
                </div>
              }
            </section>
          }
        }
      </div>
    </div>
  `,
})
export class ThemeCustomizerShell implements OnInit {
  readonly i18n = inject(AdminI18nService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly formBuilder = inject(FormBuilder);

  readonly tenant = input<Tenant | null>(null);
  readonly config = input.required<ThemeBuilderConfig>();
  readonly categories = input<StoreCategory[]>([]);
  readonly products = input<StoreProduct[]>([]);
  readonly saveStatus = input<'idle' | 'saving' | 'saved'>('saved');
  readonly publishing = input<boolean>(false);

  readonly storeFontEn = input<string>('Plus Jakarta Sans');
  readonly storeFontBn = input<string>('Hind Siliguri');
  readonly enFonts = input<{ id: string; familyName: string; language: 'EN' | 'BN' }[]>([]);
  readonly bnFonts = input<{ id: string; familyName: string; language: 'EN' | 'BN' }[]>([]);
  readonly savingFonts = input<boolean>(false);

  readonly configChange = output<ThemeBuilderConfig>();
  readonly publishRequested = output<void>();
  readonly discardRequested = output<void>();
  readonly closeRequested = output<void>();
  readonly fontsChange = output<{ en: string; bn: string }>();
  readonly saveFontsRequested = output<void>();
  readonly addCustomFontRequested = output<{ familyName: string; language: 'EN' | 'BN'; fontUrl: string }>();

  private readonly canvasScroller = viewChild<ElementRef<HTMLElement>>('canvasScroller');

  readonly windowWidth = signal<number>(1280);
  readonly isMobileEditor = computed<boolean>(() => this.windowWidth() < 1024);
  readonly mobileSheet = signal<'none' | 'sections' | 'inspector' | 'theme'>('none');
  readonly mobileSheetExpanded = signal<boolean>(false);
  readonly mobileMoreMenuOpen = signal<boolean>(false);

  readonly selectedSection = signal<BuilderSectionId | null>('hero');
  readonly sectionSearch = signal('');
  readonly viewport = signal<ViewportMode>('desktop');
  readonly effectivePreviewViewport = computed<ViewportMode>(() =>
    this.isMobileEditor() && this.windowWidth() < 640 ? 'mobile' : this.viewport(),
  );
  readonly zoom = signal<ZoomLevel>(100);
  readonly activePreviewPage = signal<StorefrontPageView>('home');
  readonly previewDarkMode = signal<boolean>(false);
  readonly previewLangOverride = signal<boolean | null>(null);
  readonly previewCart = signal<SentrixCartLine[]>([]);

  readonly previewFontStack = computed(
    () => `"${this.storeFontEn()}", "${this.storeFontBn()}", "Noto Sans Bengali", sans-serif`,
  );

  readonly activeSectionShortLabel = computed(() => {
    const id = this.selectedSection() ?? 'hero';
    const meta = BUILDER_SECTIONS_META.find((m) => m.id === id);
    if (!meta) return this.i18n.bi('Edit', 'এডিট');
    return this.i18n.bi(meta.title, meta.titleBn);
  });

  // Undo / Redo history stacks (max 40 snapshots)
  private readonly undoStack = signal<ThemeBuilderConfig[]>([]);
  private readonly redoStack = signal<ThemeBuilderConfig[]>([]);
  readonly canUndo = computed(() => this.undoStack().length > 0);
  readonly canRedo = computed(() => this.redoStack().length > 0);

  // Drag & Drop state for reordering homepage body sections
  readonly draggedSectionId = signal<HomeReorderableSectionId | null>(null);
  readonly dragOverSectionId = signal<HomeReorderableSectionId | null>(null);
  private readonly reorderableSet = new Set<string>(DEFAULT_HOME_SECTION_ORDER);

  readonly previewCheckoutForm = this.formBuilder.nonNullable.group({
    customerName: ['Tanvir Ahmed'],
    customerPhone: ['01711223344'],
    customerAddress: ['House 14, Road 6, Dhanmondi, Dhaka'],
    note: [''],
    deliveryZone: ['INSIDE_DHAKA' as 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA'],
    paymentMethod: ['COD' as PaymentMethod],
  });

  readonly zoomLevels: ZoomLevel[] = [50, 75, 100, 125, 150];
  readonly previewPages: { id: StorefrontPageView; label: string; labelBn: string }[] = [
    { id: 'home', label: 'Home', labelBn: 'হোম' },
    { id: 'catalog', label: 'Category', labelBn: 'ক্যাটাগরি' },
    { id: 'product', label: 'Product', labelBn: 'প্রোডাক্ট' },
    { id: 'checkout', label: 'Checkout', labelBn: 'চেকআউট' },
    { id: 'confirmed', label: 'Confirmed', labelBn: 'কনফার্মড' },
  ];

  // Use live store products/categories when present, or rich demo showcase data when store is fresh!
  readonly previewCategories = computed<StoreCategory[]>(() => {
    const live = this.categories();
    return live.length > 0 ? live : PREVIEW_FALLBACK_CATEGORIES;
  });

  readonly previewProducts = computed<StoreProduct[]>(() => {
    const live = this.products();
    return live.length > 0 ? live : PREVIEW_FALLBACK_PRODUCTS;
  });

  readonly previewLangIsBn = computed<boolean>(() => {
    const ov = this.previewLangOverride();
    if (ov !== null) return ov;
    return this.config().themeSettings.storeSettings.defaultLanguage === 'BN';
  });

  readonly previewCartCount = computed(() =>
    this.previewCart().reduce((sum, l) => sum + l.qty, 0),
  );

  readonly previewCartSubtotal = computed(() =>
    this.previewCart().reduce((sum, l) => sum + l.unitPrice * l.qty, 0),
  );

  readonly currentSectionOrder = computed<HomeReorderableSectionId[]>(() => {
    const raw = this.config().sectionOrder;
    if (!raw || raw.length === 0) return [...DEFAULT_HOME_SECTION_ORDER];
    const valid = raw.filter((id): id is HomeReorderableSectionId => this.reorderableSet.has(id));
    for (const d of DEFAULT_HOME_SECTION_ORDER) {
      if (!valid.includes(d)) valid.push(d);
    }
    return valid;
  });

  readonly homePageSections = computed<BuilderSectionMeta[]>(() => {
    const q = this.sectionSearch().trim().toLowerCase();
    const metaMap = new Map(BUILDER_SECTIONS_META.map((m) => [m.id, m]));
    const pinnedTop: BuilderSectionId[] = ['announcementBar', 'header', 'newsTicker'];
    const pinnedBottom: BuilderSectionId[] = ['sectionHeadings', 'footer'];
    const orderedIds: BuilderSectionId[] = [
      ...pinnedTop,
      ...this.currentSectionOrder(),
      ...pinnedBottom,
    ];
    return orderedIds
      .map((id) => metaMap.get(id))
      .filter((s): s is BuilderSectionMeta => Boolean(s))
      .filter(
        (s) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          s.titleBn.toLowerCase().includes(q),
      );
  });

  readonly activeHomeSections = computed<BuilderSectionMeta[]>(() =>
    this.homePageSections().filter((s) => !s.hasVisibilityToggle || this.isSectionVisible(s.id)),
  );

  readonly hiddenHomeSections = computed<BuilderSectionMeta[]>(() =>
    BUILDER_SECTIONS_META.filter(
      (s) => s.group === 'HOME_PAGE' && s.hasVisibilityToggle && !this.isSectionVisible(s.id),
    ),
  );

  readonly filteredHiddenHomeSections = computed<BuilderSectionMeta[]>(() => {
    const q = this.sectionSearch().trim().toLowerCase();
    return this.hiddenHomeSections().filter(
      (s) => !q || s.title.toLowerCase().includes(q) || s.titleBn.toLowerCase().includes(q),
    );
  });

  readonly themeSettingSections = computed<BuilderSectionMeta[]>(() => {
    const q = this.sectionSearch().trim().toLowerCase();
    return BUILDER_SECTIONS_META.filter(
      (s) =>
        s.group === 'THEME_SETTINGS' &&
        (!q || s.title.toLowerCase().includes(q) || s.titleBn.toLowerCase().includes(q)),
    );
  });

  readonly zoomScaleCss = computed(() => `${this.zoom()}%`);

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      const w = window.innerWidth;
      this.windowWidth.set(w);
      if (w < 768) {
        this.viewport.set('mobile');
      } else if (w < 1024) {
        this.viewport.set('tablet');
      }
    }
    this.previewDarkMode.set(this.config().themeSettings.storeSettings.defaultThemeMode === 'dark');
    const firstProd = this.previewProducts()[0];
    if (firstProd && this.previewCart().length === 0) {
      this.previewCart.set([
        {
          key: firstProd.id,
          product: firstProd,
          unitPrice: firstProd.salePrice,
          qty: 1,
        },
      ]);
    }
  }

  onWindowResize(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const w = window.innerWidth;
    this.windowWidth.set(w);
    if (w >= 1024 && this.mobileSheet() !== 'none') {
      this.mobileSheet.set('none');
    }
  }

  readVal(ev: Event): string {
    return (ev.target as HTMLInputElement)?.value ?? '';
  }

  onZoomChange(ev: Event): void {
    const val = Number((ev.target as HTMLSelectElement)?.value || 100) as ZoomLevel;
    this.zoom.set(val);
  }

  onMobilePageSelect(ev: Event): void {
    const page = ((ev.target as HTMLSelectElement)?.value || 'home') as StorefrontPageView;
    this.switchPreviewPage(page);
  }

  toggleMobileSheet(sheet: 'sections' | 'theme'): void {
    this.mobileMoreMenuOpen.set(false);
    if (this.mobileSheet() === sheet) {
      this.mobileSheet.set('none');
    } else {
      this.mobileSheetExpanded.set(false);
      this.mobileSheet.set(sheet);
    }
  }

  openMobileInspector(): void {
    this.mobileMoreMenuOpen.set(false);
    if (!this.selectedSection()) {
      this.selectedSection.set('hero');
    }
    if (this.mobileSheet() === 'inspector') {
      this.mobileSheet.set('none');
    } else {
      this.mobileSheetExpanded.set(false);
      this.mobileSheet.set('inspector');
    }
  }

  closeMobileSheet(): void {
    this.mobileSheet.set('none');
    this.mobileSheetExpanded.set(false);
  }

  selectSectionAndInspectOnMobile(id: BuilderSectionId): void {
    this.selectSection(id);
    this.mobileSheetExpanded.set(false);
    this.mobileSheet.set('inspector');
  }

  selectSection(id: BuilderSectionId): void {
    this.selectedSection.set(id);
    if (id !== 'footer' && id !== 'colours' && id !== 'layout' && id !== 'socialWidget' && id !== 'storeSettings' && this.activePreviewPage() !== 'home') {
      this.activePreviewPage.set('home');
    }
    this.scrollCanvasToSection(id);
  }

  onCanvasSectionClicked(id: BuilderSectionId): void {
    this.selectedSection.set(id);
    if (this.isMobileEditor()) {
      this.mobileSheetExpanded.set(false);
      this.mobileSheet.set('inspector');
    }
  }

  onCanvasQuickAction(ev: { sectionId: BuilderSectionId; action: CanvasSectionQuickAction }): void {
    if (ev.action === 'hide') {
      this.quickToggleSectionVisibility(ev.sectionId);
      return;
    }
    const dir: -1 | 1 = ev.action === 'move_up' ? -1 : 1;
    if (!this.isReorderableSection(ev.sectionId)) return;
    const order = [...this.currentSectionOrder()];
    const idx = order.indexOf(ev.sectionId as HomeReorderableSectionId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= order.length) return;
    const tmp = order[idx];
    order[idx] = order[targetIdx];
    order[targetIdx] = tmp;
    const next = structuredClone(this.config());
    next.sectionOrder = order;
    this.commitConfigChange(next);
    this.scrollCanvasToSection(ev.sectionId);
  }

  switchPreviewPage(page: StorefrontPageView): void {
    this.activePreviewPage.set(page);
    if (isPlatformBrowser(this.platformId)) {
      this.canvasScroller()?.nativeElement?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  togglePreviewDarkMode(): void {
    this.previewDarkMode.update((v) => !v);
  }

  private commitConfigChange(next: ThemeBuilderConfig): void {
    const prevSnapshot = structuredClone(this.config());
    this.undoStack.update((stack) => {
      const updated = [...stack, prevSnapshot];
      return updated.length > 40 ? updated.slice(updated.length - 40) : updated;
    });
    this.redoStack.set([]);
    this.configChange.emit(next);
  }

  undo(): void {
    const stack = this.undoStack();
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    const currentSnapshot = structuredClone(this.config());
    this.undoStack.set(stack.slice(0, -1));
    this.redoStack.update((r) => [...r, currentSnapshot]);
    this.configChange.emit(prev);
  }

  redo(): void {
    const stack = this.redoStack();
    if (stack.length === 0) return;
    const next = stack[stack.length - 1];
    const currentSnapshot = structuredClone(this.config());
    this.redoStack.set(stack.slice(0, -1));
    this.undoStack.update((u) => [...u, currentSnapshot]);
    this.configChange.emit(next);
  }

  onWindowKeydown(ev: KeyboardEvent): void {
    const mod = ev.ctrlKey || ev.metaKey;
    if (!mod) return;
    const target = ev.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    const key = ev.key.toLowerCase();
    if (key === 'z' && !ev.shiftKey) {
      if (this.canUndo()) {
        ev.preventDefault();
        this.undo();
      }
    } else if (key === 'y' || (key === 'z' && ev.shiftKey)) {
      if (this.canRedo()) {
        ev.preventDefault();
        this.redo();
      }
    }
  }

  isReorderableSection(id: BuilderSectionId): boolean {
    return this.reorderableSet.has(id);
  }

  onSectionDragStart(id: BuilderSectionId, ev: DragEvent): void {
    if (!this.isReorderableSection(id)) return;
    this.draggedSectionId.set(id as HomeReorderableSectionId);
    if (ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', id);
    }
  }

  onSectionDragOver(id: BuilderSectionId, ev: DragEvent): void {
    if (!this.isReorderableSection(id)) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
    this.dragOverSectionId.set(id as HomeReorderableSectionId);
  }

  onSectionDragLeave(id: BuilderSectionId): void {
    if (this.dragOverSectionId() === id) {
      this.dragOverSectionId.set(null);
    }
  }

  onSectionDrop(targetId: BuilderSectionId, ev: DragEvent): void {
    ev.preventDefault();
    const sourceId = this.draggedSectionId();
    this.draggedSectionId.set(null);
    this.dragOverSectionId.set(null);
    if (!sourceId || !this.isReorderableSection(targetId) || sourceId === targetId) return;

    const order = [...this.currentSectionOrder()];
    const fromIdx = order.indexOf(sourceId);
    const toIdx = order.indexOf(targetId as HomeReorderableSectionId);
    if (fromIdx < 0 || toIdx < 0) return;

    order.splice(fromIdx, 1);
    order.splice(toIdx, 0, sourceId);

    const next = structuredClone(this.config());
    next.sectionOrder = order;
    this.commitConfigChange(next);
  }

  onSectionDragEnd(): void {
    this.draggedSectionId.set(null);
    this.dragOverSectionId.set(null);
  }

  moveReorderableSection(id: BuilderSectionId, dir: -1 | 1, ev: Event): void {
    ev.stopPropagation();
    if (!this.isReorderableSection(id)) return;
    const order = [...this.currentSectionOrder()];
    const idx = order.indexOf(id as HomeReorderableSectionId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= order.length) return;
    const tmp = order[idx];
    order[idx] = order[targetIdx];
    order[targetIdx] = tmp;
    const next = structuredClone(this.config());
    next.sectionOrder = order;
    this.commitConfigChange(next);
  }

  onInspectorConfigChange(next: ThemeBuilderConfig): void {
    this.commitConfigChange(next);
  }

  addPreviewCartItem(product: StoreProduct): void {
    this.previewCart.update((lines) => {
      const idx = lines.findIndex((l) => l.key === product.id);
      if (idx >= 0) {
        return lines.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...lines, { key: product.id, product, unitPrice: product.salePrice, qty: 1 }];
    });
  }

  updatePreviewCartQty(ev: { key: string; delta: number }): void {
    this.previewCart.update((lines) =>
      lines
        .map((l) => (l.key === ev.key ? { ...l, qty: l.qty + ev.delta } : l))
        .filter((l) => l.qty > 0),
    );
  }

  sectionDeviceVisibility(id: BuilderSectionId): DeviceVisibility {
    return getSectionDeviceVisibility(this.config(), id);
  }

  isSectionVisible(id: BuilderSectionId): boolean {
    const s = this.config().sections;
    switch (id) {
      case 'announcementBar': return s.announcementBar.visible;
      case 'header': return s.header.visible;
      case 'hero': return s.hero.visible;
      case 'newsTicker': return s.newsTicker.visible;
      case 'categories': return s.categories.visible;
      case 'shopByCategory': return s.shopByCategory.visible;
      case 'featuredProducts': return s.featuredProducts.visible;
      case 'newArrivals': return s.newArrivals.visible;
      case 'sale': return s.sale.visible;
      case 'flashSale': return s.flashSale.visible;
      case 'dealOfTheDay': return s.dealOfTheDay.visible;
      case 'trustBadges': return s.trustBadges.visible;
      case 'promoBanner': return s.promoBanner.visible;
      case 'footer': return s.footer.visible;
      default: return true;
    }
  }

  quickToggleSectionVisibility(id: BuilderSectionId): void {
    const next = structuredClone(this.config());
    const s = next.sections;
    switch (id) {
      case 'announcementBar': s.announcementBar.visible = !s.announcementBar.visible; break;
      case 'header': s.header.visible = !s.header.visible; break;
      case 'hero': s.hero.visible = !s.hero.visible; break;
      case 'newsTicker': s.newsTicker.visible = !s.newsTicker.visible; break;
      case 'categories': s.categories.visible = !s.categories.visible; break;
      case 'shopByCategory': s.shopByCategory.visible = !s.shopByCategory.visible; break;
      case 'featuredProducts': s.featuredProducts.visible = !s.featuredProducts.visible; break;
      case 'newArrivals': s.newArrivals.visible = !s.newArrivals.visible; break;
      case 'sale': s.sale.visible = !s.sale.visible; break;
      case 'flashSale': s.flashSale.visible = !s.flashSale.visible; break;
      case 'dealOfTheDay': s.dealOfTheDay.visible = !s.dealOfTheDay.visible; break;
      case 'trustBadges': s.trustBadges.visible = !s.trustBadges.visible; break;
      case 'promoBanner': s.promoBanner.visible = !s.promoBanner.visible; break;
      case 'footer': s.footer.visible = !s.footer.visible; break;
      default: return;
    }
    this.commitConfigChange(next);
  }

  private scrollCanvasToSection(sectionId: BuilderSectionId): void {
    if (!isPlatformBrowser(this.platformId)) return;
    setTimeout(() => {
      const container = this.canvasScroller()?.nativeElement;
      if (!container) return;
      const target = container.querySelector<HTMLElement>(`[data-builder-section="${sectionId}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  }
}
