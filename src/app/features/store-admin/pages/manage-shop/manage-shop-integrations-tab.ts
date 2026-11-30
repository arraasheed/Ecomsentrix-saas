import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, PLATFORM_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { GatewayPublicStatus, TenantSecrets } from '../../../../core/models/saas.models';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../../core/services/saas-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { TenantAdminService } from '../../services/tenant-admin.service';

type IntegrationModalType =
  | null
  | 'redx'
  | 'pathao'
  | 'steadfast'
  | 'carrybee'
  | 'meta_pixel'
  | 'tiktok_pixel'
  | 'gsc'
  | 'seo_catalog'
  | 'gtm'
  | 'ga4';

type CourierKey = 'redx' | 'pathao' | 'steadfast' | 'carrybee';

const COURIER_DEFAULT_URLS: Record<CourierKey, { PRODUCTION: string; SANDBOX: string }> = {
  redx: {
    PRODUCTION: 'https://openapi.redx.com.bd/v1.0.0-beta',
    SANDBOX: 'https://sandbox.redx.com.bd/v1.0.0-beta',
  },
  pathao: {
    PRODUCTION: 'https://api-hermes.pathao.com',
    SANDBOX: 'https://courier-api-sandbox.pathao.com',
  },
  steadfast: {
    PRODUCTION: 'https://portal.packzy.com/api/v1',
    SANDBOX: 'https://portal.packzy.com/api/v1',
  },
  carrybee: {
    PRODUCTION: 'https://developers.carrybee.com',
    SANDBOX: 'https://sandbox.carrybee.com',
  },
};

@Component({
  selector: 'app-manage-shop-integrations-tab',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeModal()',
  },
  template: `
    <div class="space-y-6 text-xs">
      <!-- ================================================================ -->
      <!-- CATEGORY 1: DELIVERY (Bangladesh Courier Partners)               -->
      <!-- ================================================================ -->
      <section class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-white/10 px-5 py-4">
          <div class="flex items-center gap-2.5">
            <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200">local_shipping</mat-icon>
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Delivery', 'ডেলিভারি কুরিয়ার') }}
              </h2>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Connect Bangladesh courier APIs for 1-click consignment booking and live tracking.', '১-ক্লিক পার্সেল বুকিং ও লাইভ ট্র্যাকিংয়ের জন্য বাংলাদেশের কুরিয়ার এপিআই যুক্ত করুন।') }}
              </p>
            </div>
          </div>

          @if (!hasFeature('courier_sync')) {
            <a
              [routerLink]="['/admin/feature-hub']"
              [queryParams]="{ unlock: 'courier_sync' }"
              class="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-[11px] font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">lock</mat-icon>
              <span>{{ i18n.bi('Unlock Courier Sync', 'কুরিয়ার সিঙ্ক আনলক') }}</span>
            </a>
          }
        </div>

        <div class="divide-y divide-slate-100 dark:divide-white/10">
          <!-- RedX -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white font-extrabold text-xs tracking-tight">
                RX
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">RedX</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Nationwide parcel delivery with automated pickup & webhook tracking.', 'অটো পিকআপ ও ওয়েবহুক ট্র্যাকিংসহ সারাদেশে পার্সেল ডেলিভারি।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(isCourierConnected('redx'))">
                {{ courierStatusLabel('redx') }}
              </span>
              @if (hasFeature('courier_sync')) {
                <button
                  type="button"
                  (click)="openCourierModal('redx')"
                  [class]="actionBtnClass(isCourierConnected('redx'))"
                >
                  {{ isCourierConnected('redx') ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'courier_sync' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>

          <!-- Pathao -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white font-extrabold text-xs tracking-tight">
                PT
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">Pathao Courier</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('OAuth 2.0 merchant courier integration for same-day & nationwide COD.', 'সেইম-ডে ও সারাদেশে ক্যাশ অন ডেলিভারির জন্য পাঠাও OAuth 2.0 এপিআই।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(isCourierConnected('pathao'))">
                {{ courierStatusLabel('pathao') }}
              </span>
              @if (hasFeature('courier_sync')) {
                <button
                  type="button"
                  (click)="openCourierModal('pathao')"
                  [class]="actionBtnClass(isCourierConnected('pathao'))"
                >
                  {{ isCourierConnected('pathao') ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'courier_sync' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>

          <!-- Steadfast -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white font-extrabold text-xs tracking-tight">
                SF
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">Steadfast Courier</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Fast COD booking, fraud ratio lookup and 64-district parcel delivery.', 'দ্রুত COD বুকিং, ফ্রড রেশিও চেক ও ৬৪ জেলায় কুরিয়ার ডেলিভারি।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(isCourierConnected('steadfast'))">
                {{ courierStatusLabel('steadfast') }}
              </span>
              @if (hasFeature('courier_sync')) {
                <button
                  type="button"
                  (click)="openCourierModal('steadfast')"
                  [class]="actionBtnClass(isCourierConnected('steadfast'))"
                >
                  {{ isCourierConnected('steadfast') ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'courier_sync' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>

          <!-- CarryBee -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 font-extrabold text-xs tracking-tight">
                CB
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">CarryBee</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Shipment, tracking & webhook-first courier API for e-commerce.', 'ই-কমার্সের জন্য আধুনিক শিপমেন্ট, ট্র্যাকিং ও ওয়েবহুক কুরিয়ার এপিআই।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(isCourierConnected('carrybee'))">
                {{ courierStatusLabel('carrybee') }}
              </span>
              @if (hasFeature('courier_sync')) {
                <button
                  type="button"
                  (click)="openCourierModal('carrybee')"
                  [class]="actionBtnClass(isCourierConnected('carrybee'))"
                >
                  {{ isCourierConnected('carrybee') ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'courier_sync' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- ================================================================ -->
      <!-- CATEGORY 2: MARKETING                                            -->
      <!-- ================================================================ -->
      <section class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] overflow-hidden">
        <div class="flex items-center gap-2.5 border-b border-slate-100 dark:border-white/10 px-5 py-4">
          <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200">campaign</mat-icon>
          <div>
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
              {{ i18n.bi('Marketing', 'মার্কেটিং ও অ্যাড ট্র্যাকিং') }}
            </h2>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Server-side Conversions API, ad pixels, search verification, and live catalog feeds.', 'সার্ভার-সাইড কনভার্সন এপিআই, অ্যাড পিক্সেল, সার্চ ভেরিফিকেশন ও ক্যাটালগ ফিড।') }}
            </p>
          </div>
        </div>

        <div class="divide-y divide-slate-100 dark:divide-white/10">
          <!-- Meta Pixel & Conversions API -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                <mat-icon class="!text-[20px] !w-5 !h-5">ads_click</mat-icon>
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">Meta Pixel &amp; Conversions API</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Track browser & server-side Purchase events with Pixel Isolate deduplication.', 'পিক্সেল আইসোলেট ডিডুপ্লিকেশনসহ ব্রাউজার ও সার্ভার-সাইড পারচেজ ট্র্যাকিং।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(metaPixelConnected())">
                {{ metaPixelConnected() ? i18n.bi('Connected', 'সংযুক্ত') + ' · ' + saas.activeTenant()?.pixelPublicConfig?.pixelId : i18n.bi('Not connected', 'সংযুক্ত নয়') }}
              </span>
              @if (hasFeature('meta_pixel_isolate')) {
                <button
                  type="button"
                  (click)="openMetaPixelModal()"
                  [class]="actionBtnClass(metaPixelConnected())"
                >
                  {{ metaPixelConnected() ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'meta_pixel_isolate' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>

          <!-- TikTok Pixel -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-extrabold text-xs">
                TT
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">TikTok Pixel &amp; Events API</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Measure TikTok ad conversions and optimize checkout audiences.', 'টিকটক অ্যাড কনভার্সন মেজারমেন্ট ও চেকআউট অডিয়েন্স অপটিমাইজেশন।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(tiktokConnected())">
                {{ tiktokConnected() ? i18n.bi('Connected', 'সংযুক্ত') : i18n.bi('Not connected', 'সংযুক্ত নয়') }}
              </span>
              @if (hasFeature('tiktok_pixel')) {
                <button
                  type="button"
                  (click)="openTikTokModal()"
                  [class]="actionBtnClass(tiktokConnected())"
                >
                  {{ tiktokConnected() ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'tiktok_pixel' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>

          <!-- Google Search Console -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
                <mat-icon class="!text-[20px] !w-5 !h-5">travel_explore</mat-icon>
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">Google Search Console</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Verify storefront ownership and submit your auto-updating XML sitemap to Google.', 'স্টোরফ্রন্ট ভেরিফাই করুন এবং অটো-আপডেটিং XML সাইটম্যাপ গুগলে সাবমিট করুন।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(gscConnected())">
                {{ gscConnected() ? i18n.bi('Connected', 'সংযুক্ত') : i18n.bi('Not connected', 'সংযুক্ত নয়') }}
              </span>
              @if (hasFeature('google_console')) {
                <button
                  type="button"
                  (click)="openGscModal()"
                  [class]="actionBtnClass(gscConnected())"
                >
                  {{ gscConnected() ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'google_console' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>

          <!-- SEO & Product Catalog -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white">
                <mat-icon class="!text-[20px] !w-5 !h-5">rss_feed</mat-icon>
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">{{ i18n.bi('SEO & Product Catalog', 'এসইও ও প্রোডাক্ট ক্যাটালগ') }}</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Live auto-updating Sitemap XML, Robots.txt, and Meta Commerce Catalog CSV feed.', 'অটো-আপডেটিং সাইটম্যাপ XML, Robots.txt এবং মেটা কমার্স ক্যাটালগ ফিড লিংক।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(hasFeature('facebook_catalog'))">
                {{ hasFeature('facebook_catalog') ? i18n.bi('Connected', 'চালু আছে') : i18n.bi('Locked', 'লক করা') }}
              </span>
              @if (hasFeature('facebook_catalog')) {
                <button
                  type="button"
                  (click)="openSeoCatalogModal()"
                  class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  {{ i18n.bi('View URLs', 'লিংক দেখুন') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'facebook_catalog' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- ================================================================ -->
      <!-- CATEGORY 3: ANALYTICS                                            -->
      <!-- ================================================================ -->
      <section class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] overflow-hidden">
        <div class="flex items-center gap-2.5 border-b border-slate-100 dark:border-white/10 px-5 py-4">
          <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200">analytics</mat-icon>
          <div>
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
              {{ i18n.bi('Analytics', 'অ্যানালিটিক্স') }}
            </h2>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Storefront-only analytics tags — never loaded inside your admin dashboard.', 'শুধুমাত্র স্টোরফ্রন্টে লোড হওয়া অ্যানালিটিক্স ট্যাগ — অ্যাডমিন প্যানেলে লোড হবে না।') }}
            </p>
          </div>
        </div>

        <div class="divide-y divide-slate-100 dark:divide-white/10">
          <!-- Google Tag Manager -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500 text-white font-extrabold text-xs">
                GTM
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">Google Tag Manager</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Deploy e-commerce dataLayer events and marketing scripts from one container.', 'একটি কন্টেইনার থেকেই ই-কমার্স ডেটা লেয়ার ও মার্কেটিং স্ক্রিপ্ট পরিচালনা করুন।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(gtmConnected())">
                {{ gtmConnected() ? i18n.bi('Connected', 'সংযুক্ত') + ' · ' + saas.activeTenant()?.marketingConfig?.gtmContainerId : i18n.bi('Not connected', 'সংযুক্ত নয়') }}
              </span>
              @if (hasFeature('gtm_datalayer')) {
                <button
                  type="button"
                  (click)="openGtmModal()"
                  [class]="actionBtnClass(gtmConnected())"
                >
                  {{ gtmConnected() ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'gtm_datalayer' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>

          <!-- Google Analytics (GA4) -->
          <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white font-extrabold text-xs">
                GA4
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-950 dark:text-white">Google Analytics (GA4)</p>
                <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                  {{ i18n.bi('Track storefront traffic, product views, checkout funnels and revenue.', 'স্টোরফ্রন্ট ভিজিটর, প্রোডাক্ট ভিউ, চেকআউট ফানেল ও বিক্রি ট্র্যাক করুন।') }}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-4 shrink-0">
              <span [class]="statusTextClass(ga4Connected())">
                {{ ga4Connected() ? i18n.bi('Connected', 'সংযুক্ত') + ' · ' + saas.activeTenant()?.marketingConfig?.ga4MeasurementId : i18n.bi('Not connected', 'সংযুক্ত নয়') }}
              </span>
              @if (hasFeature('gtm_datalayer')) {
                <button
                  type="button"
                  (click)="openGa4Modal()"
                  [class]="actionBtnClass(ga4Connected())"
                >
                  {{ ga4Connected() ? i18n.bi('Configure', 'কনফিগার') : i18n.bi('Connect', 'কানেক্ট') }}
                </button>
              } @else {
                <a
                  [routerLink]="['/admin/feature-hub']"
                  [queryParams]="{ unlock: 'gtm_datalayer' }"
                  class="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                  <span>{{ i18n.bi('Unlock', 'আনলক') }}</span>
                </a>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- ================================================================ -->
      <!-- CATEGORY 4: EMAIL                                                -->
      <!-- ================================================================ -->
      <section class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] overflow-hidden">
        <div class="flex items-center gap-2.5 border-b border-slate-100 dark:border-white/10 px-5 py-4">
          <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200">mail</mat-icon>
          <div>
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.bi('Email', 'ইমেইল মার্কেটিং') }}</h2>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Automated audience sync and post-purchase email marketing.', 'অটোমেটেড অডিয়েন্স সিঙ্ক ও ইমেইল ক্যাম্পেইন।') }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-4 px-5 py-4 opacity-80">
          <div class="flex items-center gap-3.5 min-w-0 flex-1">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs">
              MC
            </div>
            <div class="min-w-0">
              <p class="font-bold text-slate-950 dark:text-white">Mailchimp</p>
              <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400 truncate">
                {{ i18n.bi('Sync customers, abandoned carts, and promotional newsletters.', 'কাস্টমার, অ্যাবান্ডন্ড কার্ট ও নিউজলেটার অটো-সিঙ্ক।') }}
              </p>
            </div>
          </div>
          <span class="text-[11.5px] font-semibold text-slate-400 dark:text-neutral-500 whitespace-nowrap">
            {{ i18n.bi('Coming soon', 'শীঘ্রই আসছে') }}
          </span>
        </div>
      </section>

      <!-- ================================================================ -->
      <!-- MODALS                                                           -->
      <!-- ================================================================ -->
      @if (activeModal(); as modal) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            (click)="closeModal()"
            class="fixed inset-0 bg-black/60 backdrop-blur-xs"
          ></button>

          <div
            role="dialog"
            aria-modal="true"
            class="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] shadow-2xl overflow-hidden"
          >
            <!-- COURIER MODALS (RedX, Pathao, Steadfast, CarryBee) -->
            @if (modal === 'redx' || modal === 'pathao' || modal === 'steadfast' || modal === 'carrybee') {
              <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('Connect ' + courierLabel(modal), courierLabel(modal) + ' কানেক্ট করুন') }}
                  </h3>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Credentials are stored in your isolated private vault — never exposed on storefront.', 'আপনার এপিআই ক্রেডেনশিয়াল প্রাইভেট ভল্টে সুরক্ষিত থাকে — স্টোরফ্রন্টে কখনো দৃশ্যমান হয় না।') }}
                  </p>
                </div>
                <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                  <mat-icon>close</mat-icon>
                </button>
              </div>

              <form [formGroup]="courierForm" (ngSubmit)="saveCourierModal(modal)" class="flex-1 overflow-y-auto p-5 space-y-4">
                <div class="grid gap-3 sm:grid-cols-2">
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Environment', 'এনভায়রনমেন্ট') }}</span>
                    <select
                      formControlName="environment"
                      (change)="onCourierEnvChange(modal)"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#161a24] px-3 py-2 text-xs text-slate-950 dark:text-white focus:outline-none"
                    >
                      <option value="PRODUCTION">{{ i18n.bi('Production (Live)', 'প্রোডাকশন (লাইভ)') }}</option>
                      <option value="SANDBOX">{{ i18n.bi('Sandbox (Test)', 'স্যান্ডবক্স (টেস্ট)') }}</option>
                    </select>
                  </label>

                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('API Base URL', 'এপিআই বেস ইউআরএল') }}</span>
                    <input
                      formControlName="baseUrl"
                      maxlength="200"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 font-mono text-[11.5px] text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                </div>

                @if (modal === 'redx') {
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Bearer Token', 'বেয়ারার টোকেন') }}</span>
                    <input
                      formControlName="redxBearerToken"
                      [type]="showSecrets() ? 'text' : 'password'"
                      maxlength="512"
                      placeholder="Enter your RedX API Bearer Token"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                }

                @if (modal === 'pathao') {
                  <div class="grid gap-3 sm:grid-cols-2">
                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>Client ID</span>
                      <input
                        formControlName="pathaoClientId"
                        maxlength="160"
                        placeholder="Pathao Client ID"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>
                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>Client Secret</span>
                      <input
                        formControlName="pathaoClientSecret"
                        [type]="showSecrets() ? 'text' : 'password'"
                        maxlength="256"
                        placeholder="Pathao Client Secret"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>
                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>{{ i18n.bi('Username (Email)', 'ইউজারনেম (ইমেইল)') }}</span>
                      <input
                        formControlName="pathaoUsername"
                        type="email"
                        maxlength="160"
                        placeholder="merchant@store.com"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>
                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>{{ i18n.bi('Password', 'পাসওয়ার্ড') }}</span>
                      <input
                        formControlName="pathaoPassword"
                        [type]="showSecrets() ? 'text' : 'password'"
                        maxlength="256"
                        placeholder="Merchant Password"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>
                  </div>
                }

                @if (modal === 'steadfast') {
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>API Key</span>
                    <input
                      formControlName="steadfastApiKey"
                      maxlength="256"
                      placeholder="Enter your Steadfast API Key"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>Secret Key</span>
                    <input
                      formControlName="steadfastSecretKey"
                      [type]="showSecrets() ? 'text' : 'password'"
                      maxlength="256"
                      placeholder="Enter your Steadfast Secret Key"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                }

                @if (modal === 'carrybee') {
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>Client-ID</span>
                    <input
                      formControlName="carrybeeClientId"
                      maxlength="160"
                      placeholder="Enter your Client-ID"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>Client-Secret</span>
                    <input
                      formControlName="carrybeeClientSecret"
                      [type]="showSecrets() ? 'text' : 'password'"
                      maxlength="256"
                      placeholder="Enter your Client-Secret"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>Client-Context</span>
                    <input
                      formControlName="carrybeeClientContext"
                      maxlength="256"
                      placeholder="Enter your Client-Context"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                  <p class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3 text-[11px] text-slate-600 dark:text-neutral-300">
                    {{ i18n.bi('All three values come from your CarryBee dashboard under "API Credentials". Your secret is kept server-side only after save.', 'এই তিনটি তথ্য আপনার CarryBee ড্যাশবোর্ডের "API Credentials" থেকে পাওয়া যাবে। সেভ করার পর সিক্রেট নিরাপদ ভল্টে সংরক্ষিত থাকবে।') }}
                  </p>
                }

                <div class="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    (click)="showSecrets.set(!showSecrets())"
                    class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">{{ showSecrets() ? 'visibility_off' : 'visibility' }}</mat-icon>
                    <span>{{ showSecrets() ? i18n.bi('Hide secrets', 'সিক্রেট লুকান') : i18n.bi('Show secrets', 'সিক্রেট দেখুন') }}</span>
                  </button>

                  @if (isCourierConnected(modal)) {
                    <button
                      type="button"
                      [disabled]="saving()"
                      (click)="disconnectCourier(modal)"
                      class="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
                    >
                      {{ i18n.bi('Disconnect', 'ডিসকানেক্ট করুন') }}
                    </button>
                  }
                </div>

                <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                  <button
                    type="button"
                    (click)="closeModal()"
                    class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
                  >
                    {{ i18n.bi('Cancel', 'বাতিল') }}
                  </button>
                  <button
                    type="submit"
                    [disabled]="saving()"
                    class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Connect Integration', 'ইন্টিগ্রেশন সেভ করুন') }}
                  </button>
                </div>
              </form>
            }

            <!-- META PIXEL & CAPI MODAL -->
            @if (modal === 'meta_pixel') {
              <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">Meta Pixel &amp; Conversions API</h3>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Synced with your Pixel Isolate PRO engine for fake-order-free Meta Ads optimization.', 'ফেক অর্ডারমুক্ত মেটা অ্যাডস অপটিমাইজেশনের জন্য পিক্সেল আইসোলেট প্রো-এর সাথে সিঙ্ক।') }}
                  </p>
                </div>
                <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                  <mat-icon>close</mat-icon>
                </button>
              </div>

              <form [formGroup]="metaPixelForm" (ngSubmit)="saveMetaPixel()" class="flex-1 overflow-y-auto p-5 space-y-4">
                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>Meta Pixel ID</span>
                  <input
                    formControlName="pixelId"
                    maxlength="64"
                    placeholder="e.g. 123456789012345"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>{{ i18n.bi('Conversions API Access Token (Optional)', 'কনভার্সন এপিআই অ্যাক্সেস টোকেন (ঐচ্ছিক)') }}</span>
                  <input
                    formControlName="metaCapiAccessToken"
                    [type]="showSecrets() ? 'text' : 'password'"
                    maxlength="512"
                    placeholder="EAAG..."
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                  <span class="mt-1 block text-[10.5px] font-normal text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Enables server-side Purchase & InitiateCheckout event deduplication.', 'সার্ভার-সাইড Purchase ও InitiateCheckout ইভেন্ট ডিডুপ্লিকেশন চালু করে।') }}
                  </span>
                </label>

                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>{{ i18n.bi('Test Event Code (Optional)', 'টেস্ট ইভেন্ট কোড (ঐচ্ছিক)') }}</span>
                  <input
                    formControlName="metaTestEventCode"
                    maxlength="64"
                    placeholder="TEST12345"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <!-- Catalog Feed Copy Box -->
                <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3.5 space-y-1.5">
                  <span class="font-semibold text-slate-800 dark:text-neutral-200 block">
                    {{ i18n.bi('Product Catalog Feed URL', 'প্রোডাক্ট ক্যাটালগ ফিড ইউআরএল') }}
                  </span>
                  <div class="flex items-center gap-2">
                    <input
                      readonly
                      [value]="catalogFeedUrl()"
                      class="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:text-neutral-300"
                    />
                    <button
                      type="button"
                      (click)="copyUrl(catalogFeedUrl(), 'Catalog Feed URL')"
                      class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white hover:bg-slate-50"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                      <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                    </button>
                  </div>
                </div>

                <div class="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    (click)="showSecrets.set(!showSecrets())"
                    class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">{{ showSecrets() ? 'visibility_off' : 'visibility' }}</mat-icon>
                    <span>{{ showSecrets() ? i18n.bi('Hide token', 'টোকেন লুকান') : i18n.bi('Show token', 'টোকেন দেখুন') }}</span>
                  </button>
                  <a
                    routerLink="/admin/pixel-isolate"
                    (click)="closeModal()"
                    class="inline-flex items-center gap-1 text-[11px] font-semibold text-[#032679] dark:text-orange-400 hover:underline"
                  >
                    <span>{{ i18n.bi('Advanced Pixel Isolate PRO', 'পিক্সেল আইসোলেট প্রো খুলুন') }}</span>
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">north_east</mat-icon>
                  </a>
                </div>

                <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                  <button type="button" (click)="closeModal()" class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                    {{ i18n.bi('Cancel', 'বাতিল') }}
                  </button>
                  <button type="submit" [disabled]="saving()" class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
                    {{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Meta Pixel', 'মেটা পিক্সেল সেভ করুন') }}
                  </button>
                </div>
              </form>
            }

            <!-- TIKTOK PIXEL MODAL -->
            @if (modal === 'tiktok_pixel') {
              <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">TikTok Pixel &amp; Events API</h3>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Track TikTok Ads storefront events and server-side purchase conversions.', 'টিকটক অ্যাডের স্টোরফ্রন্ট ইভেন্ট ও সার্ভার-সাইড পারচেজ ট্র্যাক করুন।') }}
                  </p>
                </div>
                <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                  <mat-icon>close</mat-icon>
                </button>
              </div>

              <form [formGroup]="tiktokForm" (ngSubmit)="saveTikTok()" class="flex-1 overflow-y-auto p-5 space-y-4">
                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>TikTok Pixel ID</span>
                  <input
                    formControlName="tiktokPixelId"
                    maxlength="80"
                    placeholder="e.g. C9ABCDEF12345678"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>{{ i18n.bi('Events API Access Token (Optional)', 'ইভেন্টস এপিআই অ্যাক্সেস টোকেন (ঐচ্ছিক)') }}</span>
                  <input
                    formControlName="tiktokAccessToken"
                    [type]="showSecrets() ? 'text' : 'password'"
                    maxlength="512"
                    placeholder="TikTok Events API Token"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>{{ i18n.bi('Test Event Code (Optional)', 'টেস্ট ইভেন্ট কোড (ঐচ্ছিক)') }}</span>
                  <input
                    formControlName="tiktokTestEventCode"
                    maxlength="64"
                    placeholder="TEST12345"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <div class="flex items-center justify-between gap-2 pt-1">
                  <label class="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-neutral-200 cursor-pointer">
                    <input type="checkbox" formControlName="tiktokTestMode" class="rounded border-slate-300 accent-[#032679]" />
                    <span>{{ i18n.bi('Enable test mode', 'টেস্ট মোড চালু করুন') }}</span>
                  </label>
                  <button
                    type="button"
                    (click)="showSecrets.set(!showSecrets())"
                    class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">{{ showSecrets() ? 'visibility_off' : 'visibility' }}</mat-icon>
                    <span>{{ showSecrets() ? i18n.bi('Hide', 'লুকান') : i18n.bi('Show', 'দেখুন') }}</span>
                  </button>
                </div>

                <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                  <button type="button" (click)="closeModal()" class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                    {{ i18n.bi('Cancel', 'বাতিল') }}
                  </button>
                  <button type="submit" [disabled]="saving()" class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
                    {{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save TikTok Pixel', 'টিকটক পিক্সেল সেভ করুন') }}
                  </button>
                </div>
              </form>
            }

            <!-- GOOGLE SEARCH CONSOLE MODAL -->
            @if (modal === 'gsc') {
              <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">Google Search Console</h3>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Verify store ownership with a meta tag and submit your live sitemap URL.', 'মেটা ট্যাগ দিয়ে স্টোর ভেরিফাই করুন এবং গুগলে সাইটম্যাপ ইউআরএল সাবমিট করুন।') }}
                  </p>
                </div>
                <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                  <mat-icon>close</mat-icon>
                </button>
              </div>

              <form [formGroup]="gscForm" (ngSubmit)="saveGsc()" class="flex-1 overflow-y-auto p-5 space-y-4">
                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>{{ i18n.bi('HTML Verification Meta Tag or Content Token', 'ভেরিফিকেশন মেটা ট্যাগ অথবা টোকেন') }}</span>
                  <input
                    formControlName="googleSiteVerification"
                    maxlength="240"
                    placeholder="google-site-verification token or full <meta ...> tag"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                  <span class="mt-1 block text-[10.5px] font-normal text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Paste the HTML tag from Google Search Console -> Settings -> Ownership verification.', 'Google Search Console -> Settings -> Ownership verification থেকে HTML ট্যাগটি পেস্ট করুন।') }}
                  </span>
                </label>

                <div class="space-y-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3.5">
                  <div>
                    <span class="font-semibold text-slate-800 dark:text-neutral-200 block mb-1">Sitemap URL</span>
                    <div class="flex items-center gap-2">
                      <input readonly [value]="sitemapUrl()" class="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:text-neutral-300" />
                      <button type="button" (click)="copyUrl(sitemapUrl(), 'Sitemap URL')" class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white">
                        {{ i18n.bi('Copy', 'কপি') }}
                      </button>
                    </div>
                  </div>
                  <div>
                    <span class="font-semibold text-slate-800 dark:text-neutral-200 block mb-1">Robots Directive URL</span>
                    <div class="flex items-center gap-2">
                      <input readonly [value]="robotsUrl()" class="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:text-neutral-300" />
                      <button type="button" (click)="copyUrl(robotsUrl(), 'Robots URL')" class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white">
                        {{ i18n.bi('Copy', 'কপি') }}
                      </button>
                    </div>
                  </div>
                </div>

                <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                  <button type="button" (click)="closeModal()" class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                    {{ i18n.bi('Cancel', 'বাতিল') }}
                  </button>
                  <button type="submit" [disabled]="saving()" class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
                    {{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Verification', 'ভেরিফিকেশন সেভ করুন') }}
                  </button>
                </div>
              </form>
            }

            <!-- SEO & PRODUCT CATALOG URLs MODAL -->
            @if (modal === 'seo_catalog') {
              <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                    {{ i18n.bi('SEO & Product Catalog URLs', 'এসইও এবং প্রোডাক্ট ক্যাটালগ লিংক') }}
                  </h3>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Auto-generated live endpoints that stay synced as you add or edit products.', 'পণ্য যোগ বা আপডেট করলে এই লাইভ লিংকগুলো স্বয়ংক্রিয়ভাবে আপডেট হয়।') }}
                  </p>
                </div>
                <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                  <mat-icon>close</mat-icon>
                </button>
              </div>

              <div class="flex-1 overflow-y-auto p-5 space-y-4">
                <!-- Sitemap -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-slate-900 dark:text-white">Sitemap XML URL</span>
                    <a [href]="sitemapUrl()" target="_blank" rel="noopener noreferrer" class="text-[11px] font-semibold text-[#032679] dark:text-orange-400 hover:underline">
                      {{ i18n.bi('Open ↗', 'খুলুন ↗') }}
                    </a>
                  </div>
                  <div class="flex items-center gap-2">
                    <input readonly [value]="sitemapUrl()" class="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-3 py-2 font-mono text-[11px] text-slate-700 dark:text-neutral-300" />
                    <button type="button" (click)="copyUrl(sitemapUrl(), 'Sitemap XML URL')" class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-3 py-2 text-[11px] font-semibold text-slate-800 dark:text-white">
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                      <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                    </button>
                  </div>
                </div>

                <!-- Robots -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-slate-900 dark:text-white">Robots Directive URL</span>
                    <a [href]="robotsUrl()" target="_blank" rel="noopener noreferrer" class="text-[11px] font-semibold text-[#032679] dark:text-orange-400 hover:underline">
                      {{ i18n.bi('Open ↗', 'খুলুন ↗') }}
                    </a>
                  </div>
                  <div class="flex items-center gap-2">
                    <input readonly [value]="robotsUrl()" class="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-3 py-2 font-mono text-[11px] text-slate-700 dark:text-neutral-300" />
                    <button type="button" (click)="copyUrl(robotsUrl(), 'Robots URL')" class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-3 py-2 text-[11px] font-semibold text-slate-800 dark:text-white">
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                      <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                    </button>
                  </div>
                </div>

                <!-- Facebook Catalog Feed -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-slate-900 dark:text-white">Facebook / Meta Product Data Feed</span>
                    <a [href]="catalogFeedUrl()" target="_blank" rel="noopener noreferrer" class="text-[11px] font-semibold text-[#032679] dark:text-orange-400 hover:underline">
                      {{ i18n.bi('Download ↗', 'ডাউনলোড ↗') }}
                    </a>
                  </div>
                  <div class="flex items-center gap-2">
                    <input readonly [value]="catalogFeedUrl()" class="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-3 py-2 font-mono text-[11px] text-slate-700 dark:text-neutral-300" />
                    <button type="button" (click)="copyUrl(catalogFeedUrl(), 'Facebook Catalog Feed URL')" class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-3 py-2 text-[11px] font-semibold text-slate-800 dark:text-white">
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                      <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                    </button>
                  </div>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Paste this URL into Meta Commerce Manager -> Catalog -> Data Sources -> Scheduled Feed.', 'Meta Commerce Manager -> Catalog -> Data Sources -> Scheduled Feed-এ এই লিংকটি দিন।') }}
                  </p>
                </div>

                <div class="flex items-center justify-end border-t border-slate-200 dark:border-white/10 pt-4">
                  <button type="button" (click)="closeModal()" class="rounded-xl bg-slate-900 dark:bg-white px-5 py-2 text-xs font-semibold text-white dark:text-slate-950">
                    {{ i18n.bi('Done', 'সম্পন্ন') }}
                  </button>
                </div>
              </div>
            }

            <!-- GOOGLE TAG MANAGER MODAL -->
            @if (modal === 'gtm') {
              <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">Google Tag Manager</h3>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Injects your GTM container strictly on your public storefront.', 'শুধুমাত্র আপনার পাবলিক স্টোরফ্রন্টে GTM কন্টেইনার লোড হবে।') }}
                  </p>
                </div>
                <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                  <mat-icon>close</mat-icon>
                </button>
              </div>

              <form [formGroup]="gtmForm" (ngSubmit)="saveGtm()" class="flex-1 overflow-y-auto p-5 space-y-4">
                <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-3">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Enable on storefront', 'স্টোরফ্রন্টে চালু করুন') }}</p>
                    <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Never loads on admin dashboard pages.', 'অ্যাডমিন ড্যাশবোর্ডে কখনো লোড হবে না।') }}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    [attr.aria-checked]="gtmForm.controls.gtmEnabled.value"
                    (click)="gtmForm.controls.gtmEnabled.setValue(!gtmForm.controls.gtmEnabled.value)"
                    [class]="toggleTrackClass(gtmForm.controls.gtmEnabled.value)"
                  >
                    <span [class]="toggleKnobClass(gtmForm.controls.gtmEnabled.value)"></span>
                  </button>
                </div>

                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>Container ID</span>
                  <input
                    formControlName="gtmContainerId"
                    maxlength="32"
                    placeholder="GTM-XXXXXXX"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <label class="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-neutral-200 cursor-pointer">
                  <input type="checkbox" formControlName="gtmManageMetaPixel" class="rounded border-slate-300 accent-[#032679]" />
                  <span>{{ i18n.bi('Manage Meta Pixel tags inside GTM container', 'GTM কন্টেইনারের মাধ্যমে মেটা পিক্সেল পরিচালনা করুন') }}</span>
                </label>

                <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                  <button type="button" (click)="closeModal()" class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                    {{ i18n.bi('Cancel', 'বাতিল') }}
                  </button>
                  <button type="submit" [disabled]="saving()" class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
                    {{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save GTM', 'GTM সেভ করুন') }}
                  </button>
                </div>
              </form>
            }

            <!-- GOOGLE ANALYTICS (GA4) MODAL -->
            @if (modal === 'ga4') {
              <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">Google Analytics (GA4)</h3>
                  <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Track real-time traffic and e-commerce revenue on your storefront.', 'আপনার স্টোরফ্রন্টের লাইভ ভিজিটর ও বিক্রি গুগল অ্যানালিটিক্সে ট্র্যাক করুন।') }}
                  </p>
                </div>
                <button type="button" (click)="closeModal()" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                  <mat-icon>close</mat-icon>
                </button>
              </div>

              <form [formGroup]="ga4Form" (ngSubmit)="saveGa4()" class="flex-1 overflow-y-auto p-5 space-y-4">
                <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-3">
                  <div>
                    <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Enable on storefront', 'স্টোরফ্রন্টে চালু করুন') }}</p>
                    <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Storefront only — never tracks admin sessions.', 'শুধু স্টোরফ্রন্টের জন্য — অ্যাডমিন সেশন ট্র্যাক করবে না।') }}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    [attr.aria-checked]="ga4Form.controls.ga4Enabled.value"
                    (click)="ga4Form.controls.ga4Enabled.setValue(!ga4Form.controls.ga4Enabled.value)"
                    [class]="toggleTrackClass(ga4Form.controls.ga4Enabled.value)"
                  >
                    <span [class]="toggleKnobClass(ga4Form.controls.ga4Enabled.value)"></span>
                  </button>
                </div>

                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>Measurement ID (GA4)</span>
                  <input
                    formControlName="ga4MeasurementId"
                    maxlength="32"
                    placeholder="G-XXXXXXXXXX"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                  <button type="button" (click)="closeModal()" class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                    {{ i18n.bi('Cancel', 'বাতিল') }}
                  </button>
                  <button type="submit" [disabled]="saving()" class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
                    {{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save GA4', 'GA4 সেভ করুন') }}
                  </button>
                </div>
              </form>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class ManageShopIntegrationsTab {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly activeModal = signal<IntegrationModalType>(null);
  readonly saving = signal(false);
  readonly showSecrets = signal(false);

  readonly courierForm = this.fb.nonNullable.group({
    environment: ['PRODUCTION' as 'PRODUCTION' | 'SANDBOX'],
    baseUrl: ['', [Validators.maxLength(200)]],
    redxBearerToken: ['', [Validators.maxLength(512)]],
    pathaoClientId: ['', [Validators.maxLength(160)]],
    pathaoClientSecret: ['', [Validators.maxLength(256)]],
    pathaoUsername: ['', [Validators.maxLength(160)]],
    pathaoPassword: ['', [Validators.maxLength(256)]],
    steadfastApiKey: ['', [Validators.maxLength(256)]],
    steadfastSecretKey: ['', [Validators.maxLength(256)]],
    carrybeeClientId: ['', [Validators.maxLength(160)]],
    carrybeeClientSecret: ['', [Validators.maxLength(256)]],
    carrybeeClientContext: ['', [Validators.maxLength(256)]],
  });

  readonly metaPixelForm = this.fb.nonNullable.group({
    pixelId: ['', [Validators.maxLength(64)]],
    metaCapiAccessToken: ['', [Validators.maxLength(512)]],
    metaTestEventCode: ['', [Validators.maxLength(64)]],
  });

  readonly tiktokForm = this.fb.nonNullable.group({
    tiktokPixelId: ['', [Validators.maxLength(80)]],
    tiktokAccessToken: ['', [Validators.maxLength(512)]],
    tiktokTestEventCode: ['', [Validators.maxLength(64)]],
    tiktokTestMode: [false],
  });

  readonly gscForm = this.fb.nonNullable.group({
    googleSiteVerification: ['', [Validators.maxLength(240)]],
  });

  readonly gtmForm = this.fb.nonNullable.group({
    gtmEnabled: [false],
    gtmContainerId: ['', [Validators.maxLength(32)]],
    gtmManageMetaPixel: [false],
  });

  readonly ga4Form = this.fb.nonNullable.group({
    ga4Enabled: [false],
    ga4MeasurementId: ['', [Validators.maxLength(32)]],
  });

  private readonly originUrl = computed(() => {
    if (isPlatformBrowser(this.platformId)) {
      return this.doc.defaultView?.location.origin || 'https://ecomsentrix.com';
    }
    return 'https://ecomsentrix.com';
  });

  private readonly storeSlug = computed(() => this.saas.activeTenant()?.slug || 'my-store');

  readonly sitemapUrl = computed(() => `${this.originUrl()}/api/v1/seo/${this.storeSlug()}/sitemap.xml`);
  readonly robotsUrl = computed(() => `${this.originUrl()}/api/v1/seo/${this.storeSlug()}/robots.txt`);
  readonly catalogFeedUrl = computed(() => `${this.originUrl()}/api/v1/catalog/${this.storeSlug()}/feed.csv`);

  readonly metaPixelConnected = computed(() => Boolean(this.saas.activeTenant()?.pixelPublicConfig?.pixelId?.trim()));
  readonly tiktokConnected = computed(() => Boolean(this.saas.activeTenant()?.marketingConfig?.tiktokPixelId?.trim()));
  readonly gscConnected = computed(() => Boolean(this.saas.activeTenant()?.marketingConfig?.googleSiteVerification?.trim()));
  readonly gtmConnected = computed(() => {
    const mc = this.saas.activeTenant()?.marketingConfig;
    return Boolean(mc?.gtmContainerId?.trim() && mc?.gtmEnabled !== false);
  });
  readonly ga4Connected = computed(() => {
    const mc = this.saas.activeTenant()?.marketingConfig;
    return Boolean(mc?.ga4MeasurementId?.trim() && mc?.ga4Enabled !== false);
  });

  hasFeature(key: string): boolean {
    return this.saas.effectiveFeatureKeys().has(key);
  }

  isCourierConnected(key: CourierKey): boolean {
    const t = this.saas.activeTenant();
    const s = this.tenantAdmin.secrets();
    if (t?.marketingConfig?.courierPublicStatus?.[key]?.configured) return true;
    if (key === 'steadfast' && s?.steadfastApiKey) return true;
    if (key === 'pathao' && s?.pathaoClientId) return true;
    if (key === 'redx' && s?.redxBearerToken) return true;
    if (key === 'carrybee' && s?.carrybeeClientId) return true;
    return false;
  }

  courierStatusLabel(key: CourierKey): string {
    if (!this.isCourierConnected(key)) {
      return this.i18n.bi('Not connected', 'সংযুক্ত নয়');
    }
    const env = this.saas.activeTenant()?.marketingConfig?.courierPublicStatus?.[key]?.environment || 'PRODUCTION';
    return `${this.i18n.bi('Connected', 'সংযুক্ত')} · ${env === 'SANDBOX' ? 'Sandbox' : 'Live'}`;
  }

  courierLabel(key: CourierKey): string {
    switch (key) {
      case 'redx':
        return 'RedX';
      case 'pathao':
        return 'Pathao';
      case 'steadfast':
        return 'Steadfast';
      case 'carrybee':
        return 'CarryBee';
    }
  }

  statusTextClass(connected: boolean): string {
    return (
      'text-[11.5px] font-semibold whitespace-nowrap ' +
      (connected ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500')
    );
  }

  actionBtnClass(connected: boolean): string {
    return (
      'rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ' +
      (connected
        ? 'border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/15'
        : 'bg-[#032679] dark:bg-[#f37700] text-white hover:opacity-90')
    );
  }

  toggleTrackClass(on: boolean): string {
    return (
      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none ' +
      (on ? 'bg-[#032679] dark:bg-[#f37700]' : 'bg-slate-300 dark:bg-white/20')
    );
  }

  toggleKnobClass(on: boolean): string {
    return (
      'inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ' +
      (on ? 'translate-x-5.5' : 'translate-x-1')
    );
  }

  closeModal(): void {
    this.activeModal.set(null);
    this.showSecrets.set(false);
  }

  openCourierModal(key: CourierKey): void {
    const t = this.saas.activeTenant();
    const s = this.tenantAdmin.secrets();
    const st = t?.marketingConfig?.courierPublicStatus?.[key];
    const env: 'PRODUCTION' | 'SANDBOX' = st?.environment === 'SANDBOX' ? 'SANDBOX' : 'PRODUCTION';
    this.courierForm.reset({
      environment: env,
      baseUrl: st?.baseUrl || COURIER_DEFAULT_URLS[key][env],
      redxBearerToken: s?.redxBearerToken || '',
      pathaoClientId: s?.pathaoClientId || '',
      pathaoClientSecret: s?.pathaoClientSecret || '',
      pathaoUsername: s?.pathaoUsername || '',
      pathaoPassword: s?.pathaoPassword || '',
      steadfastApiKey: s?.steadfastApiKey || '',
      steadfastSecretKey: s?.steadfastSecretKey || '',
      carrybeeClientId: s?.carrybeeClientId || '',
      carrybeeClientSecret: s?.carrybeeClientSecret || '',
      carrybeeClientContext: s?.carrybeeClientContext || '',
    });
    this.showSecrets.set(false);
    this.activeModal.set(key);
  }

  onCourierEnvChange(key: CourierKey): void {
    const env = this.courierForm.controls.environment.value;
    this.courierForm.controls.baseUrl.setValue(COURIER_DEFAULT_URLS[key][env]);
  }

  private mergedMarketingConfig(overrides: Record<string, unknown>) {
    const mc = this.saas.activeTenant()?.marketingConfig;
    return {
      tiktokPixelId: mc?.tiktokPixelId ?? '',
      tiktokTestMode: mc?.tiktokTestMode ?? false,
      gtmContainerId: mc?.gtmContainerId ?? '',
      gtmManageMetaPixel: mc?.gtmManageMetaPixel ?? false,
      facebookCatalogEnabled: mc?.facebookCatalogEnabled ?? true,
      googleSiteVerification: mc?.googleSiteVerification ?? '',
      socialLoginGoogleEnabled: mc?.socialLoginGoogleEnabled ?? false,
      socialLoginFacebookAppId: mc?.socialLoginFacebookAppId ?? '',
      ...mc,
      ...overrides,
    };
  }

  async saveCourierModal(key: CourierKey): Promise<void> {
    if (this.saving()) return;
    const v = this.courierForm.getRawValue();
    const secretPatch: Partial<TenantSecrets> = {};
    let hasCredentials = false;

    if (key === 'redx') {
      const token = v.redxBearerToken.trim();
      secretPatch.redxBearerToken = token;
      hasCredentials = token.length > 0;
    } else if (key === 'pathao') {
      secretPatch.pathaoClientId = v.pathaoClientId.trim();
      secretPatch.pathaoClientSecret = v.pathaoClientSecret.trim();
      secretPatch.pathaoUsername = v.pathaoUsername.trim();
      secretPatch.pathaoPassword = v.pathaoPassword.trim();
      hasCredentials = Boolean(secretPatch.pathaoClientId && secretPatch.pathaoClientSecret);
    } else if (key === 'steadfast') {
      secretPatch.steadfastApiKey = v.steadfastApiKey.trim();
      secretPatch.steadfastSecretKey = v.steadfastSecretKey.trim();
      hasCredentials = Boolean(secretPatch.steadfastApiKey && secretPatch.steadfastSecretKey);
    } else if (key === 'carrybee') {
      secretPatch.carrybeeClientId = v.carrybeeClientId.trim();
      secretPatch.carrybeeClientSecret = v.carrybeeClientSecret.trim();
      secretPatch.carrybeeClientContext = v.carrybeeClientContext.trim();
      hasCredentials = Boolean(secretPatch.carrybeeClientId && secretPatch.carrybeeClientSecret);
    }

    if (!hasCredentials) {
      this.toast.show(
        this.i18n.bi('Missing credentials', 'ক্রেডেনশিয়াল প্রয়োজন'),
        this.i18n.bi('Please enter the required API credentials before connecting.', 'কানেক্ট করার আগে প্রয়োজনীয় এপিআই তথ্য দিন।'),
        'warning',
      );
      return;
    }

    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSecrets(secretPatch);
      const curStatuses = this.saas.activeTenant()?.marketingConfig?.courierPublicStatus ?? {};
      const nextStatus: GatewayPublicStatus = {
        configured: true,
        environment: v.environment,
        baseUrl: v.baseUrl.trim() || COURIER_DEFAULT_URLS[key][v.environment],
        updatedAt: new Date().toISOString(),
      };
      await this.tenantAdmin.updateTenantSettings({
        marketingConfig: this.mergedMarketingConfig({
          courierPublicStatus: {
            ...curStatuses,
            [key]: nextStatus,
          },
        }),
      });
      this.toast.show(
        this.i18n.bi(`${this.courierLabel(key)} connected`, `${this.courierLabel(key)} সংযুক্ত হয়েছে`),
        undefined,
        'success',
      );
      this.closeModal();
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Connection failed', 'সংযোগ ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async disconnectCourier(key: CourierKey): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const secretPatch: Partial<TenantSecrets> = {};
      if (key === 'redx') secretPatch.redxBearerToken = '';
      if (key === 'pathao') {
        secretPatch.pathaoClientId = '';
        secretPatch.pathaoClientSecret = '';
        secretPatch.pathaoUsername = '';
        secretPatch.pathaoPassword = '';
      }
      if (key === 'steadfast') {
        secretPatch.steadfastApiKey = '';
        secretPatch.steadfastSecretKey = '';
      }
      if (key === 'carrybee') {
        secretPatch.carrybeeClientId = '';
        secretPatch.carrybeeClientSecret = '';
        secretPatch.carrybeeClientContext = '';
      }
      await this.tenantAdmin.updateTenantSecrets(secretPatch);
      const curStatuses = this.saas.activeTenant()?.marketingConfig?.courierPublicStatus ?? {};
      await this.tenantAdmin.updateTenantSettings({
        marketingConfig: this.mergedMarketingConfig({
          courierPublicStatus: {
            ...curStatuses,
            [key]: { configured: false, updatedAt: new Date().toISOString() },
          },
        }),
      });
      this.toast.show(
        this.i18n.bi(`${this.courierLabel(key)} disconnected`, `${this.courierLabel(key)} বিচ্ছিন্ন করা হয়েছে`),
        undefined,
        'default',
      );
      this.closeModal();
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.saving.set(false);
    }
  }

  openMetaPixelModal(): void {
    const t = this.saas.activeTenant();
    const s = this.tenantAdmin.secrets();
    this.metaPixelForm.reset({
      pixelId: t?.pixelPublicConfig?.pixelId || '',
      metaCapiAccessToken: s?.metaCapiAccessToken || '',
      metaTestEventCode: s?.metaTestEventCode || '',
    });
    this.showSecrets.set(false);
    this.activeModal.set('meta_pixel');
  }

  async saveMetaPixel(): Promise<void> {
    if (this.saving()) return;
    const v = this.metaPixelForm.getRawValue();
    const curPixel = this.saas.activeTenant()?.pixelPublicConfig;
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        pixelPublicConfig: {
          pixelId: v.pixelId.trim(),
          isolateModeEnabled: curPixel?.isolateModeEnabled ?? true,
          delayCapiUntil: curPixel?.delayCapiUntil ?? 'order_confirm',
        },
      });
      await this.tenantAdmin.updateTenantSecrets({
        metaCapiAccessToken: v.metaCapiAccessToken.trim(),
        metaTestEventCode: v.metaTestEventCode.trim(),
      });
      this.toast.show(this.i18n.bi('Meta Pixel & CAPI saved', 'মেটা পিক্সেল ও CAPI সংরক্ষিত হয়েছে'), undefined, 'success');
      this.closeModal();
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  openTikTokModal(): void {
    const mc = this.saas.activeTenant()?.marketingConfig;
    const s = this.tenantAdmin.secrets();
    this.tiktokForm.reset({
      tiktokPixelId: mc?.tiktokPixelId || '',
      tiktokAccessToken: s?.tiktokAccessToken || '',
      tiktokTestEventCode: s?.tiktokTestEventCode || '',
      tiktokTestMode: Boolean(mc?.tiktokTestMode),
    });
    this.showSecrets.set(false);
    this.activeModal.set('tiktok_pixel');
  }

  async saveTikTok(): Promise<void> {
    if (this.saving()) return;
    const v = this.tiktokForm.getRawValue();
    this.saving.set(true);
    try {
      const pid = v.tiktokPixelId.trim();
      await this.tenantAdmin.updateTenantSettings({
        marketingConfig: this.mergedMarketingConfig({
          tiktokPixelId: pid,
          tiktokEnabled: Boolean(pid),
          tiktokTestMode: v.tiktokTestMode,
        }),
      });
      await this.tenantAdmin.updateTenantSecrets({
        tiktokAccessToken: v.tiktokAccessToken.trim(),
        tiktokTestEventCode: v.tiktokTestEventCode.trim(),
      });
      this.toast.show(this.i18n.bi('TikTok Pixel saved', 'টিকটক পিক্সেল সংরক্ষিত হয়েছে'), undefined, 'success');
      this.closeModal();
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  openGscModal(): void {
    const mc = this.saas.activeTenant()?.marketingConfig;
    this.gscForm.reset({
      googleSiteVerification: mc?.googleSiteVerification || '',
    });
    this.activeModal.set('gsc');
  }

  async saveGsc(): Promise<void> {
    if (this.saving()) return;
    const raw = this.gscForm.controls.googleSiteVerification.value.trim();
    // Extract content attribute if full meta tag was pasted
    const contentMatch = raw.match(/content=["']([^"']+)["']/i);
    const cleaned = contentMatch?.[1]?.trim() || raw;
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        marketingConfig: this.mergedMarketingConfig({
          googleSiteVerification: cleaned,
        }),
      });
      this.toast.show(this.i18n.bi('Google Search Console tag saved', 'Google Search Console ট্যাগ সংরক্ষিত হয়েছে'), undefined, 'success');
      this.closeModal();
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  openSeoCatalogModal(): void {
    this.activeModal.set('seo_catalog');
  }

  openGtmModal(): void {
    const mc = this.saas.activeTenant()?.marketingConfig;
    this.gtmForm.reset({
      gtmEnabled: mc?.gtmEnabled ?? Boolean(mc?.gtmContainerId),
      gtmContainerId: mc?.gtmContainerId || '',
      gtmManageMetaPixel: Boolean(mc?.gtmManageMetaPixel),
    });
    this.activeModal.set('gtm');
  }

  async saveGtm(): Promise<void> {
    if (this.saving()) return;
    const v = this.gtmForm.getRawValue();
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        marketingConfig: this.mergedMarketingConfig({
          gtmEnabled: v.gtmEnabled,
          gtmContainerId: v.gtmContainerId.trim().toUpperCase(),
          gtmManageMetaPixel: v.gtmManageMetaPixel,
        }),
      });
      this.toast.show(this.i18n.bi('Google Tag Manager saved', 'Google Tag Manager সংরক্ষিত হয়েছে'), undefined, 'success');
      this.closeModal();
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  openGa4Modal(): void {
    const mc = this.saas.activeTenant()?.marketingConfig;
    this.ga4Form.reset({
      ga4Enabled: mc?.ga4Enabled ?? Boolean(mc?.ga4MeasurementId),
      ga4MeasurementId: mc?.ga4MeasurementId || '',
    });
    this.activeModal.set('ga4');
  }

  async saveGa4(): Promise<void> {
    if (this.saving()) return;
    const v = this.ga4Form.getRawValue();
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        marketingConfig: this.mergedMarketingConfig({
          ga4Enabled: v.ga4Enabled,
          ga4MeasurementId: v.ga4MeasurementId.trim().toUpperCase(),
        }),
      });
      this.toast.show(this.i18n.bi('Google Analytics (GA4) saved', 'Google Analytics (GA4) সংরক্ষিত হয়েছে'), undefined, 'success');
      this.closeModal();
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  copyUrl(url: string, label: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    void navigator.clipboard?.writeText(url);
    this.toast.show(this.i18n.bi('Copied to clipboard', 'ক্লিপবোর্ডে কপি হয়েছে'), label, 'success');
  }
}
