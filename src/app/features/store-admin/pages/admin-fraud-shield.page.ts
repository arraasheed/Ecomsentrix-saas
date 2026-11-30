import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  DEFAULT_FRAUD_BLOCK_POPUP_MESSAGE,
  FraudBlockRule,
  FraudBlockType,
  computeFraudTokenHash,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantContentService } from '../services/tenant-content.service';

type ShieldTab = 'blocklist' | 'rules' | 'flagged';

@Component({
  selector: 'app-admin-fraud-shield-page',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 text-xs">
      <!-- Page Header & Tab Bar -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h1 class="text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
          {{ i18n.bi('Fraud Shield', 'ফ্রড শিল্ড') }}
        </h1>

        <div class="inline-flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1">
          <button
            type="button"
            (click)="activeTab.set('blocklist')"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="activeTab() === 'blocklist' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('IP / Phone / Device Blocker', 'ব্লকলিস্ট') }} ({{ activeBlocksCount() }})
          </button>
          <button
            type="button"
            (click)="activeTab.set('rules')"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="activeTab() === 'rules' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Automated Shield Rules', 'অটো শিল্ড রুলস') }}
          </button>
          <button
            type="button"
            (click)="activeTab.set('flagged')"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="activeTab() === 'flagged' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('High-Risk Orders', 'ঝুঁকিপূর্ণ অর্ডার') }} ({{ highRiskOrders().length }})
          </button>
        </div>
      </div>

      <!-- Summary KPI Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Active Blacklist Rules', 'সক্রিয় ব্লক রুল') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-zinc-950 tabular-nums">{{ activeBlocksCount() }}</p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Synced Public Hashes', 'সিঙ্কড শিল্ড হ্যাশ') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{{ saas.activeTenant()?.fraudPublicConfig?.blockedHashes?.length ?? 0 }}</p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Min Safe Courier Rate', 'ন্যূনতম নিরাপদ হার') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-zinc-950 tabular-nums">{{ saas.activeTenant()?.fraudPublicConfig?.minSafeSuccessRate ?? 65 }}%</p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Flagged High-Risk Orders', 'ফ্ল্যাগড অর্ডার') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">{{ highRiskOrders().length }}</p>
        </div>
      </div>

      <!-- TAB 1: IP / PHONE / DEVICE BLOCKER -->
      @if (activeTab() === 'blocklist') {
        <div class="grid gap-6 lg:grid-cols-12">
          <!-- Add Block Rule Form -->
          <form [formGroup]="blockForm" (ngSubmit)="submitBlock()" class="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
            <h2 class="text-sm font-bold text-zinc-950">{{ i18n.bi('Add Blocklist Rule', 'নতুন ব্লক রুল যোগ করুন') }}</h2>
            <p class="text-[11px] text-zinc-500 leading-relaxed">
              {{ i18n.bi('Raw numbers & IPs remain private inside your staff-only vault while only salted hashes sync to storefront checkout.', 'মোবাইল নম্বর বা IP কেবল স্টোর স্টাফদের জন্য সংরক্ষিত থাকে এবং স্টোরফ্রন্টে শুধু সল্টেড হ্যাশ সিঙ্ক হয়।') }}
            </p>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Block Identifier Type', 'ব্লকের ধরন') }}</span>
              <select formControlName="blockType" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2">
                <option value="PHONE">{{ i18n.bi('BD Mobile Number (11-Digit)', 'মোবাইল নম্বর (১১ ডিজিট)') }}</option>
                <option value="IP">{{ i18n.bi('Visitor IPv4 / IPv6 Address', 'IP অ্যাড্রেস') }}</option>
                <option value="DEVICE">{{ i18n.bi('Browser Device Token', 'ডিভাইস টোকেন') }}</option>
              </select>
            </label>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Value to Block', 'ব্লক ভ্যালু') }}</span>
              <input
                formControlName="value"
                [placeholder]="blockValuePlaceholder()"
                class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono"
              />
            </label>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Reason / Audit Note', 'কারণ / নোট') }}</span>
              <input
                formControlName="reason"
                [placeholder]="i18n.bi('e.g. Repeated fake COD refusal in Mirpur', 'যেমন: বারবার ফেক COD অর্ডার ক্যানসেল করেছে')"
                class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
            </label>

            <button
              type="submit"
              [disabled]="blockForm.invalid || saving()"
              class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2.5 font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">block</mat-icon>
              <span>{{ saving() ? i18n.bi('Syncing...', 'সিঙ্ক হচ্ছে...') : i18n.bi('Block & Sync Shield', 'ব্লক ও শিল্ড সিঙ্ক করুন') }}</span>
            </button>
          </form>

          <!-- Blocklist Table -->
          <div class="lg:col-span-7 rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5">
              <h2 class="text-sm font-bold text-zinc-950">{{ i18n.bi('Blocked Identifiers', 'ব্লক করা তালিকা') }} ({{ content.fraudBlocks().length }})</h2>
              <div class="flex gap-1.5">
                @for (t of typeFilters; track t) {
                  <button
                    type="button"
                    (click)="typeFilter.set(t)"
                    class="rounded-md border px-2.5 py-1 text-[11px] font-medium"
                    [class]="typeFilter() === t ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100'"
                  >
                    {{ t }}
                  </button>
                }
              </div>
            </div>

            @if (filteredBlocks().length === 0) {
              <div class="p-10 text-center text-zinc-500">
                <mat-icon class="!text-[32px] text-zinc-300">gpp_good</mat-icon>
                <p class="mt-2 font-medium text-zinc-800">{{ i18n.bi('No blocked identifiers in this filter', 'এই তালিকায় কোনো ব্লক এন্ট্রি নেই') }}</p>
                <p class="mt-1">{{ i18n.bi('Add any phone, IP, or device token on the left or 1-click block from High-Risk Orders.', 'বাম দিকের ফর্ম দিয়ে ফোন, IP বা ডিভাইস ব্লক করুন।') }}</p>
              </div>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-4 py-2.5">Type</th>
                      <th class="px-4 py-2.5">Identifier & Hash</th>
                      <th class="px-4 py-2.5">Reason</th>
                      <th class="px-4 py-2.5">Status</th>
                      <th class="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (rule of filteredBlocks(); track rule.id) {
                      <tr class="hover:bg-zinc-50">
                        <td class="px-4 py-3 font-mono font-semibold text-zinc-800">{{ rule.blockType }}</td>
                        <td class="px-4 py-3">
                          <p class="font-mono font-semibold text-zinc-950">{{ rule.value }}</p>
                          <p class="font-mono text-[10px] text-zinc-400">{{ rule.valueHash }}</p>
                        </td>
                        <td class="px-4 py-3 text-zinc-600 max-w-[200px] truncate">{{ rule.reason }}</td>
                        <td class="px-4 py-3 font-mono font-semibold" [class]="rule.active ? 'text-red-600' : 'text-zinc-400'">
                          {{ rule.active ? 'BLOCKED' : 'PAUSED' }}
                        </td>
                        <td class="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            (click)="content.toggleFraudBlock(rule)"
                            class="rounded-md border border-zinc-200 px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-100"
                          >
                            {{ rule.active ? i18n.bi('Pause', 'বিরতি') : i18n.bi('Activate', 'সক্রিয়') }}
                          </button>
                          <button
                            type="button"
                            (click)="content.deleteFraudBlock(rule)"
                            class="rounded-md p-1 text-red-600 hover:bg-red-50 align-middle"
                            [attr.aria-label]="i18n.bi('Delete block rule', 'মুছুন')"
                          >
                            <mat-icon class="!text-[16px] !w-4 !h-4">delete_outline</mat-icon>
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>
      }

      <!-- TAB 2: AUTOMATED ORDER SHIELD RULES + SIMULATOR -->
      @if (activeTab() === 'rules') {
        <div class="grid gap-6 lg:grid-cols-12">
          <form [formGroup]="rulesForm" (ngSubmit)="saveRules()" class="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <h2 class="text-sm font-bold text-zinc-950">{{ i18n.bi('Automated Checkout & Courier Shield Rules', 'অটোমেটেড চেকআউট ও কুরিয়ার শিল্ড রুলস') }}</h2>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="flex items-center gap-2.5 rounded-lg border border-zinc-200 p-3 cursor-pointer">
                <input type="checkbox" formControlName="enabled" class="h-4 w-4 accent-zinc-950" />
                <span class="font-medium text-zinc-900">{{ i18n.bi('Enable Store Fraud Shield', 'ফ্রড শিল্ড চালু রাখুন') }}</span>
              </label>
              <label class="flex items-center gap-2.5 rounded-lg border border-zinc-200 p-3 cursor-pointer">
                <input type="checkbox" formControlName="autoCheckOnCheckout" class="h-4 w-4 accent-zinc-950" />
                <span class="font-medium text-zinc-900">{{ i18n.bi('Live Courier Check on Checkout', 'চেকআউটে লাইভ কুরিয়ার যাচাই') }}</span>
              </label>
              <label class="flex items-center gap-2.5 rounded-lg border border-zinc-200 p-3 cursor-pointer sm:col-span-2">
                <input type="checkbox" formControlName="blockHighRiskCod" class="h-4 w-4 accent-zinc-950" />
                <div>
                  <span class="font-medium text-zinc-900 block">{{ i18n.bi('Auto-Block COD for Severe Risk Numbers (< Threshold)', 'খুব ঝুঁকিপূর্ণ নম্বরের জন্য COD অটো ব্লক করুন') }}</span>
                  <span class="text-[11px] text-zinc-500">{{ i18n.bi('When enabled, buyers below the Auto-Hold threshold must select bKash/Nagad or pay advance.', 'চালু থাকলে নির্ধারিত হারের নিচের ক্রেতারা কেবল bKash/Nagad বা অগ্রিম পেমেন্টে অর্ডার করতে পারবেন।') }}</span>
                </div>
              </label>
            </div>

            <div class="grid gap-4 sm:grid-cols-3 pt-1">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Min Safe Courier Rate (%)', 'ন্যূনতম নিরাপদ হার (%)') }}</span>
                <input type="number" formControlName="minSafeSuccessRate" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Severe Risk Threshold (%)', 'অতি ঝুঁকি থ্রেশহোল্ড (%)') }}</span>
                <input type="number" formControlName="autoHoldBelowRate" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Duplicate Cooldown (min)', 'ডুপ্লিকেট কুলডাউন (মিনিট)') }}</span>
                <input type="number" formControlName="duplicateCooldownMinutes" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
            </div>

            <div class="border-t border-zinc-200 pt-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-xs font-bold text-zinc-950">
                    {{ i18n.bi('Polite WhatsApp Redirect Popup (On Blocked Orders)', 'ব্লক অর্ডারে মার্জিত হোয়াটসঅ্যাপ পপআপ বার্তা') }}
                  </h3>
                  <p class="text-[11px] text-zinc-500">
                    {{ i18n.bi('Shown instead of a harsh error when a suspicious or blocked shopper attempts checkout.', 'ফ্রড ডিটেকশন বা ব্লকড কাস্টমার চেকআউটে আসলে রাগী এররের বদলে ভদ্র এই পপআপটি দেখাবে।') }}
                  </p>
                </div>
                <button
                  type="button"
                  (click)="resetDefaultBlockMessage()"
                  class="rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  {{ i18n.bi('Reset Default', 'ডিফল্ট বার্তা') }}
                </button>
              </div>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Customer Popup Message', 'গ্রাহকের পপআপ মেসেজ') }}</span>
                <textarea
                  formControlName="fraudBlockPopupMessage"
                  rows="3"
                  maxlength="500"
                  class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-900 leading-relaxed focus:border-zinc-950 focus:outline-none"
                ></textarea>
              </label>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Direct Order WhatsApp Number (Optional Override)', 'হোয়াটসঅ্যাপ নম্বর (ঐচ্ছিক ওভাররাইড)') }}</span>
                <input
                  type="text"
                  formControlName="fraudBlockWhatsappNumber"
                  [placeholder]="saas.activeTenant()?.chatWidgetConfig?.whatsappNumber || '017XXXXXXXX'"
                  class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono"
                />
                <span class="mt-1 block text-[11px] font-normal text-zinc-500">
                  {{ i18n.bi('Leave blank to automatically use your store Chat Widget WhatsApp / Hotline number.', 'খালি রাখলে স্টোরের সেট করা মূল হোয়াটসঅ্যাপ বা হটলাইন নম্বর স্বয়ংক্রিয়ভাবে ব্যবহৃত হবে।') }}
                </span>
              </label>

              <!-- Live Popup Preview -->
              <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                <p class="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                  {{ i18n.bi('Live Customer Popup Preview', 'লাইভ কাস্টমার পপআপ প্রিভিউ') }}
                </p>
                <p class="text-xs text-zinc-800 leading-relaxed">
                  {{ rulesForm.controls.fraudBlockPopupMessage.value || defaultPopupMessage }}
                </p>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <span class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white">
                    <mat-icon class="!text-[15px] !w-4 !h-4">chat</mat-icon>
                    <span>{{ i18n.bi('Order via WhatsApp', 'হোয়াটসঅ্যাপে অর্ডার করুন') }}</span>
                  </span>
                  <span class="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 font-mono text-[11px] font-semibold text-emerald-900">
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">call</mat-icon>
                    <span>{{ effectiveWhatsappPreview() }}</span>
                  </span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              [disabled]="saving()"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-5 py-2.5 font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">verified_user</mat-icon>
              <span>{{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Shield Rules', 'শিল্ড রুলস সংরক্ষণ') }}</span>
            </button>
          </form>

          <!-- Instant Hash & Shield Simulator -->
          <div class="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
            <h2 class="text-sm font-bold text-zinc-950">{{ i18n.bi('Shield Hash & Match Tester', 'শিল্ড হ্যাশ যাচাইকারক') }}</h2>
            <p class="text-[11px] text-zinc-500">
              {{ i18n.bi('Verify whether any customer phone, IP, or device ID is currently blocked by your storefront hashes.', 'যেকোনো ফোন, IP বা ডিভাইস আইডি বর্তমানে আপনার শিল্ডে ব্লক আছে কিনা পরীক্ষা করুন।') }}
            </p>
            <div class="space-y-2.5">
              <select
                [value]="simType()"
                (change)="simType.set($any($event.target).value)"
                class="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2"
              >
                <option value="PHONE">PHONE</option>
                <option value="IP">IP</option>
                <option value="DEVICE">DEVICE</option>
              </select>
              <input
                type="text"
                [value]="simValue()"
                (input)="simValue.set($any($event.target).value)"
                placeholder="017XXXXXXXX / 103.48.xx.xx"
                class="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono"
              />
            </div>

            @if (simResult(); as sr) {
              <div
                class="rounded-xl border p-4 space-y-1.5"
                [class]="sr.matched ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50'"
              >
                <p class="font-bold" [class]="sr.matched ? 'text-red-700' : 'text-emerald-800'">
                  {{ sr.matched ? i18n.bi('BLOCKED AT CHECKOUT', 'চেকআউটে ব্লক হবে') : i18n.bi('ALLOWED (NOT IN BLOCKLIST)', 'ব্লকলিস্টে নেই (নিরাপদ)') }}
                </p>
                <p class="font-mono text-[11px] text-zinc-600 break-all">Hash: {{ sr.hash }}</p>
              </div>
            }
          </div>
        </div>
      }

      <!-- TAB 3: HIGH-RISK & FLAGGED ORDERS MONITOR -->
      @if (activeTab() === 'flagged') {
        <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div class="border-b border-zinc-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-bold text-zinc-950">{{ i18n.bi('High-Risk & Shield-Flagged Orders', 'উচ্চ ঝুঁকিপূর্ণ ও ফ্ল্যাগড অর্ডার') }}</h2>
              <p class="text-[11px] text-zinc-500">
                {{ i18n.bi('Orders with low courier delivery rate or Hold status. Block repeat offenders in one click.', 'কম কুরিয়ার সাকসেস রেট বা হোল্ড স্ট্যাটাসের অর্ডার এখান থেকে ১ ক্লিকে ব্লক করুন।') }}
              </p>
            </div>
          </div>

          @if (highRiskOrders().length === 0) {
            <p class="p-10 text-center text-zinc-500">{{ i18n.bi('No high-risk or held orders detected right now.', 'কোনো উচ্চ ঝুঁকিপূর্ণ বা হোল্ড অর্ডার পাওয়া যায়নি।') }}</p>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left">
                <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                  <tr>
                    <th class="px-4 py-2.5">Order</th>
                    <th class="px-4 py-2.5">Customer & Phone</th>
                    <th class="px-4 py-2.5">Courier Success Rate</th>
                    <th class="px-4 py-2.5">Order Status</th>
                    <th class="px-4 py-2.5 text-right">Amount</th>
                    <th class="px-4 py-2.5 text-right">1-Click Shield</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-zinc-100">
                  @for (ord of highRiskOrders(); track ord.id) {
                    <tr class="hover:bg-zinc-50">
                      <td class="px-4 py-3 font-mono font-semibold text-zinc-950">{{ ord.orderNumber }}</td>
                      <td class="px-4 py-3">
                        <p class="font-semibold text-zinc-950">{{ ord.customerName }}</p>
                        <p class="font-mono text-[11px] text-zinc-500">{{ ord.customerPhone }}</p>
                      </td>
                      <td class="px-4 py-3 font-mono font-bold tabular-nums" [class]="(ord.fraudSuccessRate ?? 100) < 65 ? 'text-red-600' : 'text-amber-700'">
                        {{ ord.fraudSuccessRate ?? 0 }}% ({{ ord.fraudRiskLevel || 'HIGH' }})
                      </td>
                      <td class="px-4 py-3 font-mono text-zinc-700">{{ ord.orderStatus }}</td>
                      <td class="px-4 py-3 text-right font-mono font-semibold tabular-nums">৳{{ ord.grandTotal | number }}</td>
                      <td class="px-4 py-3 text-right">
                        <button
                          type="button"
                          (click)="quickBlockPhone(ord.customerPhone, ord.orderNumber)"
                          class="rounded-md bg-red-600 px-3 py-1 font-medium text-white hover:bg-red-700 whitespace-nowrap"
                        >
                          {{ i18n.bi('Block Phone', 'নম্বর ব্লক') }}
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class AdminFraudShieldPage {
  private readonly fbBuilder = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly content = inject(TenantContentService);
  readonly i18n = inject(AdminI18nService);

  readonly activeTab = signal<ShieldTab>('blocklist');
  readonly saving = signal(false);
  readonly typeFilter = signal<'ALL' | FraudBlockType>('ALL');
  readonly typeFilters: ('ALL' | FraudBlockType)[] = ['ALL', 'PHONE', 'IP', 'DEVICE'];

  readonly simType = signal<FraudBlockType>('PHONE');
  readonly simValue = signal('');

  readonly blockForm = this.fbBuilder.nonNullable.group({
    blockType: ['PHONE' as FraudBlockType, [Validators.required]],
    value: ['', [Validators.required, Validators.minLength(3)]],
    reason: ['Repeated fake COD cancellations'],
  });

  readonly defaultPopupMessage = DEFAULT_FRAUD_BLOCK_POPUP_MESSAGE;

  readonly rulesForm = this.fbBuilder.nonNullable.group({
    enabled: [true],
    autoCheckOnCheckout: [true],
    minSafeSuccessRate: [65, [Validators.min(10), Validators.max(100)]],
    blockHighRiskCod: [false],
    autoHoldBelowRate: [45, [Validators.min(0), Validators.max(95)]],
    duplicateCooldownMinutes: [15, [Validators.min(0), Validators.max(1440)]],
    fraudBlockPopupMessage: [DEFAULT_FRAUD_BLOCK_POPUP_MESSAGE],
    fraudBlockWhatsappNumber: [''],
  });

  readonly activeBlocksCount = computed(() => this.content.fraudBlocks().filter((r) => r.active).length);

  readonly filteredBlocks = computed<FraudBlockRule[]>(() => {
    const f = this.typeFilter();
    const list = this.content.fraudBlocks();
    return f === 'ALL' ? list : list.filter((r) => r.blockType === f);
  });

  readonly highRiskOrders = computed(() =>
    this.tenantAdmin
      .orders()
      .filter(
        (o) =>
          o.fraudRiskLevel === 'HIGH' ||
          o.orderStatus === 'HOLD' ||
          (o.fraudSuccessRate !== undefined && o.fraudSuccessRate < (this.saas.activeTenant()?.fraudPublicConfig?.minSafeSuccessRate ?? 65)),
      ),
  );

  readonly simResult = computed(() => {
    const raw = this.simValue().trim();
    if (raw.length < 3) return null;
    const hash = computeFraudTokenHash(this.simType(), raw);
    const activeHashes = new Set(this.saas.activeTenant()?.fraudPublicConfig?.blockedHashes ?? []);
    return { hash, matched: activeHashes.has(hash) };
  });

  constructor() {
    effect(() => {
      const cfg = this.saas.activeTenant()?.fraudPublicConfig;
      if (!cfg) return;
      this.rulesForm.patchValue(
        {
          enabled: cfg.enabled ?? true,
          autoCheckOnCheckout: cfg.autoCheckOnCheckout ?? true,
          minSafeSuccessRate: cfg.minSafeSuccessRate ?? 65,
          blockHighRiskCod: cfg.blockHighRiskCod ?? false,
          autoHoldBelowRate: cfg.autoHoldBelowRate ?? 45,
          duplicateCooldownMinutes: cfg.duplicateCooldownMinutes ?? 15,
          fraudBlockPopupMessage: cfg.fraudBlockPopupMessage || DEFAULT_FRAUD_BLOCK_POPUP_MESSAGE,
          fraudBlockWhatsappNumber: cfg.fraudBlockWhatsappNumber || '',
        },
        { emitEvent: false },
      );
    });
  }

  effectiveWhatsappPreview(): string {
    const custom = this.rulesForm.controls.fraudBlockWhatsappNumber.value.trim();
    if (custom) return custom;
    const t = this.saas.activeTenant();
    return (
      t?.chatWidgetConfig?.whatsappNumber?.trim() ||
      t?.orderSettings?.shopProfile?.phoneNumber?.trim() ||
      '017XXXXXXXX'
    );
  }

  resetDefaultBlockMessage(): void {
    this.rulesForm.controls.fraudBlockPopupMessage.setValue(DEFAULT_FRAUD_BLOCK_POPUP_MESSAGE);
  }

  blockValuePlaceholder(): string {
    const t = this.blockForm.controls.blockType.value;
    if (t === 'PHONE') return '017XXXXXXXX';
    if (t === 'IP') return '103.48.12.90';
    return 'dev_94f1...';
  }

  async submitBlock(): Promise<void> {
    if (this.blockForm.invalid) return;
    this.saving.set(true);
    try {
      const raw = this.blockForm.getRawValue();
      await this.content.addFraudBlock(raw);
      this.toast.show('Block rule synced', `${raw.blockType}: ${raw.value}`, 'success');
      this.blockForm.patchValue({ value: '' });
    } catch (err) {
      this.toast.show('Block failed', err instanceof Error ? err.message : 'Unable to block identifier.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async saveRules(): Promise<void> {
    this.saving.set(true);
    try {
      await this.content.saveFraudShieldRules(this.rulesForm.getRawValue());
      this.toast.show('Fraud Shield updated', 'Checkout protection rules saved.', 'success');
    } catch (err) {
      this.toast.show('Save failed', err instanceof Error ? err.message : 'Unable to update rules.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async quickBlockPhone(phone: string, orderNumber: string): Promise<void> {
    try {
      await this.content.addFraudBlock({
        blockType: 'PHONE',
        value: phone,
        reason: `Flagged from ${orderNumber}`,
      });
      this.toast.show('Phone blocked', `${phone} added to Fraud Shield.`, 'success');
    } catch (err) {
      this.toast.show('Block failed', err instanceof Error ? err.message : 'Unable to block phone.', 'danger');
    }
  }
}
