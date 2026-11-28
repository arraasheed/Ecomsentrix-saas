import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantErpService } from '../services/tenant-erp.service';

type AnalyticsRange = 'TODAY' | '7D' | '30D' | '6M' | 'ALL';
type TrendMode = 'REVENUE_PROFIT' | 'ORDERS_DELIVERED' | 'SALES_COGS';
type BreakdownTab = 'STATUS' | 'PAYMENT' | 'CATEGORY';

interface TrendBucket {
  label: string;
  fullLabel: string;
  start: number;
  end: number;
  revenue: number;
  profit: number;
  cogs: number;
  expenses: number;
  orders: number;
  delivered: number;
}

interface SvgPoint {
  x: number;
  y1: number;
  y2: number;
  val1: number;
  val2: number;
  bucket: TrendBucket;
}

interface DonutSlice {
  id: string;
  label: string;
  count: number;
  valueBdt: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

interface FunnelStage {
  id: string;
  label: string;
  count: number;
  valueBdt: number;
  pctOfTop: number;
  barColor: string;
  subText: string;
}

interface ProductPerformanceRow {
  id: string;
  name: string;
  units: number;
  revenue: number;
  cost: number;
  marginPct: number;
  sharePct: number;
  isStockFallback: boolean;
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

function buildSmoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function buildAreaPath(pts: { x: number; y: number }[], baselineY: number): string {
  if (pts.length === 0) return '';
  const line = buildSmoothPath(pts);
  const first = pts[0];
  const last = pts[pts.length - 1];
  return `${line} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;
}

function formatCompactAxis(val: number, isCurrency: boolean): string {
  const prefix = isCurrency ? '৳' : '';
  if (val >= 1_000_000) return `${prefix}${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${prefix}${(val / 1_000).toFixed(val >= 10_000 ? 0 : 1)}k`;
  return `${prefix}${Math.round(val)}`;
}

@Component({
  selector: 'app-admin-analytics-page',
  imports: [RouterLink, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header & Controls Toolbar -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
          {{ i18n.bi('Analytics', 'অ্যানালিটিক্স') }}
        </h1>

        <div class="flex flex-wrap items-center gap-2">
          <!-- Interactive Date Range Filter -->
          <div class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
            @for (r of ranges; track r.id) {
              <button
                type="button"
                (click)="selectRange(r.id)"
                class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                [class]="
                  dateRange() === r.id
                    ? 'bg-white text-[var(--brand-primary,#032679)] font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                "
              >
                {{ i18n.bi(r.en, r.bn) }}
              </button>
            }
          </div>

          <button
            type="button"
            (click)="exportCsv()"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-[var(--brand-primary,#032679)]/40 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4 text-[var(--brand-primary,#032679)]">download</mat-icon>
            <span>{{ i18n.bi('Export CSV', 'CSV ডাউনলোড') }}</span>
          </button>
        </div>
      </div>

      <!-- Loading Skeleton State -->
      @if (tenantAdmin.loading()) {
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          @for (item of [1, 2, 3, 4]; track item) {
            <div class="h-28 rounded-xl border border-slate-200 bg-white p-5 animate-pulse">
              <div class="h-3 w-24 rounded bg-slate-200"></div>
              <div class="mt-3 h-7 w-32 rounded bg-slate-200"></div>
              <div class="mt-2.5 h-3 w-40 rounded bg-slate-100"></div>
            </div>
          }
        </div>
      } @else {
        <!-- 4 Executive KPI Cards (Single-elevation, hairline border, tabular-nums) -->
        <section aria-label="Key analytics summary" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <!-- KPI 1: Net Valid Revenue -->
          <div class="rounded-xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium text-slate-500">{{ i18n.bi('Net Sales Revenue', 'নিট বিক্রয় রাজস্ব') }}</p>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[var(--brand-primary,#032679)]">payments</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
              ৳{{ summaryKpis().validRevenue | number:'1.0-0' }}
            </p>
            <p class="mt-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
              {{ summaryKpis().validOrderCount }} {{ i18n.bi('valid orders', 'টি বৈধ অর্ডার') }} · {{ i18n.bi('AOV', 'গড়') }} ৳{{ summaryKpis().aov | number:'1.0-0' }}
            </p>
          </div>

          <!-- KPI 2: Gross & Net Profit -->
          <div class="rounded-xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium text-slate-500">{{ i18n.bi('Est. Gross Profit', 'আনুমানিক গ্রস লাভ') }}</p>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-emerald-600">trending_up</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
              ৳{{ summaryKpis().grossProfit | number:'1.0-0' }}
            </p>
            <p class="mt-1.5 text-[11px] font-mono tabular-nums" [class]="summaryKpis().marginPct >= 20 ? 'text-emerald-700' : 'text-amber-700'">
              {{ summaryKpis().marginPct }}% {{ i18n.bi('gross margin', 'লাভের হার') }} · {{ i18n.bi('Net', 'নিট') }} ৳{{ summaryKpis().netProfit | number:'1.0-0' }}
            </p>
          </div>

          <!-- KPI 3: Delivery & Fulfillment Rate -->
          <div class="rounded-xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium text-slate-500">{{ i18n.bi('Fulfillment Success', 'সফল ডেলিভারি হার') }}</p>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[var(--brand-accent,#f37700)]">local_shipping</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
              {{ summaryKpis().deliverySuccessPct }}%
            </p>
            <p class="mt-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
              {{ summaryKpis().deliveredCount }} {{ i18n.bi('delivered', 'ডেলিভার্ড') }} · {{ summaryKpis().cancelReturnPct }}% {{ i18n.bi('cancel/return', 'বাতিল/রিটার্ন') }}
            </p>
          </div>

          <!-- KPI 4: Conversion & Fraud Health -->
          <div class="rounded-xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium text-slate-500">{{ i18n.bi('Checkout Conversion', 'চেকআউট কনভার্সন') }}</p>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-sky-600">verified_user</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
              {{ summaryKpis().checkoutConvPct }}%
            </p>
            <p class="mt-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
              {{ summaryKpis().avgFraudScore }}% {{ i18n.bi('avg courier score', 'গড় কুরিয়ার স্কোর') }} · {{ summaryKpis().incompleteCount }} {{ i18n.bi('abandoned', 'অসম্পূর্ণ') }}
            </p>
          </div>
        </section>

        <!-- FOCAL ANCHOR: Interactive Smooth Area & Line Trend Graph -->
        <section class="rounded-xl border border-slate-200 bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-bold text-slate-950">
                {{ i18n.bi('Performance Trend Graph', 'পারফরম্যান্স ট্রেন্ড গ্রাফ') }}
              </h2>
              <p class="mt-0.5 text-xs text-slate-500">
                {{ activeTrendSubtitle() }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <!-- Metric Series Switcher -->
              <div class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                @for (m of trendModes; track m.id) {
                  <button
                    type="button"
                    (click)="trendMode.set(m.id)"
                    class="rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0"
                    [class]="
                      trendMode() === m.id
                        ? 'bg-white text-[var(--brand-primary,#032679)] font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    "
                  >
                    {{ i18n.bi(m.en, m.bn) }}
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Series Legend + Active Inspect Strip -->
          <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 text-xs">
            <div class="flex flex-wrap items-center gap-5">
              <span class="inline-flex items-center gap-2 text-slate-700 font-medium">
                <span class="h-2.5 w-2.5 rounded-xs bg-[var(--brand-primary,#032679)]"></span>
                <span>{{ seriesLabels().primary }}</span>
              </span>
              <span class="inline-flex items-center gap-2 text-slate-700 font-medium">
                <span class="h-2.5 w-2.5 rounded-xs bg-[var(--brand-accent,#f37700)]"></span>
                <span>{{ seriesLabels().secondary }}</span>
              </span>
            </div>

            @if (activeInspectPoint(); as pt) {
              <div class="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-700 tabular-nums">
                <span class="font-semibold text-slate-950">{{ pt.bucket.fullLabel }}</span>
                <span class="text-slate-300">/</span>
                <span class="text-[var(--brand-primary,#032679)] font-semibold">
                  {{ seriesLabels().primary }}: {{ seriesLabels().isCurrency ? '৳' : '' }}{{ pt.val1 | number:'1.0-0' }}
                </span>
                <span class="text-slate-300">/</span>
                <span class="text-[var(--brand-accent,#f37700)] font-semibold">
                  {{ seriesLabels().secondary }}: {{ seriesLabels().isCurrency ? '৳' : '' }}{{ pt.val2 | number:'1.0-0' }}
                </span>
                <span class="text-slate-300">/</span>
                <span class="text-slate-500">{{ pt.bucket.orders }} {{ i18n.bi('orders', 'অর্ডার') }}</span>
              </div>
            } @else {
              <span class="text-[11px] text-slate-400">
                {{ i18n.bi('Hover or click any point on the graph to inspect exact numbers', 'সঠিক সংখ্যা দেখতে গ্রাফের যেকোনো বিন্দুতে হোভার বা ক্লিক করুন') }}
              </span>
            }
          </div>

          <!-- Responsive Interactive SVG Area/Line Chart -->
          <div class="relative mt-4 w-full overflow-x-auto">
            <div class="min-w-[540px]">
              <svg
                viewBox="0 0 820 270"
                class="w-full h-[250px] sm:h-[270px] select-none overflow-visible"
                role="img"
                aria-label="Store analytics performance trend chart"
                (mouseleave)="hoveredBucketIdx.set(null)"
              >
                <defs>
                  <linearGradient id="analyticsPrimaryArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="var(--brand-primary, #032679)" stop-opacity="0.22" />
                    <stop offset="100%" stop-color="var(--brand-primary, #032679)" stop-opacity="0.01" />
                  </linearGradient>
                  <linearGradient id="analyticsAccentArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="var(--brand-accent, #f37700)" stop-opacity="0.20" />
                    <stop offset="100%" stop-color="var(--brand-accent, #f37700)" stop-opacity="0.01" />
                  </linearGradient>
                </defs>

                <!-- Horizontal Gridlines + Y-Axis Labels -->
                @for (grid of trendGeometry().yTicks; track grid.y) {
                  <line
                    x1="56"
                    [attr.y1]="grid.y"
                    x2="796"
                    [attr.y2]="grid.y"
                    stroke="#e2e8f0"
                    stroke-width="1"
                    stroke-dasharray="4 4"
                  />
                  <text
                    x="48"
                    [attr.y]="grid.y + 4"
                    text-anchor="end"
                    fill="#64748b"
                    font-size="10.5"
                    class="font-mono tabular-nums"
                  >
                    {{ grid.label }}
                  </text>
                }

                <!-- Baseline Axis -->
                <line x1="56" y1="226" x2="796" y2="226" stroke="#cbd5e1" stroke-width="1" />

                <!-- Area Fills -->
                @if (trendGeometry().areaPath1) {
                  <path [attr.d]="trendGeometry().areaPath1" fill="url(#analyticsPrimaryArea)" />
                }
                @if (trendGeometry().areaPath2) {
                  <path [attr.d]="trendGeometry().areaPath2" fill="url(#analyticsAccentArea)" />
                }

                <!-- Primary & Secondary Smooth Trend Lines -->
                @if (trendGeometry().linePath1) {
                  <path
                    [attr.d]="trendGeometry().linePath1"
                    fill="none"
                    stroke="var(--brand-primary, #032679)"
                    stroke-width="2.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                }
                @if (trendGeometry().linePath2) {
                  <path
                    [attr.d]="trendGeometry().linePath2"
                    fill="none"
                    stroke="var(--brand-accent, #f37700)"
                    stroke-width="2.3"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                }

                <!-- Vertical Hover Guide Line -->
                @if (activeInspectPoint(); as activePt) {
                  <line
                    [attr.x1]="activePt.x"
                    y1="20"
                    [attr.x2]="activePt.x"
                    y2="226"
                    stroke="#94a3b8"
                    stroke-width="1"
                    stroke-dasharray="3 3"
                  />
                }

                <!-- Interactive Hit Zones & Data Nodes -->
                @for (pt of trendGeometry().points; track pt.bucket.label; let idx = $index) {
                  <g
                    class="cursor-pointer"
                    (mouseenter)="hoveredBucketIdx.set(idx)"
                    (click)="hoveredBucketIdx.set(idx)"
                  >
                    <!-- Invisible wide hit column -->
                    <rect
                      [attr.x]="pt.x - trendGeometry().hitHalfWidth"
                      y="16"
                      [attr.width]="trendGeometry().hitHalfWidth * 2"
                      height="218"
                      fill="transparent"
                    />

                    <!-- Primary Node -->
                    <circle
                      [attr.cx]="pt.x"
                      [attr.cy]="pt.y1"
                      [attr.r]="hoveredBucketIdx() === idx ? 5.5 : 3.5"
                      fill="#ffffff"
                      stroke="var(--brand-primary, #032679)"
                      [attr.stroke-width]="hoveredBucketIdx() === idx ? 2.6 : 2"
                      class="transition-all duration-150"
                    />

                    <!-- Secondary Node -->
                    <circle
                      [attr.cx]="pt.x"
                      [attr.cy]="pt.y2"
                      [attr.r]="hoveredBucketIdx() === idx ? 5 : 3.2"
                      fill="#ffffff"
                      stroke="var(--brand-accent, #f37700)"
                      [attr.stroke-width]="hoveredBucketIdx() === idx ? 2.4 : 1.8"
                      class="transition-all duration-150"
                    />

                    <!-- X-Axis Label -->
                    <text
                      [attr.x]="pt.x"
                      y="248"
                      text-anchor="middle"
                      [attr.fill]="hoveredBucketIdx() === idx ? '#0f172a' : '#64748b'"
                      [attr.font-weight]="hoveredBucketIdx() === idx ? '700' : '500'"
                      font-size="10.5"
                      class="font-mono"
                    >
                      {{ pt.bucket.label }}
                    </text>
                  </g>
                }
              </svg>
            </div>
          </div>

          @if (filteredOrders().length === 0) {
            <div class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <span>
                {{ i18n.bi('No orders recorded in this timeframe yet. Share your storefront or test checkout to populate live graphs.', 'এই সময়ে এখনও কোনো অর্ডার নেই। লাইভ গ্রাফ দেখতে স্টোরফ্রন্ট লিংক শেয়ার করুন অথবা টেস্ট অর্ডার করুন।') }}
              </span>
              @if (saas.activeTenant(); as t) {
                <a
                  [routerLink]="['/store', t.slug]"
                  class="inline-flex items-center gap-1 font-semibold text-[var(--brand-primary,#032679)] hover:text-[var(--brand-accent,#f37700)] whitespace-nowrap"
                >
                  <span>{{ i18n.bi('Open Storefront', 'স্টোরফ্রন্ট খুলুন') }}</span>
                  <mat-icon class="!text-[15px] !w-4 !h-4">open_in_new</mat-icon>
                </a>
              }
            </div>
          }
        </section>

        <!-- SECONDARY ROW: Fulfillment Funnel + Interactive Multi-Mode Donut Breakdown -->
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <!-- Left (7 cols): Order Conversion & Fulfillment Funnel -->
          <section class="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-bold text-slate-950">
                  {{ i18n.bi('Order Conversion & Fulfillment Funnel', 'অর্ডার কনভার্সন ও ডেলিভারি ফানেল') }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-500">
                  {{ i18n.bi('Drop-off from storefront intent through courier delivery', 'চেকআউট থেকে সফল ডেলিভারি পর্যন্ত প্রতিটি ধাপের চিত্র') }}
                </p>
              </div>
              <a
                routerLink="/admin/orders"
                class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary,#032679)] hover:text-[var(--brand-accent,#f37700)] whitespace-nowrap"
              >
                <span>{{ i18n.bi('Manage Orders', 'অর্ডার দেখুন') }}</span>
                <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
              </a>
            </div>

            <div class="mt-5 space-y-3.5">
              @for (stage of funnelStages(); track stage.id) {
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-3 text-xs">
                    <div class="min-w-0">
                      <span class="font-semibold text-slate-900">{{ stage.label }}</span>
                      <span class="mx-1.5 text-slate-300">·</span>
                      <span class="text-[11px] text-slate-500">{{ stage.subText }}</span>
                    </div>
                    <div class="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                      <strong class="text-slate-950">{{ stage.count }}</strong>
                      <span class="text-slate-400"> ({{ stage.pctOfTop }}%)</span>
                      <span class="mx-1 text-slate-300">·</span>
                      <span>৳{{ stage.valueBdt | number:'1.0-0' }}</span>
                    </div>
                  </div>
                  <div class="h-3 w-full overflow-hidden rounded-md bg-slate-100">
                    <div
                      class="h-full rounded-md transition-all duration-300"
                      [class]="stage.barColor"
                      [style.width.%]="stage.pctOfTop"
                    ></div>
                  </div>
                </div>
              }
            </div>

            <!-- Funnel Exception Summary -->
            <div class="mt-5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 font-mono tabular-nums">
              <span>
                {{ i18n.bi('Cancelled', 'বাতিল') }}:
                <strong class="text-red-600">{{ summaryKpis().cancelledCount }}</strong>
              </span>
              <span>
                {{ i18n.bi('Returned', 'রিটার্ন') }}:
                <strong class="text-amber-700">{{ summaryKpis().returnedCount }}</strong>
              </span>
              <span>
                {{ i18n.bi('Abandoned Carts', 'অসম্পূর্ণ কার্ট') }}:
                <strong class="text-slate-900">{{ summaryKpis().incompleteCount }} (৳{{ summaryKpis().incompleteValue | number:'1.0-0' }})</strong>
              </span>
            </div>
          </section>

          <!-- Right (5 cols): Interactive Multi-View Donut Chart -->
          <section class="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-bold text-slate-950">
                  {{ i18n.bi('Distribution Breakdown', 'বিস্তারিত বিভাজন') }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-500">
                  {{ i18n.bi('Hover segments to inspect share', 'অংশ দেখতে সেগমেন্টে হোভার করুন') }}
                </p>
              </div>

              <!-- Interactive Donut Mode Switcher -->
              <div class="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                @for (tab of breakdownTabs; track tab.id) {
                  <button
                    type="button"
                    (click)="selectBreakdownTab(tab.id)"
                    class="rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap"
                    [class]="
                      breakdownTab() === tab.id
                        ? 'bg-white text-[var(--brand-primary,#032679)] font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    "
                  >
                    {{ i18n.bi(tab.en, tab.bn) }}
                  </button>
                }
              </div>
            </div>

            <div class="mt-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
              <!-- Interactive SVG Donut -->
              <div class="relative h-44 w-44 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 140 140"
                  class="h-full w-full -rotate-90"
                  role="img"
                  aria-label="Analytics distribution donut chart"
                  (mouseleave)="hoveredSliceIdx.set(null)"
                >
                  <circle cx="70" cy="70" r="52" fill="none" stroke="#f1f5f9" stroke-width="18" />
                  @for (slice of activeDonutSlices(); track slice.id; let idx = $index) {
                    <circle
                      cx="70"
                      cy="70"
                      r="52"
                      fill="none"
                      [attr.stroke]="slice.color"
                      [attr.stroke-width]="hoveredSliceIdx() === idx ? 21 : 18"
                      [attr.stroke-dasharray]="slice.dashArray"
                      [attr.stroke-dashoffset]="slice.dashOffset"
                      class="cursor-pointer transition-all duration-150"
                      (mouseenter)="hoveredSliceIdx.set(idx)"
                      (click)="hoveredSliceIdx.set(idx)"
                    />
                  }
                </svg>

                <!-- Donut Center Readout -->
                <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  @if (focusedSlice(); as fs) {
                    <span class="font-mono text-lg font-bold text-slate-950 tabular-nums">{{ fs.pct }}%</span>
                    <span class="text-[10.5px] font-semibold text-slate-700 truncate max-w-[92px]">{{ fs.label }}</span>
                    <span class="font-mono text-[10px] text-slate-500 tabular-nums">৳{{ fs.valueBdt | number:'1.0-0' }}</span>
                  } @else {
                    <span class="font-mono text-xl font-bold text-slate-950 tabular-nums">{{ donutCenterSummary().count }}</span>
                    <span class="text-[10.5px] font-medium text-slate-500">{{ donutCenterSummary().label }}</span>
                  }
                </div>
              </div>

              <!-- Interactive Legend -->
              <div class="flex-1 w-full space-y-2 text-xs">
                @if (activeDonutSlices().length === 0) {
                  <p class="text-slate-500">
                    {{ i18n.bi('No records found for this breakdown yet.', 'এই বিভাজনের জন্য এখনও কোনো তথ্য নেই।') }}
                  </p>
                } @else {
                  @for (slice of activeDonutSlices(); track slice.id; let idx = $index) {
                    <button
                      type="button"
                      (mouseenter)="hoveredSliceIdx.set(idx)"
                      (mouseleave)="hoveredSliceIdx.set(null)"
                      (click)="hoveredSliceIdx.set(idx)"
                      class="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors"
                      [class]="hoveredSliceIdx() === idx ? 'bg-slate-100' : 'hover:bg-slate-50'"
                    >
                      <span class="inline-flex items-center gap-2 min-w-0">
                        <span class="h-2.5 w-2.5 rounded-xs shrink-0" [style.background-color]="slice.color"></span>
                        <span class="truncate font-medium text-slate-700">{{ slice.label }}</span>
                      </span>
                      <span class="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                        {{ slice.count }} · {{ slice.pct }}%
                      </span>
                    </button>
                  }
                }
              </div>
            </div>

            <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
              <span>{{ i18n.bi('Total Tracked Value', 'মোট ভ্যালু') }}</span>
              <strong class="text-slate-950">৳{{ donutCenterSummary().totalBdt | number:'1.0-0' }}</strong>
            </div>
          </section>
        </div>

        <!-- TERTIARY ROW: Revenue vs Cost & Expenses Bar Chart + Top Performing Products -->
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <!-- Left (6 cols): Revenue vs COGS/Expense Grouped Vertical Bar Graph -->
          <section class="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-bold text-slate-950">
                  {{ i18n.bi('Revenue vs Cost & Expenses', 'বিক্রয় বনাম ক্রয়মূল্য ও খরচ') }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-500">
                  {{ i18n.bi('Side-by-side financial margin per period bucket', 'প্রতিটি সময়কালে বিক্রয়, খরচ ও লাভের তুলনা') }}
                </p>
              </div>
              <a
                routerLink="/admin/accounts/ledger"
                class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary,#032679)] hover:text-[var(--brand-accent,#f37700)] whitespace-nowrap"
              >
                <span>{{ i18n.bi('Open Ledger', 'লেজার দেখুন') }}</span>
                <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
              </a>
            </div>

            <div class="mt-4 flex items-center gap-4 text-[11px] text-slate-600">
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-xs bg-[var(--brand-primary,#032679)]"></span>
                <span>{{ i18n.bi('Revenue', 'বিক্রয়') }}</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-xs bg-slate-400"></span>
                <span>{{ i18n.bi('COGS + Ops', 'ক্রয় ও খরচ') }}</span>
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-xs bg-emerald-600"></span>
                <span>{{ i18n.bi('Profit', 'লাভ') }}</span>
              </span>
            </div>

            <div class="mt-4 h-48 flex items-end gap-2 border-b border-l border-slate-200 px-3 pt-4 pb-1">
              @for (bar of comparisonBars(); track bar.label) {
                <div class="flex-1 h-full flex flex-col justify-end items-center min-w-0 group">
                  <div class="w-full max-w-[44px] h-full flex items-end justify-center gap-0.5">
                    <div
                      class="w-1/3 rounded-t bg-[var(--brand-primary,#032679)] transition-all duration-200 group-hover:opacity-85"
                      [style.height.%]="bar.revPct"
                      [title]="bar.label + ' Revenue: ৳' + bar.revenue"
                    ></div>
                    <div
                      class="w-1/3 rounded-t bg-slate-400 transition-all duration-200 group-hover:opacity-85"
                      [style.height.%]="bar.costPct"
                      [title]="bar.label + ' COGS + Expenses: ৳' + bar.costAndExp"
                    ></div>
                    <div
                      class="w-1/3 rounded-t bg-emerald-600 transition-all duration-200 group-hover:opacity-85"
                      [style.height.%]="bar.profPct"
                      [title]="bar.label + ' Profit: ৳' + bar.profit"
                    ></div>
                  </div>
                </div>
              }
            </div>

            <div class="mt-2 flex items-center gap-2 px-3">
              @for (bar of comparisonBars(); track bar.label) {
                <span class="flex-1 text-center font-mono text-[10px] text-slate-500 truncate">{{ bar.label }}</span>
              }
            </div>

            <div class="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono tabular-nums">
              <span>{{ i18n.bi('COGS', 'ক্রয়মূল্য') }}: <strong class="text-slate-900">৳{{ summaryKpis().totalCogs | number:'1.0-0' }}</strong></span>
              <span>{{ i18n.bi('Expenses', 'খরচ') }}: <strong class="text-slate-900">৳{{ summaryKpis().expensesBdt | number:'1.0-0' }}</strong></span>
              <span>{{ i18n.bi('Wallet Cash', 'ওয়ালেট') }}: <strong class="text-emerald-700">৳{{ tenantErp.totalWalletLiquidityBdt() | number:'1.0-0' }}</strong></span>
            </div>
          </section>

          <!-- Right (6 cols): Top Performing Products Revenue Bar Table -->
          <section class="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-bold text-slate-950">
                  {{ i18n.bi('Top Performing Products', 'শীর্ষ পারফর্মিং পণ্য') }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-500">
                  {{ topProducts().length > 0 && topProducts()[0].isStockFallback
                    ? i18n.bi('Catalog retail valuation preview until orders arrive', 'অর্ডার আসার আগ পর্যন্ত ক্যাটালগ স্টক ভ্যালুয়েশন প্রিভিউ')
                    : i18n.bi('Ranked by valid order revenue & gross margin', 'বৈধ অর্ডার বিক্রয় ও গ্রস লাভের ভিত্তিতে তালিকা') }}
                </p>
              </div>
              <a
                routerLink="/admin/products"
                class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary,#032679)] hover:text-[var(--brand-accent,#f37700)] whitespace-nowrap"
              >
                <span>{{ i18n.bi('All Products', 'সকল পণ্য') }}</span>
                <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
              </a>
            </div>

            @if (topProducts().length === 0) {
              <div class="my-auto py-10 text-center text-xs text-slate-500">
                <p>{{ i18n.bi('No products in catalog yet. Add products to track SKU-level sales velocity.', 'ক্যাটালগে এখনও কোনো পণ্য নেই। পণ্যের পারফরম্যান্স দেখতে পণ্য যোগ করুন।') }}</p>
                <a
                  routerLink="/admin/products"
                  class="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-primary,#032679)] hover:bg-slate-50"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
                  <span>{{ i18n.bi('Add First Product', 'প্রথম পণ্য যোগ করুন') }}</span>
                </a>
              </div>
            } @else {
              <div class="mt-4 space-y-3.5">
                @for (prod of topProducts(); track prod.id) {
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between gap-3 text-xs">
                      <span class="font-semibold text-slate-900 truncate">{{ prod.name }}</span>
                      <span class="font-mono text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                        <strong class="text-[var(--brand-primary,#032679)]">৳{{ prod.revenue | number:'1.0-0' }}</strong>
                        <span class="mx-1 text-slate-300">·</span>
                        <span>{{ prod.units }} {{ prod.isStockFallback ? i18n.bi('in stock', 'স্টক') : i18n.bi('sold', 'বিক্রিত') }}</span>
                        <span class="mx-1 text-slate-300">·</span>
                        <span class="text-emerald-700">{{ prod.marginPct }}%</span>
                      </span>
                    </div>
                    <div class="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        class="h-full rounded-full gradient-brand transition-all duration-300"
                        [style.width.%]="prod.sharePct"
                      ></div>
                    </div>
                  </div>
                }
              </div>
            }

            <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
              <span>{{ i18n.bi('Active SKUs', 'সক্রিয় পণ্য') }}: <strong class="text-slate-900">{{ tenantAdmin.products().length }}</strong></span>
              <span>{{ i18n.bi('Stock Retail Value', 'স্টক বিক্রয়মূল্য') }}: <strong class="text-slate-900">৳{{ tenantErp.assetRetailValuationBdt() | number:'1.0-0' }}</strong></span>
            </div>
          </section>
        </div>
      }
    </div>
  `,
})
export class AdminAnalyticsPage {
  private readonly platformId = inject(PLATFORM_ID);
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly tenantErp = inject(TenantErpService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);

  readonly dateRange = signal<AnalyticsRange>('30D');
  readonly trendMode = signal<TrendMode>('REVENUE_PROFIT');
  readonly breakdownTab = signal<BreakdownTab>('STATUS');
  readonly hoveredBucketIdx = signal<number | null>(null);
  readonly hoveredSliceIdx = signal<number | null>(null);

  readonly ranges: { id: AnalyticsRange; en: string; bn: string }[] = [
    { id: 'TODAY', en: 'Today', bn: 'আজ' },
    { id: '7D', en: '7D', bn: '৭ দিন' },
    { id: '30D', en: '30D', bn: '৩০ দিন' },
    { id: '6M', en: '6M', bn: '৬ মাস' },
    { id: 'ALL', en: 'All Time', bn: 'সব সময়' },
  ];

  readonly trendModes: { id: TrendMode; en: string; bn: string }[] = [
    { id: 'REVENUE_PROFIT', en: 'Revenue & Profit', bn: 'বিক্রয় ও লাভ' },
    { id: 'ORDERS_DELIVERED', en: 'Orders & Delivered', bn: 'অর্ডার ও ডেলিভারি' },
    { id: 'SALES_COGS', en: 'Sales & COGS', bn: 'বিক্রয় ও ক্রয়মূল্য' },
  ];

  readonly breakdownTabs: { id: BreakdownTab; en: string; bn: string }[] = [
    { id: 'STATUS', en: 'Status', bn: 'স্ট্যাটাস' },
    { id: 'PAYMENT', en: 'Payment', bn: 'পেমেন্ট' },
    { id: 'CATEGORY', en: 'Category', bn: 'ক্যাটাগরি' },
  ];

  private readonly cutoffMs = computed<number | null>(() => {
    const r = this.dateRange();
    if (r === 'ALL') return null;
    const now = new Date();
    if (r === 'TODAY') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (r === '7D') return Date.now() - 7 * 86_400_000;
    if (r === '30D') return Date.now() - 30 * 86_400_000;
    return new Date(now.getFullYear(), now.getMonth() - 5, 1).getTime();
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

  readonly filteredIncomplete = computed(() => {
    const cutoff = this.cutoffMs();
    const list = this.tenantAdmin.incompleteOrders();
    if (!cutoff) return list;
    return list.filter((i) => {
      const ms = toTimestampMs(i.createdAt);
      return ms === null || ms >= cutoff;
    });
  });

  readonly filteredExpensesBdt = computed(() => {
    const cutoff = this.cutoffMs();
    return this.tenantErp
      .ledgerEntries()
      .filter((e) => {
        if (e.entryType !== 'EXPENSE') return false;
        if (!cutoff) return true;
        const ms = toTimestampMs(e.createdAt);
        return ms === null || ms >= cutoff;
      })
      .reduce((acc, e) => acc + (e.amountBdt || 0), 0);
  });

  readonly filteredDamageLossBdt = computed(() => {
    const cutoff = this.cutoffMs();
    return this.tenantErp
      .damages()
      .filter((d) => {
        if (!cutoff) return true;
        const ms = toTimestampMs(d.createdAt);
        return ms === null || ms >= cutoff;
      })
      .reduce((acc, d) => acc + (d.totalLossBdt || 0), 0);
  });

  readonly summaryKpis = computed(() => {
    const orders = this.filteredOrders();
    const valid = orders.filter((o) => o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'RETURN');
    const delivered = orders.filter((o) => o.orderStatus === 'DELIVERED');
    const cancelled = orders.filter((o) => o.orderStatus === 'CANCELLED');
    const returned = orders.filter((o) => o.orderStatus === 'RETURN');
    const incompleteActive = this.filteredIncomplete().filter((i) => i.status !== 'RECOVERED');

    const validRevenue = valid.reduce((acc, o) => acc + (o.subtotalSaleSnapshot || o.grandTotal || 0), 0);
    const totalCogs = valid.reduce((acc, o) => acc + (o.subtotalCostSnapshot || 0), 0);
    const grossProfit = Math.max(0, validRevenue - totalCogs);
    const expensesBdt = this.filteredExpensesBdt();
    const damageLoss = this.filteredDamageLossBdt();
    const netProfit = grossProfit - expensesBdt - damageLoss;
    const marginPct = validRevenue > 0 ? Math.round((grossProfit / validRevenue) * 100) : 0;
    const aov = valid.length > 0 ? Math.round(valid.reduce((acc, o) => acc + (o.grandTotal || 0), 0) / valid.length) : 0;

    const resolvedCount = delivered.length + cancelled.length + returned.length;
    const deliverySuccessPct =
      resolvedCount > 0
        ? Math.round((delivered.length / resolvedCount) * 100)
        : orders.length > 0
          ? Math.round((valid.length / orders.length) * 100)
          : 0;
    const cancelReturnPct =
      orders.length > 0 ? Math.round(((cancelled.length + returned.length) / orders.length) * 100) : 0;

    const totalIntents = orders.length + incompleteActive.length;
    const checkoutConvPct = totalIntents > 0 ? Math.round((orders.length / totalIntents) * 100) : 0;
    const avgFraudScore =
      orders.length > 0
        ? Math.round(orders.reduce((acc, o) => acc + (o.fraudSuccessRate ?? 100), 0) / orders.length)
        : 100;

    const incompleteValue = incompleteActive.reduce((acc, i) => acc + (i.estimatedTotal || 0), 0);

    return {
      validRevenue,
      validOrderCount: valid.length,
      totalCogs,
      grossProfit,
      netProfit,
      expensesBdt,
      marginPct,
      aov,
      deliveredCount: delivered.length,
      cancelledCount: cancelled.length,
      returnedCount: returned.length,
      deliverySuccessPct,
      cancelReturnPct,
      checkoutConvPct,
      avgFraudScore,
      incompleteCount: incompleteActive.length,
      incompleteValue,
    };
  });

  readonly trendBuckets = computed<TrendBucket[]>(() => {
    const r = this.dateRange();
    const now = new Date();
    const buckets: TrendBucket[] = [];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    if (r === 'TODAY') {
      const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      for (let slot = 0; slot < 8; slot++) {
        const hStart = slot * 3;
        const hEnd = hStart + 3;
        const label = `${String(hStart).padStart(2, '0')}:00`;
        buckets.push({
          label,
          fullLabel: `${label} - ${String(hEnd).padStart(2, '0')}:00`,
          start: dayStart + hStart * 3_600_000,
          end: dayStart + hEnd * 3_600_000,
          revenue: 0,
          profit: 0,
          cogs: 0,
          expenses: 0,
          orders: 0,
          delivered: 0,
        });
      }
    } else if (r === '7D') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const start = d.getTime();
        buckets.push({
          label: dayNames[d.getDay()],
          fullLabel: `${dayNames[d.getDay()]}, ${d.getDate()} ${monthNames[d.getMonth()]}`,
          start,
          end: start + 86_400_000,
          revenue: 0,
          profit: 0,
          cogs: 0,
          expenses: 0,
          orders: 0,
          delivered: 0,
        });
      }
    } else if (r === '30D') {
      // 10 crisp 3-day buckets across last 30 days
      for (let i = 9; i >= 0; i--) {
        const endD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 3 + 1);
        const startD = new Date(endD.getTime() - 3 * 86_400_000);
        const label = `${startD.getDate()} ${monthNames[startD.getMonth()]}`;
        buckets.push({
          label,
          fullLabel: `${label} - ${endD.getDate()} ${monthNames[endD.getMonth()]}`,
          start: startD.getTime(),
          end: endD.getTime(),
          revenue: 0,
          profit: 0,
          cogs: 0,
          expenses: 0,
          orders: 0,
          delivered: 0,
        });
      }
    } else {
      const monthCount = r === '6M' ? 6 : 8;
      for (let i = monthCount - 1; i >= 0; i--) {
        const startD = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const endD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const label = `${monthNames[startD.getMonth()]} '${String(startD.getFullYear()).slice(-2)}`;
        buckets.push({
          label,
          fullLabel: `${monthNames[startD.getMonth()]} ${startD.getFullYear()}`,
          start: startD.getTime(),
          end: endD.getTime(),
          revenue: 0,
          profit: 0,
          cogs: 0,
          expenses: 0,
          orders: 0,
          delivered: 0,
        });
      }
    }

    const orders = this.filteredOrders();
    for (const o of orders) {
      const ms = toTimestampMs(o.createdAt) ?? Date.now();
      const bucket = buckets.find((b) => ms >= b.start && ms < b.end) ?? buckets[buckets.length - 1];
      if (!bucket) continue;
      bucket.orders += 1;
      if (o.orderStatus === 'DELIVERED') bucket.delivered += 1;
      if (o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'RETURN') {
        const rev = o.subtotalSaleSnapshot || o.grandTotal || 0;
        const cogs = o.subtotalCostSnapshot || 0;
        bucket.revenue += rev;
        bucket.cogs += cogs;
        bucket.profit += Math.max(0, rev - cogs);
      }
    }

    for (const entry of this.tenantErp.ledgerEntries()) {
      if (entry.entryType !== 'EXPENSE') continue;
      const ms = toTimestampMs(entry.createdAt);
      if (ms === null) continue;
      const bucket = buckets.find((b) => ms >= b.start && ms < b.end);
      if (bucket) {
        bucket.expenses += entry.amountBdt || 0;
      }
    }

    return buckets;
  });

  readonly seriesLabels = computed(() => {
    const mode = this.trendMode();
    if (mode === 'ORDERS_DELIVERED') {
      return {
        primary: this.i18n.bi('Total Orders', 'মোট অর্ডার'),
        secondary: this.i18n.bi('Delivered', 'ডেলিভার্ড'),
        isCurrency: false,
      };
    }
    if (mode === 'SALES_COGS') {
      return {
        primary: this.i18n.bi('Valid Sales', 'বিক্রয়'),
        secondary: this.i18n.bi('Product COGS', 'ক্রয়মূল্য'),
        isCurrency: true,
      };
    }
    return {
      primary: this.i18n.bi('Sales Revenue', 'বিক্রয় রাজস্ব'),
      secondary: this.i18n.bi('Est. Gross Profit', 'গ্রস লাভ'),
      isCurrency: true,
    };
  });

  readonly activeTrendSubtitle = computed(() => {
    const mode = this.trendMode();
    if (mode === 'ORDERS_DELIVERED') {
      return this.i18n.bi('Placed order velocity compared with completed deliveries', 'মোট অর্ডার ও সফল ডেলিভারির গতিপথ');
    }
    if (mode === 'SALES_COGS') {
      return this.i18n.bi('Gross revenue plotted against cost of goods sold', 'মোট বিক্রয়ের সাথে পণ্য ক্রয়মূল্যের তুলনা');
    }
    return this.i18n.bi('Valid order revenue and estimated gross profit over time', 'সময়ের সাথে বিক্রয় রাজস্ব ও গ্রস লাভের প্রবণতা');
  });

  readonly trendGeometry = computed(() => {
    const buckets = this.trendBuckets();
    const mode = this.trendMode();
    const isCurrency = mode !== 'ORDERS_DELIVERED';
    const leftX = 68;
    const rightX = 786;
    const topY = 24;
    const bottomY = 226;
    const plotH = bottomY - topY;

    const rawValues = buckets.map((b) => {
      if (mode === 'ORDERS_DELIVERED') return { v1: b.orders, v2: b.delivered };
      if (mode === 'SALES_COGS') return { v1: b.revenue, v2: b.cogs };
      return { v1: b.revenue, v2: b.profit };
    });

    const peak = Math.max(isCurrency ? 1000 : 4, ...rawValues.map((r) => Math.max(r.v1, r.v2)));
    const niceMax = isCurrency ? Math.ceil(peak / 500) * 500 : Math.ceil(peak / 2) * 2;
    const stepX = buckets.length > 1 ? (rightX - leftX) / (buckets.length - 1) : 0;

    const points: SvgPoint[] = buckets.map((bucket, idx) => {
      const rv = rawValues[idx];
      const x = buckets.length > 1 ? leftX + idx * stepX : (leftX + rightX) / 2;
      const y1 = bottomY - (rv.v1 / niceMax) * plotH;
      const y2 = bottomY - (rv.v2 / niceMax) * plotH;
      return { x, y1, y2, val1: rv.v1, val2: rv.v2, bucket };
    });

    const pts1 = points.map((p) => ({ x: p.x, y: p.y1 }));
    const pts2 = points.map((p) => ({ x: p.x, y: p.y2 }));

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const y = bottomY - ratio * plotH;
      return {
        y,
        label: formatCompactAxis(niceMax * ratio, isCurrency),
      };
    });

    return {
      points,
      yTicks,
      linePath1: buildSmoothPath(pts1),
      areaPath1: buildAreaPath(pts1, bottomY),
      linePath2: buildSmoothPath(pts2),
      areaPath2: buildAreaPath(pts2, bottomY),
      hitHalfWidth: Math.max(16, Math.min(44, stepX > 0 ? stepX / 2 : 40)),
    };
  });

  readonly activeInspectPoint = computed<SvgPoint | null>(() => {
    const idx = this.hoveredBucketIdx();
    if (idx === null) return null;
    return this.trendGeometry().points[idx] ?? null;
  });

  readonly funnelStages = computed<FunnelStage[]>(() => {
    const orders = this.filteredOrders();
    const incomplete = this.filteredIncomplete().filter((i) => i.status !== 'RECOVERED');
    const totalIntentCount = orders.length + incomplete.length;
    const totalIntentValue =
      orders.reduce((acc, o) => acc + (o.grandTotal || 0), 0) +
      incomplete.reduce((acc, i) => acc + (i.estimatedTotal || 0), 0);

    const confirmedOrBeyond = orders.filter(
      (o) =>
        o.orderStatus === 'CONFIRMED' ||
        o.orderStatus === 'SENT_TO_COURIER' ||
        o.orderStatus === 'SHIPPED' ||
        o.orderStatus === 'DELIVERED',
    );
    const courierOrBeyond = orders.filter(
      (o) => o.orderStatus === 'SENT_TO_COURIER' || o.orderStatus === 'SHIPPED' || o.orderStatus === 'DELIVERED',
    );
    const delivered = orders.filter((o) => o.orderStatus === 'DELIVERED');

    const denom = Math.max(1, totalIntentCount);
    const pct = (n: number) => Math.round((n / denom) * 100);
    const sum = (list: typeof orders) => list.reduce((acc, o) => acc + (o.grandTotal || 0), 0);

    return [
      {
        id: 'intent',
        label: this.i18n.bi('Checkout Intents', 'চেকআউট ইন্টেন্ট'),
        subText: this.i18n.bi('Orders + incomplete checkouts', 'অর্ডার + অসম্পূর্ণ চেকআউট'),
        count: totalIntentCount,
        valueBdt: totalIntentValue,
        pctOfTop: totalIntentCount > 0 ? 100 : 0,
        barColor: 'bg-slate-400',
      },
      {
        id: 'placed',
        label: this.i18n.bi('Orders Placed', 'অর্ডার প্লেসড'),
        subText: this.i18n.bi('Submitted from storefront', 'স্টোরফ্রন্ট থেকে প্রাপ্ত'),
        count: orders.length,
        valueBdt: sum(orders),
        pctOfTop: pct(orders.length),
        barColor: 'bg-[var(--brand-primary,#032679)]',
      },
      {
        id: 'confirmed',
        label: this.i18n.bi('Confirmed', 'কনফার্মড'),
        subText: this.i18n.bi('Verified & ready to ship', 'ভেরিফাইড ও প্রস্তুত'),
        count: confirmedOrBeyond.length,
        valueBdt: sum(confirmedOrBeyond),
        pctOfTop: pct(confirmedOrBeyond.length),
        barColor: 'bg-sky-600',
      },
      {
        id: 'courier',
        label: this.i18n.bi('Courier Dispatched', 'কুরিয়ারে প্রেরিত'),
        subText: this.i18n.bi('Handed to delivery partner', 'ডেলিভারি পার্টনারে হস্তান্তর'),
        count: courierOrBeyond.length,
        valueBdt: sum(courierOrBeyond),
        pctOfTop: pct(courierOrBeyond.length),
        barColor: 'bg-[var(--brand-accent,#f37700)]',
      },
      {
        id: 'delivered',
        label: this.i18n.bi('Delivered', 'ডেলিভার্ড'),
        subText: this.i18n.bi('Completed COD / Paid', 'সফল ডেলিভারি সম্পন্ন'),
        count: delivered.length,
        valueBdt: sum(delivered),
        pctOfTop: pct(delivered.length),
        barColor: 'bg-emerald-600',
      },
    ];
  });

  readonly activeDonutSlices = computed<DonutSlice[]>(() => {
    const tab = this.breakdownTab();
    const orders = this.filteredOrders();
    const rawMap = new Map<string, { label: string; count: number; valueBdt: number }>();

    if (tab === 'STATUS') {
      const labels: Record<string, string> = {
        DELIVERED: this.i18n.bi('Delivered', 'ডেলিভার্ড'),
        CONFIRMED: this.i18n.bi('Confirmed', 'কনফার্মড'),
        SENT_TO_COURIER: this.i18n.bi('In Courier', 'কুরিয়ারে'),
        SHIPPED: this.i18n.bi('Shipped', 'শিপড'),
        PENDING: this.i18n.bi('Pending', 'পেন্ডিং'),
        HOLD: this.i18n.bi('On Hold', 'হোল্ড'),
        CANCELLED: this.i18n.bi('Cancelled', 'বাতিল'),
        RETURN: this.i18n.bi('Returned', 'রিটার্ন'),
      };
      for (const o of orders) {
        const key = o.orderStatus || 'PENDING';
        const prev = rawMap.get(key) ?? { label: labels[key] || key, count: 0, valueBdt: 0 };
        prev.count += 1;
        prev.valueBdt += o.grandTotal || 0;
        rawMap.set(key, prev);
      }
    } else if (tab === 'PAYMENT') {
      for (const o of orders) {
        const key = o.paymentMethod || 'COD';
        const prev = rawMap.get(key) ?? { label: key, count: 0, valueBdt: 0 };
        prev.count += 1;
        prev.valueBdt += o.grandTotal || 0;
        rawMap.set(key, prev);
      }
    } else {
      const products = this.tenantAdmin.products();
      for (const p of products) {
        const key = p.categoryName?.trim() || this.i18n.bi('General', 'সাধারণ');
        const prev = rawMap.get(key) ?? { label: key, count: 0, valueBdt: 0 };
        prev.count += 1;
        prev.valueBdt += (p.stockQty || 0) * (p.salePrice || 0);
        rawMap.set(key, prev);
      }
    }

    const entries = Array.from(rawMap.entries())
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const totalCount = entries.reduce((acc, e) => acc + e.count, 0);
    if (totalCount === 0) return [];

    const palette = ['#032679', '#f37700', '#10b981', '#0284c7', '#6366f1', '#94a3b8'];
    const circumference = 2 * Math.PI * 52;
    let cumulative = 0;

    return entries.map((e, idx) => {
      const frac = e.count / totalCount;
      const arc = frac * circumference;
      const slice: DonutSlice = {
        id: e.id,
        label: e.label,
        count: e.count,
        valueBdt: e.valueBdt,
        pct: Math.round(frac * 100),
        color: palette[idx % palette.length],
        dashArray: `${arc} ${circumference - arc}`,
        dashOffset: -cumulative,
      };
      cumulative += arc;
      return slice;
    });
  });

  readonly focusedSlice = computed<DonutSlice | null>(() => {
    const idx = this.hoveredSliceIdx();
    if (idx === null) return null;
    return this.activeDonutSlices()[idx] ?? null;
  });

  readonly donutCenterSummary = computed(() => {
    const slices = this.activeDonutSlices();
    const count = slices.reduce((acc, s) => acc + s.count, 0);
    const totalBdt = slices.reduce((acc, s) => acc + s.valueBdt, 0);
    const tab = this.breakdownTab();
    const label =
      tab === 'CATEGORY'
        ? this.i18n.bi('Catalog SKUs', 'মোট পণ্য')
        : this.i18n.bi('Total Orders', 'মোট অর্ডার');
    return { count, totalBdt, label };
  });

  readonly comparisonBars = computed(() => {
    const buckets = this.trendBuckets().slice(-7);
    const maxVal = Math.max(
      1000,
      ...buckets.map((b) => Math.max(b.revenue, b.cogs + b.expenses, b.profit)),
    );
    return buckets.map((b) => {
      const costAndExp = b.cogs + b.expenses;
      return {
        label: b.label,
        revenue: b.revenue,
        costAndExp,
        profit: b.profit,
        revPct: b.revenue > 0 ? Math.max(6, Math.round((b.revenue / maxVal) * 100)) : 2,
        costPct: costAndExp > 0 ? Math.max(6, Math.round((costAndExp / maxVal) * 100)) : 2,
        profPct: b.profit > 0 ? Math.max(6, Math.round((b.profit / maxVal) * 100)) : 2,
      };
    });
  });

  readonly topProducts = computed<ProductPerformanceRow[]>(() => {
    const validOrders = this.filteredOrders().filter(
      (o) => o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'RETURN',
    );
    const map = new Map<string, { name: string; units: number; revenue: number; cost: number }>();

    for (const ord of validOrders) {
      for (const item of ord.items ?? []) {
        const key = item.productId || item.name;
        const prev = map.get(key) ?? { name: item.name, units: 0, revenue: 0, cost: 0 };
        prev.units += item.qty || 0;
        prev.revenue += (item.unitSaleSnapshot || 0) * (item.qty || 0);
        prev.cost += (item.unitCostSnapshot || 0) * (item.qty || 0);
        map.set(key, prev);
      }
    }

    if (map.size > 0) {
      const sorted = Array.from(map.entries())
        .map(([id, data]) => ({ id, ...data }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6);
      const peakRev = Math.max(1, sorted[0]?.revenue ?? 1);
      return sorted.map((item) => ({
        id: item.id,
        name: item.name,
        units: item.units,
        revenue: item.revenue,
        cost: item.cost,
        marginPct: item.revenue > 0 ? Math.round(((item.revenue - item.cost) / item.revenue) * 100) : 0,
        sharePct: Math.max(8, Math.round((item.revenue / peakRev) * 100)),
        isStockFallback: false,
      }));
    }

    const catalog = this.tenantAdmin.products();
    if (catalog.length === 0) return [];
    const sortedCatalog = [...catalog]
      .map((p) => ({
        id: p.id,
        name: p.name,
        units: p.stockQty || 0,
        revenue: (p.stockQty || 0) * (p.salePrice || 0),
        cost: (p.stockQty || 0) * (p.purchaseCost || 0),
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
    const peakVal = Math.max(1, sortedCatalog[0]?.revenue ?? 1);

    return sortedCatalog.map((item) => ({
      id: item.id,
      name: item.name,
      units: item.units,
      revenue: item.revenue,
      cost: item.cost,
      marginPct: item.revenue > 0 ? Math.round(((item.revenue - item.cost) / item.revenue) * 100) : 0,
      sharePct: Math.max(8, Math.round((item.revenue / peakVal) * 100)),
      isStockFallback: true,
    }));
  });

  selectRange(range: AnalyticsRange): void {
    this.dateRange.set(range);
    this.hoveredBucketIdx.set(null);
  }

  selectBreakdownTab(tab: BreakdownTab): void {
    this.breakdownTab.set(tab);
    this.hoveredSliceIdx.set(null);
  }

  exportCsv(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const rows = [
      ['Period', 'Orders', 'Delivered', 'Revenue (BDT)', 'COGS (BDT)', 'Gross Profit (BDT)', 'Expenses (BDT)'],
      ...this.trendBuckets().map((b) => [
        `"${b.fullLabel}"`,
        String(b.orders),
        String(b.delivered),
        String(Math.round(b.revenue)),
        String(Math.round(b.cogs)),
        String(Math.round(b.profit)),
        String(Math.round(b.expenses)),
      ]),
    ];
    const csvContent = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = this.saas.activeTenant()?.slug || 'store';
    a.href = url;
    a.download = `${slug}-analytics-${this.dateRange().toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast.show(
      this.i18n.bi('Analytics CSV exported', 'অ্যানালিটিক্স CSV ডাউনলোড হয়েছে'),
      `${slug}-analytics-${this.dateRange().toLowerCase()}.csv`,
      'success',
    );
  }
}
