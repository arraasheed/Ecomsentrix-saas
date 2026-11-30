import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import * as QRCode from 'qrcode';
import {
  BanglaQrConfig,
  BanglaQrMode,
  CodZonePolicy,
  CodZoneRule,
  CustomPaymentGateway,
  CustomPaymentGatewayType,
  GatewayPublicStatus,
  SelfMfsAccount,
  SelfMfsAccountType,
  SelfMfsProvider,
  TenantSecrets,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  buildDynamicEmvCoBanglaQr,
  extractEmvMerchantSummary,
  isValidEmvCoString,
} from '../../../core/utils/bangla-qr.util';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../services/tenant-admin.service';

type GatewayModalKind = 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz' | null;

interface CustomGatewayPreset {
  key: string;
  name: string;
  badgeText: string;
  brandColor: string;
  gatewayType: CustomPaymentGatewayType;
  accountLabel?: string;
  apiBaseUrl?: string;
}

const BANGLA_QR_BANKS: string[] = [
  'Dutch-Bangla Bank (NexusPay / Bangla QR)',
  'City Bank (Citytouch Bangla QR)',
  'BRAC Bank (Astha Bangla QR)',
  'Islami Bank (CellFin Bangla QR)',
  'Eastern Bank (EBL Skybanking)',
  'Prime Bank (MyPrime)',
  'Bank Asia (SMART)',
  'Pubali Bank (PI Banking)',
  'Trust Bank (t-cash / Tap)',
  'bKash Merchant QR',
  'Nagad Merchant QR',
  'Other Bangladesh Bank / NPSB',
];

const CUSTOM_GATEWAY_PRESETS: CustomGatewayPreset[] = [
  {
    key: 'uddoktapay',
    name: 'UddoktaPay',
    badgeText: 'UddoktaPay',
    brandColor: '#2563EB',
    gatewayType: 'API',
    apiBaseUrl: 'https://sandbox.uddoktapay.com/api/checkout-v2',
  },
  {
    key: 'shurjopay',
    name: 'shurjoPay',
    badgeText: 'shurjoPay',
    brandColor: '#16A34A',
    gatewayType: 'API',
    apiBaseUrl: 'https://sandbox.shurjopayment.com/api',
  },
  {
    key: 'paystation',
    name: 'PayStation',
    badgeText: 'PayStation',
    brandColor: '#7C3AED',
    gatewayType: 'API',
    apiBaseUrl: 'https://api.paystation.com.bd',
  },
  {
    key: 'cellfin',
    name: 'CellFin',
    badgeText: 'CellFin',
    brandColor: '#059669',
    gatewayType: 'MANUAL',
    accountLabel: 'CellFin / IBBL A/C Number',
  },
  {
    key: 'bank',
    name: 'Bank Transfer',
    badgeText: 'Bank',
    brandColor: '#334155',
    gatewayType: 'MANUAL',
    accountLabel: 'Bank Account & Routing No.',
  },
  {
    key: 'custom',
    name: 'Custom Provider',
    badgeText: 'Custom',
    brandColor: '#F37700',
    gatewayType: 'MANUAL',
    accountLabel: 'Account / Merchant ID',
  },
];

interface DeliveryZoneView {
  zoneId: string;
  label: string;
  labelBn: string;
  charge: number;
}

const SELF_MFS_PROVIDERS: { id: SelfMfsProvider; label: string; color: string }[] = [
  { id: 'BKASH', label: 'bKash', color: '#E2136E' },
  { id: 'NAGAD', label: 'Nagad', color: '#F6921E' },
  { id: 'ROCKET', label: 'Rocket', color: '#8C3494' },
  { id: 'UPAY', label: 'Upay', color: '#0056A6' },
  { id: 'OTHER', label: 'Other', color: '#475569' },
];

const SELF_MFS_TYPES: { id: SelfMfsAccountType; label: string; labelBn: string }[] = [
  { id: 'PERSONAL', label: 'Personal', labelBn: 'পার্সোনাল' },
  { id: 'MERCHANT', label: 'Merchant', labelBn: 'মার্চেন্ট' },
  { id: 'AGENT', label: 'Agent', labelBn: 'এজেন্ট' },
];

@Component({
  selector: 'app-admin-payment-gateways-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeAllModals()',
  },
  template: `
    <div class="space-y-6">
      @if (saas.activeTenant(); as tenant) {
        <!-- Page Header -->
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="min-w-0">
            <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {{ i18n.bi('Payment Gateways', 'পেমেন্ট গেটওয়ে') }}
            </h1>
            <p class="mt-1 text-xs text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Manage checkout payment methods, merchant API credentials, Self MFS accounts, and COD rules.', 'চেকআউট পেমেন্ট মেথড, মার্চেন্ট API ক্রেডেনশিয়াল, সেল্ফ MFS অ্যাকাউন্ট এবং COD নিয়মাবলী পরিচালনা করুন।') }}
            </p>
          </div>

          <button
            type="button"
            appBtnBubbles
            [disabled]="saving() || !isDirty()"
            (click)="saveAllChanges()"
            class="inline-flex items-center gap-2 rounded-xl bg-[#f37700] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#dc6b00] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">{{ saving() ? 'hourglass_top' : 'save' }}</mat-icon>
            <span>{{ saving() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Changes', 'পরিবর্তন সংরক্ষণ করুন') }}</span>
          </button>
        </div>

        <!-- 8 Payment Gateway Cards Grid (Balanced 2x4 Desktop Layout) -->
        <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <!-- 1. COD -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.05] text-slate-800 dark:text-white">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">payments</mat-icon>
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="codEnabled()"
                  (click)="toggleCod()"
                  [class]="toggleTrackClass(codEnabled(), false)"
                >
                  <span [class]="toggleKnobClass(codEnabled())"></span>
                </button>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">COD</h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Cash on Delivery · on by default', 'ক্যাশ অন ডেলিভারি · ডিফল্ট চালু') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="codEnabled() ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="codEnabled() ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-neutral-400'">
                  {{ codEnabled() ? i18n.bi('Active', 'সক্রিয়') : i18n.bi('Disabled', 'বন্ধ') }}
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3 text-[11px] text-slate-400 dark:text-neutral-500">
              {{ i18n.bi('Rules configured below', 'নিচে জোন রুলস সেট করুন') }}
            </div>
          </article>

          <!-- 2. AamarPay -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="inline-flex h-9 items-center rounded-xl border border-teal-200/80 dark:border-teal-500/30 bg-teal-50/70 dark:bg-teal-500/10 px-2.5 text-[11px] font-extrabold tracking-tight text-teal-700 dark:text-teal-300">
                  aamarPay
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="aamarpayEnabled()"
                  [disabled]="!canToggleGateway('aamarpay')"
                  (click)="toggleGateway('aamarpay')"
                  [class]="toggleTrackClass(aamarpayEnabled(), !canToggleGateway('aamarpay'))"
                >
                  <span [class]="toggleKnobClass(aamarpayEnabled())"></span>
                </button>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">AamarPay</h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Cards & mobile banking', 'কার্ড ও মোবাইল ব্যাংকিং') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="!hasGatewayFeature() ? 'bg-amber-400' : isGatewayConfigured('aamarpay') ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="gatewayStatusTextClass('aamarpay')">
                  {{ gatewayStatusLabel('aamarpay') }}
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3">
              @if (hasGatewayFeature()) {
                <button
                  type="button"
                  (click)="openGatewayModal('aamarpay')"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:text-[#f37700] dark:hover:text-orange-400 transition-colors"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">tune</mat-icon>
                  <span>{{ i18n.bi('Configure', 'কনফিগার') }}</span>
                </button>
              } @else {
                <a
                  routerLink="/admin/billing"
                  class="inline-flex items-center gap-1 text-xs font-semibold text-[#f37700] hover:underline"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Upgrade plan', 'প্যাকেজ আপগ্রেড') }}</span>
                </a>
              }
            </div>
          </article>

          <!-- 3. bKash -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="inline-flex h-9 items-center rounded-xl border border-pink-200/80 dark:border-pink-500/30 bg-pink-50/70 dark:bg-pink-500/10 px-2.5 text-[11px] font-extrabold tracking-tight text-[#E2136E] dark:text-pink-400">
                  bKash
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="bkashEnabled()"
                  [disabled]="!canToggleGateway('bkash')"
                  (click)="toggleGateway('bkash')"
                  [class]="toggleTrackClass(bkashEnabled(), !canToggleGateway('bkash'))"
                >
                  <span [class]="toggleKnobClass(bkashEnabled())"></span>
                </button>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">bKash</h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Merchant API', 'মার্চেন্ট API') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="!hasGatewayFeature() ? 'bg-amber-400' : isGatewayConfigured('bkash') ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="gatewayStatusTextClass('bkash')">
                  {{ gatewayStatusLabel('bkash') }}
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3">
              @if (hasGatewayFeature()) {
                <button
                  type="button"
                  (click)="openGatewayModal('bkash')"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:text-[#f37700] dark:hover:text-orange-400 transition-colors"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">tune</mat-icon>
                  <span>{{ i18n.bi('Configure', 'কনফিগার') }}</span>
                </button>
              } @else {
                <a
                  routerLink="/admin/billing"
                  class="inline-flex items-center gap-1 text-xs font-semibold text-[#f37700] hover:underline"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Upgrade plan', 'প্যাকেজ আপগ্রেড') }}</span>
                </a>
              }
            </div>
          </article>

          <!-- 4. Nagad Merchant API -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="inline-flex h-9 items-center rounded-xl border border-orange-200/80 dark:border-orange-500/30 bg-orange-50/80 dark:bg-orange-500/10 px-2.5 text-[11px] font-extrabold tracking-tight text-[#ED1C24] dark:text-orange-400">
                  Nagad
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="nagadEnabled()"
                  [disabled]="!canToggleGateway('nagad')"
                  (click)="toggleGateway('nagad')"
                  [class]="toggleTrackClass(nagadEnabled(), !canToggleGateway('nagad'))"
                >
                  <span [class]="toggleKnobClass(nagadEnabled())"></span>
                </button>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">Nagad</h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Merchant API', 'মার্চেন্ট API') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="!hasGatewayFeature() ? 'bg-amber-400' : isGatewayConfigured('nagad') ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="gatewayStatusTextClass('nagad')">
                  {{ gatewayStatusLabel('nagad') }}
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3">
              @if (hasGatewayFeature()) {
                <button
                  type="button"
                  (click)="openGatewayModal('nagad')"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:text-[#f37700] dark:hover:text-orange-400 transition-colors"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">tune</mat-icon>
                  <span>{{ i18n.bi('Configure', 'কনফিগার') }}</span>
                </button>
              } @else {
                <a
                  routerLink="/admin/billing"
                  class="inline-flex items-center gap-1 text-xs font-semibold text-[#f37700] hover:underline"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Upgrade plan', 'প্যাকেজ আপগ্রেড') }}</span>
                </a>
              }
            </div>
          </article>

          <!-- 5. SSLCommerz -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="inline-flex h-9 items-center rounded-xl border border-blue-200/80 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 px-2.5 text-[11px] font-extrabold tracking-tight text-blue-800 dark:text-blue-300">
                  SSLCommerz
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="sslcommerzEnabled()"
                  [disabled]="!canToggleGateway('sslcommerz')"
                  (click)="toggleGateway('sslcommerz')"
                  [class]="toggleTrackClass(sslcommerzEnabled(), !canToggleGateway('sslcommerz'))"
                >
                  <span [class]="toggleKnobClass(sslcommerzEnabled())"></span>
                </button>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">SSLCommerz</h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Cards & internet banking', 'কার্ড ও ইন্টারনেট ব্যাংকিং') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="!hasGatewayFeature() ? 'bg-amber-400' : isGatewayConfigured('sslcommerz') ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="gatewayStatusTextClass('sslcommerz')">
                  {{ gatewayStatusLabel('sslcommerz') }}
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3">
              @if (hasGatewayFeature()) {
                <button
                  type="button"
                  (click)="openGatewayModal('sslcommerz')"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:text-[#f37700] dark:hover:text-orange-400 transition-colors"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">tune</mat-icon>
                  <span>{{ i18n.bi('Configure', 'কনফিগার') }}</span>
                </button>
              } @else {
                <a
                  routerLink="/admin/billing"
                  class="inline-flex items-center gap-1 text-xs font-semibold text-[#f37700] hover:underline"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Upgrade plan', 'প্যাকেজ আপগ্রেড') }}</span>
                </a>
              }
            </div>
          </article>

          <!-- 6. Bangla QR (Bangladesh Bank NPSB Interoperable QR) -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="inline-flex h-9 items-center gap-1 rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10 px-2.5 text-[11px] font-extrabold tracking-tight text-emerald-700 dark:text-emerald-300">
                  <mat-icon class="!text-[15px] !w-4 !h-4">qr_code_2</mat-icon>
                  <span>Bangla QR</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="banglaQrEnabled()"
                  [disabled]="!isBanglaQrConfigured()"
                  (click)="toggleBanglaQr()"
                  [class]="toggleTrackClass(banglaQrEnabled(), !isBanglaQrConfigured())"
                >
                  <span [class]="toggleKnobClass(banglaQrEnabled())"></span>
                </button>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">Bangla QR</h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('45+ BD Banks & MFS (NPSB)', '৪৫+ ব্যাংক ও MFS ইন্টারঅপারেবল QR') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="isBanglaQrConfigured() ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="isBanglaQrConfigured() ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-neutral-400'">
                  {{ banglaQrStatusLabel() }}
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3">
              <button
                type="button"
                (click)="openBanglaQrModal()"
                class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:text-[#f37700] dark:hover:text-orange-400 transition-colors"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">tune</mat-icon>
                <span>{{ i18n.bi('Configure QR', 'QR কনফিগার') }}</span>
              </button>
            </div>
          </article>

          <!-- 7. Self MFS -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.05] text-slate-800 dark:text-white">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">smartphone</mat-icon>
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="selfMfsEnabled()"
                  [disabled]="activeSelfMfsCount() === 0"
                  (click)="toggleSelfMfs()"
                  [class]="toggleTrackClass(selfMfsEnabled(), activeSelfMfsCount() === 0)"
                >
                  <span [class]="toggleKnobClass(selfMfsEnabled())"></span>
                </button>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">Self MFS</h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Direct MFS accounts', 'সরাসরি পার্সোনাল/মার্চেন্ট MFS') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="activeSelfMfsCount() > 0 ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="activeSelfMfsCount() > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-neutral-400'">
                  @if (activeSelfMfsCount() > 0) {
                    {{ activeSelfMfsCount() }} {{ i18n.bi(activeSelfMfsCount() === 1 ? 'account' : 'accounts', 'টি অ্যাকাউন্ট') }}
                  } @else {
                    {{ i18n.bi('No accounts', 'অ্যাকাউন্ট নেই') }}
                  }
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3">
              <button
                type="button"
                (click)="openSelfMfsModal()"
                class="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-white hover:text-[#f37700] dark:hover:text-orange-400 transition-colors"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
                <span>{{ i18n.bi('Add', 'যোগ করুন') }}</span>
              </button>
            </div>
          </article>

          <!-- 8. Custom Gateways -->
          <article class="flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-4 shadow-sm transition-colors">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="inline-flex h-9 items-center gap-1 rounded-xl border border-violet-200/80 dark:border-violet-500/30 bg-violet-50/70 dark:bg-violet-500/10 px-2.5 text-[11px] font-extrabold tracking-tight text-violet-700 dark:text-violet-300">
                  <mat-icon class="!text-[15px] !w-4 !h-4">extension</mat-icon>
                  <span>Custom</span>
                </div>
                <span class="rounded-full bg-slate-100 dark:bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-neutral-300">
                  {{ activeCustomGatewayCount() }}/{{ customGateways().length }}
                </span>
              </div>

              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Custom Gateways', 'কাস্টম গেটওয়ে') }}
                </h2>
                <p class="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('UddoktaPay, ShurjoPay, Bank', 'উদ্যোক্তাপেই, সূর্যপেই বা ব্যাংক') }}
                </p>
              </div>

              <div class="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  class="h-2 w-2 rounded-full"
                  [class]="activeCustomGatewayCount() > 0 ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'"
                ></span>
                <span [class]="activeCustomGatewayCount() > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-neutral-400'">
                  @if (activeCustomGatewayCount() > 0) {
                    {{ activeCustomGatewayCount() }} {{ i18n.bi('active at checkout', 'টি চেকআউটে চালু') }}
                  } @else {
                    {{ i18n.bi('No gateways added', 'কোনো গেটওয়ে নেই') }}
                  }
                </span>
              </div>
            </div>

            <div class="mt-4 border-t border-slate-100 dark:border-white/10 pt-3">
              <button
                type="button"
                (click)="openCustomGatewayModal()"
                class="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-white hover:text-[#f37700] dark:hover:text-orange-400 transition-colors"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
                <span>{{ i18n.bi('Add Gateway', 'গেটওয়ে যোগ') }}</span>
              </button>
            </div>
          </article>
        </section>

        <!-- Bottom 2-Column Workspace -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- LEFT COLUMN (8 cols): Cash on Delivery Rules -->
          <div class="lg:col-span-8 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-5 sm:p-6 shadow-sm space-y-5">
            <div>
              <h2 class="text-base font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Cash on Delivery rules', 'ক্যাশ অন ডেলিভারি নিয়মাবলী') }}
              </h2>
              <p class="mt-1 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('How customers pay in each zone — not what delivery costs. Set the delivery fee in', 'প্রতিটি জোনে কাস্টমার কীভাবে পেমেন্ট করবে তা নির্ধারণ করুন। ডেলিভারি চার্জ সেট করুন') }}
                <a
                  routerLink="/admin/settings/all-settings"
                  class="font-semibold text-[#f37700] hover:underline"
                >
                  {{ i18n.bi('Shop settings', 'ম্যানেজ শপে') }}</a>.
              </p>
            </div>

            <!-- Smart Validation Banner when no online method is active -->
            @if (!hasAnyOnlineMethod()) {
              <div class="rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                <span class="font-bold text-[#c25900] dark:text-amber-300">
                  {{ i18n.bi('Needs an online method to collect it.', 'অগ্রিম বা প্রিপেইড নিতে অনলাইন মেথড চালু থাকা প্রয়োজন।') }}
                </span>
                {{ i18n.bi('Enable a payment gateway or Self MFS above — the advance is paid online before delivery.', 'উপর থেকে যেকোনো পেমেন্ট গেটওয়ে অথবা সেল্ফ MFS চালু করুন — ডেলিভারির আগে অগ্রিম টাকা অনলাইনে নেওয়া হবে।') }}
              </div>
            }

            <!-- Package Lock Hint for Advance Payment -->
            @if (!hasAdvanceFeature()) {
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-4 py-2.5 text-xs">
                <div class="flex items-center gap-2 text-slate-600 dark:text-neutral-300">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">lock</mat-icon>
                  <span>{{ i18n.bi('Advance required & Prepaid only zone policies require the Advance Payment feature.', 'অগ্রিম চার্জ ও প্রিপেইড-অনলি জোন রুল ব্যবহার করতে Advance Payment ফিচার আনলক প্রয়োজন।') }}</span>
                </div>
                <a routerLink="/admin/billing" class="font-semibold text-[#f37700] hover:underline whitespace-nowrap">
                  {{ i18n.bi('Upgrade plan ↗', 'আপগ্রেড করুন ↗') }}
                </a>
              </div>
            }

            <!-- Zone Rules Header -->
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p class="text-xs font-medium text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Pick what each delivery area gets.', 'প্রতিটি ডেলিভারি এরিয়ার জন্য পেমেন্ট পলিসি বাছাই করুন।') }}
              </p>
              <a
                routerLink="/admin/settings/all-settings"
                class="inline-flex items-center gap-1 text-xs font-semibold text-[#f37700] hover:underline"
              >
                <span>{{ i18n.bi('Manage zones', 'জোন ম্যানেজ করুন') }}</span>
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">open_in_new</mat-icon>
              </a>
            </div>

            <!-- Dynamic Zone Rules List -->
            <div class="space-y-3">
              @for (zone of deliveryZones(); track zone.zoneId) {
                @let rule = getZoneRule(zone.zoneId);
                @let limitOpen = isLimitExpanded(zone.zoneId);
                <div class="rounded-xl border border-slate-200/90 dark:border-white/10 bg-slate-50/40 dark:bg-white/[0.02] overflow-hidden">
                  <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div class="flex flex-wrap items-baseline gap-2 min-w-0">
                      <span class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {{ i18n.bi(zone.label, zone.labelBn) }}
                      </span>
                      <span class="text-xs font-medium text-slate-500 dark:text-neutral-400 tabular-nums">
                        {{ currencySymbol() }}{{ zone.charge | number }} {{ i18n.bi('delivery', 'ডেলিভারি') }}
                      </span>
                    </div>

                    <!-- 3-Way Segmented Policy Selector -->
                    <div class="inline-flex flex-wrap items-center rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1117] p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        (click)="setZonePolicy(zone.zoneId, 'NO_ADVANCE')"
                        class="rounded-lg px-2.5 py-1.5 transition-all"
                        [class]="
                          rule.policy === 'NO_ADVANCE'
                            ? 'bg-[#f37700] text-white shadow-xs'
                            : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
                        "
                      >
                        {{ i18n.bi('No advance', 'অগ্রিম নেই') }}
                      </button>

                      <button
                        type="button"
                        [disabled]="!canUseAdvancePolicies()"
                        (click)="setZonePolicy(zone.zoneId, 'ADVANCE_REQUIRED')"
                        class="rounded-lg px-2.5 py-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        [class]="
                          rule.policy === 'ADVANCE_REQUIRED'
                            ? 'bg-[#f37700] text-white shadow-xs'
                            : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
                        "
                      >
                        {{ i18n.bi('Advance required', 'অগ্রিম প্রযোজ্য') }}
                      </button>

                      <button
                        type="button"
                        [disabled]="!canUseAdvancePolicies()"
                        (click)="setZonePolicy(zone.zoneId, 'PREPAID_ONLY')"
                        class="rounded-lg px-2.5 py-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        [class]="
                          rule.policy === 'PREPAID_ONLY'
                            ? 'bg-[#f37700] text-white shadow-xs'
                            : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
                        "
                      >
                        {{ i18n.bi('Prepaid only', 'শুধু প্রিপেইড') }}
                      </button>
                    </div>
                  </div>

                  <!-- Order Value Limit Row -->
                  <div class="border-t border-slate-200/70 dark:border-white/10 px-4 py-2.5">
                    @if (!limitOpen) {
                      <button
                        type="button"
                        (click)="expandZoneLimit(zone.zoneId)"
                        class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">add</mat-icon>
                        <span>{{ i18n.bi('Limit by order value', 'অর্ডার মূল্যের সীমা নির্ধারণ করুন') }}</span>
                      </button>
                    } @else {
                      <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-[11px] font-medium text-slate-600 dark:text-neutral-300">
                            {{ i18n.bi('Only on orders', 'শুধু অর্ডার মূল্যে') }}
                          </span>
                          <div class="relative w-28">
                            <input
                              type="number"
                              min="0"
                              [value]="rule.minOrderValue ?? ''"
                              (input)="updateZoneLimit(zone.zoneId, 'minOrderValue', $any($event.target).value)"
                              [placeholder]="i18n.bi('Min', 'সর্বনিম্ন')"
                              class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0f1117] px-2.5 py-1.5 pr-6 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                            />
                            <span class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">{{ currencySymbol() }}</span>
                          </div>
                          <span class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('to', 'থেকে') }}</span>
                          <div class="relative w-28">
                            <input
                              type="number"
                              min="0"
                              [value]="rule.maxOrderValue ?? ''"
                              (input)="updateZoneLimit(zone.zoneId, 'maxOrderValue', $any($event.target).value)"
                              [placeholder]="i18n.bi('Max', 'সর্বোচ্চ')"
                              class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0f1117] px-2.5 py-1.5 pr-6 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                            />
                            <span class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">{{ currencySymbol() }}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          (click)="removeZoneLimit(zone.zoneId)"
                          class="text-[11px] font-semibold text-slate-500 hover:text-rose-600 dark:text-neutral-400 dark:hover:text-rose-400 transition-colors"
                        >
                          {{ i18n.bi('Remove', 'মুছুন') }}
                        </button>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>

            <!-- Fraud Shield High-Risk Advance Toggle -->
            <div class="border-t border-slate-100 dark:border-white/10 pt-4">
              <div class="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-3">
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">shield</mat-icon>
                    <p class="text-xs font-bold text-slate-900 dark:text-white">
                      {{ i18n.bi('High-risk phone advance protection', 'হাই-রিস্ক নম্বরে অগ্রিম ডেলিভারি সুরক্ষা') }}
                    </p>
                  </div>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Automatically require advance delivery charge on COD orders flagged as high-risk by Fraud Shield.', 'ফ্রড শিল্ডে হাই-রিস্ক শনাক্ত হলে COD অর্ডারে স্বয়ংক্রিয়ভাবে অগ্রিম ডেলিভারি চার্জ প্রযোজ্য হবে।') }}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="advanceHighRisk()"
                  [disabled]="!canUseAdvancePolicies()"
                  (click)="toggleAdvanceHighRisk()"
                  [class]="toggleTrackClass(advanceHighRisk(), !canUseAdvancePolicies())"
                >
                  <span [class]="toggleKnobClass(advanceHighRisk())"></span>
                </button>
              </div>
            </div>
          </div>

          <!-- RIGHT COLUMN (4 cols): Payment Note + Self MFS Accounts -->
          <div class="lg:col-span-4 space-y-5">
            <!-- Payment Note Card -->
            <div class="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-5 sm:p-6 shadow-sm space-y-3">
              <div>
                <h2 class="text-base font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Payment Note', 'পেমেন্ট নোট') }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Shown at checkout', 'চেকআউট পেজে কাস্টমারদের দেখানো হবে') }}
                </p>
              </div>

              <textarea
                rows="4"
                maxlength="255"
                [value]="paymentNote()"
                (input)="onPaymentNoteInput($any($event.target).value)"
                [placeholder]="i18n.bi('Custom message... e.g., Send delivery charge to confirm outside Dhaka orders.', 'কাস্টম বার্তা... যেমন: ঢাকার বাইরের অর্ডার কনফার্ম করতে ডেলিভারি চার্জ অগ্রিম পাঠান।')"
                class="w-full resize-none rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/50 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 focus:border-[#f37700] focus:outline-none"
              ></textarea>

              <div class="flex items-center justify-end text-[11px] font-mono tabular-nums text-slate-400 dark:text-neutral-500">
                {{ paymentNote().length }}/255
              </div>
            </div>

            <!-- Custom Payment Gateways Manager Card -->
            <div class="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-5 shadow-sm space-y-3.5">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('Custom Payment Gateways', 'কাস্টম পেমেন্ট গেটওয়েসমূহ') }}
                  </h2>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Add UddoktaPay, ShurjoPay, PayStation, Bank Transfer or any custom gateway.', 'উদ্যোক্তাপেই, সূর্যপেই, পে-স্টেশন বা কাস্টম ব্যাংক/QR গেটওয়ে যোগ করুন।') }}
                  </p>
                </div>
                <button
                  type="button"
                  (click)="openCustomGatewayModal()"
                  class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white hover:border-[#f37700] hover:text-[#f37700] transition-colors shrink-0"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
                  <span>{{ i18n.bi('Add', 'যোগ করুন') }}</span>
                </button>
              </div>

              @if (customGateways().length === 0) {
                <div class="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-4 text-center space-y-2">
                  <p class="text-xs text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('No custom gateways configured yet.', 'এখনো কোনো কাস্টম গেটওয়ে যোগ করা হয়নি।') }}
                  </p>
                  <button
                    type="button"
                    (click)="openCustomGatewayModal()"
                    class="inline-flex items-center gap-1 text-xs font-semibold text-[#f37700] hover:underline"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">add_circle_outline</mat-icon>
                    <span>{{ i18n.bi('Add UddoktaPay, ShurjoPay or Bank', 'গেটওয়ে যুক্ত করুন') }}</span>
                  </button>
                </div>
              } @else {
                <div class="space-y-2.5">
                  @for (cg of customGateways(); track cg.id) {
                    <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] p-3 space-y-2">
                      <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <div
                            class="flex h-9 min-w-[2.25rem] px-1.5 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold text-white"
                            [style.background-color]="cg.brandColor || '#2563EB'"
                          >
                            {{ (cg.badgeText || cg.name).slice(0, 6) }}
                          </div>
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5 flex-wrap">
                              <span class="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {{ cg.name }}
                              </span>
                              <span class="rounded bg-slate-200/70 dark:bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:text-neutral-300">
                                {{ cg.gatewayType === 'API' ? (cg.environment === 'PRODUCTION' ? 'API Live' : 'API Sandbox') : 'Manual/Bank' }}
                              </span>
                            </div>
                            <p class="text-[11px] font-mono text-slate-500 dark:text-neutral-400 truncate">
                              {{ cg.gatewayType === 'API' ? (cg.apiBaseUrl || 'API endpoint configured') : (cg.accountNumber || 'Custom instructions') }}
                            </p>
                          </div>
                        </div>

                        <div class="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            (click)="openCustomGatewayModal(cg)"
                            [attr.aria-label]="i18n.bi('Edit custom gateway', 'কাস্টম গেটওয়ে এডিট')"
                            class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-neutral-400 dark:hover:bg-white/10 transition-colors"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">edit</mat-icon>
                          </button>
                          <button
                            type="button"
                            (click)="deleteCustomGateway(cg.id)"
                            [attr.aria-label]="i18n.bi('Delete custom gateway', 'কাস্টম গেটওয়ে মুছুন')"
                            class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-neutral-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 transition-colors"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">delete_outline</mat-icon>
                          </button>
                        </div>
                      </div>

                      <div class="flex items-center justify-between gap-2 border-t border-slate-200/60 dark:border-white/10 pt-2 text-[11px]">
                        <span [class]="cg.enabled ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500'">
                          {{ cg.enabled ? i18n.bi('Active at checkout', 'চেকআউটে চালু') : i18n.bi('Paused', 'বিরত') }}
                        </span>
                        <button
                          type="button"
                          (click)="toggleCustomGatewayEnabled(cg.id)"
                          [disabled]="cg.gatewayType === 'API' && !hasGatewayFeature()"
                          class="font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#f37700] dark:hover:text-orange-400 disabled:opacity-45"
                        >
                          {{ cg.enabled ? i18n.bi('Pause', 'বন্ধ করুন') : i18n.bi('Enable', 'চালু করুন') }}
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Self MFS Accounts Manager Card -->
            <div class="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#171923] p-5 shadow-sm space-y-3.5">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('Self MFS Accounts', 'সেল্ফ MFS অ্যাকাউন্টসমূহ') }}
                  </h2>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Direct bKash, Nagad, Rocket & Upay numbers shown at checkout.', 'চেকআউটে দেখানোর জন্য সরাসরি বিকাশ, নগদ, রকেট ও উপায় নম্বর।') }}
                  </p>
                </div>
                <button
                  type="button"
                  (click)="openSelfMfsModal()"
                  class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white hover:border-[#f37700] hover:text-[#f37700] transition-colors shrink-0"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
                  <span>{{ i18n.bi('Add', 'যোগ করুন') }}</span>
                </button>
              </div>

              @if (selfMfsAccounts().length === 0) {
                <div class="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-4 text-center space-y-2">
                  <p class="text-xs text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('No direct MFS accounts added yet.', 'এখনো কোনো সেল্ফ MFS অ্যাকাউন্ট যোগ করা হয়নি।') }}
                  </p>
                  <button
                    type="button"
                    (click)="openSelfMfsModal()"
                    class="inline-flex items-center gap-1 text-xs font-semibold text-[#f37700] hover:underline"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">add_circle_outline</mat-icon>
                    <span>{{ i18n.bi('Add your first MFS account', 'প্রথম MFS অ্যাকাউন্ট যোগ করুন') }}</span>
                  </button>
                </div>
              } @else {
                <div class="space-y-2.5">
                  @for (acc of selfMfsAccounts(); track acc.id) {
                    <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] p-3 space-y-2">
                      <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                          @if (acc.qrCodeUrl) {
                            <img
                              [src]="acc.qrCodeUrl"
                              [alt]="acc.displayName || acc.provider"
                              class="h-9 w-9 shrink-0 rounded-lg border border-slate-200 dark:border-white/15 object-cover bg-white"
                              referrerpolicy="no-referrer"
                            />
                          } @else {
                            <div
                              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold text-white"
                              [style.background-color]="mfsProviderColor(acc.provider)"
                            >
                              {{ mfsProviderLabel(acc.provider).slice(0, 3).toUpperCase() }}
                            </div>
                          }
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5 flex-wrap">
                              <span class="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {{ acc.displayName || (mfsProviderLabel(acc.provider) + ' ' + acc.accountType) }}
                              </span>
                              @if (acc.isDefault) {
                                <span class="text-[10px] font-bold text-[#f37700]">· {{ i18n.bi('Default', 'ডিফল্ট') }}</span>
                              }
                            </div>
                            <p class="text-[11px] font-mono text-slate-600 dark:text-neutral-300">
                              {{ acc.mobileNumber }}
                              <span class="font-sans text-slate-400">· {{ mfsProviderLabel(acc.provider) }} {{ acc.accountType }}</span>
                            </p>
                          </div>
                        </div>

                        <div class="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            (click)="openSelfMfsModal(acc)"
                            [attr.aria-label]="i18n.bi('Edit account', 'অ্যাকাউন্ট এডিট করুন')"
                            class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-neutral-400 dark:hover:bg-white/10 transition-colors"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">edit</mat-icon>
                          </button>
                          <button
                            type="button"
                            (click)="deleteSelfMfsAccount(acc.id)"
                            [attr.aria-label]="i18n.bi('Delete account', 'অ্যাকাউন্ট মুছুন')"
                            class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-neutral-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 transition-colors"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">delete_outline</mat-icon>
                          </button>
                        </div>
                      </div>

                      <div class="flex items-center justify-between gap-2 border-t border-slate-200/60 dark:border-white/10 pt-2 text-[11px]">
                        <span [class]="acc.enabled ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500'">
                          {{ acc.enabled ? i18n.bi('Enabled at checkout', 'চেকআউটে চালু') : i18n.bi('Paused', 'বিরত') }}
                        </span>
                        <button
                          type="button"
                          (click)="toggleSelfMfsAccountEnabled(acc.id)"
                          class="font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#f37700] dark:hover:text-orange-400"
                        >
                          {{ acc.enabled ? i18n.bi('Pause', 'বন্ধ করুন') : i18n.bi('Enable', 'চালু করুন') }}
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </section>
      }
    </div>

    <!-- ==================== MODAL 1: MERCHANT GATEWAY CREDENTIALS ==================== -->
    @if (activeGatewayModal(); as gwKind) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          aria-label="Close modal"
          (click)="closeAllModals()"
          class="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        ></button>
        <div
          class="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171923] p-6 shadow-2xl space-y-5"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div
                class="inline-flex h-10 items-center rounded-xl border px-3 text-xs font-extrabold"
                [class]="gatewayModalBadgeClass(gwKind)"
              >
                {{ gatewayModalDisplayName(gwKind) }}
              </div>
              <div>
                <h3 class="text-base font-bold text-slate-950 dark:text-white">
                  {{ gatewayModalDisplayName(gwKind) }} {{ i18n.bi('Credentials', 'ক্রেডেনশিয়াল') }}
                </h3>
                <p class="text-xs text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Configure your merchant account — secrets stay encrypted server-side.', 'আপনার মার্চেন্ট অ্যাকাউন্ট কনফিগার করুন — গোপন কী নিরাপদভাবে সংরক্ষিত থাকবে।') }}
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="closeAllModals()"
              aria-label="Close"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <form [formGroup]="gatewayForm" (ngSubmit)="saveGatewayCredentials()" class="space-y-4">
            <!-- Environment -->
            <div>
              <label for="gw-env" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">
                {{ i18n.bi('Environment', 'এনভায়রনমেন্ট') }}
              </label>
              <select
                id="gw-env"
                formControlName="environment"
                class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
              >
                <option value="SANDBOX">{{ i18n.bi('Sandbox (Test)', 'স্যান্ডবক্স (টেস্ট)') }}</option>
                <option value="PRODUCTION">{{ i18n.bi('Production (Live)', 'প্রোডাকশন (লাইভ)') }}</option>
              </select>
            </div>

            @if (gwKind === 'aamarpay') {
              <div>
                <label for="ap-store" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Store ID</label>
                <input
                  id="ap-store"
                  type="text"
                  formControlName="aamarpayStoreId"
                  placeholder="aamarpaytest"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
              <div>
                <label for="ap-sig" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Signature / Store Password</label>
                <input
                  id="ap-sig"
                  type="password"
                  formControlName="aamarpaySignatureKey"
                  placeholder="••••••••••••••••"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
            }

            @if (gwKind === 'bkash') {
              <div>
                <label for="bk-key" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">App Key</label>
                <input
                  id="bk-key"
                  type="text"
                  formControlName="bkashAppKey"
                  placeholder="bKash App Key"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
              <div>
                <label for="bk-sec" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">App Secret</label>
                <input
                  id="bk-sec"
                  type="password"
                  formControlName="bkashAppSecret"
                  placeholder="••••••••••••••••"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label for="bk-user" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Merchant Username</label>
                  <input
                    id="bk-user"
                    type="text"
                    formControlName="bkashUsername"
                    placeholder="Merchant username"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="bk-pass" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Merchant Password</label>
                  <input
                    id="bk-pass"
                    type="password"
                    formControlName="bkashPassword"
                    placeholder="••••••••••••••••"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                  />
                </div>
              </div>
            }

            @if (gwKind === 'nagad') {
              <div>
                <label for="ng-mid" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Merchant ID</label>
                <input
                  id="ng-mid"
                  type="text"
                  formControlName="nagadMerchantId"
                  placeholder="683002007104225"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
              <div>
                <label for="ng-pub" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">PG Public Key</label>
                <textarea
                  id="ng-pub"
                  rows="2"
                  formControlName="nagadPublicKey"
                  placeholder="Nagad Public Key"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                ></textarea>
              </div>
              <div>
                <label for="ng-priv" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Merchant Private Key</label>
                <textarea
                  id="ng-priv"
                  rows="2"
                  formControlName="nagadPrivateKey"
                  placeholder="Nagad Merchant Private Key"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                ></textarea>
              </div>
            }

            @if (gwKind === 'sslcommerz') {
              <div>
                <label for="ssl-id" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Store ID</label>
                <input
                  id="ssl-id"
                  type="text"
                  formControlName="sslcommerzStoreId"
                  placeholder="your_store_id"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
              <div>
                <label for="ssl-pass" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">Store Password</label>
                <input
                  id="ssl-pass"
                  type="password"
                  formControlName="sslcommerzStorePassword"
                  placeholder="••••••••••••••••"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
            }

            <div class="flex items-center justify-between gap-2 pt-2">
              @if (isGatewayConfigured(gwKind)) {
                <button
                  type="button"
                  [disabled]="modalBusy()"
                  (click)="disconnectGateway(gwKind)"
                  class="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  {{ i18n.bi('Disconnect', 'সংযোগ বিচ্ছিন্ন') }}
                </button>
              } @else {
                <span></span>
              }

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="closeAllModals()"
                  class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
                >
                  {{ i18n.bi('Cancel', 'বাতিল') }}
                </button>
                <button
                  type="submit"
                  [disabled]="modalBusy()"
                  class="rounded-xl bg-[#f37700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#dc6b00] disabled:opacity-50"
                >
                  {{ modalBusy() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save', 'সংরক্ষণ') }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- ==================== MODAL 2: ADD / EDIT SELF MFS ACCOUNT ==================== -->
    @if (selfMfsModalOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          aria-label="Close modal"
          (click)="closeAllModals()"
          class="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        ></button>
        <div
          class="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171923] p-6 shadow-2xl space-y-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="text-base font-bold text-slate-950 dark:text-white">
                {{ editingMfsId() ? i18n.bi('Edit Self MFS Account', 'সেল্ফ MFS অ্যাকাউন্ট এডিট করুন') : i18n.bi('Add Self MFS Account', 'নতুন সেল্ফ MFS অ্যাকাউন্ট যোগ করুন') }}
              </h3>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Customers send money directly to this account and submit their Transaction ID at checkout.', 'কাস্টমাররা সরাসরি এই অ্যাকাউন্টে টাকা পাঠিয়ে চেকআউটে ট্রানজেকশন আইডি দেবে।') }}
              </p>
            </div>
            <button
              type="button"
              (click)="closeAllModals()"
              aria-label="Close"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <form [formGroup]="mfsForm" (ngSubmit)="saveSelfMfsAccount()" class="space-y-3.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="mfs-provider" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('MFS Provider', 'MFS প্রোভাইডার') }} <span class="text-rose-500">*</span>
                </label>
                <select
                  id="mfs-provider"
                  formControlName="provider"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                >
                  @for (p of mfsProviders; track p.id) {
                    <option [value]="p.id">{{ p.label }}</option>
                  }
                </select>
              </div>

              <div>
                <label for="mfs-type" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('Account Type', 'অ্যাকাউন্টের ধরন') }} <span class="text-rose-500">*</span>
                </label>
                <select
                  id="mfs-type"
                  formControlName="accountType"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                >
                  @for (t of mfsAccountTypes; track t.id) {
                    <option [value]="t.id">{{ i18n.bi(t.label, t.labelBn) }}</option>
                  }
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="mfs-holder" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('Account Holder Name', 'অ্যাকাউন্টধারীর নাম') }}
                </label>
                <input
                  id="mfs-holder"
                  type="text"
                  formControlName="holderName"
                  [placeholder]="i18n.bi('Account holder name', 'অ্যাকাউন্টধারীর নাম')"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>

              <div>
                <label for="mfs-mobile" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('Mobile Number', 'মোবাইল নম্বর') }} <span class="text-rose-500">*</span>
                </label>
                <input
                  id="mfs-mobile"
                  type="tel"
                  formControlName="mobileNumber"
                  placeholder="01XXXXXXXXX"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label for="mfs-display" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                {{ i18n.bi('Display Name (Optional)', 'ডিসপ্লে নাম (ঐচ্ছিক)') }}
              </label>
              <input
                id="mfs-display"
                type="text"
                formControlName="displayName"
                [placeholder]="i18n.bi('e.g., Main bKash Personal', 'যেমন: মেইন বিকাশ পার্সোনাল')"
                class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
              />
            </div>

            <div>
              <label for="mfs-inst" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                {{ i18n.bi('Payment Instructions (Optional)', 'পেমেন্ট নির্দেশনা (ঐচ্ছিক)') }}
              </label>
              <textarea
                id="mfs-inst"
                rows="2"
                formControlName="instructions"
                [placeholder]="i18n.bi('e.g., Send Money via bKash app & enter TrxID below.', 'যেমন: বিকাশ অ্যাপ থেকে Send Money করে TrxID নিচে দিন।')"
                class="w-full resize-none rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
              ></textarea>
            </div>

            <!-- QR Code Upload -->
            <div>
              <span class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">
                {{ i18n.bi('QR Code Image (Optional)', 'QR কোড ছবি (ঐচ্ছিক)') }}
              </span>
              <div class="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50/50 dark:bg-white/[0.02] p-3">
                @if (mfsQrPreview()) {
                  <img
                    [src]="mfsQrPreview()"
                    alt="QR Preview"
                    class="h-14 w-14 rounded-lg border border-slate-200 dark:border-white/15 object-cover bg-white shrink-0"
                    referrerpolicy="no-referrer"
                  />
                  <div class="min-w-0 flex-1 space-y-1">
                    <p class="text-xs font-semibold text-slate-800 dark:text-white">
                      {{ i18n.bi('QR Code attached', 'QR কোড যুক্ত হয়েছে') }}
                    </p>
                    <div class="flex items-center gap-3 text-[11px]">
                      <label class="cursor-pointer font-semibold text-[#f37700] hover:underline">
                        <span>{{ i18n.bi('Replace', 'পরিবর্তন') }}</span>
                        <input type="file" accept="image/*" class="hidden" (change)="onQrFileSelected($event)" />
                      </label>
                      <button type="button" (click)="clearQrPreview()" class="font-semibold text-rose-600 dark:text-rose-400 hover:underline">
                        {{ i18n.bi('Remove', 'মুছুন') }}
                      </button>
                    </div>
                  </div>
                } @else {
                  <label class="flex flex-1 cursor-pointer items-center justify-center gap-2 py-2 text-xs font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#f37700] transition-colors">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">qr_code_scanner</mat-icon>
                    <span>{{ i18n.bi('Upload QR Code image', 'QR কোড ছবি আপলোড করুন') }}</span>
                    <input type="file" accept="image/*" class="hidden" (change)="onQrFileSelected($event)" />
                  </label>
                }
              </div>
            </div>

            <!-- Switches -->
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] px-3.5 py-2.5">
              <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 cursor-pointer">
                <input type="checkbox" formControlName="isDefault" class="h-4 w-4 rounded accent-[#f37700]" />
                <span>{{ i18n.bi('Set as default', 'ডিফল্ট হিসেবে সেট করুন') }}</span>
              </label>

              <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 cursor-pointer">
                <input type="checkbox" formControlName="enabled" class="h-4 w-4 rounded accent-[#f37700]" />
                <span>{{ i18n.bi('Enabled', 'চালু') }}</span>
              </label>
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="closeAllModals()"
                class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
              >
                {{ i18n.bi('Cancel', 'বাতিল') }}
              </button>
              <button
                type="submit"
                [disabled]="mfsForm.invalid"
                class="rounded-xl bg-[#f37700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#dc6b00] disabled:opacity-50"
              >
                {{ editingMfsId() ? i18n.bi('Update Account', 'আপডেট করুন') : i18n.bi('Add Account', 'অ্যাকাউন্ট যোগ করুন') }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- ==================== MODAL 3: BANGLA QR (STATIC EMVCo + DYNAMIC API) ==================== -->
    @if (banglaQrModalOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          aria-label="Close modal"
          (click)="closeAllModals()"
          class="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        ></button>
        <div
          class="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171923] p-6 shadow-2xl space-y-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <mat-icon class="!text-[20px] !w-5 !h-5">qr_code_2</mat-icon>
              </div>
              <div>
                <h3 class="text-base font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Bangla QR Configuration', 'বাংলা QR কনফিগারেশন') }}
                </h3>
                <p class="text-xs text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Accept interoperable payments from bKash, Nagad, Rocket, Upay & 45+ Bangladeshi banks.', 'বিকাশ, নগদ, রকেট, উপায় ও ৪৫+ ব্যাংকের অ্যাপ থেকে একটি বাংলা QR-এই পেমেন্ট গ্রহণ করুন।') }}
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="closeAllModals()"
              aria-label="Close"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <form [formGroup]="banglaQrForm" (ngSubmit)="saveBanglaQrConfig()" class="space-y-4">
            <!-- Mode Switcher -->
            <div class="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1117] p-1">
              <button
                type="button"
                (click)="setBanglaQrMode('STATIC')"
                class="rounded-lg px-3 py-2 text-xs font-bold transition-all text-center"
                [class]="banglaQrForm.controls.mode.value === 'STATIC'
                  ? 'bg-[#f37700] text-white shadow-xs'
                  : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'"
              >
                {{ i18n.bi('Static / EMVCo QR', 'স্ট্যাটিক / EMVCo QR') }}
              </button>
              <button
                type="button"
                (click)="setBanglaQrMode('DYNAMIC_API')"
                class="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all text-center"
                [class]="banglaQrForm.controls.mode.value === 'DYNAMIC_API'
                  ? 'bg-[#f37700] text-white shadow-xs'
                  : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'"
              >
                @if (!hasGatewayFeature()) {
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                }
                <span>{{ i18n.bi('Dynamic Acquirer API', 'ডাইনামিক ব্যাংক API') }}</span>
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="bqr-bank" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('Acquirer Bank / Provider', 'ব্যাংক / প্রোভাইডার') }}
                </label>
                <select
                  id="bqr-bank"
                  formControlName="acquirerBank"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                >
                  @for (bank of banglaQrBanks; track bank) {
                    <option [value]="bank">{{ bank }}</option>
                  }
                </select>
              </div>

              <div>
                <label for="bqr-merchant" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('Merchant Display Name', 'মার্চেন্টের নাম') }}
                </label>
                <input
                  id="bqr-merchant"
                  type="text"
                  formControlName="merchantName"
                  [placeholder]="saas.activeTenant()?.name || 'Your Store Name'"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>
            </div>

            @if (banglaQrForm.controls.mode.value === 'STATIC') {
              <!-- Upload QR Image -->
              <div>
                <span class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1.5">
                  {{ i18n.bi('Upload Bank Bangla QR Image (Optional if EMVCo string provided)', 'ব্যাংক বাংলা QR ছবি আপলোড করুন') }}
                </span>
                <div class="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50/50 dark:bg-white/[0.02] p-3">
                  @if (banglaQrImagePreview()) {
                    <img
                      [src]="banglaQrImagePreview()"
                      alt="Bangla QR"
                      class="h-16 w-16 rounded-lg border border-slate-200 dark:border-white/15 object-contain bg-white shrink-0"
                      referrerpolicy="no-referrer"
                    />
                    <div class="min-w-0 flex-1 space-y-1">
                      <p class="text-xs font-semibold text-slate-800 dark:text-white">
                        {{ i18n.bi('Bangla QR image ready', 'বাংলা QR ছবি যুক্ত হয়েছে') }}
                      </p>
                      <div class="flex items-center gap-3 text-[11px]">
                        <label class="cursor-pointer font-semibold text-[#f37700] hover:underline">
                          <span>{{ i18n.bi('Replace', 'পরিবর্তন') }}</span>
                          <input type="file" accept="image/*" class="hidden" (change)="onBanglaQrFileSelected($event)" />
                        </label>
                        <button type="button" (click)="banglaQrImagePreview.set('')" class="font-semibold text-rose-600 dark:text-rose-400 hover:underline">
                          {{ i18n.bi('Remove', 'মুছুন') }}
                        </button>
                      </div>
                    </div>
                  } @else {
                    <label class="flex flex-1 cursor-pointer items-center justify-center gap-2 py-2 text-xs font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#f37700] transition-colors">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">qr_code_scanner</mat-icon>
                      <span>{{ i18n.bi('Upload Bangla QR Poster / Image', 'বাংলা QR ছবি আপলোড করুন') }}</span>
                      <input type="file" accept="image/*" class="hidden" (change)="onBanglaQrFileSelected($event)" />
                    </label>
                  }
                </div>
              </div>

              <!-- EMVCo TLV String for Dynamic Order Amount QR -->
              <div class="space-y-2 rounded-xl border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/40 dark:bg-emerald-500/5 p-3.5">
                <div class="flex items-center justify-between gap-2">
                  <label for="bqr-emv" class="text-xs font-bold text-slate-900 dark:text-white">
                    {{ i18n.bi('EMVCo QR String (Optional · Enables Auto-Amount QR)', 'EMVCo QR স্ট্রিং (অটোমেটিক অর্ডার অ্যামাউন্ট QR তৈরি)') }}
                  </label>
                  @if (emvAnalysis().valid) {
                    <span class="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      EMVCo Valid ✓
                    </span>
                  }
                </div>
                <textarea
                  id="bqr-emv"
                  rows="2"
                  formControlName="emvPayload"
                  placeholder="00020101021126...5204541153030505802BD5912YOUR SHOP6005DHAKA6304XXXX"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0f1117] px-3 py-2 text-[11px] font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                ></textarea>

                <div class="flex flex-wrap items-center justify-between gap-3">
                  <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-neutral-200 cursor-pointer">
                    <input type="checkbox" formControlName="autoAmountEmv" class="h-4 w-4 rounded accent-[#f37700]" />
                    <span>{{ i18n.bi('Auto-embed exact order amount (Tag 54 + CRC16)', 'চেকআউটে অর্ডারের টাকা অটো যুক্ত হবে') }}</span>
                  </label>
                  @if (emvPreviewDataUrl()) {
                    <div class="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-[#0f1117] p-1.5">
                      <img
                        [src]="emvPreviewDataUrl()"
                        alt="Sample Dynamic EMVCo Preview"
                        class="h-10 w-10 rounded bg-white object-contain"
                        referrerpolicy="no-referrer"
                      />
                      <span class="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 pr-1">
                        {{ i18n.bi('৳500 Live Preview', '৳৫০০ টেস্ট QR') }}
                      </span>
                    </div>
                  }
                </div>
              </div>
            } @else {
              <!-- Dynamic Bank Acquirer API -->
              @if (!hasGatewayFeature()) {
                <div class="flex items-center justify-between gap-3 rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                  <div class="flex items-center gap-2">
                    <mat-icon class="!text-[17px] !w-4 !h-4 text-[#f37700]">lock</mat-icon>
                    <span>{{ i18n.bi('Dynamic Acquirer API requires Payment Gateways in your subscription plan. You can still use Static/EMVCo QR free!', 'ডাইনামিক ব্যাংক API ব্যবহার করতে প্যাকেজ আপগ্রেড প্রয়োজন। তবে স্ট্যাটিক/EMVCo QR ফ্রি ব্যবহার করতে পারবেন!') }}</span>
                  </div>
                  <a routerLink="/admin/billing" class="font-bold text-[#f37700] hover:underline whitespace-nowrap">
                    {{ i18n.bi('Upgrade', 'আপগ্রেড') }}
                  </a>
                </div>
              } @else {
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label for="bqr-env" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      {{ i18n.bi('Environment', 'এনভায়রনমেন্ট') }}
                    </label>
                    <select
                      id="bqr-env"
                      formControlName="environment"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    >
                      <option value="SANDBOX">Sandbox (NPSB Test)</option>
                      <option value="PRODUCTION">Production (Live Bank API)</option>
                    </select>
                  </div>
                  <div>
                    <label for="bqr-mid" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      Merchant ID (MID) <span class="text-rose-500">*</span>
                    </label>
                    <input
                      id="bqr-mid"
                      type="text"
                      formControlName="banglaQrMerchantId"
                      placeholder="BQR_MID_001245"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="bqr-tid" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      Terminal ID (TID)
                    </label>
                    <input
                      id="bqr-tid"
                      type="text"
                      formControlName="banglaQrTerminalId"
                      placeholder="TERM_01"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="bqr-url" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      Acquirer API Base URL
                    </label>
                    <input
                      id="bqr-url"
                      type="url"
                      formControlName="apiBaseUrl"
                      placeholder="https://api.bank-acquirer.com.bd/npsb-qr"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="bqr-key" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      API Key / Client ID <span class="text-rose-500">*</span>
                    </label>
                    <input
                      id="bqr-key"
                      type="text"
                      formControlName="banglaQrApiKey"
                      placeholder="Acquirer API Key"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="bqr-sec" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      API Secret / Signing Key
                    </label>
                    <input
                      id="bqr-sec"
                      type="password"
                      formControlName="banglaQrApiSecret"
                      placeholder="••••••••••••••••"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                </div>
              }
            }

            <div>
              <label for="bqr-inst" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                {{ i18n.bi('Customer Instructions (Optional)', 'কাস্টমারের জন্য নির্দেশনা') }}
              </label>
              <textarea
                id="bqr-inst"
                rows="2"
                formControlName="instructions"
                [placeholder]="i18n.bi('Scan Bangla QR from bKash, Nagad, Rocket or any bank app and enter the Reference/TrxID below.', 'যেকোনো ব্যাংক বা MFS অ্যাপ দিয়ে বাংলা QR স্ক্যান করে পেমেন্ট করুন এবং রেফারেন্স/TrxID দিন।')"
                class="w-full resize-none rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
              ></textarea>
            </div>

            <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 cursor-pointer">
              <input type="checkbox" formControlName="requireTrxId" class="h-4 w-4 rounded accent-[#f37700]" />
              <span>{{ i18n.bi('Ask customer for Payment Reference / TrxID at checkout', 'চেকআউটে পেমেন্ট রেফারেন্স / TrxID দিতে বলুন') }}</span>
            </label>

            <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
              @if (isBanglaQrConfigured()) {
                <button
                  type="button"
                  [disabled]="modalBusy()"
                  (click)="clearBanglaQr()"
                  class="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  {{ i18n.bi('Disable & Clear', 'বন্ধ ও মুছুন') }}
                </button>
              } @else {
                <span></span>
              }

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="closeAllModals()"
                  class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
                >
                  {{ i18n.bi('Cancel', 'বাতিল') }}
                </button>
                <button
                  type="submit"
                  [disabled]="modalBusy() || (banglaQrForm.controls.mode.value === 'DYNAMIC_API' && !hasGatewayFeature())"
                  class="rounded-xl bg-[#f37700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#dc6b00] disabled:opacity-50"
                >
                  {{ modalBusy() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Bangla QR', 'সংরক্ষণ করুন') }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- ==================== MODAL 4: ADD / EDIT CUSTOM GATEWAY ==================== -->
    @if (customGwModalOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          aria-label="Close modal"
          (click)="closeAllModals()"
          class="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        ></button>
        <div
          class="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171923] p-6 shadow-2xl space-y-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="text-base font-bold text-slate-950 dark:text-white">
                {{ editingCustomGwId() ? i18n.bi('Edit Custom Gateway', 'কাস্টম গেটওয়ে এডিট') : i18n.bi('Add Custom Payment Gateway', 'নতুন কাস্টম পেমেন্ট গেটওয়ে') }}
              </h3>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Quick-add UddoktaPay, ShurjoPay, PayStation, CellFin, Bank Transfer, or any provider.', 'দ্রুত উদ্যোক্তাপেই, সূর্যপেই, পে-স্টেশন, সেল্ফিন বা যেকোনো ব্যাংক/API গেটওয়ে যুক্ত করুন।') }}
              </p>
            </div>
            <button
              type="button"
              (click)="closeAllModals()"
              aria-label="Close"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <!-- Quick Presets -->
          @if (!editingCustomGwId()) {
            <div class="space-y-1.5">
              <span class="block text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Quick Presets', 'কুইক প্রিসেট') }}
              </span>
              <div class="flex flex-wrap gap-1.5">
                @for (preset of customGatewayPresets; track preset.key) {
                  <button
                    type="button"
                    (click)="applyCustomGatewayPreset(preset)"
                    class="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-bold hover:border-[#f37700] transition-colors"
                    [style.color]="preset.brandColor"
                  >
                    {{ preset.name }}
                  </button>
                }
              </div>
            </div>
          }

          <form [formGroup]="customGwForm" (ngSubmit)="saveCustomGateway()" class="space-y-3.5">
            <!-- Gateway Type Toggle -->
            <div class="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1117] p-1">
              <button
                type="button"
                (click)="setCustomGatewayType('MANUAL')"
                class="rounded-lg px-3 py-2 text-xs font-bold transition-all"
                [class]="customGwForm.controls.gatewayType.value === 'MANUAL'
                  ? 'bg-[#f37700] text-white shadow-xs'
                  : 'text-slate-600 dark:text-neutral-300'"
              >
                {{ i18n.bi('Manual / Bank / QR', 'ম্যানুয়াল / ব্যাংক / QR') }}
              </button>
              <button
                type="button"
                (click)="setCustomGatewayType('API')"
                class="inline-flex items-center justify-center gap-1 rounded-lg px-3 py-2 text-xs font-bold transition-all"
                [class]="customGwForm.controls.gatewayType.value === 'API'
                  ? 'bg-[#f37700] text-white shadow-xs'
                  : 'text-slate-600 dark:text-neutral-300'"
              >
                @if (!hasGatewayFeature()) {
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                }
                <span>{{ i18n.bi('Custom API Gateway', 'কাস্টম REST API') }}</span>
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2">
                <label for="cg-name" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('Gateway Name', 'গেটওয়ের নাম') }} <span class="text-rose-500">*</span>
                </label>
                <input
                  id="cg-name"
                  type="text"
                  formControlName="name"
                  placeholder="e.g., UddoktaPay / Dutch-Bangla Bank"
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                />
              </div>

              <div>
                <label for="cg-color" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                  {{ i18n.bi('Brand Color', 'ব্র্যান্ড রঙ') }}
                </label>
                <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-2.5 py-1.5">
                  <input
                    id="cg-color"
                    type="color"
                    formControlName="brandColor"
                    class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span class="text-[11px] font-mono text-slate-600 dark:text-neutral-300">
                    {{ customGwForm.controls.brandColor.value }}
                  </span>
                </div>
              </div>
            </div>

            @if (customGwForm.controls.gatewayType.value === 'MANUAL') {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label for="cg-ac-label" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                    {{ i18n.bi('Account / Number Label', 'অ্যাকাউন্ট লেবেল') }}
                  </label>
                  <input
                    id="cg-ac-label"
                    type="text"
                    formControlName="accountLabel"
                    placeholder="Account / IBBL CellFin No."
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="cg-ac-num" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                    {{ i18n.bi('Account / Wallet Number', 'অ্যাকাউন্ট / ওয়ালেট নম্বর') }}
                  </label>
                  <input
                    id="cg-ac-num"
                    type="text"
                    formControlName="accountNumber"
                    placeholder="2050-1234-5678-9"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                  />
                </div>
              </div>

              <!-- Optional QR Code -->
              <div class="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50/50 dark:bg-white/[0.02] p-3">
                @if (customGwQrPreview()) {
                  <img
                    [src]="customGwQrPreview()"
                    alt="Gateway QR"
                    class="h-12 w-12 rounded-lg border border-slate-200 dark:border-white/15 object-cover bg-white shrink-0"
                    referrerpolicy="no-referrer"
                  />
                  <div class="flex items-center gap-3 text-[11px]">
                    <label class="cursor-pointer font-semibold text-[#f37700] hover:underline">
                      <span>{{ i18n.bi('Replace QR', 'QR পরিবর্তন') }}</span>
                      <input type="file" accept="image/*" class="hidden" (change)="onCustomGwQrSelected($event)" />
                    </label>
                    <button type="button" (click)="customGwQrPreview.set('')" class="font-semibold text-rose-600 dark:text-rose-400 hover:underline">
                      {{ i18n.bi('Remove', 'মুছুন') }}
                    </button>
                  </div>
                } @else {
                  <label class="flex flex-1 cursor-pointer items-center justify-center gap-2 py-1.5 text-xs font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#f37700] transition-colors">
                    <mat-icon class="!text-[17px] !w-4 !h-4">qr_code_scanner</mat-icon>
                    <span>{{ i18n.bi('Upload Gateway QR (Optional)', 'QR ছবি আপলোড (ঐচ্ছিক)') }}</span>
                    <input type="file" accept="image/*" class="hidden" (change)="onCustomGwQrSelected($event)" />
                  </label>
                }
              </div>
            } @else {
              @if (!hasGatewayFeature()) {
                <div class="flex items-center justify-between gap-3 rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <div class="flex items-center gap-2">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">lock</mat-icon>
                    <span>{{ i18n.bi('Custom API Gateways require the Payment Gateways feature in your plan.', 'কাস্টম API গেটওয়ে ব্যবহার করতে প্যাকেজ আপগ্রেড প্রয়োজন।') }}</span>
                  </div>
                  <a routerLink="/admin/billing" class="font-bold text-[#f37700] hover:underline whitespace-nowrap">
                    {{ i18n.bi('Upgrade', 'আপগ্রেড') }}
                  </a>
                </div>
              } @else {
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label for="cg-env" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      {{ i18n.bi('Environment', 'এনভায়রনমেন্ট') }}
                    </label>
                    <select
                      id="cg-env"
                      formControlName="environment"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    >
                      <option value="SANDBOX">Sandbox (Test)</option>
                      <option value="PRODUCTION">Production (Live)</option>
                    </select>
                  </div>
                  <div>
                    <label for="cg-base" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      API Base / Checkout URL <span class="text-rose-500">*</span>
                    </label>
                    <input
                      id="cg-base"
                      type="url"
                      formControlName="apiBaseUrl"
                      placeholder="https://sandbox.uddoktapay.com/api/checkout-v2"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="cg-key" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      API Key / Username <span class="text-rose-500">*</span>
                    </label>
                    <input
                      id="cg-key"
                      type="text"
                      formControlName="apiKey"
                      placeholder="Merchant API Key"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="cg-sec" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                      API Secret / Signature
                    </label>
                    <input
                      id="cg-sec"
                      type="password"
                      formControlName="apiSecret"
                      placeholder="••••••••••••••••"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
                    />
                  </div>
                </div>
              }
            }

            <div>
              <label for="cg-inst" class="block text-xs font-semibold text-slate-800 dark:text-neutral-200 mb-1">
                {{ i18n.bi('Customer Payment Instructions', 'কাস্টমার পেমেন্ট নির্দেশনা') }}
              </label>
              <textarea
                id="cg-inst"
                rows="2"
                formControlName="instructions"
                [placeholder]="i18n.bi('Shown at checkout when customer chooses this gateway.', 'কাস্টমার এই গেটওয়ে সিলেক্ট করলে নির্দেশনা দেখাবে।')"
                class="w-full resize-none rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0f1117] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#f37700] focus:outline-none"
              ></textarea>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] px-3.5 py-2.5">
              <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 cursor-pointer">
                <input type="checkbox" formControlName="requireTrxId" class="h-4 w-4 rounded accent-[#f37700]" />
                <span>{{ i18n.bi('Require TrxID / Reference', 'TrxID / রেফারেন্স প্রযোজ্য') }}</span>
              </label>

              <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 cursor-pointer">
                <input type="checkbox" formControlName="enabled" class="h-4 w-4 rounded accent-[#f37700]" />
                <span>{{ i18n.bi('Enabled', 'চালু') }}</span>
              </label>
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="closeAllModals()"
                class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
              >
                {{ i18n.bi('Cancel', 'বাতিল') }}
              </button>
              <button
                type="submit"
                [disabled]="customGwForm.invalid || modalBusy() || (customGwForm.controls.gatewayType.value === 'API' && !hasGatewayFeature())"
                class="rounded-xl bg-[#f37700] px-4 py-2 text-xs font-semibold text-white hover:bg-[#dc6b00] disabled:opacity-50"
              >
                {{ editingCustomGwId() ? i18n.bi('Update Gateway', 'আপডেট করুন') : i18n.bi('Save Gateway', 'সংরক্ষণ করুন') }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class AdminPaymentGatewaysPage {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);

  readonly mfsProviders = SELF_MFS_PROVIDERS;
  readonly mfsAccountTypes = SELF_MFS_TYPES;
  readonly banglaQrBanks = BANGLA_QR_BANKS;
  readonly customGatewayPresets = CUSTOM_GATEWAY_PRESETS;

  // Local editable state synced from activeTenant
  readonly codEnabled = signal(true);
  readonly aamarpayEnabled = signal(false);
  readonly bkashEnabled = signal(false);
  readonly nagadEnabled = signal(false);
  readonly sslcommerzEnabled = signal(false);
  readonly banglaQrEnabled = signal(false);
  readonly selfMfsEnabled = signal(false);
  readonly advanceHighRisk = signal(false);
  readonly paymentNote = signal('');
  readonly selfMfsAccounts = signal<SelfMfsAccount[]>([]);
  readonly banglaQrConfig = signal<BanglaQrConfig>({
    mode: 'STATIC',
    acquirerBank: BANGLA_QR_BANKS[0],
    autoAmountEmv: true,
    requireTrxId: true,
  });
  readonly customGateways = signal<CustomPaymentGateway[]>([]);
  readonly codZoneRules = signal<CodZoneRule[]>([]);
  readonly expandedLimits = signal<Set<string>>(new Set());
  readonly gatewayStatus = signal<{
    aamarpay?: GatewayPublicStatus;
    bkash?: GatewayPublicStatus;
    nagad?: GatewayPublicStatus;
    sslcommerz?: GatewayPublicStatus;
    banglaQr?: GatewayPublicStatus;
  }>({});

  readonly isDirty = signal(false);
  readonly saving = signal(false);
  readonly modalBusy = signal(false);

  // Modal state
  readonly activeGatewayModal = signal<GatewayModalKind>(null);
  readonly selfMfsModalOpen = signal(false);
  readonly editingMfsId = signal<string | null>(null);
  readonly mfsQrPreview = signal<string>('');

  readonly banglaQrModalOpen = signal(false);
  readonly banglaQrImagePreview = signal<string>('');
  readonly emvPreviewDataUrl = signal<string>('');
  readonly emvInputTick = signal<string>('');

  readonly customGwModalOpen = signal(false);
  readonly editingCustomGwId = signal<string | null>(null);
  readonly customGwQrPreview = signal<string>('');

  readonly gatewayForm = this.fb.nonNullable.group({
    environment: ['SANDBOX' as 'SANDBOX' | 'PRODUCTION'],
    aamarpayStoreId: [''],
    aamarpaySignatureKey: [''],
    bkashAppKey: [''],
    bkashAppSecret: [''],
    bkashUsername: [''],
    bkashPassword: [''],
    nagadMerchantId: [''],
    nagadPublicKey: [''],
    nagadPrivateKey: [''],
    sslcommerzStoreId: [''],
    sslcommerzStorePassword: [''],
  });

  readonly mfsForm = this.fb.nonNullable.group({
    provider: ['BKASH' as SelfMfsProvider, [Validators.required]],
    accountType: ['PERSONAL' as SelfMfsAccountType, [Validators.required]],
    holderName: ['', [Validators.maxLength(80)]],
    mobileNumber: ['', [Validators.required, Validators.maxLength(20)]],
    displayName: ['', [Validators.maxLength(60)]],
    instructions: ['', [Validators.maxLength(240)]],
    isDefault: [false],
    enabled: [true],
  });

  readonly banglaQrForm = this.fb.nonNullable.group({
    mode: ['STATIC' as BanglaQrMode],
    acquirerBank: [BANGLA_QR_BANKS[0]],
    merchantName: ['', [Validators.maxLength(80)]],
    emvPayload: ['', [Validators.maxLength(800)]],
    autoAmountEmv: [true],
    instructions: ['', [Validators.maxLength(240)]],
    requireTrxId: [true],
    environment: ['SANDBOX' as 'SANDBOX' | 'PRODUCTION'],
    apiBaseUrl: ['', [Validators.maxLength(200)]],
    banglaQrMerchantId: ['', [Validators.maxLength(160)]],
    banglaQrTerminalId: ['', [Validators.maxLength(64)]],
    banglaQrApiKey: ['', [Validators.maxLength(256)]],
    banglaQrApiSecret: ['', [Validators.maxLength(256)]],
  });

  readonly customGwForm = this.fb.nonNullable.group({
    gatewayType: ['MANUAL' as CustomPaymentGatewayType],
    name: ['', [Validators.required, Validators.maxLength(60)]],
    badgeText: ['', [Validators.maxLength(24)]],
    brandColor: ['#2563EB'],
    accountLabel: ['', [Validators.maxLength(60)]],
    accountNumber: ['', [Validators.maxLength(80)]],
    instructions: ['', [Validators.maxLength(240)]],
    requireTrxId: [true],
    enabled: [true],
    environment: ['SANDBOX' as 'SANDBOX' | 'PRODUCTION'],
    apiBaseUrl: ['', [Validators.maxLength(240)]],
    apiKey: ['', [Validators.maxLength(256)]],
    apiSecret: ['', [Validators.maxLength(256)]],
  });

  readonly currencySymbol = computed(() => this.saas.activeTenant()?.currencySymbol || '৳');
  readonly hasGatewayFeature = computed(() => this.saas.effectiveFeatureKeys().has('payment_gateways'));
  readonly hasAdvanceFeature = computed(() => this.saas.effectiveFeatureKeys().has('advance_payment'));

  readonly activeSelfMfsCount = computed(
    () => this.selfMfsAccounts().filter((a) => a.enabled).length,
  );

  readonly activeCustomGatewayCount = computed(
    () =>
      this.customGateways().filter(
        (g) => g.enabled && g.configured && (g.gatewayType === 'MANUAL' || this.hasGatewayFeature()),
      ).length,
  );

  readonly isBanglaQrConfigured = computed(() => {
    const cfg = this.banglaQrConfig();
    if (cfg.mode === 'DYNAMIC_API') {
      return this.hasGatewayFeature() && Boolean(this.gatewayStatus().banglaQr?.configured);
    }
    return Boolean(cfg.qrImageUrl || (cfg.emvPayload && isValidEmvCoString(cfg.emvPayload)));
  });

  readonly emvAnalysis = computed(() => {
    const raw = this.emvInputTick().trim();
    const valid = raw.length > 0 && isValidEmvCoString(raw);
    return {
      valid,
      summary: valid ? extractEmvMerchantSummary(raw) : {},
    };
  });

  readonly hasAnyOnlineMethod = computed(() => {
    const gatewayActive =
      this.hasGatewayFeature() &&
      ((this.aamarpayEnabled() && this.isGatewayConfigured('aamarpay')) ||
        (this.bkashEnabled() && this.isGatewayConfigured('bkash')) ||
        (this.nagadEnabled() && this.isGatewayConfigured('nagad')) ||
        (this.sslcommerzEnabled() && this.isGatewayConfigured('sslcommerz')));
    const bqrActive = this.banglaQrEnabled() && this.isBanglaQrConfigured();
    const mfsActive = this.selfMfsEnabled() && this.activeSelfMfsCount() > 0;
    const customActive = this.activeCustomGatewayCount() > 0;
    return gatewayActive || bqrActive || mfsActive || customActive;
  });

  readonly canUseAdvancePolicies = computed(
    () => this.hasAdvanceFeature() && this.hasAnyOnlineMethod(),
  );

  readonly deliveryZones = computed<DeliveryZoneView[]>(() => {
    const dc = this.saas.activeTenant()?.deliveryConfig;
    const base = (dc?.baseDistrict || 'Dhaka').trim() || 'Dhaka';
    const zones: DeliveryZoneView[] = [
      {
        zoneId: 'inside',
        label: `Inside ${base}`,
        labelBn: `${base}-এর ভেতরে`,
        charge: dc?.insideDhakaCharge ?? 70,
      },
      {
        zoneId: 'outside',
        label: `Outside ${base}`,
        labelBn: `${base}-এর বাইরে`,
        charge: dc?.outsideDhakaCharge ?? 130,
      },
    ];
    for (const cz of dc?.customZones ?? []) {
      zones.push({
        zoneId: cz.id,
        label: cz.name,
        labelBn: cz.name,
        charge: cz.charge ?? 100,
      });
    }
    return zones;
  });

  private lastHydratedTenantId: string | null = null;

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      if (!t) return;
      if (this.lastHydratedTenantId === t.id && this.isDirty()) return;
      this.lastHydratedTenantId = t.id;
      this.hydrateFromTenant(t);
    });

    this.banglaQrForm.controls.emvPayload.valueChanges.subscribe((val) => {
      const raw = (val || '').trim();
      this.emvInputTick.set(raw);
      void this.refreshEmvPreview(raw);
    });
  }

  private async refreshEmvPreview(raw: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !raw || !isValidEmvCoString(raw)) {
      this.emvPreviewDataUrl.set('');
      return;
    }
    try {
      const sample = buildDynamicEmvCoBanglaQr(raw, 500);
      const url = await QRCode.toDataURL(sample, {
        width: 144,
        margin: 1,
        errorCorrectionLevel: 'M',
      });
      this.emvPreviewDataUrl.set(url);
    } catch {
      this.emvPreviewDataUrl.set('');
    }
  }

  private hydrateFromTenant(t: NonNullable<ReturnType<SaasStoreService['activeTenant']>>): void {
    const pm = t.paymentMethodsPublic;
    const sec = this.tenantAdmin.secrets();
    this.codEnabled.set(pm?.codEnabled ?? true);
    this.aamarpayEnabled.set(Boolean(pm?.aamarpayEnabled));
    this.bkashEnabled.set(Boolean(pm?.bkashEnabled));
    this.nagadEnabled.set(Boolean(pm?.nagadEnabled));
    this.sslcommerzEnabled.set(Boolean(pm?.sslcommerzEnabled));
    this.banglaQrEnabled.set(Boolean(pm?.banglaQrEnabled));
    this.selfMfsEnabled.set(Boolean(pm?.selfMfsEnabled));
    this.advanceHighRisk.set(Boolean(pm?.advanceDeliveryOnlyOnHighRisk));
    this.paymentNote.set(pm?.paymentNote ?? '');
    this.selfMfsAccounts.set((pm?.selfMfsAccounts ?? []).map((a) => ({ ...a })));
    this.customGateways.set((pm?.customGateways ?? []).map((g) => ({ ...g })));
    this.banglaQrConfig.set({
      mode: pm?.banglaQr?.mode ?? 'STATIC',
      acquirerBank: pm?.banglaQr?.acquirerBank ?? BANGLA_QR_BANKS[0],
      merchantName: pm?.banglaQr?.merchantName ?? t.name,
      qrImageUrl: pm?.banglaQr?.qrImageUrl,
      emvPayload: pm?.banglaQr?.emvPayload,
      autoAmountEmv: pm?.banglaQr?.autoAmountEmv ?? true,
      instructions: pm?.banglaQr?.instructions,
      requireTrxId: pm?.banglaQr?.requireTrxId ?? true,
      environment: pm?.banglaQr?.environment ?? 'SANDBOX',
      apiBaseUrl: pm?.banglaQr?.apiBaseUrl,
    });
    this.codZoneRules.set((pm?.codZoneRules ?? []).map((r) => ({ ...r })));

    const expanded = new Set<string>();
    for (const r of pm?.codZoneRules ?? []) {
      if (r.minOrderValue != null || r.maxOrderValue != null) {
        expanded.add(r.zoneId);
      }
    }
    this.expandedLimits.set(expanded);

    // Derive configured status from public metadata OR existing secrets
    this.gatewayStatus.set({
      aamarpay: pm?.gatewayStatus?.aamarpay ?? (sec?.aamarpayStoreId ? { configured: true, environment: 'SANDBOX' } : undefined),
      bkash: pm?.gatewayStatus?.bkash ?? (sec?.bkashAppKey ? { configured: true, environment: 'SANDBOX' } : undefined),
      nagad: pm?.gatewayStatus?.nagad ?? (sec?.nagadMerchantId ? { configured: true, environment: 'SANDBOX' } : undefined),
      sslcommerz: pm?.gatewayStatus?.sslcommerz ?? (sec?.sslcommerzStoreId ? { configured: true, environment: 'SANDBOX' } : undefined),
      banglaQr: pm?.gatewayStatus?.banglaQr ?? (sec?.banglaQrMerchantId ? { configured: true, environment: 'SANDBOX' } : undefined),
    });
    this.isDirty.set(false);
  }

  isGatewayConfigured(gw: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): boolean {
    return Boolean(this.gatewayStatus()[gw]?.configured);
  }

  canToggleGateway(gw: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): boolean {
    return this.hasGatewayFeature() && this.isGatewayConfigured(gw);
  }

  gatewayStatusLabel(gw: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): string {
    if (!this.hasGatewayFeature()) {
      return this.i18n.bi('Locked in plan', 'প্যাকেজে লক');
    }
    const st = this.gatewayStatus()[gw];
    if (!st?.configured) {
      return this.i18n.bi('Not configured', 'কনফিগার নেই');
    }
    const env = st.environment === 'PRODUCTION' ? 'Live' : 'Sandbox';
    return `${this.i18n.bi('Configured', 'কনফিগারড')} · ${env}`;
  }

  gatewayStatusTextClass(gw: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): string {
    if (!this.hasGatewayFeature()) return 'text-amber-600 dark:text-amber-400';
    return this.isGatewayConfigured(gw)
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-slate-500 dark:text-neutral-400';
  }

  toggleTrackClass(checked: boolean, disabled: boolean): string {
    const base =
      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus:outline-none';
    if (disabled) {
      return `${base} bg-slate-200 dark:bg-white/10 opacity-45 cursor-not-allowed`;
    }
    return checked
      ? `${base} bg-[#f37700] cursor-pointer`
      : `${base} bg-slate-200 dark:bg-white/15 cursor-pointer`;
  }

  toggleKnobClass(checked: boolean): string {
    return `inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
      checked ? 'translate-x-5' : 'translate-x-0'
    }`;
  }

  toggleCod(): void {
    this.codEnabled.update((v) => !v);
    this.isDirty.set(true);
  }

  toggleGateway(gw: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): void {
    if (!this.canToggleGateway(gw)) return;
    if (gw === 'aamarpay') this.aamarpayEnabled.update((v) => !v);
    if (gw === 'bkash') this.bkashEnabled.update((v) => !v);
    if (gw === 'nagad') this.nagadEnabled.update((v) => !v);
    if (gw === 'sslcommerz') this.sslcommerzEnabled.update((v) => !v);
    this.isDirty.set(true);
  }

  toggleBanglaQr(): void {
    if (!this.isBanglaQrConfigured()) return;
    this.banglaQrEnabled.update((v) => !v);
    this.isDirty.set(true);
  }

  banglaQrStatusLabel(): string {
    if (!this.isBanglaQrConfigured()) {
      return this.i18n.bi('Not configured', 'কনফিগার নেই');
    }
    const cfg = this.banglaQrConfig();
    if (cfg.mode === 'DYNAMIC_API') {
      return `${this.i18n.bi('Configured', 'কনফিগারড')} · ${cfg.environment === 'PRODUCTION' ? 'API Live' : 'API Sandbox'}`;
    }
    if (cfg.emvPayload && cfg.autoAmountEmv) {
      return this.i18n.bi('EMVCo Dynamic QR', 'অটো-অ্যামাউন্ট QR');
    }
    return this.i18n.bi('Static QR ready', 'স্ট্যাটিক QR চালু');
  }

  toggleSelfMfs(): void {
    if (this.activeSelfMfsCount() === 0) return;
    this.selfMfsEnabled.update((v) => !v);
    this.isDirty.set(true);
  }

  toggleAdvanceHighRisk(): void {
    if (!this.canUseAdvancePolicies()) return;
    this.advanceHighRisk.update((v) => !v);
    this.isDirty.set(true);
  }

  onPaymentNoteInput(value: string): void {
    this.paymentNote.set(value.slice(0, 255));
    this.isDirty.set(true);
  }

  getZoneRule(zoneId: string): CodZoneRule {
    return (
      this.codZoneRules().find((r) => r.zoneId === zoneId) ?? {
        zoneId,
        policy: 'NO_ADVANCE',
        minOrderValue: null,
        maxOrderValue: null,
      }
    );
  }

  setZonePolicy(zoneId: string, policy: CodZonePolicy): void {
    if (policy !== 'NO_ADVANCE' && !this.canUseAdvancePolicies()) return;
    this.codZoneRules.update((list) => {
      const idx = list.findIndex((r) => r.zoneId === zoneId);
      if (idx >= 0) {
        return list.map((r, i) => (i === idx ? { ...r, policy } : r));
      }
      return [...list, { zoneId, policy, minOrderValue: null, maxOrderValue: null }];
    });
    this.isDirty.set(true);
  }

  isLimitExpanded(zoneId: string): boolean {
    return this.expandedLimits().has(zoneId);
  }

  expandZoneLimit(zoneId: string): void {
    this.expandedLimits.update((set) => {
      const next = new Set(set);
      next.add(zoneId);
      return next;
    });
  }

  updateZoneLimit(zoneId: string, field: 'minOrderValue' | 'maxOrderValue', raw: string): void {
    const trimmed = raw.trim();
    const num = trimmed === '' ? null : Math.max(0, Math.round(Number(trimmed)));
    const safeVal = num !== null && Number.isFinite(num) ? num : null;
    this.codZoneRules.update((list) => {
      const idx = list.findIndex((r) => r.zoneId === zoneId);
      if (idx >= 0) {
        return list.map((r, i) => (i === idx ? { ...r, [field]: safeVal } : r));
      }
      return [
        ...list,
        {
          zoneId,
          policy: 'NO_ADVANCE',
          minOrderValue: field === 'minOrderValue' ? safeVal : null,
          maxOrderValue: field === 'maxOrderValue' ? safeVal : null,
        },
      ];
    });
    this.isDirty.set(true);
  }

  removeZoneLimit(zoneId: string): void {
    this.expandedLimits.update((set) => {
      const next = new Set(set);
      next.delete(zoneId);
      return next;
    });
    this.codZoneRules.update((list) =>
      list.map((r) =>
        r.zoneId === zoneId ? { ...r, minOrderValue: null, maxOrderValue: null } : r,
      ),
    );
    this.isDirty.set(true);
  }

  // ==================== GATEWAY CREDENTIALS MODAL ====================

  openGatewayModal(kind: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): void {
    if (!this.hasGatewayFeature()) return;
    const sec = this.tenantAdmin.secrets();
    const st = this.gatewayStatus()[kind];
    this.gatewayForm.reset({
      environment: st?.environment ?? 'SANDBOX',
      aamarpayStoreId: sec?.aamarpayStoreId ?? '',
      aamarpaySignatureKey: sec?.aamarpaySignatureKey ?? '',
      bkashAppKey: sec?.bkashAppKey ?? '',
      bkashAppSecret: sec?.bkashAppSecret ?? '',
      bkashUsername: sec?.bkashUsername ?? '',
      bkashPassword: sec?.bkashPassword ?? '',
      nagadMerchantId: sec?.nagadMerchantId ?? '',
      nagadPublicKey: sec?.nagadPublicKey ?? '',
      nagadPrivateKey: sec?.nagadPrivateKey ?? '',
      sslcommerzStoreId: sec?.sslcommerzStoreId ?? '',
      sslcommerzStorePassword: sec?.sslcommerzStorePassword ?? '',
    });
    this.activeGatewayModal.set(kind);
  }

  gatewayModalDisplayName(kind: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): string {
    if (kind === 'aamarpay') return 'AamarPay';
    if (kind === 'bkash') return 'bKash';
    if (kind === 'nagad') return 'Nagad';
    return 'SSLCommerz';
  }

  gatewayModalBadgeClass(kind: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): string {
    if (kind === 'aamarpay') return 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-300';
    if (kind === 'bkash') return 'border-pink-200 bg-pink-50 text-[#E2136E] dark:border-pink-500/30 dark:bg-pink-500/10 dark:text-pink-400';
    if (kind === 'nagad') return 'border-orange-200 bg-orange-50 text-[#ED1C24] dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-400';
    return 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300';
  }

  async saveGatewayCredentials(): Promise<void> {
    const kind = this.activeGatewayModal();
    if (!kind) return;
    const v = this.gatewayForm.getRawValue();

    let secretPatch: Partial<TenantSecrets> = {};
    if (kind === 'aamarpay') {
      if (!v.aamarpayStoreId.trim() || !v.aamarpaySignatureKey.trim()) {
        this.toast.show(this.i18n.bi('Enter Store ID and Signature Key.', 'Store ID এবং Signature Key লিখুন।'), 'warning');
        return;
      }
      secretPatch = {
        aamarpayStoreId: v.aamarpayStoreId.trim(),
        aamarpaySignatureKey: v.aamarpaySignatureKey.trim(),
      };
    } else if (kind === 'bkash') {
      if (!v.bkashAppKey.trim() || !v.bkashAppSecret.trim()) {
        this.toast.show(this.i18n.bi('Enter bKash App Key and App Secret.', 'bKash App Key এবং App Secret লিখুন।'), 'warning');
        return;
      }
      secretPatch = {
        bkashAppKey: v.bkashAppKey.trim(),
        bkashAppSecret: v.bkashAppSecret.trim(),
        bkashUsername: v.bkashUsername.trim(),
        bkashPassword: v.bkashPassword.trim(),
      };
    } else if (kind === 'nagad') {
      if (!v.nagadMerchantId.trim() || !v.nagadPrivateKey.trim()) {
        this.toast.show(this.i18n.bi('Enter Nagad Merchant ID and Private Key.', 'Nagad Merchant ID এবং Private Key লিখুন।'), 'warning');
        return;
      }
      secretPatch = {
        nagadMerchantId: v.nagadMerchantId.trim(),
        nagadPublicKey: v.nagadPublicKey.trim(),
        nagadPrivateKey: v.nagadPrivateKey.trim(),
      };
    } else if (kind === 'sslcommerz') {
      if (!v.sslcommerzStoreId.trim() || !v.sslcommerzStorePassword.trim()) {
        this.toast.show(this.i18n.bi('Enter SSLCommerz Store ID and Password.', 'SSLCommerz Store ID এবং Password লিখুন।'), 'warning');
        return;
      }
      secretPatch = {
        sslcommerzStoreId: v.sslcommerzStoreId.trim(),
        sslcommerzStorePassword: v.sslcommerzStorePassword.trim(),
      };
    }

    this.modalBusy.set(true);
    try {
      await this.tenantAdmin.updateTenantSecrets(secretPatch);
      const nextStatus = {
        ...this.gatewayStatus(),
        [kind]: {
          configured: true,
          environment: v.environment,
          updatedAt: new Date().toISOString(),
        } as GatewayPublicStatus,
      };
      this.gatewayStatus.set(nextStatus);
      if (kind === 'aamarpay') this.aamarpayEnabled.set(true);
      if (kind === 'bkash') this.bkashEnabled.set(true);
      if (kind === 'nagad') this.nagadEnabled.set(true);
      if (kind === 'sslcommerz') this.sslcommerzEnabled.set(true);

      await this.persistPaymentMethodsPublic(nextStatus);
      this.activeGatewayModal.set(null);
      this.toast.show(
        this.i18n.bi(
          `${this.gatewayModalDisplayName(kind)} credentials saved securely.`,
          `${this.gatewayModalDisplayName(kind)} ক্রেডেনশিয়াল নিরাপদভাবে সংরক্ষিত হয়েছে।`,
        ),
        'success',
      );
    } catch (err) {
      this.toast.show(
        err instanceof Error ? err.message : this.i18n.bi('Unable to save credentials.', 'ক্রেডেনশিয়াল সংরক্ষণ করা যায়নি।'),
        'danger',
      );
    } finally {
      this.modalBusy.set(false);
    }
  }

  async disconnectGateway(kind: 'aamarpay' | 'bkash' | 'nagad' | 'sslcommerz'): Promise<void> {
    this.modalBusy.set(true);
    try {
      const nextStatus = {
        ...this.gatewayStatus(),
        [kind]: { configured: false, updatedAt: new Date().toISOString() } as GatewayPublicStatus,
      };
      this.gatewayStatus.set(nextStatus);
      if (kind === 'aamarpay') this.aamarpayEnabled.set(false);
      if (kind === 'bkash') this.bkashEnabled.set(false);
      if (kind === 'nagad') this.nagadEnabled.set(false);
      if (kind === 'sslcommerz') this.sslcommerzEnabled.set(false);

      await this.persistPaymentMethodsPublic(nextStatus);
      this.activeGatewayModal.set(null);
      this.toast.show(
        this.i18n.bi(`${this.gatewayModalDisplayName(kind)} disconnected.`, `${this.gatewayModalDisplayName(kind)} সংযোগ বিচ্ছিন্ন হয়েছে।`),
        'default',
      );
    } finally {
      this.modalBusy.set(false);
    }
  }

  // ==================== SELF MFS ACCOUNT MODAL ====================

  openSelfMfsModal(existing?: SelfMfsAccount): void {
    if (existing) {
      this.editingMfsId.set(existing.id);
      this.mfsQrPreview.set(existing.qrCodeUrl ?? '');
      this.mfsForm.reset({
        provider: existing.provider,
        accountType: existing.accountType,
        holderName: existing.holderName ?? '',
        mobileNumber: existing.mobileNumber,
        displayName: existing.displayName ?? '',
        instructions: existing.instructions ?? '',
        isDefault: existing.isDefault,
        enabled: existing.enabled,
      });
    } else {
      this.editingMfsId.set(null);
      this.mfsQrPreview.set('');
      this.mfsForm.reset({
        provider: 'BKASH',
        accountType: 'PERSONAL',
        holderName: '',
        mobileNumber: '',
        displayName: '',
        instructions: '',
        isDefault: this.selfMfsAccounts().length === 0,
        enabled: true,
      });
    }
    this.selfMfsModalOpen.set(true);
  }

  onQrFileSelected(event: Event): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        const scale = Math.min(size / img.width, size / img.height, 1);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/webp', 0.85);
        this.mfsQrPreview.set(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  clearQrPreview(): void {
    this.mfsQrPreview.set('');
  }

  saveSelfMfsAccount(): void {
    if (this.mfsForm.invalid) return;
    const v = this.mfsForm.getRawValue();
    const editId = this.editingMfsId();
    const account: SelfMfsAccount = {
      id: editId ?? `mfs_${Date.now().toString(36)}`,
      provider: v.provider,
      accountType: v.accountType,
      holderName: v.holderName.trim() || undefined,
      mobileNumber: v.mobileNumber.trim(),
      displayName: v.displayName.trim() || undefined,
      instructions: v.instructions.trim() || undefined,
      qrCodeUrl: this.mfsQrPreview() || undefined,
      isDefault: v.isDefault,
      enabled: v.enabled,
    };

    this.selfMfsAccounts.update((list) => {
      const normalized = account.isDefault ? list.map((a) => ({ ...a, isDefault: false })) : [...list];
      if (editId) {
        return normalized.map((a) => (a.id === editId ? account : a));
      }
      return [...normalized, account];
    });

    if (account.enabled && !this.selfMfsEnabled()) {
      this.selfMfsEnabled.set(true);
    }

    this.isDirty.set(true);
    this.selfMfsModalOpen.set(false);
    this.toast.show(
      this.i18n.bi('Self MFS account updated. Click Save Changes to publish.', 'সেল্ফ MFS অ্যাকাউন্ট যুক্ত হয়েছে। পাবলিশ করতে পরিবর্তন সংরক্ষণ করুন।'),
      'default',
    );
  }

  toggleSelfMfsAccountEnabled(id: string): void {
    this.selfMfsAccounts.update((list) =>
      list.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)),
    );
    if (this.activeSelfMfsCount() === 0) {
      this.selfMfsEnabled.set(false);
    }
    this.isDirty.set(true);
  }

  deleteSelfMfsAccount(id: string): void {
    this.selfMfsAccounts.update((list) => list.filter((a) => a.id !== id));
    if (this.activeSelfMfsCount() === 0) {
      this.selfMfsEnabled.set(false);
    }
    this.isDirty.set(true);
  }

  mfsProviderLabel(provider: SelfMfsProvider): string {
    return this.mfsProviders.find((p) => p.id === provider)?.label ?? provider;
  }

  mfsProviderColor(provider: SelfMfsProvider): string {
    return this.mfsProviders.find((p) => p.id === provider)?.color ?? '#475569';
  }

  closeAllModals(): void {
    this.activeGatewayModal.set(null);
    this.selfMfsModalOpen.set(false);
    this.banglaQrModalOpen.set(false);
    this.customGwModalOpen.set(false);
  }

  private resizeQrImageToWebp(file: File, maxSize: number, cb: (dataUrl: string) => void): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        cb(canvas.toDataURL('image/webp', 0.88));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  // ==================== BANGLA QR MODAL ====================

  openBanglaQrModal(): void {
    const cfg = this.banglaQrConfig();
    const sec = this.tenantAdmin.secrets();
    const tName = this.saas.activeTenant()?.name ?? '';
    this.banglaQrImagePreview.set(cfg.qrImageUrl ?? '');
    this.banglaQrForm.reset({
      mode: cfg.mode ?? 'STATIC',
      acquirerBank: cfg.acquirerBank ?? BANGLA_QR_BANKS[0],
      merchantName: cfg.merchantName ?? tName,
      emvPayload: cfg.emvPayload ?? '',
      autoAmountEmv: cfg.autoAmountEmv ?? true,
      instructions: cfg.instructions ?? '',
      requireTrxId: cfg.requireTrxId ?? true,
      environment: cfg.environment ?? 'SANDBOX',
      apiBaseUrl: cfg.apiBaseUrl ?? '',
      banglaQrMerchantId: sec?.banglaQrMerchantId ?? '',
      banglaQrTerminalId: sec?.banglaQrTerminalId ?? '',
      banglaQrApiKey: sec?.banglaQrApiKey ?? '',
      banglaQrApiSecret: sec?.banglaQrApiSecret ?? '',
    });
    const rawEmv = (cfg.emvPayload ?? '').trim();
    this.emvInputTick.set(rawEmv);
    void this.refreshEmvPreview(rawEmv);
    this.banglaQrModalOpen.set(true);
  }

  setBanglaQrMode(mode: BanglaQrMode): void {
    this.banglaQrForm.controls.mode.setValue(mode);
  }

  onBanglaQrFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.resizeQrImageToWebp(file, 320, (url) => this.banglaQrImagePreview.set(url));
  }

  async saveBanglaQrConfig(): Promise<void> {
    const v = this.banglaQrForm.getRawValue();
    const emv = v.emvPayload.trim();
    const imgUrl = this.banglaQrImagePreview().trim();

    if (v.mode === 'STATIC') {
      if (!imgUrl && !emv) {
        this.toast.show(
          this.i18n.bi('Upload a Bangla QR image or paste a valid EMVCo QR string.', 'বাংলা QR ছবি আপলোড করুন অথবা EMVCo স্ট্রিং দিন।'),
          'warning',
        );
        return;
      }
      if (emv && !isValidEmvCoString(emv)) {
        this.toast.show(
          this.i18n.bi('EMVCo QR string must start with 000201... and contain valid TLV tags.', 'EMVCo QR স্ট্রিংটি সঠিক ফরম্যাটে নেই (000201... দিয়ে শুরু হতে হবে)।'),
          'warning',
        );
        return;
      }
    } else {
      if (!this.hasGatewayFeature()) return;
      if (!v.banglaQrMerchantId.trim() || !v.banglaQrApiKey.trim()) {
        this.toast.show(
          this.i18n.bi('Enter Acquirer Merchant ID and API Key.', 'অ্যাকোয়ারার মার্চেন্ট ID এবং API Key লিখুন।'),
          'warning',
        );
        return;
      }
    }

    this.modalBusy.set(true);
    try {
      let nextStatus = { ...this.gatewayStatus() };
      if (v.mode === 'DYNAMIC_API') {
        await this.tenantAdmin.updateTenantSecrets({
          banglaQrMerchantId: v.banglaQrMerchantId.trim(),
          banglaQrTerminalId: v.banglaQrTerminalId.trim(),
          banglaQrApiKey: v.banglaQrApiKey.trim(),
          banglaQrApiSecret: v.banglaQrApiSecret.trim(),
        });
        nextStatus = {
          ...nextStatus,
          banglaQr: {
            configured: true,
            environment: v.environment,
            ...(v.apiBaseUrl.trim() ? { baseUrl: v.apiBaseUrl.trim() } : {}),
            updatedAt: new Date().toISOString(),
          },
        };
      } else {
        nextStatus = {
          ...nextStatus,
          banglaQr: {
            configured: true,
            updatedAt: new Date().toISOString(),
          },
        };
      }
      this.gatewayStatus.set(nextStatus);

      const nextCfg: BanglaQrConfig = {
        mode: v.mode,
        acquirerBank: v.acquirerBank,
        merchantName: v.merchantName.trim() || undefined,
        qrImageUrl: imgUrl || undefined,
        emvPayload: emv || undefined,
        autoAmountEmv: v.autoAmountEmv,
        instructions: v.instructions.trim() || undefined,
        requireTrxId: v.requireTrxId,
        environment: v.environment,
        apiBaseUrl: v.apiBaseUrl.trim() || undefined,
      };
      this.banglaQrConfig.set(nextCfg);
      this.banglaQrEnabled.set(true);

      await this.persistPaymentMethodsPublic(nextStatus);
      this.banglaQrModalOpen.set(false);
      this.toast.show(
        this.i18n.bi('Bangla QR payment configuration saved.', 'বাংলা QR পেমেন্ট কনফিগারেশন সংরক্ষিত হয়েছে।'),
        'success',
      );
    } catch (err) {
      this.toast.show(
        err instanceof Error ? err.message : this.i18n.bi('Failed to save Bangla QR.', 'বাংলা QR সংরক্ষণ করা যায়নি।'),
        'danger',
      );
    } finally {
      this.modalBusy.set(false);
    }
  }

  async clearBanglaQr(): Promise<void> {
    this.modalBusy.set(true);
    try {
      this.banglaQrEnabled.set(false);
      this.banglaQrConfig.set({
        mode: 'STATIC',
        acquirerBank: BANGLA_QR_BANKS[0],
        autoAmountEmv: true,
        requireTrxId: true,
      });
      this.banglaQrImagePreview.set('');
      const nextStatus = {
        ...this.gatewayStatus(),
        banglaQr: { configured: false, updatedAt: new Date().toISOString() } as GatewayPublicStatus,
      };
      this.gatewayStatus.set(nextStatus);
      await this.persistPaymentMethodsPublic(nextStatus);
      this.banglaQrModalOpen.set(false);
      this.toast.show(
        this.i18n.bi('Bangla QR disabled.', 'বাংলা QR বন্ধ করা হয়েছে।'),
        'default',
      );
    } finally {
      this.modalBusy.set(false);
    }
  }

  // ==================== CUSTOM PAYMENT GATEWAYS MODAL ====================

  private readCustomSecretsMap(): Record<string, { apiKey: string; apiSecret: string }> {
    const raw = this.tenantAdmin.secrets()?.customGatewaySecretsJson;
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, { apiKey: string; apiSecret: string }>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  openCustomGatewayModal(existing?: CustomPaymentGateway): void {
    if (existing) {
      this.editingCustomGwId.set(existing.id);
      this.customGwQrPreview.set(existing.qrImageUrl ?? '');
      const secretMap = this.readCustomSecretsMap();
      const creds = secretMap[existing.id];
      this.customGwForm.reset({
        gatewayType: existing.gatewayType,
        name: existing.name,
        badgeText: existing.badgeText ?? existing.name,
        brandColor: existing.brandColor ?? '#2563EB',
        accountLabel: existing.accountLabel ?? '',
        accountNumber: existing.accountNumber ?? '',
        instructions: existing.instructions ?? '',
        requireTrxId: existing.requireTrxId ?? true,
        enabled: existing.enabled,
        environment: existing.environment ?? 'SANDBOX',
        apiBaseUrl: existing.apiBaseUrl ?? '',
        apiKey: creds?.apiKey ?? '',
        apiSecret: creds?.apiSecret ?? '',
      });
    } else {
      this.editingCustomGwId.set(null);
      this.customGwQrPreview.set('');
      this.customGwForm.reset({
        gatewayType: 'MANUAL',
        name: '',
        badgeText: '',
        brandColor: '#2563EB',
        accountLabel: 'Account Number',
        accountNumber: '',
        instructions: '',
        requireTrxId: true,
        enabled: true,
        environment: 'SANDBOX',
        apiBaseUrl: '',
        apiKey: '',
        apiSecret: '',
      });
    }
    this.customGwModalOpen.set(true);
  }

  applyCustomGatewayPreset(preset: CustomGatewayPreset): void {
    const nextType: CustomPaymentGatewayType =
      preset.gatewayType === 'API' && !this.hasGatewayFeature() ? 'MANUAL' : preset.gatewayType;
    this.customGwForm.patchValue({
      gatewayType: nextType,
      name: preset.name,
      badgeText: preset.badgeText,
      brandColor: preset.brandColor,
      accountLabel: preset.accountLabel ?? 'Account Number',
      apiBaseUrl: preset.apiBaseUrl ?? '',
    });
  }

  setCustomGatewayType(gType: CustomPaymentGatewayType): void {
    this.customGwForm.controls.gatewayType.setValue(gType);
  }

  onCustomGwQrSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.resizeQrImageToWebp(file, 256, (url) => this.customGwQrPreview.set(url));
  }

  async saveCustomGateway(): Promise<void> {
    if (this.customGwForm.invalid) return;
    const v = this.customGwForm.getRawValue();
    const editId = this.editingCustomGwId();
    const gwId = editId ?? `cgw_${Date.now().toString(36)}`;

    if (v.gatewayType === 'API') {
      if (!this.hasGatewayFeature()) return;
      if (!v.apiBaseUrl.trim() || !v.apiKey.trim()) {
        this.toast.show(
          this.i18n.bi('Enter API Base URL and API Key.', 'API Base URL এবং API Key লিখুন।'),
          'warning',
        );
        return;
      }
    } else if (!v.accountNumber.trim() && !v.instructions.trim() && !this.customGwQrPreview()) {
      this.toast.show(
        this.i18n.bi('Provide an account number, QR image, or instructions.', 'অ্যাকাউন্ট নম্বর, QR ছবি অথবা নির্দেশনা দিন।'),
        'warning',
      );
      return;
    }

    this.modalBusy.set(true);
    try {
      if (v.gatewayType === 'API') {
        const nextMap = { ...this.readCustomSecretsMap() };
        nextMap[gwId] = {
          apiKey: v.apiKey.trim(),
          apiSecret: v.apiSecret.trim(),
        };
        const serialized = JSON.stringify(nextMap);
        if (serialized.length > 3900) {
          this.toast.show(
            this.i18n.bi('Custom API secret vault limit reached.', 'কাস্টম API গোপন ভল্টের সীমা পূর্ণ হয়েছে।'),
            'warning',
          );
          return;
        }
        await this.tenantAdmin.updateTenantSecrets({ customGatewaySecretsJson: serialized });
      }

      const gateway: CustomPaymentGateway = {
        id: gwId,
        name: v.name.trim(),
        badgeText: (v.badgeText.trim() || v.name.trim()).slice(0, 24),
        brandColor: v.brandColor || '#2563EB',
        gatewayType: v.gatewayType,
        accountLabel: v.accountLabel.trim() || undefined,
        accountNumber: v.accountNumber.trim() || undefined,
        instructions: v.instructions.trim() || undefined,
        qrImageUrl: this.customGwQrPreview() || undefined,
        requireTrxId: v.requireTrxId,
        apiBaseUrl: v.gatewayType === 'API' ? v.apiBaseUrl.trim() : undefined,
        environment: v.gatewayType === 'API' ? v.environment : undefined,
        configured: true,
        enabled: v.enabled,
      };

      this.customGateways.update((list) => {
        if (editId) return list.map((item) => (item.id === editId ? gateway : item));
        return [...list, gateway];
      });

      this.isDirty.set(true);
      this.customGwModalOpen.set(false);
      await this.persistPaymentMethodsPublic(this.gatewayStatus());
      this.toast.show(
        this.i18n.bi(`${gateway.name} saved cleanly.`, `${gateway.name} গেটওয়ে সংরক্ষিত হয়েছে।`),
        'success',
      );
    } catch (err) {
      this.toast.show(
        err instanceof Error ? err.message : this.i18n.bi('Unable to save custom gateway.', 'কাস্টম গেটওয়ে সংরক্ষণ করা যায়নি।'),
        'danger',
      );
    } finally {
      this.modalBusy.set(false);
    }
  }

  toggleCustomGatewayEnabled(id: string): void {
    this.customGateways.update((list) =>
      list.map((g) => (g.id === id ? { ...g, enabled: !g.enabled } : g)),
    );
    this.isDirty.set(true);
  }

  deleteCustomGateway(id: string): void {
    this.customGateways.update((list) => list.filter((g) => g.id !== id));
    this.isDirty.set(true);
  }

  // ==================== SAVE ALL CHANGES ====================

  async saveAllChanges(): Promise<void> {
    this.saving.set(true);
    try {
      await this.persistPaymentMethodsPublic(this.gatewayStatus());
      this.toast.show(
        this.i18n.bi('Payment gateways & COD rules saved.', 'পেমেন্ট গেটওয়ে ও COD নিয়মাবলী সংরক্ষিত হয়েছে।'),
        'success',
      );
    } catch (err) {
      this.toast.show(
        err instanceof Error ? err.message : this.i18n.bi('Unable to save changes.', 'পরিবর্তন সংরক্ষণ করা যায়নি।'),
        'danger',
      );
    } finally {
      this.saving.set(false);
    }
  }

  private async persistPaymentMethodsPublic(
    statusMap: {
      aamarpay?: GatewayPublicStatus;
      bkash?: GatewayPublicStatus;
      nagad?: GatewayPublicStatus;
      sslcommerz?: GatewayPublicStatus;
      banglaQr?: GatewayPublicStatus;
    },
  ): Promise<void> {
    const canAdvance = this.canUseAdvancePolicies();
    const cleanedRules: CodZoneRule[] = this.deliveryZones().map((z) => {
      const r = this.getZoneRule(z.zoneId);
      const safePolicy: CodZonePolicy =
        !canAdvance && r.policy !== 'NO_ADVANCE' ? 'NO_ADVANCE' : r.policy;
      return {
        zoneId: z.zoneId,
        policy: safePolicy,
        minOrderValue: r.minOrderValue ?? null,
        maxOrderValue: r.maxOrderValue ?? null,
      };
    });

    await this.tenantAdmin.updateTenantSettings({
      paymentMethodsPublic: {
        codEnabled: this.codEnabled(),
        aamarpayEnabled: this.hasGatewayFeature() && this.aamarpayEnabled() && Boolean(statusMap.aamarpay?.configured),
        bkashEnabled: this.hasGatewayFeature() && this.bkashEnabled() && Boolean(statusMap.bkash?.configured),
        nagadEnabled: this.hasGatewayFeature() && this.nagadEnabled() && Boolean(statusMap.nagad?.configured),
        sslcommerzEnabled: this.hasGatewayFeature() && this.sslcommerzEnabled() && Boolean(statusMap.sslcommerz?.configured),
        banglaQrEnabled: this.banglaQrEnabled() && this.isBanglaQrConfigured(),
        banglaQr: this.banglaQrConfig(),
        selfMfsEnabled: this.selfMfsEnabled() && this.activeSelfMfsCount() > 0,
        advanceDeliveryOnlyOnHighRisk: canAdvance && this.advanceHighRisk(),
        paymentNote: this.paymentNote().trim(),
        selfMfsAccounts: this.selfMfsAccounts(),
        customGateways: this.customGateways(),
        codZoneRules: cleanedRules,
        gatewayStatus: statusMap,
      },
    });
    this.isDirty.set(false);
  }
}
