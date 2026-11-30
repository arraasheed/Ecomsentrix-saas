import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  DelayCapiMilestone,
  PixelCanonicalState,
  PixelIsolateEvent,
  maskCustomerPhone,
  normalizeMetaBdPhone,
  normalizePixelState,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../services/tenant-admin.service';
import { PixelAttemptsDrawer } from './pixel-isolate/pixel-attempts-drawer';

type PixelFilterTab =
  | 'all'
  | 'held'
  | 'queued'
  | 'sent'
  | 'retryable_failed'
  | 'permanent_failed'
  | 'suppressed';

interface TestEventFeedback {
  ok: boolean;
  statusCode?: number;
  eventsReceived?: number;
  fbtraceId?: string;
  testEventCodeUsed?: string;
  reason?: string;
}

@Component({
  selector: 'app-admin-pixel-isolate-page',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe, DatePipe, BtnBubbles, PixelAttemptsDrawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
  template: `
    <div class="space-y-6 text-xs">
      <!-- Page Header + Master Toggle + Super Admin Store Selector -->
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex items-start gap-3 min-w-0">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#032679] to-[#f37700] text-white shadow-sm">
            <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">track_changes</mat-icon>
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                {{ i18n.bi('Pixel Isolate', 'পিক্সেল আইসোলেট') }}
              </h1>
              <span
                class="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                [class]="
                  isIsolationEnabled()
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                "
              >
                {{
                  isIsolationEnabled()
                    ? i18n.bi('Isolation Active', 'আইসোলেশন চালু')
                    : i18n.bi('Direct Mode', 'ডাইরেক্ট মোড')
                }}
              </span>
            </div>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {{
                i18n.bi(
                  'Suppress unverified browser Purchase events and fire a single verified Meta CAPI v21.0 Purchase after order confirmation.',
                  'ভুয়া অর্ডারে ব্রাউজার Purchase ইভেন্ট আটকে রেখে শুধুমাত্র কনফার্ম অর্ডারে ভেরিফায়েড মেটা CAPI v21.0 Purchase পাঠান।'
                )
              }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            role="switch"
            [attr.aria-checked]="isIsolationEnabled()"
            [disabled]="toggling()"
            (click)="onMasterToggle()"
            class="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-white/[0.06] px-4 py-2.5 shadow-xs hover:border-[#032679]/40 dark:hover:border-orange-400/40 transition-colors disabled:opacity-60"
          >
            <span class="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#f37700]">bolt</mat-icon>
              <span>{{ i18n.bi('Enable Pixel Isolate', 'পিক্সেল আইসোলেট চালু') }}</span>
            </span>
            <span
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200"
              [class]="isIsolationEnabled() ? 'bg-gradient-to-r from-[#032679] to-[#f37700]' : 'bg-slate-300 dark:bg-white/20'"
            >
              <span
                class="inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform duration-200"
                [class]="isIsolationEnabled() ? 'translate-x-5.5' : 'translate-x-1'"
              ></span>
            </span>
          </button>
        </div>
      </div>

      <!-- 4 KPI Cards (Ecomsentrix Brand Palette) -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 shadow-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {{ i18n.bi('Held & Queued', 'হোল্ড ও কিউ') }}
            </span>
            <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">lock_clock</mat-icon>
            </span>
          </div>
          <p class="mt-2 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {{ heldCount() + queuedCount() + sendingCount() }}
          </p>
          <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {{ heldCount() }} {{ i18n.bi('held', 'হোল্ড') }} · {{ queuedCount() + sendingCount() }} {{ i18n.bi('in-flight', 'প্রসেসিং') }}
          </p>
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 shadow-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {{ i18n.bi('Verified Dispatched', 'ভেরিফায়েড প্রেরিত') }}
            </span>
            <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">check_circle</mat-icon>
            </span>
          </div>
          <p class="mt-2 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {{ sentCount() }}
          </p>
          <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {{ i18n.bi('Clean Purchase signals to Meta', 'মেটা অ্যাডসে সঠিক সিগন্যাল') }}
          </p>
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 shadow-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {{ i18n.bi('Retrying / Failed', 'রিট্রাই / ব্যর্থ') }}
            </span>
            <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">gpp_maybe</mat-icon>
            </span>
          </div>
          <p class="mt-2 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {{ retryingCount() + failedCount() }}
          </p>
          <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {{ retryingCount() }} {{ i18n.bi('auto-backoff', 'অটো-রিট্রাই') }} · {{ failedCount() }} {{ i18n.bi('failed', 'ব্যর্থ') }}
          </p>
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 shadow-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {{ i18n.bi('Est. Ad Spend Saved', 'আনুমানিক অ্যাড সাশ্রয়') }}
            </span>
            <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-[#032679]/10 dark:bg-orange-500/15 text-[#032679] dark:text-orange-300">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">savings</mat-icon>
            </span>
          </div>
          <p class="mt-2 font-mono text-2xl font-bold text-[#032679] dark:text-orange-300 tabular-nums">
            ৳{{ estimatedAdSpendSavedBdt() | number }}
          </p>
          <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {{ suppressedCount() }} {{ i18n.bi('cancelled/returned auto-suppressed', 'বাতিল অর্ডার অটো-সাপ্রেসড') }}
          </p>
        </div>
      </div>

      <!-- Configuration + Lifecycle State Machine Row -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <!-- Left: Meta Pixel & CAPI Vault Form -->
        <form
          [formGroup]="pixelForm"
          (ngSubmit)="savePixelSettings()"
          class="xl:col-span-6 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-[#032679]/10 dark:bg-blue-500/20 text-[#032679] dark:text-blue-300">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">settings</mat-icon>
              </span>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Meta Pixel & CAPI Configuration', 'মেটা পিক্সেল ও CAPI কনফিগারেশন') }}
                </h2>
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('AES-256-GCM encrypted token vault with Graph API v21.0', 'AES-256-GCM এনক্রিপ্টেড টোকেন ভল্ট ও Graph API v21.0') }}
                </p>
              </div>
            </div>
            <span
              class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold"
              [class]="
                isConfigured()
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
              "
            >
              <mat-icon class="!text-[13px] !w-3.5 !h-3.5">{{ isConfigured() ? 'verified' : 'pending' }}</mat-icon>
              <span>{{ isConfigured() ? i18n.bi('Configured', 'কনফিগার্ড') : i18n.bi('Setup Needed', 'সেটআপ বাকি') }}</span>
            </span>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <!-- Pixel ID -->
            <label class="block font-medium text-slate-700 dark:text-slate-200">
              <span>{{ i18n.bi('Meta Pixel ID', 'মেটা পিক্সেল আইডি') }}</span>
              <div class="relative mt-1.5">
                <input
                  formControlName="pixelId"
                  inputmode="numeric"
                  placeholder="123456789012345"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/60 px-3 py-2.5 pr-9 font-mono text-xs text-slate-900 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                />
                @if (pixelForm.controls.pixelId.value) {
                  <button
                    type="button"
                    (click)="copyPixelId()"
                    class="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white"
                    [attr.aria-label]="i18n.bi('Copy Pixel ID', 'পিক্সেল আইডি কপি')"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">content_copy</mat-icon>
                  </button>
                }
              </div>
              @if (pixelForm.controls.pixelId.invalid && pixelForm.controls.pixelId.touched) {
                <span class="mt-1 block text-[10px] text-rose-600 dark:text-rose-400">
                  {{ i18n.bi('Enter numeric Pixel ID (5–32 digits).', 'সঠিক সংখ্যায় পিক্সেল আইডি দিন (৫-৩২ ডিজিট)।') }}
                </span>
              }
            </label>

            <!-- Strict Write-Only Access Token (NO reveal/eye button) -->
            <label class="block font-medium text-slate-700 dark:text-slate-200">
              <div class="flex items-center justify-between gap-2">
                <span>{{ i18n.bi('CAPI Access Token', 'CAPI অ্যাক্সেস টোকেন') }}</span>
                <span class="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <mat-icon class="!text-[12px] !w-3 !h-3">enhanced_encryption</mat-icon>
                  <span>{{ i18n.bi('Write-Only', 'রাইট-অনলি') }}</span>
                </span>
              </div>
              <input
                formControlName="accessToken"
                type="password"
                autocomplete="new-password"
                [placeholder]="
                  hasVaultedToken()
                    ? i18n.bi('Saved securely — paste new token to rotate', 'সুরক্ষিতভাবে সংরক্ষিত — বদলাতে নতুন টোকেন দিন')
                    : i18n.bi('Paste Meta Conversions API token...', 'মেটা CAPI টোকেন পেস্ট করুন...')
                "
                class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/60 px-3 py-2.5 font-mono text-xs text-slate-900 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
              @if (hasVaultedToken()) {
                <div class="mt-1 flex items-center justify-between gap-2 text-[10px]">
                  <span class="font-mono text-emerald-700 dark:text-emerald-400 truncate">
                    {{ i18n.bi('Vaulted:', 'ভল্টে সংরক্ষিত:') }} {{ tenantAdmin.pixelSettings()?.maskedAccessToken }}
                  </span>
                  <button
                    type="button"
                    (click)="clearSavedToken()"
                    [disabled]="saving()"
                    class="shrink-0 font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    {{ i18n.bi('Clear', 'মুছুন') }}
                  </button>
                </div>
              }
            </label>

            <!-- Dispatch Milestone -->
            <label class="block font-medium text-slate-700 dark:text-slate-200">
              <span>{{ i18n.bi('Dispatch Milestone', 'ডিসপ্যাচ মাইলস্টোন') }}</span>
              <select
                formControlName="delayCapiUntil"
                class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/60 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              >
                <option value="order_confirm">
                  {{ i18n.bi('Order Confirmed (Recommended — Best 7d EMQ)', 'অর্ডার কনফার্ম (প্রস্তাবিত — সেরা ৭-দিনের অ্যাট্রিবিউশন)') }}
                </option>
                <option value="delivery_confirm">
                  {{ i18n.bi('Delivery Confirmed (Courier Delivered)', 'ডেলিভারি কনফার্ম (কুরিয়ার ডেলিভার্ড)') }}
                </option>
              </select>
            </label>

            <!-- Test Event Code -->
            <label class="block font-medium text-slate-700 dark:text-slate-200">
              <span>{{ i18n.bi('Test Event Code (Optional)', 'টেস্ট ইভেন্ট কোড (ঐচ্ছিক)') }}</span>
              <input
                formControlName="testEventCode"
                placeholder="TEST12345"
                class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/60 px-3 py-2.5 font-mono text-xs text-slate-900 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
            </label>
          </div>

          <!-- Test Event Result Banner -->
          @if (testFeedback(); as tf) {
            <div
              class="rounded-xl border p-3 text-[11px] flex items-start gap-2.5"
              [class]="
                tf.ok
                  ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/90 dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                  : 'border-rose-200 dark:border-rose-500/30 bg-rose-50/90 dark:bg-rose-500/10 text-rose-900 dark:text-rose-200'
              "
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0 mt-0.5">
                {{ tf.ok ? 'check_circle' : 'error_outline' }}
              </mat-icon>
              <div class="min-w-0 space-y-0.5">
                @if (tf.ok) {
                  <p class="font-bold">
                    {{ i18n.bi('Meta CAPI Test Event Accepted!', 'মেটা CAPI টেস্ট ইভেন্ট সফলভাবে গৃহীত হয়েছে!') }}
                    (HTTP {{ tf.statusCode }}, events_received: {{ tf.eventsReceived ?? 1 }})
                  </p>
                  <p class="font-mono text-[10px] opacity-85 break-all">
                    Code: {{ tf.testEventCodeUsed }} @if (tf.fbtraceId) { · fbtrace_id: {{ tf.fbtraceId }} }
                  </p>
                } @else {
                  <p class="font-bold">
                    {{ i18n.bi('Test Event Failed', 'টেস্ট ইভেন্ট ব্যর্থ হয়েছে') }}
                    @if (tf.statusCode) { (HTTP {{ tf.statusCode }}) }
                  </p>
                  <p class="break-words opacity-90">{{ tf.reason }}</p>
                }
              </div>
            </div>
          }

          <!-- Action Buttons -->
          <div class="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="submit"
              [disabled]="saving() || pixelForm.invalid"
              class="custom-curved-btn gradient-brand min-h-[40px] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-55"
            >
              <app-btn-bubbles />
              <span class="btn-content gap-1.5">
                <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                <span>{{ saving() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Configuration', 'কনফিগারেশন সেভ করুন') }}</span>
              </span>
            </button>

            <button
              type="button"
              [disabled]="testing()"
              (click)="runTestEvent()"
              class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#032679]/25 dark:border-white/15 bg-[#032679]/5 dark:bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-[#032679] dark:text-blue-200 hover:bg-[#032679]/10 dark:hover:bg-white/10 transition-colors disabled:opacity-55"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">{{ testing() ? 'hourglass_top' : 'science' }}</mat-icon>
              <span>{{ testing() ? i18n.bi('Sending Test...', 'টেস্ট পাঠানো হচ্ছে...') : i18n.bi('Send Test Event', 'টেস্ট ইভেন্ট পাঠান') }}</span>
            </button>
          </div>
        </form>

        <!-- Right: 6-State Lifecycle & Auto-Suppression Flow -->
        <div class="xl:col-span-6 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 sm:p-6 flex flex-col justify-between space-y-5 shadow-xs">
          <div>
            <div class="flex items-center gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f37700]/12 text-[#ea580c] dark:text-orange-400">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">account_tree</mat-icon>
              </span>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Event Flow (Verified State Machine)', 'ইভেন্ট ফ্লো (ভেরিফায়েড স্টেট মেশিন)') }}
                </h2>
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Live counts across checkout isolation, CAPI dispatch, retry backoff & cancel suppression.', 'চেকআউট হোল্ড, CAPI ডিসপ্যাচ, রিট্রাই এবং ক্যানসেল সাপ্রেশনের লাইভ অবস্থা।') }}
                </p>
              </div>
            </div>

            <!-- Main Happy Path -->
            <div class="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div class="rounded-xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/75 dark:bg-amber-500/10 p-3 text-center">
                <div class="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">lock</mat-icon>
                </div>
                <p class="mt-1.5 font-bold text-amber-900 dark:text-amber-200">{{ i18n.bi('Held', 'হোল্ড') }}</p>
                <p class="font-mono text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">{{ heldCount() }}</p>
              </div>

              <div class="rounded-xl border border-blue-200/80 dark:border-blue-500/25 bg-blue-50/75 dark:bg-blue-500/10 p-3 text-center">
                <div class="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#032679]/12 dark:bg-blue-500/20 text-[#032679] dark:text-blue-300">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">layers</mat-icon>
                </div>
                <p class="mt-1.5 font-bold text-[#032679] dark:text-blue-200">{{ i18n.bi('Queued', 'কিউড') }}</p>
                <p class="font-mono text-sm font-bold text-[#032679] dark:text-blue-300 tabular-nums">{{ queuedCount() }}</p>
              </div>

              <div class="rounded-xl border border-sky-200/80 dark:border-sky-500/25 bg-sky-50/75 dark:bg-sky-500/10 p-3 text-center">
                <div class="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">send</mat-icon>
                </div>
                <p class="mt-1.5 font-bold text-sky-900 dark:text-sky-200">{{ i18n.bi('Sending', 'সেন্ডিং') }}</p>
                <p class="font-mono text-sm font-bold text-sky-700 dark:text-sky-300 tabular-nums">{{ sendingCount() }}</p>
              </div>

              <div class="rounded-xl border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/75 dark:bg-emerald-500/10 p-3 text-center">
                <div class="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">task_alt</mat-icon>
                </div>
                <p class="mt-1.5 font-bold text-emerald-900 dark:text-emerald-200">{{ i18n.bi('Sent', 'প্রেরিত') }}</p>
                <p class="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">{{ sentCount() }}</p>
              </div>
            </div>

            <!-- Exception & Protection Branches -->
            <div class="mt-2.5 grid grid-cols-3 gap-2 text-[11px]">
              <div class="flex items-center justify-between rounded-xl border border-orange-200/70 dark:border-orange-500/20 bg-orange-50/70 dark:bg-orange-500/10 px-3 py-2">
                <span class="font-semibold text-orange-800 dark:text-orange-300 truncate">{{ i18n.bi('Retrying', 'রিট্রাই') }}</span>
                <span class="font-mono font-bold text-orange-700 dark:text-orange-300 tabular-nums">{{ retryingCount() }}</span>
              </div>
              <div class="flex items-center justify-between rounded-xl border border-rose-200/70 dark:border-rose-500/20 bg-rose-50/70 dark:bg-rose-500/10 px-3 py-2">
                <span class="font-semibold text-rose-800 dark:text-rose-300 truncate">{{ i18n.bi('Failed', 'ব্যর্থ') }}</span>
                <span class="font-mono font-bold text-rose-700 dark:text-rose-300 tabular-nums">{{ failedCount() }}</span>
              </div>
              <div class="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-100/80 dark:bg-white/[0.06] px-3 py-2">
                <span class="font-semibold text-slate-700 dark:text-slate-300 truncate">{{ i18n.bi('Suppressed', 'সাপ্রেসড') }}</span>
                <span class="font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">{{ suppressedCount() }}</span>
              </div>
            </div>
          </div>

          <!-- Technical Safeguard Checklist -->
          <div class="grid gap-2 sm:grid-cols-2 pt-3 border-t border-slate-200/70 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300">
            <div class="flex items-start gap-2">
              <mat-icon class="!text-[15px] !w-4 !h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">check_circle</mat-icon>
              <span>{{ i18n.bi('Captures _fbp, _fbc, fbclid, IP, UA & original event_time', '_fbp, _fbc, fbclid, IP, UA ও আসল event_time সংরক্ষণ করে') }}</span>
            </div>
            <div class="flex items-start gap-2">
              <mat-icon class="!text-[15px] !w-4 !h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">check_circle</mat-icon>
              <span>{{ i18n.bi('SHA-256 hashes BD 880 phone, fn/ln, country & external_id', '৮৮০ ফোন, নাম ও দেশ SHA-256 হ্যাশ করে পাঠায়') }}</span>
            </div>
            <div class="flex items-start gap-2">
              <mat-icon class="!text-[15px] !w-4 !h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">check_circle</mat-icon>
              <span>{{ i18n.bi('Deterministic idempotency & 7-day attribution guard', 'ডুপ্লিকেট প্রতিরোধ ও ৭-দিনের অ্যাট্রিবিউশন গার্ড') }}</span>
            </div>
            <div class="flex items-start gap-2">
              <mat-icon class="!text-[15px] !w-4 !h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">check_circle</mat-icon>
              <span>{{ i18n.bi('Auto-suppresses Cancelled/Return orders before CAPI', 'বাতিল বা রিটার্ন অর্ডারে অটো-সাপ্রেস হয়ে অ্যাড বাজেট বাঁচায়') }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Events Outbox & Audit Table -->
      <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md overflow-hidden shadow-xs">
        <div class="border-b border-slate-200/80 dark:border-white/10 p-4 sm:px-5 space-y-3.5">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-2.5">
              <span class="flex h-8 w-8 items-center justify-center rounded-xl bg-[#032679]/10 dark:bg-blue-500/20 text-[#032679] dark:text-blue-300">
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">layers</mat-icon>
              </span>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Pixel Events', 'পিক্সেল ইভেন্ট লগ') }} ({{ filteredEvents().length }})
                </h2>
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Order-based Purchase events with EMQ readiness, retry status and Meta trace logs.', 'অর্ডারভিত্তিক Purchase ইভেন্ট, EMQ সিগন্যাল ও মেটা ট্রেস লগ।') }}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <div class="relative flex-1 sm:flex-initial">
                <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">search</mat-icon>
                <input
                  type="text"
                  [value]="searchQuery()"
                  (input)="onSearchInput($event)"
                  [placeholder]="i18n.bi('Search Order, Event ID, Phone...', 'অর্ডার, ইভেন্ট আইডি বা ফোন...')"
                  class="w-full sm:w-60 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/60 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                />
              </div>
              <button
                type="button"
                (click)="refreshWorkspace()"
                [disabled]="refreshing()"
                class="inline-flex h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors disabled:opacity-55"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4" [class]="refreshing() ? 'animate-spin' : ''">refresh</mat-icon>
                <span class="hidden sm:inline">{{ i18n.bi('Refresh', 'রিফ্রেশ') }}</span>
              </button>
            </div>
          </div>

          <!-- Filter Tabs -->
          <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            @for (tab of filterTabs(); track tab.id) {
              <button
                type="button"
                (click)="activeFilter.set(tab.id)"
                class="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
                [class]="
                  activeFilter() === tab.id
                    ? 'bg-[#032679] text-white dark:bg-gradient-to-r dark:from-[#032679] dark:to-[#ea580c]'
                    : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/12'
                "
              >
                <span>{{ tab.label }}</span>
                <span
                  class="rounded px-1.5 py-0.2 font-mono text-[10px]"
                  [class]="activeFilter() === tab.id ? 'bg-white/20 text-white' : 'bg-white/80 dark:bg-white/10 text-slate-500 dark:text-slate-300'"
                >
                  {{ tab.count }}
                </span>
              </button>
            }
          </div>
        </div>

        @if (filteredEvents().length === 0) {
          <div class="p-10 text-center text-slate-500 dark:text-slate-400">
            <mat-icon class="!text-[34px] text-slate-300 dark:text-slate-600">track_changes</mat-icon>
            <p class="mt-2 font-semibold text-slate-800 dark:text-slate-200">
              {{ i18n.bi('No matching Pixel Isolate events found.', 'এই ফিল্টারে কোনো পিক্সেল ইভেন্ট পাওয়া যায়নি।') }}
            </p>
            <p class="mt-1 text-[11px]">
              {{ i18n.bi('New storefront & landing funnel orders automatically appear here with captured attribution signals.', 'স্টোরফ্রন্ট ও ল্যান্ডিং ফানেল থেকে নতুন অর্ডার এলেই এখানে অটোমেটিক দেখা যাবে।') }}
            </p>
          </div>
        } @else {
          <!-- Desktop Table -->
          <div class="hidden md:block overflow-x-auto">
            <table class="w-full text-left">
              <thead class="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th class="px-4 py-3">{{ i18n.bi('Order & Buyer', 'অর্ডার ও ক্রেতা') }}</th>
                  <th class="px-4 py-3">{{ i18n.bi('Event ID', 'ইভেন্ট আইডি') }}</th>
                  <th class="px-4 py-3">{{ i18n.bi('Value', 'মূল্য') }}</th>
                  <th class="px-4 py-3">{{ i18n.bi('EMQ Signals', 'EMQ সিগন্যাল') }}</th>
                  <th class="px-4 py-3">{{ i18n.bi('State', 'অবস্থা') }}</th>
                  <th class="px-4 py-3">{{ i18n.bi('Retry', 'রিট্রাই') }}</th>
                  <th class="px-4 py-3">{{ i18n.bi('Created / Sent', 'তৈরি / প্রেরিত') }}</th>
                  <th class="px-4 py-3 text-right">{{ i18n.bi('Actions', 'অ্যাকশন') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-white/8">
                @for (evt of filteredEvents(); track evt.id) {
                  @let st = canonicalState(evt);
                  <tr class="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors">
                    <td class="px-4 py-3">
                      <p class="font-mono font-bold text-slate-950 dark:text-white">{{ evt.orderNumber || evt.orderId }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-slate-400">
                        {{ evt.customerName || i18n.bi('Storefront Buyer', 'ক্রেতা') }} ·
                        <span class="font-mono">{{ maskPhone(evt.customerPhone) }}</span>
                      </p>
                    </td>
                    <td class="px-4 py-3">
                      <div class="flex items-center gap-1.5">
                        <span class="font-mono text-[11px] text-slate-600 dark:text-slate-300 max-w-[140px] truncate">
                          {{ evt.eventId || evt.id }}
                        </span>
                        <button
                          type="button"
                          (click)="copyEventId(evt)"
                          class="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white"
                          title="Copy Event ID"
                        >
                          <mat-icon class="!text-[13px] !w-3.5 !h-3.5">content_copy</mat-icon>
                        </button>
                      </div>
                    </td>
                    <td class="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      ৳{{ evt.eventValue | number }}
                    </td>
                    <td class="px-4 py-3">
                      <div class="flex flex-wrap gap-1">
                        <span [class]="signalChipClass(hasBdPhone(evt))">880</span>
                        <span [class]="signalChipClass(!!evt.fbp)">fbp</span>
                        <span [class]="signalChipClass(!!evt.fbc)">fbc</span>
                        <span [class]="signalChipClass(!!(evt.clientIp || evt.clientUserAgent))">IP/UA</span>
                      </div>
                    </td>
                    <td class="px-4 py-3">
                      <span [class]="stateBadgeClass(st)">
                        {{ stateLabel(st) }}
                      </span>
                    </td>
                    <td class="px-4 py-3 font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      {{ evt.retryCount ?? 0 }} / 5
                    </td>
                    <td class="px-4 py-3 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <div>
                        {{ formatIso(evt.eventTime || evt.createdAt) ? (formatIso(evt.eventTime || evt.createdAt) | date: 'dd MMM, hh:mm a') : '—' }}
                      </div>
                      @if (evt.sentAt) {
                        <div class="text-emerald-700 dark:text-emerald-400 font-mono text-[10px]">
                          ✓ {{ evt.sentAt | date: 'dd MMM, hh:mm a' }}
                        </div>
                      }
                    </td>
                    <td class="px-4 py-3 text-right">
                      <div class="inline-flex items-center justify-end gap-1.5">
                        @if (st !== 'sent' && st !== 'suppressed') {
                          <button
                            type="button"
                            [disabled]="busyEventId() === evt.id"
                            (click)="requestDispatchConfirm(evt, st === 'retryable_failed' || st === 'permanent_failed' ? 'retry' : 'send')"
                            class="inline-flex items-center gap-1 rounded-lg border border-[#032679]/25 dark:border-orange-400/35 bg-[#032679]/6 dark:bg-orange-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#032679] dark:text-orange-300 hover:bg-[#032679]/12 dark:hover:bg-orange-500/20 disabled:opacity-50 transition-colors"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">
                              {{ st === 'retryable_failed' || st === 'permanent_failed' ? 'refresh' : 'send' }}
                            </mat-icon>
                            <span>
                              {{
                                busyEventId() === evt.id
                                  ? '...'
                                  : st === 'retryable_failed' || st === 'permanent_failed'
                                    ? i18n.bi('Retry', 'রিট্রাই')
                                    : i18n.bi('Send Now', 'পাঠান')
                              }}
                            </span>
                          </button>
                        }
                        <button
                          type="button"
                          (click)="inspectEvent(evt)"
                          class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/12 transition-colors"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">visibility</mat-icon>
                          <span>{{ i18n.bi('View', 'দেখুন') }}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards (360px Friendly) -->
          <div class="md:hidden divide-y divide-slate-200/80 dark:divide-white/10">
            @for (evt of filteredEvents(); track evt.id) {
              @let st = canonicalState(evt);
              <div class="p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="font-mono text-xs font-bold text-slate-950 dark:text-white truncate">
                      {{ evt.orderNumber || evt.orderId }}
                    </p>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {{ evt.customerName || i18n.bi('Storefront Buyer', 'ক্রেতা') }} · {{ maskPhone(evt.customerPhone) }}
                    </p>
                  </div>
                  <div class="text-right shrink-0">
                    <p class="font-mono text-xs font-bold text-slate-950 dark:text-white tabular-nums">
                      ৳{{ evt.eventValue | number }}
                    </p>
                    <span [class]="stateBadgeClass(st)" class="mt-1">
                      {{ stateLabel(st) }}
                    </span>
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <div class="flex flex-wrap gap-1">
                    <span [class]="signalChipClass(hasBdPhone(evt))">880</span>
                    <span [class]="signalChipClass(!!evt.fbp)">fbp</span>
                    <span [class]="signalChipClass(!!evt.fbc)">fbc</span>
                    <span [class]="signalChipClass(!!(evt.clientIp || evt.clientUserAgent))">IP/UA</span>
                  </div>
                  <span class="font-mono text-slate-400">
                    {{ i18n.bi('Retry', 'রিট্রাই') }}: {{ evt.retryCount ?? 0 }}/5
                  </span>
                </div>

                <div class="flex items-center justify-between gap-2 pt-1">
                  <span class="text-[10px] text-slate-400 truncate">
                    {{ formatIso(evt.eventTime || evt.createdAt) ? (formatIso(evt.eventTime || evt.createdAt) | date: 'dd MMM, hh:mm a') : '—' }}
                  </span>
                  <div class="flex items-center gap-1.5 shrink-0">
                    @if (st !== 'sent' && st !== 'suppressed') {
                      <button
                        type="button"
                        [disabled]="busyEventId() === evt.id"
                        (click)="requestDispatchConfirm(evt, st === 'retryable_failed' || st === 'permanent_failed' ? 'retry' : 'send')"
                        class="inline-flex items-center gap-1 rounded-lg bg-[#032679] px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">
                          {{ st === 'retryable_failed' || st === 'permanent_failed' ? 'refresh' : 'send' }}
                        </mat-icon>
                        <span>{{ st === 'retryable_failed' || st === 'permanent_failed' ? i18n.bi('Retry', 'রিট্রাই') : i18n.bi('Send', 'পাঠান') }}</span>
                      </button>
                    }
                    <button
                      type="button"
                      (click)="inspectEvent(evt)"
                      class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">visibility</mat-icon>
                      <span>{{ i18n.bi('Audit', 'লগ') }}</span>
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Slide-Over Audit Drawer -->
      <app-pixel-attempts-drawer
        [event]="selectedEvent()"
        [busy]="busyEventId() !== null && busyEventId() === selectedEvent()?.id"
        (closed)="selectedEventId.set(null)"
        (dispatchNow)="requestDispatchConfirm($event, 'send')"
        (retryNow)="requestDispatchConfirm($event, 'retry')"
      />

      <!-- Double-Confirmation Popup for Irreversible Meta CAPI Dispatch -->
      @if (pendingConfirmAction(); as pending) {
        <div class="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            (click)="cancelDispatchConfirm()"
            aria-label="Cancel confirmation"
            class="absolute inset-0 bg-slate-950/55 backdrop-blur-xs cursor-default"
          ></button>
          <div
            role="alertdialog"
            aria-modal="true"
            class="relative z-10 w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#0d1730] p-5 shadow-2xl space-y-4"
          >
            <div class="flex items-start gap-3">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">warning_amber</mat-icon>
              </span>
              <div class="min-w-0">
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{
                    pending.mode === 'retry'
                      ? i18n.bi('Confirm Meta CAPI Retry', 'মেটা CAPI রিট্রাই নিশ্চিত করুন')
                      : i18n.bi('Confirm Meta CAPI Dispatch', 'মেটা CAPI ডিসপ্যাচ নিশ্চিত করুন')
                  }}
                </h3>
                <p class="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {{
                    i18n.bi(
                      'Once dispatched to Meta Pixel CAPI, a Purchase event cannot be recalled or undone. Confirm only if this order is verified.',
                      'একবার মেটা পিক্সেল CAPI-তে Purchase ইভেন্ট পাঠানো হলে তা আর ফিরিয়ে আনা (Undo/Return) যাবে না। শুধুমাত্র যাচাইকৃত সঠিক অর্ডার হলেই কনফার্ম করুন।'
                    )
                  }}
                </p>
              </div>
            </div>

            <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.04] p-3 space-y-1.5 text-[11px]">
              <div class="flex items-center justify-between gap-2">
                <span class="text-slate-500 dark:text-slate-400">{{ i18n.bi('Order', 'অর্ডার') }}</span>
                <span class="font-mono font-bold text-slate-950 dark:text-white">
                  {{ pending.event.orderNumber || pending.event.orderId }}
                </span>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-slate-500 dark:text-slate-400">{{ i18n.bi('Customer', 'ক্রেতা') }}</span>
                <span class="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {{ pending.event.customerName || i18n.bi('Storefront Buyer', 'ক্রেতা') }} ·
                  <span class="font-mono">{{ maskPhone(pending.event.customerPhone) }}</span>
                </span>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-slate-500 dark:text-slate-400">{{ i18n.bi('Purchase Value', 'অর্ডার মূল্য') }}</span>
                <span class="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  ৳{{ pending.event.eventValue | number }} {{ pending.event.currency || 'BDT' }}
                </span>
              </div>
            </div>

            <div class="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                (click)="cancelDispatchConfirm()"
                class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                {{ i18n.bi('Cancel', 'বাতিল') }}
              </button>
              <button
                type="button"
                [disabled]="busyEventId() === pending.event.id"
                (click)="confirmAndExecuteDispatch()"
                class="custom-curved-btn gradient-brand min-h-[38px] px-4 py-2 text-xs font-semibold text-white disabled:opacity-55"
              >
                <app-btn-bubbles />
                <span class="btn-content gap-1.5">
                  <mat-icon class="!text-[15px] !w-4 !h-4">verified</mat-icon>
                  <span>
                    {{
                      pending.mode === 'retry'
                        ? i18n.bi('Confirm & Retry', 'নিশ্চিত করে রিট্রাই করুন')
                        : i18n.bi('Confirm & Send', 'নিশ্চিত করে পাঠান')
                    }}
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminPixelIsolatePage {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly toggling = signal(false);
  readonly testing = signal(false);
  readonly refreshing = signal(false);
  readonly busyEventId = signal<string | null>(null);
  readonly searchQuery = signal('');
  readonly activeFilter = signal<PixelFilterTab>('all');
  readonly selectedEventId = signal<string | null>(null);
  readonly pendingConfirmAction = signal<{ event: PixelIsolateEvent; mode: 'send' | 'retry' } | null>(null);
  readonly testFeedback = signal<TestEventFeedback | null>(null);

  readonly pixelForm = this.formBuilder.nonNullable.group({
    pixelId: ['', [Validators.pattern(/^$|^\d{5,32}$/)]],
    accessToken: [''],
    delayCapiUntil: ['order_confirm' as DelayCapiMilestone],
    testEventCode: [''],
  });

  readonly isIsolationEnabled = computed(
    () =>
      this.tenantAdmin.pixelSettings()?.isolationEnabled ??
      this.saas.activeTenant()?.pixelPublicConfig?.isolateModeEnabled ??
      true,
  );

  readonly hasVaultedToken = computed(
    () =>
      Boolean(this.tenantAdmin.pixelSettings()?.hasAccessToken) ||
      Boolean(this.tenantAdmin.secrets()?.metaCapiAccessToken?.trim()),
  );

  readonly isConfigured = computed(() => {
    const pid =
      this.tenantAdmin.pixelSettings()?.pixelId ||
      this.saas.activeTenant()?.pixelPublicConfig?.pixelId ||
      '';
    return /^\d{5,32}$/.test(pid.trim()) && this.hasVaultedToken();
  });

  readonly heldCount = computed(
    () => this.tenantAdmin.pixelEvents().filter((e) => normalizePixelState(e.status) === 'held').length,
  );
  readonly queuedCount = computed(
    () => this.tenantAdmin.pixelEvents().filter((e) => normalizePixelState(e.status) === 'queued').length,
  );
  readonly sendingCount = computed(
    () => this.tenantAdmin.pixelEvents().filter((e) => normalizePixelState(e.status) === 'sending').length,
  );
  readonly sentCount = computed(
    () => this.tenantAdmin.pixelEvents().filter((e) => normalizePixelState(e.status) === 'sent').length,
  );
  readonly retryingCount = computed(
    () =>
      this.tenantAdmin
        .pixelEvents()
        .filter((e) => normalizePixelState(e.status) === 'retryable_failed').length,
  );
  readonly failedCount = computed(
    () =>
      this.tenantAdmin
        .pixelEvents()
        .filter((e) => normalizePixelState(e.status) === 'permanent_failed').length,
  );
  readonly suppressedCount = computed(
    () =>
      this.tenantAdmin.pixelEvents().filter((e) => normalizePixelState(e.status) === 'suppressed')
        .length,
  );

  readonly estimatedAdSpendSavedBdt = computed(() => {
    const protectedCount = this.heldCount() + this.suppressedCount();
    const serverEstimate = this.tenantAdmin.pixelMetrics()?.estimatedAdSpendSavedBdt ?? 0;
    return Math.max(serverEstimate, protectedCount * 120);
  });

  readonly filterTabs = computed<{ id: PixelFilterTab; label: string; count: number }[]>(() => [
    { id: 'all', label: this.i18n.bi('All', 'সব'), count: this.tenantAdmin.pixelEvents().length },
    { id: 'held', label: this.i18n.bi('Held', 'হোল্ড'), count: this.heldCount() },
    { id: 'queued', label: this.i18n.bi('Queued', 'কিউড'), count: this.queuedCount() + this.sendingCount() },
    { id: 'sent', label: this.i18n.bi('Sent', 'প্রেরিত'), count: this.sentCount() },
    { id: 'retryable_failed', label: this.i18n.bi('Retrying', 'রিট্রাই'), count: this.retryingCount() },
    { id: 'permanent_failed', label: this.i18n.bi('Failed', 'ব্যর্থ'), count: this.failedCount() },
    { id: 'suppressed', label: this.i18n.bi('Suppressed', 'সাপ্রেসড'), count: this.suppressedCount() },
  ]);

  readonly filteredEvents = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const filter = this.activeFilter();
    return this.tenantAdmin.pixelEvents().filter((evt) => {
      const st = normalizePixelState(evt.status);
      if (filter === 'queued') {
        if (st !== 'queued' && st !== 'sending') return false;
      } else if (filter !== 'all' && st !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        (evt.orderNumber || '').toLowerCase().includes(q) ||
        (evt.orderId || '').toLowerCase().includes(q) ||
        (evt.eventId || evt.id || '').toLowerCase().includes(q) ||
        (evt.customerPhone || '').toLowerCase().includes(q) ||
        (evt.customerName || '').toLowerCase().includes(q)
      );
    });
  });

  readonly selectedEvent = computed<PixelIsolateEvent | null>(() => {
    const id = this.selectedEventId();
    if (!id) return null;
    return this.tenantAdmin.pixelEvents().find((e) => e.id === id) ?? null;
  });

  private lastHydratedTenantId = '';

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      const s = this.tenantAdmin.pixelSettings();
      const sec = this.tenantAdmin.secrets();
      if (!t) return;

      const tenantChanged = this.lastHydratedTenantId !== t.id;
      if (tenantChanged) {
        this.lastHydratedTenantId = t.id;
        this.testFeedback.set(null);
        this.selectedEventId.set(null);
      }

      if (tenantChanged || !this.pixelForm.dirty) {
        this.pixelForm.patchValue(
          {
            pixelId: s?.pixelId || t.pixelPublicConfig?.pixelId || '',
            delayCapiUntil: s?.delayCapiUntil ?? t.pixelPublicConfig?.delayCapiUntil ?? 'order_confirm',
            testEventCode: s?.testEventCode || sec?.metaTestEventCode || '',
            accessToken: '',
          },
          { emitEvent: false },
        );
      }
    });
  }

  canonicalState(evt: PixelIsolateEvent): PixelCanonicalState {
    return normalizePixelState(evt.status);
  }

  hasBdPhone(evt: PixelIsolateEvent): boolean {
    return normalizeMetaBdPhone(evt.customerPhone).length >= 11;
  }

  maskPhone(phone?: string): string {
    return maskCustomerPhone(phone);
  }

  formatIso(val: unknown): string | null {
    if (!val) return null;
    if (typeof val === 'string') return val;
    if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate().toISOString();
    }
    return null;
  }

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQuery.set(target?.value ?? '');
  }

  async refreshWorkspace(): Promise<void> {
    this.refreshing.set(true);
    try {
      await this.tenantAdmin.refreshPixelWorkspace();
    } finally {
      this.refreshing.set(false);
    }
  }

  async onMasterToggle(): Promise<void> {
    this.toggling.set(true);
    try {
      const next = !this.isIsolationEnabled();
      await this.tenantAdmin.togglePixelIsolation(next);
      this.toast.show(
        next
          ? this.i18n.bi('Pixel Isolate Enabled', 'পিক্সেল আইসোলেট চালু হয়েছে')
          : this.i18n.bi('Direct Mode Enabled', 'ডাইরেক্ট মোড চালু হয়েছে'),
        next
          ? this.i18n.bi('Browser Purchase events are now safely held.', 'ব্রাউজার Purchase ইভেন্ট এখন হোল্ড থাকবে।')
          : this.i18n.bi('Purchase events will dispatch immediately on checkout.', 'চেকআউটেই Purchase ইভেন্ট সাথে সাথে যাবে।'),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Toggle failed', 'পরিবর্তন ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : undefined,
        'danger',
      );
    } finally {
      this.toggling.set(false);
    }
  }

  async savePixelSettings(): Promise<void> {
    if (this.pixelForm.invalid) return;
    this.saving.set(true);
    try {
      const v = this.pixelForm.getRawValue();
      await this.tenantAdmin.savePixelConfiguration({
        pixelId: v.pixelId.trim(),
        isolationEnabled: this.isIsolationEnabled(),
        delayCapiUntil: v.delayCapiUntil,
        testEventCode: v.testEventCode.trim(),
        ...(v.accessToken.trim() ? { accessToken: v.accessToken.trim() } : {}),
      });
      this.pixelForm.controls.accessToken.setValue('');
      this.pixelForm.markAsPristine();
      this.toast.show(
        this.i18n.bi('Pixel Isolate configuration saved', 'পিক্সেল আইসোলেট কনফিগারেশন সংরক্ষিত হয়েছে'),
        this.i18n.bi('Credentials encrypted in server vault.', 'টোকেন নিরাপদে সার্ভার ভল্টে এনক্রিপ্ট করা হয়েছে।'),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : undefined,
        'danger',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async clearSavedToken(): Promise<void> {
    this.saving.set(true);
    try {
      const v = this.pixelForm.getRawValue();
      await this.tenantAdmin.savePixelConfiguration({
        pixelId: v.pixelId.trim(),
        isolationEnabled: this.isIsolationEnabled(),
        delayCapiUntil: v.delayCapiUntil,
        testEventCode: v.testEventCode.trim(),
        clearAccessToken: true,
      });
      this.toast.show(
        this.i18n.bi('Saved CAPI token cleared', 'সংরক্ষিত CAPI টোকেন মুছে ফেলা হয়েছে'),
        undefined,
        'default',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Unable to clear token', 'টোকেন মুছতে সমস্যা হয়েছে'),
        err instanceof Error ? err.message : undefined,
        'danger',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async runTestEvent(): Promise<void> {
    this.testing.set(true);
    this.testFeedback.set(null);
    try {
      const v = this.pixelForm.getRawValue();
      const res = await this.tenantAdmin.sendPixelTestEvent({
        pixelId: v.pixelId.trim(),
        testEventCode: v.testEventCode.trim(),
        accessToken: v.accessToken.trim(),
      });
      this.testFeedback.set(res);
      if (res.ok) {
        if (v.accessToken.trim()) {
          this.pixelForm.controls.accessToken.setValue('');
        }
        this.toast.show(
          this.i18n.bi('Test event accepted by Meta', 'মেটা টেস্ট ইভেন্ট গ্রহণ করেছে'),
          res.fbtraceId ? `fbtrace_id: ${res.fbtraceId}` : undefined,
          'success',
        );
      } else {
        this.toast.show(
          this.i18n.bi('Test event failed', 'টেস্ট ইভেন্ট ব্যর্থ'),
          res.reason,
          'warning',
        );
      }
    } catch (err) {
      this.testFeedback.set({
        ok: false,
        reason: err instanceof Error ? err.message : 'Test request failed.',
      });
    } finally {
      this.testing.set(false);
    }
  }

  onEscapeKey(): void {
    if (this.pendingConfirmAction()) {
      this.pendingConfirmAction.set(null);
    }
  }

  requestDispatchConfirm(evt: PixelIsolateEvent, mode: 'send' | 'retry'): void {
    this.pendingConfirmAction.set({ event: evt, mode });
  }

  cancelDispatchConfirm(): void {
    this.pendingConfirmAction.set(null);
  }

  async confirmAndExecuteDispatch(): Promise<void> {
    const pending = this.pendingConfirmAction();
    if (!pending) return;
    this.pendingConfirmAction.set(null);
    if (pending.mode === 'retry') {
      await this.retryPixel(pending.event);
    } else {
      await this.dispatchPixelNow(pending.event);
    }
  }

  async dispatchPixelNow(evt: PixelIsolateEvent): Promise<void> {
    this.busyEventId.set(evt.id);
    try {
      const updated = await this.tenantAdmin.dispatchPixelEvent(evt);
      const st = normalizePixelState(updated?.status);
      this.toast.show(
        st === 'sent'
          ? this.i18n.bi('Verified Purchase dispatched to Meta', 'মেটায় ভেরিফায়েড Purchase পাঠানো হয়েছে')
          : this.i18n.bi('Dispatch attempted', 'ডিসপ্যাচ প্রচেষ্টা সম্পন্ন'),
        updated?.lastResponse || `Order ${evt.orderNumber || evt.orderId}`,
        st === 'sent' ? 'success' : 'warning',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Dispatch failed', 'ডিসপ্যাচ ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : undefined,
        'danger',
      );
    } finally {
      this.busyEventId.set(null);
    }
  }

  async retryPixel(evt: PixelIsolateEvent): Promise<void> {
    this.busyEventId.set(evt.id);
    try {
      const updated = await this.tenantAdmin.retryPixelEvent(evt);
      const st = normalizePixelState(updated?.status);
      this.toast.show(
        st === 'sent'
          ? this.i18n.bi('Retry succeeded — sent to Meta', 'রিট্রাই সফল — মেটায় প্রেরিত হয়েছে')
          : this.i18n.bi('Retry processed', 'রিট্রাই সম্পন্ন'),
        updated?.lastResponse || `Order ${evt.orderNumber || evt.orderId}`,
        st === 'sent' ? 'success' : 'warning',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Retry failed', 'রিট্রাই ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : undefined,
        'danger',
      );
    } finally {
      this.busyEventId.set(null);
    }
  }

  inspectEvent(evt: PixelIsolateEvent): void {
    this.selectedEventId.set(evt.id);
  }

  async copyPixelId(): Promise<void> {
    const val = this.pixelForm.controls.pixelId.value.trim();
    if (!val || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(val).catch(() => undefined);
    this.toast.show(this.i18n.bi('Pixel ID copied', 'পিক্সেল আইডি কপি হয়েছে'), undefined, 'success');
  }

  async copyEventId(evt: PixelIsolateEvent): Promise<void> {
    const val = evt.eventId || evt.id;
    if (!val || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(val).catch(() => undefined);
    this.toast.show(this.i18n.bi('Event ID copied', 'ইভেন্ট আইডি কপি হয়েছে'), undefined, 'success');
  }

  signalChipClass(active: boolean): string {
    return active
      ? 'rounded px-1.5 py-0.5 font-mono text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
      : 'rounded px-1.5 py-0.5 font-mono text-[10px] font-medium bg-slate-100 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500';
  }

  stateLabel(state: PixelCanonicalState): string {
    switch (state) {
      case 'held':
        return this.i18n.bi('Held', 'হোল্ড');
      case 'queued':
        return this.i18n.bi('Queued', 'কিউড');
      case 'sending':
        return this.i18n.bi('Sending', 'সেন্ডিং');
      case 'sent':
        return this.i18n.bi('Sent', 'প্রেরিত');
      case 'retryable_failed':
        return this.i18n.bi('Retrying', 'রিট্রাই');
      case 'permanent_failed':
        return this.i18n.bi('Failed', 'ব্যর্থ');
      case 'suppressed':
        return this.i18n.bi('Suppressed', 'সাপ্রেসড');
    }
  }

  stateBadgeClass(state: PixelCanonicalState): string {
    const base = 'inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide';
    switch (state) {
      case 'held':
        return `${base} bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300`;
      case 'queued':
        return `${base} bg-blue-100 text-[#032679] dark:bg-blue-500/20 dark:text-blue-300`;
      case 'sending':
        return `${base} bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300`;
      case 'sent':
        return `${base} bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300`;
      case 'retryable_failed':
        return `${base} bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300`;
      case 'permanent_failed':
        return `${base} bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300`;
      case 'suppressed':
        return `${base} bg-slate-200 text-slate-700 dark:bg-white/15 dark:text-slate-300`;
    }
  }
}
