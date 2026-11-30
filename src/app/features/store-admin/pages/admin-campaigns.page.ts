import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CampaignStatus, VisitorCampaign } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantMarketingService } from '../services/tenant-marketing.service';

type CampaignFilterTab = 'all' | 'active' | 'scheduled' | 'draft' | 'paused' | 'expired';
type CampaignSortMode = 'newest' | 'oldest' | 'most_shown' | 'highest_ctr';

@Component({
  selector: 'app-admin-campaigns-page',
  imports: [DecimalPipe, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {{ i18n.bi('Campaigns', 'ভিজিটর ক্যাম্পেইন') }}
          </h1>
          <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
            {{ i18n.bi('Create and manage visitor campaigns.', 'স্টোরের ভিজিটর পপআপ ও টোস্ট ক্যাম্পেইন তৈরি ও পরিচালনা করুন।') }}
          </p>
        </div>

        <a
          routerLink="/admin/campaigns/new"
          class="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap shrink-0"
        >
          <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
          <span>{{ i18n.bi('New campaign', 'নতুন ক্যাম্পেইন') }}</span>
        </a>
      </div>

      <!-- 4 KPI Stat Cards -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-neutral-400">
                <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                  <mat-icon class="!text-[16px] !w-4 !h-4">bolt</mat-icon>
                </span>
                <span>{{ i18n.bi('Running now', 'চলমান') }}</span>
              </div>
              <p class="pt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
                {{ kpis().runningNow | number }}
              </p>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Active campaigns', 'সক্রিয় ক্যাম্পেইন') }}
              </p>
            </div>
            <svg viewBox="0 0 64 24" class="h-6 w-16 text-amber-500/80 shrink-0" fill="none" aria-hidden="true">
              <polyline
                points="2,20 18,20 26,14 38,18 50,8 62,12"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-neutral-400">
                <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
                  <mat-icon class="!text-[16px] !w-4 !h-4">visibility</mat-icon>
                </span>
                <span>{{ i18n.bi('Times shown', 'মোট প্রদর্শন') }}</span>
              </div>
              <p class="pt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
                {{ kpis().totalShown | number }}
              </p>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Total impressions', 'মোট ইম্প্রেশন') }}
              </p>
            </div>
            <svg viewBox="0 0 64 24" class="h-6 w-16 text-violet-500/80 shrink-0" fill="none" aria-hidden="true">
              <polyline
                points="2,21 20,21 34,19 46,21 54,6 62,21"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-neutral-400">
                <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                  <mat-icon class="!text-[16px] !w-4 !h-4">ads_click</mat-icon>
                </span>
                <span>{{ i18n.bi('Clicked', 'ক্লিক') }}</span>
              </div>
              <p class="pt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
                {{ kpis().totalClicked | number }}
              </p>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Total clicks', 'মোট ক্লিক সংখ্যা') }}
              </p>
            </div>
            <svg viewBox="0 0 64 24" class="h-6 w-16 text-emerald-500/80 shrink-0" fill="none" aria-hidden="true">
              <polyline
                points="2,21 16,20 30,21 44,17 55,5 62,20"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-neutral-400">
                <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                  <mat-icon class="!text-[16px] !w-4 !h-4">trending_up</mat-icon>
                </span>
                <span>{{ i18n.bi('Click rate', 'ক্লিক রেট') }}</span>
              </div>
              <p class="pt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
                {{ kpis().ctrLabel }}
              </p>
              <p class="text-[11px] text-slate-500 tabular-nums dark:text-neutral-400">
                {{ kpis().ctrLabel }} {{ i18n.bi('of views', 'ভিউ অনুপাতে') }}
              </p>
            </div>
            <svg viewBox="0 0 64 24" class="h-6 w-16 text-sky-500/80 shrink-0" fill="none" aria-hidden="true">
              <polyline
                points="2,18 18,16 32,12 46,10 62,4"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>

      <!-- Filter Bar + Table Card -->
      <div class="rounded-xl border border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <!-- Tabs, Search, Sort -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-neutral-800">
          <div class="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs dark:bg-neutral-800">
            @for (tab of filterTabs(); track tab.key) {
              <button
                type="button"
                (click)="statusFilter.set(tab.key)"
                class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0"
                [class]="statusFilter() === tab.key
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-neutral-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'"
              >
                <span>{{ tab.label }}</span>
                <span class="font-mono text-[11px] opacity-65 tabular-nums">{{ tab.count }}</span>
              </button>
            }
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <label class="relative block">
              <span class="sr-only">Search campaigns</span>
              <mat-icon class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 !text-[15px] !w-4 !h-4 text-slate-400">
                search
              </mat-icon>
              <input
                type="search"
                [value]="searchQuery()"
                (input)="searchQuery.set($any($event.target).value)"
                [placeholder]="i18n.bi('Search campaigns...', 'ক্যাম্পেইন খুঁজুন...')"
                class="w-full sm:w-52 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-amber-500"
              />
            </label>

            <label class="block">
              <span class="sr-only">Sort campaigns</span>
              <select
                [value]="sortMode()"
                (change)="sortMode.set($any($event.target).value)"
                class="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              >
                <option value="newest">{{ i18n.bi('Newest first', 'নতুন আগে') }}</option>
                <option value="oldest">{{ i18n.bi('Oldest first', 'পুরাতন আগে') }}</option>
                <option value="most_shown">{{ i18n.bi('Most shown', 'বেশি প্রদর্শিত') }}</option>
                <option value="highest_ctr">{{ i18n.bi('Highest CTR', 'সর্বোচ্চ CTR') }}</option>
              </select>
            </label>
          </div>
        </div>

        <!-- Campaigns Table / Empty State -->
        @if (filteredCampaigns().length === 0) {
          <div class="px-6 py-14 text-center space-y-3">
            <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
              <mat-icon class="!text-[24px] !w-6 !h-6">campaign</mat-icon>
            </div>
            <div class="space-y-1">
              <p class="text-sm font-semibold text-slate-900 dark:text-white">
                {{ i18n.bi('No visitor campaigns found', 'কোনো ভিজিটর ক্যাম্পেইন পাওয়া যায়নি') }}
              </p>
              <p class="mx-auto max-w-md text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Launch timed Eid coupon dialogs or corner announcements on your storefront with live impression and click tracking.', 'আপনার স্টোরফ্রন্টে ঈদ কুপন ডায়ালগ বা কর্নার টোস্ট অ্যানাউন্সমেন্ট চালু করে ইম্প্রেশন ও ক্লিক ট্র্যাক করুন।') }}
              </p>
            </div>
            <a
              routerLink="/admin/campaigns/new"
              class="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
              <span>{{ i18n.bi('Create your first campaign', 'প্রথম ক্যাম্পেইন তৈরি করুন') }}</span>
            </a>
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-neutral-800 dark:bg-neutral-800/50 dark:text-neutral-400">
                <tr>
                  <th class="px-4 py-2.5 font-medium">{{ i18n.bi('Campaign', 'ক্যাম্পেইন') }}</th>
                  <th class="px-4 py-2.5 font-medium">{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                  <th class="px-4 py-2.5 font-medium text-right">{{ i18n.bi('Shown', 'প্রদর্শন') }}</th>
                  <th class="px-4 py-2.5 font-medium text-right">{{ i18n.bi('Clicked', 'ক্লিক') }}</th>
                  <th class="px-4 py-2.5 font-medium text-right">CTR</th>
                  <th class="px-4 py-2.5 font-medium">{{ i18n.bi('Schedule', 'সময়সূচি') }}</th>
                  <th class="px-4 py-2.5 font-medium text-right">{{ i18n.bi('Actions', 'অ্যাকশন') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-neutral-800">
                @for (c of filteredCampaigns(); track c.id) {
                  @let effStatus = mkt.resolveEffectiveCampaignStatus(c);
                  <tr class="hover:bg-slate-50/70 dark:hover:bg-neutral-800/40">
                    <td class="px-4 py-3">
                      <div class="flex items-center gap-3 min-w-[200px]">
                        <div class="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center dark:border-neutral-700 dark:bg-neutral-800">
                          @if (c.content.imageUrl) {
                            <img
                              [src]="c.content.imageUrl"
                              [alt]="c.name"
                              referrerpolicy="no-referrer"
                              class="h-full w-full object-cover"
                            />
                          } @else {
                            <mat-icon class="!text-[18px] !w-4.5 !h-4.5 text-slate-400">
                              {{ c.format === 'centred_dialog' ? 'web_asset' : 'picture_in_picture_alt' }}
                            </mat-icon>
                          }
                        </div>
                        <div class="min-w-0">
                          <a
                            [routerLink]="['/admin/campaigns', c.id]"
                            class="block truncate font-semibold text-slate-900 hover:underline dark:text-white"
                          >
                            {{ c.name }}
                          </a>
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                            <span>{{ c.format === 'centred_dialog' ? 'Centred dialog' : 'Corner toast' }}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{{ formatRelativeCreated(c.createdAt) }}</span>
                          </p>
                        </div>
                      </div>
                    </td>

                    <td class="px-4 py-3 whitespace-nowrap">
                      <span
                        class="inline-flex items-center gap-1 text-[11px] font-semibold"
                        [class]="statusTextClass(effStatus)"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ statusIcon(effStatus) }}</mat-icon>
                        <span>{{ statusLabel(effStatus) }}</span>
                      </span>
                    </td>

                    <td class="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-neutral-200">
                      {{ (c.shownCount || 0) | number }}
                    </td>
                    <td class="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-neutral-200">
                      {{ (c.clickedCount || 0) | number }}
                    </td>
                    <td class="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {{ calcCtr(c) }}
                    </td>

                    <td class="px-4 py-3 text-slate-600 dark:text-neutral-300 whitespace-nowrap">
                      {{ formatSchedule(c) }}
                    </td>

                    <td class="px-4 py-3 text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-2 relative">
                        <button
                          type="button"
                          (click)="toggleRowExpand(c.id)"
                          [attr.aria-expanded]="expandedId() === c.id"
                          [attr.aria-label]="'Inspect campaign details'"
                          class="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          <mat-icon class="!text-[16px] !w-4 !h-4 transition-transform" [class.rotate-180]="expandedId() === c.id">
                            expand_more
                          </mat-icon>
                        </button>

                        <button
                          type="button"
                          role="switch"
                          [attr.aria-checked]="effStatus === 'active' || effStatus === 'scheduled'"
                          [attr.aria-label]="'Toggle campaign active'"
                          (click)="toggleActive(c)"
                          class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                          [class]="effStatus === 'active' || effStatus === 'scheduled'
                            ? 'bg-amber-500'
                            : 'bg-slate-200 dark:bg-neutral-700'"
                        >
                          <span
                            class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
                            [class.translate-x-4]="effStatus === 'active' || effStatus === 'scheduled'"
                            [class.translate-x-1]="effStatus !== 'active' && effStatus !== 'scheduled'"
                          ></span>
                        </button>

                        <button
                          type="button"
                          (click)="toggleMenu(c.id)"
                          [attr.aria-label]="'Campaign actions menu'"
                          class="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                        >
                          <mat-icon class="!text-[16px] !w-4 !h-4">more_vert</mat-icon>
                        </button>

                        @if (openMenuId() === c.id) {
                          <div class="absolute right-0 top-8 z-30 w-40 rounded-xl border border-slate-200 bg-white py-1 text-left shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
                            <a
                              [routerLink]="['/admin/campaigns', c.id]"
                              (click)="openMenuId.set(null)"
                              class="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:text-neutral-200 dark:hover:bg-neutral-800"
                            >
                              <mat-icon class="!text-[15px] !w-4 !h-4">edit</mat-icon>
                              <span>{{ i18n.bi('Edit', 'সম্পাদনা') }}</span>
                            </a>
                            <button
                              type="button"
                              (click)="duplicate(c)"
                              class="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:text-neutral-200 dark:hover:bg-neutral-800"
                            >
                              <mat-icon class="!text-[15px] !w-4 !h-4">content_copy</mat-icon>
                              <span>{{ i18n.bi('Duplicate', 'কপি করুন') }}</span>
                            </button>
                            <button
                              type="button"
                              (click)="remove(c)"
                              class="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                            >
                              <mat-icon class="!text-[15px] !w-4 !h-4">delete_outline</mat-icon>
                              <span>{{ i18n.bi('Delete', 'মুছুন') }}</span>
                            </button>
                          </div>
                        }
                      </div>
                    </td>
                  </tr>

                  @if (expandedId() === c.id) {
                    <tr class="bg-slate-50/60 dark:bg-neutral-800/30">
                      <td colspan="7" class="px-5 py-3.5">
                        <div class="grid grid-cols-1 gap-3 sm:grid-cols-4 text-[11px]">
                          <div>
                            <p class="font-medium text-slate-500 dark:text-neutral-400">Headline & Copy</p>
                            <p class="mt-0.5 font-semibold text-slate-900 dark:text-white">{{ c.content.headline || '—' }}</p>
                            <p class="text-slate-600 dark:text-neutral-300 line-clamp-2">{{ c.content.message || '—' }}</p>
                          </div>
                          <div>
                            <p class="font-medium text-slate-500 dark:text-neutral-400">Trigger & Pages</p>
                            <p class="mt-0.5 text-slate-800 dark:text-neutral-200">
                              {{ triggerSummary(c) }} · {{ pagesSummary(c) }}
                            </p>
                            <p class="text-slate-500 dark:text-neutral-400">
                              Audience: {{ c.targeting.whoAudience }} · Cooldown: {{ c.targeting.stayAwayAfterCloseDays }}d
                            </p>
                          </div>
                          <div>
                            <p class="font-medium text-slate-500 dark:text-neutral-400">Coupon & Button</p>
                            <p class="mt-0.5 font-mono text-slate-800 dark:text-neutral-200">
                              {{ c.content.showCoupon && c.content.couponCode ? 'Code: ' + c.content.couponCode : 'No coupon' }}
                            </p>
                            <p class="text-slate-500 dark:text-neutral-400">
                              {{ c.content.showButton ? (c.content.buttonText || 'Shop Now') + ' -> ' + (c.content.buttonTarget || '/') : 'No button' }}
                            </p>
                          </div>
                          <div class="flex items-center justify-end gap-2">
                            <a
                              [routerLink]="['/admin/campaigns', c.id]"
                              class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">edit</mat-icon>
                              <span>Open builder</span>
                            </a>
                          </div>
                        </div>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class AdminCampaignsPage {
  readonly mkt = inject(TenantMarketingService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);

  readonly statusFilter = signal<CampaignFilterTab>('all');
  readonly searchQuery = signal<string>('');
  readonly sortMode = signal<CampaignSortMode>('newest');
  readonly expandedId = signal<string | null>(null);
  readonly openMenuId = signal<string | null>(null);

  readonly kpis = computed(() => {
    const list = this.mkt.campaigns();
    let runningNow = 0;
    let totalShown = 0;
    let totalClicked = 0;
    for (const c of list) {
      if (this.mkt.resolveEffectiveCampaignStatus(c) === 'active') runningNow += 1;
      totalShown += Number(c.shownCount || 0);
      totalClicked += Number(c.clickedCount || 0);
    }
    const ctr = totalShown > 0 ? (totalClicked / totalShown) * 100 : 0;
    return {
      runningNow,
      totalShown,
      totalClicked,
      ctrLabel: `${ctr.toFixed(ctr >= 10 || ctr === 0 ? 0 : 1)}%`,
    };
  });

  readonly filterTabs = computed(() => {
    const list = this.mkt.campaigns();
    const counts: Record<CampaignStatus, number> = {
      active: 0,
      scheduled: 0,
      draft: 0,
      paused: 0,
      expired: 0,
    };
    for (const c of list) {
      const eff = this.mkt.resolveEffectiveCampaignStatus(c);
      counts[eff] = (counts[eff] || 0) + 1;
    }
    return [
      { key: 'all' as const, label: this.i18n.bi('All', 'সব'), count: list.length },
      { key: 'active' as const, label: this.i18n.bi('Active', 'সক্রিয়'), count: counts.active },
      { key: 'scheduled' as const, label: this.i18n.bi('Scheduled', 'নির্ধারিত'), count: counts.scheduled },
      { key: 'draft' as const, label: this.i18n.bi('Draft', 'খসড়া'), count: counts.draft },
      { key: 'paused' as const, label: this.i18n.bi('Paused', 'বিরত'), count: counts.paused },
      { key: 'expired' as const, label: this.i18n.bi('Expired', 'মেয়াদোত্তীর্ণ'), count: counts.expired },
    ];
  });

  readonly filteredCampaigns = computed(() => {
    const tab = this.statusFilter();
    const q = this.searchQuery().trim().toLowerCase();
    const sort = this.sortMode();

    const filtered = this.mkt.campaigns().filter((c) => {
      const eff = this.mkt.resolveEffectiveCampaignStatus(c);
      if (tab !== 'all' && eff !== tab) return false;
      if (q) {
        const match =
          c.name.toLowerCase().includes(q) ||
          c.content.headline.toLowerCase().includes(q) ||
          (c.content.couponCode ?? '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === 'most_shown') return (b.shownCount || 0) - (a.shownCount || 0);
      if (sort === 'highest_ctr') {
        const ctrA = (a.shownCount || 0) > 0 ? (a.clickedCount || 0) / a.shownCount : 0;
        const ctrB = (b.shownCount || 0) > 0 ? (b.clickedCount || 0) / b.shownCount : 0;
        return ctrB - ctrA;
      }
      const timeA = this.toMillis(a.createdAt);
      const timeB = this.toMillis(b.createdAt);
      return sort === 'oldest' ? timeA - timeB : timeB - timeA;
    });
  });

  private toMillis(val: unknown): number {
    if (!val) return 0;
    if (typeof val === 'string') {
      const ms = Date.parse(val);
      return Number.isNaN(ms) ? 0 : ms;
    }
    if (typeof val === 'object' && 'toMillis' in (val as Record<string, unknown>)) {
      return Number((val as { toMillis: () => number }).toMillis());
    }
    if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
      return Number((val as { seconds: number }).seconds) * 1000;
    }
    return 0;
  }

  calcCtr(c: VisitorCampaign): string {
    const shown = Number(c.shownCount || 0);
    const clicked = Number(c.clickedCount || 0);
    if (shown <= 0) return '0.0%';
    return `${((clicked / shown) * 100).toFixed(1)}%`;
  }

  formatSchedule(c: VisitorCampaign): string {
    const start = c.targeting.startsAt;
    const end = c.targeting.endsAt;
    if (!start && !end) return this.i18n.bi('No end date', 'সীমাহীন');
    const fmt = (iso: string) => {
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    };
    if (start && end) return `${fmt(start)} – ${fmt(end)}`;
    if (start) return `From ${fmt(start)}`;
    return `Until ${fmt(end!)}`;
  }

  formatRelativeCreated(val: unknown): string {
    const ms = this.toMillis(val);
    if (!ms) return 'Created recently';
    const days = Math.floor((Date.now() - ms) / 86400000);
    if (days <= 0) return 'Created today';
    if (days === 1) return 'Created yesterday';
    return `Created ${days}d ago`;
  }

  statusLabel(status: CampaignStatus): string {
    switch (status) {
      case 'active':
        return 'Live';
      case 'scheduled':
        return 'Scheduled';
      case 'paused':
        return 'Paused';
      case 'expired':
        return 'Expired';
      default:
        return 'Draft';
    }
  }

  statusIcon(status: CampaignStatus): string {
    switch (status) {
      case 'active':
        return 'check_circle';
      case 'scheduled':
        return 'schedule';
      case 'paused':
        return 'pause_circle';
      case 'expired':
        return 'event_busy';
      default:
        return 'edit_note';
    }
  }

  statusTextClass(status: CampaignStatus): string {
    switch (status) {
      case 'active':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'scheduled':
        return 'text-sky-700 dark:text-sky-400';
      case 'paused':
        return 'text-amber-700 dark:text-amber-400';
      case 'expired':
        return 'text-rose-700 dark:text-rose-400';
      default:
        return 'text-slate-500 dark:text-neutral-400';
    }
  }

  triggerSummary(c: VisitorCampaign): string {
    switch (c.targeting.showTrigger) {
      case 'immediately':
        return 'Immediately';
      case 'exit_intent':
        return 'On exit intent';
      case 'scroll':
        return 'On 40% scroll';
      default:
        return `After ${c.targeting.waitSeconds}s`;
    }
  }

  pagesSummary(c: VisitorCampaign): string {
    switch (c.targeting.wherePages) {
      case 'home':
        return 'Homepage';
      case 'products':
        return 'Product pages';
      case 'custom':
        return c.targeting.customPagePattern || 'Specific URLs';
      default:
        return 'All pages';
    }
  }

  toggleRowExpand(id: string): void {
    this.expandedId.update((cur) => (cur === id ? null : id));
  }

  toggleMenu(id: string): void {
    this.openMenuId.update((cur) => (cur === id ? null : id));
  }

  async toggleActive(c: VisitorCampaign): Promise<void> {
    try {
      await this.mkt.toggleCampaignActive(c);
      this.toast.show('Campaign updated', c.name, 'success');
    } catch (err) {
      this.toast.show('Update failed', err instanceof Error ? err.message : 'Try again', 'warning');
    }
  }

  async duplicate(c: VisitorCampaign): Promise<void> {
    this.openMenuId.set(null);
    try {
      const copy = await this.mkt.duplicateCampaign(c);
      this.toast.show('Campaign duplicated', copy.name, 'success');
    } catch (err) {
      this.toast.show('Duplicate failed', err instanceof Error ? err.message : 'Try again', 'warning');
    }
  }

  async remove(c: VisitorCampaign): Promise<void> {
    this.openMenuId.set(null);
    try {
      await this.mkt.deleteCampaign(c);
      this.toast.show('Campaign deleted', c.name, 'default');
    } catch (err) {
      this.toast.show('Delete failed', err instanceof Error ? err.message : 'Try again', 'warning');
    }
  }
}
