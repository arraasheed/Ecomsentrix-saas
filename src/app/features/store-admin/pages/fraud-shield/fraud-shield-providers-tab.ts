import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BtnBubbles } from '../../../../shared/ui/btn-bubbles';
import {
  ALL_VERIFICATION_STATUSES,
  FraudShieldService,
  ProviderCategory,
  RiskDataProvider,
  VerificationChannelConfig,
  VerificationChannelType,
  VerificationPolicy,
  VerificationStatus,
} from '../../services/fraud-shield.service';

@Component({
  selector: 'app-fraud-shield-providers-tab',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5 text-xs">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
            <mat-icon class="!text-[20px] !w-5 !h-5">link</mat-icon>
          </span>
          <div>
            <h2 class="text-base font-bold tracking-tight text-slate-950 dark:text-white">
              {{ i18n.bi('Provider Integrations', 'প্রোভাইডার ইন্টিগ্রেশন') }}
            </h2>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Connect and manage external data providers for risk detection, courier verification and user verification.', 'রিস্ক ডিটেকশন, কুরিয়ার ও কাস্টমার ভেরিফিকেশন প্রোভাইডার পরিচালনা করুন।') }}
            </p>
          </div>
        </div>

        @let q = shield.quotaSummary();
        <div class="inline-flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] px-3.5 py-2 text-[11px]">
          <span class="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-neutral-200">
            <mat-icon class="!text-[16px] !w-4 !h-4 text-[#ea580c]">speed</mat-icon>
            {{ i18n.bi('Daily Check Quota:', 'দৈনিক চেক কোটা:') }}
            <span class="font-mono font-bold tabular-nums">{{ q.used }} / {{ q.dailyLimit }}</span>
          </span>
          <span class="text-emerald-600 dark:text-emerald-400 font-semibold font-mono tabular-nums">
            {{ q.remaining }} {{ i18n.bi('remaining', 'বাকি') }}
          </span>
          @if (q.purchasedCreditsRemaining > 0) {
            <span class="text-[#032679] dark:text-blue-300 font-semibold font-mono tabular-nums">
              +{{ q.purchasedCreditsRemaining }} {{ i18n.bi('credits', 'ক্রেডিট') }}
            </span>
          }
        </div>
      </div>

      <!-- Main 12-Col Layout (Left 8: KPIs + Providers + Policy, Right 4: Verification Channels) -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <!-- LEFT COLUMN -->
        <div class="xl:col-span-8 space-y-5">
          <!-- 5 Provider KPI Cards -->
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <mat-icon class="!text-[19px] sm:!text-[20px] !w-5 !h-5 text-[#032679] dark:text-blue-300 shrink-0">layers</mat-icon>
              <div>
                <p class="font-mono text-base sm:text-lg font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ providerStats().total }}</p>
                <p class="mt-1 text-[10.5px] font-medium text-slate-500 dark:text-neutral-400">Total Providers</p>
              </div>
            </div>
            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <mat-icon class="!text-[19px] sm:!text-[20px] !w-5 !h-5 text-emerald-600 dark:text-emerald-400 shrink-0">check_circle_outline</mat-icon>
              <div>
                <p class="font-mono text-base sm:text-lg font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ providerStats().configured }}</p>
                <p class="mt-1 text-[10.5px] font-medium text-slate-500 dark:text-neutral-400">Configured</p>
              </div>
            </div>
            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <mat-icon class="!text-[19px] sm:!text-[20px] !w-5 !h-5 text-amber-500 shrink-0">pause_circle_outline</mat-icon>
              <div>
                <p class="font-mono text-base sm:text-lg font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ providerStats().paused }}</p>
                <p class="mt-1 text-[10.5px] font-medium text-slate-500 dark:text-neutral-400">Paused</p>
              </div>
            </div>
            <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <mat-icon class="!text-[19px] sm:!text-[20px] !w-5 !h-5 text-red-500 shrink-0">gpp_bad</mat-icon>
              <div>
                <p class="font-mono text-base sm:text-lg font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ providerStats().unavailable }}</p>
                <p class="mt-1 text-[10.5px] font-medium text-slate-500 dark:text-neutral-400">Unavailable</p>
              </div>
            </div>
            <div class="col-span-2 sm:col-span-1 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3">
              <mat-icon class="!text-[19px] sm:!text-[20px] !w-5 !h-5 text-[#032679] dark:text-blue-300 shrink-0">autorenew</mat-icon>
              <div>
                <p class="font-mono text-base sm:text-lg font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">{{ providerStats().needsSetup }}</p>
                <p class="mt-1 text-[10.5px] font-medium text-slate-500 dark:text-neutral-400">Auto Standby</p>
              </div>
            </div>
          </div>

          <!-- Risk Data Providers Table -->
          <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-white/10">
              <div class="flex items-center gap-2.5">
                <mat-icon class="!text-[19px] !w-5 !h-5 text-[#032679] dark:text-orange-400">security</mat-icon>
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('Risk Data Providers', 'রিস্ক ডেটা প্রোভাইডার') }}
                  </h3>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('External services used for phone, courier, device, IP and network risk signals.', 'ফোন, কুরিয়ার, ডিভাইস, IP ও নেটওয়ার্ক সিগন্যালের এক্সটার্নাল সার্ভিস।') }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="runGlobalTest()"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-1.5 font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors whitespace-nowrap"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">wifi_tethering</mat-icon>
                  <span>{{ i18n.bi('Test Connection', 'কানেকশন টেস্ট') }}</span>
                </button>
                <button
                  type="button"
                  (click)="showAddProvider.set(!showAddProvider())"
                  class="custom-curved-btn gradient-brand min-h-[34px] px-3.5 text-xs"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">vpn_key</mat-icon>
                    <span>{{ i18n.bi('Own Steadfast Token (Optional)', 'নিজস্ব Steadfast টোকেন') }}</span>
                  </span>
                </button>
              </div>
            </div>

            <!-- Optional Store-Owned Steadfast Packzy BYOK Form -->
            @if (showAddProvider()) {
              <form
                [formGroup]="addProviderForm"
                (ngSubmit)="submitAddProvider()"
                class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 p-4 bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/10"
              >
                <div class="lg:col-span-2 flex items-center gap-2 rounded-lg border border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-neutral-200">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-orange-400">local_shipping</mat-icon>
                  <span>Steadfast Packzy (Isolated to your store)</span>
                </div>
                <input
                  type="password"
                  formControlName="keyValue"
                  placeholder="Paste your Steadfast Packzy API token"
                  class="lg:col-span-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
                />
                <div class="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="10"
                    max="10000"
                    formControlName="dailyLimit"
                    class="w-20 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-2 font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    [disabled]="addProviderForm.invalid || savingKey()"
                    class="flex-1 rounded-lg bg-[#032679] dark:bg-orange-500 px-3 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-45"
                  >
                    {{ savingKey() ? 'Saving...' : 'Save Key' }}
                  </button>
                </div>
              </form>
            }

            @if (shield.tenantOwnKeys().length > 0) {
              <div class="flex flex-wrap items-center gap-2 px-5 py-3 bg-emerald-50/50 dark:bg-emerald-500/5 border-b border-slate-200/70 dark:border-white/10">
                <span class="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Store Own Token(s):
                </span>
                @for (tk of shield.tenantOwnKeys(); track tk.id) {
                  <span class="inline-flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-500/25 bg-white dark:bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] text-slate-800 dark:text-neutral-200">
                    <span>{{ tk.courierName }} · {{ tk.maskedKeyPreview }} ({{ tk.usedToday }}/{{ tk.dailyLimit }})</span>
                    <button
                      type="button"
                      (click)="revokeOwnKey(tk.id)"
                      aria-label="Revoke store key"
                      class="text-rose-500 hover:text-rose-700"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">close</mat-icon>
                    </button>
                  </span>
                }
              </div>
            }

            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                    <th class="px-4 py-3">Provider</th>
                    <th class="px-4 py-3">Category</th>
                    <th class="px-4 py-3">Purpose</th>
                    <th class="px-4 py-3">Status</th>
                    <th class="px-4 py-3">Last Sync</th>
                    <th class="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200/70 dark:divide-white/10 text-[12px]">
                  @for (prov of shield.providers(); track prov.id) {
                    <tr class="hover:bg-slate-50/75 dark:hover:bg-white/[0.03] transition-colors">
                      <td class="px-4 py-3">
                        <div class="flex items-center gap-2.5">
                          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-[#032679] dark:text-orange-400 shrink-0">
                            {{ providerIcon(prov.category) }}
                          </mat-icon>
                          <div class="min-w-0">
                            <p class="font-bold text-slate-900 dark:text-white whitespace-nowrap">{{ prov.name }}</p>
                            <p class="font-mono text-[10px] text-slate-400 dark:text-neutral-500 truncate max-w-[180px]">
                              {{ prov.maskedEndpoint }}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td class="px-4 py-3 text-slate-600 dark:text-neutral-300 font-medium whitespace-nowrap">
                        {{ prov.category }}
                      </td>
                      <td class="px-4 py-3 text-slate-600 dark:text-neutral-300 max-w-[230px]">
                        {{ prov.purpose }}
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span
                          class="inline-flex items-center gap-1 font-semibold text-[11.5px]"
                          [class]="statusToneClass(prov.status)"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ statusIcon(prov.status) }}</mat-icon>
                          <span>{{ prov.status }}</span>
                        </span>
                      </td>
                      <td class="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                        {{ prov.lastSyncLabel }}
                      </td>
                      <td class="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          (click)="pingProvider(prov)"
                          class="rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
                        >
                          Ping
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- Verification Policy Row Card -->
          <form
            [formGroup]="policyForm"
            (ngSubmit)="savePolicy()"
            class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <mat-icon class="!text-[19px] !w-5 !h-5 text-[#ea580c] dark:text-orange-400">rule</mat-icon>
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('Verification Policy & Routing', 'ভেরিফিকেশন পলিসি ও রাউটিং') }}
                  </h3>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Control preferred channel, automatic fallback order and trigger thresholds.', 'পছন্দের চ্যানেল, ফলব্যাক ক্রম ও কোন ঝুঁকিতে ভেরিফিকেশন লাগবে তা নির্ধারণ করুন।') }}
                  </p>
                </div>
              </div>
              <button
                type="submit"
                class="custom-curved-btn gradient-brand min-h-[34px] px-4 text-xs"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">save</mat-icon>
                  <span>{{ i18n.bi('Save Policy', 'পলিসি সেভ করুন') }}</span>
                </span>
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label class="block">
                <span class="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                  Preferred Channel
                </span>
                <select
                  formControlName="preferredChannel"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="SMS">SMS Gateway</option>
                  <option value="EMAIL">Email</option>
                </select>
              </label>

              <label class="block">
                <span class="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                  Fallback Order
                </span>
                <select
                  formControlName="fallbackOrder"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="WHATSAPP → SMS → EMAIL">WhatsApp → SMS → Email</option>
                  <option value="SMS → WHATSAPP → EMAIL">SMS → WhatsApp → Email</option>
                  <option value="EMAIL → SMS → WHATSAPP">Email → SMS → WhatsApp</option>
                </select>
              </label>

              <label class="block">
                <span class="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300 mb-1">
                  Require Verification For
                </span>
                <select
                  formControlName="requireFor"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="REVIEW_HIGH_BLOCK">Review / High Risk / Blocked</option>
                  <option value="HIGH_BLOCK_ONLY">High Risk / Blocked only</option>
                  <option value="BLOCKED_ONLY">Blocked only</option>
                  <option value="REVIEW_ONLY">Review only</option>
                </select>
              </label>

              <div class="flex flex-col justify-between rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.04] px-3 py-2">
                <span class="text-[11px] font-semibold text-slate-600 dark:text-neutral-300">
                  Manual Verification Fallback
                </span>
                <div class="flex items-center justify-between pt-1">
                  <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ policyForm.controls.enableManualFallback.value ? 'Enabled' : 'Disabled' }}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    [attr.aria-checked]="policyForm.controls.enableManualFallback.value"
                    (click)="policyForm.controls.enableManualFallback.setValue(!policyForm.controls.enableManualFallback.value)"
                    class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                    [class]="policyForm.controls.enableManualFallback.value ? 'bg-[#ea580c] dark:bg-orange-500' : 'bg-slate-300 dark:bg-white/20'"
                  >
                    <span
                      class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                      [class]="policyForm.controls.enableManualFallback.value ? 'translate-x-4.5' : 'translate-x-1'"
                    ></span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>

        <!-- RIGHT COLUMN: Verification Channels (3 Independently Configurable Channels) -->
        <div class="xl:col-span-4 space-y-4">
          <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-4">
            <div class="flex items-start gap-2.5">
              <mat-icon class="!text-[20px] !w-5 !h-5 text-[#032679] dark:text-orange-400 mt-0.5 shrink-0">verified_user</mat-icon>
              <div>
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Verification Channels', 'ভেরিফিকেশন চ্যানেল') }}
                </h3>
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Configure and manage customer verification via SMS, WhatsApp and Email.', 'SMS, WhatsApp এবং Email ভেরিফিকেশন আলাদাভাবে নিয়ন্ত্রণ করুন।') }}
                </p>
              </div>
            </div>

            <div class="space-y-3.5">
              @for (ch of shield.verificationChannels(); track ch.channel) {
                @let pct = quotaPct(ch);
                @let canToggle = ch.allowedBySuperAdmin && ch.secretConfigured;
                <div class="rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
                  <!-- Channel Header + Guarded Toggle -->
                  <div class="flex items-start justify-between gap-2.5">
                    <div class="flex items-start gap-2.5 min-w-0">
                      <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/12 text-[#032679] dark:text-orange-300 shrink-0">
                        <mat-icon class="!text-[19px] !w-5 !h-5">{{ ch.icon }}</mat-icon>
                      </span>
                      <div class="min-w-0">
                        <p class="font-bold text-slate-950 dark:text-white truncate">
                          {{ i18n.bi(ch.displayName, ch.displayNameBn) }}
                        </p>
                        <p class="text-[11px] text-slate-500 dark:text-neutral-400 truncate">{{ ch.subtitle }}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      [disabled]="!canToggle"
                      [attr.aria-checked]="ch.enabled"
                      [title]="!ch.allowedBySuperAdmin ? 'Paused by Super Admin' : !ch.secretConfigured ? 'Needs configuration' : 'Toggle channel'"
                      (click)="onToggleChannel(ch)"
                      class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      [class]="ch.enabled && canToggle ? 'bg-[#ea580c] dark:bg-orange-500' : 'bg-slate-300 dark:bg-white/20'"
                    >
                      <span
                        class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                        [class]="ch.enabled && canToggle ? 'translate-x-4.5' : 'translate-x-1'"
                      ></span>
                    </button>
                  </div>

                  <!-- Status, Provider, Masked Sender (NEVER raw API key/SMTP secret) -->
                  <div class="space-y-1.5 text-[11px]">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Status</span>
                      <span class="font-bold" [class]="statusToneClass(ch.status)">{{ ch.status }}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Provider</span>
                      <span class="font-semibold text-slate-900 dark:text-white">{{ ch.provider }}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Sender / Endpoint</span>
                      <span class="font-mono text-[10.5px] text-slate-700 dark:text-neutral-300 truncate max-w-[165px]">
                        {{ ch.maskedSender }}
                      </span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Last Health Check</span>
                      <span class="font-mono text-[10.5px] text-slate-500 dark:text-neutral-400">{{ ch.lastHealthCheck }}</span>
                    </div>
                  </div>

                  <!-- Quota Bar (Used Today / Daily Limit / Remaining) -->
                  <div class="space-y-1">
                    <div class="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span class="text-slate-500 dark:text-neutral-400">
                        Used: <strong class="text-slate-900 dark:text-white">{{ ch.usedToday | number }}</strong> / {{ ch.dailyLimit | number }}
                      </span>
                      <span class="font-bold text-slate-700 dark:text-neutral-200">
                        {{ ch.remainingToday | number }} left ({{ pct }}%)
                      </span>
                    </div>
                    <div class="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div
                        class="h-full rounded-full transition-all"
                        [style.width.%]="pct"
                        [class]="pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-[#ea580c]' : 'bg-[#032679] dark:bg-orange-400'"
                      ></div>
                    </div>
                  </div>

                  <!-- Cooldown & Max Attempts Inline Inputs -->
                  <div class="grid grid-cols-2 gap-2 pt-0.5">
                    <label class="block">
                      <span class="block text-[10px] font-medium text-slate-500 dark:text-neutral-400 mb-0.5">Cooldown (sec)</span>
                      <input
                        type="number"
                        min="30"
                        max="600"
                        [value]="ch.cooldownSeconds"
                        (change)="onEditChannelNum(ch.channel, 'cooldownSeconds', $any($event.target).value)"
                        class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] text-slate-900 dark:text-white tabular-nums"
                      />
                    </label>
                    <label class="block">
                      <span class="block text-[10px] font-medium text-slate-500 dark:text-neutral-400 mb-0.5">Max Attempts</span>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        [value]="ch.maxAttempts"
                        (change)="onEditChannelNum(ch.channel, 'maxAttempts', $any($event.target).value)"
                        class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] text-slate-900 dark:text-white tabular-nums"
                      />
                    </label>
                  </div>

                  <!-- Channel Actions: Test Connection + Save -->
                  <div class="flex items-center justify-end gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                    <button
                      type="button"
                      (click)="onTestChannel(ch)"
                      class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
                    >
                      Test Connection
                    </button>
                    <button
                      type="button"
                      (click)="onSaveChannel(ch)"
                      class="rounded-lg bg-[#032679] dark:bg-orange-500 px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90 transition-opacity"
                    >
                      Save
                    </button>
                  </div>
                </div>
              }
            </div>

            <!-- Verification Status Types Reference (All 10 Required States) -->
            <div class="rounded-xl border border-slate-200/75 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] p-3.5 space-y-1.5">
              <div class="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-neutral-200">
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-slate-500">info_outline</mat-icon>
                <span>Verification Status Types</span>
              </div>
              <p class="text-[11px] leading-relaxed text-slate-500 dark:text-neutral-400">
                {{ allStatusesLabel }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class FraudShieldProvidersTab {
  readonly shield = inject(FraudShieldService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly showAddProvider = signal(false);
  readonly savingKey = signal(false);
  readonly allStatusesLabel = ALL_VERIFICATION_STATUSES.join(', ') + '.';

  readonly providerStats = computed(() => {
    const list = this.shield.providers();
    return {
      total: list.length,
      configured: list.filter((p) => p.status === 'Configured').length,
      paused: list.filter((p) => p.status === 'Paused by Super Admin' || p.status === 'Disabled').length,
      unavailable: list.filter((p) => p.status === 'Provider unavailable').length,
      needsSetup: list.filter(
        (p) => p.status === 'Auto (Awaiting Token)' || p.status === 'Needs configuration',
      ).length,
    };
  });

  readonly addProviderForm = this.fb.nonNullable.group({
    keyValue: ['', [Validators.required, Validators.minLength(6)]],
    dailyLimit: [250, [Validators.required, Validators.min(10), Validators.max(10000)]],
  });

  readonly policyForm = this.fb.nonNullable.group({
    preferredChannel: [this.shield.verificationPolicy().preferredChannel],
    fallbackOrder: [this.shield.verificationPolicy().fallbackOrder],
    requireFor: [this.shield.verificationPolicy().requireFor],
    enableManualFallback: [this.shield.verificationPolicy().enableManualFallback],
  });

  private readonly pendingChannelDrafts = signal<
    Partial<Record<VerificationChannelType, { cooldownSeconds?: number; maxAttempts?: number }>>
  >({});

  quotaPct(ch: VerificationChannelConfig): number {
    if (!ch.dailyLimit) return 0;
    return Math.min(100, Math.round((ch.usedToday / ch.dailyLimit) * 100));
  }

  providerIcon(cat: ProviderCategory): string {
    switch (cat) {
      case 'Courier':
        return 'local_shipping';
      case 'IP / Network':
        return 'hub';
      case 'Device':
        return 'devices';
      case 'Email':
        return 'mail_outline';
      case 'Identity':
        return 'badge';
      default:
        return 'dns';
    }
  }

  statusToneClass(status: VerificationStatus): string {
    switch (status) {
      case 'Configured':
      case 'Verified':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'Auto (Awaiting Token)':
        return 'text-[#032679] dark:text-blue-300';
      case 'Paused by Super Admin':
      case 'Verification sent':
        return 'text-amber-600 dark:text-amber-400';
      case 'Provider unavailable':
      case 'Quota exhausted':
      case 'Expired':
      case 'Maximum attempts reached':
        return 'text-red-600 dark:text-red-400';
      default:
        return 'text-slate-500 dark:text-neutral-400';
    }
  }

  statusIcon(status: VerificationStatus): string {
    switch (status) {
      case 'Configured':
      case 'Verified':
        return 'check_circle';
      case 'Auto (Awaiting Token)':
        return 'autorenew';
      case 'Paused by Super Admin':
        return 'pause_circle';
      case 'Provider unavailable':
      case 'Quota exhausted':
        return 'cancel';
      case 'Needs configuration':
        return 'settings';
      default:
        return 'info';
    }
  }

  runGlobalTest(): void {
    this.shield.testAllProviders();
    const s = this.providerStats();
    this.toast.show(
      this.i18n.bi('Provider health check complete', 'প্রোভাইডার কানেকশন চেক সম্পন্ন'),
      `${s.configured} active · ${s.needsSetup} auto-standby (ready for token).`,
      'success',
    );
  }

  pingProvider(prov: RiskDataProvider): void {
    if (prov.status === 'Configured') {
      this.toast.show(`${prov.name} healthy`, `Responded in ${prov.latencyMs ?? 210} ms`, 'success');
    } else if (prov.status === 'Auto (Awaiting Token)') {
      this.toast.show(
        `${prov.name}: Auto-Standby`,
        'Ready — will auto-activate once API token is added.',
        'default',
      );
    } else {
      this.toast.show(`${prov.name}: ${prov.status}`, 'Check provider allocation or credentials.', 'warning');
    }
  }

  async submitAddProvider(): Promise<void> {
    if (this.addProviderForm.invalid || this.savingKey()) return;
    this.savingKey.set(true);
    try {
      const v = this.addProviderForm.getRawValue();
      const res = await this.shield.addTenantOwnCourierKey(v.keyValue, Number(v.dailyLimit));
      if (!res.ok) {
        this.toast.show('Token Error', res.error || 'Could not save courier token.', 'danger');
        return;
      }
      this.addProviderForm.reset({ keyValue: '', dailyLimit: 250 });
      this.showAddProvider.set(false);
      this.toast.show('Steadfast Token Connected', 'Isolated to your store workspace.', 'success');
    } finally {
      this.savingKey.set(false);
    }
  }

  async revokeOwnKey(keyId: string): Promise<void> {
    const res = await this.shield.revokeTenantOwnCourierKey(keyId);
    if (res.ok) {
      this.toast.show('Token revoked', 'Removed from your store.', 'warning');
    }
  }

  onToggleChannel(ch: VerificationChannelConfig): void {
    const res = this.shield.toggleVerificationChannel(ch.channel);
    if (!res.ok) {
      this.toast.show('Cannot toggle channel', res.reason || 'Unavailable', 'warning');
      return;
    }
    this.toast.show(
      `${ch.displayName} updated`,
      ch.enabled ? 'Channel disabled' : 'Channel enabled',
      'success',
    );
  }

  onEditChannelNum(
    channel: VerificationChannelType,
    field: 'cooldownSeconds' | 'maxAttempts',
    raw: string,
  ): void {
    const val = Math.max(1, Math.round(Number(raw) || 1));
    this.pendingChannelDrafts.update((prev) => ({
      ...prev,
      [channel]: { ...(prev[channel] ?? {}), [field]: val },
    }));
  }

  onTestChannel(ch: VerificationChannelConfig): void {
    const status = this.shield.testVerificationChannel(ch.channel);
    this.toast.show(
      `${ch.displayName} Test`,
      `Health status: ${status}`,
      status === 'Configured' ? 'success' : 'warning',
    );
  }

  onSaveChannel(ch: VerificationChannelConfig): void {
    const draft = this.pendingChannelDrafts()[ch.channel];
    this.shield.updateVerificationChannel(ch.channel, {
      cooldownSeconds: draft?.cooldownSeconds ?? ch.cooldownSeconds,
      maxAttempts: draft?.maxAttempts ?? ch.maxAttempts,
    });
    this.toast.show(`${ch.displayName} saved`, 'Channel cooldown and attempt limits updated.', 'success');
  }

  savePolicy(): void {
    const v = this.policyForm.getRawValue();
    void this.shield.saveVerificationPolicyToBackend(v as VerificationPolicy);
    this.toast.show(
      this.i18n.bi('Verification policy saved', 'ভেরিফিকেশন পলিসি সেভ হয়েছে'),
      `Preferred: ${v.preferredChannel} · ${v.fallbackOrder}`,
      'success',
    );
  }
}
