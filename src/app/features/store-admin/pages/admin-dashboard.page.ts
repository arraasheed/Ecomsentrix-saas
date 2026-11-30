import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { resolvePackageButtonStyle, resolvePackageVisual } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantErpService } from '../services/tenant-erp.service';
import { TenantMarketingService } from '../services/tenant-marketing.service';

interface OverviewKpiCard {
  id: string;
  label: string;
  value: string;
  sub: string;
  mobileBadge?: string;
  icon: string;
  gradientClass: string;
  route: string;
}

interface ChartBarPoint {
  label: string;
  revenue: number;
  profit: number;
  revHeightPct: number;
  profHeightPct: number;
}

interface CategoryDonutSlice {
  name: string;
  count: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

function toTimestampMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return null;
}

@Component({
  selector: 'app-admin-dashboard-page',
  imports: [RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5 sm:space-y-6">
      <!-- Mobile Dismissible Active Package Strip (< lg) with Animated Bubbles -->
      @if (!packageBannerHidden() && saas.activeTenant(); as t) {
        <div
          class="mobile-pkg-banner pkg-custom-pill lg:hidden flex items-center justify-between gap-2.5 px-3 py-1.5 text-white"
          [style.background]="mobilePackageBtnStyle().backgroundCss"
          [style.border]="mobilePackageBtnStyle().borderCss"
          [style.border-radius]="mobilePackageBtnStyle().borderRadiusCss"
        >
          <app-btn-bubbles [effect]="mobilePackageBtnStyle().localEffectAttr" />
          <a routerLink="/admin/billing" class="relative z-[2] flex items-center gap-2 min-w-0">
            <span class="flex h-6 w-6 items-center justify-center rounded-md bg-white/15 shrink-0">
              <span class="pkg-icon-float">
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-white">{{ mobilePackageIcon() }}</mat-icon>
              </span>
            </span>
            <div class="flex flex-wrap items-baseline gap-x-1.5 min-w-0 leading-tight">
              <span class="text-[11.5px] font-bold truncate">{{ t.packageName || t.packageId }} Package</span>
              <span class="text-[10.5px] text-white/90 tabular-nums whitespace-nowrap">
                ·
                @if (saas.activeSubscriptionLifecycle().isLocked) {
                  {{ i18n.bi('Expired · Renew', 'মেয়াদ শেষ') }}
                } @else if (saas.activeSubscriptionLifecycle().inGracePeriod) {
                  {{ i18n.bi('Grace', 'গ্রেস') }} {{ saas.activeSubscriptionLifecycle().graceDaysLeft }}d
                } @else {
                  {{ saas.activeSubscriptionLifecycle().daysLeft }} {{ i18n.bi('days left', 'দিন বাকি') }}
                }
              </span>
            </div>
          </a>
          <button
            type="button"
            (click)="packageBannerHidden.set(true)"
            class="relative z-[2] text-[10.5px] font-medium text-white/90 underline underline-offset-2 hover:text-white shrink-0"
          >
            {{ i18n.bi('Hide', 'লুকান') }}
          </button>
        </div>
      }

      <!-- Page Toolbar -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
          {{ i18n.t('dash.title') }}
        </h1>

        <div class="inline-flex self-start sm:self-auto items-center gap-1 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] backdrop-blur-sm p-1 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none">
          @for (r of ranges; track r.id) {
            <button
              type="button"
              (click)="dateRange.set(r.id)"
              class="rounded-lg px-2.5 sm:px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap"
              [class]="
                dateRange() === r.id
                  ? 'bg-white dark:bg-white/15 text-[#ea580c] dark:text-orange-400 font-semibold shadow-xs ring-1 ring-slate-200/70 dark:ring-0'
                  : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
              "
            >
              {{ i18n.t(r.labelKey) }}
            </button>
          }
        </div>
      </div>

      <!-- DROPGX VIBRANT GRADIENT KPI CARDS (Mobile shows 6 -> Desktop shows 10 -> "See More" reveals all 24) -->
      <section aria-label="Store A to Z Overview">
        <div class="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-5">
          @for (card of allOverviewCards(); track card.id; let idx = $index) {
            <a
              [routerLink]="card.route"
              [class]="
                (showAllOverview() || idx < 6
                  ? 'flex '
                  : idx < 10
                    ? 'hidden lg:flex '
                    : 'hidden ') +
                'metric-card ' +
                card.gradientClass +
                ' text-white shadow-[0_6px_20px_-6px_rgba(15,23,42,0.18)] dark:shadow-sm ring-1 ring-white/40 dark:ring-white/15 group'
              "
            >
              <div class="card-bg-circle"></div>

              <div class="relative z-10 flex items-center justify-between gap-2">
                <span class="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-white/20 shrink-0 transition-transform duration-300 group-hover:scale-110">
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] sm:!text-[18px] sm:!w-[18px] sm:!h-[18px] text-white">{{ card.icon }}</mat-icon>
                </span>
              </div>

              <div class="relative z-10 mt-0.5 sm:mt-1 min-w-0">
                <p class="text-[11px] sm:text-xs font-medium text-white/95 leading-tight truncate">
                  {{ card.label }}
                </p>
                <div class="mt-0.5 flex items-center gap-1.5 min-w-0">
                  <p class="font-mono text-[16px] sm:text-xl font-bold tracking-tight text-white tabular-nums leading-tight truncate">
                    {{ card.value }}
                  </p>
                  @if (card.mobileBadge) {
                    <span class="sm:hidden rounded bg-black/20 px-1.5 py-0.5 text-[9px] font-semibold text-white/95 leading-none whitespace-nowrap truncate">
                      {{ card.mobileBadge }}
                    </span>
                  }
                </div>
                <p class="hidden sm:block mt-0.5 font-mono text-[11px] text-white/80 tabular-nums leading-tight truncate">
                  {{ card.sub }}
                </p>
              </div>
            </a>
          }
        </div>

        <!-- Centered See More / See Less Control -->
        <div class="mt-4 flex justify-center">
          <button
            type="button"
            (click)="showAllOverview.set(!showAllOverview())"
            class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white/75 dark:bg-white/[0.06] backdrop-blur-md px-5 py-2 text-xs font-semibold text-[#032679] dark:text-orange-400 hover:border-orange-300 dark:hover:border-white/30 hover:bg-white/95 dark:hover:bg-white/10 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none transition-all"
          >
            <span>
              {{ showAllOverview()
                ? i18n.bi('See Less', 'সংক্ষিপ্ত করুন')
                : i18n.bi('See More', 'আরও দেখুন') + ' (' + (allOverviewCards().length - 10) + '+)' }}
            </span>
            <mat-icon class="!text-[16px] !w-4 !h-4">
              {{ showAllOverview() ? 'expand_less' : 'expand_more' }}
            </mat-icon>
          </button>
        </div>
      </section>

      <!-- ANALYTICS ROW: Profit & Sales Revenue Chart + Sales by Category Donut -->
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <!-- Profit & Sales Revenue Bar Chart -->
        <div class="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md hover:border-slate-300/90 dark:hover:border-white/25 p-5 flex flex-col justify-between shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none transition-all">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.bi('Profit and Sales Revenue', 'লাভ ও বিক্রয় অ্যানালিটিক্স') }}</h2>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Valid order sales compared against estimated gross profit', 'বিক্রয় রাজস্ব ও আনুমানিক গ্রস লাভের তুলনামূলক চিত্র') }}
              </p>
            </div>

            <div class="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/65 dark:bg-white/[0.05] backdrop-blur-sm p-1">
              @for (p of chartPeriods; track p.id) {
                <button
                  type="button"
                  (click)="chartPeriod.set(p.id)"
                  class="rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap"
                  [class]="chartPeriod() === p.id ? 'bg-white dark:bg-white/15 text-[#ea580c] dark:text-orange-400 shadow-xs ring-1 ring-slate-200/70 dark:ring-0 font-semibold' : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'"
                >
                  {{ i18n.bi(p.en, p.bn) }}
                </button>
              }
            </div>
          </div>

          <div class="mt-5">
            <div class="flex items-center justify-end gap-4 text-[11px] text-slate-600 dark:text-neutral-300 mb-3">
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-xs bg-[#032679] dark:bg-blue-500"></span>
                <span>{{ i18n.bi('Sales Revenue', 'বিক্রয়') }}</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-xs bg-[#f37700] dark:bg-orange-400"></span>
                <span>{{ i18n.bi('Est. Profit', 'লাভ') }}</span>
              </span>
            </div>

            <div class="relative h-52 flex items-end gap-2 sm:gap-3 border-b border-l border-slate-200 dark:border-white/15 px-3 pt-4 pb-1">
              <!-- Y-Axis Reference Markers -->
              <span class="pointer-events-none absolute top-2 left-2 font-mono text-[10px] text-slate-400 dark:text-neutral-400 tabular-nums">
                ৳{{ chartMaxValue() | number }}
              </span>
              <span class="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 font-mono text-[10px] text-slate-400 dark:text-neutral-400 tabular-nums">
                ৳{{ (chartMaxValue() / 2) | number:'1.0-0' }}
              </span>

              @for (pt of revenueChartBars(); track pt.label) {
                <div class="flex-1 h-full flex flex-col justify-end items-center gap-1 group min-w-0">
                  <div class="w-full max-w-[38px] h-full flex items-end justify-center gap-1">
                    <div
                      class="w-1/2 rounded-t bg-[#032679] dark:bg-blue-500 transition-all duration-300 group-hover:opacity-85"
                      [style.height.%]="pt.revHeightPct"
                      [title]="pt.label + ' Sales: ৳' + pt.revenue"
                    ></div>
                    <div
                      class="w-1/2 rounded-t bg-[#f37700] dark:bg-orange-400 transition-all duration-300 group-hover:opacity-85"
                      [style.height.%]="pt.profHeightPct"
                      [title]="pt.label + ' Profit: ৳' + pt.profit"
                    ></div>
                  </div>
                </div>
              }
            </div>

            <!-- X-Axis Labels -->
            <div class="mt-2 flex items-center gap-2 sm:gap-3 px-3">
              @for (pt of revenueChartBars(); track pt.label) {
                <span class="flex-1 text-center font-mono text-[10px] text-slate-500 dark:text-neutral-400 truncate">{{ pt.label }}</span>
              }
            </div>
          </div>

          <div class="mt-4 pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span class="text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Period Revenue', 'এই সময়ের বিক্রয়') }}:
              <strong class="font-mono text-[#032679] dark:text-blue-400 tabular-nums">৳{{ periodTotals().revenue | number }}</strong>
            </span>
            <span class="text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Est. Gross Profit', 'আনুমানিক লাভ') }}:
              <strong class="font-mono text-[#f37700] dark:text-orange-400 tabular-nums">৳{{ periodTotals().profit | number }}</strong>
            </span>
            <span class="text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Avg Order Value', 'গড় অর্ডার মূল্য') }}:
              <strong class="font-mono text-slate-950 dark:text-white tabular-nums">৳{{ periodTotals().aov | number:'1.0-0' }}</strong>
            </span>
          </div>
        </div>

        <!-- Sales by Category Donut Ring -->
        <div class="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md hover:border-slate-300/90 dark:hover:border-white/25 p-5 flex flex-col justify-between shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none transition-all">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.bi('Catalog & Sales by Category', 'ক্যাটাগরি ভিত্তিক পণ্য বিশ্লেষণ') }}</h2>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Distribution of catalog SKUs', 'ক্যাটাগরি অনুযায়ী পণ্যের ভাগ') }}</p>
            </div>
            <a routerLink="/admin/catalog" class="text-xs font-semibold text-[#032679] dark:text-orange-400 hover:text-[#f37700] dark:hover:text-amber-300 whitespace-nowrap">
              {{ i18n.t('dash.manage') }}
            </a>
          </div>

          <div class="mt-4 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
            <!-- SVG Donut -->
            <div class="relative h-40 w-40 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 120 120" class="h-full w-full -rotate-90" aria-label="Sales by category donut">
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  class="stroke-slate-100 dark:stroke-white/10"
                  stroke-width="16"
                />
                @for (slice of categorySlices(); track slice.name) {
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    [attr.stroke]="slice.color"
                    stroke-width="16"
                    [attr.stroke-dasharray]="slice.dashArray"
                    [attr.stroke-dashoffset]="slice.dashOffset"
                  />
                }
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span class="font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">{{ tenantAdmin.products().length }}</span>
                <span class="text-[10px] font-medium text-slate-500 dark:text-neutral-400">{{ i18n.bi('Total Products', 'মোট পণ্য') }}</span>
              </div>
            </div>

            <!-- Legend -->
            <div class="flex-1 w-full space-y-2 text-xs">
              @if (categorySlices().length === 0) {
                <p class="text-slate-500 dark:text-neutral-400">{{ i18n.bi('Add products to view category breakdown.', 'ক্যাটাগরি অ্যানালিটিক্স দেখতে পণ্য যোগ করুন।') }}</p>
              } @else {
                @for (slice of categorySlices(); track slice.name) {
                  <div class="flex items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-2 min-w-0">
                      <span class="h-2.5 w-2.5 rounded-xs shrink-0" [style.background-color]="slice.color"></span>
                      <span class="truncate font-medium text-slate-700 dark:text-neutral-200">{{ slice.name }}</span>
                    </span>
                    <span class="font-mono text-[11px] text-slate-600 dark:text-neutral-400 tabular-nums shrink-0">{{ slice.count }} ({{ slice.pct }}%)</span>
                  </div>
                }
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Order Volume Mix & Top Catalog Items -->
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div class="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md hover:border-slate-300/90 dark:hover:border-white/25 p-5 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none transition-all">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.t('dash.vol_title') }}</h2>
              <p class="text-xs text-slate-500 dark:text-neutral-400">{{ i18n.t('dash.vol_sub') }}</p>
            </div>
            <a routerLink="/admin/orders" class="text-xs font-semibold text-[#032679] dark:text-orange-400 hover:text-[#f37700] dark:hover:text-amber-300 whitespace-nowrap">{{ i18n.t('dash.view_orders') }}</a>
          </div>

          <div class="mt-6 space-y-3">
            @for (bar of statusBreakdown(); track bar.label) {
              <div class="space-y-1 text-xs">
                <div class="flex justify-between">
                  <span class="font-medium text-slate-700 dark:text-neutral-200">{{ bar.label }}</span>
                  <span class="font-mono text-slate-600 dark:text-neutral-400 tabular-nums">{{ bar.count }} · ৳{{ bar.total | number }}</span>
                </div>
                <div class="h-2 w-full overflow-hidden rounded bg-slate-100 dark:bg-white/10">
                  <div class="h-full transition-all duration-300" [class]="bar.color" [style.width.%]="bar.pct"></div>
                </div>
              </div>
            }
          </div>
        </div>

        <div class="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md hover:border-slate-300/90 dark:hover:border-white/25 p-5 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none transition-all">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.t('dash.top_items') }}</h2>
            <a routerLink="/admin/products" class="text-xs font-semibold text-[#032679] dark:text-orange-400 hover:text-[#f37700] dark:hover:text-amber-300 whitespace-nowrap">{{ i18n.t('dash.manage') }}</a>
          </div>

          @if (tenantAdmin.products().length === 0) {
            <p class="mt-4 text-xs text-slate-500 dark:text-neutral-400">{{ i18n.bi('No products yet. Add your first product in Products.', 'এখনও কোনো পণ্য নেই। পণ্যে গিয়ে প্রথম পণ্য যোগ করুন।') }}</p>
          } @else {
            <div class="mt-4 divide-y divide-slate-100 dark:divide-white/10">
              @for (p of tenantAdmin.products().slice(0, 4); track p.id) {
                <div class="flex items-center justify-between gap-3 py-2.5 text-xs group">
                  <div class="flex items-center gap-3 min-w-0">
                    <img
                      [src]="p.desktopImage || '/src/assets/images/product_panjabi_navy_1795042507249.jpg'"
                      [alt]="p.name"
                      referrerpolicy="no-referrer"
                      class="h-10 w-10 rounded-lg border border-slate-200 dark:border-white/15 object-cover shrink-0 transition-transform duration-300 group-hover:scale-105"
                    />
                    <div class="min-w-0">
                      <p class="font-semibold text-slate-950 dark:text-white dark:group-hover:text-orange-400 transition-colors truncate">{{ p.name }}</p>
                      <p class="font-mono text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Stock', 'স্টক') }}: {{ p.stockQty }} · {{ i18n.bi('Cost', 'ক্রয়') }}: ৳{{ p.purchaseCost }}</p>
                    </div>
                  </div>
                  <span class="font-mono font-bold text-[#032679] dark:text-orange-400 tabular-nums shrink-0">৳{{ p.salePrice | number }}</span>
                </div>
              }
            </div>
          }
        </div>
      </div>

      <!-- Recent Orders Snapshot -->
      <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md overflow-hidden shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none">
        <div class="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-5 py-3.5">
          <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.t('dash.recent_orders') }}</h2>
          <a routerLink="/admin/orders" class="text-xs font-semibold text-[#032679] dark:text-orange-400 hover:text-[#f37700] dark:hover:text-amber-300 whitespace-nowrap">{{ i18n.t('dash.manage_all') }}</a>
        </div>
        @if (filteredOrders().length === 0) {
          <div class="p-6 text-center text-xs text-slate-500 dark:text-neutral-400">
            {{ i18n.bi('No orders in this date filter yet. Share your storefront link to start receiving orders.', 'এই সময়ে এখনও কোনো অর্ডার নেই। স্টোরফ্রন্ট লিংক শেয়ার করে অর্ডার গ্রহণ শুরু করুন।') }}
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>{{ i18n.bi('Order ID', 'অর্ডার আইডি') }}</th>
                  <th>{{ i18n.bi('Customer', 'কাস্টমার') }}</th>
                  <th>{{ i18n.bi('Fraud Rate', 'ফ্রড রেট') }}</th>
                  <th>{{ i18n.bi('Payment', 'পেমেন্ট') }}</th>
                  <th>{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                  <th class="!text-right">{{ i18n.bi('Grand Total', 'সর্বমোট') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (ord of filteredOrders().slice(0, 6); track ord.id) {
                  <tr>
                    <td class="font-mono font-bold text-[#032679] dark:text-orange-400">{{ ord.orderNumber }}</td>
                    <td>
                      <p class="font-semibold text-slate-950 dark:text-white">{{ ord.customerName }}</p>
                      <p class="font-mono text-[11px] text-slate-500 dark:text-neutral-400">{{ ord.customerPhone }}</p>
                    </td>
                    <td class="font-mono tabular-nums" [class]="(ord.fraudSuccessRate ?? 100) < 65 ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'">
                      {{ ord.fraudSuccessRate ?? 100 }}%
                    </td>
                    <td class="font-mono text-slate-600 dark:text-neutral-300">{{ ord.paymentMethod }} · {{ ord.paymentStatus }}</td>
                    <td class="font-semibold text-slate-900 dark:text-white">{{ ord.orderStatus }}</td>
                    <td class="text-right font-mono font-bold text-slate-950 dark:text-white tabular-nums">৳{{ ord.grandTotal | number }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class AdminDashboardPage {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly tenantErp = inject(TenantErpService);
  readonly marketing = inject(TenantMarketingService);
  readonly i18n = inject(AdminI18nService);

  readonly dateRange = signal<'ALL' | 'TODAY' | '7D' | '30D'>('ALL');
  readonly showAllOverview = signal(false);
  readonly packageBannerHidden = signal(false);
  readonly chartPeriod = signal<'WEEK' | 'MONTH' | 'YEAR'>('WEEK');

  readonly mobilePackageIcon = computed(() =>
    resolvePackageVisual(this.saas.activePackage() ?? this.saas.activeTenant()?.packageId).icon,
  );

  readonly mobilePackageBtnStyle = computed(() =>
    resolvePackageButtonStyle(this.saas.activePackage() ?? this.saas.activeTenant()?.packageId),
  );

  readonly ranges: { id: 'ALL' | 'TODAY' | '7D' | '30D'; labelKey: string }[] = [
    { id: 'ALL', labelKey: 'dash.all_time' },
    { id: 'TODAY', labelKey: 'dash.today' },
    { id: '7D', labelKey: 'dash.last_7d' },
    { id: '30D', labelKey: 'dash.this_month' },
  ];

  readonly chartPeriods: { id: 'WEEK' | 'MONTH' | 'YEAR'; en: string; bn: string }[] = [
    { id: 'WEEK', en: 'Last Week', bn: 'গত ৭ দিন' },
    { id: 'MONTH', en: 'Monthly', bn: 'মাসিক' },
    { id: 'YEAR', en: 'Yearly', bn: 'বার্ষিক' },
  ];

  private readonly cutoffMs = computed<number | null>(() => {
    const r = this.dateRange();
    if (r === 'ALL') return null;
    const now = new Date();
    if (r === 'TODAY') {
      return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    }
    if (r === '7D') {
      return Date.now() - 7 * 86_400_000;
    }
    return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  });

  readonly filteredOrders = computed(() => {
    const cutoff = this.cutoffMs();
    const list = this.tenantAdmin.orders();
    if (!cutoff) return list;
    return list.filter((o) => {
      const ms = toTimestampMs(o.createdAt);
      return ms === null || ms >= cutoff;
    });
  });

  readonly allOverviewCards = computed<OverviewKpiCard[]>(() => {
    const orders = this.filteredOrders();
    const allOrders = this.tenantAdmin.orders();
    const products = this.tenantAdmin.products();
    const incomplete = this.tenantAdmin.incompleteOrders();
    const pixels = this.tenantAdmin.pixelEvents();
    const suppliers = this.tenantErp.suppliers();
    const wallets = this.tenantErp.wallets();
    const cutoff = this.cutoffMs();

    const byStatus = (s: string) => orders.filter((o) => o.orderStatus === s);
    const sumGrand = (list: typeof orders) => list.reduce((acc, o) => acc + (o.grandTotal || 0), 0);

    const courierList = orders.filter((o) => o.orderStatus === 'SENT_TO_COURIER' || o.orderStatus === 'SHIPPED');
    const confirmedList = byStatus('CONFIRMED');
    const pendingList = byStatus('PENDING');
    const cancelledList = byStatus('CANCELLED');
    const holdList = byStatus('HOLD');
    const deliveredList = byStatus('DELIVERED');
    const returnList = byStatus('RETURN');
    const readList = orders.filter((o) => o.isRead);
    const unreadList = orders.filter((o) => !o.isRead);

    const totalFiltered = orders.length;
    const cancelPct = totalFiltered > 0 ? Math.round((cancelledList.length / totalFiltered) * 100) : 0;
    const returnPct = totalFiltered > 0 ? Math.round((returnList.length / totalFiltered) * 100) : 0;
    const lowStockList = products.filter((p) => p.stockQty <= (p.lowStockThreshold ?? 5));
    const activeProdCount = products.filter((p) => p.status === 'ACTIVE').length;

    const validOrders = orders.filter((o) => o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'RETURN');
    const validSales = validOrders.reduce((acc, o) => acc + (o.subtotalSaleSnapshot || 0), 0);
    const validCogs = validOrders.reduce((acc, o) => acc + (o.subtotalCostSnapshot || 0), 0);
    const grossProfit = Math.max(0, validSales - validCogs);
    const marginPct = validSales > 0 ? Math.round((grossProfit / validSales) * 100) : 0;

    const filteredDamages = cutoff
      ? this.tenantErp.damages().filter((d) => {
          const ms = toTimestampMs(d.createdAt);
          return ms === null || ms >= cutoff;
        })
      : this.tenantErp.damages();
    const damageLoss = filteredDamages.reduce((acc, d) => acc + (d.totalLossBdt || 0), 0);
    const damageUnits = filteredDamages.reduce((acc, d) => acc + (d.qty || 0), 0);

    const filteredLedger = cutoff
      ? this.tenantErp.ledgerEntries().filter((e) => {
          const ms = toTimestampMs(e.createdAt);
          return ms === null || ms >= cutoff;
        })
      : this.tenantErp.ledgerEntries();
    const expensesBdt = filteredLedger
      .filter((e) => e.entryType === 'EXPENSE')
      .reduce((acc, e) => acc + (e.amountBdt || 0), 0);
    const otherIncomeBdt = filteredLedger
      .filter((e) => e.direction === 'IN' && (e.entryType === 'INCOME' || e.entryType === 'COD_SETTLEMENT'))
      .reduce((acc, e) => acc + (e.amountBdt || 0), 0);
    const netProfit = grossProfit - expensesBdt - damageLoss;

    const highRiskCount = orders.filter((o) => (o.fraudSuccessRate ?? 100) < 65).length;
    const avgFraudRate =
      orders.length > 0
        ? Math.round(orders.reduce((acc, o) => acc + (o.fraudSuccessRate ?? 100), 0) / orders.length)
        : 100;

    const heldPixels = pixels.filter((e) => e.status === 'HELD');
    const sentPixels = pixels.filter((e) => e.status === 'SENT');
    const heldPixelValue = heldPixels.reduce((acc, e) => acc + (e.eventValue || 0), 0);

    const abandonedActive = incomplete.filter((i) => i.status !== 'RECOVERED');
    const abandonedTotal = abandonedActive.reduce((acc, i) => acc + (i.estimatedTotal || 0), 0);

    const fmt = (n: number) => '৳' + n.toLocaleString('en-US');

    return [
      // --- INITIAL 6 (Always visible on Mobile & Desktop) ---
      {
        id: 'orders_range',
        label: this.i18n.bi('Range Orders', 'অর্ডার সংখ্যা') + ': ' + orders.length,
        value: fmt(sumGrand(orders)),
        sub: this.i18n.bi('All statuses in range', 'এই সময়ের মোট অর্ডার'),
        icon: 'shopping_bag',
        gradientClass: 'gradient-info',
        route: '/admin/orders',
      },
      {
        id: 'courier_orders',
        label: this.i18n.bi('Courier Orders', 'কুরিয়ার অর্ডার') + ': ' + courierList.length,
        value: fmt(sumGrand(courierList)),
        sub: this.i18n.bi('In transit parcels', 'কুরিয়ারে চলমান পার্সেল'),
        icon: 'local_shipping',
        gradientClass: 'gradient-pink',
        route: '/admin/orders',
      },
      {
        id: 'confirmed_orders',
        label: this.i18n.bi('Confirmed Orders', 'কনফার্ম অর্ডার') + ': ' + confirmedList.length,
        value: fmt(sumGrand(confirmedList)),
        sub: this.i18n.bi('Ready to pack & ship', 'ডেলিভারির জন্য প্রস্তুত'),
        icon: 'check_circle',
        gradientClass: 'gradient-success',
        route: '/admin/orders',
      },
      {
        id: 'pending_orders',
        label: this.i18n.bi('Pending Orders', 'পেন্ডিং অর্ডার') + ': ' + pendingList.length,
        value: fmt(sumGrand(pendingList)),
        sub: this.i18n.bi('Awaiting confirmation', 'কনফার্মের অপেক্ষায়'),
        icon: 'schedule',
        gradientClass: 'gradient-navy',
        route: '/admin/orders',
      },
      {
        id: 'cancelled_orders',
        label: this.i18n.bi('Cancelled Orders', 'বাতিল অর্ডার') + ': ' + cancelledList.length,
        value: fmt(sumGrand(cancelledList)),
        sub: `${cancelPct}% ${this.i18n.bi('Cancel Rate', 'বাতিলের হার')}`,
        mobileBadge: `${cancelPct}% ${this.i18n.bi('Cancel', 'বাতিল')}`,
        icon: 'cancel',
        gradientClass: 'gradient-danger',
        route: '/admin/orders',
      },
      {
        id: 'hold_orders',
        label: this.i18n.bi('Hold Orders', 'হোল্ড অর্ডার') + ': ' + holdList.length,
        value: fmt(sumGrand(holdList)),
        sub: this.i18n.bi('Follow-up required', 'ফলো-আপ প্রয়োজন'),
        icon: 'pause_circle',
        gradientClass: 'gradient-tangerine',
        route: '/admin/orders',
      },
      // --- CARDS 7..10 (Desktop 5-col x 2 rows) ---
      {
        id: 'delivered_orders',
        label: this.i18n.bi('Delivered Orders', 'ডেলিভার্ড অর্ডার') + ': ' + deliveredList.length,
        value: fmt(sumGrand(deliveredList)),
        sub: this.i18n.bi('Completed COD / Paid', 'সফল ডেলিভারি'),
        icon: 'verified',
        gradientClass: 'gradient-purple',
        route: '/admin/orders',
      },
      {
        id: 'read_orders',
        label: this.i18n.bi('Read Orders', 'দেখা অর্ডার') + ': ' + readList.length,
        value: fmt(sumGrand(readList)),
        sub: this.i18n.bi('Reviewed by team', 'টিম দ্বারা দেখা হয়েছে'),
        icon: 'mark_email_read',
        gradientClass: 'gradient-ocean',
        route: '/admin/orders',
      },
      {
        id: 'unread_orders',
        label: this.i18n.bi('Unread Orders', 'অদেখা অর্ডার') + ': ' + unreadList.length,
        value: fmt(sumGrand(unreadList)),
        sub: this.i18n.bi('New unreviewed orders', 'নতুন অদেখা অর্ডার'),
        icon: 'mark_email_unread',
        gradientClass: 'gradient-sunset',
        route: '/admin/orders',
      },
      {
        id: 'low_stock',
        label: this.i18n.bi('Low Stock Products', 'লো-স্টক পণ্য'),
        value: String(lowStockList.length),
        sub: this.i18n.bi('SKUs need restock', 'পণ্য স্টক কম'),
        icon: 'warning_amber',
        gradientClass: 'gradient-slate',
        route: '/admin/stock-adjustment',
      },
      // --- EXPANDED CARDS 11..24 ---
      {
        id: 'return_orders',
        label: this.i18n.bi('Return Orders', 'রিটার্ন অর্ডার') + ': ' + returnList.length,
        value: fmt(sumGrand(returnList)),
        sub: `${returnPct}% ${this.i18n.bi('Return Rate', 'রিটার্ন হার')}`,
        mobileBadge: `${returnPct}% ${this.i18n.bi('Return', 'রিটার্ন')}`,
        icon: 'assignment_return',
        gradientClass: 'gradient-slate',
        route: '/admin/orders',
      },
      {
        id: 'incomplete_carts',
        label: this.i18n.bi('Incomplete Orders', 'অসম্পূর্ণ অর্ডার') + ': ' + abandonedActive.length,
        value: fmt(abandonedTotal),
        sub: this.i18n.bi('Recoverable phone leads', 'রিকভারিযোগ্য লিড'),
        icon: 'remove_shopping_cart',
        gradientClass: 'gradient-warning',
        route: '/admin/orders/incomplete',
      },
      {
        id: 'total_all_orders',
        label: this.i18n.bi('Total Orders', 'সর্বমোট অর্ডার') + ': ' + allOrders.length,
        value: fmt(sumGrand(allOrders)),
        sub: this.i18n.bi('Lifetime order volume', 'সর্বকালীন মোট বিক্রয়'),
        icon: 'receipt_long',
        gradientClass: 'gradient-navy',
        route: '/admin/orders',
      },
      {
        id: 'total_products',
        label: this.i18n.bi('Total Products', 'মোট পণ্য'),
        value: String(products.length),
        sub: `${this.i18n.bi('Live', 'লাইভ')}: ${activeProdCount} SKUs`,
        icon: 'inventory_2',
        gradientClass: 'gradient-tangerine',
        route: '/admin/products',
      },
      {
        id: 'total_cost_valuation',
        label: this.i18n.bi('Total Cost Price', 'মোট ক্রয়মূল্য (স্টক)'),
        value: fmt(this.tenantErp.assetCostValuationBdt()),
        sub: `${this.i18n.bi('Active', 'সক্রিয়')}: ${activeProdCount} SKUs`,
        icon: 'payments',
        gradientClass: 'gradient-primary',
        route: '/admin/reports/asset-valuation',
      },
      {
        id: 'total_sale_valuation',
        label: this.i18n.bi('Total Sale Price', 'মোট বিক্রয়মূল্য (স্টক)'),
        value: fmt(this.tenantErp.assetRetailValuationBdt()),
        sub: `${this.i18n.bi('Potential Profit', 'সম্ভাব্য লাভ')}: ${fmt(this.tenantErp.potentialRetailProfitBdt())}`,
        icon: 'sell',
        gradientClass: 'gradient-ocean',
        route: '/admin/reports/asset-valuation',
      },
      {
        id: 'total_expenses',
        label: this.i18n.bi('Total Expenses', 'মোট খরচ'),
        value: fmt(expensesBdt),
        sub: this.i18n.bi('Ads, rent, payroll & ops', 'অ্যাড, ভাড়া ও অফিস খরচ'),
        icon: 'trending_down',
        gradientClass: 'gradient-info',
        route: '/admin/accounts/ledger',
      },
      {
        id: 'gross_profit',
        label: this.i18n.bi('Total Gross Profit', 'মোট গ্রস লাভ'),
        value: fmt(grossProfit),
        sub: `${marginPct}% ${this.i18n.bi('Gross Margin', 'লাভের হার')}`,
        icon: 'trending_up',
        gradientClass: 'gradient-success',
        route: '/admin/accounts/ledger',
      },
      {
        id: 'damage_amount',
        label: this.i18n.bi('Damage Amount', 'ক্ষতি ও ড্যামেজ'),
        value: fmt(damageLoss),
        sub: `${damageUnits} ${this.i18n.bi('units written off', 'ইউনিট নষ্ট')}`,
        icon: 'broken_image',
        gradientClass: 'gradient-pink',
        route: '/admin/damage',
      },
      {
        id: 'net_profit',
        label: this.i18n.bi('Net Operating Profit', 'নিট লাভ'),
        value: fmt(netProfit),
        sub: this.i18n.bi('After expenses & damage', 'খরচ ও ড্যামেজ বাদে'),
        icon: 'account_balance_wallet',
        gradientClass: 'gradient-success',
        route: '/admin/accounts/ledger',
      },
      {
        id: 'wallet_income',
        label: this.i18n.bi('Cash & Wallets', 'ক্যাশ ও ওয়ালেট ব্যালেন্স'),
        value: fmt(this.tenantErp.totalWalletLiquidityBdt()),
        sub: `${wallets.length} ${this.i18n.bi('wallets', 'ওয়ালেট')} · ${this.i18n.bi('Inflow', 'আয়')}: ${fmt(otherIncomeBdt)}`,
        icon: 'account_balance',
        gradientClass: 'gradient-purple',
        route: '/admin/accounts/ledger',
      },
      {
        id: 'live_fraud_shield',
        label: this.i18n.bi('Live Fraud Detection', 'লাইভ ফ্রড ডিটেকশন'),
        value: `${avgFraudRate}%`,
        sub: `${highRiskCount} ${this.i18n.bi('high-risk orders (<65%)', 'টি ঝুঁকিপূর্ণ অর্ডার')}`,
        icon: 'security',
        gradientClass: 'gradient-danger',
        route: '/admin/fraud-checker-api',
      },
      {
        id: 'pixel_isolate',
        label: this.i18n.bi('Pixel Isolate & CAPI', 'পিক্সেল আইসোলেট ও CAPI'),
        value: `${heldPixels.length} ${this.i18n.bi('Held', 'হোল্ড')}`,
        sub: `${sentPixels.length} ${this.i18n.bi('Sent', 'ফায়ার্ড')} · ${fmt(heldPixelValue)}`,
        icon: 'track_changes',
        gradientClass: 'gradient-brand-diag',
        route: '/admin/pixel-isolate',
      },
      {
        id: 'supplier_due',
        label: this.i18n.bi('Supplier Payable Due', 'সাপ্লায়ার বকেয়া'),
        value: fmt(this.tenantErp.totalSupplierDueBdt()),
        sub: `${suppliers.length} ${this.i18n.bi('suppliers', 'সাপ্লায়ার')} · ${this.marketing.offers().length} ${this.i18n.bi('offers', 'অফার')}`,
        icon: 'store',
        gradientClass: 'gradient-sunset',
        route: '/admin/suppliers',
      },
    ];
  });

  readonly revenueChartBars = computed<ChartBarPoint[]>(() => {
    const orders = this.tenantAdmin.orders().filter((o) => o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'RETURN');
    const period = this.chartPeriod();
    const now = new Date();
    const buckets: { label: string; start: number; end: number; revenue: number; profit: number }[] = [];

    if (period === 'WEEK') {
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const start = d.getTime();
        buckets.push({
          label: dayNames[d.getDay()],
          start,
          end: start + 86_400_000,
          revenue: 0,
          profit: 0,
        });
      }
    } else if (period === 'MONTH') {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let i = 5; i >= 0; i--) {
        const startD = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const endD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        buckets.push({
          label: monthNames[startD.getMonth()],
          start: startD.getTime(),
          end: endD.getTime(),
          revenue: 0,
          profit: 0,
        });
      }
    } else {
      for (let i = 3; i >= 0; i--) {
        const yr = now.getFullYear() - i;
        buckets.push({
          label: String(yr),
          start: new Date(yr, 0, 1).getTime(),
          end: new Date(yr + 1, 0, 1).getTime(),
          revenue: 0,
          profit: 0,
        });
      }
    }

    for (const o of orders) {
      const ms = toTimestampMs(o.createdAt) ?? Date.now();
      const bucket = buckets.find((b) => ms >= b.start && ms < b.end);
      if (bucket) {
        const rev = o.subtotalSaleSnapshot || o.grandTotal || 0;
        const cogs = o.subtotalCostSnapshot || 0;
        bucket.revenue += rev;
        bucket.profit += Math.max(0, rev - cogs);
      }
    }

    const maxVal = Math.max(1000, ...buckets.map((b) => b.revenue));
    return buckets.map((b) => ({
      label: b.label,
      revenue: b.revenue,
      profit: b.profit,
      revHeightPct: b.revenue > 0 ? Math.max(8, Math.round((b.revenue / maxVal) * 100)) : 2,
      profHeightPct: b.profit > 0 ? Math.max(6, Math.round((b.profit / maxVal) * 100)) : 2,
    }));
  });

  readonly chartMaxValue = computed(() => {
    return Math.max(1000, ...this.revenueChartBars().map((b) => b.revenue));
  });

  readonly periodTotals = computed(() => {
    const bars = this.revenueChartBars();
    const revenue = bars.reduce((a, b) => a + b.revenue, 0);
    const profit = bars.reduce((a, b) => a + b.profit, 0);
    const validOrders = this.filteredOrders().filter((o) => o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'RETURN');
    const aov = validOrders.length > 0 ? Math.round(validOrders.reduce((a, o) => a + o.grandTotal, 0) / validOrders.length) : 0;
    return { revenue, profit, aov };
  });

  readonly categorySlices = computed<CategoryDonutSlice[]>(() => {
    const prods = this.tenantAdmin.products();
    if (prods.length === 0) return [];
    const counts = new Map<string, number>();
    for (const p of prods) {
      const key = p.categoryName?.trim() || this.i18n.bi('General', 'সাধারণ');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const palette = ['#032679', '#f37700', '#10b981', '#6366f1', '#64748b'];
    const circumference = 2 * Math.PI * 46;
    const total = prods.length;
    let cumulative = 0;

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count], idx) => {
        const fraction = count / total;
        const arc = fraction * circumference;
        const slice: CategoryDonutSlice = {
          name,
          count,
          pct: Math.round(fraction * 100),
          color: palette[idx % palette.length],
          dashArray: `${arc} ${circumference - arc}`,
          dashOffset: -cumulative,
        };
        cumulative += arc;
        return slice;
      });
  });

  readonly statusBreakdown = computed(() => {
    const orders = this.filteredOrders();
    const totalCount = Math.max(1, orders.length);
    const groups = [
      { label: this.i18n.bi('Pending Review', 'পেন্ডিং রিভিউ'), status: 'PENDING', color: 'bg-[#f37700]' },
      { label: this.i18n.bi('Confirmed & Processing', 'কনফার্ম ও প্রসেসিং'), status: 'CONFIRMED', color: 'bg-[#032679]' },
      { label: this.i18n.bi('Courier Transit', 'কুরিয়ারে প্রেরিত'), status: 'SENT_TO_COURIER', color: 'bg-sky-600' },
      { label: this.i18n.bi('Delivered', 'ডেলিভার্ড'), status: 'DELIVERED', color: 'bg-emerald-600' },
      { label: this.i18n.bi('Cancelled / Return', 'বাতিল / রিটার্ন'), status: 'CANCELLED', color: 'bg-red-500' },
    ];
    return groups.map((g) => {
      const matched = orders.filter((o) => o.orderStatus === g.status);
      return {
        label: g.label,
        count: matched.length,
        total: matched.reduce((acc, o) => acc + o.grandTotal, 0),
        pct: Math.round((matched.length / totalCount) * 100),
        color: g.color,
      };
    });
  });
}
