import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  BillingCycleMonths,
  CyclePricingSummary,
  PackageThemeKey,
  SubscriptionPackage,
  computeCyclePricing,
  resolvePackageButtonStyle,
  resolvePackageVisual,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../services/tenant-admin.service';

interface BillingFeatureRow {
  key: string;
  label: string;
  included: boolean;
}

interface BillingPackageCardModel {
  pkg: SubscriptionPackage;
  icon: string;
  nameBn: string;
  themeKey: PackageThemeKey;
  isActivePlan: boolean;
  pricing: CyclePricingSummary;
  features: BillingFeatureRow[];
  includedCount: number;
  totalCount: number;
  slot: 'left' | 'center' | 'right';
}

const FALLBACK_PACKAGES: SubscriptionPackage[] = [
  {
    id: 'starter',
    name: 'Starter Store',
    nameBn: 'নবযাত্রা প্যাক',
    icon: 'rocket_launch',
    audience: 'For early-stage F-commerce & boutique sellers',
    monthlyPriceBdt: 499,
    yearlyPriceBdt: 4990,
    productLimit: 100,
    monthlyOrderLimit: 500,
    staffLimit: 2,
    featureKeys: ['delivery_charge', 'order_settings', 'product_settings', 'currency_country', 'invoice_customizer', 'chat_manage'],
    sortOrder: 1,
    active: true,
  },
  {
    id: 'growth',
    name: 'Growth Commerce',
    nameBn: 'সমৃদ্ধি প্যাক',
    icon: 'workspace_premium',
    audience: 'For scaling D2C brands running Meta Ads & Courier',
    monthlyPriceBdt: 1299,
    yearlyPriceBdt: 12990,
    productLimit: 1500,
    monthlyOrderLimit: 5000,
    staffLimit: 6,
    featureKeys: [
      'delivery_charge', 'order_settings', 'product_settings', 'currency_country',
      'invoice_customizer', 'chat_manage', 'live_fraud_checker', 'fraud_ip_blocker',
      'courier_sync', 'payment_gateways', 'advance_payment', 'sms_gateway',
      'meta_pixel_isolate', 'facebook_catalog', 'manage_offers', 'product_reviews',
      'landing_page_builder', 'custom_fonts',
    ],
    isPopular: true,
    sortOrder: 2,
    active: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise OS',
    nameBn: 'দিগন্ত প্যাক',
    icon: 'diamond',
    audience: 'For high-volume brands with custom domains & ERP',
    monthlyPriceBdt: 2999,
    yearlyPriceBdt: 29990,
    productLimit: 25000,
    monthlyOrderLimit: 100000,
    staffLimit: 10,
    featureKeys: [
      'delivery_charge', 'order_settings', 'product_settings', 'currency_country',
      'invoice_customizer', 'chat_manage', 'live_fraud_checker', 'fraud_ip_blocker',
      'courier_sync', 'payment_gateways', 'advance_payment', 'sms_gateway',
      'meta_pixel_isolate', 'facebook_catalog', 'manage_offers', 'product_reviews',
      'landing_page_builder', 'custom_fonts', 'custom_domain', 'plug_play_themes',
      'tiktok_pixel', 'gtm_datalayer', 'social_login', 'google_console',
      'accounts_erp_v2', 'staff_management_office',
    ],
    sortOrder: 3,
    active: true,
  },
];

@Component({
  selector: 'app-admin-billing-page',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'handleEscape()',
  },
  template: `
    <div class="space-y-3 sm:space-y-3.5 pb-6">
      <!-- TOP ACTIVE PLAN, REMAINING VALIDITY & RENEWAL BAR -->
      <section
        aria-label="Active subscription summary"
        class="billing-top-bar rounded-2xl px-3 py-2.5 sm:px-4 sm:py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-4"
      >
        <!-- Left (Row 1 on Mobile): Active Package Custom Solid/Gradient Pill -->
        <div class="flex items-center justify-center lg:justify-start">
          <div
            class="custom-curved-btn pkg-custom-pill !min-h-[42px] !px-4 !py-1.5 pointer-events-none select-none"
            [style.background]="activeButtonStyle().backgroundCss"
            [style.border]="activeButtonStyle().borderCss"
            [style.border-radius]="activeButtonStyle().borderRadiusCss"
          >
            <app-btn-bubbles [effect]="activeButtonStyle().localEffectAttr" />
            <span class="btn-content !gap-2.5">
              <span class="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-white/18 shrink-0">
                <span class="pkg-icon-float">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-white">{{ activePlanMeta().icon }}</mat-icon>
                </span>
              </span>
              <span class="flex flex-col text-left leading-tight">
                <span class="text-[13px] sm:text-sm font-extrabold tracking-tight text-white">
                  {{ i18n.bi(activePackageDisplayEn(), activePackageDisplayBn()) }}
                </span>
                <span class="text-[10px] font-medium text-white/85">
                  {{ activeStatusLabel() }}
                </span>
              </span>
            </span>
          </div>
        </div>

        <!-- Middle + Right (Single Horizontal Line on Mobile & Desktop): Validity Left + Renewal Balance + Renew Now -->
        <div class="flex items-center justify-between lg:justify-end gap-2 sm:gap-3.5 w-full lg:w-auto">
          <!-- Days Remaining / Grace / Expired Status Box -->
          <div
            [class]="
              'flex items-center gap-1.5 sm:gap-2 rounded-xl border px-2 sm:px-3 py-1.5 min-w-0 ' +
              (lifecycle().isLocked
                ? 'border-red-300/90 dark:border-red-400/35 bg-red-50/90 dark:bg-red-500/12 text-red-800 dark:text-red-300'
                : lifecycle().inGracePeriod
                  ? 'border-amber-300/90 dark:border-amber-400/35 bg-amber-50/90 dark:bg-amber-500/12 text-amber-900 dark:text-amber-300'
                  : 'border-emerald-200/90 dark:border-emerald-400/30 bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-300')
            "
          >
            <mat-icon class="!text-[16px] sm:!text-[18px] !w-4 !h-4 sm:!w-[18px] sm:!h-[18px] shrink-0">
              {{ lifecycle().isLocked ? 'lock_clock' : lifecycle().inGracePeriod ? 'warning_amber' : 'schedule' }}
            </mat-icon>
            <div class="leading-tight min-w-0">
              <p class="text-[8.5px] sm:text-[9.5px] font-semibold uppercase tracking-wider opacity-80 truncate">
                @if (lifecycle().isLocked) {
                  {{ i18n.bi('Status', 'স্ট্যাটাস') }}
                } @else if (lifecycle().inGracePeriod) {
                  {{ i18n.bi('Grace Left', 'গ্রেস বাকি') }}
                } @else {
                  {{ i18n.bi('Validity Left', 'মেয়াদ বাকি') }}
                }
              </p>
              <p class="font-mono text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap">
                @if (lifecycle().isLocked) {
                  {{ i18n.bi('Expired', 'মেয়াদ শেষ') }}
                } @else if (lifecycle().inGracePeriod) {
                  {{ lifecycle().graceDaysLeft }} {{ i18n.bi('Days Grace', 'দিন গ্রেস') }}
                } @else {
                  {{ lifecycle().daysLeft }} {{ i18n.bi('Days Left', 'দিন বাকি') }}
                }
              </p>
            </div>
          </div>

          <span class="hidden sm:block h-7 w-px bg-slate-200 dark:bg-white/12 shrink-0" aria-hidden="true"></span>

          <!-- Compact Renewal Balance + Renew Now Cluster -->
          <div class="flex items-center gap-2 sm:gap-3 shrink-0">
            <div class="flex items-center gap-1.5 sm:gap-2">
              <span class="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-amber-300 shrink-0">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">account_balance_wallet</mat-icon>
              </span>
              <div class="leading-tight text-right sm:text-left">
                <p class="text-[9px] sm:text-[10.5px] font-medium text-slate-500 dark:text-neutral-400 whitespace-nowrap">
                  <span class="sm:hidden">{{ selectedCycleShortLabel() }}</span>
                  <span class="hidden sm:inline">{{ i18n.bi('Renewal Balance', 'রিনিউ ব্যালেন্স') }} ({{ selectedCycleShortLabel() }})</span>
                </p>
                <p class="font-mono text-xs sm:text-base font-extrabold tracking-tight text-slate-950 dark:text-white tabular-nums whitespace-nowrap">
                  ৳{{ activeRenewalPricing().totalBdt | number }}
                </p>
              </div>
            </div>

            <!-- Renew Now Pill Button -->
            <button
              type="button"
              (click)="openPaymentModal(activePackageRecord())"
              class="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-full border-2 border-indigo-500/85 dark:border-orange-400/75 bg-white/95 dark:bg-orange-500/15 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-indigo-700 dark:text-orange-300 shadow-xs hover:bg-indigo-600 hover:text-white hover:border-indigo-600 dark:hover:bg-orange-500 dark:hover:text-white transition-all whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[14px] sm:!text-[16px] !w-3.5 !h-3.5 sm:!w-4 sm:!h-4">autorenew</mat-icon>
              <span>{{ i18n.bi('Renew Now', 'রিনিউ করুন') }}</span>
            </button>
          </div>
        </div>
      </section>

      <!-- SECTION HEADING + SINGLE-ROW BILLING CYCLE SELECTOR -->
      <section aria-label="Choose your package" class="space-y-2.5">
        <div class="flex items-center justify-center gap-3">
          <span class="h-px w-10 sm:w-20 bg-gradient-to-r from-transparent to-slate-300 dark:to-white/25" aria-hidden="true"></span>
          <h1 class="text-base sm:text-xl font-extrabold tracking-tight text-slate-950 dark:text-white text-center">
            {{ i18n.bi('Choose Your Package', 'আপনার প্যাকেজ নির্বাচন করুন') }}
          </h1>
          <span class="h-px w-10 sm:w-20 bg-gradient-to-l from-transparent to-slate-300 dark:to-white/25" aria-hidden="true"></span>
        </div>

        <!-- Billing Cycle Pills — Guaranteed 1 Single Row on Mobile & Desktop -->
        <div class="flex justify-center">
          <div class="grid grid-cols-4 gap-1.5 sm:inline-flex sm:flex-nowrap sm:items-center sm:justify-center sm:gap-2.5 w-full sm:w-auto">
            @for (cycle of cycles; track cycle.months) {
              <button
                type="button"
                (click)="selectCycle(cycle.months)"
                [class]="
                  'inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl sm:rounded-full px-1.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ' +
                  (selectedCycle() === cycle.months
                    ? 'bg-blue-100/95 dark:bg-orange-500/25 text-blue-700 dark:text-orange-200 ring-2 ring-blue-500/45 dark:ring-orange-400/50 shadow-sm'
                    : 'bg-slate-100/90 dark:bg-white/[0.07] text-slate-700 dark:text-neutral-300 border border-slate-200/80 dark:border-white/10 hover:bg-white dark:hover:bg-white/[0.13]')
                "
              >
                <span class="inline-flex items-center gap-1">
                  @if (selectedCycle() === cycle.months) {
                    <mat-icon class="hidden sm:inline-flex !text-[15px] !w-[15px] !h-[15px] text-blue-600 dark:text-orange-300">check_circle</mat-icon>
                  }
                  <span>{{ i18n.bi(cycle.labelEn, cycle.labelBn) }}</span>
                </span>
                @if (cycle.badge) {
                  <span class="rounded-full bg-emerald-500/15 dark:bg-emerald-400/20 px-1.5 py-0.2 font-mono text-[9px] sm:text-[10px] font-bold text-emerald-700 dark:text-emerald-300 leading-tight">
                    {{ cycle.badge }}
                  </span>
                }
              </button>
            }
          </div>
        </div>

        <!-- Previewing Other Package Indicator (Desktop 1-click return to Active Plan) -->
        @if (isInspectingNonActive()) {
          <div class="hidden lg:flex items-center justify-center">
            <button
              type="button"
              (click)="resetFocusToActive()"
              class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-white/10 px-3.5 py-1 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:text-orange-600 dark:hover:text-orange-300 shadow-xs transition-colors"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">undo</mat-icon>
              <span>{{ i18n.bi('Return Active Package to Center', 'বর্তমান প্যাকেজটি সামনে আনুন') }}</span>
            </button>
          </div>
        }

        <!-- 3-TIER INFINITE FOCUS FAN (Desktop >= 1024px) & CLEAN VERTICAL STACK (Mobile < 1024px) -->
        <div class="pkg-fan-stage grid grid-cols-1 gap-5 lg:grid-cols-1">
          @for (card of packageCards(); track card.pkg.id) {
            <article
              [class]="
                'pkg-fan-slot pkg-card-surface rounded-[24px] overflow-hidden flex flex-col ' +
                (card.slot === 'center'
                  ? 'pkg-fan-slot-center ring-2 ring-orange-400/35 dark:ring-orange-400/40'
                  : card.slot === 'left'
                    ? 'pkg-fan-slot-left'
                    : 'pkg-fan-slot-right')
              "
            >
              <!-- Angled Chevron Gradient Header -->
              <div [class]="'pkg-vheader pkg-vheader-' + card.themeKey + ' text-center'">
                <!-- Top Pill Button inside Header -->
                <div class="flex justify-center">
                  @if (card.slot !== 'center') {
                    <button
                      type="button"
                      (click)="focusPackage(card.pkg.id)"
                      class="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-white/25 hover:bg-white/38 border border-white/40 backdrop-blur-xs px-3.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm transition-all cursor-pointer"
                    >
                      <mat-icon class="!text-[13px] !w-3.5 !h-3.5">visibility</mat-icon>
                      <span>{{ card.isActivePlan ? i18n.bi('Active Package', 'বর্তমান প্যাকেজ') : i18n.bi('Inspect & Upgrade', 'আপগ্রেড করুন') }}</span>
                    </button>
                  }
                  <span
                    [class]="
                      (card.slot !== 'center' ? 'lg:hidden ' : '') +
                      'inline-flex items-center gap-1.5 rounded-full px-3.5 py-0.5 text-[11px] font-extrabold shadow-xs ' +
                      (card.isActivePlan
                        ? 'bg-slate-950/28 text-white border border-white/35 backdrop-blur-xs'
                        : 'bg-white/25 text-white border border-white/35 backdrop-blur-xs')
                    "
                  >
                    <mat-icon class="!text-[12px] !w-3 !h-3">{{ card.isActivePlan ? 'verified' : 'auto_awesome' }}</mat-icon>
                    <span>
                      {{ card.isActivePlan ? i18n.bi('Active Plan', 'আপনার বর্তমান প্যাকেজ') : i18n.bi('Upgrade Tier', 'আপগ্রেড করুন') }}
                    </span>
                  </span>
                </div>

                <!-- Package Icon + Title -->
                <div class="mt-2.5 flex items-center justify-center gap-2.5">
                  <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-black/22 border border-white/25 text-white shadow-inner shrink-0">
                    <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">{{ card.icon }}</mat-icon>
                  </span>
                  <div class="text-left">
                    <h2 class="text-xl sm:text-2xl font-black tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.22)] leading-tight">
                      {{ i18n.bi(card.pkg.name, card.nameBn) }}
                    </h2>
                    <p class="text-[11px] font-semibold text-white/90 leading-tight">
                      {{ i18n.bi(card.nameBn, card.pkg.name) }}
                    </p>
                  </div>
                </div>

                <div class="mx-auto my-2.5 h-px w-4/5 bg-white/30"></div>

                <!-- Dynamic Pricing Display -->
                <div class="flex items-baseline justify-center gap-1">
                  <span class="font-mono text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.22)] tabular-nums">
                    ৳{{ card.pricing.effectiveMonthlyBdt | number }}
                  </span>
                  <span class="text-xs sm:text-sm font-bold text-white/95">
                    {{ i18n.bi('/mo', '/মাস শুরু') }}
                  </span>
                </div>
                <p class="mt-1 font-mono text-[11px] font-semibold text-white/92 tabular-nums">
                  {{ selectedCycleShortLabel() }}: ৳{{ card.pricing.totalBdt | number }}
                  @if (card.pricing.savingsBdt > 0) {
                    <span class="ml-1 rounded-full bg-black/20 px-2 py-0.5 text-[10px]">
                      {{ i18n.bi('Save ৳', 'সাশ্রয় ৳') }}{{ card.pricing.savingsBdt | number }}
                    </span>
                  }
                </p>
              </div>

              <!-- Card Body: Complete Included (Green Check) & Excluded (Red Cross) Feature Matrix -->
              <div class="flex-1 flex flex-col justify-between px-5 pt-3 pb-5">
                <!-- Desktop Back-Card Focus Helper -->
                @if (card.slot !== 'center') {
                  <button
                    type="button"
                    (click)="focusPackage(card.pkg.id)"
                    class="hidden lg:flex mb-2.5 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/90 dark:bg-white/[0.06] px-3 py-2 text-xs font-bold text-slate-700 dark:text-neutral-200 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 transition-colors"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">open_in_full</mat-icon>
                    <span>{{ i18n.bi('Bring to Front & Compare', 'সামনে এনে বিস্তারিত দেখুন') }}</span>
                  </button>
                }

                <!-- Feature Count Summary -->
                <div class="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                  <span>{{ i18n.bi('Included Modules', 'অন্তর্ভুক্ত ফিচার') }}</span>
                  <span class="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {{ card.includedCount }} / {{ card.totalCount }}
                  </span>
                </div>

                <!-- Clean Unclipped Feature Rows (10 by default -> full matrix on expand) -->
                <ul class="space-y-2 text-[12.5px] sm:text-[13px]">
                  @for (feat of visibleFeaturesFor(card); track feat.key) {
                    <li
                      [class]="
                        'flex items-start gap-2.5 leading-snug ' +
                        (feat.included
                          ? 'text-slate-800 dark:text-neutral-100 font-medium'
                          : 'text-slate-400 dark:text-neutral-500 line-through decoration-red-400/50')
                      "
                    >
                      <mat-icon
                        [class]="
                          '!text-[16px] !w-4 !h-4 mt-0.5 shrink-0 ' +
                          (feat.included ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400/90')
                        "
                      >
                        {{ feat.included ? 'check_circle' : 'cancel' }}
                      </mat-icon>
                      <span class="min-w-0 break-words">{{ feat.label }}</span>
                    </li>
                  }
                </ul>

                <!-- Card Footer Actions -->
                <div class="mt-5 space-y-2.5">
                  <!-- Primary Package Selection / Renewal CTA -->
                  <button
                    type="button"
                    (click)="onCardPrimaryAction(card)"
                    [class]="
                      'w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-md transition-all hover:opacity-95 active:scale-[0.99] ' +
                      (card.themeKey === 'enterprise'
                        ? 'bg-gradient-to-r from-sky-600 to-teal-500'
                        : card.themeKey === 'growth'
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-500'
                          : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600')
                    "
                  >
                    <span>
                      @if (card.isActivePlan) {
                        {{ i18n.bi('Renew This Package', 'এই প্যাকেজটি রিনিউ করুন') }}
                      } @else {
                        {{ i18n.bi('Select This Package', 'এই প্যাকেজটি নির্বাচন করুন') }}
                      }
                    </span>
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">arrow_forward</mat-icon>
                  </button>

                  <!-- View All Features Expand/Collapse Pill -->
                  @if (card.features.length > initialVisibleCount) {
                    <div class="flex justify-center">
                      <button
                        type="button"
                        (click)="toggleExpandCard(card.pkg.id)"
                        class="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 dark:border-white/12 bg-slate-100/90 dark:bg-white/[0.06] px-4 py-1.5 text-[11.5px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-white/[0.12] transition-colors"
                      >
                        <mat-icon class="!text-[15px] !w-4 !h-4">
                          {{ isCardExpanded(card.pkg.id) ? 'visibility_off' : 'visibility' }}
                        </mat-icon>
                        @if (isCardExpanded(card.pkg.id)) {
                          <span>{{ i18n.bi('Show Less Features', 'সংক্ষিপ্ত করুন') }}</span>
                        } @else {
                          <span>
                            {{ i18n.bi('View All Features —', 'সব ফিচার দেখুন — আরও') }}
                            {{ card.features.length - initialVisibleCount }}
                            {{ i18n.bi('more', 'টি') }}
                          </span>
                        }
                      </button>
                    </div>
                  }
                </div>
              </div>
            </article>
          }
        </div>
      </section>

      <!-- BILLING & RENEWAL TRANSACTION HISTORY (Clearly separated below packages) -->
      <section
        aria-label="Billing history"
        class="mt-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] p-5 shadow-xs"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
          <div class="flex items-center gap-2.5">
            <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-300">
              <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">receipt_long</mat-icon>
            </span>
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Billing & Payment History', 'বিলিং ও পেমেন্ট ইতিহাস') }}
              </h2>
              <p class="text-[11.5px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Track package renewals, upgrades, and add-on unlock transactions.', 'প্যাকেজ রিনিউ, আপগ্রেড এবং ফিচার আনলক পেমেন্টের অবস্থা দেখুন।') }}
              </p>
            </div>
          </div>
        </div>

        @if (myRequests().length === 0) {
          <p class="py-6 text-center text-xs text-slate-500 dark:text-neutral-400">
            {{ i18n.bi('No billing transactions submitted yet.', 'এখনও কোনো বিলিং ট্রানজেকশন জমা দেওয়া হয়নি।') }}
          </p>
        } @else {
          <div class="mt-2 divide-y divide-slate-100 dark:divide-white/10 text-xs">
            @for (req of myRequests(); track req.id) {
              <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="font-bold text-slate-950 dark:text-white">{{ req.targetLabel || req.targetKey }}</p>
                    <span class="rounded-md bg-slate-100 dark:bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-neutral-300">
                      {{ req.requestType }}
                    </span>
                    @if (req.billingCycleMonths) {
                      <span class="rounded-md bg-blue-50 dark:bg-blue-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                        {{ req.billingCycleMonths }}m
                      </span>
                    }
                  </div>
                  <p class="mt-1 text-slate-500 dark:text-neutral-400">
                    {{ req.paymentMethod }} · TrxID: <span class="font-mono font-semibold text-slate-800 dark:text-neutral-200">{{ req.trxId }}</span>
                    @if (req.reviewNote) {
                      <span> · {{ req.reviewNote }}</span>
                    }
                  </p>
                </div>
                <div class="text-right shrink-0">
                  <p class="font-mono text-sm font-extrabold tabular-nums text-slate-950 dark:text-white">
                    ৳{{ req.amountBdt | number }}
                  </p>
                  <p
                    class="mt-0.5 font-mono text-[10.5px] font-bold"
                    [class]="
                      req.status === 'APPROVED'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : req.status === 'REJECTED'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                    "
                  >
                    {{ req.status }}
                  </p>
                </div>
              </div>
            }
          </div>
        }
      </section>

      <!-- PAYMENT & ACTIVATION MODAL -->
      @if (paymentModalPkg(); as targetPkg) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close payment modal"
            (click)="closePaymentModal(true)"
            class="fixed inset-0 bg-black/60 backdrop-blur-xs"
          ></button>
          <div
            role="dialog"
            aria-modal="true"
            class="relative z-10 w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] p-5 sm:p-6 shadow-2xl text-xs space-y-4"
          >
            <div class="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-3.5">
              <div class="flex items-center gap-3 min-w-0">
                <span
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                  [style.background]="resolveButtonStyle(targetPkg).backgroundCss"
                >
                  <mat-icon class="!text-[20px] !w-5 !h-5">{{ resolveVisual(targetPkg).icon }}</mat-icon>
                </span>
                <div class="min-w-0">
                  <h3 class="text-sm font-extrabold text-slate-950 dark:text-white truncate">
                    {{ i18n.bi(targetPkg.name, resolveVisual(targetPkg).nameBn) }}
                  </h3>
                  <p class="mt-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:text-orange-300 tabular-nums">
                    {{ selectedCycleShortLabel() }} · {{ i18n.bi('Payable:', 'মোট ফি:') }} ৳{{ modalPricing().totalBdt | number }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                (click)="closePaymentModal(true)"
                class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <!-- Billing Cycle Quick Toggle inside Modal -->
            <div class="grid grid-cols-4 gap-1.5">
              @for (cycle of cycles; track cycle.months) {
                <button
                  type="button"
                  (click)="selectCycle(cycle.months)"
                  [class]="
                    'rounded-xl border px-2 py-1.5 text-center font-bold text-[11px] transition-colors ' +
                    (selectedCycle() === cycle.months
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-orange-500/20 dark:border-orange-400 text-indigo-700 dark:text-orange-200'
                      : 'border-slate-200 dark:border-white/12 text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-white/5')
                  "
                >
                  {{ i18n.bi(cycle.labelEn, cycle.labelBn) }}
                </button>
              }
            </div>

            <!-- Payment Numbers Box -->
            <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.04] p-3.5 space-y-1 text-slate-700 dark:text-neutral-300">
              <p class="font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Send Payment To:', 'নিচের নম্বরে পেমেন্ট পাঠান:') }}
              </p>
              <p>
                bKash (Send Money):
                <span class="ml-1 font-mono font-bold text-indigo-700 dark:text-orange-300">
                  {{ saas.platformSettings()?.manualBkashNumber || '01700-000111' }}
                </span>
              </p>
              <p>
                Nagad (Send Money):
                <span class="ml-1 font-mono font-bold text-indigo-700 dark:text-orange-300">
                  {{ saas.platformSettings()?.manualNagadNumber || '01800-000222' }}
                </span>
              </p>
            </div>

            <form [formGroup]="paymentForm" (ngSubmit)="submitPackagePayment()" class="space-y-3">
              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('Payment Channel', 'পেমেন্ট মাধ্যম') }}</span>
                <select formControlName="paymentMethod" class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs">
                  <option value="BKASH_MANUAL">bKash Manual (TrxID Review)</option>
                  <option value="NAGAD_MANUAL">Nagad Manual (TrxID Review)</option>
                  <option value="BANK_TRANSFER">Bank / NPSB Transfer</option>
                  <option value="AUTO_GATEWAY">Auto Gateway Reference</option>
                </select>
              </label>

              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('Sender Phone Number', 'প্রেরকের মোবাইল নম্বর') }}</span>
                <input
                  formControlName="senderPhone"
                  placeholder="017XXXXXXXX"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-xs"
                />
              </label>

              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('Transaction ID (TrxID)', 'ট্রানজেকশন আইডি (TrxID)') }}</span>
                <input
                  formControlName="trxId"
                  placeholder="e.g. BKH8923X91"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono uppercase text-xs"
                />
              </label>

              <div class="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="closePaymentModal(true)"
                  class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2.5 font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
                >
                  {{ i18n.bi('Cancel', 'বাতিল') }}
                </button>
                <button
                  type="submit"
                  [disabled]="paymentForm.invalid || submitting()"
                  class="custom-curved-btn gradient-brand flex-1 min-h-[40px] text-xs disabled:opacity-50"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">payments</mat-icon>
                    <span>
                      {{
                        submitting()
                          ? i18n.bi('Submitting...', 'জমা হচ্ছে...')
                          : i18n.bi('Submit Payment (৳' + modalPricing().totalBdt + ')', 'পেমেন্ট জমা দিন (৳' + modalPricing().totalBdt + ')')
                      }}
                    </span>
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminBillingPage {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly initialVisibleCount = 10;

  readonly cycles: { months: BillingCycleMonths; labelEn: string; labelBn: string; badge?: string }[] = [
    { months: 1, labelEn: '1 Month', labelBn: '১ মাস' },
    { months: 3, labelEn: '3 Months', labelBn: '৩ মাস', badge: '-5%' },
    { months: 6, labelEn: '6 Months', labelBn: '৬ মাস', badge: '-10%' },
    { months: 12, labelEn: '1 Year', labelBn: '১ বছর', badge: 'BEST' },
  ];

  readonly selectedCycle = signal<BillingCycleMonths>(1);
  readonly focusedPackageId = signal<string | null>(null);
  readonly expandedCards = signal<Set<string>>(new Set());
  readonly paymentModalPkg = signal<SubscriptionPackage | null>(null);
  readonly submitting = signal(false);

  readonly paymentForm = this.fb.nonNullable.group({
    paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY'],
    senderPhone: ['', [Validators.required, Validators.minLength(10)]],
    trxId: ['', [Validators.required, Validators.minLength(4)]],
  });

  readonly lifecycle = computed(() => this.saas.activeSubscriptionLifecycle());

  readonly availablePackages = computed<SubscriptionPackage[]>(() => {
    const remote = this.saas.packages();
    const list = remote.length > 0 ? remote : FALLBACK_PACKAGES;
    return [...list].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)).slice(0, 3);
  });

  readonly activePackageRecord = computed<SubscriptionPackage>(() => {
    const activeId = this.saas.activeTenant()?.packageId;
    const pkgs = this.availablePackages();
    return pkgs.find((p) => p.id === activeId) ?? pkgs[0] ?? FALLBACK_PACKAGES[0];
  });

  readonly activePlanMeta = computed(() => resolvePackageVisual(this.activePackageRecord()));
  readonly activeButtonStyle = computed(() => resolvePackageButtonStyle(this.activePackageRecord()));

  readonly activePackageDisplayEn = computed(() => `${this.activePackageRecord().name} Package`);
  readonly activePackageDisplayBn = computed(() => `${this.activePlanMeta().nameBn} (${this.activePackageRecord().name})`);

  readonly activeStatusLabel = computed(() => {
    const lc = this.lifecycle();
    if (lc.phase === 'TRIAL') return this.i18n.bi('Free Trial Active', 'ফ্রি ট্রায়াল চালু আছে');
    if (lc.phase === 'ACTIVE') return this.i18n.bi('Active Subscription', 'অ্যাক্টিভ সাবস্ক্রিপশন');
    if (lc.phase === 'GRACE') return this.i18n.bi('Grace Period Active', 'গ্রেস পিরিয়ড চলছে');
    return this.i18n.bi('Renewal Required', 'রিনিউ প্রয়োজন');
  });

  readonly activeRenewalPricing = computed(() =>
    computeCyclePricing(this.activePackageRecord(), this.selectedCycle()),
  );

  readonly selectedCycleShortLabel = computed(() => {
    const m = this.selectedCycle();
    const found = this.cycles.find((c) => c.months === m);
    return found ? this.i18n.bi(found.labelEn, found.labelBn) : '1 Month';
  });

  readonly effectiveCenterId = computed(() => {
    const pkgs = this.availablePackages();
    const focused = this.focusedPackageId();
    if (focused && pkgs.some((p) => p.id === focused)) return focused;
    return this.activePackageRecord().id;
  });

  readonly isInspectingNonActive = computed(() => {
    const focused = this.focusedPackageId();
    return Boolean(focused && focused !== this.activePackageRecord().id);
  });

  readonly packageCards = computed<BillingPackageCardModel[]>(() => {
    const pkgs = this.availablePackages();
    const centerId = this.effectiveCenterId();
    const activeId = this.activePackageRecord().id;
    const cycle = this.selectedCycle();
    const platformFeatures = this.saas.features();

    const centerIdx = Math.max(0, pkgs.findIndex((p) => p.id === centerId));
    const others = pkgs.filter((_, i) => i !== centerIdx);
    const leftId = others[0]?.id ?? '';
    const rightId = others[1]?.id ?? '';

    return pkgs.map((pkg) => {
      const visual = resolvePackageVisual(pkg);
      const pricing = computeCyclePricing(pkg, cycle);
      const includedSet = new Set(pkg.featureKeys ?? []);

      const coreQuotaRows: BillingFeatureRow[] = [
        {
          key: '__quota_products',
          label: this.i18n.bi(
            `Up to ${pkg.productLimit.toLocaleString()} Products Catalog`,
            `সর্বোচ্চ ${pkg.productLimit.toLocaleString()} টি পণ্য ম্যানেজমেন্ট`,
          ),
          included: true,
        },
        {
          key: '__quota_orders',
          label: this.i18n.bi(
            `${pkg.monthlyOrderLimit.toLocaleString()} Monthly Orders Capacity`,
            `মাসিক ${pkg.monthlyOrderLimit.toLocaleString()} টি অর্ডার প্রসেসিং`,
          ),
          included: true,
        },
        {
          key: '__quota_staff',
          label: this.i18n.bi(
            `${pkg.staffLimit} Staff / Manager Accounts`,
            `${pkg.staffLimit} টি স্টাফ / ম্যানেজার অ্যাকাউন্ট`,
          ),
          included: true,
        },
      ];

      const moduleRows: BillingFeatureRow[] = platformFeatures.map((f) => ({
        key: f.key,
        label: f.name,
        included: includedSet.has(f.key),
      }));

      // Sort included modules first (green checks), excluded modules below (red crosses)
      moduleRows.sort((a, b) => Number(b.included) - Number(a.included));
      const allRows = [...coreQuotaRows, ...moduleRows];
      const includedCount = allRows.filter((r) => r.included).length;

      let slot: 'left' | 'center' | 'right' = 'center';
      if (pkg.id === leftId) slot = 'left';
      else if (pkg.id === rightId) slot = 'right';

      return {
        pkg,
        icon: visual.icon,
        nameBn: visual.nameBn,
        themeKey: visual.themeKey,
        isActivePlan: pkg.id === activeId,
        pricing,
        features: allRows,
        includedCount,
        totalCount: allRows.length,
        slot,
      };
    });
  });

  readonly modalPricing = computed(() =>
    computeCyclePricing(this.paymentModalPkg() ?? this.activePackageRecord(), this.selectedCycle()),
  );

  readonly myRequests = computed(() => {
    const tid = this.saas.activeTenant()?.id;
    return this.saas.subscriptionRequests().filter((r) => !tid || r.tenantId === tid);
  });

  resolveVisual(pkg: SubscriptionPackage) {
    return resolvePackageVisual(pkg);
  }

  resolveButtonStyle(pkg: SubscriptionPackage) {
    return resolvePackageButtonStyle(pkg);
  }

  selectCycle(months: BillingCycleMonths): void {
    this.selectedCycle.set(months);
  }

  focusPackage(pkgId: string): void {
    if (pkgId === this.activePackageRecord().id) {
      this.focusedPackageId.set(null);
    } else {
      this.focusedPackageId.set(pkgId);
    }
  }

  resetFocusToActive(): void {
    this.focusedPackageId.set(null);
  }

  handleEscape(): void {
    if (this.paymentModalPkg()) {
      this.closePaymentModal(true);
    } else if (this.focusedPackageId()) {
      this.resetFocusToActive();
    }
  }

  isCardExpanded(pkgId: string): boolean {
    return this.expandedCards().has(pkgId);
  }

  toggleExpandCard(pkgId: string): void {
    this.expandedCards.update((set) => {
      const next = new Set(set);
      if (next.has(pkgId)) next.delete(pkgId);
      else next.add(pkgId);
      return next;
    });
  }

  visibleFeaturesFor(card: BillingPackageCardModel): BillingFeatureRow[] {
    if (this.isCardExpanded(card.pkg.id)) {
      return card.features;
    }
    return card.features.slice(0, this.initialVisibleCount);
  }

  onCardPrimaryAction(card: BillingPackageCardModel): void {
    if (card.slot !== 'center') {
      this.focusPackage(card.pkg.id);
    }
    this.openPaymentModal(card.pkg);
  }

  openPaymentModal(pkg: SubscriptionPackage): void {
    this.paymentModalPkg.set(pkg);
    this.paymentForm.patchValue({ trxId: '' });
  }

  closePaymentModal(returnToActiveIfUnpaid: boolean): void {
    this.paymentModalPkg.set(null);
    if (returnToActiveIfUnpaid) {
      this.focusedPackageId.set(null);
    }
  }

  async submitPackagePayment(): Promise<void> {
    const pkg = this.paymentModalPkg();
    if (!pkg || this.paymentForm.invalid || this.submitting()) return;
    const v = this.paymentForm.getRawValue();
    const cycle = this.selectedCycle();
    const pricing = computeCyclePricing(pkg, cycle);

    this.submitting.set(true);
    try {
      await this.tenantAdmin.submitUnlockRequest({
        requestType: 'PACKAGE_UPGRADE',
        targetKey: pkg.id,
        targetLabel: `${pkg.name} (${cycle}m)`,
        amountBdt: pricing.totalBdt,
        paymentMethod: v.paymentMethod,
        trxId: v.trxId,
        senderPhone: v.senderPhone,
        billingCycleMonths: cycle,
      });
      this.paymentModalPkg.set(null);
      this.focusedPackageId.set(null);
      this.paymentForm.patchValue({ trxId: '' });
      this.toast.show(
        this.i18n.bi('Payment Submitted for Verification', 'পেমেন্ট ভেরিফিকেশনের জন্য জমা হয়েছে'),
        `${pkg.name} (${cycle}m) · ৳${pricing.totalBdt}`,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Payment Submission Failed', 'পেমেন্ট জমা ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : 'Please check your input.',
        'danger',
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
