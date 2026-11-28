import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { normalizeBdPhone } from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import {
  FraudCustomerProfile,
  FraudDecisionAction,
  FraudLiveCheckResult,
  FraudRiskLevel,
  FraudShieldService,
  FraudShieldTab,
  ReviewQueueItem,
  RiskSignalCategory,
  RiskSignalDetection,
} from '../services/fraud-shield.service';
import { FraudShieldCustomerDrawer } from './fraud-shield/fraud-shield-customer-drawer';
import { FraudShieldProvidersTab } from './fraud-shield/fraud-shield-providers-tab';
import { FraudShieldRulesTab } from './fraud-shield/fraud-shield-rules-tab';
import { FraudShieldVerifyModal, VerifyCustomerTarget } from './fraud-shield/fraud-shield-verify-modal';

@Component({
  selector: 'app-admin-fraud-checker-api-page',
  imports: [
    ReactiveFormsModule,
    MatIconModule,
    RouterLink,
    DecimalPipe,
    BtnBubbles,
    FraudShieldRulesTab,
    FraudShieldProvidersTab,
    FraudShieldCustomerDrawer,
    FraudShieldVerifyModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5 text-xs">
      <!-- Top Fraud Shield Toolbar & 5-Tab Navigation -->
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
            {{ i18n.bi('Fraud Shield', 'ফ্রড শিল্ড') }}
          </h1>

          <!-- 5 Compact Primary Tabs -->
          <div
            role="tablist"
            aria-label="Fraud Shield sections"
            class="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] backdrop-blur-md p-1.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none"
          >
            @for (tab of primaryTabs; track tab.id) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === tab.id"
                (click)="activeTab.set(tab.id)"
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
                  @if (tab.id === 'review_queue' && inReviewCount() > 0) {
                    <span
                      class="font-mono text-[10.5px] font-bold tabular-nums"
                      [class]="activeTab() === tab.id ? 'text-white/90' : 'text-[#ea580c] dark:text-orange-400'"
                    >
                      ({{ inReviewCount() }})
                    </span>
                  }
                </span>
              </button>
            }
          </div>
        </div>

        <a
          routerLink="/admin/fraud-shield"
          class="inline-flex self-start lg:self-auto items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] px-3 py-2 text-[11.5px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] dark:hover:text-orange-300 transition-colors whitespace-nowrap shrink-0"
        >
          <mat-icon class="!text-[16px] !w-4 !h-4">block</mat-icon>
          <span>{{ i18n.bi('IP & Device Blocker', 'IP ও ডিভাইস ব্লকার') }}</span>
        </a>
      </div>

      <!-- ===================================================================== -->
      <!-- TAB 1: LIVE CHECK                                                      -->
      <!-- ===================================================================== -->
      @if (activeTab() === 'live_check') {
        <!-- Top Row: Live Lookup Card (8 cols) + 3 KPI Cards (4 cols) -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <!-- Live Fraud Check Lookup Card -->
          <div class="xl:col-span-8 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 flex flex-col justify-between gap-4 shadow-[0_2px_14px_rgba(15,23,42,0.03)] dark:shadow-none">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="flex items-start gap-2.5">
                <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
                  <mat-icon class="!text-[20px] !w-5 !h-5">bolt</mat-icon>
                </span>
                <div>
                  <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('Live Fraud Check', 'লাইভ ফ্রড চেক') }}
                  </h2>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Check phone, courier and customer risk in real-time', 'রিয়েল-টাইমে ফোন, কুরিয়ার ও কাস্টমার ঝুঁকি যাচাই করুন') }}
                  </p>
                </div>
              </div>
              <span class="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {{ i18n.bi('Real-time Check', 'রিয়েল-টাইম চেক') }}
              </span>
            </div>

            <form [formGroup]="lookupForm" (ngSubmit)="runLookup()" class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <label class="sm:col-span-5 block">
                <span class="block text-[11px] font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  {{ i18n.bi('Phone Number (BD – 11 digit)', 'মোবাইল নম্বর (বাংলাদেশ – ১১ ডিজিট)') }}
                </span>
                <div class="relative">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">call</mat-icon>
                  <input
                    formControlName="phone"
                    placeholder="01712345678"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] pl-9 pr-3 py-2.5 font-mono text-xs font-semibold text-slate-950 dark:text-white placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none tabular-nums"
                  />
                </div>
              </label>

              <label class="sm:col-span-4 block">
                <span class="block text-[11px] font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  {{ i18n.bi('Courier (Optional)', 'কুরিয়ার (ঐচ্ছিক)') }}
                </span>
                <select
                  formControlName="courier"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#ea580c] focus:outline-none"
                >
                  <option value="BD Courier">BD Courier</option>
                  <option value="All Couriers">All Couriers (Auto)</option>
                  <option value="Pathao Courier">Pathao Courier</option>
                  <option value="Steadfast Courier">Steadfast Courier</option>
                  <option value="Sundarban Courier">Sundarban Courier</option>
                  <option value="RedX">RedX</option>
                </select>
              </label>

              <div class="sm:col-span-3">
                <button
                  type="submit"
                  [disabled]="lookupForm.invalid || shield.checkingLive()"
                  class="custom-curved-btn gradient-brand w-full min-h-[38px] text-xs disabled:opacity-50"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">search</mat-icon>
                    <span>
                      {{ shield.checkingLive() ? i18n.bi('Checking...', 'যাচাই হচ্ছে...') : i18n.bi('Instant Lookup', 'ইনস্ট্যান্ট লুকআপ') }}
                    </span>
                  </span>
                </button>
              </div>
            </form>

            @if (shield.liveError(); as errMsg) {
              <div class="rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50/75 dark:bg-red-500/12 px-3.5 py-2.5 text-[11.5px] font-medium text-red-700 dark:text-red-300 flex items-center gap-2">
                <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0">error_outline</mat-icon>
                <span>{{ errMsg }}</span>
              </div>
            }

            @if (shield.quotaSummary(); as q) {
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] px-3 py-2 text-[11px]">
                <span class="font-semibold text-slate-700 dark:text-neutral-200 tabular-nums">
                  {{ i18n.bi('Store Quota:', 'স্টোর কোটা:') }}
                  <strong class="font-mono text-slate-950 dark:text-white">{{ q.usedToday }} / {{ q.dailyLimit }}</strong>
                  {{ i18n.bi('used today', 'আজ ব্যবহৃত') }}
                  @if (q.purchasedCredits > 0) {
                    <span class="ml-1.5 text-emerald-700 dark:text-emerald-400">(+{{ q.purchasedCredits }} credits)</span>
                  }
                </span>
                <span class="text-slate-500 dark:text-neutral-400 tabular-nums">
                  {{ q.totalAvailable }} {{ i18n.bi('remaining', 'বাকি') }}
                  @if (q.allowOwnApiKey) {
                    · {{ i18n.bi('Own API Key Active', 'নিজস্ব API কী সক্রিয়') }}
                  }
                </span>
              </div>
            }

            <!-- 5 Inline Signal Source Readiness Indicators -->
            @if (liveResult(); as live) {
              <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
                @for (src of live.sources; track src.id) {
                  <div class="min-w-0">
                    <div class="flex items-center gap-1 text-[11px] font-semibold text-slate-800 dark:text-neutral-200 truncate">
                      <mat-icon
                        class="!text-[14px] !w-3.5 !h-3.5 shrink-0"
                        [class]="
                          src.tone === 'emerald'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : src.tone === 'amber'
                              ? 'text-amber-500'
                              : 'text-slate-400 dark:text-neutral-500'
                        "
                      >
                        {{ src.tone === 'emerald' ? 'check_circle' : src.tone === 'amber' ? 'warning' : 'info' }}
                      </mat-icon>
                      <span class="truncate">{{ i18n.bi(src.label, src.labelBn) }}</span>
                    </div>
                    <p
                      class="mt-0.5 pl-4.5 text-[10.5px] font-semibold"
                      [class]="
                        src.tone === 'emerald'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : src.tone === 'amber'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-500 dark:text-neutral-400'
                      "
                    >
                      {{ src.statusText }}
                    </p>
                  </div>
                }
              </div>
            } @else {
              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[11px] text-slate-500 dark:text-neutral-400">
                <span>{{ i18n.bi('Supports English (017...) and Bengali (০১৭...) 11-digit BD numbers.', 'ইংরেজি (017...) বা বাংলা (০১৭...) ১১ ডিজিটের মোবাইল নম্বর লিখুন।') }}</span>
                <span class="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">4-Source Engine Ready</span>
              </div>
            }
          </div>

          <!-- 3 Right KPI Cards -->
          <div class="xl:col-span-4 grid grid-cols-3 gap-3">
            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex flex-col justify-between">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/15 text-[#032679] dark:text-blue-300">
                <mat-icon class="!text-[19px] !w-5 !h-5">storage</mat-icon>
              </span>
              <div class="mt-3">
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-tight">
                  {{ shield.totalChecksToday() | number }}
                </p>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">Total Checks (Today)</p>
                <p class="mt-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {{ shield.quotaSummary() ? (shield.quotaSummary()!.totalAvailable + ' left') : 'Live Ledger' }}
                </p>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex flex-col justify-between">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <mat-icon class="!text-[19px] !w-5 !h-5">verified_user</mat-icon>
              </span>
              <div class="mt-3">
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-tight">
                  {{ shield.providerUptimePct() }}%
                </p>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">Verified Rate</p>
                <p
                  class="mt-2 text-[11px] font-bold"
                  [class]="shield.providerUptimePct() >= 80 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'"
                >
                  {{ shield.providerUptimePct() >= 80 ? 'Healthy' : 'Partial' }}
                </p>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex flex-col justify-between">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15 text-[#ea580c] dark:text-orange-300">
                <mat-icon class="!text-[19px] !w-5 !h-5">timer</mat-icon>
              </span>
              <div class="mt-3">
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-tight">
                  {{ liveResult()?.latencyMs ?? shield.avgResponseMs() }} ms
                </p>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">Avg. Response</p>
                <p class="mt-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  {{ liveResult()?.dataStatus || 'Live' }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- Main Result Split: Left 8 Cols (Check Result + Courier Summary & Provider Status) | Right 4 Cols (Customer Overview + Key Risk Signals) -->
        @if (liveResult(); as live) {
          <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <!-- LEFT 8 COLS -->
            <div class="xl:col-span-8 space-y-4">
              <!-- Check Result Card -->
              <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5">
                    <span
                      class="flex h-8 w-8 items-center justify-center rounded-full shrink-0"
                      [class]="
                        live.riskLevel === 'HIGH'
                          ? 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400'
                          : live.riskLevel === 'MEDIUM'
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : live.riskLevel === 'UNKNOWN'
                              ? 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-neutral-300'
                              : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      "
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">check_circle_outline</mat-icon>
                    </span>
                    <div>
                      <div class="flex items-center gap-2">
                        <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                          {{ i18n.bi('Check Result', 'যাচাই ফলাফল') }}
                        </h3>
                        <span class="rounded-md bg-slate-100 dark:bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-700 dark:text-neutral-200">
                          {{ live.dataStatus }}
                        </span>
                      </div>
                      <p class="font-mono text-[11px] text-slate-500 dark:text-neutral-400 tabular-nums">
                        Lookup completed in {{ live.checkedAtLabel }}
                      </p>
                    </div>
                  </div>

                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      (click)="showHistory.set(!showHistory())"
                      class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-1.5 font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] transition-colors whitespace-nowrap"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">history</mat-icon>
                      <span>Check History ({{ shield.checkHistory().length }})</span>
                    </button>
                    <button
                      type="button"
                      (click)="resetLookup()"
                      class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-1.5 font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] transition-colors whitespace-nowrap"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">refresh</mat-icon>
                      <span>New Check</span>
                    </button>
                  </div>
                </div>

                <!-- Optional Recent Check History Strip -->
                @if (showHistory()) {
                  <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-3 space-y-2">
                    <p class="text-[11px] font-bold text-slate-700 dark:text-neutral-200">Recent Session Lookups</p>
                    @if (shield.checkHistory().length === 0) {
                      <p class="text-[11px] text-slate-500 dark:text-neutral-400">Run a lookup above to build session check history.</p>
                    } @else {
                      <div class="flex flex-wrap gap-2">
                        @for (hist of shield.checkHistory(); track hist.id) {
                          <button
                            type="button"
                            (click)="selectHistoryItem(hist)"
                            class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-2.5 py-1 text-[11px] font-mono text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] transition-colors tabular-nums"
                          >
                            {{ hist.maskedPhone }} · Score {{ hist.riskScore }}
                          </button>
                        }
                      </div>
                    }
                  </div>
                }

                <!-- Semi-Circular Risk Gauge + Score + Confidence + Decision -->
                <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-center pt-1">
                  <!-- SVG Semi-Circular Risk Gauge -->
                  <div class="md:col-span-4 flex flex-col items-center justify-center">
                    <div class="relative w-44 h-24">
                      <svg viewBox="0 0 180 100" class="w-full h-full overflow-visible" aria-label="Risk score gauge">
                        <defs>
                          <linearGradient id="fraudGaugeGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                            <stop offset="0%" stop-color="#16a34a" />
                            <stop offset="50%" stop-color="#f59e0b" />
                            <stop offset="100%" stop-color="#dc2626" />
                          </linearGradient>
                        </defs>
                        <!-- Background Track -->
                        <path
                          d="M 18 88 A 72 72 0 0 1 162 88"
                          fill="none"
                          stroke="currentColor"
                          class="text-slate-200 dark:text-white/12"
                          stroke-width="12"
                          stroke-linecap="round"
                        />
                        <!-- Active Score Arc -->
                        <path
                          d="M 18 88 A 72 72 0 0 1 162 88"
                          fill="none"
                          stroke="url(#fraudGaugeGrad)"
                          stroke-width="12"
                          stroke-linecap="round"
                          [attr.stroke-dasharray]="gaugeCircumference"
                          [attr.stroke-dashoffset]="gaugeDashOffset()"
                        />
                      </svg>
                      <div class="absolute inset-x-0 bottom-0 flex flex-col items-center">
                        <span class="font-mono text-3xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">
                          {{ live.riskScore }}
                        </span>
                        <span class="font-mono text-[11px] font-semibold text-slate-400 dark:text-neutral-500">/100</span>
                      </div>
                    </div>
                    <span
                      class="mt-2 text-[11.5px] font-bold"
                      [class]="
                        live.riskLevel === 'HIGH'
                          ? 'text-red-600 dark:text-red-400'
                          : live.riskLevel === 'MEDIUM'
                            ? 'text-amber-600 dark:text-amber-400'
                            : live.riskLevel === 'UNKNOWN'
                              ? 'text-slate-600 dark:text-neutral-300'
                              : 'text-emerald-600 dark:text-emerald-400'
                      "
                    >
                      {{
                        live.riskLevel === 'HIGH'
                          ? 'High Risk'
                          : live.riskLevel === 'MEDIUM'
                            ? 'Medium Risk'
                            : live.riskLevel === 'UNKNOWN'
                              ? 'Unverified'
                              : 'Low Risk'
                      }}
                    </span>
                  </div>

                  <!-- Score / Confidence / Recommended Decision -->
                  <div class="md:col-span-8 space-y-3">
                    <div class="grid grid-cols-3 gap-3 items-end">
                      <div>
                        <p class="text-[11px] font-medium text-slate-500 dark:text-neutral-400">Risk Score</p>
                        <p class="mt-1 font-mono tabular-nums">
                          <span
                            class="text-2xl font-extrabold"
                            [class]="
                              live.riskLevel === 'HIGH'
                                ? 'text-red-600 dark:text-red-400'
                                : live.riskLevel === 'MEDIUM'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : live.riskLevel === 'UNKNOWN'
                                    ? 'text-slate-700 dark:text-neutral-200'
                                    : 'text-emerald-600 dark:text-emerald-400'
                            "
                          >
                            {{ live.riskScore }}
                          </span>
                          <span class="text-xs font-semibold text-slate-400 dark:text-neutral-500">/100</span>
                        </p>
                      </div>

                      <div>
                        <p class="text-[11px] font-medium text-slate-500 dark:text-neutral-400">Confidence</p>
                        <p class="mt-1 font-mono text-2xl font-extrabold text-[#032679] dark:text-orange-400 tabular-nums">
                          {{ live.confidence }}%
                        </p>
                      </div>

                      <div>
                        <p class="text-[11px] font-medium text-slate-500 dark:text-neutral-400 mb-1">Decision (Recommended)</p>
                        <select
                          [value]="live.recommendedDecision"
                          (change)="applyLiveDecision($any($event.target).value)"
                          class="w-full rounded-xl border px-3 py-2 text-xs font-bold focus:outline-none"
                          [class]="
                            live.recommendedDecision === 'BLOCK'
                              ? 'border-red-300 dark:border-red-500/40 bg-red-50/70 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                              : live.recommendedDecision === 'REVIEW'
                                ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          "
                        >
                          <option value="BLOCK">Block</option>
                          <option value="REVIEW">Review</option>
                          <option value="ALLOW">Allow</option>
                        </select>
                      </div>
                    </div>

                    <!-- Risk Summary Callout -->
                    <div
                      class="rounded-xl border px-3.5 py-2.5 flex items-start gap-2"
                      [class]="
                        live.riskLevel === 'HIGH'
                          ? 'border-red-200/80 dark:border-red-500/30 bg-red-50/60 dark:bg-red-500/10 text-red-700 dark:text-red-300'
                          : live.riskLevel === 'MEDIUM' || live.riskLevel === 'UNKNOWN'
                            ? 'border-amber-200/80 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
                            : 'border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                      "
                    >
                      <mat-icon class="!text-[16px] !w-4 !h-4 mt-0.5 shrink-0">
                        {{ live.riskLevel === 'HIGH' ? 'error_outline' : live.riskLevel === 'MEDIUM' || live.riskLevel === 'UNKNOWN' ? 'warning_amber' : 'check_circle_outline' }}
                      </mat-icon>
                      <p class="text-[11.5px] font-medium leading-snug">{{ live.summaryText }}</p>
                    </div>
                  </div>
                </div>

                <!-- Action Decision Buttons + Neutral Verify Customer Button (for Review or Block) -->
                <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-3 border-t border-slate-200/70 dark:border-white/10">
                  <button
                    type="button"
                    (click)="applyLiveDecision('ALLOW')"
                    class="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-semibold transition-all"
                    [class]="
                      live.appliedDecision === 'ALLOW'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-white/[0.04] text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">check</mat-icon>
                    <span>Allow</span>
                  </button>

                  <button
                    type="button"
                    (click)="applyLiveDecision('REVIEW')"
                    class="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-semibold transition-all"
                    [class]="
                      live.appliedDecision === 'REVIEW'
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'border-amber-200 dark:border-amber-500/30 bg-white dark:bg-white/[0.04] text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">visibility</mat-icon>
                    <span>Review</span>
                  </button>

                  <button
                    type="button"
                    (click)="applyLiveDecision('BLOCK')"
                    class="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-semibold transition-all"
                    [class]="
                      live.appliedDecision === 'BLOCK'
                        ? 'border-red-500 bg-red-50 dark:bg-red-500/20 text-red-700 dark:text-red-300'
                        : 'border-red-200 dark:border-red-500/30 bg-white dark:bg-white/[0.04] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15'
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">block</mat-icon>
                    <span>Block</span>
                  </button>

                  @if (live.recommendedDecision === 'REVIEW' || live.recommendedDecision === 'BLOCK') {
                    <span class="hidden sm:inline-block h-6 w-px bg-slate-200 dark:bg-white/15 mx-1"></span>
                    <button
                      type="button"
                      (click)="openVerifyModalFromLive()"
                      class="custom-curved-btn gradient-brand min-h-[36px] px-4 text-xs"
                    >
                      <app-btn-bubbles />
                      <span class="btn-content">
                        <mat-icon class="!text-[16px] !w-4 !h-4">verified_user</mat-icon>
                        <span>{{ i18n.bi('Verify Customer', 'কাস্টমার ভেরিফাই করুন') }}</span>
                      </span>
                    </button>
                  }
                </div>
              </div>

              <!-- Bottom Sub-Grid: Courier Summary + Provider Status -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Courier Summary -->
                <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3">
                  <div class="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#032679] dark:text-orange-400">local_shipping</mat-icon>
                    <span>{{ i18n.bi('Courier Summary', 'কুরিয়ার সারসংক্ষেপ') }}</span>
                  </div>
                  <div class="space-y-2 text-[12px] tabular-nums">
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Courier Provider</span>
                      <span class="inline-flex items-center gap-1 font-bold text-slate-950 dark:text-white">
                        {{ live.courierSummary.primaryProvider }}
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-emerald-600 dark:text-emerald-400">check_circle</mat-icon>
                      </span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Courier Delivery Rate</span>
                      <span
                        class="font-mono font-extrabold"
                        [class]="live.courierSummary.deliveryRatePct < 50 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'"
                      >
                        {{ live.courierSummary.deliveryRatePct }}% ({{ live.courierSummary.delivered }} / {{ live.courierSummary.totalOrders }})
                      </span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Total Orders (Courier)</span>
                      <span class="font-mono font-bold text-slate-900 dark:text-white">{{ live.courierSummary.totalOrders }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Delivered</span>
                      <span class="font-mono font-bold text-emerald-600 dark:text-emerald-400">{{ live.courierSummary.delivered }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Returned / Failed</span>
                      <span class="font-mono font-bold text-red-600 dark:text-red-400">{{ live.courierSummary.returnedFailed }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Last Checked</span>
                      <span class="font-mono font-semibold text-slate-800 dark:text-neutral-200">{{ live.courierSummary.lastDeliveryLabel }}</span>
                    </div>
                  </div>
                </div>

                <!-- Provider Status -->
                <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3">
                  <div class="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#032679] dark:text-orange-400">dns</mat-icon>
                    <span>{{ i18n.bi('Provider Status', 'প্রোভাইডার স্ট্যাটাস') }}</span>
                  </div>
                  <div class="divide-y divide-slate-200/70 dark:divide-white/10">
                    @for (ps of live.providerStatuses; track ps.provider) {
                      <div class="flex items-center justify-between gap-2 py-2.5 text-[12px] tabular-nums">
                        <span class="font-bold text-slate-900 dark:text-white truncate">{{ ps.provider }}</span>
                        <div class="flex items-center gap-3 shrink-0">
                          <span
                            class="text-[11px] font-semibold"
                            [class]="ps.status === 'Active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'"
                          >
                            {{ ps.status }}
                          </span>
                          <span class="font-mono text-[11px] text-slate-500 dark:text-neutral-400">{{ ps.latencyMs }} ms</span>
                          <span
                            class="inline-flex items-center gap-0.5 text-[11px] font-bold"
                            [class]="ps.live ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500'"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ ps.live ? 'check' : 'remove_circle_outline' }}</mat-icon>
                            {{ ps.live ? 'Live' : 'No Data' }}
                          </span>
                        </div>
                      </div>
                    }
                  </div>
                </div>
              </div>
            </div>

            <!-- RIGHT 4 COLS: Customer Overview + Key Risk Signals -->
            <div class="xl:col-span-4 space-y-4">
              <!-- Customer Overview -->
              <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#032679] dark:text-orange-400">person_outline</mat-icon>
                    <span>{{ i18n.bi('Customer Overview', 'কাস্টমার ওভারভিউ') }}</span>
                  </div>
                  <button
                    type="button"
                    [disabled]="drawerLoading()"
                    (click)="openDrawerForLive()"
                    class="text-[11px] font-semibold text-[#ea580c] dark:text-orange-400 hover:underline whitespace-nowrap disabled:opacity-50"
                  >
                    {{ drawerLoading() ? 'Loading...' : i18n.bi('Full Details', 'বিস্তারিত') + ' →' }}
                  </button>
                </div>

                <div class="divide-y divide-slate-200/70 dark:divide-white/10 text-[12px]">
                  <div class="flex items-center justify-between py-2 gap-2">
                    <span class="text-slate-500 dark:text-neutral-400">Phone</span>
                    <div class="flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      <span>{{ live.customerOverview.maskedPhone }}</span>
                      <button type="button" (click)="copyValue(live.phone, 'Phone')" class="text-slate-400 hover:text-[#ea580c]">
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                      </button>
                    </div>
                  </div>
                  <div class="flex items-center justify-between py-2 gap-2">
                    <span class="text-slate-500 dark:text-neutral-400">Linked Email</span>
                    <div class="flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-white">
                      <span>{{ live.customerOverview.linkedEmail }}</span>
                      <button type="button" (click)="copyValue(live.customerOverview.linkedEmail, 'Email')" class="text-slate-400 hover:text-[#ea580c]">
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                      </button>
                    </div>
                  </div>
                  <div class="flex items-center justify-between py-2 gap-2">
                    <span class="text-slate-500 dark:text-neutral-400">Location (IP)</span>
                    <span class="font-semibold text-slate-900 dark:text-white">{{ live.customerOverview.locationIp }}</span>
                  </div>
                  <div class="flex items-center justify-between py-2 gap-2">
                    <span class="text-slate-500 dark:text-neutral-400">Network</span>
                    <span class="font-semibold text-slate-900 dark:text-white">{{ live.customerOverview.networkIsp }}</span>
                  </div>
                  <div class="flex items-center justify-between py-2 gap-2">
                    <span class="text-slate-500 dark:text-neutral-400">Device</span>
                    <span class="font-semibold text-slate-900 dark:text-white">{{ live.customerOverview.deviceLabel }}</span>
                  </div>
                </div>
              </div>

              <!-- Key Risk Signals -->
              <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3">
                <div class="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#ea580c] dark:text-orange-400">monitoring</mat-icon>
                  <span>{{ i18n.bi('Key Risk Signals', 'প্রধান ঝুঁকি সিগন্যাল') }}</span>
                </div>

                <div class="divide-y divide-slate-200/70 dark:divide-white/10">
                  @for (sig of live.keySignals; track sig.id) {
                    <div class="flex items-start justify-between gap-2.5 py-2.5 text-[12px]">
                      <div class="flex items-start gap-2 min-w-0">
                        <mat-icon
                          class="!text-[16px] !w-4 !h-4 mt-0.5 shrink-0"
                          [class]="
                            sig.severity === 'HIGH'
                              ? 'text-red-500'
                              : sig.severity === 'MEDIUM'
                                ? 'text-amber-500'
                                : 'text-emerald-500'
                          "
                        >
                          {{ sig.severity === 'HIGH' ? 'cancel' : sig.severity === 'MEDIUM' ? 'warning' : 'check_circle' }}
                        </mat-icon>
                        <span class="font-medium text-slate-800 dark:text-neutral-200 leading-snug">{{ sig.label }}</span>
                      </div>
                      <span
                        class="text-[11px] font-bold shrink-0"
                        [class]="
                          sig.severity === 'HIGH'
                            ? 'text-red-600 dark:text-red-400'
                            : sig.severity === 'MEDIUM'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-600 dark:text-sky-400'
                        "
                      >
                        {{ sig.severity === 'HIGH' ? 'High' : sig.severity === 'MEDIUM' ? 'Medium' : 'Low' }}
                      </span>
                    </div>
                  }
                </div>
              </div>
            </div>
          </div>
        } @else {
          <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <div class="flex items-start gap-3">
              <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
                <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">policy</mat-icon>
              </span>
              <div>
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Ready for Real-Time Fraud Evaluation', 'রিয়েল-টাইম ফ্রড যাচাইয়ের জন্য প্রস্তুত') }}
                </h3>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Run an Instant Lookup above to query active courier providers, cross-store signal hashes, and your store quota in real time.', 'কুরিয়ার প্রোভাইডার, ক্রস-স্টোর সিগন্যাল এবং ডেলিভারি ইতিহাস দেখতে উপরে মোবাইল নম্বর দিয়ে ইনস্ট্যান্ট লুকআপ করুন।') }}
                </p>
              </div>
            </div>
            @if (shield.checkHistory().length > 0) {
              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <span class="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">Recent:</span>
                @for (hist of shield.checkHistory().slice(0, 4); track hist.id) {
                  <button
                    type="button"
                    (click)="selectHistoryItem(hist)"
                    class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] text-slate-700 dark:text-neutral-200 hover:border-[#ea580c]"
                  >
                    {{ hist.maskedPhone }} ({{ hist.riskScore }})
                  </button>
                }
              </div>
            }
          </div>
        }
      }

      <!-- ===================================================================== -->
      <!-- TAB 2: RISK SIGNALS                                                    -->
      <!-- ===================================================================== -->
      @if (activeTab() === 'risk_signals') {
        <div class="space-y-4">
          <!-- Risk Signals Header -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
                <mat-icon class="!text-[20px] !w-5 !h-5">monitoring</mat-icon>
              </span>
              <div>
                <h2 class="text-base font-bold tracking-tight text-slate-950 dark:text-white">
                  {{ i18n.bi('Risk Signals', 'রিস্ক সিগন্যাল') }}
                </h2>
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Fraud risk signals from multiple sources. Review, analyze and take action on potential threats.', 'একাধিক সোর্স থেকে ফ্রড রিস্ক সিগন্যাল বিশ্লেষণ ও পর্যালোচনা করুন।') }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <select
                [value]="signalRange()"
                (change)="signalRange.set($any($event.target).value)"
                class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200"
              >
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="today">Today</option>
              </select>
              <button
                type="button"
                (click)="refreshSignals()"
                aria-label="Refresh signals"
                class="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-neutral-300 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">refresh</mat-icon>
              </button>
            </div>
          </div>

          <!-- 5 Category Sub-Tabs -->
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] p-1.5">
            @for (cat of signalCategories; track cat.id) {
              <button
                type="button"
                (click)="activeSignalCat.set(cat.id)"
                class="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold transition-all whitespace-nowrap"
                [class]="
                  activeSignalCat() === cat.id
                    ? 'bg-orange-50 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 ring-1 ring-orange-200 dark:ring-orange-500/35'
                    : 'text-slate-600 dark:text-neutral-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white'
                "
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">{{ cat.icon }}</mat-icon>
                <span class="truncate">{{ cat.label }}</span>
              </button>
            }
          </div>

          <!-- 6 KPI Strip -->
          <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            @for (kpi of riskSignalKpis(); track kpi.label) {
              <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 space-y-2">
                <mat-icon class="!text-[20px] !w-5 !h-5" [class]="kpi.iconClass">{{ kpi.icon }}</mat-icon>
                <div>
                  <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-tight">{{ kpi.value }}</p>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">{{ kpi.label }}</p>
                </div>
                @if (kpi.delta) {
                  <p class="font-mono text-[11px] font-bold tabular-nums" [class]="kpi.deltaClass">{{ kpi.delta }}</p>
                }
              </div>
            }
          </div>

          <!-- Recent Detections (8 cols) + Signal Distribution & Top Risk Reasons (4 cols) -->
          <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <!-- Recent Detections Table -->
            <div class="xl:col-span-8 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md overflow-hidden">
              <div class="flex flex-wrap items-center justify-between gap-2.5 px-5 py-4 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">Recent Detections</h3>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">Latest phone, courier, IP & device risk detections</p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <select
                    [value]="signalRiskFilter()"
                    (change)="signalRiskFilter.set($any($event.target).value)"
                    class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-neutral-200"
                  >
                    <option value="ALL">All Risk Levels</option>
                    <option value="HIGH">High Risk</option>
                    <option value="MEDIUM">Medium Risk</option>
                    <option value="LOW">Low Risk</option>
                  </select>

                  <select
                    [value]="signalCourierFilter()"
                    (change)="signalCourierFilter.set($any($event.target).value)"
                    class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-neutral-200"
                  >
                    <option value="ALL">All Couriers</option>
                    <option value="BD Courier">BD Courier</option>
                    <option value="Pathao Courier">Pathao Courier</option>
                    <option value="Sundarban">Sundarban</option>
                  </select>

                  <div class="relative">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">search</mat-icon>
                    <input
                      type="text"
                      [value]="signalSearch()"
                      (input)="signalSearch.set($any($event.target).value)"
                      placeholder="Search phone or reason..."
                      class="w-44 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                      <th class="px-4 py-3">Time</th>
                      <th class="px-4 py-3">Phone (Masked)</th>
                      <th class="px-4 py-3">Courier</th>
                      <th class="px-4 py-3">Signal & Reason</th>
                      <th class="px-4 py-3 text-right">Score</th>
                      <th class="px-4 py-3">Severity</th>
                      <th class="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200/70 dark:divide-white/10 text-[12px]">
                    @for (det of filteredDetections(); track det.id) {
                      <tr class="hover:bg-slate-50/75 dark:hover:bg-white/[0.03] transition-colors">
                        <td class="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                          {{ det.timeLabel }}
                        </td>
                        <td class="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                          {{ det.maskedPhone }}
                        </td>
                        <td class="px-4 py-3 font-semibold text-slate-700 dark:text-neutral-200 whitespace-nowrap">
                          {{ det.courier }}
                        </td>
                        <td class="px-4 py-3 text-slate-600 dark:text-neutral-300 max-w-[230px]">
                          {{ det.reason }}
                        </td>
                        <td class="px-4 py-3 font-mono font-extrabold text-right text-slate-950 dark:text-white tabular-nums">
                          {{ det.riskScore }}
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span
                            class="font-bold text-[11.5px]"
                            [class]="
                              det.severity === 'HIGH'
                                ? 'text-red-600 dark:text-red-400'
                                : det.severity === 'MEDIUM'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-sky-600 dark:text-sky-400'
                            "
                          >
                            {{ det.severity === 'HIGH' ? 'High' : det.severity === 'MEDIUM' ? 'Medium' : 'Low' }}
                          </span>
                        </td>
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            (click)="openDrawerForDetection(det)"
                            class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">visibility</mat-icon>
                            <span>{{ det.actionLabel }}</span>
                          </button>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="7" class="px-4 py-8 text-center text-slate-500 dark:text-neutral-400">
                          No risk detections match the selected category and filters.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Right Charts: Signal Distribution Donut + Top Risk Reasons -->
            <div class="xl:col-span-4 space-y-4">
              <!-- Signal Distribution Donut -->
              <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4">
                <div class="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#032679] dark:text-orange-400">donut_large</mat-icon>
                  <span>Signal Distribution</span>
                </div>

                @let dist = donutStats();
                <div class="flex items-center gap-5">
                  <div class="relative h-28 w-28 shrink-0">
                    <svg viewBox="0 0 120 120" class="h-full w-full -rotate-90" aria-label="Signal distribution chart">
                      <circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" class="text-slate-100 dark:text-white/10" stroke-width="14" />
                      <circle cx="60" cy="60" r="44" fill="none" stroke="#032679" stroke-width="14" [attr.stroke-dasharray]="dist.lowDash" stroke-dashoffset="0" />
                      <circle cx="60" cy="60" r="44" fill="none" stroke="#f59e0b" stroke-width="14" [attr.stroke-dasharray]="dist.medDash" [attr.stroke-dashoffset]="dist.medOffset" />
                      <circle cx="60" cy="60" r="44" fill="none" stroke="#dc2626" stroke-width="14" [attr.stroke-dasharray]="dist.highDash" [attr.stroke-dashoffset]="dist.highOffset" />
                    </svg>
                    <div class="absolute inset-0 flex flex-col items-center justify-center">
                      <span class="font-mono text-base font-extrabold text-slate-950 dark:text-white tabular-nums">{{ dist.total | number }}</span>
                      <span class="text-[10px] text-slate-500 dark:text-neutral-400">Total Signals</span>
                    </div>
                  </div>

                  <div class="flex-1 space-y-2.5 text-[11.5px] tabular-nums">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-red-600 dark:text-red-400">High Risk</span>
                      <span class="font-mono font-bold text-slate-900 dark:text-white">{{ dist.highPct }}% ({{ dist.high }})</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-amber-600 dark:text-amber-400">Medium Risk</span>
                      <span class="font-mono font-bold text-slate-900 dark:text-white">{{ dist.mediumPct }}% ({{ dist.medium }})</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-[#032679] dark:text-blue-300">Low Risk</span>
                      <span class="font-mono font-bold text-slate-900 dark:text-white">{{ dist.lowPct }}% ({{ dist.low }})</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Top Risk Reasons -->
              <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3.5">
                <div class="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#ea580c] dark:text-orange-400">trending_up</mat-icon>
                  <span>Top Risk Reasons</span>
                </div>

                <div class="space-y-3">
                  @for (reason of shield.signalAnalytics().topReasons; track reason.label) {
                    <div class="space-y-1">
                      <div class="flex items-center justify-between gap-2 text-[11.5px]">
                        <span class="font-medium text-slate-700 dark:text-neutral-200 truncate">{{ reason.label }}</span>
                        <span class="font-mono font-bold text-slate-950 dark:text-white tabular-nums shrink-0">{{ reason.pct }}%</span>
                      </div>
                      <div class="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div
                          class="h-full rounded-full gradient-brand"
                          [style.width.%]="reason.barWidth"
                        ></div>
                      </div>
                    </div>
                  } @empty {
                    <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                      Run fraud lookups to populate live risk reason analytics.
                    </p>
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- ===================================================================== -->
      <!-- TAB 3: SHIELD RULES                                                    -->
      <!-- ===================================================================== -->
      @if (activeTab() === 'shield_rules') {
        <app-fraud-shield-rules-tab />
      }

      <!-- ===================================================================== -->
      <!-- TAB 4: REVIEW QUEUE                                                    -->
      <!-- ===================================================================== -->
      @if (activeTab() === 'review_queue') {
        <div class="space-y-4">
          <!-- Header -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
                <mat-icon class="!text-[20px] !w-5 !h-5">fact_check</mat-icon>
              </span>
              <div>
                <h2 class="text-base font-bold tracking-tight text-slate-950 dark:text-white">
                  {{ i18n.bi('Review Queue', 'রিভিউ কিউ') }}
                </h2>
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Orders and users that need manual review based on risk signals and rules.', 'রিস্ক সিগন্যাল ও রুলের ভিত্তিতে ম্যানুয়াল রিভিউ প্রয়োজন এমন অর্ডার ও কাস্টমার।') }}
                </p>
              </div>
            </div>

            @if (selectedQueueIds().size > 0) {
              <div class="flex items-center gap-2">
                <span class="font-mono text-[11px] font-bold text-slate-600 dark:text-neutral-300">
                  {{ selectedQueueIds().size }} selected
                </span>
                <button
                  type="button"
                  (click)="applyBulkQueueDecision('ALLOW')"
                  class="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  Allow Selected
                </button>
                <button
                  type="button"
                  (click)="applyBulkQueueDecision('BLOCK')"
                  class="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/15 px-3 py-1.5 text-[11px] font-semibold text-red-700 dark:text-red-300"
                >
                  Block Selected
                </button>
              </div>
            }
          </div>

          <!-- 5 Queue KPI Cards -->
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3">
              <mat-icon class="!text-[22px] !w-5.5 !h-5.5 text-[#032679] dark:text-blue-300 shrink-0">inventory_2</mat-icon>
              <div>
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ inReviewCount() }}</p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">In Review</p>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3">
              <mat-icon class="!text-[22px] !w-5.5 !h-5.5 text-amber-500 shrink-0">schedule</mat-icon>
              <div>
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ blockedQueueCount() }}</p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">Blocked</p>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3">
              <mat-icon class="!text-[22px] !w-5.5 !h-5.5 text-red-500 shrink-0">gpp_bad</mat-icon>
              <div>
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ highRiskQueueCount() }}</p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">High Risk</p>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3">
              <mat-icon class="!text-[22px] !w-5.5 !h-5.5 text-amber-500 shrink-0">warning_amber</mat-icon>
              <div>
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ mediumRiskQueueCount() }}</p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">Medium Risk</p>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3">
              <mat-icon class="!text-[22px] !w-5.5 !h-5.5 text-emerald-600 dark:text-emerald-400 shrink-0">check_circle_outline</mat-icon>
              <div>
                <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ shield.resolvedTodayCount() }}</p>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">Resolved (Today)</p>
              </div>
            </div>
          </div>

          <!-- Search + Filters Bar -->
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="relative flex-1 min-w-[220px]">
              <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">search</mat-icon>
              <input
                type="text"
                [value]="queueSearch()"
                (input)="queueSearch.set($any($event.target).value)"
                placeholder="Search by order ID, phone, email or customer..."
                class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none"
              />
            </div>

            <select
              [value]="queueRiskFilter()"
              (change)="queueRiskFilter.set($any($event.target).value)"
              class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200"
            >
              <option value="ALL">All Risk Levels</option>
              <option value="HIGH">High Risk</option>
              <option value="MEDIUM">Medium Risk</option>
              <option value="LOW">Low Risk</option>
            </select>

            <select
              [value]="queueStatusFilter()"
              (change)="queueStatusFilter.set($any($event.target).value)"
              class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200"
            >
              <option value="ALL">All Status</option>
              <option value="In Review">In Review</option>
              <option value="Allowed">Allowed</option>
              <option value="Blocked">Blocked</option>
            </select>

            <select
              [value]="queueSourceFilter()"
              (change)="queueSourceFilter.set($any($event.target).value)"
              class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200"
            >
              <option value="ALL">All Sources</option>
              <option value="Auto Rule">Auto Rule</option>
              <option value="Risk Engine">Risk Engine</option>
              <option value="Live Check">Live Check</option>
              <option value="Rule Match">Rule Match</option>
            </select>
          </div>

          <!-- Review Queue Table -->
          <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                    <th class="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        [checked]="allFilteredQueueSelected()"
                        (change)="toggleSelectAllQueue()"
                        aria-label="Select all review items"
                        class="rounded border-slate-300 accent-[#ea580c]"
                      />
                    </th>
                    <th class="px-4 py-3">Order / Customer</th>
                    <th class="px-4 py-3 text-right">Risk Score</th>
                    <th class="px-4 py-3">Risk Level</th>
                    <th class="px-4 py-3">Key Signals</th>
                    <th class="px-4 py-3">Source</th>
                    <th class="px-4 py-3">Queue Time</th>
                    <th class="px-4 py-3">Status</th>
                    <th class="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200/70 dark:divide-white/10 text-[12px]">
                  @for (item of filteredQueue(); track item.id) {
                    <tr class="hover:bg-slate-50/75 dark:hover:bg-white/[0.03] transition-colors">
                      <td class="px-4 py-3">
                        <input
                          type="checkbox"
                          [checked]="selectedQueueIds().has(item.id)"
                          (change)="toggleQueueSelection(item.id)"
                          aria-label="Select order"
                          class="rounded border-slate-300 accent-[#ea580c]"
                        />
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <p class="font-mono font-bold text-slate-950 dark:text-white">{{ item.orderId }}</p>
                        <p class="text-[11px] font-medium text-slate-600 dark:text-neutral-300">{{ item.customerName }}</p>
                        <p class="font-mono text-[10.5px] text-slate-400 dark:text-neutral-500 tabular-nums">{{ item.maskedPhone }}</p>
                      </td>
                      <td
                        class="px-4 py-3 font-mono text-base font-extrabold text-right tabular-nums"
                        [class]="
                          item.riskScore >= 75
                            ? 'text-red-600 dark:text-red-400'
                            : item.riskScore >= 55
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#032679] dark:text-blue-300'
                        "
                      >
                        {{ item.riskScore }}
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span
                          class="font-bold text-[11.5px]"
                          [class]="
                            item.riskLevel === 'HIGH'
                              ? 'text-red-600 dark:text-red-400'
                              : item.riskLevel === 'MEDIUM'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-sky-600 dark:text-sky-400'
                          "
                        >
                          {{ item.riskLevel === 'HIGH' ? 'High' : item.riskLevel === 'MEDIUM' ? 'Medium' : 'Low' }}
                        </span>
                      </td>
                      <td class="px-4 py-3 text-[11.5px] text-slate-600 dark:text-neutral-300 max-w-[260px]">
                        {{ item.keySignals.join(' · ') }}
                      </td>
                      <td class="px-4 py-3 font-semibold text-slate-700 dark:text-neutral-200 whitespace-nowrap">
                        {{ item.source }}
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <p class="font-semibold text-slate-800 dark:text-neutral-200">{{ item.queueAgeLabel }}</p>
                        <p class="font-mono text-[10.5px] text-slate-400 dark:text-neutral-500 tabular-nums">{{ item.queueTimestamp }}</p>
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span
                          class="font-bold text-[11.5px]"
                          [class]="
                            item.status === 'Allowed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.status === 'Blocked'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                          "
                        >
                          {{ item.status }}
                        </span>
                      </td>
                      <td class="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          (click)="openDrawerForQueueItem(item)"
                          class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-1.5 text-[11.5px] font-semibold text-slate-800 dark:text-white hover:border-[#ea580c] hover:text-[#ea580c] dark:hover:text-orange-300 transition-colors"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">visibility</mat-icon>
                          <span>Review</span>
                        </button>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="9" class="px-4 py-8 text-center text-slate-500 dark:text-neutral-400">
                        No review queue items match your filter criteria.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="flex items-center justify-between px-5 py-3 border-t border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-neutral-400">
              <span class="tabular-nums">Showing {{ filteredQueue().length }} of {{ shield.reviewQueue().length }} queue items</span>
              <span>Click <strong>Review</strong> on any row to inspect full customer profile & take action</span>
            </div>
          </div>
        </div>
      }

      <!-- ===================================================================== -->
      <!-- TAB 5: PROVIDER INTEGRATIONS & VERIFICATION CHANNELS                   -->
      <!-- ===================================================================== -->
      @if (activeTab() === 'providers') {
        <app-fraud-shield-providers-tab />
      }
    </div>

    <!-- Customer Details Slide-Over Drawer -->
    <app-fraud-shield-customer-drawer
      [profile]="activeDrawerProfile()"
      (closed)="activeDrawerProfile.set(null)"
      (decisionSaved)="onDrawerDecisionSaved($event)"
      (openVerifyModal)="openVerifyModalFromProfile($event)"
    />

    <!-- Neutral Verify Customer Modal -->
    <app-fraud-shield-verify-modal
      [target]="activeVerifyTarget()"
      (closed)="activeVerifyTarget.set(null)"
    />
  `,
})
export class AdminFraudCheckerApiPage {
  readonly saas = inject(SaasStoreService);
  readonly shield = inject(FraudShieldService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly activeTab = signal<FraudShieldTab>('live_check');
  readonly showHistory = signal(false);
  readonly drawerLoading = signal(false);
  readonly activeDrawerProfile = signal<FraudCustomerProfile | null>(null);
  readonly activeVerifyTarget = signal<VerifyCustomerTarget | null>(null);

  // Risk Signals state
  readonly signalRange = signal('7d');
  readonly activeSignalCat = signal<RiskSignalCategory>('phone_courier');
  readonly signalRiskFilter = signal<'ALL' | FraudRiskLevel>('ALL');
  readonly signalCourierFilter = signal('ALL');
  readonly signalSearch = signal('');

  // Review Queue state
  readonly queueSearch = signal('');
  readonly queueRiskFilter = signal<'ALL' | FraudRiskLevel>('ALL');
  readonly queueStatusFilter = signal('ALL');
  readonly queueSourceFilter = signal('ALL');
  readonly selectedQueueIds = signal<Set<string>>(new Set());

  readonly gaugeCircumference = 226.19; // half circumference of r=72

  readonly primaryTabs: { id: FraudShieldTab; label: string; labelBn: string; icon: string }[] = [
    { id: 'live_check', label: 'Live Check', labelBn: 'লাইভ চেক', icon: 'search' },
    { id: 'risk_signals', label: 'Risk Signals', labelBn: 'রিস্ক সিগন্যাল', icon: 'layers' },
    { id: 'shield_rules', label: 'Shield Rules', labelBn: 'শিল্ড রুলস', icon: 'verified_user' },
    { id: 'review_queue', label: 'Review Queue', labelBn: 'রিভিউ কিউ', icon: 'fact_check' },
    { id: 'providers', label: 'Provider Integrations', labelBn: 'প্রোভাইডার ও চ্যানেল', icon: 'link' },
  ];

  readonly signalCategories: { id: RiskSignalCategory; label: string; icon: string }[] = [
    { id: 'phone_courier', label: 'Phone & Courier', icon: 'local_shipping' },
    { id: 'ip_network', label: 'IP & Network', icon: 'wifi' },
    { id: 'device_browser', label: 'Device & Browser', icon: 'devices' },
    { id: 'email_identity', label: 'Email & Identity', icon: 'mail_outline' },
    { id: 'shared_network', label: 'Shared Fraud Network', icon: 'hub' },
  ];

  readonly riskSignalKpis = computed(() => {
    const a = this.shield.signalAnalytics();
    return [
      {
        label: 'Checks Today',
        value: String(this.shield.totalChecksToday()),
        delta: this.shield.quotaSummary() ? `${this.shield.quotaSummary()!.totalAvailable} quota left` : '',
        icon: 'call',
        iconClass: 'text-[#032679] dark:text-blue-300',
        deltaClass: 'text-emerald-600 dark:text-emerald-400',
      },
      {
        label: 'Recent Signals',
        value: String(a.total),
        delta: '',
        icon: 'local_shipping',
        iconClass: 'text-[#032679] dark:text-blue-300',
        deltaClass: 'text-emerald-600 dark:text-emerald-400',
      },
      {
        label: 'High Risk Signals',
        value: String(a.high),
        delta: `${a.highPct}%`,
        icon: 'warning_amber',
        iconClass: 'text-amber-500',
        deltaClass: 'text-red-600 dark:text-red-400',
      },
      {
        label: 'Active Blocks',
        value: String(a.activeBlocks),
        delta: '',
        icon: 'gpp_bad',
        iconClass: 'text-red-500',
        deltaClass: '',
      },
      {
        label: 'Shared Matches',
        value: String(a.sharedMatches),
        delta: '',
        icon: 'hub',
        iconClass: 'text-[#ea580c] dark:text-orange-400',
        deltaClass: '',
      },
      {
        label: 'Avg. Response',
        value: `${this.shield.avgResponseMs()} ms`,
        delta: `${this.shield.providerUptimePct()}% verified`,
        icon: 'timer',
        iconClass: 'text-emerald-600 dark:text-emerald-400',
        deltaClass: 'text-emerald-600 dark:text-emerald-400',
      },
    ];
  });

  readonly donutStats = computed(() => {
    const a = this.shield.signalAnalytics();
    const C = 276.46;
    const total = Math.max(a.total, 0);
    const lowLen = total > 0 ? (a.low / total) * C : 0;
    const medLen = total > 0 ? (a.medium / total) * C : 0;
    const highLen = total > 0 ? (a.high / total) * C : 0;
    return {
      ...a,
      lowDash: `${lowLen.toFixed(1)} ${C}`,
      medDash: `${medLen.toFixed(1)} ${C}`,
      highDash: `${highLen.toFixed(1)} ${C}`,
      medOffset: `${(-lowLen).toFixed(1)}`,
      highOffset: `${(-(lowLen + medLen)).toFixed(1)}`,
    };
  });

  readonly lookupForm = this.fb.nonNullable.group({
    phone: ['01712345678', [Validators.required]],
    courier: ['All Couriers'],
  });

  readonly liveResult = computed(() => this.shield.activeLiveResult());

  readonly gaugeDashOffset = computed(() => {
    const live = this.liveResult();
    const score = live ? Math.max(0, Math.min(100, live.riskScore)) : 0;
    return this.gaugeCircumference * (1 - score / 100);
  });

  readonly inReviewCount = computed(
    () => this.shield.reviewQueue().filter((i) => i.status === 'In Review').length,
  );
  readonly blockedQueueCount = computed(
    () => this.shield.reviewQueue().filter((i) => i.status === 'Blocked').length,
  );
  readonly highRiskQueueCount = computed(
    () => this.shield.reviewQueue().filter((i) => i.riskLevel === 'HIGH').length,
  );
  readonly mediumRiskQueueCount = computed(
    () => this.shield.reviewQueue().filter((i) => i.riskLevel === 'MEDIUM').length,
  );

  readonly filteredDetections = computed(() => {
    const cat = this.activeSignalCat();
    const risk = this.signalRiskFilter();
    const courier = this.signalCourierFilter();
    const q = this.signalSearch().trim().toLowerCase();
    return this.shield.recentDetections().filter((d) => {
      if (cat !== 'phone_courier' && d.category !== cat) return false;
      if (risk !== 'ALL' && d.severity !== risk) return false;
      if (courier !== 'ALL' && !d.courier.toLowerCase().includes(courier.toLowerCase())) return false;
      if (q && !d.maskedPhone.toLowerCase().includes(q) && !d.reason.toLowerCase().includes(q) && !d.phone.includes(q)) {
        return false;
      }
      return true;
    });
  });

  readonly filteredQueue = computed(() => {
    const q = this.queueSearch().trim().toLowerCase();
    const risk = this.queueRiskFilter();
    const status = this.queueStatusFilter();
    const source = this.queueSourceFilter();
    return this.shield.reviewQueue().filter((item) => {
      if (risk !== 'ALL' && item.riskLevel !== risk) return false;
      if (status !== 'ALL' && item.status !== status) return false;
      if (source !== 'ALL' && item.source !== source) return false;
      if (
        q &&
        !item.orderId.toLowerCase().includes(q) &&
        !item.customerName.toLowerCase().includes(q) &&
        !item.maskedPhone.toLowerCase().includes(q) &&
        !item.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  });

  readonly allFilteredQueueSelected = computed(() => {
    const list = this.filteredQueue();
    if (list.length === 0) return false;
    const set = this.selectedQueueIds();
    return list.every((i) => set.has(i.id));
  });

  constructor() {
    effect(() => {
      if (this.saas.activeTenant()) {
        this.shield.syncFromTenantConfig();
      }
    });
  }

  async runLookup(): Promise<void> {
    if (this.lookupForm.invalid || this.shield.checkingLive()) return;
    const { phone: rawPhone, courier } = this.lookupForm.getRawValue();
    const phone = normalizeBdPhone(rawPhone);
    if (!/^01[3-9]\d{8}$/.test(phone)) {
      this.toast.show(
        this.i18n.bi('Invalid mobile number', 'সঠিক মোবাইল নম্বর দিন'),
        this.i18n.bi('Enter a valid 11-digit BD number (English or Bengali).', 'সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন।'),
        'warning',
      );
      return;
    }
    try {
      const res = await this.shield.runLiveCheck(phone, courier);
      this.toast.show(
        this.i18n.bi('Live fraud check completed', 'লাইভ ফ্রড চেক সম্পন্ন হয়েছে'),
        `${res.maskedPhone} · Risk Score ${res.riskScore}/100 (${res.riskLevel})`,
        res.riskLevel === 'HIGH' ? 'warning' : 'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Fraud check failed', 'ফ্রড চেক ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : 'Unable to reach fraud evaluation service.',
        'danger',
      );
    }
  }

  resetLookup(): void {
    this.lookupForm.patchValue({ phone: '' });
    this.shield.activeLiveResult.set(null);
    this.shield.liveError.set(null);
  }

  selectHistoryItem(hist: FraudLiveCheckResult): void {
    this.shield.activeLiveResult.set(hist);
    this.lookupForm.patchValue({ phone: hist.phone, courier: hist.courierFilter });
    this.showHistory.set(false);
  }

  async applyLiveDecision(decision: string): Promise<void> {
    const d = decision as FraudDecisionAction;
    const live = this.liveResult();
    if (!live) return;
    try {
      await this.shield.applyDecision({ phone: live.phone, customerId: live.customerOverview.customerId }, d);
      this.toast.show('Decision applied', `${live.maskedPhone} marked as ${d}.`, d === 'BLOCK' ? 'warning' : 'success');
    } catch (err) {
      this.toast.show('Decision failed', err instanceof Error ? err.message : 'Unable to save decision.', 'danger');
    }
  }

  openVerifyModalFromLive(): void {
    const live = this.liveResult();
    if (!live) return;
    this.activeVerifyTarget.set({
      customerName: live.customerOverview.name,
      phone: live.phone,
      maskedPhone: live.maskedPhone,
      orderId: live.customerOverview.orderId,
    });
  }

  openVerifyModalFromProfile(p: FraudCustomerProfile): void {
    this.activeVerifyTarget.set({
      customerName: p.name,
      phone: p.phone,
      maskedPhone: p.maskedPhone,
      orderId: p.orderId,
    });
  }

  async openDrawerForLive(): Promise<void> {
    const live = this.liveResult();
    if (!live || this.drawerLoading()) return;
    this.drawerLoading.set(true);
    try {
      const profile = await this.shield.fetchCustomerProfile(live.phone, live);
      this.activeDrawerProfile.set(profile);
    } finally {
      this.drawerLoading.set(false);
    }
  }

  async openDrawerForQueueItem(item: ReviewQueueItem): Promise<void> {
    if (this.drawerLoading()) return;
    this.drawerLoading.set(true);
    try {
      const profile = await this.shield.fetchCustomerProfile(item.phone, item);
      this.activeDrawerProfile.set(profile);
    } finally {
      this.drawerLoading.set(false);
    }
  }

  async openDrawerForDetection(det: RiskSignalDetection): Promise<void> {
    const match = this.shield.reviewQueue().find((q) => q.customerId === det.customerId || q.phone === det.phone);
    if (match) {
      await this.openDrawerForQueueItem(match);
      return;
    }
    this.drawerLoading.set(true);
    try {
      const profile = await this.shield.fetchCustomerProfile(det.phone);
      this.activeDrawerProfile.set(profile);
    } finally {
      this.drawerLoading.set(false);
    }
  }

  async onDrawerDecisionSaved(ev: { decision: FraudDecisionAction; note: string }): Promise<void> {
    const p = this.activeDrawerProfile();
    if (!p) return;
    try {
      await this.shield.applyDecision(
        { customerId: p.customerId, orderId: p.orderId, phone: p.phone },
        ev.decision,
        ev.note,
      );
      this.activeDrawerProfile.set(null);
      this.toast.show(
        this.i18n.bi('Review decision saved', 'রিভিউ সিদ্ধান্ত সেভ হয়েছে'),
        `${p.orderId} marked as ${ev.decision}.`,
        ev.decision === 'BLOCK' ? 'warning' : 'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Failed to save decision', 'সিদ্ধান্ত সেভ হয়নি'),
        err instanceof Error ? err.message : 'Unable to save review decision.',
        'danger',
      );
    }
  }

  toggleQueueSelection(id: string): void {
    this.selectedQueueIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  toggleSelectAllQueue(): void {
    const list = this.filteredQueue();
    if (this.allFilteredQueueSelected()) {
      this.selectedQueueIds.set(new Set());
    } else {
      this.selectedQueueIds.set(new Set(list.map((i) => i.id)));
    }
  }

  async applyBulkQueueDecision(decision: FraudDecisionAction): Promise<void> {
    const ids = this.selectedQueueIds();
    const list = this.shield.reviewQueue().filter((i) => ids.has(i.id));
    try {
      for (const item of list) {
        await this.shield.applyDecision(
          { orderId: item.orderId, customerId: item.customerId, phone: item.phone },
          decision,
        );
      }
      this.selectedQueueIds.set(new Set());
      this.toast.show('Bulk action completed', `${list.length} order(s) marked as ${decision}.`, 'success');
    } catch (err) {
      this.toast.show('Bulk action failed', err instanceof Error ? err.message : 'Unable to apply bulk action.', 'danger');
    }
  }

  async refreshSignals(): Promise<void> {
    await this.shield.hydrateFromBackend();
    this.toast.show('Risk signals refreshed', 'All live signal feeds have been updated.', 'default');
  }

  copyValue(val: string, label: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
      this.toast.show(`${label} copied`, val, 'default');
    }
  }
}
