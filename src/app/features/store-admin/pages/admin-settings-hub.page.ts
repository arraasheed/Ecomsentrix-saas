import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { FeatureCategory, PlatformFeature } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../services/tenant-admin.service';

interface FeatureTheme {
  bgLight: string;
  borderLight: string;
  borderHoverLight: string;
  bgDark: string;
  borderDark: string;
  borderHoverDark: string;
  glow: string;
  iconBg: string;
  iconGlow: string;
  accentLight: string;
  accentDark: string;
  circleBorderLight: string;
  circleBorderDark: string;
}

const FEATURE_PALETTES: Record<string, FeatureTheme> = {
  blue: {
    bgLight: 'linear-gradient(135deg, rgba(239, 246, 255, 0.92) 0%, rgba(245, 249, 255, 0.88) 100%)',
    borderLight: 'rgba(59, 130, 246, 0.14)',
    borderHoverLight: 'rgba(59, 130, 246, 0.36)',
    bgDark: 'linear-gradient(135deg, rgba(37, 99, 235, 0.14) 0%, rgba(15, 23, 42, 0.72) 100%)',
    borderDark: 'rgba(96, 165, 250, 0.2)',
    borderHoverDark: 'rgba(96, 165, 250, 0.48)',
    glow: 'rgba(37, 99, 235, 0.24)',
    iconBg: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
    iconGlow: 'rgba(37, 99, 235, 0.44)',
    accentLight: '#2563eb',
    accentDark: '#93c5fd',
    circleBorderLight: 'rgba(59, 130, 246, 0.16)',
    circleBorderDark: 'rgba(96, 165, 250, 0.28)',
  },
  emerald: {
    bgLight: 'linear-gradient(135deg, rgba(236, 253, 245, 0.92) 0%, rgba(242, 253, 247, 0.88) 100%)',
    borderLight: 'rgba(16, 185, 129, 0.15)',
    borderHoverLight: 'rgba(16, 185, 129, 0.36)',
    bgDark: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(15, 23, 42, 0.72) 100%)',
    borderDark: 'rgba(52, 211, 153, 0.2)',
    borderHoverDark: 'rgba(52, 211, 153, 0.46)',
    glow: 'rgba(16, 185, 129, 0.24)',
    iconBg: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
    iconGlow: 'rgba(16, 185, 129, 0.44)',
    accentLight: '#059669',
    accentDark: '#6ee7b7',
    circleBorderLight: 'rgba(16, 185, 129, 0.16)',
    circleBorderDark: 'rgba(52, 211, 153, 0.28)',
  },
  orange: {
    bgLight: 'linear-gradient(135deg, rgba(255, 247, 237, 0.94) 0%, rgba(255, 251, 245, 0.88) 100%)',
    borderLight: 'rgba(249, 115, 22, 0.15)',
    borderHoverLight: 'rgba(249, 115, 22, 0.38)',
    bgDark: 'linear-gradient(135deg, rgba(234, 88, 12, 0.15) 0%, rgba(20, 16, 14, 0.74) 100%)',
    borderDark: 'rgba(251, 146, 60, 0.22)',
    borderHoverDark: 'rgba(251, 146, 60, 0.5)',
    glow: 'rgba(234, 88, 12, 0.25)',
    iconBg: 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)',
    iconGlow: 'rgba(234, 88, 12, 0.46)',
    accentLight: '#ea580c',
    accentDark: '#fdba74',
    circleBorderLight: 'rgba(249, 115, 22, 0.16)',
    circleBorderDark: 'rgba(251, 146, 60, 0.28)',
  },
  violet: {
    bgLight: 'linear-gradient(135deg, rgba(245, 243, 255, 0.92) 0%, rgba(250, 248, 255, 0.88) 100%)',
    borderLight: 'rgba(139, 92, 246, 0.15)',
    borderHoverLight: 'rgba(139, 92, 246, 0.38)',
    bgDark: 'linear-gradient(135deg, rgba(124, 58, 237, 0.16) 0%, rgba(17, 15, 28, 0.74) 100%)',
    borderDark: 'rgba(167, 139, 250, 0.22)',
    borderHoverDark: 'rgba(167, 139, 250, 0.5)',
    glow: 'rgba(124, 58, 237, 0.25)',
    iconBg: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
    iconGlow: 'rgba(124, 58, 237, 0.46)',
    accentLight: '#7c3aed',
    accentDark: '#c4b5fd',
    circleBorderLight: 'rgba(139, 92, 246, 0.16)',
    circleBorderDark: 'rgba(167, 139, 250, 0.28)',
  },
  green: {
    bgLight: 'linear-gradient(135deg, rgba(240, 253, 244, 0.92) 0%, rgba(245, 254, 248, 0.88) 100%)',
    borderLight: 'rgba(34, 197, 94, 0.15)',
    borderHoverLight: 'rgba(34, 197, 94, 0.38)',
    bgDark: 'linear-gradient(135deg, rgba(22, 163, 74, 0.14) 0%, rgba(14, 22, 18, 0.74) 100%)',
    borderDark: 'rgba(74, 222, 128, 0.2)',
    borderHoverDark: 'rgba(74, 222, 128, 0.46)',
    glow: 'rgba(22, 163, 74, 0.24)',
    iconBg: 'linear-gradient(135deg, #22c55e 0%, #15803d 100%)',
    iconGlow: 'rgba(22, 163, 74, 0.44)',
    accentLight: '#16a34a',
    accentDark: '#86efac',
    circleBorderLight: 'rgba(34, 197, 94, 0.16)',
    circleBorderDark: 'rgba(74, 222, 128, 0.28)',
  },
  rose: {
    bgLight: 'linear-gradient(135deg, rgba(255, 241, 242, 0.92) 0%, rgba(255, 247, 248, 0.88) 100%)',
    borderLight: 'rgba(244, 63, 94, 0.15)',
    borderHoverLight: 'rgba(244, 63, 94, 0.38)',
    bgDark: 'linear-gradient(135deg, rgba(225, 29, 72, 0.15) 0%, rgba(24, 14, 18, 0.74) 100%)',
    borderDark: 'rgba(251, 113, 133, 0.22)',
    borderHoverDark: 'rgba(251, 113, 133, 0.48)',
    glow: 'rgba(225, 29, 72, 0.24)',
    iconBg: 'linear-gradient(135deg, #fb7185 0%, #e11d48 100%)',
    iconGlow: 'rgba(225, 29, 72, 0.45)',
    accentLight: '#e11d48',
    accentDark: '#fda4af',
    circleBorderLight: 'rgba(244, 63, 94, 0.16)',
    circleBorderDark: 'rgba(251, 113, 133, 0.28)',
  },
  sky: {
    bgLight: 'linear-gradient(135deg, rgba(240, 249, 255, 0.92) 0%, rgba(246, 251, 255, 0.88) 100%)',
    borderLight: 'rgba(14, 165, 233, 0.15)',
    borderHoverLight: 'rgba(14, 165, 233, 0.38)',
    bgDark: 'linear-gradient(135deg, rgba(2, 132, 199, 0.15) 0%, rgba(14, 20, 28, 0.74) 100%)',
    borderDark: 'rgba(56, 189, 248, 0.22)',
    borderHoverDark: 'rgba(56, 189, 248, 0.48)',
    glow: 'rgba(2, 132, 199, 0.24)',
    iconBg: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
    iconGlow: 'rgba(2, 132, 199, 0.45)',
    accentLight: '#0284c7',
    accentDark: '#7dd3fc',
    circleBorderLight: 'rgba(14, 165, 233, 0.16)',
    circleBorderDark: 'rgba(56, 189, 248, 0.28)',
  },
  indigo: {
    bgLight: 'linear-gradient(135deg, rgba(238, 242, 255, 0.92) 0%, rgba(246, 247, 255, 0.88) 100%)',
    borderLight: 'rgba(99, 102, 241, 0.15)',
    borderHoverLight: 'rgba(99, 102, 241, 0.38)',
    bgDark: 'linear-gradient(135deg, rgba(79, 70, 229, 0.16) 0%, rgba(16, 17, 30, 0.74) 100%)',
    borderDark: 'rgba(129, 140, 248, 0.22)',
    borderHoverDark: 'rgba(129, 140, 248, 0.5)',
    glow: 'rgba(79, 70, 229, 0.25)',
    iconBg: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)',
    iconGlow: 'rgba(79, 70, 229, 0.45)',
    accentLight: '#4f46e5',
    accentDark: '#a5b4fc',
    circleBorderLight: 'rgba(99, 102, 241, 0.16)',
    circleBorderDark: 'rgba(129, 140, 248, 0.28)',
  },
  teal: {
    bgLight: 'linear-gradient(135deg, rgba(240, 253, 250, 0.92) 0%, rgba(245, 254, 252, 0.88) 100%)',
    borderLight: 'rgba(20, 184, 166, 0.15)',
    borderHoverLight: 'rgba(20, 184, 166, 0.38)',
    bgDark: 'linear-gradient(135deg, rgba(13, 148, 136, 0.15) 0%, rgba(13, 23, 23, 0.74) 100%)',
    borderDark: 'rgba(45, 212, 191, 0.22)',
    borderHoverDark: 'rgba(45, 212, 191, 0.48)',
    glow: 'rgba(13, 148, 136, 0.24)',
    iconBg: 'linear-gradient(135deg, #2dd4bf 0%, #0f766e 100%)',
    iconGlow: 'rgba(13, 148, 136, 0.45)',
    accentLight: '#0d9488',
    accentDark: '#5eead4',
    circleBorderLight: 'rgba(20, 184, 166, 0.16)',
    circleBorderDark: 'rgba(45, 212, 191, 0.28)',
  },
  obsidian: {
    bgLight: 'linear-gradient(135deg, rgba(248, 250, 252, 0.94) 0%, rgba(241, 245, 249, 0.9) 100%)',
    borderLight: 'rgba(15, 23, 42, 0.12)',
    borderHoverLight: 'rgba(15, 23, 42, 0.3)',
    bgDark: 'linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(12, 12, 16, 0.8) 100%)',
    borderDark: 'rgba(255, 255, 255, 0.16)',
    borderHoverDark: 'rgba(255, 255, 255, 0.36)',
    glow: 'rgba(15, 23, 42, 0.2)',
    iconBg: 'linear-gradient(135deg, #1e293b 0%, #020617 100%)',
    iconGlow: 'rgba(15, 23, 42, 0.42)',
    accentLight: '#0f172a',
    accentDark: '#e2e8f0',
    circleBorderLight: 'rgba(15, 23, 42, 0.12)',
    circleBorderDark: 'rgba(255, 255, 255, 0.2)',
  },
};

const FEATURE_THEME_MAP: Record<string, string> = {
  delivery_charge: 'blue',
  advance_payment: 'emerald',
  sms_gateway: 'orange',
  courier_sync: 'violet',
  live_fraud_checker: 'violet',
  payment_gateways: 'green',
  social_login: 'rose',
  meta_pixel_isolate: 'blue',
  tiktok_pixel: 'obsidian',
  gtm_datalayer: 'indigo',
  facebook_catalog: 'blue',
  manage_offers: 'orange',
  chat_manage: 'sky',
  currency_country: 'orange',
  custom_domain: 'orange',
  order_settings: 'teal',
  product_settings: 'green',
  google_console: 'blue',
  invoice_customizer: 'blue',
  plug_play_themes: 'violet',
  custom_fonts: 'indigo',
  accounts_erp_v2: 'emerald',
  staff_management_office: 'sky',
  landing_page_builder: 'teal',
  product_reviews: 'rose',
  fraud_ip_blocker: 'rose',
};

const FALLBACK_PALETTE_KEYS = ['blue', 'emerald', 'orange', 'violet', 'green', 'rose', 'sky', 'indigo', 'teal'];

@Component({
  selector: 'app-admin-settings-hub-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <!-- Slim Plan Status, Search & Upgrade Header -->
      <div class="flex flex-wrap items-center justify-between gap-3.5 rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] backdrop-blur-md px-4 py-3.5 sm:px-5">
        <div class="min-w-0">
          @if (saas.activeTenant(); as tenant) {
            <div class="flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-slate-500 dark:text-neutral-400">
              <span>{{ i18n.t('hub.active_plan') }}</span>
              <span>·</span>
              <span class="font-mono font-bold text-slate-900 dark:text-white">{{ tenant.subscriptionStatus }}</span>
              <span>·</span>
              <span class="font-mono tabular-nums">{{ tenant.subscriptionDaysLeft ?? 14 }} {{ i18n.t('hub.days_left') }}</span>
              <span>·</span>
              <span class="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {{ unlockedCount() }}/{{ saas.features().length }} {{ i18n.bi('Active', 'সক্রিয়') }}
              </span>
            </div>
          }
          <h1 class="mt-0.5 text-base sm:text-lg font-bold tracking-tight text-slate-950 dark:text-white">
            {{ i18n.bi('Advance Feature Hub', 'অ্যাডভান্স ফিচার হাব') }}
          </h1>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div class="relative flex-1 sm:flex-none sm:w-60">
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500">
              search
            </mat-icon>
            <input
              type="search"
              [value]="searchQuery()"
              (input)="searchQuery.set($any($event.target).value)"
              [placeholder]="i18n.t('hub.search_placeholder')"
              class="w-full rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-white/[0.06] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 focus:border-indigo-500 dark:focus:border-orange-400 focus:outline-none transition-colors"
            />
          </div>

          <button
            type="button"
            (click)="openPackageUpgrade()"
            class="custom-curved-btn gradient-brand min-h-[36px] px-4 text-xs whitespace-nowrap shrink-0"
          >
            <app-btn-bubbles />
            <span class="btn-content">
              <mat-icon class="!text-[16px] !w-4 !h-4">upgrade</mat-icon>
              <span>{{ i18n.t('hub.upgrade_pkg') }}</span>
            </span>
          </button>
        </div>
      </div>

      <!-- Category Filter Pills + Grid / List View Switcher (Reference-Matched Toolbar) -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
          @for (cat of categories; track cat.key) {
            <button
              type="button"
              (click)="activeCategory.set(cat.key)"
              class="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
              [class]="
                activeCategory() === cat.key
                  ? 'border-transparent bg-gradient-to-r from-[#4f46e5] to-[#6d28d9] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)]'
                  : 'border-slate-200/85 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-white/[0.12] hover:border-slate-300 dark:hover:border-white/25'
              "
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">{{ cat.icon }}</mat-icon>
              <span>{{ i18n.bi(cat.label, cat.labelBn) }}</span>
            </button>
          }
        </div>

        <!-- Grid / List Segmented Toggle -->
        <div
          class="inline-flex items-center rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] backdrop-blur-md p-1 shadow-xs shrink-0"
          role="group"
          aria-label="View layout switcher"
        >
          <button
            type="button"
            (click)="viewMode.set('grid')"
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer"
            [class]="
              viewMode() === 'grid'
                ? 'bg-gradient-to-r from-[#4f46e5] to-[#6d28d9] text-white shadow-xs'
                : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
            "
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">grid_view</mat-icon>
            <span>{{ i18n.bi('Grid', 'গ্রিড') }}</span>
          </button>
          <button
            type="button"
            (click)="viewMode.set('list')"
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer"
            [class]="
              viewMode() === 'list'
                ? 'bg-gradient-to-r from-[#4f46e5] to-[#6d28d9] text-white shadow-xs'
                : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
            "
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">view_list</mat-icon>
            <span>{{ i18n.bi('List', 'লিস্ট') }}</span>
          </button>
        </div>
      </div>

      <!-- Features Grid (1 Col Mobile -> 4 Col Desktop) or List -->
      @if (filteredFeatures().length === 0) {
        <div class="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] p-10 text-center text-xs text-slate-500 dark:text-neutral-400">
          <mat-icon class="!text-[32px] !w-8 !h-8 text-slate-300 dark:text-neutral-600">search_off</mat-icon>
          <p class="mt-2 font-semibold text-slate-800 dark:text-neutral-200">
            {{ i18n.bi('No matching modules found', 'কোনো মডিউল পাওয়া যায়নি') }}
          </p>
          <p class="mt-0.5">{{ i18n.bi('Try clearing your search or choosing another category.', 'সার্চ ক্লিয়ার করুন অথবা অন্য ক্যাটাগরি নির্বাচন করুন।') }}</p>
        </div>
      } @else {
        <div
          [class]="
            viewMode() === 'grid'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5'
              : 'grid grid-cols-1 gap-2.5'
          "
        >
          @for (feat of filteredFeatures(); track feat.key; let idx = $index) {
            @let unlocked = isUnlocked(feat.key);
            @let theme = getTheme(feat.key, idx);

            @if (unlocked) {
              <!-- UNLOCKED FEATURE CARD (Direct Click + Circular Arrow Button) -->
              <a
                [routerLink]="feat.routePath"
                class="feature-hub-card group flex items-center gap-3.5 rounded-2xl px-4 py-3.5 cursor-pointer"
                [class]="viewMode() === 'grid' ? 'min-h-[92px]' : 'min-h-[76px]'"
                [style.--fh-bg-light]="theme.bgLight"
                [style.--fh-border-light]="theme.borderLight"
                [style.--fh-border-hover-light]="theme.borderHoverLight"
                [style.--fh-bg-dark]="theme.bgDark"
                [style.--fh-border-dark]="theme.borderDark"
                [style.--fh-border-hover-dark]="theme.borderHoverDark"
                [style.--fh-glow]="theme.glow"
                [style.--fh-icon-bg]="theme.iconBg"
                [style.--fh-icon-glow]="theme.iconGlow"
                [style.--fh-accent-light]="theme.accentLight"
                [style.--fh-accent-dark]="theme.accentDark"
                [style.--fh-circle-border-light]="theme.circleBorderLight"
                [style.--fh-circle-border-dark]="theme.circleBorderDark"
              >
                <!-- Left Gradient Icon Tile (Slower Lagged Hover Motion) -->
                <div class="feature-hub-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
                  <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">{{ feat.icon }}</mat-icon>
                </div>

                <!-- Center Feature Title & Description -->
                <div class="relative z-[2] min-w-0 flex-1">
                  <h2 class="text-[13.5px] font-bold leading-snug tracking-tight text-slate-900 dark:text-white line-clamp-1">
                    {{ feat.name }}
                  </h2>
                  <p
                    class="mt-0.5 text-[11.5px] leading-[1.42] text-slate-600 dark:text-neutral-300"
                    [class]="viewMode() === 'grid' ? 'line-clamp-2' : 'line-clamp-1'"
                  >
                    {{ feat.description }}
                  </p>
                </div>

                <!-- List Mode Active Tag -->
                @if (viewMode() === 'list') {
                  <span class="relative z-[2] hidden sm:inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">check_circle</mat-icon>
                    <span>{{ i18n.t('hub.active') }}</span>
                  </span>
                }

                <!-- Right Single Circular Arrow Action -->
                <span
                  class="feature-hub-circle feature-hub-circle-arrow flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                  aria-hidden="true"
                >
                  <mat-icon class="feature-hub-arrow-icon !text-[18px] !w-[18px] !h-[18px]">arrow_forward</mat-icon>
                </span>
              </a>
            } @else {
              <!-- LOCKED FEATURE CARD (Lock Circle + Eye Preview Circle — No Arrow Button) -->
              <div
                class="feature-hub-card group flex items-center gap-3.5 rounded-2xl px-4 py-3.5"
                [class]="viewMode() === 'grid' ? 'min-h-[92px]' : 'min-h-[76px]'"
                [style.--fh-bg-light]="theme.bgLight"
                [style.--fh-border-light]="theme.borderLight"
                [style.--fh-border-hover-light]="theme.borderHoverLight"
                [style.--fh-bg-dark]="theme.bgDark"
                [style.--fh-border-dark]="theme.borderDark"
                [style.--fh-border-hover-dark]="theme.borderHoverDark"
                [style.--fh-glow]="theme.glow"
                [style.--fh-icon-bg]="theme.iconBg"
                [style.--fh-icon-glow]="theme.iconGlow"
                [style.--fh-accent-light]="theme.accentLight"
                [style.--fh-accent-dark]="theme.accentDark"
                [style.--fh-circle-border-light]="theme.circleBorderLight"
                [style.--fh-circle-border-dark]="theme.circleBorderDark"
              >
                <!-- Left Gradient Icon Tile (Slower Lagged Hover Motion) -->
                <div class="feature-hub-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
                  <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">{{ feat.icon }}</mat-icon>
                </div>

                <!-- Center Feature Title & Description -->
                <div class="relative z-[2] min-w-0 flex-1">
                  <h2 class="text-[13.5px] font-bold leading-snug tracking-tight text-slate-900 dark:text-white line-clamp-1">
                    {{ feat.name }}
                  </h2>
                  <p
                    class="mt-0.5 text-[11.5px] leading-[1.42] text-slate-600 dark:text-neutral-300"
                    [class]="viewMode() === 'grid' ? 'line-clamp-2' : 'line-clamp-1'"
                  >
                    {{ feat.description }}
                  </p>
                </div>

                <!-- List Mode Add-on Price -->
                @if (viewMode() === 'list') {
                  <span class="relative z-[2] hidden sm:inline-flex items-center gap-1 rounded-lg bg-amber-500/12 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300 shrink-0 tabular-nums">
                    ৳{{ feat.addonPriceBdt | number }}/mo
                  </span>
                }

                <!-- Right Dual Circular Actions: Lock (Unlock Popup) + Eye (Direct Read-Only Tool Preview) -->
                <div
                  class="relative z-[2] flex shrink-0 items-center justify-center"
                  [class]="viewMode() === 'grid' ? 'flex-col gap-1.5' : 'flex-row gap-2'"
                >
                  <button
                    type="button"
                    (click)="openFeatureUnlock(feat); $event.stopPropagation()"
                    [title]="i18n.bi('Unlock · ৳' + feat.addonPriceBdt + '/mo', 'আনলক করুন · ৳' + feat.addonPriceBdt + '/মাস')"
                    [attr.aria-label]="'Unlock ' + feat.name"
                    class="feature-hub-circle feature-hub-circle-lock flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">lock</mat-icon>
                  </button>

                  <a
                    [routerLink]="feat.routePath"
                    [queryParams]="{ preview: '1', feature: feat.key }"
                    (click)="$event.stopPropagation()"
                    [title]="i18n.bi('Preview Tool Interface (Read-Only)', 'টুল প্রিভিউ দেখুন (লক করা)')"
                    [attr.aria-label]="'Preview ' + feat.name"
                    class="feature-hub-circle feature-hub-circle-eye flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">visibility</mat-icon>
                  </a>
                </div>
              </div>
            }
          }
        </div>
      }

      <!-- Merchant Billing & Unlock Request History -->
      <div class="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] backdrop-blur-md p-5">
        <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.t('hub.requests_title') }}</h2>
        @if (myRequests().length === 0) {
          <p class="mt-2 text-xs text-slate-500 dark:text-neutral-400">
            {{ i18n.t('hub.requests_empty') }}
          </p>
        } @else {
          <div class="mt-3 divide-y divide-slate-100 dark:divide-white/10 text-xs">
            @for (req of myRequests(); track req.id) {
              <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p class="font-semibold text-slate-950 dark:text-white">
                    {{ req.targetLabel || req.targetKey }}
                    <span class="ml-1 font-mono text-[11px] text-slate-500 dark:text-neutral-400">({{ req.requestType }})</span>
                  </p>
                  <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                    {{ req.paymentMethod }} · TrxID: <span class="font-mono text-slate-800 dark:text-neutral-200">{{ req.trxId }}</span>
                    @if (req.reviewNote) {
                      <span> · Note: {{ req.reviewNote }}</span>
                    }
                  </p>
                </div>
                <div class="text-right">
                  <p class="font-mono font-semibold tabular-nums text-slate-950 dark:text-white">৳{{ req.amountBdt | number }}</p>
                  <p
                    class="text-[11px] font-semibold"
                    [class]="
                      req.status === 'APPROVED'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : req.status === 'REJECTED'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                    "
                  >
                    {{ req.status }}
                  </p>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- HYBRID BILLING UNLOCK MODAL (Manual bKash/Nagad TrxID or Auto Gateway) -->
      @if (unlockTarget(); as target) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="unlockTarget.set(null)" class="fixed inset-0 bg-black/55 backdrop-blur-xs"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] p-6 shadow-2xl text-xs">
            <div class="flex items-start justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#032679] to-[#f37700] text-white shadow-xs">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">lock_open</mat-icon>
                </div>
                <div class="min-w-0">
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white truncate">Unlock {{ target.label }}</h3>
                  <p class="text-slate-500 dark:text-neutral-400 font-mono tabular-nums">Payable Amount: ৳{{ target.amount | number }}</p>
                </div>
              </div>
              <button type="button" (click)="unlockTarget.set(null)" class="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="mt-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-3 space-y-1 text-slate-700 dark:text-neutral-300">
              <p class="font-semibold text-slate-950 dark:text-white">Merchant Payment Numbers:</p>
              <p>bKash Send Money: <span class="font-mono font-semibold">{{ saas.platformSettings()?.manualBkashNumber || '01700-000111' }}</span></p>
              <p>Nagad Send Money: <span class="font-mono font-semibold">{{ saas.platformSettings()?.manualNagadNumber || '01800-000222' }}</span></p>
            </div>

            <form [formGroup]="unlockForm" (ngSubmit)="submitUnlock()" class="mt-4 space-y-3">
              @if (target.requestType === 'PACKAGE_UPGRADE') {
                <label class="block font-medium text-slate-700 dark:text-neutral-200">
                  <span>Select Target Package</span>
                  <select
                    formControlName="packageId"
                    (change)="onPackagePick($any($event.target).value)"
                    class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    @for (p of saas.packages(); track p.id) {
                      <option [value]="p.id">{{ p.name }} — ৳{{ p.monthlyPriceBdt }}/mo</option>
                    }
                  </select>
                </label>
              }

              <label class="block font-medium text-slate-700 dark:text-neutral-200">
                <span>Payment Channel</span>
                <select formControlName="paymentMethod" class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2">
                  <option value="BKASH_MANUAL">bKash Manual (TrxID Review)</option>
                  <option value="NAGAD_MANUAL">Nagad Manual (TrxID Review)</option>
                  <option value="BANK_TRANSFER">Bank / NPSB Transfer</option>
                  <option value="AUTO_GATEWAY">Auto Payment Reference</option>
                </select>
              </label>

              <label class="block font-medium text-slate-700 dark:text-neutral-200">
                <span>Sender Phone Number</span>
                <input
                  formControlName="senderPhone"
                  placeholder="017XXXXXXXX"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </label>

              <label class="block font-medium text-slate-700 dark:text-neutral-200">
                <span>Transaction ID (TrxID)</span>
                <input
                  formControlName="trxId"
                  placeholder="e.g. BKH8A9X21"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </label>

              <button
                type="submit"
                [disabled]="unlockForm.invalid || submittingUnlock()"
                class="custom-curved-btn gradient-brand w-full min-h-[40px] text-xs disabled:opacity-50"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">lock_open</mat-icon>
                  <span>{{ submittingUnlock() ? 'Submitting...' : 'Submit Payment for Instant Activation' }}</span>
                </span>
              </button>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminSettingsHubPage {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly activeCategory = signal<'ALL' | FeatureCategory>('ALL');
  readonly searchQuery = signal('');
  readonly viewMode = signal<'grid' | 'list'>('grid');
  readonly submittingUnlock = signal(false);

  private readonly unlockQueryParam = toSignal(
    this.route.queryParamMap.pipe(map((p) => p.get('unlock') || '')),
    { initialValue: '' },
  );

  readonly unlockTarget = signal<{
    requestType: 'PACKAGE_UPGRADE' | 'FEATURE_UNLOCK';
    key: string;
    label: string;
    amount: number;
  } | null>(null);

  readonly categories: { key: 'ALL' | FeatureCategory; icon: string; label: string; labelBn: string }[] = [
    { key: 'ALL', icon: 'grid_view', label: 'All Features', labelBn: 'সকল ফিচার' },
    { key: 'LOGISTICS', icon: 'local_shipping', label: 'Logistics & Courier', labelBn: 'কুরিয়ার ও ডেলিভারি' },
    { key: 'FRAUD_SECURITY', icon: 'shield', label: 'Fraud Shield', labelBn: 'ফ্রড সুরক্ষা' },
    { key: 'PAYMENTS', icon: 'account_balance_wallet', label: 'Payments', labelBn: 'পেমেন্টস' },
    { key: 'MARKETING_PIXEL', icon: 'campaign', label: 'Pixel & Marketing', labelBn: 'পিক্সেল ও মার্কেটিং' },
    { key: 'DESIGN_BRANDING', icon: 'palette', label: 'Design & Fonts', labelBn: 'ডিজাইন ও ফন্ট' },
    { key: 'CORE_OPERATIONS', icon: 'tune', label: 'Operations', labelBn: 'অপারেশনস' },
    { key: 'ACCOUNTS_ERP', icon: 'account_balance', label: 'Accounts ERP', labelBn: 'অ্যাকাউন্টস ERP' },
  ];

  readonly unlockForm = this.fb.nonNullable.group({
    packageId: ['growth'],
    paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY'],
    senderPhone: ['', [Validators.required, Validators.minLength(10)]],
    trxId: ['', [Validators.required, Validators.minLength(3)]],
  });

  readonly filteredFeatures = computed(() => {
    const cat = this.activeCategory();
    const q = this.searchQuery().trim().toLowerCase();
    return this.saas.features().filter((f) => {
      if (cat !== 'ALL' && f.category !== cat) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q);
    });
  });

  readonly unlockedCount = computed(() => {
    const keys = this.saas.effectiveFeatureKeys();
    return this.saas.features().filter((f) => keys.has(f.key)).length;
  });

  readonly myRequests = computed(() => {
    const tid = this.saas.activeTenant()?.id;
    return this.saas.subscriptionRequests().filter((r) => !tid || r.tenantId === tid);
  });

  constructor() {
    // Auto-open unlock popup when navigated from a Read-Only Preview Banner (?unlock=<featureKey>)
    effect(() => {
      const unlockKey = this.unlockQueryParam();
      if (!unlockKey) return;
      const feat = this.saas.features().find((f) => f.key === unlockKey);
      if (feat && !this.isUnlocked(feat.key)) {
        this.openFeatureUnlock(feat);
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { unlock: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    });
  }

  isUnlocked(featureKey: string): boolean {
    return this.saas.effectiveFeatureKeys().has(featureKey);
  }

  getTheme(featureKey: string, idx: number): FeatureTheme {
    const mapped = FEATURE_THEME_MAP[featureKey] ?? FALLBACK_PALETTE_KEYS[idx % FALLBACK_PALETTE_KEYS.length];
    return FEATURE_PALETTES[mapped] ?? FEATURE_PALETTES['blue'];
  }

  openFeatureUnlock(feat: PlatformFeature): void {
    this.unlockTarget.set({
      requestType: 'FEATURE_UNLOCK',
      key: feat.key,
      label: feat.name,
      amount: feat.addonPriceBdt,
    });
  }

  openPackageUpgrade(): void {
    const defaultPkg =
      this.saas.packages().find((p) => p.id !== this.saas.activeTenant()?.packageId) ??
      this.saas.packages()[0];
    if (!defaultPkg) return;
    this.unlockForm.patchValue({ packageId: defaultPkg.id });
    this.unlockTarget.set({
      requestType: 'PACKAGE_UPGRADE',
      key: defaultPkg.id,
      label: defaultPkg.name,
      amount: defaultPkg.monthlyPriceBdt,
    });
  }

  onPackagePick(pkgId: string): void {
    const pkg = this.saas.packages().find((p) => p.id === pkgId);
    if (!pkg) return;
    this.unlockTarget.set({
      requestType: 'PACKAGE_UPGRADE',
      key: pkg.id,
      label: pkg.name,
      amount: pkg.monthlyPriceBdt,
    });
  }

  async submitUnlock(): Promise<void> {
    const target = this.unlockTarget();
    if (!target || this.unlockForm.invalid) return;
    const v = this.unlockForm.getRawValue();
    this.submittingUnlock.set(true);
    try {
      await this.tenantAdmin.submitUnlockRequest({
        requestType: target.requestType,
        targetKey: target.key,
        targetLabel: target.label,
        amountBdt: target.amount,
        paymentMethod: v.paymentMethod,
        trxId: v.trxId,
        senderPhone: v.senderPhone,
      });
      this.unlockTarget.set(null);
      this.unlockForm.patchValue({ trxId: '' });
      this.toast.show(
        'Payment Request Submitted',
        'Sent to Super Admin Billing Queue. Module unlocks immediately upon verification.',
        'success',
      );
    } catch (err) {
      this.toast.show('Request failed', err instanceof Error ? err.message : 'Check input values.', 'danger');
    } finally {
      this.submittingUnlock.set(false);
    }
  }
}
