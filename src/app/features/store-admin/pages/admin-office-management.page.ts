import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import {
  CustomerFollowUp,
  CustomerFollowUpStatus,
  OfficeAttendanceShift,
  StoreProduct,
} from '../../../core/models/saas.models';
import { FirebaseService } from '../../../core/firebase/firebase.service';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import {
  addDaysLocalDateKey,
  formatDurationMinutes,
  formatLocalDateKey,
  formatLocalMonthKey,
  MultiStoreStockRow,
  OfficeManagementService,
} from '../services/office-management.service';
import { TenantAdminService } from '../services/tenant-admin.service';

type OfficeWorkspaceTab = 'attendance' | 'stock_checker' | 'follow_ups';
type StockStatusFilter = 'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
type FollowUpFilter = 'URGENT' | 'PENDING' | 'CONVERTED' | 'COMPLETED' | 'ALL';

@Component({
  selector: 'app-admin-office-management-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5 text-xs">
      <!-- Top Breadcrumb & Standalone Module Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-neutral-400">
          <a
            routerLink="/admin/feature-hub"
            class="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-neutral-200 hover:text-slate-950 dark:hover:text-white"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">arrow_back</mat-icon>
            <span>{{ i18n.bi('Advance Feature Hub', 'ফিচার হাব') }}</span>
          </a>
          <span>/</span>
          <span class="font-semibold text-slate-950 dark:text-white">
            {{ i18n.bi('Agent Office App', 'এজেন্ট অফিস অ্যাপ') }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          @if (office.dueFollowUpCounts().urgentTotal > 0) {
            <button
              type="button"
              (click)="activeTab.set('follow_ups'); followUpFilter.set('URGENT')"
              class="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">notifications_active</mat-icon>
              <span>
                {{ office.dueFollowUpCounts().urgentTotal }}
                {{ i18n.bi('Follow-Up Alert(s) Due', 'টি ফলো-আপ কল বাকি') }}
              </span>
            </button>
          }

          @if (requiredFeature(); as feat) {
            @if (!featureUnlocked()) {
              <a
                [routerLink]="['/admin/feature-hub']"
                [queryParams]="{ unlock: feat.key }"
                class="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 transition-colors"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                <span>
                  {{ i18n.bi('Locked Module (Preview) — Unlock', 'লকড মডিউল (প্রিভিউ) — আনলক') }}
                  ৳{{ feat.addonPriceBdt | number }}/mo
                </span>
              </a>
            }
          }

          <a
            routerLink="/admin/staff"
            class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/85 dark:bg-white/[0.06] px-3 py-1.5 font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4">badge</mat-icon>
            <span>{{ i18n.bi('Staff Roles (RBAC)', 'স্টাফ ও রোল') }}</span>
          </a>
        </div>
      </div>

      <!-- Standalone Title & 3-Workspace Switcher -->
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <span class="font-mono text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {{ i18n.bi('STANDALONE AGENT WORKSPACE · ISOLATED FROM ACCOUNTS ERP', 'স্বতন্ত্র এজেন্ট ওয়ার্কস্পেস · অ্যাকাউন্টস লেজার থেকে সম্পূর্ণ আলাদা') }}
          </span>
          <h1 class="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
            {{ i18n.bi('Agent Office Attendance, Live Stock & 5-Day Follow-Up Desk', 'এজেন্ট অফিস হাজিরা, লাইভ স্টক ও ৫-দিন ফলো-আপ ডেস্ক') }}
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Agent Office Workspace Tabs"
          class="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] backdrop-blur-md p-1.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none"
        >
          @for (tab of workspaceTabs; track tab.id) {
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === tab.id"
              (click)="selectTab(tab.id)"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0"
              [class]="
                activeTab() === tab.id
                  ? 'custom-curved-btn gradient-brand min-h-[32px] text-white shadow-xs'
                  : 'rounded-xl text-slate-600 dark:text-neutral-300 hover:bg-slate-100/90 dark:hover:bg-white/[0.08] hover:text-slate-950 dark:hover:text-white'
              "
            >
              @if (activeTab() === tab.id) {
                <app-btn-bubbles />
              }
              <span [class]="activeTab() === tab.id ? 'btn-content' : 'inline-flex items-center gap-1.5'">
                <mat-icon class="!text-[16px] !w-4 !h-4">{{ tab.icon }}</mat-icon>
                <span>{{ i18n.bi(tab.label, tab.labelBn) }}</span>
                @if (tab.id === 'follow_ups' && office.dueFollowUpCounts().urgentTotal > 0) {
                  <span
                    class="font-mono text-[10.5px] font-bold tabular-nums"
                    [class]="activeTab() === tab.id ? 'text-white/95' : 'text-[#ea580c] dark:text-orange-400'"
                  >
                    ({{ office.dueFollowUpCounts().urgentTotal }})
                  </span>
                }
              </span>
            </button>
          }
        </div>
      </div>

      <!-- =================================================================== -->
      <!-- TAB 1: DAILY SHIFT PUNCH-IN / OUT & MONTHLY SALARY LEDGER (7.1)    -->
      <!-- =================================================================== -->
      @if (activeTab() === 'attendance') {
        <!-- Top Shift Punch Banner & 4 KPI Cards -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <!-- Shift Punch-In / Out Control Card -->
          <div class="xl:col-span-6 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 flex flex-col justify-between gap-4 shadow-[0_2px_14px_rgba(15,23,42,0.03)] dark:shadow-none">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="flex items-start gap-3">
                <span
                  class="flex h-10 w-10 items-center justify-center rounded-xl shrink-0"
                  [class]="
                    office.activeShiftForCurrentUser()
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-orange-500/12 text-[#ea580c] dark:text-orange-300'
                  "
                >
                  <mat-icon class="!text-[22px] !w-5.5 !h-5.5">fingerprint</mat-icon>
                </span>
                <div>
                  <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('Daily Office Shift Punch', 'দৈনিক অফিস শিফট পাঞ্চ') }}
                  </h2>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ currentAgentLabel() }} ·
                    <span class="font-mono font-semibold">{{ office.currentAgentRole() }}</span>
                  </p>
                </div>
              </div>

              @if (office.activeShiftForCurrentUser(); as liveShift) {
                <div class="text-right">
                  <span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <span class="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>{{ i18n.bi('ON SHIFT LIVE', 'শিফট চলমান') }}</span>
                  </span>
                  <p class="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-950 dark:text-white">
                    {{ office.activeShiftElapsedLabel() }}
                  </p>
                </div>
              } @else {
                <span class="font-mono text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('OFF SHIFT', 'শিফটের বাইরে') }}
                </span>
              }
            </div>

            <form [formGroup]="punchForm" class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <label class="sm:col-span-4 block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Hourly Rate (৳/hr)', 'ঘণ্টা প্রতি রেট (৳)') }}</span>
                <input
                  type="number"
                  min="0"
                  formControlName="hourlyRateBdt"
                  [readonly]="!!office.activeShiftForCurrentUser()"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-mono text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </label>

              <label class="sm:col-span-8 block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Shift Note (Optional)', 'শিফট নোট (ঐচ্ছিক)') }}</span>
                <input
                  type="text"
                  formControlName="note"
                  [placeholder]="i18n.bi('e.g. Morning Telesales Desk · Batch A', 'যেমন: মর্নিং টেলিসেলস ডেস্ক')"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </label>
            </form>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
              @if (office.activeShiftForCurrentUser(); as liveShift) {
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Started:', 'শুরু:') }}
                  <span class="font-mono font-semibold text-slate-800 dark:text-neutral-200">{{ formatTime(liveShift.punchInAtIso) }}</span>
                  · {{ i18n.bi('Rate:', 'রেট:') }}
                  <span class="font-mono font-semibold text-slate-800 dark:text-neutral-200">৳{{ liveShift.hourlyRateBdt }}/hr</span>
                </p>
                <button
                  type="button"
                  [disabled]="saving()"
                  (click)="handlePunchOut(liveShift)"
                  class="custom-curved-btn gradient-brand min-h-[38px] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">logout</mat-icon>
                    <span>{{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Punch Out & Close Shift', 'পাঞ্চ আউট ও শিফট শেষ') }}</span>
                  </span>
                </button>
              } @else {
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Hours & salary are logged inside the Agent Office ledger without touching Accounts ERP.', 'সময় ও বেতন হিসাব শুধুমাত্র এজেন্ট অফিস লেজারে সেভ হবে (অ্যাকাউন্টস ERP স্পর্শ করবে না)।') }}
                </p>
                <button
                  type="button"
                  [disabled]="saving()"
                  (click)="handlePunchIn()"
                  class="custom-curved-btn gradient-brand min-h-[38px] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                    <span>{{ saving() ? i18n.bi('Starting...', 'শুরু হচ্ছে...') : i18n.bi('Punch In Now', 'এখনই পাঞ্চ ইন করুন') }}</span>
                  </span>
                </button>
              }
            </div>
          </div>

          <!-- 3 Monthly Attendance & Payroll KPI Cards -->
          <div class="xl:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="metric-card rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] p-4 flex flex-col justify-between">
              <div class="flex items-center justify-between text-slate-500 dark:text-neutral-400">
                <span>{{ i18n.bi('Monthly Hours', 'মাসিক কর্মঘণ্টা') }}</span>
                <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/12 text-blue-700 dark:text-blue-300">
                  <mat-icon class="!text-[18px] !w-4.5 !h-4.5">schedule</mat-icon>
                </span>
              </div>
              <div>
                <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
                  {{ formatMins(monthTotals().totalMinutes) }}
                </p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ monthTotals().completedShifts }} {{ i18n.bi('completed shifts', 'টি সম্পন্ন শিফট') }}
                </p>
              </div>
            </div>

            <div class="metric-card rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] p-4 flex flex-col justify-between">
              <div class="flex items-center justify-between text-slate-500 dark:text-neutral-400">
                <span>{{ i18n.bi('Salary Payable', 'মাসিক বেতন হিসাব') }}</span>
                <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <mat-icon class="!text-[18px] !w-4.5 !h-4.5">payments</mat-icon>
                </span>
              </div>
              <div>
                <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  ৳{{ monthTotals().totalSalaryBdt | number:'1.0-0' }}
                </p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ selectedMonth() }} {{ i18n.bi('office payroll', 'অফিস বেতন') }}
                </p>
              </div>
            </div>

            <div class="metric-card rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] p-4 flex flex-col justify-between">
              <div class="flex items-center justify-between text-slate-500 dark:text-neutral-400">
                <span>{{ i18n.bi('On Shift Today', 'আজ শিফটে সক্রিয়') }}</span>
                <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500/12 text-[#ea580c] dark:text-orange-300">
                  <mat-icon class="!text-[18px] !w-4.5 !h-4.5">groups</mat-icon>
                </span>
              </div>
              <div>
                <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
                  {{ activeAgentsCount() }}
                </p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ monthTotals().agentCount }} {{ i18n.bi('staff logged this month', 'জন এই মাসে কাজ করেছেন') }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- Monthly Working-Hour Salary Ledger (Per Agent Summary) -->
        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Monthly Working-Hour & Salary Ledger', 'মাসিক কর্মঘণ্টা ও বেতন লেজার') }}
              </h2>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Per-agent attendance summary calculated automatically from completed shift punch-ins.', 'প্রতিটি এজেন্টের শিফট পাঞ্চ অনুযায়ী অটোমেটিক মাসিক কর্মঘণ্টা ও বেতনের হিসাব।') }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <label class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5">
                <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-500">calendar_month</mat-icon>
                <input
                  type="month"
                  [value]="selectedMonth()"
                  (change)="onMonthChange($event)"
                  class="bg-transparent font-mono text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                />
              </label>

              <button
                type="button"
                (click)="exportSalaryCsv()"
                class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-semibold text-slate-800 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">download</mat-icon>
                <span>{{ i18n.bi('Export Salary Sheet CSV', 'স্যালারি শিট CSV') }}</span>
              </button>
            </div>
          </div>

          @if (monthlySalaryLedger().length === 0) {
            <div class="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-8 text-center text-slate-500 dark:text-neutral-400">
              <mat-icon class="!text-[28px] !w-7 !h-7 mx-auto mb-1 text-slate-400">event_busy</mat-icon>
              <p class="font-medium">{{ i18n.bi('No shifts logged for', 'এই মাসের কোনো শিফট লগ পাওয়া যায়নি —') }} {{ selectedMonth() }}</p>
            </div>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200/80 dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-neutral-400">
                    <th class="py-2.5 pr-4">{{ i18n.bi('Agent', 'এজেন্ট') }}</th>
                    <th class="py-2.5 px-3">{{ i18n.bi('Role', 'রোল') }}</th>
                    <th class="py-2.5 px-3 text-right">{{ i18n.bi('Shifts', 'শিফট') }}</th>
                    <th class="py-2.5 px-3 text-right">{{ i18n.bi('Total Hours', 'মোট ঘণ্টা') }}</th>
                    <th class="py-2.5 px-3 text-right">{{ i18n.bi('Avg Rate', 'গড় রেট') }}</th>
                    <th class="py-2.5 pl-3 text-right">{{ i18n.bi('Earned Salary', 'মোট বেতন') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-white/8">
                  @for (row of monthlySalaryLedger(); track row.agentUid) {
                    <tr class="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                      <td class="py-3 pr-4">
                        <p class="font-semibold text-slate-950 dark:text-white">{{ row.agentName }}</p>
                        @if (row.agentEmail) {
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ row.agentEmail }}</p>
                        }
                      </td>
                      <td class="py-3 px-3 font-mono text-[11px] font-semibold text-slate-700 dark:text-neutral-300">
                        {{ row.agentRole }}
                      </td>
                      <td class="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-neutral-200">
                        {{ row.completedShifts }}
                        @if (row.openShifts > 0) {
                          <span class="text-emerald-600 dark:text-emerald-400">(+{{ row.openShifts }} live)</span>
                        }
                      </td>
                      <td class="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
                        {{ formatMins(row.totalMinutes) }}
                        <span class="text-[10.5px] font-normal text-slate-500">({{ row.totalHoursDecimal }}h)</span>
                      </td>
                      <td class="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-neutral-300">
                        ৳{{ row.avgHourlyRateBdt | number:'1.0-0' }}/hr
                      </td>
                      <td class="py-3 pl-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        ৳{{ row.totalSalaryBdt | number:'1.0-2' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>

        <!-- Daily Shift Log Table -->
        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
              {{ i18n.bi('Daily Attendance Log', 'দৈনিক হাজিরা লগ') }} ({{ filteredMonthShifts().length }})
            </h2>
            @if (office.isOwnerOrAdmin()) {
              <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Owner/Manager can close open shifts or adjust hourly rates.', 'ওনার/ম্যানেজার চলমান শিফট ক্লোজ বা ঘণ্টা রেট আপডেট করতে পারবেন।') }}
              </span>
            }
          </div>

          @if (filteredMonthShifts().length === 0) {
            <p class="py-4 text-center text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('No daily shift entries for the selected month.', 'নির্বাচিত মাসের কোনো হাজিরা রেকর্ড নেই।') }}
            </p>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200/80 dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-neutral-400">
                    <th class="py-2.5 pr-3">{{ i18n.bi('Date', 'তারিখ') }}</th>
                    <th class="py-2.5 px-3">{{ i18n.bi('Agent', 'এজেন্ট') }}</th>
                    <th class="py-2.5 px-3">{{ i18n.bi('Punch In / Out', 'পাঞ্চ ইন / আউট') }}</th>
                    <th class="py-2.5 px-3 text-right">{{ i18n.bi('Duration', 'সময়কাল') }}</th>
                    <th class="py-2.5 px-3 text-right">{{ i18n.bi('Rate', 'রেট') }}</th>
                    <th class="py-2.5 px-3 text-right">{{ i18n.bi('Earned', 'বেতন') }}</th>
                    <th class="py-2.5 px-3">{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                    <th class="py-2.5 pl-3 text-right">{{ i18n.bi('Action', 'অ্যাকশন') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-white/8">
                  @for (s of filteredMonthShifts(); track s.id) {
                    <tr class="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                      <td class="py-3 pr-3 font-mono text-[11px] font-semibold text-slate-800 dark:text-neutral-200 whitespace-nowrap">
                        {{ s.shiftDate }}
                      </td>
                      <td class="py-3 px-3">
                        <p class="font-semibold text-slate-950 dark:text-white">{{ s.agentName }}</p>
                        @if (s.note) {
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400 truncate max-w-[220px]">{{ s.note }}</p>
                        }
                      </td>
                      <td class="py-3 px-3 font-mono text-[11px] text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                        {{ formatTime(s.punchInAtIso) }}
                        →
                        {{ s.punchOutAtIso ? formatTime(s.punchOutAtIso) : i18n.bi('Live', 'চলমান') }}
                      </td>
                      <td class="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        @if (s.status === 'ON_SHIFT') {
                          {{ formatLiveMinutes(s) }}
                        } @else {
                          {{ formatMins(s.workedMinutes) }}
                        }
                      </td>
                      <td class="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                        ৳{{ s.hourlyRateBdt }}/hr
                      </td>
                      <td class="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        ৳{{ s.calculatedPayBdt | number:'1.0-2' }}
                      </td>
                      <td class="py-3 px-3 whitespace-nowrap">
                        <span
                          class="font-semibold text-[11px]"
                          [class]="s.status === 'ON_SHIFT' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-neutral-400'"
                        >
                          {{ s.status === 'ON_SHIFT' ? i18n.bi('On Shift', 'শিফটে') : i18n.bi('Completed', 'সম্পন্ন') }}
                        </span>
                      </td>
                      <td class="py-3 pl-3 text-right whitespace-nowrap">
                        <div class="inline-flex items-center gap-1.5">
                          @if (s.status === 'ON_SHIFT' && (office.isOwnerOrAdmin() || s.agentUid === currentUserUid())) {
                            <button
                              type="button"
                              (click)="handlePunchOut(s)"
                              class="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                            >
                              {{ i18n.bi('Punch Out', 'ক্লোজ') }}
                            </button>
                          }
                          @if (office.isOwnerOrAdmin()) {
                            <button
                              type="button"
                              (click)="bumpRate(s)"
                              class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-neutral-200 hover:border-[#ea580c]"
                              title="Edit hourly rate"
                            >
                              {{ i18n.bi('Rate', 'রেট') }}
                            </button>
                            <button
                              type="button"
                              (click)="handleDeleteShift(s)"
                              class="rounded-lg border border-red-200/80 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/10 p-1 text-red-600 dark:text-red-400 hover:bg-red-100"
                              title="Delete shift"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete</mat-icon>
                            </button>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- =================================================================== -->
      <!-- TAB 2: LIVE MULTI-STORE STOCK CHECKER FOR CALL AGENTS (7.2)         -->
      <!-- =================================================================== -->
      @if (activeTab() === 'stock_checker') {
        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/12 text-blue-700 dark:text-blue-300 shrink-0">
                <mat-icon class="!text-[20px] !w-5 !h-5">inventory_2</mat-icon>
              </span>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Live Multi-Store Stock & Variant Checker', 'মাল্টি-স্টোর লাইভ স্টক ও ভ্যারিয়েন্ট চেকার') }}
                </h2>
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Instant SKU, size/color variant & price lookup across all owned stores while speaking with buyers.', 'ক্রেতার সাথে ফোনে বা হোয়াটসঅ্যাপে কথা বলার সময় সব স্টোরের রিয়েল-টাইম স্টক ও দাম দেখুন।') }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2">
              @if (office.stockLastSyncedAt(); as synced) {
                <span class="font-mono text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Synced:', 'সিঙ্ক:') }} {{ synced }}
                </span>
              }
              <button
                type="button"
                [disabled]="office.stockLoading()"
                (click)="office.refreshMultiStoreStock()"
                class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-1.5 font-semibold text-slate-800 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4" [class]="office.stockLoading() ? 'animate-spin' : ''">sync</mat-icon>
                <span>{{ office.stockLoading() ? i18n.bi('Syncing...', 'সিঙ্ক হচ্ছে...') : i18n.bi('Refresh All Stores', 'সব স্টোর রিফ্রেশ') }}</span>
              </button>
            </div>
          </div>

          <!-- Search, Store Switch & Stock Filter Controls -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <label class="md:col-span-5 relative block">
              <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">search</mat-icon>
              <input
                type="text"
                [value]="stockQuery()"
                (input)="onStockQueryInput($event)"
                [placeholder]="i18n.bi('Search by product name, SKU, size, color, or category...', 'পণ্য, SKU, সাইজ, কালার বা ক্যাটাগরি দিয়ে খুঁজুন...')"
                class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] pl-9 pr-3 py-2 text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              />
            </label>

            <label class="md:col-span-3 block">
              <select
                [value]="selectedStoreFilter()"
                (change)="onStoreFilterChange($event)"
                class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-medium text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="ALL">{{ i18n.bi('All Owned Stores', 'সকল স্টোর') }} ({{ saas.myTenants().length }})</option>
                @for (st of saas.myTenants(); track st.id) {
                  <option [value]="st.id">{{ st.name }}</option>
                }
              </select>
            </label>

            <div class="md:col-span-4 flex flex-wrap items-center gap-1.5">
              @for (sf of stockFilters; track sf.id) {
                <button
                  type="button"
                  (click)="stockStatusFilter.set(sf.id)"
                  class="rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                  [class]="
                    stockStatusFilter() === sf.id
                      ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950'
                      : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/10'
                  "
                >
                  {{ i18n.bi(sf.label, sf.labelBn) }}
                </button>
              }
            </div>
          </div>

          <!-- Stock Summary Strip -->
          <div class="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-neutral-400 pt-1">
            <span>{{ i18n.bi('Showing', 'প্রদর্শিত') }} <strong class="font-mono text-slate-900 dark:text-white">{{ filteredStockRows().length }}</strong> {{ i18n.bi('SKUs', 'টি পণ্য') }}</span>
            <span>·</span>
            <span class="text-emerald-700 dark:text-emerald-400 font-medium">{{ stockSummary().inStock }} {{ i18n.bi('In Stock', 'স্টকে আছে') }}</span>
            <span class="text-amber-700 dark:text-amber-400 font-medium">{{ stockSummary().lowStock }} {{ i18n.bi('Low Stock', 'স্টক কম') }}</span>
            <span class="text-red-600 dark:text-red-400 font-medium">{{ stockSummary().outOfStock }} {{ i18n.bi('Out of Stock', 'স্টক শেষ') }}</span>
          </div>

          <!-- Stock Matrix Results -->
          @if (filteredStockRows().length === 0) {
            <div class="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-10 text-center text-slate-500 dark:text-neutral-400">
              <mat-icon class="!text-[28px] !w-7 !h-7 mx-auto mb-1 text-slate-400">inventory</mat-icon>
              <p class="font-medium">{{ i18n.bi('No matching products found across your stores.', 'আপনার স্টোরগুলোতে কোনো পণ্য পাওয়া যায়নি।') }}</p>
            </div>
          } @else {
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              @for (row of filteredStockRows(); track row.storeId + '_' + row.product.id) {
                <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.03] p-4 flex flex-col justify-between gap-3 hover:border-slate-300 dark:hover:border-white/25 transition-colors">
                  <div class="flex items-start gap-3">
                    @if (row.product.desktopImage) {
                      <img
                        [src]="row.product.desktopImage"
                        [alt]="row.product.name"
                        referrerpolicy="no-referrer"
                        class="h-14 w-14 rounded-xl object-cover border border-slate-200 dark:border-white/10 shrink-0 bg-white"
                      />
                    } @else {
                      <div class="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-400 shrink-0">
                        <mat-icon>inventory_2</mat-icon>
                      </div>
                    }

                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="font-mono text-[10.5px] font-bold uppercase tracking-wide text-[#032679] dark:text-orange-300">
                          {{ row.storeName }}
                          @if (row.isActiveStore) {
                            <span class="text-slate-400 font-normal">({{ i18n.bi('Active', 'সক্রিয়') }})</span>
                          }
                        </span>
                        <span
                          class="font-mono text-[11px] font-bold tabular-nums"
                          [class]="stockHealthClass(row.product)"
                        >
                          {{ stockHealthLabel(row.product) }}
                        </span>
                      </div>

                      <h3 class="mt-0.5 text-sm font-bold text-slate-950 dark:text-white truncate">
                        {{ row.product.name }}
                      </h3>

                      <div class="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-neutral-300">
                        <span class="font-mono font-bold text-slate-950 dark:text-white">
                          ৳{{ row.product.salePrice | number }}
                        </span>
                        @if (row.product.regularPrice > row.product.salePrice) {
                          <span class="font-mono line-through text-slate-400">৳{{ row.product.regularPrice | number }}</span>
                        }
                        @if (row.product.sku) {
                          <span class="font-mono text-slate-500 dark:text-neutral-400">SKU: {{ row.product.sku }}</span>
                        }
                        @if (row.product.categoryName) {
                          <span class="text-slate-500 dark:text-neutral-400">{{ row.product.categoryName }}</span>
                        }
                      </div>
                    </div>
                  </div>

                  <!-- Variants Matrix (if product has variants) -->
                  @if (row.product.variants && row.product.variants.length > 0) {
                    <div class="flex flex-wrap gap-1.5 pt-1">
                      @for (v of row.product.variants; track v.sku + '_' + v.size + '_' + v.color) {
                        <div
                          class="rounded-lg border px-2.5 py-1 text-[11px] flex items-center gap-1.5"
                          [class]="
                            v.stock <= 0
                              ? 'border-red-200/80 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/10 text-red-700 dark:text-red-300'
                              : v.stock <= (row.product.lowStockThreshold ?? 5)
                                ? 'border-amber-200/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.06] text-slate-800 dark:text-neutral-200'
                          "
                        >
                          <span class="font-semibold">{{ v.size }} / {{ v.color }}</span>
                          <span class="text-slate-400">·</span>
                          <span class="font-mono">৳{{ v.price }}</span>
                          <span class="text-slate-400">·</span>
                          <span class="font-mono font-bold tabular-nums">{{ v.stock }} {{ i18n.bi('left', 'টি') }}</span>
                        </div>
                      }
                    </div>
                  }

                  <!-- Quick Agent Actions -->
                  <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-white/8">
                    <button
                      type="button"
                      (click)="copyProductStockQuote(row)"
                      class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                      <span>{{ i18n.bi('Copy Quote for WhatsApp', 'হোয়াটসঅ্যাপ কোট কপি') }}</span>
                    </button>

                    <button
                      type="button"
                      (click)="prefillFollowUpFromStock(row)"
                      class="inline-flex items-center gap-1 rounded-lg bg-slate-950 dark:bg-white px-2.5 py-1.5 text-[11px] font-semibold text-white dark:text-slate-950 hover:opacity-90 transition-opacity"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">event_upcoming</mat-icon>
                      <span>{{ i18n.bi('Log 5-Day Follow-Up', '৫-দিনের ফলো-আপ যোগ') }}</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- =================================================================== -->
      <!-- TAB 3: 5-DAY FUTURE CUSTOMER CALL-BACK & RE-ORDER DESK (7.3)        -->
      <!-- =================================================================== -->
      @if (activeTab() === 'follow_ups') {
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <!-- Left: Log Future Customer Call-Back Form (Defaults to +5 Days) -->
          <form
            [formGroup]="followUpForm"
            (ngSubmit)="handleSaveFollowUp()"
            class="xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3.5"
          >
            <div class="flex items-start gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/12 text-[#ea580c] dark:text-orange-300 shrink-0">
                <mat-icon class="!text-[20px] !w-5 !h-5">add_ic_call</mat-icon>
              </span>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Schedule 5-Day Follow-Up', '৫-দিনের কল-ব্যাক শিডিউল') }}
                </h2>
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Log buyer intent when they ask to order later.', 'ক্রেতা পরে অর্ডার করতে চাইলে কল নোট ও রিমাইন্ডার সেট করুন।') }}
                </p>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
              <label class="block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Customer Name', 'ক্রেতার নাম') }} *</span>
                <input
                  type="text"
                  formControlName="customerName"
                  [placeholder]="i18n.bi('e.g. Mahmudul Hasan', 'যেমন: মাহমুদুল হাসান')"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </label>

              <label class="block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Phone Number (BD)', 'ফোন নম্বর') }} *</span>
                <input
                  type="tel"
                  formControlName="customerPhone"
                  placeholder="017XXXXXXXX"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-mono text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </label>
            </div>

            <label class="block font-medium text-slate-700 dark:text-neutral-300">
              <span>{{ i18n.bi('Interested Product (Quick Pick)', 'পণ্য নির্বাচন (ঐচ্ছিক)') }}</span>
              <select
                formControlName="productId"
                (change)="onSelectFollowUpProduct($event)"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-slate-950 dark:text-white focus:outline-none"
              >
                <option value="">{{ i18n.bi('— Select catalog item or type below —', '— তালিকা থেকে বাছাই করুন বা নিচে লিখুন —') }}</option>
                @for (prod of tenantAdmin.products(); track prod.id) {
                  <option [value]="prod.id">{{ prod.name }} (৳{{ prod.salePrice }})</option>
                }
              </select>
            </label>

            <div class="grid grid-cols-2 gap-2.5">
              <label class="block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Product / Variant', 'পণ্য / সাইজ') }}</span>
                <input
                  type="text"
                  formControlName="productName"
                  [placeholder]="i18n.bi('Panjabi L / Navy', 'পাঞ্জাবি L / নেভি')"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-slate-950 dark:text-white focus:outline-none"
                />
              </label>

              <label class="block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Est. Value (৳)', 'সম্ভাব্য মূল্য (৳)') }}</span>
                <input
                  type="number"
                  min="0"
                  formControlName="estimatedValueBdt"
                  placeholder="2150"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-mono text-slate-950 dark:text-white focus:outline-none"
                />
              </label>
            </div>

            <!-- Quick Follow-Up Day Presets (+5 Days Default) -->
            <div class="space-y-1.5">
              <span class="block font-medium text-slate-700 dark:text-neutral-300">
                {{ i18n.bi('Call-Back Reminder Timing', 'কত দিন পর কল-ব্যাক করবেন?') }}
              </span>
              <div class="flex flex-wrap gap-1.5">
                @for (days of followUpDayPresets; track days) {
                  <button
                    type="button"
                    (click)="setFollowUpDelay(days)"
                    class="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors"
                    [class]="
                      followUpForm.controls.followUpDays.value === days
                        ? 'bg-[#032679] text-white'
                        : 'border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] text-slate-700 dark:text-neutral-300 hover:bg-slate-100'
                    "
                  >
                    +{{ days }} {{ i18n.bi('Days', 'দিন') }}
                  </button>
                }
              </div>
              <input
                type="date"
                formControlName="followUpDate"
                class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-mono text-slate-950 dark:text-white focus:outline-none"
              />
            </div>

            <label class="block font-medium text-slate-700 dark:text-neutral-300">
              <span>{{ i18n.bi('Call Note & Promise Summary', 'কল নোট ও ক্রেতার বক্তব্য') }} *</span>
              <textarea
                rows="3"
                formControlName="callNote"
                [placeholder]="i18n.bi('e.g. Buyer gets salary on 5th, wants Navy size L. Call after 4 PM.', 'যেমন: ৫ দিন পর বেতন পেলে নেভি L সাইজ অর্ডার করবেন। বিকেল ৪টার পর কল দিতে বলেছেন।')"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              ></textarea>
            </label>

            <button
              type="submit"
              [disabled]="saving() || followUpForm.invalid"
              class="custom-curved-btn gradient-brand w-full min-h-[38px] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              <app-btn-bubbles />
              <span class="btn-content">
                <mat-icon class="!text-[16px] !w-4 !h-4">alarm_add</mat-icon>
                <span>{{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Follow-Up Reminder', 'ফলো-আপ রিমাইন্ডার সেভ করুন') }}</span>
              </span>
            </button>
          </form>

          <!-- Right: Follow-Up Alert Queue & Call Actions -->
          <div class="xl:col-span-8 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4">
            <!-- Due / Overdue Alert Strip -->
            @if (office.dueFollowUpCounts().urgentTotal > 0) {
              <div class="rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-500/12 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                  <mat-icon class="!text-[20px] !w-5 !h-5 text-amber-600 dark:text-amber-400 shrink-0">notifications_active</mat-icon>
                  <div>
                    <p class="font-bold">
                      {{ office.dueFollowUpCounts().overdue }} {{ i18n.bi('Overdue', 'মেয়াদোত্তীর্ণ') }} ·
                      {{ office.dueFollowUpCounts().dueToday }} {{ i18n.bi('Due Today', 'আজকে কল বাকি') }}
                    </p>
                    <p class="text-[11px] opacity-85">
                      {{ i18n.bi('Call or send WhatsApp reminder now to recover these warm 5-day leads.', 'এই ৫-দিনের হট লিডগুলো কনফার্ম করতে এখনই কল বা হোয়াটসঅ্যাপ মেসেজ দিন।') }}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  (click)="followUpFilter.set('URGENT')"
                  class="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                >
                  {{ i18n.bi('View Urgent Only', 'শুধু জরুরিগুলো দেখুন') }}
                </button>
              </div>
            }

            <!-- Filter Tabs & Search -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-1.5">
                @for (ff of followUpFilters; track ff.id) {
                  <button
                    type="button"
                    (click)="followUpFilter.set(ff.id)"
                    class="rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                    [class]="
                      followUpFilter() === ff.id
                        ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950'
                        : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/10'
                    "
                  >
                    {{ i18n.bi(ff.label, ff.labelBn) }}
                  </button>
                }
              </div>

              <label class="relative block w-full sm:w-56">
                <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2">search</mat-icon>
                <input
                  type="text"
                  [value]="followUpSearch()"
                  (input)="onFollowUpSearch($event)"
                  [placeholder]="i18n.bi('Search phone or customer...', 'ফোন বা নাম দিয়ে খুঁজুন...')"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] pl-8 pr-3 py-1.5 text-xs text-slate-950 dark:text-white focus:outline-none"
                />
              </label>
            </div>

            <!-- Follow-Up Cards List -->
            @if (filteredFollowUps().length === 0) {
              <div class="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-10 text-center text-slate-500 dark:text-neutral-400">
                <mat-icon class="!text-[28px] !w-7 !h-7 mx-auto mb-1 text-slate-400">phone_callback</mat-icon>
                <p class="font-medium">{{ i18n.bi('No customer follow-ups in this filter.', 'এই ফিল্টারে কোনো ফলো-আপ কল নেই।') }}</p>
              </div>
            } @else {
              <div class="space-y-3">
                @for (item of filteredFollowUps(); track item.id) {
                  <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-2.5">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div class="flex flex-wrap items-center gap-2">
                          <h3 class="text-sm font-bold text-slate-950 dark:text-white">{{ item.customerName }}</h3>
                          <span class="font-mono font-semibold text-slate-700 dark:text-neutral-300">{{ item.customerPhone }}</span>
                          <span
                            class="font-mono text-[10.5px] font-bold uppercase"
                            [class]="followUpUrgencyClass(item)"
                          >
                            {{ followUpUrgencyLabel(item) }}
                          </span>
                        </div>

                        <p class="mt-1 text-slate-700 dark:text-neutral-300">{{ item.callNote }}</p>

                        <div class="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-neutral-400">
                          @if (item.productName) {
                            <span class="font-medium text-slate-800 dark:text-neutral-200">
                              <mat-icon class="!text-[13px] !w-3.5 !h-3.5 align-text-bottom">shopping_bag</mat-icon>
                              {{ item.productName }}
                              @if (item.variantLabel) { ({{ item.variantLabel }}) }
                            </span>
                          }
                          @if (item.estimatedValueBdt) {
                            <span class="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              ৳{{ item.estimatedValueBdt | number }}
                            </span>
                          }
                          <span>{{ i18n.bi('Target Date:', 'টার্গেট তারিখ:') }} <strong class="font-mono">{{ item.followUpDate }}</strong></span>
                          @if (item.assignedAgentName) {
                            <span>{{ i18n.bi('Agent:', 'এজেন্ট:') }} {{ item.assignedAgentName }}</span>
                          }
                        </div>
                      </div>
                    </div>

                    <!-- Direct Telesales Actions -->
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-white/8">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <a
                          [href]="'tel:' + item.customerPhone"
                          class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-neutral-200 hover:border-blue-500 hover:text-blue-600"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">call</mat-icon>
                          <span>{{ i18n.bi('Call', 'কল করুন') }}</span>
                        </a>

                        <a
                          [href]="buildWhatsAppLink(item)"
                          target="_blank"
                          rel="noopener"
                          class="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">chat</mat-icon>
                          <span>WhatsApp</span>
                        </a>
                      </div>

                      <div class="flex flex-wrap items-center gap-1.5">
                        @if (item.status === 'PENDING') {
                          <button
                            type="button"
                            (click)="office.snoozeFollowUp(item, 5)"
                            class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c]"
                          >
                            +5d {{ i18n.bi('Snooze', 'পেছান') }}
                          </button>
                          <button
                            type="button"
                            (click)="handleFollowUpStatus(item, 'CONVERTED')"
                            class="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">check_circle</mat-icon>
                            <span>{{ i18n.bi('Converted Order', 'অর্ডার কনফার্ম') }}</span>
                          </button>
                          <button
                            type="button"
                            (click)="handleFollowUpStatus(item, 'COMPLETED')"
                            class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100"
                          >
                            {{ i18n.bi('Mark Done', 'সম্পন্ন') }}
                          </button>
                        } @else {
                          <button
                            type="button"
                            (click)="handleFollowUpStatus(item, 'PENDING')"
                            class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200"
                          >
                            {{ i18n.bi('Reopen', 'পুনরায় খুলুন') }}
                          </button>
                        }
                        <button
                          type="button"
                          (click)="office.deleteFollowUp(item)"
                          class="rounded-lg border border-red-200/80 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/10 p-1.5 text-red-600 dark:text-red-400 hover:bg-red-100"
                          title="Delete reminder"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete</mat-icon>
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminOfficeManagementPage implements OnInit {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly office = inject(OfficeManagementService);
  readonly i18n = inject(AdminI18nService);
  private readonly fbService = inject(FirebaseService);
  private readonly toast = inject(ToastService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly activeTab = signal<OfficeWorkspaceTab>('attendance');
  readonly selectedMonth = signal<string>(formatLocalMonthKey());
  readonly saving = signal<boolean>(false);

  // Stock checker filters
  readonly stockQuery = signal<string>('');
  readonly selectedStoreFilter = signal<string>('ALL');
  readonly stockStatusFilter = signal<StockStatusFilter>('ALL');

  // Follow-up filters
  readonly followUpFilter = signal<FollowUpFilter>('URGENT');
  readonly followUpSearch = signal<string>('');

  readonly workspaceTabs: readonly {
    id: OfficeWorkspaceTab;
    icon: string;
    label: string;
    labelBn: string;
  }[] = [
    {
      id: 'attendance',
      icon: 'fingerprint',
      label: 'Attendance & Salary Ledger',
      labelBn: 'হাজিরা ও বেতন লেজার',
    },
    {
      id: 'stock_checker',
      icon: 'inventory',
      label: 'Multi-Store Stock Checker',
      labelBn: 'মাল্টি-স্টোর স্টক চেকার',
    },
    {
      id: 'follow_ups',
      icon: 'notifications_active',
      label: '5-Day Follow-Up Desk',
      labelBn: '৫-দিন ফলো-আপ ডেস্ক',
    },
  ];

  readonly stockFilters: readonly { id: StockStatusFilter; label: string; labelBn: string }[] = [
    { id: 'ALL', label: 'All', labelBn: 'সব' },
    { id: 'IN_STOCK', label: 'In Stock', labelBn: 'স্টক আছে' },
    { id: 'LOW_STOCK', label: 'Low Stock', labelBn: 'কম স্টক' },
    { id: 'OUT_OF_STOCK', label: 'Out of Stock', labelBn: 'স্টক নেই' },
  ];

  readonly followUpFilters: readonly { id: FollowUpFilter; label: string; labelBn: string }[] = [
    { id: 'URGENT', label: 'Due & Overdue', labelBn: 'আজ ও বকেয়া' },
    { id: 'PENDING', label: 'All Pending', labelBn: 'সব পেন্ডিং' },
    { id: 'CONVERTED', label: 'Converted', labelBn: 'অর্ডার কনফার্ম' },
    { id: 'COMPLETED', label: 'Completed', labelBn: 'সম্পন্ন' },
    { id: 'ALL', label: 'All', labelBn: 'সকল' },
  ];

  readonly followUpDayPresets = [3, 5, 7, 14] as const;

  readonly requiredFeature = computed(() =>
    this.saas.features().find((f) => f.key === 'staff_management_office'),
  );

  readonly featureUnlocked = computed(() =>
    this.saas.hasFeature('staff_management_office'),
  );

  readonly currentUserUid = computed(() => this.fbService.currentUser()?.uid ?? '');

  readonly currentAgentLabel = computed(() => {
    const u = this.fbService.currentUser();
    return u?.displayName || u?.email || 'Agent';
  });

  readonly punchForm = this.formBuilder.nonNullable.group({
    hourlyRateBdt: [150, [Validators.required, Validators.min(0)]],
    note: [''],
  });

  readonly followUpForm = this.formBuilder.nonNullable.group({
    customerName: ['', [Validators.required, Validators.minLength(1)]],
    customerPhone: ['', [Validators.required, Validators.minLength(6)]],
    productId: [''],
    productName: [''],
    variantLabel: [''],
    estimatedValueBdt: [0],
    followUpDays: [5],
    followUpDate: [addDaysLocalDateKey(5), Validators.required],
    callNote: ['', [Validators.required, Validators.minLength(1)]],
  });

  readonly monthlySalaryLedger = computed(() =>
    this.office.computeMonthlySalaryLedger(this.selectedMonth()),
  );

  readonly filteredMonthShifts = computed(() => {
    const month = this.selectedMonth();
    return this.office.shifts().filter((s) => s.monthKey === month);
  });

  readonly activeAgentsCount = computed(() => {
    const unique = new Set<string>();
    for (const s of this.office.shifts()) {
      if (s.status === 'ON_SHIFT') unique.add(s.agentUid);
    }
    return unique.size;
  });

  readonly monthTotals = computed(() => {
    const rows = this.monthlySalaryLedger();
    let totalMinutes = 0;
    let totalSalaryBdt = 0;
    let completedShifts = 0;
    for (const r of rows) {
      totalMinutes += r.totalMinutes;
      totalSalaryBdt += r.totalSalaryBdt;
      completedShifts += r.completedShifts;
    }
    return {
      totalMinutes,
      totalSalaryBdt: Math.round(totalSalaryBdt * 100) / 100,
      completedShifts,
      agentCount: rows.length,
    };
  });

  readonly filteredStockRows = computed(() => {
    const q = this.stockQuery().trim().toLowerCase();
    const storeId = this.selectedStoreFilter();
    const statusFilter = this.stockStatusFilter();

    return this.office.multiStoreStock().filter((row) => {
      if (storeId !== 'ALL' && row.storeId !== storeId) return false;
      const p = row.product;
      const threshold = p.lowStockThreshold ?? 5;
      if (statusFilter === 'IN_STOCK' && p.stockQty <= 0) return false;
      if (statusFilter === 'LOW_STOCK' && (p.stockQty <= 0 || p.stockQty > threshold)) return false;
      if (statusFilter === 'OUT_OF_STOCK' && p.stockQty > 0) return false;

      if (!q) return true;
      const variantText = (p.variants ?? [])
        .map((v) => `${v.sku} ${v.size} ${v.color}`)
        .join(' ')
        .toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q) ||
        row.storeName.toLowerCase().includes(q) ||
        variantText.includes(q)
      );
    });
  });

  readonly stockSummary = computed(() => {
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const row of this.office.multiStoreStock()) {
      const p = row.product;
      const threshold = p.lowStockThreshold ?? 5;
      if (p.stockQty <= 0) outOfStock += 1;
      else if (p.stockQty <= threshold) lowStock += 1;
      else inStock += 1;
    }
    return { inStock, lowStock, outOfStock };
  });

  readonly filteredFollowUps = computed(() => {
    const filter = this.followUpFilter();
    const q = this.followUpSearch().trim().toLowerCase();
    const today = formatLocalDateKey(new Date(this.office.nowTick()));

    return this.office.followUps().filter((item) => {
      if (filter === 'URGENT') {
        if (item.status !== 'PENDING' || item.followUpDate > today) return false;
      } else if (filter === 'PENDING' && item.status !== 'PENDING') {
        return false;
      } else if (filter === 'CONVERTED' && item.status !== 'CONVERTED') {
        return false;
      } else if (filter === 'COMPLETED' && item.status !== 'COMPLETED') {
        return false;
      }

      if (!q) return true;
      return (
        item.customerName.toLowerCase().includes(q) ||
        item.customerPhone.toLowerCase().includes(q) ||
        item.callNote.toLowerCase().includes(q) ||
        (item.productName || '').toLowerCase().includes(q)
      );
    });
  });

  constructor() {
    effect(() => {
      const liveShift = this.office.activeShiftForCurrentUser();
      if (liveShift) {
        this.punchForm.patchValue({
          hourlyRateBdt: liveShift.hourlyRateBdt,
        });
      }
    });
  }

  ngOnInit(): void {
    void this.office.refreshMultiStoreStock();
  }

  selectTab(tab: OfficeWorkspaceTab): void {
    this.activeTab.set(tab);
    if (tab === 'stock_checker' && !this.office.stockLastSyncedAt()) {
      void this.office.refreshMultiStoreStock();
    }
  }

  private guardUnlocked(): boolean {
    if (this.featureUnlocked()) return true;
    const feat = this.requiredFeature();
    this.toast.show(
      this.i18n.bi('Module Locked (Preview Only)', 'মডিউল লক করা (প্রিভিউ মোড)'),
      feat
        ? `Unlock ${feat.name} in Advance Feature Hub to save changes.`
        : 'Unlock Agent Office App in Advance Feature Hub to save changes.',
      'warning',
    );
    return false;
  }

  async handlePunchIn(): Promise<void> {
    if (!this.guardUnlocked()) return;
    const raw = this.punchForm.getRawValue();
    this.saving.set(true);
    try {
      await this.office.punchIn({
        hourlyRateBdt: Number(raw.hourlyRateBdt) || 0,
        note: raw.note,
      });
      this.punchForm.patchValue({ note: '' });
    } catch (err) {
      this.toast.show('Unable to punch in', err instanceof Error ? err.message : String(err), 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async handlePunchOut(shift: OfficeAttendanceShift): Promise<void> {
    if (!this.guardUnlocked()) return;
    const noteVal = this.punchForm.getRawValue().note.trim();
    this.saving.set(true);
    try {
      await this.office.punchOut(shift, noteVal || shift.note || '');
      this.punchForm.patchValue({ note: '' });
    } catch (err) {
      this.toast.show('Unable to punch out', err instanceof Error ? err.message : String(err), 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async bumpRate(shift: OfficeAttendanceShift): Promise<void> {
    if (!this.guardUnlocked()) return;
    const raw = this.punchForm.getRawValue().hourlyRateBdt;
    const nextRate = Number(raw);
    if (!Number.isFinite(nextRate) || nextRate < 0) {
      this.toast.show('Invalid hourly rate', 'Enter a valid BDT hourly rate in the shift rate field.', 'warning');
      return;
    }
    await this.office.updateShiftHourlyRate(shift, nextRate);
  }

  async handleDeleteShift(shift: OfficeAttendanceShift): Promise<void> {
    if (!this.guardUnlocked()) return;
    await this.office.deleteShift(shift);
  }

  onMonthChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    if (/^\d{4}-\d{2}$/.test(val)) {
      this.selectedMonth.set(val);
    }
  }

  formatMins(mins: number): string {
    return formatDurationMinutes(mins);
  }

  formatLiveMinutes(shift: OfficeAttendanceShift): string {
    const startMs = Date.parse(shift.punchInAtIso);
    if (Number.isNaN(startMs)) return '0h 00m';
    const liveMins = Math.max(0, Math.floor((this.office.nowTick() - startMs) / 60000));
    return formatDurationMinutes(liveMins);
  }

  formatTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  exportSalaryCsv(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const rows = this.monthlySalaryLedger();
    if (!rows.length) {
      this.toast.show('No salary rows to export', `No shifts found for ${this.selectedMonth()}.`, 'warning');
      return;
    }
    const headers = [
      'Month',
      'Agent Name',
      'Role',
      'Email',
      'Completed Shifts',
      'Total Minutes',
      'Total Hours',
      'Avg Hourly Rate BDT',
      'Total Salary BDT',
    ];
    const escapeCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) =>
        [
          this.selectedMonth(),
          r.agentName,
          r.agentRole,
          r.agentEmail,
          r.completedShifts,
          r.totalMinutes,
          r.totalHoursDecimal,
          r.avgHourlyRateBdt,
          r.totalSalaryBdt,
        ]
          .map(escapeCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement('a');
    a.href = url;
    a.download = `agent-salary-sheet-${this.selectedMonth()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast.show('Salary sheet exported', `agent-salary-sheet-${this.selectedMonth()}.csv`, 'success');
  }

  // Stock Checker helpers
  onStockQueryInput(event: Event): void {
    this.stockQuery.set((event.target as HTMLInputElement).value);
  }

  onStoreFilterChange(event: Event): void {
    this.selectedStoreFilter.set((event.target as HTMLSelectElement).value || 'ALL');
  }

  stockHealthLabel(p: StoreProduct): string {
    const threshold = p.lowStockThreshold ?? 5;
    if (p.stockQty <= 0) return this.i18n.bi('Out of Stock (0)', 'স্টক শেষ (0)');
    if (p.stockQty <= threshold) return `${this.i18n.bi('Low Stock', 'কম স্টক')} (${p.stockQty})`;
    return `${this.i18n.bi('In Stock', 'স্টক আছে')} (${p.stockQty})`;
  }

  stockHealthClass(p: StoreProduct): string {
    const threshold = p.lowStockThreshold ?? 5;
    if (p.stockQty <= 0) return 'text-red-600 dark:text-red-400';
    if (p.stockQty <= threshold) return 'text-amber-700 dark:text-amber-400';
    return 'text-emerald-700 dark:text-emerald-400';
  }

  async copyProductStockQuote(row: MultiStoreStockRow): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    const p = row.product;
    const variantLine =
      p.variants && p.variants.length
        ? ` | Variants: ${p.variants.map((v) => `${v.size}/${v.color} (${v.stock})`).join(', ')}`
        : '';
    const text = `[${row.storeName}] ${p.name} (${p.sku || 'No SKU'}) — Price: ৳${p.salePrice} | Stock: ${p.stockQty} pcs${variantLine}`;
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show('Stock quote copied', p.name, 'success');
    } catch {
      this.toast.show('Quote ready', text, 'default');
    }
  }

  prefillFollowUpFromStock(row: MultiStoreStockRow): void {
    const p = row.product;
    const firstVar = p.variants?.[0];
    this.followUpForm.patchValue({
      productId: p.id,
      productName: p.name,
      variantLabel: firstVar ? `${firstVar.size} / ${firstVar.color}` : '',
      estimatedValueBdt: p.salePrice,
      followUpDays: 5,
      followUpDate: addDaysLocalDateKey(5),
    });
    this.activeTab.set('follow_ups');
  }

  // Follow-up desk helpers
  setFollowUpDelay(days: number): void {
    this.followUpForm.patchValue({
      followUpDays: days,
      followUpDate: addDaysLocalDateKey(days),
    });
  }

  onSelectFollowUpProduct(event: Event): void {
    const pid = (event.target as HTMLSelectElement).value;
    const found = this.tenantAdmin.products().find((p) => p.id === pid);
    if (!found) return;
    const firstVar = found.variants?.[0];
    this.followUpForm.patchValue({
      productName: found.name,
      variantLabel: firstVar ? `${firstVar.size} / ${firstVar.color}` : '',
      estimatedValueBdt: found.salePrice,
    });
  }

  async handleSaveFollowUp(): Promise<void> {
    if (!this.guardUnlocked()) return;
    if (this.followUpForm.invalid) return;
    const v = this.followUpForm.getRawValue();
    this.saving.set(true);
    try {
      await this.office.createFollowUp({
        customerName: v.customerName,
        customerPhone: v.customerPhone,
        productId: v.productId,
        productName: v.productName,
        variantLabel: v.variantLabel,
        estimatedValueBdt: Number(v.estimatedValueBdt) || 0,
        callNote: v.callNote,
        followUpDays: Number(v.followUpDays) || 5,
        followUpDate: v.followUpDate,
      });
      this.followUpForm.reset({
        customerName: '',
        customerPhone: '',
        productId: '',
        productName: '',
        variantLabel: '',
        estimatedValueBdt: 0,
        followUpDays: 5,
        followUpDate: addDaysLocalDateKey(5),
        callNote: '',
      });
      this.followUpFilter.set('PENDING');
    } catch (err) {
      this.toast.show('Failed to save follow-up', err instanceof Error ? err.message : String(err), 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async handleFollowUpStatus(item: CustomerFollowUp, status: CustomerFollowUpStatus): Promise<void> {
    if (!this.guardUnlocked()) return;
    await this.office.updateFollowUpStatus(item, status);
  }

  onFollowUpSearch(event: Event): void {
    this.followUpSearch.set((event.target as HTMLInputElement).value);
  }

  followUpUrgencyLabel(item: CustomerFollowUp): string {
    if (item.status === 'CONVERTED') return this.i18n.bi('Converted', 'অর্ডার হয়েছে');
    if (item.status === 'COMPLETED') return this.i18n.bi('Completed', 'সম্পন্ন');
    if (item.status === 'CANCELLED') return this.i18n.bi('Cancelled', 'বাতিল');

    const today = formatLocalDateKey(new Date(this.office.nowTick()));
    if (item.followUpDate < today) return this.i18n.bi('Overdue', 'সময় পার হয়েছে');
    if (item.followUpDate === today) return this.i18n.bi('Due Today', 'আজ কল বাকি');
    return `${this.i18n.bi('Scheduled', 'নির্ধারিত')} · ${item.followUpDate}`;
  }

  followUpUrgencyClass(item: CustomerFollowUp): string {
    if (item.status === 'CONVERTED') return 'text-emerald-700 dark:text-emerald-400';
    if (item.status === 'COMPLETED') return 'text-slate-500 dark:text-neutral-400';
    if (item.status === 'CANCELLED') return 'text-red-500';

    const today = formatLocalDateKey(new Date(this.office.nowTick()));
    if (item.followUpDate < today) return 'text-red-600 dark:text-red-400';
    if (item.followUpDate === today) return 'text-amber-700 dark:text-amber-400';
    return 'text-blue-700 dark:text-blue-400';
  }

  buildWhatsAppLink(item: CustomerFollowUp): string {
    const digits = item.customerPhone.replace(/\D/g, '');
    const waPhone = digits.startsWith('88') ? digits : digits.startsWith('01') ? `88${digits}` : digits;
    const storeName = this.saas.activeTenant()?.name || 'our store';
    const itemRef = item.productName ? ` (${item.productName})` : '';
    const msg = `Assalamu Alaikum ${item.customerName}, reaching out from ${storeName} regarding your order follow-up${itemRef}. Would you like us to confirm delivery today?`;
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
  }
}
