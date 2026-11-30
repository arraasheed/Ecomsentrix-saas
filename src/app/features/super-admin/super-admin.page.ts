import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { FirebaseService, OperationType } from '../../core/firebase/firebase.service';
import {
  BlockSlot,
  ButtonEffectStyle,
  FeatureCategory,
  PackageButtonColorMode,
  PlatformBroadcastLog,
  PlatformFeature,
  SubscriptionPackage,
  SubscriptionRequest,
  SubscriptionStatus,
  SuperAdminNotification,
  SuperAdminNotificationType,
  SuperAdminTargetTab,
  SupportTicket,
  Tenant,
  TenantNotification,
  TierLevel,
  billingCycleDays,
  computeSubscriptionLifecycle,
  resolveEffectiveFeatureKeys,
  resolvePackageButtonStyle,
  resolvePackageVisual,
  sanitizeId,
} from '../../core/models/saas.models';
import { AdminI18nService } from '../../core/services/admin-i18n.service';
import {
  BRAND_COLOR_PRESETS,
  BUTTON_EFFECT_STYLES,
  BrandColorPreset,
  DEFAULT_BRAND_ACCENT,
  DEFAULT_BRAND_PRIMARY,
  DEFAULT_BUTTON_EFFECT_ENABLED,
  DEFAULT_BUTTON_EFFECT_STYLE,
  DEFAULT_MENU_ACTIVE_COLOR,
  DEFAULT_MENU_BORDER_RADIUS_PX,
  FontEngineService,
  PRESET_FONTS,
} from '../../core/services/font-engine.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { BtnBubbles } from '../../shared/ui/btn-bubbles';

const SUPER_SIDEBAR_COLLAPSE_KEY = 'ecomsentrix_super_sidebar_collapsed';
const ADMIN_THEME_STORAGE_KEY = 'ecomsentrix_admin_theme';

type SuperTab = 'overview' | 'tenants' | 'billing' | 'fraud_hub' | 'notifications_hub' | 'packages' | 'themes' | 'landing' | 'settings' | 'support';
type SettingsSubTab = 'brand' | 'fonts' | 'payments';

interface SuperNavSection {
  id: string;
  titleEn: string;
  titleBn: string;
  items: { id: SuperTab; label: string; labelBn: string; icon: string }[];
}

@Component({
  selector: 'app-super-admin-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeHeaderPopovers()',
  },
  template: `
    <div class="admin-dark-canvas relative min-h-screen bg-gradient-to-b from-white via-[#fafbfe] to-[#fff8f3] dark:bg-gradient-to-b dark:from-neutral-950 dark:via-neutral-900 dark:to-neutral-950 text-slate-950 dark:text-white flex flex-col lg:flex-row pb-20 lg:pb-0 transition-colors duration-200">
      <!-- LAYERED PREMIUM LIGHT MODE BACKGROUND (Active strictly in Light Mode) -->
      <div class="block dark:hidden fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
        <div class="absolute inset-0 bg-image-shared-light"></div>
        <div class="absolute inset-0 bg-mesh-pattern-light opacity-70"></div>
        <div class="absolute inset-0 bg-gradient-radial-light"></div>
        <div class="absolute inset-0 bg-gradient-top-bottom-light"></div>
        <div class="absolute inset-0 bg-noise opacity-[0.02]"></div>
      </div>

      <!-- LAYERED PREMIUM DARK MODE BACKGROUND (Active strictly in Dark Mode) -->
      <div class="hidden dark:block fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
        <div class="absolute inset-0 bg-image-shared"></div>
        <div class="absolute inset-0 bg-mesh-pattern opacity-50"></div>
        <div class="absolute inset-0 bg-gradient-radial-dark"></div>
        <div class="absolute inset-0 bg-gradient-top-bottom"></div>
        <div class="absolute inset-0 bg-noise opacity-[0.03]"></div>
      </div>

      <!-- Left Workspace Sidebar (Collapsible 268px <-> 76px matching Store Admin) -->
      <aside
        [class]="
          (sidebarCollapsed() ? 'lg:w-[76px]' : 'lg:w-[268px]') +
          ' relative hidden lg:flex lg:shrink-0 lg:flex-col lg:justify-between border-r border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-neutral-950/80 backdrop-blur-md shadow-[4px_0_24px_rgba(15,23,42,0.03)] dark:shadow-none sticky top-0 h-screen z-40 overflow-visible transition-[width,background-color] duration-200'
        "
      >
        @if (sidebarCollapsed()) {
          <button
            type="button"
            (click)="toggleSidebarCollapse()"
            title="Expand sidebar"
            aria-label="Expand sidebar"
            class="admin-icon-btn absolute -right-[13px] top-[34px] -translate-y-1/2 z-50 flex h-[26px] w-[26px] items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-neutral-900 text-slate-500 dark:text-neutral-300 shadow-xs hover:border-[#ea580c]/40 hover:bg-white hover:text-[#ea580c] dark:hover:text-amber-300 transition-all"
          >
            <svg viewBox="0 0 18 18" class="h-[14px] w-[14px]" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="2.25" y="2.75" width="13.5" height="12.5" rx="2.25" />
              <line x1="6.75" y1="2.75" x2="6.75" y2="15.25" />
              <polyline points="10.25 6.75 12.5 9 10.25 11.25" />
            </svg>
          </button>
        }

        <div class="flex flex-col min-h-0 flex-1">
          <!-- Brand Header + Public Landing Shortcut + Collapse Toggle (Matches Store Admin) -->
          <div
            [class]="
              (sidebarCollapsed() ? 'justify-center px-2' : 'justify-between px-4') +
              ' flex h-[68px] items-center gap-1.5 border-b border-slate-200 dark:border-white/10 shrink-0'
            "
          >
            <button
              type="button"
              (click)="activeTab.set('overview')"
              [title]="store.platformSettings()?.brandName || i18n.t('sa.title')"
              class="flex items-center gap-2.5 min-w-0 text-left"
            >
              <span class="gradient-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-xs">
                ES
              </span>
              @if (!sidebarCollapsed()) {
                <div class="min-w-0">
                  <p class="text-sm font-bold tracking-tight text-slate-950 dark:text-white truncate">
                    {{ store.platformSettings()?.brandName || i18n.t('sa.title') }}
                  </p>
                  <p class="text-[10.5px] font-medium text-slate-500 dark:text-orange-400/90 leading-tight truncate">
                    Super Admin
                  </p>
                </div>
              }
            </button>

            @if (!sidebarCollapsed()) {
              <div class="flex items-center gap-1.5 shrink-0">
                <a
                  routerLink="/"
                  [title]="i18n.t('sa.public_landing')"
                  aria-label="Open Public Landing Page"
                  class="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-[#032679] dark:hover:text-amber-300 transition-colors"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">open_in_new</mat-icon>
                </a>
                <button
                  type="button"
                  (click)="toggleSidebarCollapse()"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  class="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-500 dark:text-neutral-300 hover:border-[#032679]/40 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-[#032679] dark:hover:text-amber-300 transition-all shrink-0"
                >
                  <svg viewBox="0 0 18 18" class="h-[14px] w-[14px]" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="2.25" y="2.75" width="13.5" height="12.5" rx="2.25" />
                    <line x1="6.75" y1="2.75" x2="6.75" y2="15.25" />
                    <polyline points="12 6.75 9.75 9 12 11.25" />
                  </svg>
                </button>
              </div>
            }
          </div>

          <!-- Collapsible Section Navigation -->
          <nav
            aria-label="Super admin navigation"
            [class]="(sidebarCollapsed() ? 'px-2 space-y-1.5' : 'px-3 space-y-3') + ' flex-1 overflow-y-auto py-4'"
          >
            @for (section of navSections; track section.id) {
              <div>
                @if (!sidebarCollapsed()) {
                  <button
                    type="button"
                    (click)="toggleSection(section.id)"
                    [attr.aria-expanded]="openSections().has(section.id)"
                    class="flex w-full items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-neutral-500 hover:text-slate-700 dark:hover:text-neutral-300 transition-colors"
                  >
                    <span>{{ i18n.bi(section.titleEn, section.titleBn) }}</span>
                    <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-400 dark:text-neutral-500">
                      {{ openSections().has(section.id) ? 'expand_more' : 'chevron_right' }}
                    </mat-icon>
                  </button>
                }

                @if (sidebarCollapsed() || openSections().has(section.id)) {
                  <div [class]="sidebarCollapsed() ? 'space-y-1' : 'mt-1.5 ml-2 border-l border-slate-200/90 dark:border-white/10 pl-2.5 space-y-1'">
                    @for (item of section.items; track item.id) {
                      <button
                        type="button"
                        (click)="activeTab.set(item.id)"
                        [title]="i18n.bi(item.label, item.labelBn)"
                        [class]="
                          'relative flex w-full items-center text-xs font-medium transition-all whitespace-nowrap ' +
                          (sidebarCollapsed() ? 'justify-center px-2 py-2 ' : 'justify-between gap-2.5 px-3 py-2 ') +
                          (activeTab() === item.id
                            ? 'custom-curved-btn gradient-brand min-h-[38px] text-white shadow-xs'
                            : 'menu-nav-radius text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white')
                        "
                      >
                        @if (activeTab() === item.id) {
                          <app-btn-bubbles />
                        }
                        <span [class]="(activeTab() === item.id ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                          <mat-icon
                            [class]="
                              '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                              (activeTab() === item.id ? 'text-white' : 'text-slate-500 dark:text-neutral-400')
                            "
                          >
                            {{ item.icon }}
                          </mat-icon>
                          @if (!sidebarCollapsed()) {
                            <span class="truncate">{{ i18n.bi(item.label, item.labelBn) }}</span>
                          }
                        </span>
                        @if (!sidebarCollapsed() && item.id === 'billing' && pendingBillingCount() > 0) {
                          <span
                            class="relative z-[2] font-mono text-[11px] font-bold tabular-nums shrink-0"
                            [class]="activeTab() === item.id ? 'text-white' : 'text-[#f37700] dark:text-orange-400'"
                          >
                            {{ pendingBillingCount() }}
                          </span>
                        }
                        @if (sidebarCollapsed() && item.id === 'billing' && pendingBillingCount() > 0) {
                          <span class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#f37700]"></span>
                        }
                        @if (!sidebarCollapsed() && item.id === 'notifications_hub' && totalSuperAdminAlertsCount() > 0) {
                          <span
                            class="relative z-[2] font-mono text-[11px] font-bold tabular-nums shrink-0"
                            [class]="activeTab() === item.id ? 'text-white' : 'text-[#f37700] dark:text-orange-400'"
                          >
                            {{ totalSuperAdminAlertsCount() }}
                          </span>
                        }
                        @if (sidebarCollapsed() && item.id === 'notifications_hub' && totalSuperAdminAlertsCount() > 0) {
                          <span class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#f37700]"></span>
                        }
                      </button>
                    }
                  </div>
                }
              </div>
            }

            <!-- Direct Standalone Utility Links Below Divider (No Submenu) -->
            <div [class]="(sidebarCollapsed() ? 'mt-2 pt-2' : 'mt-3 pt-3') + ' border-t border-slate-200/90 dark:border-white/10 space-y-1'">
              @for (item of directFooterItems; track item.id) {
                <button
                  type="button"
                  (click)="activeTab.set(item.id)"
                  [title]="i18n.bi(item.label, item.labelBn)"
                  [class]="
                    'flex w-full items-center text-xs font-medium transition-all whitespace-nowrap ' +
                    (sidebarCollapsed() ? 'justify-center px-2 py-2 ' : 'gap-2.5 px-3 py-2 ') +
                    (activeTab() === item.id
                      ? 'custom-curved-btn gradient-brand min-h-[38px] text-white shadow-xs'
                      : 'menu-nav-radius text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white')
                  "
                >
                  @if (activeTab() === item.id) {
                    <app-btn-bubbles />
                  }
                  <span [class]="(activeTab() === item.id ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                    <mat-icon
                      [class]="
                        '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                        (activeTab() === item.id ? 'text-white' : 'text-slate-600 dark:text-neutral-400')
                      "
                    >
                      {{ item.icon }}
                    </mat-icon>
                    @if (!sidebarCollapsed()) {
                      <span class="truncate">{{ i18n.bi(item.label, item.labelBn) }}</span>
                    }
                  </span>
                </button>
              }
            </div>
          </nav>

          @if (!sidebarCollapsed()) {
            <!-- Standalone Boxed Open Store Admin Shortcut Directly Above Footer Divider -->
            <div class="px-3 pb-2.5 pt-1 shrink-0">
              <a
                routerLink="/admin/dashboard"
                class="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/85 dark:border-white/15 bg-slate-100/80 dark:bg-white/[0.07] hover:border-orange-300/80 dark:hover:border-orange-400/40 hover:bg-orange-50/75 dark:hover:bg-white/[0.12] px-3 py-2 text-[11.5px] font-semibold text-[#032679] dark:text-orange-300 shadow-2xs transition-all"
              >
                <span class="inline-flex items-center gap-2 min-w-0">
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] shrink-0">storefront</mat-icon>
                  <span class="truncate">{{ i18n.t('sa.open_store_admin') }}</span>
                </span>
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] opacity-75 shrink-0">arrow_forward</mat-icon>
              </a>
            </div>
          }
        </div>

        <!-- Bottom Root Administrator & Panel Version Card (Mirrors Store Admin) -->
        <div [class]="(sidebarCollapsed() ? 'p-2' : 'px-2.5 py-2') + ' border-t border-slate-200/75 dark:border-white/10 bg-white/50 dark:bg-neutral-950/60'">
          @if (!sidebarCollapsed()) {
            <div class="rounded-2xl border border-orange-200/75 dark:border-white/15 bg-white/75 dark:bg-white/[0.06] backdrop-blur-sm shadow-[0_2px_12px_rgba(234,88,12,0.06)] dark:shadow-none px-2.5 pt-2.5 pb-2 text-xs">
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-[12.5px] font-bold text-slate-950 dark:text-white leading-tight truncate">
                    {{ fb.isSuperAdmin() ? 'Root Administrator' : 'Admin Gate' }}
                  </p>
                  <p class="mt-0.5 text-[10.5px] font-semibold text-[#f37700] dark:text-orange-400 leading-tight truncate">
                    {{ fb.currentUser()?.email || 'shopnohinbalokbd@gmail.com' }}
                  </p>
                </div>
                <a
                  routerLink="/"
                  title="Public Landing Page"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-orange-200/80 dark:border-white/15 bg-white dark:bg-white/10 text-slate-600 dark:text-neutral-200 hover:text-[#ea580c] dark:hover:text-amber-300 transition-colors shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">open_in_new</mat-icon>
                </a>
              </div>

              <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-orange-100 dark:bg-white/10">
                <div class="gradient-brand h-full w-full rounded-full"></div>
              </div>

              <div class="my-1.5 border-t border-orange-200/70 dark:border-white/10"></div>

              <!-- Panel Version Row (Same as Store Admin) -->
              <div class="flex items-center justify-between gap-2 text-[10.5px]">
                <span class="inline-flex items-center gap-1.5 min-w-0">
                  <span class="h-2 w-2 rounded-full bg-[#242847] dark:bg-orange-400 shrink-0" aria-hidden="true"></span>
                  <span class="font-bold text-[#242847] dark:text-white shrink-0">Panel -</span>
                  <span class="text-slate-500 dark:text-neutral-400 truncate">{{ i18n.t('shell.panel_current_ver') }}</span>
                </span>
                <span class="font-mono font-semibold text-[#242847] dark:text-neutral-200 tabular-nums shrink-0">
                  {{ formattedAdminVersion() }}
                </span>
              </div>

              <!-- Ambient Up-to-Date Halo Pill (Same as Store Admin) -->
              <div class="mt-1.5 flex justify-center">
                <span class="ota-uptodate-glow inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-emerald-600 dark:text-emerald-400">verified_user</mat-icon>
                  <span>{{ i18n.t('shell.up_to_date') }}</span>
                </span>
              </div>
            </div>
          } @else {
            <a
              routerLink="/admin/dashboard"
              [title]="i18n.t('sa.open_store_admin')"
              class="flex w-full items-center justify-center rounded-lg border border-orange-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] py-2 text-[#032679] dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-white/10 transition-colors"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">storefront</mat-icon>
            </a>
          }
        </div>
      </aside>

      <!-- Main Viewport -->
      <div class="relative z-10 flex-1 min-w-0 flex flex-col">
        <!-- Frosted Top Header Bar (1:1 Parity with Store Admin Header) -->
        <header class="sticky top-0 z-30 flex h-[64px] lg:h-[68px] items-center justify-between gap-2 border-b border-slate-200/75 dark:border-white/5 bg-white/75 dark:bg-neutral-950/80 backdrop-blur-md shadow-[0_1px_12px_rgba(15,23,42,0.03)] dark:shadow-none px-4 sm:px-6 transition-colors duration-200">
          <!-- Left Zone: Clean Section Title Only (Desktop) | Mobile Crisp Brand Logo + Brand Name -->
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              (click)="activeTab.set('overview')"
              class="lg:hidden flex items-center gap-2.5 min-w-0"
            >
              <span class="gradient-brand flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-[9px] text-xs font-extrabold tracking-tight text-white shadow-xs">
                ES
              </span>
              <span class="text-sm font-bold tracking-tight text-slate-950 dark:text-white truncate max-w-[155px] sm:max-w-[200px]">
                {{ store.platformSettings()?.brandName || i18n.t('sa.title') }}
              </span>
            </button>

            <!-- Desktop Clean Main Section Title Only (Matches Store Admin) -->
            <span class="hidden lg:block text-[15px] font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap truncate">
              {{ activeTabLabel() }}
            </span>
          </div>

          <!-- Right Zone: Sync Pill (Desktop) / Support (Mobile), Store Admin (Desktop), Language (Desktop), Theme, Notifications, Profile Dropdown -->
          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            @if (fb.isSuperAdmin()) {
              <!-- Desktop Sync Catalog Button (Glass Indigo Pill matching Store Admin Support) -->
              <button
                type="button"
                (click)="bootstrapCatalog()"
                [disabled]="store.seeding()"
                [title]="i18n.t('sa.sync_catalog')"
                class="hidden lg:inline-flex items-center gap-1.5 rounded-xl bg-indigo-50/85 hover:bg-indigo-100/90 border border-indigo-200/80 text-indigo-700 dark:bg-indigo-500/20 dark:border-indigo-400/35 dark:hover:bg-indigo-500/30 dark:text-indigo-200 backdrop-blur-sm px-3.5 h-9 text-xs font-semibold shadow-xs transition-all whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 text-indigo-600 dark:text-indigo-300" [class.animate-spin]="store.seeding()">sync</mat-icon>
                <span>{{ store.seeding() ? i18n.t('sa.syncing') : i18n.t('sa.sync_catalog') }}</span>
              </button>

              <!-- Mobile Support Tickets Icon Button (Sync Catalog lives in slide-out drawer) -->
              <button
                type="button"
                (click)="activeTab.set('support')"
                [title]="i18n.bi('Help & Support', 'হেল্প ও সাপোর্ট')"
                aria-label="Help & Support"
                class="lg:hidden inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-indigo-50/85 hover:bg-indigo-100/90 border border-indigo-200/80 text-indigo-700 dark:bg-indigo-500/20 dark:border-indigo-400/35 dark:text-indigo-200 backdrop-blur-sm shadow-xs transition-all shrink-0"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-indigo-600 dark:text-indigo-300">support_agent</mat-icon>
              </button>

              <!-- Desktop Open Store Admin Icon Button (Mobile lives inside slide-out drawer) -->
              <a
                routerLink="/admin/dashboard"
                [title]="i18n.t('sa.open_store_admin')"
                aria-label="Open Store Admin"
                class="admin-icon-btn hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all shrink-0"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">storefront</mat-icon>
              </a>
            }

            <!-- Desktop Instant Language Switcher Icon Button (Mobile lives inside slide-out drawer) -->
            <button
              type="button"
              (click)="i18n.toggleLang()"
              [title]="i18n.bi('Switch to বাংলা (Currently EN)', 'Switch to English (বর্তমান বাংলা)')"
              aria-label="Switch language"
              class="admin-icon-btn hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all shrink-0"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">translate</mat-icon>
            </button>

            <!-- Light / Dark Theme Mode Toggle Icon Button -->
            <button
              type="button"
              (click)="toggleDarkMode()"
              [title]="darkMode() ? i18n.bi('Switch to Light Mode', 'লাইট মোড চালু করুন') : i18n.bi('Switch to Dark Mode', 'ডার্ক মোড চালু করুন')"
              aria-label="Toggle color theme"
              class="admin-icon-btn inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all shrink-0"
            >
              <mat-icon
                class="!text-[18px] !w-[18px] !h-[18px]"
                [class.text-amber-300]="darkMode()"
              >
                {{ darkMode() ? 'light_mode' : 'dark_mode' }}
              </mat-icon>
            </button>

            @if (fb.isSuperAdmin()) {
              <!-- Super Admin Notifications Bell & Responsive Popover Bar -->
              <div class="relative shrink-0">
                <button
                  type="button"
                  (click)="toggleSaNotifPopover()"
                  [attr.aria-expanded]="saNotifPopoverOpen()"
                  [title]="i18n.bi('Platform Alerts & Push Hub', 'প্ল্যাটফর্ম অ্যালার্ট ও পুশ হাব')"
                  aria-label="Platform Alerts & Push Hub"
                  class="admin-icon-btn relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all shrink-0"
                  [class.border-[#032679]]="saNotifPopoverOpen()"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">notifications_none</mat-icon>
                  @if (totalSuperAdminAlertsCount() > 0) {
                    <span class="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--brand-accent,#f37700)] px-1 font-mono text-[9.5px] font-bold text-white tabular-nums shadow-sm">
                      {{ totalSuperAdminAlertsCount() }}
                    </span>
                  }
                </button>

                @if (saNotifPopoverOpen()) {
                  <!-- Invisible backdrop to close popover on outside click -->
                  <div
                    class="fixed inset-0 z-40"
                    (click)="saNotifPopoverOpen.set(false)"
                    aria-hidden="true"
                  ></div>

                  <!-- Responsive Super Admin Notification Popover Bar -->
                  <div
                    role="dialog"
                    aria-label="Super Admin notifications summary"
                    class="fixed inset-x-3 top-16 sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 z-50 sm:w-[410px] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900/95 backdrop-blur-md shadow-xl dark:shadow-2xl overflow-hidden text-xs"
                  >
                    <!-- Popover Header -->
                    <div class="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 bg-slate-50/75 dark:bg-white/[0.03]">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="gradient-brand flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-2xs">
                          <mat-icon class="!text-[16px] !w-4 !h-4">notifications_active</mat-icon>
                        </span>
                        <div class="min-w-0">
                          <p class="font-bold text-slate-950 dark:text-white truncate">
                            {{ i18n.bi('Platform Activity Alerts', 'প্ল্যাটফর্ম অ্যাক্টিভিটি অ্যালার্ট') }}
                          </p>
                          <p class="text-[10.5px] text-slate-500 dark:text-neutral-400">
                            {{ store.unreadSuperAdminNotificationCount() }} {{ i18n.bi('unread alerts', 'টি অপঠিত অ্যালার্ট') }}
                            @if (pendingBillingCount() + openSupportTicketsCount() > 0) {
                              · {{ pendingBillingCount() }} {{ i18n.bi('billing', 'বিলিং') }}, {{ openSupportTicketsCount() }} {{ i18n.bi('tickets', 'টিকিট') }}
                            }
                          </p>
                        </div>
                      </div>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          (click)="openSuperAdminBroadcastStudio()"
                          class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1 text-[10.5px] font-semibold text-[#032679] dark:text-amber-300 hover:bg-slate-50 transition-colors"
                        >
                          {{ i18n.bi('Broadcast', 'ব্রডকাস্ট') }}
                        </button>
                        <button
                          type="button"
                          (click)="saNotifPopoverOpen.set(false)"
                          aria-label="Close alerts popover"
                          class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white"
                        >
                          <mat-icon class="!text-[16px] !w-4 !h-4">close</mat-icon>
                        </button>
                      </div>
                    </div>

                    <!-- Select All & Bulk Actions Toolbar -->
                    @if (saPopoverUnreadAlerts().length > 0) {
                      <div class="px-4 py-2 border-b border-slate-100 dark:border-white/10 bg-white dark:bg-neutral-900 flex flex-wrap items-center justify-between gap-2">
                        <label class="inline-flex items-center gap-2 cursor-pointer select-none text-[11px] font-semibold text-slate-700 dark:text-neutral-200">
                          <input
                            type="checkbox"
                            [checked]="isAllSaPopoverSelected()"
                            (change)="toggleSelectAllSaPopoverAlerts()"
                            class="h-3.5 w-3.5 rounded border-slate-300 accent-[#032679]"
                          />
                          <span>
                            {{ i18n.bi('Select All', 'সব সিলেক্ট') }}
                            @if (selectedSaPopoverIds().length > 0) {
                              <span class="font-mono text-[10px] text-[#032679] dark:text-amber-300">({{ selectedSaPopoverIds().length }})</span>
                            }
                          </span>
                        </label>

                        <div class="flex items-center gap-1.5">
                          <button
                            type="button"
                            (click)="markSelectedSaPopoverAlertsRead()"
                            [disabled]="selectedSaPopoverIds().length === 0"
                            class="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] px-2 py-1 text-[10.5px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                          >
                            <mat-icon class="!text-[13px] !w-3.5 !h-3.5">done_all</mat-icon>
                            <span>{{ i18n.bi('Mark Read', 'পঠিত') }}</span>
                          </button>
                          <button
                            type="button"
                            (click)="clearSelectedSaPopoverAlerts()"
                            [disabled]="selectedSaPopoverIds().length === 0"
                            class="inline-flex items-center gap-1 rounded-md border border-red-200/80 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/10 px-2 py-1 text-[10.5px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-100/80 disabled:opacity-40 transition-colors"
                          >
                            <mat-icon class="!text-[13px] !w-3.5 !h-3.5">delete_sweep</mat-icon>
                            <span>{{ i18n.bi('Clear', 'মুছুন') }}</span>
                          </button>
                        </div>
                      </div>
                    }

                    <!-- Unread Alerts Summary List -->
                    <div class="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-white/10">
                      @if (saPopoverUnreadAlerts().length === 0) {
                        <div class="px-5 py-7 text-center space-y-2">
                          <span class="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-white/5 text-slate-400">
                            <mat-icon class="!text-[20px] !w-5 !h-5">notifications_none</mat-icon>
                          </span>
                          <p class="font-bold text-slate-800 dark:text-neutral-200">
                            {{ i18n.bi('No unread platform alerts', 'নতুন কোনো অপঠিত প্ল্যাটফর্ম অ্যালার্ট নেই') }}
                          </p>
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                            {{ i18n.bi('Store registrations, manual billing TrxIDs, support tickets & fraud shield events appear here automatically.', 'নতুন স্টোর রেজিস্ট্রেশন, বিলিং রিকোয়েস্ট, সাপোর্ট টিকিট ও ফ্রড অ্যালার্ট এখানে স্বয়ংক্রিয়ভাবে জমা হবে।') }}
                          </p>
                          @if (pendingBillingCount() > 0 || openSupportTicketsCount() > 0) {
                            <div class="pt-1 flex flex-wrap items-center justify-center gap-2">
                              @if (pendingBillingCount() > 0) {
                                <button
                                  type="button"
                                  (click)="saNotifPopoverOpen.set(false); activeTab.set('billing')"
                                  class="inline-flex items-center gap-1 rounded-lg bg-orange-50 dark:bg-orange-500/15 px-2.5 py-1 text-[10.5px] font-bold text-[#ea580c] dark:text-orange-300"
                                >
                                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5">payments</mat-icon>
                                  <span>{{ pendingBillingCount() }} {{ i18n.bi('Pending Billing', 'পেন্ডিং বিলিং') }}</span>
                                </button>
                              }
                              @if (openSupportTicketsCount() > 0) {
                                <button
                                  type="button"
                                  (click)="saNotifPopoverOpen.set(false); activeTab.set('support')"
                                  class="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1 text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300"
                                >
                                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5">support_agent</mat-icon>
                                  <span>{{ openSupportTicketsCount() }} {{ i18n.bi('Open Tickets', 'ওপেন টিকিট') }}</span>
                                </button>
                              }
                            </div>
                          }
                        </div>
                      } @else {
                        @for (n of saPopoverUnreadAlerts(); track n.id; let idx = $index) {
                          <div class="px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-slate-50/90 dark:hover:bg-white/[0.04] transition-colors">
                            <input
                              type="checkbox"
                              [checked]="isSaPopoverAlertSelected(n.id)"
                              (change)="toggleSaPopoverAlertSelection(n.id)"
                              [attr.aria-label]="'Select ' + n.title"
                              class="mt-1.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-[#032679] cursor-pointer"
                            />

                            <button
                              type="button"
                              (click)="openSuperAdminAlertFromPopover(n)"
                              class="flex items-start gap-2.5 min-w-0 flex-1 text-left group"
                            >
                              <span
                                [class]="
                                  'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ' +
                                  saAlertBadgeClass(n.type)
                                "
                              >
                                <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">{{ saAlertTypeIcon(n.type) }}</mat-icon>
                              </span>
                              <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-1.5">
                                  <span class="font-mono text-[9.5px] font-bold text-[#ea580c]">
                                    #{{ idx + 1 }}
                                  </span>
                                  <p class="font-bold text-slate-900 dark:text-white truncate group-hover:text-[#032679] dark:group-hover:text-amber-300 transition-colors">
                                    {{ n.title }}
                                  </p>
                                </div>
                                <p class="mt-0.5 text-[11px] text-slate-600 dark:text-neutral-300 line-clamp-2 leading-snug">
                                  {{ n.body }}
                                </p>
                                <span class="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#032679] dark:text-amber-300">
                                  <span>{{ i18n.bi('Inspect in Alerts Inbox', 'ইনবক্সে বিস্তারিত দেখুন') }}</span>
                                  <mat-icon class="!text-[12px] !w-3 !h-3">arrow_forward</mat-icon>
                                </span>
                              </div>
                            </button>

                            <button
                              type="button"
                              (click)="deleteSingleSaPopoverAlert($event, n)"
                              [title]="i18n.bi('Remove alert', 'মুছে ফেলুন')"
                              aria-label="Delete alert"
                              class="mt-0.5 rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 shrink-0"
                            >
                              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_outline</mat-icon>
                            </button>
                          </div>
                        }
                      }
                    </div>

                    <!-- Popover Footer -->
                    <div class="px-4 py-2.5 border-t border-slate-100 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        (click)="openSuperAdminBroadcastStudio()"
                        class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#032679] dark:hover:text-amber-300"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">campaign</mat-icon>
                        <span>{{ i18n.bi('Broadcast Studio', 'পুশ ব্রডকাস্ট স্টুডিও') }}</span>
                      </button>

                      <button
                        type="button"
                        (click)="openSuperAdminAlertsInbox()"
                        class="inline-flex items-center gap-1 rounded-lg bg-[#032679] px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs hover:opacity-95 transition-opacity"
                      >
                        <span>{{ i18n.bi('Open Alerts Inbox', 'অ্যালার্ট ইনবক্স খুলুন') }}</span>
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">open_in_new</mat-icon>
                      </button>
                    </div>
                  </div>
                }
              </div>

              <!-- Root Account Profile Dropdown (Matches Store Admin) -->
              <div class="relative shrink-0">
                <button
                  type="button"
                  (click)="toggleSaProfileMenu()"
                  [attr.aria-expanded]="profileMenuOpen()"
                  aria-label="Root account menu"
                  class="admin-icon-btn inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all"
                  [class.border-[#032679]]="profileMenuOpen()"
                >
                  <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">person_outline</mat-icon>
                </button>

                @if (profileMenuOpen()) {
                  <div
                    class="fixed inset-0 z-40"
                    (click)="profileMenuOpen.set(false)"
                    aria-hidden="true"
                  ></div>

                  <div
                    role="menu"
                    class="absolute right-0 top-full mt-2 z-50 w-60 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900/95 backdrop-blur-md shadow-lg dark:shadow-2xl overflow-hidden"
                  >
                    <div class="px-4 py-3 border-b border-slate-100 dark:border-white/10">
                      <p class="text-xs font-bold text-slate-950 dark:text-white truncate">
                        Root Administrator
                      </p>
                      <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                        {{ fb.currentUser()?.email || 'shopnohinbalokbd@gmail.com' }}
                      </p>
                    </div>

                    <div class="py-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        (click)="activeTab.set('settings'); profileMenuOpen.set(false)"
                        class="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-slate-500 dark:text-neutral-400">settings</mat-icon>
                        <span>{{ i18n.bi('Settings', 'সেটিংস') }}</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        (click)="activeTab.set('landing'); profileMenuOpen.set(false)"
                        class="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-slate-500 dark:text-neutral-400">web</mat-icon>
                        <span>{{ i18n.bi('Landing Page', 'ল্যান্ডিং পেজ') }}</span>
                      </button>
                      <a
                        routerLink="/admin/dashboard"
                        role="menuitem"
                        (click)="profileMenuOpen.set(false)"
                        class="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-[var(--brand-primary,#032679)] dark:text-orange-400 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">storefront</mat-icon>
                        <span>{{ i18n.t('sa.open_store_admin') }}</span>
                      </a>
                      <a
                        routerLink="/"
                        role="menuitem"
                        (click)="profileMenuOpen.set(false)"
                        class="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-slate-500 dark:text-neutral-400">open_in_new</mat-icon>
                        <span>{{ i18n.t('sa.public_landing') }}</span>
                      </a>
                    </div>

                    <div class="border-t border-slate-100 dark:border-white/10 py-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        (click)="fb.signOut(); profileMenuOpen.set(false)"
                        class="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">logout</mat-icon>
                        <span>{{ i18n.bi('Log out', 'লগ আউট') }}</span>
                      </button>
                    </div>
                  </div>
                }
              </div>
            } @else {
              <button
                type="button"
                (click)="signInAsAdmin()"
                class="custom-curved-btn gradient-brand min-h-[34px] px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                  <span>Sign In as Super Admin</span>
                </span>
              </button>
            }
          </div>
        </header>

        <!-- Auth Gate -->
        @if (!fb.authReady()) {
          <div class="p-6 lg:p-10 space-y-4">
            <div class="h-8 w-56 rounded-lg bg-slate-200"></div>
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              @for (i of [1, 2, 3, 4]; track i) {
                <div class="h-28 rounded-xl bg-slate-200"></div>
              }
            </div>
          </div>
        } @else if (!fb.isSuperAdmin()) {
          <div class="p-6 lg:p-10 max-w-xl">
            <div class="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
              <div class="gradient-brand inline-flex h-12 w-12 items-center justify-center rounded-xl text-white">
                <mat-icon class="!text-[24px]">lock</mat-icon>
              </div>
              <h1 class="mt-4 text-xl font-bold text-slate-950">Super Admin Authorization Required</h1>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">
                Sign in with an authorized platform administrator Google account (<span class="font-mono text-xs text-slate-800">shopnohinbalokbd&#64;gmail.com</span> or <span class="font-mono text-xs text-slate-800">ahmedbijoybd&#64;gmail.com</span>) to manage tenants, dynamic features, billing approvals, brand colors, and global platform fonts.
              </p>
              <button
                type="button"
                (click)="signInAsAdmin()"
                class="custom-curved-btn gradient-brand mt-5 text-xs"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                  <span>Authenticate with Google</span>
                </span>
              </button>
            </div>
          </div>
        } @else {
          <main class="flex-1 p-4 sm:p-6 space-y-5 sm:space-y-6 w-full">
            <!-- OVERVIEW TAB -->
            @if (activeTab() === 'overview') {
              <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                  {{ i18n.bi('Overview', 'ওভারভিউ') }}
                </h1>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    (click)="openFraudAdminTab()"
                    class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/75 dark:bg-white/[0.06] backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-100 hover:border-[#032679]/40 dark:hover:border-white/30 hover:bg-white/95 dark:hover:bg-white/10 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none whitespace-nowrap shrink-0 transition-all"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-orange-400">verified_user</mat-icon>
                    <span>{{ i18n.bi('Main Fraud Hub & DB', 'মেইন ফ্রড হাব ও ডেটাবেস') }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="activeTab.set('settings')"
                    class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/75 dark:bg-white/[0.06] backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-100 hover:border-orange-300 dark:hover:border-white/30 hover:bg-white/95 dark:hover:bg-white/10 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none whitespace-nowrap shrink-0 transition-all"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700] dark:text-orange-400">palette</mat-icon>
                    <span>{{ i18n.bi('Theme & Font Settings', 'থিম ও ফন্ট সেটিংস') }}</span>
                  </button>
                </div>
              </div>

              <!-- DropX Gradient KPI Cards (Exact Store Admin Structure & Polish) -->
              <div class="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
                <button
                  type="button"
                  (click)="activeTab.set('tenants')"
                  class="metric-card gradient-navy text-left text-white shadow-[0_6px_20px_-6px_rgba(15,23,42,0.18)] dark:shadow-sm ring-1 ring-white/40 dark:ring-white/15 group cursor-pointer"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-center justify-between gap-2 w-full">
                    <span class="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-white/20 shrink-0 transition-transform duration-300 group-hover:scale-110">
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px] sm:!text-[18px] sm:!w-[18px] sm:!h-[18px] text-white">storefront</mat-icon>
                    </span>
                  </div>
                  <div class="relative z-10 mt-0.5 sm:mt-1 min-w-0">
                    <p class="text-[11px] sm:text-xs font-medium text-white/95 leading-tight truncate">
                      {{ i18n.bi('Registered Stores', 'নিবন্ধিত স্টোর') }}
                    </p>
                    <p class="mt-0.5 font-mono text-[16px] sm:text-xl font-bold tracking-tight text-white tabular-nums leading-tight truncate">
                      {{ store.allTenants().length }}
                    </p>
                    <p class="hidden sm:block mt-0.5 font-mono text-[11px] text-white/80 tabular-nums leading-tight truncate">
                      {{ i18n.bi('Active multi-tenant workspaces', 'সক্রিয় মাল্টি-টেন্যান্ট স্টোর') }}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="activeTab.set('billing')"
                  class="metric-card gradient-tangerine text-left text-white shadow-[0_6px_20px_-6px_rgba(15,23,42,0.18)] dark:shadow-sm ring-1 ring-white/40 dark:ring-white/15 group cursor-pointer"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-center justify-between gap-2 w-full">
                    <span class="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-white/20 shrink-0 transition-transform duration-300 group-hover:scale-110">
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px] sm:!text-[18px] sm:!w-[18px] sm:!h-[18px] text-white">payments</mat-icon>
                    </span>
                  </div>
                  <div class="relative z-10 mt-0.5 sm:mt-1 min-w-0">
                    <p class="text-[11px] sm:text-xs font-medium text-white/95 leading-tight truncate">
                      {{ i18n.bi('Pending Billing Review', 'পেন্ডিং বিলিং রিভিউ') }}
                    </p>
                    <p class="mt-0.5 font-mono text-[16px] sm:text-xl font-bold tracking-tight text-white tabular-nums leading-tight truncate">
                      {{ pendingBillingCount() }}
                    </p>
                    <p class="hidden sm:block mt-0.5 font-mono text-[11px] text-white/80 tabular-nums leading-tight truncate">
                      {{ i18n.bi('Awaiting payment approval', 'পেমেন্ট অ্যাপ্রুভালের অপেক্ষায়') }}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="activeTab.set('packages')"
                  class="metric-card gradient-success text-left text-white shadow-[0_6px_20px_-6px_rgba(15,23,42,0.18)] dark:shadow-sm ring-1 ring-white/40 dark:ring-white/15 group cursor-pointer"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-center justify-between gap-2 w-full">
                    <span class="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-white/20 shrink-0 transition-transform duration-300 group-hover:scale-110">
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px] sm:!text-[18px] sm:!w-[18px] sm:!h-[18px] text-white">extension</mat-icon>
                    </span>
                  </div>
                  <div class="relative z-10 mt-0.5 sm:mt-1 min-w-0">
                    <p class="text-[11px] sm:text-xs font-medium text-white/95 leading-tight truncate">
                      {{ i18n.bi('Dynamic Features', 'ডায়নামিক ফিচার') }}
                    </p>
                    <p class="mt-0.5 font-mono text-[16px] sm:text-xl font-bold tracking-tight text-white tabular-nums leading-tight truncate">
                      {{ store.features().length }}
                    </p>
                    <p class="hidden sm:block mt-0.5 font-mono text-[11px] text-white/80 tabular-nums leading-tight truncate">
                      {{ i18n.bi('SaaS feature modules active', 'সক্রিয় প্ল্যাটফর্ম মডিউল') }}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="activeTab.set('themes')"
                  class="metric-card gradient-purple text-left text-white shadow-[0_6px_20px_-6px_rgba(15,23,42,0.18)] dark:shadow-sm ring-1 ring-white/40 dark:ring-white/15 group cursor-pointer"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-center justify-between gap-2 w-full">
                    <span class="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-white/20 shrink-0 transition-transform duration-300 group-hover:scale-110">
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px] sm:!text-[18px] sm:!w-[18px] sm:!h-[18px] text-white">dashboard_customize</mat-icon>
                    </span>
                  </div>
                  <div class="relative z-10 mt-0.5 sm:mt-1 min-w-0">
                    <p class="text-[11px] sm:text-xs font-medium text-white/95 leading-tight truncate">
                      {{ i18n.bi('Themes / Section Blocks', 'থিম ও সেকশন ব্লক') }}
                    </p>
                    <p class="mt-0.5 font-mono text-[16px] sm:text-xl font-bold tracking-tight text-white tabular-nums leading-tight truncate">
                      {{ store.themes().length }} / {{ store.blocks().length }}
                    </p>
                    <p class="hidden sm:block mt-0.5 font-mono text-[11px] text-white/80 tabular-nums leading-tight truncate">
                      {{ i18n.bi('Plug & play storefront kits', 'রেডি-মেড থিম ও ব্লক') }}
                    </p>
                  </div>
                </button>
              </div>

              @if (store.packages().length === 0) {
                <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none">
                  <div>
                    <h2 class="text-base font-bold text-slate-950 dark:text-white">Bootstrap Initial SaaS Catalog</h2>
                    <p class="mt-1 text-xs text-slate-600 dark:text-neutral-400">
                      Seed 3 Packages, 24 Features, 2 Ready-Made Themes, 16 Plug & Play Blocks, Brand Palette, and EN/BN Fonts in one click.
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="bootstrapCatalog()"
                    [disabled]="store.seeding()"
                    class="custom-curved-btn gradient-brand text-xs shrink-0"
                  >
                    <app-btn-bubbles />
                    <span class="btn-content">
                      <mat-icon class="!text-[16px] !w-4 !h-4">auto_fix_high</mat-icon>
                      <span>{{ store.seeding() ? 'Seeding...' : 'Initialize Catalog Now' }}</span>
                    </span>
                  </button>
                </div>
              }

              <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md overflow-hidden shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none">
                <div class="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 px-5 py-3.5">
                  <div>
                    <h2 class="text-sm font-bold text-slate-950 dark:text-white">Recent Billing & Unlock Requests</h2>
                    <p class="text-[11px] text-slate-500 dark:text-neutral-400">Latest bKash / Nagad / Auto payment requests awaiting Super Admin approval</p>
                  </div>
                  <button
                    type="button"
                    (click)="activeTab.set('billing')"
                    class="text-xs font-semibold text-[#032679] hover:text-[#f37700] whitespace-nowrap"
                  >
                    Open full queue →
                  </button>
                </div>
                @if (store.subscriptionRequests().length === 0) {
                  <p class="p-6 text-xs text-slate-500">No billing unlock submissions yet.</p>
                } @else {
                  <div class="overflow-x-auto">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>Store</th>
                          <th>Target</th>
                          <th>Method & TrxID</th>
                          <th class="!text-right">Amount</th>
                          <th>Status</th>
                          <th class="!text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (req of store.subscriptionRequests().slice(0, 5); track req.id) {
                          <tr>
                            <td class="font-semibold text-slate-950">{{ req.tenantName || req.tenantId }}</td>
                            <td class="text-slate-600">{{ req.targetLabel || req.targetKey }}</td>
                            <td class="font-mono text-slate-700">{{ req.paymentMethod }} · {{ req.trxId }}</td>
                            <td class="text-right font-mono font-semibold tabular-nums">৳{{ req.amountBdt | number }}</td>
                            <td class="font-semibold" [class]="req.status === 'APPROVED' ? 'text-emerald-700' : req.status === 'REJECTED' ? 'text-red-600' : 'text-amber-600'">
                              {{ req.status }}
                            </td>
                            <td class="text-right">
                              @if (req.status === 'PENDING_REVIEW') {
                                <button
                                  type="button"
                                  (click)="approveBilling(req)"
                                  class="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                                >
                                  Approve & Unlock
                                </button>
                              } @else {
                                <span class="text-slate-400">Processed</span>
                              }
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              </div>
            }

            <!-- TENANTS & OVERRIDES TAB -->
            @if (activeTab() === 'tenants') {
              <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div class="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                  <div class="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-4">
                    <h2 class="text-sm font-bold text-slate-950">Merchant Stores ({{ store.allTenants().length }})</h2>
                    <div class="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        (click)="refreshSuperAdminData(true)"
                        [disabled]="refreshingTenants()"
                        class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <mat-icon class="!text-[15px] !w-4 !h-4" [class.animate-spin]="refreshingTenants()">refresh</mat-icon>
                        <span>{{ i18n.bi('Refresh', 'রিফ্রেশ') }}</span>
                      </button>
                      <a
                        routerLink="/signup"
                        class="custom-curved-btn gradient-brand min-h-[34px] px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0"
                      >
                        <app-btn-bubbles />
                        <span class="btn-content">
                          <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
                          <span>New Store</span>
                        </span>
                      </a>
                    </div>
                  </div>
                  @if (store.allTenants().length === 0) {
                    <p class="p-6 text-xs text-slate-500">No stores created yet. Click New Store to provision one.</p>
                  } @else {
                    <div class="divide-y divide-slate-100">
                      @for (t of store.allTenants(); track t.id) {
                        <div
                          class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50 transition-colors"
                          [class]="selectedTenant()?.id === t.id ? 'bg-blue-50/60' : ''"
                        >
                          <button
                            type="button"
                            (click)="selectTenantForOverride(t)"
                            class="min-w-0 text-left flex-1"
                          >
                            <p class="text-sm font-semibold text-slate-950 truncate flex items-center gap-2">
                              <span class="truncate">{{ t.name }}</span>
                              @if (t.storageSource === 'SERVER') {
                                <span class="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#032679] shrink-0">
                                  EMAIL AUTH
                                </span>
                              }
                            </p>
                            <p class="mt-0.5 text-xs text-slate-500 font-mono">
                              /store/{{ t.slug }} · {{ t.packageId }} · {{ t.subscriptionStatus }}@if (tenantLifecycleFor(t).daysLeft > 0) { · {{ tenantLifecycleFor(t).daysLeft }}d }
                            </p>
                          </button>
                          <div class="flex items-center gap-2 shrink-0">
                            <a
                              [routerLink]="['/store', t.slug]"
                              class="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                            >
                              Storefront
                            </a>
                            <button
                              type="button"
                              (click)="selectTenantForOverride(t)"
                              class="rounded-md bg-[#032679] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95 whitespace-nowrap"
                            >
                              Manage Overrides
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  }
                </div>

                <!-- Right Panel: Per-Tenant Overrides -->
                <div class="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  @if (selectedTenant(); as t) {
                    <div class="flex items-center justify-between border-b border-slate-200 pb-3">
                      <div>
                        <h3 class="text-sm font-bold text-slate-950">{{ t.name }}</h3>
                        <p class="text-xs text-slate-500 font-mono">{{ t.id }}</p>
                      </div>
                      <button
                        type="button"
                        (click)="toggleDomainVerified(t)"
                        class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0"
                        [class]="t.domainVerified ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'"
                      >
                        {{ t.domainVerified ? 'Domain Verified' : 'Verify Domain' }}
                      </button>
                    </div>

                    <div class="mt-4 grid grid-cols-2 gap-3">
                      <label class="block text-[11px] font-semibold text-slate-600">
                        <span>Package</span>
                        <select
                          [value]="t.packageId"
                          (change)="updateTenantPlan(t, $any($event.target).value, t.subscriptionStatus)"
                          class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-950"
                        >
                          @for (p of store.packages(); track p.id) {
                            <option [value]="p.id">{{ p.name }}</option>
                          }
                        </select>
                      </label>
                      <label class="block text-[11px] font-semibold text-slate-600">
                        <span>Subscription Status</span>
                        <select
                          [value]="t.subscriptionStatus"
                          (change)="updateTenantPlan(t, t.packageId, $any($event.target).value)"
                          class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-950"
                        >
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="TRIAL">TRIAL</option>
                          <option value="SUSPENDED">SUSPENDED</option>
                          <option value="EXPIRED">EXPIRED</option>
                        </select>
                      </label>
                    </div>

                    <!-- Custom Subscription Validity Override (Years / Months / Days) -->
                    @let tLc = tenantLifecycleFor(t);
                    <div class="mt-4 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/75 dark:bg-white/[0.04] p-3.5 space-y-3">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="min-w-0">
                          <p class="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <mat-icon class="!text-[15px] !w-4 !h-4 text-[#032679] dark:text-orange-400">calendar_month</mat-icon>
                            <span>{{ i18n.bi('Custom Validity Duration', 'কাস্টম মেয়াদ (দিন / মাস / বছর)') }}</span>
                          </p>
                          <p class="text-[10.5px] text-slate-500 dark:text-neutral-400">
                            {{ i18n.bi('Set exact duration or extend remaining validity', 'নির্দিষ্ট মেয়াদ সেট করুন অথবা বর্তমান মেয়াদের সাথে যোগ করুন') }}
                          </p>
                        </div>
                        <span
                          [class]="
                            'rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums shrink-0 ' +
                            (tLc.daysLeft > 0
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : tLc.inGracePeriod
                                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300'
                                : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300')
                          "
                        >
                          @if (tLc.daysLeft > 0) {
                            {{ tLc.daysLeft }}d {{ i18n.bi('left', 'বাকি') }} · {{ formatExpiryShort(tLc.expiresAtIso) }}
                          } @else if (tLc.inGracePeriod) {
                            {{ i18n.bi('Grace', 'গ্রেস') }} {{ tLc.graceDaysLeft }}d
                          } @else {
                            {{ i18n.bi('Expired', 'মেয়াদ শেষ') }}
                          }
                        </span>
                      </div>

                      <!-- Mode Toggle: Set From Today vs Add/Extend -->
                      <div class="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          (click)="setTenantValidityMode('SET')"
                          [class]="
                            'rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all ' +
                            (tenantValidityMode() === 'SET'
                              ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                              : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-neutral-300 hover:border-slate-400')
                          "
                        >
                          {{ i18n.bi('Set From Today', 'আজ থেকে সেট করুন') }}
                        </button>
                        <button
                          type="button"
                          (click)="setTenantValidityMode('ADD')"
                          [class]="
                            'rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all ' +
                            (tenantValidityMode() === 'ADD'
                              ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                              : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-neutral-300 hover:border-slate-400')
                          "
                        >
                          {{ i18n.bi('+ Add / Extend', '+ মেয়াদ যোগ করুন') }}
                        </button>
                      </div>

                      <!-- Quick Duration Presets -->
                      <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        @for (preset of tenantValidityPresets; track preset.id) {
                          <button
                            type="button"
                            (click)="applyTenantValidityPreset(preset)"
                            [class]="
                              'rounded-lg border px-1.5 py-1 text-[10.5px] font-bold text-center transition-all whitespace-nowrap ' +
                              (isValidityPresetActive(preset)
                                ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                                : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-600 dark:text-neutral-300 hover:border-slate-400')
                            "
                          >
                            {{ preset.label }}
                          </button>
                        }
                      </div>

                      <!-- Custom Years / Months / Days Form -->
                      <form [formGroup]="tenantValidityForm" (ngSubmit)="applyTenantCustomValidity(t)" class="space-y-2.5">
                        <div class="grid grid-cols-3 gap-2">
                          <label class="block text-[10.5px] font-semibold text-slate-600 dark:text-neutral-300">
                            <span>{{ i18n.bi('Years', 'বছর') }}</span>
                            <input
                              type="number"
                              min="0"
                              max="10"
                              formControlName="years"
                              (input)="bumpValidityPreview()"
                              class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-950 tabular-nums"
                            />
                          </label>
                          <label class="block text-[10.5px] font-semibold text-slate-600 dark:text-neutral-300">
                            <span>{{ i18n.bi('Months', 'মাস') }}</span>
                            <input
                              type="number"
                              min="0"
                              max="36"
                              formControlName="months"
                              (input)="bumpValidityPreview()"
                              class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-950 tabular-nums"
                            />
                          </label>
                          <label class="block text-[10.5px] font-semibold text-slate-600 dark:text-neutral-300">
                            <span>{{ i18n.bi('Days', 'দিন') }}</span>
                            <input
                              type="number"
                              min="0"
                              max="3650"
                              formControlName="days"
                              (input)="bumpValidityPreview()"
                              class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-950 tabular-nums"
                            />
                          </label>
                        </div>

                        <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-white/[0.04] px-2.5 py-1.5 text-[11px]">
                          <span class="text-slate-600 dark:text-neutral-300">
                            @if (tenantValidityInputDays() > 0) {
                              {{ i18n.bi('New Validity:', 'নতুন মেয়াদ:') }}
                              <strong class="font-mono text-slate-950 dark:text-white tabular-nums">
                                {{ tenantValidityPreviewSummary(t).totalDays }}d
                              </strong>
                            } @else {
                              {{ i18n.bi('Enter years, months, or days above', 'বছর, মাস বা দিন লিখুন') }}
                            }
                          </span>
                          @if (tenantValidityInputDays() > 0) {
                            <span class="font-mono text-[10.5px] font-semibold text-[#032679] dark:text-orange-300 shrink-0">
                              {{ i18n.bi('Until', 'পর্যন্ত') }} {{ formatExpiryShort(tenantValidityPreviewSummary(t).expiresIso) }}
                            </span>
                          }
                        </div>

                        <button
                          type="submit"
                          [disabled]="savingTenantValidity() || tenantValidityInputDays() <= 0"
                          class="custom-curved-btn gradient-brand w-full min-h-[36px] py-1.5 text-xs disabled:opacity-50"
                        >
                          <app-btn-bubbles />
                          <span class="btn-content">
                            <mat-icon class="!text-[16px] !w-4 !h-4">event_available</mat-icon>
                            <span>
                              {{
                                savingTenantValidity()
                                  ? i18n.bi('Applying Validity...', 'আপডেট হচ্ছে...')
                                  : tenantValidityMode() === 'ADD'
                                    ? i18n.bi('Extend Store Validity', 'মেয়াদ বাড়ান ও সেভ করুন')
                                    : i18n.bi('Apply Custom Validity', 'কাস্টম মেয়াদ অ্যাক্টিভ করুন')
                              }}
                            </span>
                          </span>
                        </button>
                      </form>
                    </div>

                    <div class="mt-5">
                      <p class="text-xs font-bold text-slate-900">Independent Feature Overrides</p>
                      <p class="mt-0.5 text-[11px] text-slate-500">
                        Effective = Package ∪ Grants - Revokes. Toggle any module independently.
                      </p>

                      <div class="mt-3 max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                        @for (feat of store.features(); track feat.key) {
                          <div class="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <div class="min-w-0">
                              <p class="font-medium text-slate-900 truncate">{{ feat.name }}</p>
                              <p class="font-mono text-[10px] text-slate-500">{{ feat.key }}</p>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                (click)="setFeatureOverride(t, feat.key, 'GRANT')"
                                class="rounded px-2 py-0.5 text-[11px] font-medium border"
                                [class]="t.grantedFeatures.includes(feat.key) ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-100'"
                              >
                                Grant
                              </button>
                              <button
                                type="button"
                                (click)="setFeatureOverride(t, feat.key, 'INHERIT')"
                                class="rounded px-2 py-0.5 text-[11px] font-medium border"
                                [class]="!t.grantedFeatures.includes(feat.key) && !t.revokedFeatures.includes(feat.key) ? 'border-[#032679] bg-[#032679] text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-100'"
                              >
                                Pkg
                              </button>
                              <button
                                type="button"
                                (click)="setFeatureOverride(t, feat.key, 'REVOKE')"
                                class="rounded px-2 py-0.5 text-[11px] font-medium border"
                                [class]="t.revokedFeatures.includes(feat.key) ? 'border-red-600 bg-red-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-100'"
                              >
                                Revoke
                              </button>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  } @else {
                    <p class="text-xs text-slate-500">Select a store on the left to inspect and configure independent package/feature overrides.</p>
                  }
                </div>
              </div>
            }

            <!-- PACKAGES & DYNAMIC FEATURES TAB -->
            @if (activeTab() === 'packages') {
              <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <!-- Packages List & Form -->
                <div class="lg:col-span-5 space-y-4">
                  <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 class="text-sm font-bold text-slate-950">Create / Update Subscription Package</h2>
                    <form [formGroup]="pkgForm" (ngSubmit)="savePackage()" class="mt-4 space-y-3 text-xs">
                      <div class="grid grid-cols-2 gap-3">
                        <label class="block font-medium text-slate-700">
                          <span>Package ID</span>
                          <input formControlName="id" placeholder="pro_scale" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                        </label>
                        <label class="block font-medium text-slate-700">
                          <span>Display Name (EN)</span>
                          <input formControlName="name" placeholder="Pro Scale" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
                        </label>
                      </div>
                      <div class="grid grid-cols-2 gap-3">
                        <label class="block font-medium text-slate-700">
                          <span>Bengali Name (বাংলা নাম)</span>
                          <input formControlName="nameBn" placeholder="নবযাত্রা প্যাক" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
                        </label>
                        <label class="block font-medium text-slate-700">
                          <span>Package Icon</span>
                          <select formControlName="icon" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2">
                            <option value="rocket_launch">Rocket (Starter)</option>
                            <option value="workspace_premium">Crown / Medal (Growth)</option>
                            <option value="diamond">Diamond (Enterprise)</option>
                            <option value="auto_awesome">Sparkle</option>
                            <option value="storefront">Storefront</option>
                            <option value="bolt">Bolt</option>
                          </select>
                        </label>
                      </div>
                      <div class="grid grid-cols-2 gap-3">
                        <label class="block font-medium text-slate-700">
                          <span>Monthly (৳)</span>
                          <input type="number" formControlName="monthlyPriceBdt" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                        </label>
                        <label class="block font-medium text-slate-700">
                          <span>Yearly (৳)</span>
                          <input type="number" formControlName="yearlyPriceBdt" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                        </label>
                      </div>
                      <div class="grid grid-cols-3 gap-2">
                        <label class="block font-medium text-slate-700">
                          <span>Products</span>
                          <input type="number" formControlName="productLimit" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono" />
                        </label>
                        <label class="block font-medium text-slate-700">
                          <span>Orders/mo</span>
                          <input type="number" formControlName="monthlyOrderLimit" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono" />
                        </label>
                        <label class="block font-medium text-slate-700">
                          <span>Staff</span>
                          <input type="number" formControlName="staffLimit" class="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono" />
                        </label>
                      </div>
                      <div>
                        <p class="block font-medium text-slate-700 mb-1.5">Included Features</p>
                        <div class="max-h-40 overflow-y-auto grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 p-2.5">
                          @for (f of store.features(); track f.key) {
                            <label class="flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                [checked]="selectedPkgFeatures().has(f.key)"
                                (change)="togglePkgFeature(f.key)"
                              />
                              <span class="truncate">{{ f.name }}</span>
                            </label>
                          }
                        </div>
                      </div>
                      <button
                        type="submit"
                        [disabled]="pkgForm.invalid"
                        class="custom-curved-btn gradient-brand w-full text-xs disabled:opacity-50"
                      >
                        <app-btn-bubbles />
                        <span class="btn-content">
                          <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                          <span>Save Package</span>
                        </span>
                      </button>
                    </form>
                  </div>

                  <div class="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-xs">
                    @for (p of store.packages(); track p.id) {
                      <div class="flex items-center justify-between px-4 py-3 text-xs">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#032679]">
                            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">{{ p.icon || 'rocket_launch' }}</mat-icon>
                          </span>
                          <div class="min-w-0">
                            <p class="font-semibold text-slate-950 truncate">
                              {{ p.name }}
                              @if (p.nameBn) {
                                <span class="text-slate-500 font-normal">· {{ p.nameBn }}</span>
                              }
                              <span class="ml-1 font-mono text-slate-400">({{ p.id }})</span>
                            </p>
                            <p class="text-slate-500 font-mono">৳{{ p.monthlyPriceBdt }}/mo · {{ p.featureKeys.length }} features</p>
                          </div>
                        </div>
                        <button type="button" (click)="editPackage(p)" class="font-semibold text-[#032679] hover:text-[#f37700] shrink-0">Edit</button>
                      </div>
                    }
                  </div>
                </div>

                <!-- Dynamic Feature Registry -->
                <div class="lg:col-span-7 space-y-4">
                  <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 class="text-sm font-bold text-slate-950">Dynamic Feature & Add-on Registry</h2>
                    <p class="mt-0.5 text-xs text-slate-500">
                      Register any new module dynamically so Store Admins see it with Lock / Preview / 1-Click Unlock in their Settings Hub.
                    </p>
                    <form [formGroup]="featForm" (ngSubmit)="saveFeature()" class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <input formControlName="key" placeholder="feature_key (e.g. whatsapp_bot)" class="rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                      <input formControlName="name" placeholder="Feature Display Name" class="rounded-lg border border-slate-200 px-3 py-2" />
                      <select formControlName="category" class="rounded-lg border border-slate-200 px-3 py-2">
                        <option value="CORE_OPERATIONS">CORE_OPERATIONS</option>
                        <option value="LOGISTICS">LOGISTICS</option>
                        <option value="PAYMENTS">PAYMENTS</option>
                        <option value="MARKETING_PIXEL">MARKETING_PIXEL</option>
                        <option value="FRAUD_SECURITY">FRAUD_SECURITY</option>
                        <option value="DESIGN_BRANDING">DESIGN_BRANDING</option>
                        <option value="ACCOUNTS_ERP">ACCOUNTS_ERP</option>
                      </select>
                      <div class="grid grid-cols-2 gap-2">
                        <input type="number" formControlName="addonPriceBdt" placeholder="Add-on ৳" class="rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                        <input formControlName="icon" placeholder="material icon" class="rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                      </div>
                      <input formControlName="routePath" placeholder="/admin/settings/..." class="rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                      <input formControlName="description" placeholder="Short card description" class="rounded-lg border border-slate-200 px-3 py-2" />
                      <div class="sm:col-span-2">
                        <button
                          type="submit"
                          [disabled]="featForm.invalid"
                          class="custom-curved-btn gradient-brand text-xs disabled:opacity-50"
                        >
                          <app-btn-bubbles />
                          <span class="btn-content">
                            <mat-icon class="!text-[16px] !w-4 !h-4">add_circle</mat-icon>
                            <span>Register / Update Feature</span>
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>

                  <div class="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                    <div class="max-h-96 overflow-y-auto divide-y divide-slate-100">
                      @for (f of store.features(); track f.key) {
                        <div class="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-slate-50">
                          <div class="flex items-center gap-3 min-w-0">
                            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#032679] shrink-0">
                              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ f.icon }}</mat-icon>
                            </span>
                            <div class="min-w-0">
                              <p class="font-semibold text-slate-950 truncate">{{ f.name }}</p>
                              <p class="font-mono text-[11px] text-slate-500 truncate">{{ f.key }} · {{ f.category }} · ৳{{ f.addonPriceBdt }}</p>
                            </div>
                          </div>
                          <button type="button" (click)="editFeature(f)" class="font-semibold text-[#032679] hover:text-[#f37700] shrink-0">Edit</button>
                        </div>
                      }
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- THEMES & PLUG-AND-PLAY BLOCKS TAB -->
            @if (activeTab() === 'themes') {
              <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h2 class="text-sm font-bold text-slate-950">Ready-Made Storefront Themes ({{ store.themes().length }})</h2>
                  <div class="mt-4 space-y-3">
                    @for (th of store.themes(); track th.id) {
                      <div class="rounded-xl border border-slate-200 p-4 text-xs hover:border-[#032679]/40 transition-colors">
                        <div class="flex items-center justify-between gap-2">
                          <p class="font-bold text-slate-950">{{ th.name }}</p>
                          <span class="font-mono font-semibold text-[#032679]">{{ th.tier }} · ৳{{ th.unlockPriceBdt | number }}</span>
                        </div>
                        <p class="mt-1 text-slate-600">{{ th.description }}</p>
                        <p class="mt-2 font-mono text-[11px] text-slate-500">
                          {{ th.headerBlockId }} / {{ th.sliderBlockId }} / {{ th.productCardBlockId }}
                        </p>
                      </div>
                    }
                  </div>
                </div>

                <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h2 class="text-sm font-bold text-slate-950">Plug & Play Section Block Registry ({{ store.blocks().length }})</h2>
                  <form [formGroup]="blockForm" (ngSubmit)="saveBlock()" class="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    <input formControlName="id" placeholder="block_id" class="rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                    <select formControlName="slot" class="rounded-lg border border-slate-200 px-2.5 py-2">
                      <option value="HEADER">HEADER</option>
                      <option value="SLIDER">SLIDER</option>
                      <option value="CATEGORY">CATEGORY</option>
                      <option value="PRODUCT_CARD">PRODUCT_CARD</option>
                      <option value="FOOTER">FOOTER</option>
                    </select>
                    <input formControlName="name" placeholder="Block Display Name" class="rounded-lg border border-slate-200 px-3 py-2" />
                    <div class="grid grid-cols-2 gap-2">
                      <select formControlName="tier" class="rounded-lg border border-slate-200 px-2 py-2">
                        <option value="FREE">FREE</option>
                        <option value="PACKAGE">PACKAGE</option>
                        <option value="PREMIUM">PREMIUM</option>
                      </select>
                      <input type="number" formControlName="unlockPriceBdt" placeholder="৳" class="rounded-lg border border-slate-200 px-2 py-2 font-mono" />
                    </div>
                    <button type="submit" [disabled]="blockForm.invalid" class="custom-curved-btn gradient-brand col-span-2 w-full text-xs disabled:opacity-50">
                      <app-btn-bubbles />
                      <span class="btn-content">Save Plug & Play Block</span>
                    </button>
                  </form>

                  <div class="mt-4 max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    @for (b of store.blocks(); track b.id) {
                      <div class="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <p class="font-semibold text-slate-950">{{ b.name }}</p>
                          <p class="font-mono text-[11px] text-slate-500">{{ b.slot }} · {{ b.tier }} · ৳{{ b.unlockPriceBdt }}</p>
                        </div>
                        <span class="font-mono text-[11px] text-slate-400">{{ b.variantKey }}</span>
                      </div>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- HYBRID BILLING REVIEW QUEUE -->
            @if (activeTab() === 'billing') {
              <div class="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                <div class="border-b border-slate-200 px-5 py-4">
                  <h2 class="text-sm font-bold text-slate-950">Hybrid Auto & Manual TrxID Approval Queue</h2>
                  <p class="text-xs text-slate-500">Approving automatically unlocks the feature/theme/package and notifies the store admin.</p>
                </div>
                @if (store.subscriptionRequests().length === 0) {
                  <p class="p-6 text-xs text-slate-500">No subscription or feature unlock requests in queue.</p>
                } @else {
                  <div class="overflow-x-auto">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>Store</th>
                          <th>Type & Target</th>
                          <th>Method / TrxID / Sender</th>
                          <th class="!text-right">Amount</th>
                          <th>Status</th>
                          <th class="!text-right">Decision</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (req of store.subscriptionRequests(); track req.id) {
                          <tr>
                            <td class="font-semibold text-slate-950">{{ req.tenantName || req.tenantId }}</td>
                            <td class="text-slate-700">
                              <span>{{ req.requestType }} · {{ req.targetLabel || req.targetKey }}</span>
                              @if (req.billingCycleMonths) {
                                <span class="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                                  {{ req.billingCycleMonths === 12 ? '1 yr' : req.billingCycleMonths + ' mo' }}
                                </span>
                              }
                            </td>
                            <td class="font-mono text-slate-600">
                              {{ req.paymentMethod }} · {{ req.trxId }} {{ req.senderPhone ? '· ' + req.senderPhone : '' }}
                            </td>
                            <td class="text-right font-mono font-semibold tabular-nums">৳{{ req.amountBdt | number }}</td>
                            <td class="font-semibold" [class]="req.status === 'APPROVED' ? 'text-emerald-700' : req.status === 'REJECTED' ? 'text-red-600' : 'text-amber-600'">
                              {{ req.status }}
                            </td>
                            <td class="text-right space-x-2 whitespace-nowrap">
                              @if (req.status === 'PENDING_REVIEW') {
                                <button
                                  type="button"
                                  (click)="approveBilling(req)"
                                  class="rounded-md bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  Approve & Unlock
                                </button>
                                <button
                                  type="button"
                                  (click)="rejectBilling(req)"
                                  class="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                                >
                                  Reject
                                </button>
                              } @else {
                                <span class="text-slate-400">Locked ({{ req.status }})</span>
                              }
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              </div>
            }

            <!-- MAIN FRAUD HUB, MASTER INTELLIGENCE DB & BD COURIER KEY POOL -->
            @if (activeTab() === 'fraud_hub') {
              <div class="space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                      {{ i18n.bi('Main Fraud Hub & Master Database', 'মেইন ফ্রড হাব ও মাস্টার ডেটাবেস') }}
                    </h1>
                    <p class="text-xs text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Centralized multi-store customer risk intelligence database, global allow/block overrides, encrypted BD Courier pool keys, and per-store quotas.', 'সব স্টোরের কেন্দ্রীয় কাস্টমার ফ্রড ডেটাবেস, গ্লোবাল Allow/Block কন্ট্রোল, BD কুরিয়ার কী রোটেশন এবং স্টোর কোটা পরিচালনা করুন।') }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="loadFraudAdminWorkspace()"
                    [disabled]="fraudHubLoading()"
                    class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4" [class.animate-spin]="fraudHubLoading()">sync</mat-icon>
                    <span>{{ fraudHubLoading() ? i18n.bi('Syncing...', 'সিঙ্ক হচ্ছে...') : i18n.bi('Sync Hub & Keys', 'হাব ও কী রিফ্রেশ') }}</span>
                  </button>
                </div>

                <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
                  <!-- FULL-WIDTH SUPER ADMIN MASTER FRAUD HUB & GLOBAL CUSTOMER DB (TOP PRIORITY) -->
                  <div class="lg:col-span-12 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/85 dark:bg-white/[0.06] backdrop-blur-md p-6 space-y-5 shadow-xs">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                      <div class="flex items-center gap-2.5">
                        <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 dark:bg-orange-500 text-white shrink-0">
                          <mat-icon class="!text-[20px] !w-5 !h-5">hub</mat-icon>
                        </span>
                        <div>
                          <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                            {{ i18n.bi('Master Customer Fraud Hub & Cross-Store Intelligence DB', 'মাস্টার কাস্টমার ফ্রড হাব ও গ্লোবাল ইন্টেলিজেন্স ডেটাবেস') }}
                          </h2>
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                            {{ i18n.bi('Global intelligence collected across all stores. Store Admins never see platform BD Courier pool rotation or internal scraper sources.', 'সব স্টোরের কাস্টমার ফ্রড ইন্টেলিজেন্স এক জায়গায় দেখুন, স্টোর ফিল্টার করুন এবং গ্লোবাল Allow/Block প্রয়োগ করুন।') }}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        (click)="loadFraudMasterHubDatabase()"
                        [disabled]="fraudHubLoading()"
                        class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4">refresh</mat-icon>
                        <span>{{ fraudHubLoading() ? 'Loading...' : i18n.bi('Sync Hub DB', 'হাব ডেটা রিফ্রেশ') }}</span>
                      </button>
                    </div>

                    <!-- 4 Global Hub KPI Cards -->
                    @let hubStats = fraudHubStats();
                    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] p-3.5">
                        <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Master Profiles', 'মাস্টার প্রোফাইল') }}
                        </p>
                        <p class="mt-1 font-mono text-lg font-extrabold text-slate-950 dark:text-white tabular-nums">
                          {{ hubStats.totalProfiles }}
                        </p>
                      </div>
                      <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] p-3.5">
                        <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Global Checks', 'মোট চেক') }}
                        </p>
                        <p class="mt-1 font-mono text-lg font-extrabold text-[#032679] dark:text-blue-300 tabular-nums">
                          {{ hubStats.totalChecks }}
                        </p>
                      </div>
                      <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] p-3.5">
                        <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('High Risk / Blocked', 'হাই রিস্ক / ব্লকড') }}
                        </p>
                        <p class="mt-1 font-mono text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                          {{ hubStats.highRiskCount }} / {{ hubStats.blockedCount }}
                        </p>
                      </div>
                      <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] p-3.5">
                        <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('BD Courier Pool Left Today', 'BD কুরিয়ার আজকের বাকি') }}
                        </p>
                        <p class="mt-1 font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {{ hubStats.bdCourierRemainingToday }} / {{ hubStats.bdCourierCapacityToday }}
                          <span class="text-[10px] font-normal text-slate-500">({{ hubStats.activeBdCourierKeys }} keys)</span>
                        </p>
                      </div>
                    </div>

                    <!-- Store Breakdown Pills + Filters -->
                    @if (fraudHubStoreBreakdown().length > 0) {
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Store Activity:', 'স্টোর অ্যাক্টিভিটি:') }}
                        </span>
                        <button
                          type="button"
                          (click)="onFraudHubFilterChange('tenant', '')"
                          [class]="
                            !fraudHubFilterTenantId()
                              ? 'rounded-lg bg-slate-950 dark:bg-orange-500 px-2.5 py-1 text-[11px] font-semibold text-white'
                              : 'rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/10'
                          "
                        >
                          All Stores ({{ hubStats.totalChecks }})
                        </button>
                        @for (sb of fraudHubStoreBreakdown(); track sb.tenantId) {
                          <button
                            type="button"
                            (click)="onFraudHubFilterChange('tenant', sb.tenantId)"
                            [class]="
                              fraudHubFilterTenantId() === sb.tenantId
                                ? 'rounded-lg bg-[#032679] dark:bg-orange-500 px-2.5 py-1 font-mono text-[11px] font-semibold text-white'
                                : 'rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/10'
                            "
                          >
                            {{ resolveTenantName(sb.tenantId) }} · {{ sb.totalChecks }} checks ({{ sb.blockedCount }} blk)
                          </button>
                        }
                      </div>
                    }

                    <!-- Filter Bar -->
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        [value]="fraudHubSearchQ()"
                        (input)="onFraudHubSearchInput($any($event.target).value)"
                        placeholder="Search phone number or courier..."
                        class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-slate-950 dark:text-white"
                      />
                      <select
                        [value]="fraudHubFilterTenantId()"
                        (change)="onFraudHubFilterChange('tenant', $any($event.target).value)"
                        class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-slate-950 dark:text-white"
                      >
                        <option value="">All Stores (Global View)</option>
                        @for (tn of store.allTenants(); track tn.id) {
                          <option [value]="tn.id">{{ tn.name }} ({{ tn.slug }})</option>
                        }
                      </select>
                      <select
                        [value]="fraudHubFilterRisk()"
                        (change)="onFraudHubFilterChange('risk', $any($event.target).value)"
                        class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-slate-950 dark:text-white"
                      >
                        <option value="">All Risk Levels</option>
                        <option value="HIGH">High Risk Only</option>
                        <option value="MEDIUM">Medium Risk Only</option>
                        <option value="LOW">Low Risk Only</option>
                      </select>
                      <select
                        [value]="fraudHubFilterDecision()"
                        (change)="onFraudHubFilterChange('decision', $any($event.target).value)"
                        class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-slate-950 dark:text-white"
                      >
                        <option value="">All Decisions</option>
                        <option value="block">Blocked</option>
                        <option value="review">In Review</option>
                        <option value="allow">Allowed</option>
                      </select>
                    </div>

                    <!-- Master Profiles Table -->
                    <div class="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
                      <table class="w-full text-left border-collapse">
                        <thead>
                          <tr class="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                            <th class="px-3.5 py-2.5">Customer Phone</th>
                            <th class="px-3.5 py-2.5">Courier Consolidated</th>
                            <th class="px-3.5 py-2.5">Success / Risk</th>
                            <th class="px-3.5 py-2.5">Stores Checked</th>
                            <th class="px-3.5 py-2.5">Sources</th>
                            <th class="px-3.5 py-2.5">Decision</th>
                            <th class="px-3.5 py-2.5 text-right">Global Override</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-200/70 dark:divide-white/10 text-[11.5px]">
                          @for (prof of fraudHubProfiles(); track prof.id) {
                            <tr class="hover:bg-slate-50/75 dark:hover:bg-white/[0.03]">
                              <td class="px-3.5 py-2.5 font-mono font-bold text-slate-950 dark:text-white whitespace-nowrap">
                                {{ prof.phone }}
                                <p class="text-[10px] font-normal text-slate-400">{{ prof.dataStatus }}</p>
                              </td>
                              <td class="px-3.5 py-2.5 font-mono text-slate-700 dark:text-neutral-300 whitespace-nowrap tabular-nums">
                                {{ prof.totalDelivery }}/{{ prof.totalOrders }} del · {{ prof.totalCancel }} ret
                                @if (prof.courierSummary.length > 0) {
                                  <p class="text-[10px] text-slate-500 truncate max-w-[180px]">
                                    @for (cs of prof.courierSummary.slice(0, 3); track cs.courier; let last = $last) {
                                      <span>{{ cs.courier }}:{{ cs.orders }}{{ last ? '' : ', ' }}</span>
                                    }
                                  </p>
                                }
                              </td>
                              <td class="px-3.5 py-2.5 whitespace-nowrap">
                                <span
                                  class="font-mono font-bold tabular-nums"
                                  [class]="
                                    prof.riskLevel === 'HIGH'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : prof.riskLevel === 'MEDIUM'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                  "
                                >
                                  {{ prof.successRate }}% safe (Risk {{ prof.riskScore }})
                                </span>
                              </td>
                              <td class="px-3.5 py-2.5">
                                <div class="flex flex-wrap gap-1">
                                  @for (sid of prof.storesChecked; track sid) {
                                    <span class="rounded bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:text-neutral-300">
                                      {{ resolveTenantName(sid) }}
                                    </span>
                                  }
                                </div>
                              </td>
                              <td class="px-3.5 py-2.5">
                                <div class="flex flex-wrap gap-1 max-w-[180px]">
                                  @for (src of prof.lastProviders; track src.provider) {
                                    <span
                                      class="rounded px-1.5 py-0.5 font-mono text-[10px]"
                                      [class]="
                                        src.status === 'success'
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-slate-100 text-slate-500'
                                      "
                                    >
                                      {{ src.provider }}
                                    </span>
                                  }
                                </div>
                              </td>
                              <td class="px-3.5 py-2.5 whitespace-nowrap">
                                <span
                                  class="rounded px-2 py-0.5 font-bold uppercase text-[10px]"
                                  [class]="
                                    prof.decision === 'block'
                                      ? 'bg-rose-50 text-rose-700'
                                      : prof.decision === 'review'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-emerald-50 text-emerald-700'
                                  "
                                >
                                  {{ prof.decision }}
                                </span>
                              </td>
                              <td class="px-3.5 py-2.5 text-right whitespace-nowrap">
                                <div class="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    (click)="applyMasterHubDecision(prof.phone, 'allow')"
                                    class="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2 py-1 text-[10.5px] font-semibold text-emerald-700 hover:bg-emerald-50"
                                  >
                                    <mat-icon class="!text-[13px] !w-3.5 !h-3.5">check_circle</mat-icon>
                                    <span>Allow</span>
                                  </button>
                                  <button
                                    type="button"
                                    (click)="applyMasterHubDecision(prof.phone, 'block')"
                                    class="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-[10.5px] font-semibold text-rose-700 hover:bg-rose-50"
                                  >
                                    <mat-icon class="!text-[13px] !w-3.5 !h-3.5">block</mat-icon>
                                    <span>Block</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          } @empty {
                            <tr>
                              <td colspan="7" class="px-4 py-8 text-center text-slate-500 dark:text-neutral-400">
                                {{ i18n.bi('No customer intelligence records match the selected filters yet.', 'নির্বাচিত ফিল্টারে এখনো কোনো কাস্টমার রেকর্ড পাওয়া যায়নি।') }}
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <!-- LEFT: ENCRYPTED COURIER API KEY POOL -->
                  <div class="lg:col-span-6 space-y-5">
                    <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md p-6 space-y-4 shadow-xs">
                      <div class="flex items-center justify-between gap-2">
                        <div>
                          <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                            {{ i18n.bi('Courier API Key Pool (AES-256 Encrypted)', 'কুরিয়ার API কী পুল (এনক্রিপ্টেড)') }}
                          </h2>
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                            {{ i18n.bi('Keys stay server-side with automatic daily Asia/Dhaka reset and round-robin rotation.', 'কী-গুলো সার্ভারে এনক্রিপ্টেড থাকে এবং অটো রোটেট হয়।') }}
                          </p>
                        </div>
                        <button
                          type="button"
                          (click)="loadFraudAdminWorkspace()"
                          class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">refresh</mat-icon>
                          <span>{{ i18n.bi('Refresh', 'রিফ্রেশ') }}</span>
                        </button>
                      </div>

                      <form [formGroup]="fraudKeyForm" (ngSubmit)="addFraudApiKey()" class="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4">
                        <label class="block font-medium text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Provider / Engine', 'প্রোভাইডার / ইঞ্জিন') }}</span>
                          <select formControlName="courierName" class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-slate-950 dark:text-white">
                            <option value="BD Courier">BD Courier (Primary Pool · 50/day per key)</option>
                            <option value="Steadfast Packzy">Steadfast Packzy</option>
                            <option value="IPRisk Service">IPRisk Service</option>
                            <option value="DeviceID API">DeviceID API</option>
                            <option value="EmailRisk API">EmailRisk API</option>
                            <option value="Identity Verify">Identity Verify</option>
                          </select>
                        </label>

                        <label class="block font-medium text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Allocation Scope', 'অ্যালোকেশন টাইপ') }}</span>
                          <select formControlName="allocationType" class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-slate-950 dark:text-white">
                            <option value="platform">Platform Shared Pool</option>
                            <option value="purchased">Tenant Purchased Dedicated</option>
                          </select>
                        </label>

                        <label class="block font-medium text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Assign to Store (Optional)', 'স্টোর নির্ধারণ (ঐচ্ছিক)') }}</span>
                          <select formControlName="tenantId" class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-slate-950 dark:text-white">
                            <option value="">Platform Shared Pool</option>
                            @for (tn of store.allTenants(); track tn.id) {
                              <option [value]="tn.id">{{ tn.name }} ({{ tn.slug }})</option>
                            }
                          </select>
                        </label>

                        <label class="block font-medium text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Daily Key Request Cap', 'দৈনিক রিকোয়েস্ট সীমা') }}</span>
                          <input
                            type="number"
                            formControlName="dailyLimit"
                            class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 font-mono text-slate-950 dark:text-white"
                          />
                        </label>

                        <label class="sm:col-span-2 block font-medium text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('API Key / Bearer Secret *', 'API কী / সিক্রেট *') }}</span>
                          <input
                            type="password"
                            formControlName="keyValue"
                            placeholder="Enter courier provider API token"
                            class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 font-mono text-slate-950 dark:text-white"
                          />
                        </label>

                        <div class="sm:col-span-2">
                          <button
                            type="submit"
                            [disabled]="fraudKeyForm.invalid || savingFraudAdmin()"
                            class="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 dark:bg-white px-4 py-2.5 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-50"
                          >
                            <mat-icon class="!text-[16px] !w-4 !h-4">vpn_key</mat-icon>
                            <span>{{ i18n.bi('Encrypt & Add to Key Pool', 'এনক্রিপ্ট করে পুলে যোগ করুন') }}</span>
                          </button>
                        </div>
                      </form>

                      <!-- Existing Masked Keys -->
                      <div class="space-y-2">
                        <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Configured Pool Keys', 'সক্রিয় পুল কী তালিকা') }} ({{ fraudApiKeys().length }})
                        </p>
                        @if (fraudApiKeys().length === 0) {
                          <p class="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-4 text-center text-slate-500">
                            {{ i18n.bi('No pool keys added yet. Environment BD_COURIER_API_KEY is used as fallback if set.', 'কোনো পুল কী নেই। পরিবেশ ভেরিয়েবল ব্যাকআপ হিসেবে কাজ করবে।') }}
                          </p>
                        } @else {
                          <div class="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                            @for (k of fraudApiKeys(); track k.id) {
                              <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2.5">
                                <div class="min-w-0">
                                  <div class="flex items-center gap-2">
                                    <span class="font-bold text-slate-950 dark:text-white">{{ k.courierName }}</span>
                                    <span class="font-mono text-[11px] text-slate-500 dark:text-neutral-400">{{ k.maskedKeyPreview }}</span>
                                    <span
                                      [class]="
                                        k.status === 'active'
                                          ? 'rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700'
                                          : 'rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700'
                                      "
                                    >
                                      {{ k.status }}
                                    </span>
                                  </div>
                                  <p class="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-neutral-400 tabular-nums">
                                    {{ k.allocationType }} · {{ k.tenantId || 'Shared' }} · {{ k.usedToday }} / {{ k.dailyLimit }} today
                                  </p>
                                </div>
                                <div class="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    (click)="toggleFraudKeyStatus(k)"
                                    class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/10"
                                  >
                                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ k.status === 'active' ? 'pause_circle' : 'play_circle' }}</mat-icon>
                                    <span>{{ k.status === 'active' ? 'Pause' : 'Activate' }}</span>
                                  </button>
                                  <button
                                    type="button"
                                    (click)="revokeFraudKey(k.id)"
                                    class="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                                  >
                                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_outline</mat-icon>
                                    <span>Revoke</span>
                                  </button>
                                </div>
                              </div>
                            }
                          </div>
                        }
                      </div>
                    </div>
                  </div>

                  <!-- RIGHT: STORE QUOTAS, CREDITS & VERIFICATION GATEWAY CONFIG -->
                  <div class="lg:col-span-6 space-y-5">
                    <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md p-6 space-y-4 shadow-xs">
                      <div>
                        <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                          {{ i18n.bi('Tenant Fraud Quota & Verification Access', 'স্টোর ফ্রড কোটা ও ভেরিফিকেশন গেটওয়ে') }}
                        </h2>
                        <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Assign daily lookup limits, top-up purchased credit packs, and authorize SMS/WhatsApp/Email channels per store.', 'প্রতিটি স্টোরের জন্য দৈনিক চেক কোটা, ক্রেডিট প্যাক এবং OTP চ্যানেল অনুমোদন করুন।') }}
                        </p>
                      </div>

                      <label class="block font-medium text-slate-700 dark:text-neutral-200">
                        <span>{{ i18n.bi('Target Merchant Store', 'টার্গেট স্টোর') }}</span>
                        <select
                          [value]="selectedFraudTenantId()"
                          (change)="onSelectFraudTenant($any($event.target).value)"
                          class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-slate-950 dark:text-white"
                        >
                          @for (tn of store.allTenants(); track tn.id) {
                            <option [value]="tn.id">{{ tn.name }} ({{ tn.id }})</option>
                          }
                        </select>
                      </label>

                      @if (fraudTenantUsage(); as usage) {
                        <div class="grid grid-cols-3 gap-2.5">
                          <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-3">
                            <p class="text-[10px] font-semibold text-slate-500 uppercase">Daily Quota</p>
                            <p class="mt-1 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                              {{ usage.quota.checksUsedToday }} / {{ usage.quota.dailyCheckLimit }}
                            </p>
                          </div>
                          <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-3">
                            <p class="text-[10px] font-semibold text-slate-500 uppercase">Remaining</p>
                            <p class="mt-1 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {{ usage.quota.remainingDailyChecks }}
                            </p>
                          </div>
                          <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-3">
                            <p class="text-[10px] font-semibold text-slate-500 uppercase">Extra Credits</p>
                            <p class="mt-1 font-mono text-sm font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                              {{ usage.quota.purchasedCreditsRemaining }}
                            </p>
                          </div>
                        </div>
                      }

                      <form [formGroup]="fraudQuotaForm" (ngSubmit)="saveTenantQuota()" class="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4">
                        <label class="block font-medium text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Daily Check Quota Limit', 'দৈনিক চেক কোটা') }}</span>
                          <input
                            type="number"
                            formControlName="dailyLimit"
                            class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 font-mono text-slate-950 dark:text-white"
                          />
                        </label>
                        <label class="block font-medium text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Add Purchased Credits', 'ক্রেডিট যোগ করুন') }}</span>
                          <input
                            type="number"
                            formControlName="creditsToAdd"
                            class="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 font-mono text-slate-950 dark:text-white"
                          />
                        </label>
                        <div class="sm:col-span-2 flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            [disabled]="savingFraudAdmin()"
                            class="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">save</mat-icon>
                            <span>{{ i18n.bi('Save Daily Quota', 'দৈনিক কোটা সেভ') }}</span>
                          </button>
                          <button
                            type="button"
                            (click)="grantTenantCredits()"
                            [disabled]="savingFraudAdmin()"
                            class="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">add_circle_outline</mat-icon>
                            <span>{{ i18n.bi('Grant Credit Pack', 'ক্রেডিট প্যাক দিন') }}</span>
                          </button>
                        </div>
                      </form>

                      <!-- Verification Channels Super Admin Control -->
                      <div class="space-y-2.5">
                        <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Verification Channel Permissions', 'ভেরিফিকেশন চ্যানেল অনুমোদন') }}
                        </p>
                        @for (ch of fraudTenantChannels(); track ch.channel) {
                          <div class="space-y-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-3">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p class="font-bold text-slate-950 dark:text-white">{{ ch.displayName }}</p>
                                <p class="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                                  {{ ch.secretConfigured ? 'Configured · Active' : 'Auto (Awaiting Token)' }} · Cap {{ ch.dailyCap }}/day · {{ ch.allowedBySuperAdmin ? 'Allowed' : 'Locked' }}
                                </p>
                              </div>
                              <button
                                type="button"
                                (click)="toggleSuperAdminChannelAllowance(ch.channel, !ch.allowedBySuperAdmin)"
                                [class]="
                                  ch.allowedBySuperAdmin
                                    ? 'inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100'
                                    : 'inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200'
                                "
                              >
                                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ ch.allowedBySuperAdmin ? 'lock_open' : 'lock' }}</mat-icon>
                                <span>{{ ch.allowedBySuperAdmin ? 'Allowed (Lock)' : 'Locked (Allow)' }}</span>
                              </button>
                            </div>
                            <div class="flex items-center gap-2">
                              <input
                                type="password"
                                [value]="fraudChannelSecretDrafts()[ch.channel]"
                                (input)="setFraudChannelSecretDraft(ch.channel, $any($event.target).value)"
                                [placeholder]="ch.secretConfigured ? 'Update token / API secret (optional)' : 'Paste gateway API token to auto-activate'"
                                class="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-neutral-900 px-2.5 py-1.5 font-mono text-[11px] text-slate-950 dark:text-white"
                              />
                              <button
                                type="button"
                                [disabled]="!fraudChannelSecretDrafts()[ch.channel].trim() || savingFraudAdmin()"
                                (click)="saveSuperAdminChannelSecret(ch.channel)"
                                class="inline-flex items-center gap-1 shrink-0 rounded-lg bg-[#032679] dark:bg-orange-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-45"
                              >
                                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">check</mat-icon>
                                <span>{{ i18n.bi('Save & Auto-Activate', 'সেভ ও অ্যাক্টিভ') }}</span>
                              </button>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- DEDICATED LANDING PAGE DESIGN & CMS TAB (Under Catalog & Design) -->
            @if (activeTab() === 'landing') {
              <div class="space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                      {{ i18n.bi('Landing Page', 'ল্যান্ডিং পেজ') }}
                    </h1>
                    <p class="text-xs text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Customize your public SaaS landing page brand identity, hero headline, subtitle, and support contact.', 'আপনার পাবলিক ল্যান্ডিং পেজের ব্র্যান্ড নাম, হিরো হেডলাইন, সাবটাইটেল ও সাপোর্ট হোয়াটসঅ্যাপ পরিচালনা করুন।') }}
                    </p>
                  </div>
                  <a
                    routerLink="/"
                    class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/75 dark:bg-white/[0.06] backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-[#032679] dark:text-orange-400 hover:border-orange-300 dark:hover:border-white/30 transition-all whitespace-nowrap shrink-0"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">open_in_new</mat-icon>
                    <span>{{ i18n.bi('Preview Live Landing Page', 'লাইভ ল্যান্ডিং পেজ দেখুন') }}</span>
                  </a>
                </div>

                <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div class="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-6 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none">
                    <form [formGroup]="cmsForm" (ngSubmit)="saveCms()" class="space-y-4 text-xs">
                      <div>
                        <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                          {{ i18n.bi('Hero & Public Landing Content', 'হিরো ও পাবলিক ল্যান্ডিং কনটেন্ট') }}
                        </h2>
                        <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Changes publish immediately to your public homepage.', 'পরিবর্তনগুলো সাথে সাথে আপনার পাবলিক হোমপেজে আপডেট হয়ে যাবে।') }}
                        </p>
                      </div>

                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Platform Brand Name', 'প্ল্যাটফর্ম ব্র্যান্ড নাম') }}</span>
                          <input formControlName="brandName" class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2" />
                        </label>
                        <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                          <span>{{ i18n.bi('Support WhatsApp', 'সাপোর্ট হোয়াটসঅ্যাপ') }}</span>
                          <input formControlName="supportWhatsapp" class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono" />
                        </label>
                      </div>

                      <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                        <span>{{ i18n.bi('Hero Headline', 'হিরো হেডলাইন') }}</span>
                        <input formControlName="heroTitle" class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2" />
                      </label>

                      <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                        <span>{{ i18n.bi('Hero Subtitle', 'হিরো সাবটাইটেল') }}</span>
                        <textarea rows="4" formControlName="heroSubtitle" class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2"></textarea>
                      </label>

                      <div class="border-t border-slate-200/80 dark:border-white/10 pt-4 flex flex-wrap items-center justify-between gap-3">
                        <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Synced live with public landing page.', 'পাবলিক ল্যান্ডিং পেজের সাথে সরাসরি যুক্ত।') }}
                        </span>
                        <button
                          type="submit"
                          [disabled]="cmsForm.invalid"
                          class="custom-curved-btn gradient-brand text-xs disabled:opacity-50"
                        >
                          <app-btn-bubbles />
                          <span class="btn-content">
                            <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                            <span>{{ i18n.bi('Save Landing Page', 'ল্যান্ডিং পেজ সেভ করুন') }}</span>
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>

                  <!-- Live Hero Preview Card -->
                  <div class="lg:col-span-5 space-y-4">
                    <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-5 space-y-4 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-bold text-slate-950 dark:text-white">{{ i18n.bi('Live Hero Preview', 'লাইভ হিরো প্রিভিউ') }}</span>
                        <button
                          type="button"
                          (click)="activeTab.set('themes')"
                          class="text-[11px] font-semibold text-[#032679] dark:text-orange-400 hover:underline"
                        >
                          {{ i18n.bi('Themes & Blocks →', 'থিম ও ব্লক →') }}
                        </button>
                      </div>
                      <div class="rounded-xl p-5 text-white shadow-sm" [style.background]="'linear-gradient(135deg, ' + cmsForm.controls.primaryColor.value + ' 0%, ' + cmsForm.controls.accentColor.value + ' 100%)'">
                        <p class="text-[11px] font-semibold text-white/80">{{ cmsForm.controls.brandName.value || 'Ecomsentrix' }}</p>
                        <h3 class="mt-1.5 text-base font-bold leading-snug">
                          {{ cmsForm.controls.heroTitle.value || 'Launch Your Bangladesh E-Commerce Store in 60 Seconds' }}
                        </h3>
                        <p class="mt-2 text-xs text-white/85 leading-relaxed">
                          {{ cmsForm.controls.heroSubtitle.value || 'Multi-tenant storefronts, live fraud shield, Meta Pixel isolate, and courier automation.' }}
                        </p>
                      </div>
                      <div class="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.04] px-3.5 py-2.5 text-xs">
                        <span class="text-slate-500 dark:text-neutral-400">{{ i18n.bi('Brand & Typography', 'ব্র্যান্ড ও ফন্ট') }}</span>
                        <button
                          type="button"
                          (click)="activeTab.set('settings'); settingsSubTab.set('brand')"
                          class="font-semibold text-[#032679] dark:text-orange-400 hover:underline"
                        >
                          {{ i18n.bi('Customize Colors', 'কালার পরিবর্তন করুন') }}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- UNIFIED SETTINGS TAB (BRAND COLORS, TYPOGRAPHY & FONTS, PAYMENTS & TRIAL) -->
            @if (activeTab() === 'settings') {
              <div class="space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 class="text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                      {{ i18n.bi('Global Platform Settings', 'গ্লোবাল প্ল্যাটফর্ম সেটিংস') }}
                    </h1>
                    <p class="text-xs text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Configure official brand gradient colors, crisp EN/BN UI fonts, manual payment channels, trial access, and OTA version.', 'ব্র্যান্ডের কালার, ইংলিশ ও বাংলা ফন্ট, পেমেন্ট নম্বর, ফ্রি ট্রায়াল এবং প্যানেল ভার্সন কনফিগার করুন।') }}
                    </p>
                  </div>
                </div>

                <!-- Clean Underline Sub-Tabs -->
                <div class="border-b border-slate-200 dark:border-white/10 flex items-center gap-6 overflow-x-auto">
                  <button
                    type="button"
                    (click)="settingsSubTab.set('brand')"
                    [class]="
                      'pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ' +
                      (settingsSubTab() === 'brand'
                        ? 'border-[#032679] text-[#032679]'
                        : 'border-transparent text-slate-500 hover:text-slate-900')
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">palette</mat-icon>
                    <span>{{ i18n.bi('Brand & Colors', 'ব্র্যান্ড ও কালার') }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="settingsSubTab.set('fonts')"
                    [class]="
                      'pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ' +
                      (settingsSubTab() === 'fonts'
                        ? 'border-[#032679] text-[#032679]'
                        : 'border-transparent text-slate-500 hover:text-slate-900')
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">font_download</mat-icon>
                    <span>{{ i18n.bi('Typography & Fonts', 'ফন্ট ও টাইপোগ্রাফি') }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="settingsSubTab.set('payments')"
                    [class]="
                      'pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ' +
                      (settingsSubTab() === 'payments'
                        ? 'border-[#032679] text-[#032679]'
                        : 'border-transparent text-slate-500 hover:text-slate-900')
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">payments</mat-icon>
                    <span>{{ i18n.bi('Payments, Trial & OTA', 'পেমেন্ট, ট্রায়াল ও ওটিএ') }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="openFraudAdminTab()"
                    class="pb-3 text-xs font-semibold border-b-2 border-transparent text-slate-500 hover:text-[#032679] dark:hover:text-orange-400 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">shield</mat-icon>
                    <span>{{ i18n.bi('Open Main Fraud Hub & DB ↗', 'মেইন ফ্রড হাব ও ডেটাবেস ↗') }}</span>
                  </button>
                </div>

                <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <!-- Main Unified Form Column -->
                  <div class="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-6 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none">
                    <form [formGroup]="cmsForm" (ngSubmit)="saveCms()" class="space-y-5 text-xs">
                      @if (settingsSubTab() === 'brand') {
                        <div class="space-y-5">
                          <div>
                            <h2 class="text-sm font-bold text-slate-950">Brand Identity Colors & Gradient</h2>
                            <p class="mt-0.5 text-slate-500">
                              {{ i18n.bi('Controls global sidebar accents, primary action gradients, and brand highlights strictly for Super Admin, Store Admin & Platform Landing Page. Merchant storefronts retain their own independent theme colors.', 'এই কালারগুলো শুধুমাত্র সুপার অ্যাডমিন, স্টোর অ্যাডমিন ও প্ল্যাটফর্ম ল্যান্ডিং পেজে প্রযোজ্য হবে। মার্চেন্ট স্টোরফ্রন্টগুলো তাদের নিজস্ব থিম কালার ব্যবহার করবে।') }}
                            </p>
                          </div>

                          <!-- Live Gradient Preview Banner -->
                          <div
                            class="rounded-2xl p-5 text-white shadow-sm"
                            [style.background]="'linear-gradient(90deg, ' + cmsForm.controls.primaryColor.value + ' 0%, ' + cmsForm.controls.accentColor.value + ' 100%)'"
                          >
                            <div class="flex items-center justify-between gap-4">
                              <div>
                                <p class="font-mono text-[10px] uppercase tracking-wider text-white/80">LIVE BRAND GRADIENT PREVIEW</p>
                                <p class="mt-1 text-lg font-bold tracking-tight">
                                  {{ cmsForm.controls.brandName.value || 'Ecomsentrix' }}
                                </p>
                              </div>
                              <div class="text-right font-mono text-xs tabular-nums">
                                <p>{{ cmsForm.controls.primaryColor.value }}</p>
                                <p>{{ cmsForm.controls.accentColor.value }}</p>
                              </div>
                            </div>
                          </div>

                          <!-- Color Pickers & Hex Inputs -->
                          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                              <span class="block font-semibold text-slate-800">Primary Brand Color</span>
                              <p class="text-[11px] text-slate-500 mb-2">Gradient start (#032679)</p>
                              <div class="flex items-center gap-2">
                                <input
                                  type="color"
                                  formControlName="primaryColor"
                                  (input)="previewBrandTheme()"
                                  class="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                                />
                                <input
                                  formControlName="primaryColor"
                                  (input)="previewBrandTheme()"
                                  placeholder="#032679"
                                  class="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs uppercase"
                                />
                              </div>
                            </div>

                            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                              <span class="block font-semibold text-slate-800">Secondary / Accent</span>
                              <p class="text-[11px] text-slate-500 mb-2">Gradient end (#f37700)</p>
                              <div class="flex items-center gap-2">
                                <input
                                  type="color"
                                  formControlName="accentColor"
                                  (input)="previewBrandTheme()"
                                  class="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                                />
                                <input
                                  formControlName="accentColor"
                                  (input)="previewBrandTheme()"
                                  placeholder="#f37700"
                                  class="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs uppercase"
                                />
                              </div>
                            </div>

                            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                              <span class="block font-semibold text-slate-800">
                                {{ i18n.bi('Active Menu Solid Color', 'অ্যাক্টিভ মেনু সলিড কালার') }}
                              </span>
                              <p class="text-[11px] text-slate-500 mb-2">
                                {{ i18n.bi('Selected group e.g. Orders', 'যেমন Orders সিলেক্টেড কালার') }}
                              </p>
                              <div class="flex items-center gap-2">
                                <input
                                  type="color"
                                  formControlName="menuActiveColor"
                                  (input)="previewBrandTheme()"
                                  class="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                                />
                                <input
                                  formControlName="menuActiveColor"
                                  (input)="previewBrandTheme()"
                                  placeholder="#032679"
                                  class="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs uppercase"
                                />
                              </div>
                            </div>
                          </div>

                          <!-- Live Active Menu Solid Preview Strip -->
                          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                            <span class="text-[11px] font-medium text-slate-600">
                              {{ i18n.bi('Selected Menu Category Preview:', 'সিলেক্টেড মেনু ক্যাটাগরি প্রিভিউ:') }}
                            </span>
                            <div
                              class="custom-curved-btn menu-group-active min-h-[34px] px-3.5 py-1.5 text-xs pointer-events-none"
                              [style.background]="cmsForm.controls.menuActiveColor.value"
                            >
                              <app-btn-bubbles />
                              <span class="btn-content">
                                <mat-icon class="!text-[16px] !w-4 !h-4">shopping_bag</mat-icon>
                                <span>Orders</span>
                                <mat-icon class="!text-[15px] !w-4 !h-4 opacity-85">expand_less</mat-icon>
                              </span>
                            </div>
                          </div>

                          <!-- Curated Brand Presets -->
                          <div>
                            <p class="font-semibold text-slate-800 mb-2">Curated Color Presets</p>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              @for (preset of colorPresets; track preset.id) {
                                <button
                                  type="button"
                                  (click)="applyColorPreset(preset)"
                                  class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-slate-400 transition-colors"
                                >
                                  <span class="font-medium text-slate-900 truncate">{{ preset.label }}</span>
                                  <span
                                    class="h-5 w-14 rounded-md shrink-0"
                                    [style.background]="'linear-gradient(90deg, ' + preset.primaryColor + ' 0%, ' + preset.accentColor + ' 100%)'"
                                  ></span>
                                </button>
                              }
                            </div>
                          </div>

                          <!-- Menu Hover / Active Background Animation & Corner Curve Controls -->
                          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                            <div class="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p class="font-bold text-slate-950">
                                  {{ i18n.bi('Menu Hover & Active Background Animation', 'মেনু হোভার ও অ্যাক্টিভ ব্যাকগ্রাউন্ড অ্যানিমেশন') }}
                                </p>
                                <p class="mt-0.5 text-[11px] text-slate-500">
                                  {{ i18n.bi('Controls sidebar menu active/hover backgrounds and action buttons (independent of Package Buttons).', 'সাইডবার মেনু হোভার/অ্যাক্টিভ ব্যাকগ্রাউন্ড এবং অ্যাকশন বাটনের বাবল ইফেক্ট ও কর্নার কার্ভ আলাদাভাবে নিয়ন্ত্রণ করুন।') }}
                                </p>
                              </div>

                              <button
                                type="button"
                                role="switch"
                                [attr.aria-checked]="cmsForm.controls.buttonEffectEnabled.value"
                                (click)="toggleButtonEffect()"
                                [class]="
                                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ' +
                                  (cmsForm.controls.buttonEffectEnabled.value
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : 'border-slate-300 bg-white text-slate-600')
                                "
                              >
                                <span
                                  [class]="
                                    'relative inline-flex h-4 w-7 items-center rounded-full transition-colors ' +
                                    (cmsForm.controls.buttonEffectEnabled.value ? 'bg-emerald-600' : 'bg-slate-300')
                                  "
                                >
                                  <span
                                    [class]="
                                      'inline-block h-3 w-3 transform rounded-full bg-white transition-transform ' +
                                      (cmsForm.controls.buttonEffectEnabled.value ? 'translate-x-3.5' : 'translate-x-0.5')
                                    "
                                  ></span>
                                </span>
                                <span>
                                  {{ cmsForm.controls.buttonEffectEnabled.value ? i18n.bi('Enabled', 'চালু আছে') : i18n.bi('Disabled', 'বন্ধ আছে') }}
                                </span>
                              </button>
                            </div>

                            <!-- Selectable Bubble / Animation Styles -->
                            <div
                              class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                              [class.opacity-50]="!cmsForm.controls.buttonEffectEnabled.value"
                            >
                              @for (fx of buttonEffectStyles; track fx.id) {
                                <button
                                  type="button"
                                  (click)="selectButtonEffectStyle(fx.id)"
                                  [disabled]="!cmsForm.controls.buttonEffectEnabled.value"
                                  [class]="
                                    'flex items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition-all disabled:cursor-not-allowed ' +
                                    (cmsForm.controls.buttonEffectStyle.value === fx.id
                                      ? 'border-[#032679] bg-blue-50/60 shadow-2xs'
                                      : 'border-slate-200 bg-white hover:border-slate-300')
                                  "
                                >
                                  <div class="min-w-0">
                                    <p class="font-semibold text-slate-950 truncate">
                                      {{ i18n.bi(fx.label, fx.labelBn) }}
                                    </p>
                                    <p class="mt-0.5 text-[11px] text-slate-500">
                                      {{ fx.description }}
                                    </p>
                                  </div>
                                  <mat-icon
                                    [class]="
                                      '!text-[16px] !w-4 !h-4 shrink-0 mt-0.5 ' +
                                      (cmsForm.controls.buttonEffectStyle.value === fx.id ? 'text-[#032679]' : 'text-slate-300')
                                    "
                                  >
                                    {{ cmsForm.controls.buttonEffectStyle.value === fx.id ? 'check_circle' : 'radio_button_unchecked' }}
                                  </mat-icon>
                                </button>
                              }
                            </div>

                            <!-- Dedicated Menu Hover & Active Corner Curve (Border Radius) -->
                            <div class="rounded-xl border border-slate-200 bg-white/90 dark:bg-white/[0.04] p-3 space-y-2.5">
                              <div class="flex items-center justify-between gap-2">
                                <div>
                                  <span class="block text-[11.5px] font-bold text-slate-800 dark:text-neutral-100">
                                    {{ i18n.bi('Menu Hover & Active Corner Curve', 'মেনু হোভার ও অ্যাক্টিভ কর্নার কার্ভ') }}
                                  </span>
                                  <span class="block text-[10.5px] text-slate-500">
                                    {{ i18n.bi('Independent border-radius for sidebar menu hover/active items & action buttons', 'মেনু হোভার ও অ্যাক্টিভ ব্যাকগ্রাউন্ডের জন্য আলাদা বর্ডার রেডিয়াস') }}
                                  </span>
                                </div>
                                <span class="rounded-md bg-slate-50 dark:bg-white/10 border border-slate-200 dark:border-white/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#032679] dark:text-orange-300 tabular-nums shrink-0">
                                  {{ isMenuFullRound() ? i18n.bi('Full Round', 'ফুল রাউন্ড') : cmsForm.controls.menuBorderRadiusPx.value + 'px' }}
                                </span>
                              </div>

                              <div class="grid grid-cols-4 gap-1.5">
                                @for (cr of menuCornerPresets; track cr.value) {
                                  <button
                                    type="button"
                                    (click)="setMenuBorderRadius(cr.value)"
                                    [class]="
                                      'rounded-lg border px-1.5 py-1.5 text-[10.5px] font-bold text-center transition-all whitespace-nowrap ' +
                                      (cmsForm.controls.menuBorderRadiusPx.value === cr.value
                                        ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                                        : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-600 dark:text-neutral-300 hover:border-slate-400')
                                    "
                                  >
                                    {{ i18n.bi(cr.labelEn, cr.labelBn) }}
                                  </button>
                                }
                              </div>

                              <div class="flex items-center gap-2.5 pt-0.5">
                                <span class="font-mono text-[10px] text-slate-400 shrink-0">0px</span>
                                <input
                                  type="range"
                                  min="0"
                                  max="32"
                                  step="1"
                                  [value]="menuRadiusSliderValue()"
                                  (input)="onMenuRadiusSliderInput($any($event.target).value)"
                                  class="w-full accent-[#032679] dark:accent-orange-400 cursor-pointer"
                                />
                                <span class="font-mono text-[10px] text-slate-400 shrink-0">32px</span>
                              </div>
                            </div>

                            <!-- Interactive Button Preview -->
                            <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3">
                              <span class="text-[11px] font-medium text-slate-600">
                                {{ i18n.bi('Live Menu & Action Button Preview:', 'লাইভ মেনু ও বাটন প্রিভিউ:') }}
                              </span>
                              <button
                                type="button"
                                class="custom-curved-btn gradient-brand text-xs"
                              >
                                <app-btn-bubbles />
                                <span class="btn-content">
                                  <mat-icon class="!text-[16px] !w-4 !h-4">auto_awesome</mat-icon>
                                  <span>{{ i18n.bi('Preview Menu / Action', 'প্রিভিউ মেনু বাটন') }}</span>
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      }

                      @if (settingsSubTab() === 'fonts') {
                        <div class="space-y-4">
                          <div>
                            <h2 class="text-sm font-bold text-slate-950">Global Platform & Admin UI Typography</h2>
                            <p class="mt-0.5 text-slate-500">
                              Select crisp, high-legibility SaaS typefaces for English & Bangla across Super Admin, Store Admin, and the Platform Landing Page.
                            </p>
                          </div>

                          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label class="block font-semibold text-slate-700">
                              <span>English UI Font Family</span>
                              <select
                                formControlName="platformEnFontFamily"
                                (change)="previewFonts()"
                                class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"
                              >
                                @for (f of enFontOptions(); track f.id) {
                                  <option [value]="f.familyName">{{ f.familyName }}</option>
                                }
                              </select>
                            </label>
                            <label class="block font-semibold text-slate-700">
                              <span>Bangla UI Font Family</span>
                              <select
                                formControlName="platformBnFontFamily"
                                (change)="previewFonts()"
                                class="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"
                              >
                                @for (f of bnFontOptions(); track f.id) {
                                  <option [value]="f.familyName">{{ f.familyName }}</option>
                                }
                              </select>
                            </label>
                          </div>

                          <div class="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                            <p class="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                              LIVE HD SPECIMEN · {{ cmsForm.controls.platformEnFontFamily.value }} + {{ cmsForm.controls.platformBnFontFamily.value }}
                            </p>
                            <p class="text-base font-bold text-slate-950 tracking-tight">
                              Ecomsentrix Control Plane — Crisp ৳14,890 Orders Today
                            </p>
                            <p class="text-sm font-medium text-slate-800">
                              আমাদের ই-কমার্স প্ল্যাটফর্মে স্বাগতম — দ্রুত ডেলিভারি, লাইভ ফ্রড চেক এবং পিক্সেল আইসোলেট।
                            </p>
                          </div>
                        </div>
                      }

                      @if (settingsSubTab() === 'payments') {
                        <div class="space-y-4">
                          <div>
                            <h2 class="text-sm font-bold text-slate-950">Manual Payment Channels, Free Trial & OTA Version</h2>
                            <p class="mt-0.5 text-slate-500">
                              Manage manual billing numbers, free trial package rules, and admin PWA version tag.
                            </p>
                          </div>
                          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <label class="block font-semibold text-slate-700">
                              <span>Manual bKash</span>
                              <input formControlName="manualBkashNumber" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                            </label>
                            <label class="block font-semibold text-slate-700">
                              <span>Manual Nagad</span>
                              <input formControlName="manualNagadNumber" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                            </label>
                            <label class="block font-semibold text-slate-700">
                              <span>Admin Panel Version Tag</span>
                              <input formControlName="adminVersion" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                            </label>
                          </div>

                          <!-- Free Trial Package Access Control -->
                          <div class="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                            <div class="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p class="font-bold text-slate-950">
                                  {{ i18n.bi('Free Trial Package Access', 'ফ্রি ট্রায়াল প্যাকেজ অ্যাক্সেস') }}
                                </p>
                                <p class="mt-0.5 text-[11px] text-slate-500">
                                  {{ i18n.bi('Only the designated Trial package activates for free. If disabled, new merchants enter Locked Dashboard Mode until subscription payment is approved.', 'শুধুমাত্র নির্ধারিত ট্রায়াল প্যাকেজ ফ্রিতে অ্যাক্টিভ হবে। বন্ধ থাকলে নতুন মার্চেন্টরা লকড মোডে ড্যাশবোর্ডে ঢুকবে এবং সাবস্ক্রিপশন ফি দিতে হবে।') }}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                [attr.aria-checked]="cmsForm.controls.freeTrialEnabled.value"
                                (click)="toggleFreeTrialEnabled()"
                                [class]="
                                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ' +
                                  (cmsForm.controls.freeTrialEnabled.value
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : 'border-slate-300 bg-white text-slate-600')
                                "
                              >
                                <span
                                  [class]="
                                    'relative inline-flex h-4 w-7 items-center rounded-full transition-colors ' +
                                    (cmsForm.controls.freeTrialEnabled.value ? 'bg-emerald-600' : 'bg-slate-300')
                                  "
                                >
                                  <span
                                    [class]="
                                      'inline-block h-3 w-3 transform rounded-full bg-white transition-transform ' +
                                      (cmsForm.controls.freeTrialEnabled.value ? 'translate-x-3.5' : 'translate-x-0.5')
                                    "
                                  ></span>
                                </span>
                                <span>
                                  {{ cmsForm.controls.freeTrialEnabled.value ? i18n.bi('Free Trial ON', 'ট্রায়াল চালু') : i18n.bi('Free Trial OFF', 'ট্রায়াল বন্ধ') }}
                                </span>
                              </button>
                            </div>

                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3" [class.opacity-55]="!cmsForm.controls.freeTrialEnabled.value">
                              <label class="block font-semibold text-slate-700">
                                <span>Designated Free Trial Package</span>
                                <select
                                  formControlName="trialPackageId"
                                  class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-950"
                                >
                                  @for (p of store.packages(); track p.id) {
                                    <option [value]="p.id">{{ p.name }} (৳{{ p.monthlyPriceBdt | number }}/mo)</option>
                                  }
                                  @if (store.packages().length === 0) {
                                    <option value="starter">Starter Store</option>
                                  }
                                </select>
                              </label>
                              <label class="block font-semibold text-slate-700">
                                <span>Free Trial Duration (Days)</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="90"
                                  formControlName="trialDays"
                                  class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
                                />
                              </label>
                            </div>
                          </div>

                          <!-- Grace Period & Auto-Lock Control -->
                          <div class="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-3">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <div class="max-w-md">
                                <p class="text-xs font-bold text-slate-950">
                                  {{ i18n.bi('Post-Expiry Grace Period (Extra Days)', 'মেয়াদ শেষে গ্রেস পিরিয়ড (অতিরিক্ত দিন)') }}
                                </p>
                                <p class="mt-0.5 text-[11px] text-slate-500">
                                  {{ i18n.bi('Keep Store Admin unlocked with a renewal warning banner & inbox alert for extra days after expiry. Storefront stays live even after Admin locks.', 'মেয়াদ শেষ হওয়ার পর নির্দিষ্ট দিন পর্যন্ত স্টোর অ্যাডমিনে রিনিউয়াল ওয়ার্নিং ও নোটিফিকেশন দেখাবে। গ্রেস শেষ হলে অ্যাডমিন লক হবে, তবে স্টোরফ্রন্ট চালু থাকবে।') }}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                [attr.aria-checked]="cmsForm.controls.gracePeriodEnabled.value"
                                (click)="toggleGracePeriodEnabled()"
                                [class]="
                                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ' +
                                  (cmsForm.controls.gracePeriodEnabled.value
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : 'border-slate-300 bg-white text-slate-600')
                                "
                              >
                                <span
                                  [class]="
                                    'relative inline-flex h-4 w-7 items-center rounded-full transition-colors ' +
                                    (cmsForm.controls.gracePeriodEnabled.value ? 'bg-amber-600' : 'bg-slate-300')
                                  "
                                >
                                  <span
                                    [class]="
                                      'inline-block h-3 w-3 transform rounded-full bg-white transition-transform ' +
                                      (cmsForm.controls.gracePeriodEnabled.value ? 'translate-x-3.5' : 'translate-x-0.5')
                                    "
                                  ></span>
                                </span>
                                <span>
                                  {{ cmsForm.controls.gracePeriodEnabled.value ? i18n.bi('Grace Period ON', 'গ্রেস পিরিয়ড চালু') : i18n.bi('Grace Period OFF', 'গ্রেস পিরিয়ড বন্ধ') }}
                                </span>
                              </button>
                            </div>

                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3" [class.opacity-55]="!cmsForm.controls.gracePeriodEnabled.value">
                              <label class="block font-semibold text-slate-700">
                                <span>{{ i18n.bi('Grace Period Duration (Days)', 'অতিরিক্ত সময় (দিন)') }}</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="30"
                                  formControlName="gracePeriodDays"
                                  class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
                                />
                              </label>
                              <div class="flex items-end">
                                <p class="text-[11px] text-slate-500 pb-2">
                                  {{ i18n.bi('Recommended: 2–3 days. Set 0 or toggle OFF for immediate Admin lock on expiry.', 'প্রস্তাবিত: ২–৩ দিন। সাথে সাথে লক করতে ০ দিন অথবা বন্ধ রাখুন।') }}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      }

                      <div class="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-3">
                        <span class="text-[11px] text-slate-500">
                          Changes apply globally across Platform & Store Admin.
                        </span>
                        <button
                          type="submit"
                          [disabled]="cmsForm.invalid || savingCms()"
                          class="custom-curved-btn gradient-brand text-xs disabled:opacity-50"
                        >
                          <app-btn-bubbles />
                          <span class="btn-content">
                            <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                            <span>
                              {{
                                savingCms()
                                  ? i18n.bi('Saving Settings...', 'সেভ হচ্ছে...')
                                  : i18n.bi('Save Platform Settings', 'প্ল্যাটফর্ম সেটিংস সেভ করুন')
                              }}
                            </span>
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>

                  <!-- Right Column: Context-Specific Panel Isolated Strictly Per Settings Sub-Tab -->
                  <div class="lg:col-span-5 space-y-4">
                    <!-- 1. BRAND & COLORS RIGHT PANEL: Per-Package Custom Button Colors & Linking Studio -->
                    @if (settingsSubTab() === 'brand') {
                      <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-5 space-y-4 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.05)] dark:shadow-none text-xs">
                        <div>
                          <div class="flex items-center justify-between gap-2">
                            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                              {{ i18n.bi('Package Button Colors & Linking', 'প্যাকেজ বাটন কালার ও লিংকিং') }}
                            </h2>
                            <span class="rounded-md bg-orange-500/12 border border-orange-400/30 px-2 py-0.5 font-mono text-[10px] font-bold text-orange-700 dark:text-orange-300">
                              PER-TIER
                            </span>
                          </div>
                          <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400">
                            {{ i18n.bi('Assign an independent Solid or Gradient button color + border to each package. Applies live to the Store Admin header pill, Billing bar & mobile strip.', 'প্রতিটি প্যাকেজের জন্য আলাদা সলিড বা গ্রেডিয়েন্ট বাটন কালার ও বর্ডার সেট করুন এবং প্যাকেজের সাথে লিংক করুন। যেকোনো সময় এডিট করা যাবে।') }}
                          </p>
                        </div>

                        <!-- Live Interactive Package Pill Preview -->
                        <div class="rounded-xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.04] p-4 flex flex-col items-center justify-center gap-2">
                          <span class="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                            {{ i18n.bi('Live Package Button Preview', 'লাইভ প্যাকেজ বাটন প্রিভিউ') }}
                          </span>
                          <div
                            class="custom-curved-btn pkg-custom-pill !min-h-[44px] !px-4 !py-1.5 pointer-events-none select-none"
                            [style.background]="pkgBtnPreviewStyle().backgroundCss"
                            [style.border]="pkgBtnPreviewStyle().borderCss"
                            [style.border-radius]="pkgBtnPreviewStyle().borderRadiusCss"
                          >
                            <app-btn-bubbles [effect]="pkgBtnPreviewStyle().localEffectAttr" />
                            <span class="btn-content !gap-2.5">
                              <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-white/18 shrink-0">
                                <span class="pkg-icon-float">
                                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-white">{{ pkgBtnPreviewVisual().icon }}</mat-icon>
                                </span>
                              </span>
                              <span class="flex flex-col text-left leading-tight">
                                <span class="text-xs font-extrabold text-white">
                                  {{ selectedPkgForButton()?.name || 'Starter Store' }} Package
                                </span>
                                <span class="text-[10px] font-medium text-white/85">
                                  {{ i18n.bi('Free Trial Active', 'ফ্রি ট্রায়াল চালু') }}
                                </span>
                              </span>
                            </span>
                          </div>
                        </div>

                        <form [formGroup]="pkgBtnForm" (ngSubmit)="savePackageButtonStyle()" class="space-y-3.5">
                          <!-- Select Package to Link / Edit -->
                          <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                            <span>{{ i18n.bi('Linked Subscription Package', 'প্যাকেজ নির্বাচন করুন (লিংক / এডিট)') }}</span>
                            <select
                              formControlName="packageId"
                              (change)="selectPkgForButtonColor($any($event.target).value)"
                              class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                            >
                              @for (pkg of store.packages(); track pkg.id) {
                                <option [value]="pkg.id">{{ pkg.name }} (৳{{ pkg.monthlyPriceBdt | number }}/mo)</option>
                              }
                              @if (store.packages().length === 0) {
                                <option value="starter">Starter Store</option>
                              }
                            </select>
                          </label>

                          <!-- Solid vs Gradient Mode Selector -->
                          <div>
                            <span class="block font-semibold text-slate-700 dark:text-neutral-200 mb-1.5">
                              {{ i18n.bi('Button Fill Style', 'বাটন কালার ধরন') }}
                            </span>
                            <div class="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                (click)="setPkgBtnColorMode('GRADIENT')"
                                [class]="
                                  'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-bold transition-all ' +
                                  (pkgBtnForm.controls.buttonColorMode.value === 'GRADIENT'
                                    ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                                    : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-neutral-300')
                                "
                              >
                                <mat-icon class="!text-[16px] !w-4 !h-4">gradient</mat-icon>
                                <span>{{ i18n.bi('Gradient', 'গ্রেডিয়েন্ট') }}</span>
                              </button>
                              <button
                                type="button"
                                (click)="setPkgBtnColorMode('SOLID')"
                                [class]="
                                  'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-bold transition-all ' +
                                  (pkgBtnForm.controls.buttonColorMode.value === 'SOLID'
                                    ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                                    : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-neutral-300')
                                "
                              >
                                <mat-icon class="!text-[16px] !w-4 !h-4">format_color_fill</mat-icon>
                                <span>{{ i18n.bi('Solid Color', 'সলিড কালার') }}</span>
                              </button>
                            </div>
                          </div>

                          <!-- Color Pickers Grid -->
                          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div class="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.04] p-2.5">
                              <span class="block text-[11px] font-semibold text-slate-700 dark:text-neutral-200 mb-1.5">
                                {{
                                  pkgBtnForm.controls.buttonColorMode.value === 'SOLID'
                                    ? i18n.bi('Solid Fill Color', 'সলিড কালার')
                                    : i18n.bi('Gradient Start', 'গ্রেডিয়েন্ট শুরু')
                                }}
                              </span>
                              <div class="flex items-center gap-2">
                                <input
                                  type="color"
                                  formControlName="buttonColorStart"
                                  (input)="bumpPkgBtnPreview()"
                                  class="h-8 w-9 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5 shrink-0"
                                />
                                <input
                                  formControlName="buttonColorStart"
                                  (input)="bumpPkgBtnPreview()"
                                  placeholder="#032679"
                                  class="w-full min-w-0 rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px] uppercase"
                                />
                              </div>
                            </div>

                            @if (pkgBtnForm.controls.buttonColorMode.value === 'GRADIENT') {
                              <div class="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.04] p-2.5">
                                <span class="block text-[11px] font-semibold text-slate-700 dark:text-neutral-200 mb-1.5">
                                  {{ i18n.bi('Gradient End', 'গ্রেডিয়েন্ট শেষ') }}
                                </span>
                                <div class="flex items-center gap-2">
                                  <input
                                    type="color"
                                    formControlName="buttonColorEnd"
                                    (input)="bumpPkgBtnPreview()"
                                    class="h-8 w-9 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5 shrink-0"
                                  />
                                  <input
                                    formControlName="buttonColorEnd"
                                    (input)="bumpPkgBtnPreview()"
                                    placeholder="#f37700"
                                    class="w-full min-w-0 rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px] uppercase"
                                  />
                                </div>
                              </div>
                            }

                            <div
                              [class]="
                                (pkgBtnForm.controls.buttonColorMode.value === 'GRADIENT' ? 'sm:col-span-2 ' : '') +
                                'rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.04] p-2.5'
                              "
                            >
                              <span class="block text-[11px] font-semibold text-slate-700 dark:text-neutral-200 mb-1.5">
                                {{ i18n.bi('Button Border Accent', 'বাটন বর্ডার কালার') }}
                              </span>
                              <div class="flex items-center gap-2">
                                <input
                                  type="color"
                                  formControlName="buttonBorderColor"
                                  (input)="bumpPkgBtnPreview()"
                                  class="h-8 w-9 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5 shrink-0"
                                />
                                <input
                                  formControlName="buttonBorderColor"
                                  (input)="bumpPkgBtnPreview()"
                                  placeholder="#fb923c"
                                  class="w-full min-w-0 rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px] uppercase"
                                />
                              </div>
                            </div>
                          </div>

                          <!-- Corner Curve (Border Radius: Custom px + Full Round Pill) -->
                          <div class="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.04] p-3 space-y-2.5">
                            <div class="flex items-center justify-between gap-2">
                              <span class="text-[11px] font-semibold text-slate-700 dark:text-neutral-200">
                                {{ i18n.bi('Corner Curve (Border Radius)', 'কর্নার কার্ভ (রাউন্ডনেস)') }}
                              </span>
                              <span class="rounded-md bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#032679] dark:text-orange-300 tabular-nums">
                                {{ isPkgBtnFullRound() ? i18n.bi('Full Round', 'ফুল রাউন্ড') : pkgBtnForm.controls.buttonBorderRadiusPx.value + 'px' }}
                              </span>
                            </div>

                            <!-- Quick Curve Preset Chips -->
                            <div class="grid grid-cols-4 gap-1.5">
                              @for (cr of pkgCornerPresets; track cr.value) {
                                <button
                                  type="button"
                                  (click)="setPkgBtnRadius(cr.value)"
                                  [class]="
                                    'rounded-lg border px-1.5 py-1.5 text-[10.5px] font-bold text-center transition-all whitespace-nowrap ' +
                                    (pkgBtnForm.controls.buttonBorderRadiusPx.value === cr.value
                                      ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                                      : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-600 dark:text-neutral-300 hover:border-slate-400')
                                  "
                                >
                                  {{ i18n.bi(cr.labelEn, cr.labelBn) }}
                                </button>
                              }
                            </div>

                            <!-- Custom Curve Slider (0px - 32px) -->
                            <div class="flex items-center gap-2.5 pt-0.5">
                              <span class="font-mono text-[10px] text-slate-400 shrink-0">0px</span>
                              <input
                                type="range"
                                min="0"
                                max="32"
                                step="1"
                                [value]="pkgBtnSliderValue()"
                                (input)="onPkgBtnSliderInput($any($event.target).value)"
                                class="w-full accent-[#032679] dark:accent-orange-400 cursor-pointer"
                              />
                              <span class="font-mono text-[10px] text-slate-400 shrink-0">32px</span>
                            </div>
                          </div>

                          <!-- Independent Package Button Animation & Bubbles Control -->
                          <div class="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.04] p-3 space-y-2.5">
                            <div class="flex items-center justify-between gap-2">
                              <div class="min-w-0">
                                <span class="block text-[11px] font-semibold text-slate-700 dark:text-neutral-200">
                                  {{ i18n.bi('Package Button Animation', 'প্যাকেজ বাটন অ্যানিমেশন') }}
                                </span>
                                <span class="block text-[10px] text-slate-500 dark:text-neutral-400">
                                  {{ i18n.bi('Dedicated bubbles/shimmer strictly for this package', 'শুধুমাত্র এই প্যাকেজের বাটনের জন্য আলাদা অ্যানিমেশন বা বন্ধ রাখুন') }}
                                </span>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                [attr.aria-checked]="pkgBtnForm.controls.buttonEffectEnabled.value"
                                (click)="togglePkgBtnEffect()"
                                [class]="
                                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition-colors shrink-0 ' +
                                  (pkgBtnForm.controls.buttonEffectEnabled.value
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.05] text-slate-600 dark:text-neutral-300')
                                "
                              >
                                <span
                                  [class]="
                                    'relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ' +
                                    (pkgBtnForm.controls.buttonEffectEnabled.value ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-white/20')
                                  "
                                >
                                  <span
                                    [class]="
                                      'inline-block h-2.5 w-2.5 transform rounded-full bg-white transition-transform ' +
                                      (pkgBtnForm.controls.buttonEffectEnabled.value ? 'translate-x-3' : 'translate-x-0.5')
                                    "
                                  ></span>
                                </span>
                                <span>
                                  {{ pkgBtnForm.controls.buttonEffectEnabled.value ? i18n.bi('ON', 'চালু') : i18n.bi('OFF', 'বন্ধ') }}
                                </span>
                              </button>
                            </div>

                            <div
                              class="grid grid-cols-2 gap-1.5"
                              [class.opacity-50]="!pkgBtnForm.controls.buttonEffectEnabled.value"
                            >
                              @for (fx of buttonEffectStyles; track fx.id) {
                                <button
                                  type="button"
                                  (click)="selectPkgBtnEffectStyle(fx.id)"
                                  [disabled]="!pkgBtnForm.controls.buttonEffectEnabled.value"
                                  [class]="
                                    'flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold text-left transition-all disabled:cursor-not-allowed ' +
                                    (pkgBtnForm.controls.buttonEffectStyle.value === fx.id
                                      ? 'border-[#032679] bg-blue-50/90 text-[#032679] dark:border-orange-400 dark:bg-orange-500/20 dark:text-orange-200'
                                      : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-600 dark:text-neutral-300 hover:border-slate-400')
                                  "
                                >
                                  <span class="truncate">{{ i18n.bi(fx.label, fx.labelBn) }}</span>
                                  <mat-icon
                                    [class]="
                                      '!text-[14px] !w-3.5 !h-3.5 shrink-0 ' +
                                      (pkgBtnForm.controls.buttonEffectStyle.value === fx.id ? 'text-[#032679] dark:text-orange-300' : 'text-slate-300 dark:text-white/25')
                                    "
                                  >
                                    {{ pkgBtnForm.controls.buttonEffectStyle.value === fx.id ? 'check_circle' : 'radio_button_unchecked' }}
                                  </mat-icon>
                                </button>
                              }
                            </div>
                          </div>

                          <!-- Quick Presets for Package Pill -->
                          <div>
                            <p class="text-[11px] font-semibold text-slate-600 dark:text-neutral-300 mb-1.5">
                              {{ i18n.bi('Quick Package Button Presets:', 'দ্রুত প্যাকেজ প্রিসেট:') }}
                            </p>
                            <div class="flex flex-wrap gap-1.5">
                              @for (preset of pkgBtnColorPresets; track preset.id) {
                                <button
                                  type="button"
                                  (click)="applyPkgBtnPreset(preset)"
                                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] px-2 py-1 text-[10.5px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-slate-400 transition-colors"
                                >
                                  <span
                                    class="h-3 w-5 rounded-sm shrink-0"
                                    [style.background]="preset.mode === 'SOLID' ? preset.start : 'linear-gradient(95deg,' + preset.start + ',' + preset.end + ')'"
                                    [style.border]="'1px solid ' + preset.border"
                                  ></span>
                                  <span>{{ preset.label }}</span>
                                </button>
                              }
                            </div>
                          </div>

                          <button
                            type="submit"
                            [disabled]="pkgBtnForm.invalid || savingPkgBtnColor() || store.packages().length === 0"
                            class="custom-curved-btn gradient-brand w-full min-h-[38px] text-xs disabled:opacity-50"
                          >
                            <app-btn-bubbles />
                            <span class="btn-content">
                              <mat-icon class="!text-[16px] !w-4 !h-4">link</mat-icon>
                              <span>
                                {{
                                  savingPkgBtnColor()
                                    ? i18n.bi('Saving Style...', 'সেভ হচ্ছে...')
                                    : i18n.bi('Save & Link to Package', 'প্যাকেজে সেভ ও লিংক করুন')
                                }}
                              </span>
                            </span>
                          </button>
                        </form>
                      </div>

                      <!-- Saved Per-Package Button Styles Directory (Click Edit Anytime) -->
                      <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-5 space-y-3 text-xs shadow-xs">
                        <div class="flex items-center justify-between gap-2">
                          <p class="font-bold text-slate-950 dark:text-white">
                            {{ i18n.bi('Linked Package Styles', 'লিংক করা প্যাকেজ বাটন স্টাইল') }}
                          </p>
                          <span class="font-mono text-[10px] text-slate-500 dark:text-neutral-400">
                            {{ store.packages().length }} {{ i18n.bi('tiers', 'টি') }}
                          </span>
                        </div>

                        @if (store.packages().length === 0) {
                          <p class="text-[11px] text-slate-500">
                            {{ i18n.bi('Create or seed packages first to customize their button colors.', 'প্যাকেজ তৈরি বা সিড করলে এখানে বাটন কালার দেখা যাবে।') }}
                          </p>
                        } @else {
                          <div class="space-y-2">
                            @for (pkg of store.packages(); track pkg.id) {
                              @let pStyle = pkgButtonStyleFor(pkg);
                              @let pVis = pkgVisualFor(pkg);
                              <div
                                [class]="
                                  'flex items-center justify-between gap-2.5 rounded-xl border p-2.5 transition-colors ' +
                                  (pkgBtnForm.controls.packageId.value === pkg.id
                                    ? 'border-[#032679]/50 dark:border-orange-400/50 bg-blue-50/50 dark:bg-orange-500/10'
                                    : 'border-slate-200/90 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]')
                                "
                              >
                                <div class="flex items-center gap-2.5 min-w-0">
                                  <span
                                    class="inline-flex h-8 w-12 items-center justify-center text-white shrink-0 shadow-xs"
                                    [style.background]="pStyle.backgroundCss"
                                    [style.border]="pStyle.borderCss"
                                    [style.border-radius]="pStyle.borderRadiusCss"
                                  >
                                    <mat-icon class="!text-[16px] !w-4 !h-4">{{ pVis.icon }}</mat-icon>
                                  </span>
                                  <div class="min-w-0">
                                    <p class="font-bold text-slate-950 dark:text-white truncate">{{ pkg.name }}</p>
                                    <p class="font-mono text-[10px] text-slate-500 dark:text-neutral-400 truncate">
                                      {{ pStyle.mode }} · {{ pStyle.borderRadiusPx >= 999 ? 'Full Round' : pStyle.borderRadiusPx + 'px' }} · {{ pStyle.effectEnabled ? pkgEffectShortLabel(pStyle.effectStyle) : 'Anim Off' }}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  (click)="selectPkgForButtonColor(pkg.id)"
                                  class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-neutral-100 hover:border-[#032679] hover:text-[#032679] dark:hover:text-orange-300 shrink-0"
                                >
                                  {{ i18n.bi('Edit', 'এডিট') }}
                                </button>
                              </div>
                            }
                          </div>
                        }
                      </div>
                    }

                    <!-- 2. TYPOGRAPHY & FONTS RIGHT PANEL: Custom Font Registration & Presets (ONLY HERE) -->
                    @if (settingsSubTab() === 'fonts') {
                      <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-5 space-y-4 shadow-xs">
                        <div>
                          <h2 class="text-sm font-bold text-slate-950 dark:text-white">Register Custom Font (.woff2 / Google)</h2>
                          <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                            Upload or paste a hosted .woff2 URL (e.g., licensed Li Ador Noirrit) for Bangla or English UI rendering.
                          </p>
                        </div>
                        <form [formGroup]="fontForm" (ngSubmit)="registerFont()" class="space-y-3 text-xs">
                          <div class="grid grid-cols-2 gap-2">
                            <select formControlName="language" class="rounded-lg border border-slate-200 px-3 py-2">
                              <option value="BN">Bangla (BN)</option>
                              <option value="EN">English (EN)</option>
                            </select>
                            <select formControlName="sourceType" class="rounded-lg border border-slate-200 px-3 py-2">
                              <option value="WOFF2_URL">Custom .woff2 URL</option>
                              <option value="GOOGLE">Google Fonts CSS</option>
                            </select>
                          </div>
                          <input formControlName="familyName" placeholder="Font Family (e.g. Li Ador Noirrit)" class="w-full rounded-lg border border-slate-200 px-3 py-2" />
                          <input formControlName="fontUrl" placeholder="https://cdn.../LiAdorNoirrit.woff2" class="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                          <button type="submit" [disabled]="fontForm.invalid" class="w-full rounded-lg bg-[#032679] py-2.5 font-semibold text-white hover:opacity-95 disabled:opacity-50">
                            Add Custom Font
                          </button>
                        </form>
                      </div>

                      <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-5 space-y-2.5 text-xs shadow-xs">
                        <p class="font-bold text-slate-950 dark:text-white">Recommended SaaS Typography Presets</p>
                        <ul class="space-y-1.5 text-slate-600 dark:text-neutral-300">
                          <li><strong class="text-slate-900 dark:text-white">Plus Jakarta Sans:</strong> Default clean SaaS headings & crisp metrics</li>
                          <li><strong class="text-slate-900 dark:text-white">Geist:</strong> Sharp Vercel-style modern engineering & ERP tables</li>
                          <li><strong class="text-slate-900 dark:text-white">Manrope / Outfit:</strong> Friendly geometric e-commerce dashboards</li>
                          <li><strong class="text-slate-900 dark:text-white">Anek Bangla / Li Ador Noirrit:</strong> Balanced Bengali UI & checkout copy</li>
                        </ul>
                      </div>
                    }

                    <!-- 3. PAYMENTS, TRIAL & OTA RIGHT PANEL: Live Policy Summary (ZERO Font UI) -->
                    @if (settingsSubTab() === 'payments') {
                      <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/76 dark:bg-white/[0.06] backdrop-blur-md p-5 space-y-4 text-xs shadow-xs">
                        <div class="flex items-center gap-2.5">
                          <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                            <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">verified_user</mat-icon>
                          </span>
                          <div>
                            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                              {{ i18n.bi('Active Billing & Access Policy', 'সক্রিয় বিলিং ও অ্যাক্সেস নীতিমালা') }}
                            </h2>
                            <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                              {{ i18n.bi('Live enforcement rules applied across all merchant accounts.', 'সকল মার্চেন্ট অ্যাকাউন্টে প্রযোজ্য লাইভ নিয়মাবলী।') }}
                            </p>
                          </div>
                        </div>

                        <div class="space-y-2.5">
                          <div class="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2.5">
                            <span class="text-slate-600 dark:text-neutral-300 font-medium">{{ i18n.bi('Free Trial Signup', 'ফ্রি ট্রায়াল সাইনআপ') }}</span>
                            <span class="font-mono font-bold text-slate-950 dark:text-white">
                              {{ cmsForm.controls.freeTrialEnabled.value ? cmsForm.controls.trialDays.value + ' Days (' + cmsForm.controls.trialPackageId.value + ')' : 'Disabled' }}
                            </span>
                          </div>
                          <div class="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2.5">
                            <span class="text-slate-600 dark:text-neutral-300 font-medium">{{ i18n.bi('Post-Expiry Grace', 'মেয়াদ শেষে গ্রেস') }}</span>
                            <span class="font-mono font-bold text-slate-950 dark:text-white">
                              {{ cmsForm.controls.gracePeriodEnabled.value ? '+' + cmsForm.controls.gracePeriodDays.value + ' Extra Days' : 'Immediate Lock' }}
                            </span>
                          </div>
                          <div class="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2.5">
                            <span class="text-slate-600 dark:text-neutral-300 font-medium">{{ i18n.bi('Storefront After Lock', 'লকের পর স্টোরফ্রন্ট') }}</span>
                            <span class="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {{ i18n.bi('Always Live', 'সর্বদা চালু') }}
                            </span>
                          </div>
                          <div class="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2.5">
                            <span class="text-slate-600 dark:text-neutral-300 font-medium">{{ i18n.bi('Admin OTA Tag', 'অ্যাডমিন ভার্সন') }}</span>
                            <span class="font-mono font-bold text-slate-950 dark:text-white">
                              {{ cmsForm.controls.adminVersion.value || 'v1.1.0' }}
                            </span>
                          </div>
                        </div>
                      </div>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- SUPPORT TICKETS -->
            @if (activeTab() === 'support') {
              <div class="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                <div class="border-b border-slate-200 px-5 py-4">
                  <h2 class="text-sm font-bold text-slate-950">Merchant Support Tickets</h2>
                </div>
                @if (store.supportTickets().length === 0) {
                  <p class="p-6 text-xs text-slate-500">No support tickets submitted by merchants.</p>
                } @else {
                  <div class="divide-y divide-slate-100">
                    @for (tk of store.supportTickets(); track tk.id) {
                      <div class="p-5 text-xs space-y-2">
                        <div class="flex items-center justify-between">
                          <p class="font-semibold text-slate-950">{{ tk.subject }} · <span class="text-slate-500">{{ tk.tenantName || tk.tenantId }}</span></p>
                          <span class="font-mono font-semibold text-[#032679]">{{ tk.status }}</span>
                        </div>
                        <p class="text-slate-600">{{ tk.message }}</p>
                        @if (tk.adminReply) {
                          <p class="rounded-md bg-slate-50 border border-slate-200 p-2.5 text-slate-800">Reply: {{ tk.adminReply }}</p>
                        }
                        @if (tk.status !== 'RESOLVED') {
                          <div class="flex gap-2 pt-1">
                            <button
                              type="button"
                              (click)="resolveTicket(tk)"
                              class="rounded-md bg-[#032679] px-3 py-1.5 font-semibold text-white hover:opacity-95"
                            >
                              Mark Resolved with Standard Reply
                            </button>
                          </div>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            }

            <!-- PUSH & ALERTS HUB -->
            @if (activeTab() === 'notifications_hub') {
              <div class="space-y-6">
                <!-- Live Platform Alert Cards + Dual Mode Switcher (Alerts Inbox vs Broadcast Studio) -->
                <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/85 dark:bg-white/[0.06] backdrop-blur-md px-5 py-4 shadow-xs">
                  <div>
                    <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                      {{ i18n.bi('Super Admin Notification & Push Center', 'সুপার অ্যাডমিন নোটিফিকেশন ও পুশ সেন্টার') }}
                    </h2>
                    <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi(
                        'Monitor incoming store registrations, billing requests, tickets & fraud alerts — or dispatch targeted broadcasts to any store.',
                        'সব স্টোর থেকে আসা অ্যালার্ট ইনবক্সে দেখুন অথবা নির্দিষ্ট বা সকল স্টোরে পুশ নোটিফিকেশন পাঠান।'
                      ) }}
                    </p>
                  </div>

                  <div class="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/85 dark:bg-neutral-900 p-1">
                    <button
                      type="button"
                      (click)="notificationsHubTab.set('inbox')"
                      class="rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all flex items-center gap-1.5"
                      [class]="
                        notificationsHubTab() === 'inbox'
                          ? 'bg-[#032679] text-white shadow-xs dark:bg-amber-400 dark:text-slate-950'
                          : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
                      "
                    >
                      <mat-icon class="!text-[16px] !w-4 !h-4">inbox</mat-icon>
                      <span>{{ i18n.bi('Platform Alerts Inbox', 'অ্যালার্ট ইনবক্স') }}</span>
                      @if (store.unreadSuperAdminNotificationCount() > 0) {
                        <span class="rounded-full bg-[#ea580c] px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                          {{ store.unreadSuperAdminNotificationCount() }}
                        </span>
                      }
                    </button>

                    <button
                      type="button"
                      (click)="notificationsHubTab.set('broadcast')"
                      class="rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all flex items-center gap-1.5"
                      [class]="
                        notificationsHubTab() === 'broadcast'
                          ? 'bg-[#032679] text-white shadow-xs dark:bg-amber-400 dark:text-slate-950'
                          : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
                      "
                    >
                      <mat-icon class="!text-[16px] !w-4 !h-4">campaign</mat-icon>
                      <span>{{ i18n.bi('Broadcast Studio', 'পুশ ব্রডকাস্ট স্টুডিও') }}</span>
                    </button>
                  </div>
                </div>

                <!-- Live Platform Alert Cards -->
                <div class="grid gap-4 md:grid-cols-3">
                  <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md p-5 shadow-xs space-y-3">
                    <div class="flex items-center justify-between">
                      <span class="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <mat-icon class="!text-[18px] text-[#f37700]">payments</mat-icon>
                        {{ i18n.bi('Pending Billing Queue', 'অপেক্ষমাণ বিলিং কিউ') }}
                      </span>
                      <span class="rounded-full bg-orange-100 dark:bg-orange-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-[#ea580c] dark:text-orange-300 tabular-nums">
                        {{ pendingBillingCount() }}
                      </span>
                    </div>
                    <p class="text-[11.5px] text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Manual bKash / Nagad / Bank subscription & add-on requests waiting review.', 'রিভিউয়ের অপেক্ষায় থাকা ম্যানুয়াল সাবস্ক্রিপশন ও অ্যাড-অন রিকোয়েস্ট।') }}
                    </p>
                    <button
                      type="button"
                      (click)="activeTab.set('billing')"
                      class="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
                    >
                      <span>{{ i18n.bi('Review Billing Queue', 'বিলিং কিউ দেখুন') }}</span>
                      <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                    </button>
                  </div>

                  <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md p-5 shadow-xs space-y-3">
                    <div class="flex items-center justify-between">
                      <span class="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <mat-icon class="!text-[18px] text-indigo-600 dark:text-indigo-400">support_agent</mat-icon>
                        {{ i18n.bi('Open Support Tickets', 'অপেক্ষমাণ সাপোর্ট টিকিট') }}
                      </span>
                      <span class="rounded-full bg-indigo-100 dark:bg-indigo-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {{ openSupportTicketsCount() }}
                      </span>
                    </div>
                    <p class="text-[11.5px] text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Merchant helpdesk threads awaiting resolution or status follow-up.', 'মার্চেন্ট সাপোর্ট ও সমাধানের অপেক্ষায় থাকা টিকিট।') }}
                    </p>
                    <button
                      type="button"
                      (click)="activeTab.set('support')"
                      class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                    >
                      <span>{{ i18n.bi('Open Tickets', 'টিকিট দেখুন') }}</span>
                      <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                    </button>
                  </div>

                  <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md p-5 shadow-xs space-y-3">
                    <div class="flex items-center justify-between">
                      <span class="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <mat-icon class="!text-[18px] text-emerald-600 dark:text-emerald-400">store</mat-icon>
                        {{ i18n.bi('Registered Stores', 'রেজিস্টার্ড স্টোর') }}
                      </span>
                      <span class="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {{ store.allTenants().length }}
                      </span>
                    </div>
                    <p class="text-[11.5px] text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Latest merchant workspaces registered across Ecomsentrix.', 'ইকমসেন্ট্রিক্সে সম্প্রতি রেজিস্টার্ড মার্চেন্ট স্টোরসমূহ।') }}
                    </p>
                    <button
                      type="button"
                      (click)="activeTab.set('tenants')"
                      class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-100 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
                    >
                      <span>{{ i18n.bi('Manage Stores', 'স্টোর দেখুন') }}</span>
                      <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                    </button>
                  </div>
                </div>

                <!-- SUB-TAB 1: PLATFORM ALERTS INBOX (All Incoming Store Activities) -->
                @if (notificationsHubTab() === 'inbox') {
                  <div class="space-y-4">
                    <!-- Focused Full Alert Reader Card -->
                    @if (focusedSaAlert(); as focusedAlert) {
                      <div class="rounded-2xl border-2 border-[#032679]/35 dark:border-amber-400/40 bg-gradient-to-br from-blue-50/75 via-white to-orange-50/40 dark:from-neutral-900 dark:via-neutral-900/95 dark:to-amber-500/10 p-5 shadow-sm space-y-3 text-xs">
                        <div class="flex flex-wrap items-start justify-between gap-3">
                          <div class="flex items-start gap-3 min-w-0 flex-1">
                            <span
                              [class]="
                                'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-2xs ' +
                                saAlertBadgeClass(focusedAlert.type)
                              "
                            >
                              <mat-icon class="!text-[20px] !w-5 !h-5">{{ saAlertTypeIcon(focusedAlert.type) }}</mat-icon>
                            </span>
                            <div class="min-w-0 flex-1">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="rounded-md bg-[#032679] dark:bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-bold text-white dark:text-slate-950">
                                  {{ i18n.bi('FULL ALERT DETAILS', 'বিস্তারিত অ্যালার্ট') }}
                                </span>
                                <span class="rounded bg-slate-100 dark:bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:text-neutral-300">
                                  {{ focusedAlert.type }}
                                </span>
                                @if (focusedAlert.tenantName) {
                                  <span class="rounded bg-blue-50 dark:bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#032679] dark:text-amber-300">
                                    {{ focusedAlert.tenantName }}
                                  </span>
                                }
                              </div>
                              <h3 class="mt-1.5 text-sm font-bold text-slate-950 dark:text-white">
                                {{ focusedAlert.title }}
                              </h3>
                              <p class="mt-1.5 text-xs text-slate-700 dark:text-neutral-200 leading-relaxed whitespace-pre-line">
                                {{ focusedAlert.body }}
                              </p>
                            </div>
                          </div>

                          <div class="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              (click)="jumpToAlertTargetModule(focusedAlert)"
                              class="inline-flex items-center gap-1 rounded-lg bg-[#032679] dark:bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-white dark:text-slate-950 hover:opacity-90"
                            >
                              <span>{{ saAlertTargetActionLabel(focusedAlert.targetTab) }}</span>
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">arrow_forward</mat-icon>
                            </button>
                            <button
                              type="button"
                              (click)="deleteSingleSaInboxAlert(focusedAlert)"
                              class="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-50"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_outline</mat-icon>
                              <span>{{ i18n.bi('Delete', 'মুছুন') }}</span>
                            </button>
                            <button
                              type="button"
                              (click)="focusedSaAlertId.set(null)"
                              class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">close</mat-icon>
                              <span>{{ i18n.bi('Close', 'বন্ধ') }}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    }

                    <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/85 dark:bg-white/[0.06] backdrop-blur-md overflow-hidden shadow-xs text-xs">
                      <!-- Filter & Queue Mode Header -->
                      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 px-5 py-3.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <!-- Unread Queue vs Read History Toggle -->
                          <div class="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-neutral-900 p-0.5">
                            <button
                              type="button"
                              (click)="setSaInboxView('unread')"
                              class="rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors flex items-center gap-1.5"
                              [class]="
                                saInboxView() === 'unread'
                                  ? 'bg-[#032679] text-white shadow-2xs dark:bg-amber-400 dark:text-slate-950'
                                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950'
                              "
                            >
                              <span>{{ i18n.bi('Unread Queue', 'অপঠিত কিউ') }}</span>
                              <span class="rounded-full bg-white/20 dark:bg-black/15 px-1.5 py-0.2 font-mono text-[10px]">
                                {{ saUnreadCountInFilter() }}
                              </span>
                            </button>
                            <button
                              type="button"
                              (click)="setSaInboxView('history')"
                              class="rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors flex items-center gap-1.5"
                              [class]="
                                saInboxView() === 'history'
                                  ? 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950'
                              "
                            >
                              <span>{{ i18n.bi('Read History', 'পঠিত হিস্ট্রি') }}</span>
                              <span class="rounded-full bg-slate-200/70 dark:bg-white/15 px-1.5 py-0.2 font-mono text-[10px]">
                                {{ saReadCountInFilter() }}
                              </span>
                            </button>
                          </div>

                          <!-- Category Filter Pills -->
                          <div class="flex flex-wrap gap-1.5">
                            @for (f of saAlertTypeFilters; track f.key) {
                              <button
                                type="button"
                                (click)="saAlertTypeFilter.set(f.key)"
                                class="rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors"
                                [class]="
                                  saAlertTypeFilter() === f.key
                                    ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                                    : 'border-slate-200 dark:border-white/15 text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-white/10'
                                "
                              >
                                {{ i18n.bi(f.en, f.bn) }}
                              </button>
                            }
                          </div>
                        </div>

                        <button
                          type="button"
                          (click)="store.refreshServerSuperAdminNotifications()"
                          class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">refresh</mat-icon>
                          <span>{{ i18n.bi('Sync Alerts', 'রিফ্রেশ') }}</span>
                        </button>
                      </div>

                      <!-- Select All & Bulk Action Bar -->
                      @if (filteredSaInbox().length > 0) {
                        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.02] px-5 py-2.5">
                          <label class="inline-flex items-center gap-2.5 cursor-pointer select-none font-semibold text-slate-800 dark:text-neutral-200">
                            <input
                              type="checkbox"
                              [checked]="isAllSaInboxSelected()"
                              (change)="toggleSelectAllSaInbox()"
                              class="h-4 w-4 rounded border-slate-300 accent-[#032679]"
                            />
                            <span>
                              {{ i18n.bi('Select All in View', 'সবগুলো সিলেক্ট করুন') }}
                              @if (selectedSaInboxIds().length > 0) {
                                <span class="ml-1 rounded-full bg-[#032679]/10 dark:bg-amber-400/20 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#032679] dark:text-amber-300">
                                  {{ selectedSaInboxIds().length }} {{ i18n.bi('selected', 'টি সিলেক্টেড') }}
                                </span>
                              }
                            </span>
                          </label>

                          <div class="flex flex-wrap items-center gap-2">
                            @if (saInboxView() === 'unread') {
                              <button
                                type="button"
                                (click)="markSelectedSaInboxRead()"
                                [disabled]="selectedSaInboxIds().length === 0"
                                class="inline-flex items-center gap-1 rounded-lg bg-[#032679] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
                              >
                                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">done_all</mat-icon>
                                <span>{{ i18n.bi('Mark Selected Read', 'সিলেক্টেড পঠিত করুন') }}</span>
                              </button>
                            }
                            <button
                              type="button"
                              (click)="clearSelectedSaInbox()"
                              [disabled]="selectedSaInboxIds().length === 0"
                              class="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50/80 dark:bg-red-500/10 px-3 py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-100 disabled:opacity-40"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_sweep</mat-icon>
                              <span>{{ i18n.bi('Clear Selected', 'সিলেক্টেড মুছুন') }}</span>
                            </button>
                          </div>
                        </div>
                      }

                      @if (filteredSaInbox().length === 0) {
                        <div class="p-12 text-center text-slate-500 dark:text-neutral-400">
                          <mat-icon class="!text-[34px] text-slate-300 dark:text-neutral-600">notifications_paused</mat-icon>
                          <p class="mt-2 font-semibold text-slate-800 dark:text-neutral-200">
                            {{
                              saInboxView() === 'unread'
                                ? i18n.bi('No unread platform alerts in queue', 'অপঠিত কিউতে কোনো প্ল্যাটফর্ম অ্যালার্ট নেই')
                                : i18n.bi('No read platform alerts in history', 'পঠিত হিস্ট্রিতে কোনো অ্যালার্ট নেই')
                            }}
                          </p>
                          <p class="mt-1 text-[11px]">
                            {{ i18n.bi('Store registrations, manual subscription TrxIDs, support tickets, domain updates, and fraud shield blocks appear here automatically.', 'স্টোর তৈরি, বিলিং পেমেন্ট, সাপোর্ট টিকিট, কাস্টম ডোমেইন ও ফ্রড ব্লক অ্যালার্ট এখানে স্বয়ংক্রিয়ভাবে জমা হবে।') }}
                          </p>
                        </div>
                      } @else {
                        <div class="divide-y divide-slate-100 dark:divide-white/10">
                          @for (n of filteredSaInbox(); track n.id; let idx = $index) {
                            <div
                              class="flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition-colors"
                              [class]="
                                focusedSaAlertId() === n.id
                                  ? 'bg-blue-50/70 dark:bg-amber-500/10'
                                  : !n.isRead
                                    ? 'bg-orange-50/45 dark:bg-orange-500/[0.06]'
                                    : ''
                              "
                            >
                              <div class="flex items-start gap-3 min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  [checked]="isSaInboxSelected(n.id)"
                                  (change)="toggleSaInboxSelection(n.id)"
                                  [attr.aria-label]="'Select ' + n.title"
                                  class="mt-2 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#032679] cursor-pointer"
                                />

                                <span class="mt-1 inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-white/10 px-1.5 font-mono text-[10.5px] font-bold text-slate-700 dark:text-neutral-300 tabular-nums">
                                  {{ idx + 1 < 10 ? '0' + (idx + 1) : idx + 1 }}
                                </span>

                                <span
                                  [class]="
                                    'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ' +
                                    saAlertBadgeClass(n.type)
                                  "
                                >
                                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">{{ saAlertTypeIcon(n.type) }}</mat-icon>
                                </span>
                                <div class="min-w-0 flex-1">
                                  <div class="flex flex-wrap items-center gap-2">
                                    <span class="rounded bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:text-neutral-300">
                                      {{ n.type }}
                                    </span>
                                    @if (n.tenantName) {
                                      <span class="rounded bg-blue-50 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#032679] dark:text-amber-300">
                                        {{ n.tenantName }}
                                      </span>
                                    }
                                    @if (!n.isRead) {
                                      <span class="h-2 w-2 rounded-full bg-[#ea580c]"></span>
                                    }
                                    <button
                                      type="button"
                                      (click)="inspectSaAlertInReader(n)"
                                      class="font-bold text-slate-950 dark:text-white hover:text-[#032679] dark:hover:text-amber-300 text-left transition-colors"
                                    >
                                      {{ n.title }}
                                    </button>
                                  </div>
                                  <p class="mt-1 text-slate-600 dark:text-neutral-300 leading-relaxed">{{ n.body }}</p>
                                </div>
                              </div>

                              <div class="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  (click)="jumpToAlertTargetModule(n)"
                                  class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-[#032679] dark:text-amber-300 hover:bg-slate-50"
                                >
                                  <span>{{ saAlertTargetActionLabel(n.targetTab) }}</span>
                                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5">arrow_forward</mat-icon>
                                </button>
                                @if (!n.isRead) {
                                  <button
                                    type="button"
                                    (click)="markSingleSaAlertRead(n)"
                                    class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-100"
                                  >
                                    {{ i18n.bi('Mark Read', 'পঠিত') }}
                                  </button>
                                }
                                <button
                                  type="button"
                                  (click)="deleteSingleSaInboxAlert(n)"
                                  [attr.aria-label]="i18n.bi('Delete alert', 'মুছুন')"
                                  class="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <mat-icon class="!text-[16px] !w-4 !h-4">delete_outline</mat-icon>
                                </button>
                              </div>
                            </div>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- SUB-TAB 2: BROADCAST STUDIO (Broadcaster Form + Registered Stores Quick-Target + Dispatch History) -->
                @if (notificationsHubTab() === 'broadcast') {
                <div class="grid gap-6 lg:grid-cols-12 items-start">
                  <div class="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md p-5 sm:p-6 shadow-xs space-y-4">
                    <div class="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-white/10 pb-3">
                      <div class="flex items-center gap-2.5">
                        <span class="gradient-brand flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs">
                          <mat-icon class="!text-[19px] !w-5 !h-5">campaign</mat-icon>
                        </span>
                        <div>
                          <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                            {{ i18n.bi('Broadcast Notification to Store Admins', 'স্টোর অ্যাডমিনদের কাস্টম নোটিফিকেশন পাঠান') }}
                          </h2>
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                            {{ i18n.bi('Instantly pushes to target store admin inboxes with optional sound & desktop push.', 'লক্ষ্যকৃত স্টোর অ্যাডমিন ইনবক্সে তাৎক্ষণিক সাউন্ড ও ব্রাউজার পুশ অ্যালার্ট পাঠায়।') }}
                          </p>
                        </div>
                      </div>
                      <span class="rounded-full bg-slate-100 dark:bg-white/10 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-700 dark:text-neutral-200 tabular-nums">
                        {{ broadcastRecipientTenants().length }} {{ i18n.bi('stores', 'টি স্টোর') }}
                      </span>
                    </div>

                    <form [formGroup]="broadcastForm" (ngSubmit)="sendPlatformBroadcast()" class="space-y-4 text-xs">
                      <!-- 3-Mode Target Audience Selector -->
                      <div class="space-y-2">
                        <span class="block font-semibold text-slate-700 dark:text-neutral-300">
                          {{ i18n.bi('Target Audience', 'টার্গেট অডিয়েন্স') }}
                        </span>
                        <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <button
                            type="button"
                            (click)="setBroadcastTargetType('ALL')"
                            class="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-all"
                            [class]="
                              broadcastForm.controls.targetType.value === 'ALL'
                                ? 'border-[#032679] bg-blue-50/80 text-[#032679] shadow-2xs dark:border-amber-400 dark:bg-amber-500/15 dark:text-amber-300'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/15 dark:bg-neutral-900 dark:text-neutral-300'
                            "
                          >
                            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">public</mat-icon>
                            <div class="min-w-0">
                              <p class="font-bold truncate">{{ i18n.bi('All Stores', 'সকল স্টোর') }}</p>
                              <p class="text-[10px] opacity-75 truncate">{{ store.allTenants().length }} {{ i18n.bi('registered', 'টি স্টোর') }}</p>
                            </div>
                          </button>

                          <button
                            type="button"
                            (click)="setBroadcastTargetType('PACKAGE')"
                            class="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-all"
                            [class]="
                              broadcastForm.controls.targetType.value === 'PACKAGE'
                                ? 'border-[#032679] bg-blue-50/80 text-[#032679] shadow-2xs dark:border-amber-400 dark:bg-amber-500/15 dark:text-amber-300'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/15 dark:bg-neutral-900 dark:text-neutral-300'
                            "
                          >
                            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">workspace_premium</mat-icon>
                            <div class="min-w-0">
                              <p class="font-bold truncate">{{ i18n.bi('By Package', 'প্যাকেজ অনুযায়ী') }}</p>
                              <p class="text-[10px] opacity-75 truncate">{{ i18n.bi('Tier filter', 'প্ল্যান ফিল্টার') }}</p>
                            </div>
                          </button>

                          <button
                            type="button"
                            (click)="setBroadcastTargetType('STORE')"
                            class="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-all"
                            [class]="
                              broadcastForm.controls.targetType.value === 'STORE'
                                ? 'border-[#032679] bg-blue-50/80 text-[#032679] shadow-2xs dark:border-amber-400 dark:bg-amber-500/15 dark:text-amber-300'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/15 dark:bg-neutral-900 dark:text-neutral-300'
                            "
                          >
                            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">storefront</mat-icon>
                            <div class="min-w-0">
                              <p class="font-bold truncate">{{ i18n.bi('Specific Store(s)', 'নির্দিষ্ট স্টোর') }}</p>
                              <p class="text-[10px] opacity-75 truncate">
                                {{ selectedBroadcastStoreIds().length }} {{ i18n.bi('selected', 'টি সিলেক্টেড') }}
                              </p>
                            </div>
                          </button>
                        </div>
                      </div>

                      @if (broadcastForm.controls.targetType.value === 'PACKAGE') {
                        <label class="block font-semibold text-slate-700 dark:text-neutral-300">
                          <span>{{ i18n.bi('Select Subscription Package', 'সাবস্ক্রিপশন প্যাকেজ নির্বাচন করুন') }}</span>
                          <select
                            formControlName="targetPackageId"
                            class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2.5 text-slate-950 dark:text-white focus:outline-none"
                          >
                            @for (pkg of store.packages(); track pkg.id) {
                              <option [value]="pkg.id">{{ pkg.name }}</option>
                            }
                          </select>
                        </label>
                      } @else if (broadcastForm.controls.targetType.value === 'STORE') {
                        <div class="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-neutral-900/70 p-3 space-y-2.5">
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="font-semibold text-slate-800 dark:text-neutral-200">
                              {{ i18n.bi('Select One or More Specific Stores', 'একটি বা একাধিক নির্দিষ্ট স্টোর নির্বাচন করুন') }}
                            </span>
                            <div class="flex items-center gap-2 text-[11px]">
                              <button
                                type="button"
                                (click)="selectAllVisibleBroadcastStores()"
                                class="font-semibold text-[#032679] dark:text-amber-300 hover:underline"
                              >
                                {{ i18n.bi('Select visible', 'সব সিলেক্ট') }}
                              </button>
                              <span class="text-slate-300 dark:text-white/20">|</span>
                              <button
                                type="button"
                                (click)="clearBroadcastStoreSelection()"
                                class="font-semibold text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-white"
                              >
                                {{ i18n.bi('Clear', 'মুছুন') }}
                              </button>
                            </div>
                          </div>

                          <div class="relative">
                            <mat-icon class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 !text-[16px] !w-4 !h-4 text-slate-400">search</mat-icon>
                            <input
                              type="text"
                              [value]="broadcastStoreSearch()"
                              (input)="broadcastStoreSearch.set($any($event.target).value)"
                              [placeholder]="i18n.bi('Search by store name, /slug, or package...', 'স্টোরের নাম, /slug বা প্যাকেজ দিয়ে খুঁজুন...')"
                              class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#032679] focus:outline-none"
                            />
                          </div>

                          <div class="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-white/10 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-950">
                            @if (filteredBroadcastStores().length === 0) {
                              <div class="p-3 text-center text-[11px] text-slate-500">
                                {{ i18n.bi('No stores match your search.', 'খোঁজা অনুযায়ী কোনো স্টোর পাওয়া যায়নি।') }}
                              </div>
                            } @else {
                              @for (t of filteredBroadcastStores(); track t.id) {
                                <button
                                  type="button"
                                  (click)="toggleBroadcastStoreSelection(t.id)"
                                  class="w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors"
                                  [class]="
                                    isBroadcastStoreSelected(t.id)
                                      ? 'bg-blue-50/75 dark:bg-amber-500/10'
                                      : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                                  "
                                >
                                  <div class="flex items-center gap-2.5 min-w-0">
                                    <span
                                      class="flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors"
                                      [class]="
                                        isBroadcastStoreSelected(t.id)
                                          ? 'border-[#032679] bg-[#032679] text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                          : 'border-slate-300 dark:border-white/25 bg-white dark:bg-neutral-900'
                                      "
                                    >
                                      @if (isBroadcastStoreSelected(t.id)) {
                                        <mat-icon class="!text-[12px] !w-3 !h-3">check</mat-icon>
                                      }
                                    </span>
                                    <div class="min-w-0">
                                      <p class="font-bold text-slate-900 dark:text-white truncate">{{ t.name }}</p>
                                      <p class="font-mono text-[10px] text-slate-500 truncate">/{{ t.slug }} · {{ t.packageName || t.packageId }}</p>
                                    </div>
                                  </div>
                                  <span
                                    class="rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold shrink-0"
                                    [class]="
                                      t.subscriptionStatus === 'ACTIVE'
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                        : t.subscriptionStatus === 'TRIAL'
                                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                                          : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                                    "
                                  >
                                    {{ t.subscriptionStatus }}
                                  </span>
                                </button>
                              }
                            }
                          </div>

                          @if (broadcastRecipientTenants().length > 0) {
                            <div class="flex flex-wrap gap-1.5 pt-0.5">
                              @for (sel of broadcastRecipientTenants(); track sel.id) {
                                <span class="inline-flex items-center gap-1 rounded-full bg-[#032679]/10 px-2.5 py-1 text-[10.5px] font-semibold text-[#032679] dark:bg-amber-500/15 dark:text-amber-300">
                                  <span>{{ sel.name }}</span>
                                  <button
                                    type="button"
                                    (click)="toggleBroadcastStoreSelection(sel.id)"
                                    [attr.aria-label]="'Remove ' + sel.name"
                                    class="hover:opacity-75"
                                  >
                                    <mat-icon class="!text-[12px] !w-3 !h-3">close</mat-icon>
                                  </button>
                                </span>
                              }
                            </div>
                          }
                        </div>
                      }

                      <!-- Quick Notification Templates -->
                      <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span class="text-[11px] font-semibold text-slate-500 dark:text-neutral-400 mr-1">
                          {{ i18n.bi('Quick fill:', 'কুইক টেমপ্লেট:') }}
                        </span>
                        <button
                          type="button"
                          (click)="applyBroadcastPreset('feature')"
                          class="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#032679] dark:hover:border-amber-400"
                        >
                          {{ i18n.bi('New Feature', 'নতুন ফিচার') }}
                        </button>
                        <button
                          type="button"
                          (click)="applyBroadcastPreset('maintenance')"
                          class="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#032679] dark:hover:border-amber-400"
                        >
                          {{ i18n.bi('Maintenance', 'মেইনটেন্যান্স') }}
                        </button>
                        <button
                          type="button"
                          (click)="applyBroadcastPreset('renewal')"
                          class="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#032679] dark:hover:border-amber-400"
                        >
                          {{ i18n.bi('Billing / Renewal', 'বিলিং রিমাইন্ডার') }}
                        </button>
                      </div>

                      <label class="block font-semibold text-slate-700 dark:text-neutral-300">
                        <span>{{ i18n.bi('Notification Headline *', 'নোটিফিকেশন শিরোনাম *') }}</span>
                        <input
                          id="sa-broadcast-title"
                          formControlName="title"
                          maxlength="120"
                          [placeholder]="i18n.bi('e.g. Scheduled Maintenance or New Feature Launch', 'যেমন: নতুন ফিচার আপডেট বা গুরুত্বপূর্ণ ঘোষণা')"
                          class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2.5 text-slate-950 dark:text-white focus:outline-none"
                        />
                      </label>

                      <label class="block font-semibold text-slate-700 dark:text-neutral-300">
                        <span>{{ i18n.bi('Message Body *', 'বিস্তারিত বার্তা *') }}</span>
                        <textarea
                          formControlName="body"
                          rows="3"
                          maxlength="300"
                          [placeholder]="i18n.bi('Write concise actionable update for store owners...', 'স্টোর মালিকদের জন্য স্পষ্ট ও সংক্ষিপ্ত তথ্য লিখুন...')"
                          class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2.5 text-slate-950 dark:text-white focus:outline-none"
                        ></textarea>
                      </label>

                      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Delivers immediately to', 'তাৎক্ষণিক পাঠানো হবে') }}
                          <strong class="text-slate-900 dark:text-white">{{ broadcastRecipientTenants().length }}</strong>
                          {{ i18n.bi('store admin(s).', 'টি স্টোর অ্যাডমিনকে।') }}
                        </p>
                        <button
                          type="submit"
                          [disabled]="broadcastForm.invalid || sendingBroadcast() || broadcastRecipientTenants().length === 0"
                          class="inline-flex items-center gap-1.5 rounded-xl bg-[#032679] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
                        >
                          <mat-icon class="!text-[16px] !w-4 !h-4">send</mat-icon>
                          <span>
                            {{
                              sendingBroadcast()
                                ? i18n.bi('Dispatching...', 'পাঠানো হচ্ছে...')
                                : broadcastForm.controls.targetType.value === 'STORE' && broadcastRecipientTenants().length === 1
                                  ? i18n.bi('Send to Store', 'নির্দিষ্ট স্টোরে পাঠান')
                                  : i18n.bi('Send Broadcast', 'ব্রডকাস্ট পাঠান')
                            }}
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>

                  <!-- Registered Stores Quick-Target List -->
                  <div class="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md p-5 shadow-xs space-y-3">
                    <div class="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-2.5">
                      <div>
                        <h3 class="text-xs font-bold text-slate-950 dark:text-white">
                          {{ i18n.bi('Registered Stores', 'রেজিস্টার্ড স্টোর তালিকা') }}
                        </h3>
                        <p class="text-[10.5px] text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Click Notify on any store to send a dedicated message.', 'যেকোনো স্টোরে আলাদা নোটিফিকেশন পাঠাতে Notify চাপুন।') }}
                        </p>
                      </div>
                      <span class="font-mono text-[11px] font-bold text-slate-500 tabular-nums">{{ store.allTenants().length }}</span>
                    </div>
                    <div class="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-white/10 pr-1">
                      @for (t of store.allTenants(); track t.id) {
                        <div class="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div class="min-w-0">
                            <p class="font-bold text-slate-900 dark:text-white truncate">{{ t.name }}</p>
                            <p class="font-mono text-[10.5px] text-slate-500 truncate">/{{ t.slug }} · {{ t.packageName || t.packageId }}</p>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <span
                              class="rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold"
                              [class]="
                                t.subscriptionStatus === 'ACTIVE'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : t.subscriptionStatus === 'TRIAL'
                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                                    : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                              "
                            >
                              {{ t.subscriptionStatus }}
                            </span>
                            <button
                              type="button"
                              (click)="selectSingleStoreForBroadcast(t)"
                              [title]="i18n.bi('Send notification to ' + t.name, t.name + '-এ নোটিফিকেশন পাঠান')"
                              class="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-bold transition-colors"
                              [class]="
                                broadcastForm.controls.targetType.value === 'STORE' && isBroadcastStoreSelected(t.id)
                                  ? 'border-[#032679] bg-[#032679] text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#032679] hover:text-[#032679] dark:border-white/15 dark:bg-white/[0.04] dark:text-neutral-200'
                              "
                            >
                              <mat-icon class="!text-[13px] !w-3.5 !h-3.5">notifications_active</mat-icon>
                              <span>{{ i18n.bi('Notify', 'পাঠান') }}</span>
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                </div>

                <!-- Dispatch History -->
                <div class="rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] backdrop-blur-md overflow-hidden shadow-xs">
                  <div class="flex items-center justify-between border-b border-slate-100 dark:border-white/10 px-5 py-3.5">
                    <h3 class="text-xs font-bold text-slate-950 dark:text-white">
                      {{ i18n.bi('Sent Broadcast History', 'পাঠানো ব্রডকাস্ট তালিকা') }}
                    </h3>
                    <button
                      type="button"
                      (click)="loadPlatformBroadcasts()"
                      class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">refresh</mat-icon>
                      <span>{{ i18n.bi('Refresh', 'রিফ্রেশ') }}</span>
                    </button>
                  </div>
                  @if (loadingBroadcasts()) {
                    <div class="p-6 text-xs text-slate-500">{{ i18n.bi('Loading dispatch history...', 'হিস্ট্রি লোড হচ্ছে...') }}</div>
                  } @else if (platformBroadcasts().length === 0) {
                    <div class="p-6 text-xs text-slate-500">{{ i18n.bi('No platform broadcasts dispatched yet.', 'এখনো কোনো প্ল্যাটফর্ম ব্রডকাস্ট পাঠানো হয়নি।') }}</div>
                  } @else {
                    <div class="divide-y divide-slate-100 dark:divide-white/10">
                      @for (log of platformBroadcasts(); track log.id) {
                        <div class="px-5 py-3.5 flex flex-wrap items-start justify-between gap-3 text-xs">
                          <div class="min-w-0 space-y-1">
                            <p class="font-bold text-slate-950 dark:text-white">{{ log.title }}</p>
                            <p class="text-slate-600 dark:text-neutral-300">{{ log.body }}</p>
                          </div>
                          <div class="text-right shrink-0 space-y-1">
                            <span class="inline-flex rounded-full bg-slate-100 dark:bg-white/10 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-slate-700 dark:text-neutral-200">
                              {{ log.targetLabel || log.targetType }}
                            </span>
                            <p class="font-mono text-[10.5px] text-slate-500 tabular-nums">
                              {{ log.recipientsCount }} {{ i18n.bi('stores', 'টি স্টোর') }}
                            </p>
                          </div>
                        </div>
                      }
                    </div>
                  }
                </div>
                }
              </div>
            }
          </main>
        }
      </div>
    </div>

    <!-- SUPER ADMIN MOBILE 5-TAB STICKY BOTTOM BAR (< 1024px) -->
    <nav
      aria-label="Super admin mobile navigation"
      class="fixed bottom-0 left-0 right-0 z-40 w-full grid grid-cols-5 border-t border-slate-200/80 dark:border-white/10 bg-white/92 dark:bg-neutral-950/94 backdrop-blur-md shadow-[0_-4px_16px_rgba(15,23,42,0.05)] dark:shadow-[0_-8px_24px_rgba(0,0,0,0.45)] lg:hidden"
    >
      <button
        type="button"
        (click)="activeTab.set('overview')"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors ' +
          (activeTab() === 'overview'
            ? 'text-[#f37700] dark:text-orange-400 font-bold'
            : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">space_dashboard</mat-icon>
        <span>{{ i18n.t('sa.mob_overview') }}</span>
      </button>
      <button
        type="button"
        (click)="activeTab.set('tenants')"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors ' +
          (activeTab() === 'tenants'
            ? 'text-[#f37700] dark:text-orange-400 font-bold'
            : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">store</mat-icon>
        <span>{{ i18n.t('sa.mob_stores') }}</span>
      </button>
      <button
        type="button"
        (click)="activeTab.set('billing')"
        [class]="
          'relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors ' +
          (activeTab() === 'billing'
            ? 'text-[#f37700] dark:text-orange-400 font-bold'
            : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">shopping_bag</mat-icon>
        <span>{{ i18n.t('sa.mob_billing') }}</span>
        @if (pendingBillingCount() > 0) {
          <span class="absolute top-1 right-2.5 font-mono text-[10px] font-bold text-[#f37700] dark:text-orange-400 tabular-nums">
            {{ pendingBillingCount() }}
          </span>
        }
      </button>
      <button
        type="button"
        (click)="openFraudAdminTab()"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors ' +
          (activeTab() === 'fraud_hub'
            ? 'text-[#f37700] dark:text-orange-400 font-bold'
            : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">verified_user</mat-icon>
        <span>{{ i18n.bi('Fraud Hub', 'ফ্রড হাব') }}</span>
      </button>
      <button
        type="button"
        (click)="mobileDrawerOpen.set(true)"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors ' +
          (mobileDrawerOpen()
            ? 'text-[#f37700] dark:text-orange-400 font-bold'
            : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">menu</mat-icon>
        <span>{{ i18n.t('sa.mob_menu') }}</span>
      </button>
    </nav>

    <!-- SUPER ADMIN MOBILE SLIDE-OUT DRAWER -->
    @if (mobileDrawerOpen()) {
      <div class="admin-dark-canvas fixed inset-0 z-50 flex lg:hidden">
        <button
          type="button"
          aria-label="Close super admin drawer"
          (click)="mobileDrawerOpen.set(false)"
          class="fixed inset-0 bg-black/65 backdrop-blur-xs"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          class="relative z-10 h-full w-80 max-w-[85vw] bg-white/92 dark:bg-neutral-950/95 backdrop-blur-md border-r border-slate-200/80 dark:border-white/10 p-4 overflow-y-auto flex flex-col justify-between"
        >
          <div>
            <div class="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <div class="flex items-center gap-2.5">
                <span class="gradient-brand flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-[9px] text-xs font-extrabold text-white">
                  ES
                </span>
                <div>
                  <span class="text-sm font-bold text-slate-950 dark:text-white">{{ store.platformSettings()?.brandName || i18n.t('sa.title') }}</span>
                  <p class="font-mono text-[10px] text-slate-500 dark:text-orange-400">ROOT</p>
                </div>
              </div>
              <button
                type="button"
                (click)="mobileDrawerOpen.set(false)"
                class="rounded-md p-1 text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <nav aria-label="Super Admin Drawer Menu" class="mt-4 space-y-3">
              @for (section of navSections; track section.id) {
                <div>
                  <p class="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {{ i18n.bi(section.titleEn, section.titleBn) }}
                  </p>
                  <div class="mt-1 space-y-1">
                    @for (item of section.items; track item.id) {
                      <button
                        type="button"
                        (click)="activeTab.set(item.id); mobileDrawerOpen.set(false)"
                        [class]="
                          'flex w-full items-center justify-between gap-2.5 text-xs font-medium transition-colors ' +
                          (activeTab() === item.id
                            ? 'custom-curved-btn gradient-brand px-3 py-2.5 min-h-[40px] text-white shadow-xs'
                            : 'rounded-xl px-3 py-2.5 text-slate-700 hover:bg-slate-100 hover:text-slate-950')
                        "
                      >
                        @if (activeTab() === item.id) {
                          <app-btn-bubbles />
                        }
                        <span [class]="(activeTab() === item.id ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ item.icon }}</mat-icon>
                          <span class="truncate">{{ i18n.bi(item.label, item.labelBn) }}</span>
                        </span>
                        @if (item.id === 'billing' && pendingBillingCount() > 0) {
                          <span class="relative z-[2] font-mono text-[11px] font-bold tabular-nums" [class]="activeTab() === item.id ? 'text-white' : 'text-[#f37700]'">
                            {{ pendingBillingCount() }}
                          </span>
                        }
                      </button>
                    }
                  </div>
                </div>
              }

              <!-- Direct Standalone Settings & Help Links -->
              <div class="mt-3 pt-3 border-t border-slate-200/90 space-y-1">
                @for (item of directFooterItems; track item.id) {
                  <button
                    type="button"
                    (click)="activeTab.set(item.id); mobileDrawerOpen.set(false)"
                    [class]="
                      'flex w-full items-center gap-2.5 text-xs font-medium transition-colors ' +
                      (activeTab() === item.id
                        ? 'custom-curved-btn gradient-brand justify-start px-3 py-2.5 min-h-[40px] text-white shadow-xs'
                        : 'rounded-lg px-3 py-2.5 text-slate-700 hover:bg-slate-100 hover:text-slate-950')
                    "
                  >
                    @if (activeTab() === item.id) {
                      <app-btn-bubbles />
                    }
                    <span [class]="(activeTab() === item.id ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ item.icon }}</mat-icon>
                      <span class="truncate">{{ i18n.bi(item.label, item.labelBn) }}</span>
                    </span>
                  </button>
                }
              </div>
            </nav>
          </div>

          <div class="border-t border-slate-200 dark:border-white/10 pt-3 mt-4 space-y-2">
            @if (fb.isSuperAdmin()) {
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="i18n.toggleLang()"
                  class="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-2.5 py-2 text-[11.5px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4 text-[#032679] dark:text-orange-400">translate</mat-icon>
                  <span>{{ i18n.lang() === 'EN' ? 'EN → বাংলা' : 'বাংলা → EN' }}</span>
                </button>
                <button
                  type="button"
                  (click)="bootstrapCatalog(); mobileDrawerOpen.set(false)"
                  [disabled]="store.seeding()"
                  class="flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200/80 dark:border-indigo-400/35 bg-indigo-50/85 dark:bg-indigo-500/20 px-2.5 py-2 text-[11.5px] font-semibold text-indigo-700 dark:text-indigo-200 disabled:opacity-50"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4" [class.animate-spin]="store.seeding()">sync</mat-icon>
                  <span>{{ store.seeding() ? i18n.t('sa.syncing') : i18n.bi('Sync Catalog', 'সিঙ্ক') }}</span>
                </button>
              </div>
            } @else {
              <button
                type="button"
                (click)="i18n.toggleLang()"
                class="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-orange-400">translate</mat-icon>
                <span>{{ i18n.lang() === 'EN' ? 'EN → বাংলা' : 'বাংলা → EN' }}</span>
              </button>
            }
            <a
              routerLink="/admin/dashboard"
              (click)="mobileDrawerOpen.set(false)"
              class="custom-curved-btn gradient-brand flex w-full justify-start px-3 py-2 min-h-[38px] text-xs"
            >
              <app-btn-bubbles />
              <span class="btn-content">
                <mat-icon class="!text-[16px] !w-4 !h-4">storefront</mat-icon>
                <span>{{ i18n.t('sa.open_store_admin') }}</span>
              </span>
            </a>
            <a
              routerLink="/"
              (click)="mobileDrawerOpen.set(false)"
              class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">arrow_back</mat-icon>
              <span>{{ i18n.t('sa.public_landing') }}</span>
            </a>
            @if (fb.isSuperAdmin()) {
              <button
                type="button"
                (click)="fb.signOut(); mobileDrawerOpen.set(false)"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">logout</mat-icon>
                <span>{{ i18n.t('shell.sign_out') }}</span>
              </button>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class SuperAdminPage {
  readonly fb = inject(FirebaseService);
  readonly store = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly fonts = inject(FontEngineService);
  private readonly toast = inject(ToastService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly doc = inject(DOCUMENT);

  readonly sidebarCollapsed = signal(false);
  readonly darkMode = signal(false);
  readonly profileMenuOpen = signal(false);
  readonly activeTab = signal<SuperTab>('overview');
  readonly settingsSubTab = signal<SettingsSubTab>('brand');
  readonly mobileDrawerOpen = signal(false);
  readonly refreshingTenants = signal(false);
  readonly selectedTenant = signal<Tenant | null>(null);
  readonly selectedPkgFeatures = signal<Set<string>>(new Set());
  readonly openSections = signal<Set<string>>(new Set(['overview', 'platform', 'catalog']));
  private lastRefreshAt = 0;

  readonly colorPresets = BRAND_COLOR_PRESETS;
  readonly buttonEffectStyles = BUTTON_EFFECT_STYLES;

  readonly navSections: SuperNavSection[] = [
    {
      id: 'overview',
      titleEn: 'OVERVIEW',
      titleBn: 'ওভারভিউ',
      items: [{ id: 'overview', label: 'Overview', labelBn: 'ওভারভিউ', icon: 'space_dashboard' }],
    },
    {
      id: 'platform',
      titleEn: 'PLATFORM & STORES',
      titleBn: 'প্ল্যাটফর্ম ও স্টোর',
      items: [
        { id: 'tenants', label: 'Tenants & Overrides', labelBn: 'স্টোর ও ওভাররাইড', icon: 'store' },
        { id: 'billing', label: 'Billing Queue', labelBn: 'বিলিং কিউ', icon: 'payments' },
        { id: 'fraud_hub', label: 'Fraud Hub & DB', labelBn: 'ফ্রড হাব ও ডেটাবেস', icon: 'verified_user' },
        { id: 'notifications_hub', label: 'Push & Alerts', labelBn: 'পুশ ও অ্যালার্ট', icon: 'notifications_active' },
      ],
    },
    {
      id: 'catalog',
      titleEn: 'CATALOG & DESIGN',
      titleBn: 'ক্যাটালগ ও ডিজাইন',
      items: [
        { id: 'packages', label: 'Packages & Features', labelBn: 'প্যাকেজ ও ফিচার', icon: 'layers' },
        { id: 'themes', label: 'Themes & Blocks', labelBn: 'থিম ও ব্লক', icon: 'dashboard_customize' },
        { id: 'landing', label: 'Landing Page', labelBn: 'ল্যান্ডিং পেজ', icon: 'web' },
      ],
    },
  ];

  readonly directFooterItems: { id: SuperTab; label: string; labelBn: string; icon: string }[] = [
    { id: 'settings', label: 'Settings', labelBn: 'সেটিংস', icon: 'settings' },
    { id: 'support', label: 'Help & Support', labelBn: 'হেল্প ও সাপোর্ট', icon: 'help_outline' },
  ];

  readonly formattedAdminVersion = computed(() => {
    const raw = (this.store.platformSettings()?.adminVersion || 'v1.1.0').trim();
    const cleaned = raw.replace(/^v[-.\s]*/i, '');
    return `V-${cleaned || '1.1.0'}`;
  });

  readonly activeTabLabel = computed(() => {
    const id = this.activeTab();
    for (const sec of this.navSections) {
      const found = sec.items.find((i) => i.id === id);
      if (found) return this.i18n.bi(found.label, found.labelBn);
    }
    const direct = this.directFooterItems.find((i) => i.id === id);
    if (direct) return this.i18n.bi(direct.label, direct.labelBn);
    return id;
  });

  readonly pendingBillingCount = computed(
    () => this.store.subscriptionRequests().filter((r) => r.status === 'PENDING_REVIEW').length,
  );
  readonly openSupportTicketsCount = computed(
    () => this.store.supportTickets().filter((t) => t.status !== 'RESOLVED').length,
  );
  readonly totalSuperAdminAlertsCount = computed(
    () => this.store.unreadSuperAdminNotificationCount(),
  );

  readonly saNotifPopoverOpen = signal(false);
  readonly selectedSaPopoverIds = signal<string[]>([]);
  readonly notificationsHubTab = signal<'inbox' | 'broadcast'>('inbox');
  readonly saInboxView = signal<'unread' | 'history'>('unread');
  readonly saAlertTypeFilter = signal<'ALL' | SuperAdminNotificationType>('ALL');
  readonly focusedSaAlertId = signal<string | null>(null);
  readonly selectedSaInboxIds = signal<string[]>([]);

  readonly saAlertTypeFilters: { key: 'ALL' | SuperAdminNotificationType; en: string; bn: string }[] = [
    { key: 'ALL', en: 'All Alerts', bn: 'সব অ্যালার্ট' },
    { key: 'NEW_STORE', en: 'New Stores', bn: 'নতুন স্টোর' },
    { key: 'BILLING_REQUEST', en: 'Billing', bn: 'বিলিং' },
    { key: 'SUPPORT_TICKET', en: 'Tickets', bn: 'সাপোর্ট টিকিট' },
    { key: 'FRAUD_EVENT', en: 'Fraud Blocks', bn: 'ফ্রড ব্লক' },
    { key: 'DOMAIN_UPDATE', en: 'Domains', bn: 'ডোমেইন' },
  ];

  readonly saPopoverUnreadAlerts = computed(() =>
    this.store
      .superAdminNotifications()
      .filter((n) => !n.isRead)
      .slice(0, 4),
  );

  readonly isAllSaPopoverSelected = computed(() => {
    const visible = this.saPopoverUnreadAlerts();
    if (visible.length === 0) return false;
    const sel = new Set(this.selectedSaPopoverIds());
    return visible.every((n) => sel.has(n.id));
  });

  readonly focusedSaAlert = computed<SuperAdminNotification | null>(() => {
    const id = this.focusedSaAlertId();
    if (!id) return null;
    return this.store.superAdminNotifications().find((n) => n.id === id) ?? null;
  });

  readonly saTypeFilteredAll = computed<SuperAdminNotification[]>(() => {
    const f = this.saAlertTypeFilter();
    const all = this.store.superAdminNotifications();
    return f === 'ALL' ? all : all.filter((n) => n.type === f);
  });

  readonly saUnreadCountInFilter = computed(
    () => this.saTypeFilteredAll().filter((n) => !n.isRead).length,
  );

  readonly saReadCountInFilter = computed(
    () => this.saTypeFilteredAll().filter((n) => n.isRead).length,
  );

  readonly filteredSaInbox = computed<SuperAdminNotification[]>(() => {
    const view = this.saInboxView();
    return this.saTypeFilteredAll().filter((n) => (view === 'unread' ? !n.isRead : n.isRead));
  });

  readonly isAllSaInboxSelected = computed(() => {
    const visible = this.filteredSaInbox();
    if (visible.length === 0) return false;
    const sel = new Set(this.selectedSaInboxIds());
    return visible.every((n) => sel.has(n.id));
  });

  readonly platformBroadcasts = signal<PlatformBroadcastLog[]>([]);
  readonly loadingBroadcasts = signal(false);
  readonly sendingBroadcast = signal(false);
  readonly broadcastStoreSearch = signal('');
  readonly selectedBroadcastStoreIds = signal<string[]>([]);
  readonly broadcastForm = this.formBuilder.nonNullable.group({
    targetType: ['ALL' as 'ALL' | 'PACKAGE' | 'STORE', [Validators.required]],
    targetPackageId: ['starter'],
    targetTenantId: [''],
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
    body: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(300)]],
  });
  readonly broadcastFormTick = signal(0);
  readonly filteredBroadcastStores = computed(() => {
    const q = this.broadcastStoreSearch().trim().toLowerCase();
    const all = this.store.allTenants();
    if (!q) return all;
    return all.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.packageName || t.packageId).toLowerCase().includes(q),
    );
  });
  readonly broadcastRecipientTenants = computed(() => {
    this.broadcastFormTick();
    const v = this.broadcastForm.getRawValue();
    const all = this.store.allTenants();
    if (v.targetType === 'PACKAGE') {
      return all.filter((t) => t.packageId === v.targetPackageId);
    }
    if (v.targetType === 'STORE') {
      const selected = new Set(this.selectedBroadcastStoreIds());
      if (selected.size === 0 && v.targetTenantId) {
        selected.add(v.targetTenantId);
      }
      return all.filter((t) => selected.has(t.id));
    }
    return all;
  });

  readonly enFontOptions = computed(() => {
    const custom = this.store.customFonts().filter((f) => f.language === 'EN');
    const merged = [...PRESET_FONTS.filter((f) => f.language === 'EN'), ...custom];
    const seen = new Map<string, (typeof merged)[number]>();
    for (const item of merged) seen.set(item.familyName, item);
    return Array.from(seen.values());
  });

  readonly bnFontOptions = computed(() => {
    const custom = this.store.customFonts().filter((f) => f.language === 'BN');
    const merged = [...PRESET_FONTS.filter((f) => f.language === 'BN'), ...custom];
    const seen = new Map<string, (typeof merged)[number]>();
    for (const item of merged) seen.set(item.familyName, item);
    return Array.from(seen.values());
  });

  readonly pkgForm = this.formBuilder.nonNullable.group({
    id: ['', [Validators.required]],
    name: ['', [Validators.required]],
    nameBn: [''],
    icon: ['rocket_launch'],
    monthlyPriceBdt: [999, [Validators.required, Validators.min(0)]],
    yearlyPriceBdt: [9990, [Validators.required, Validators.min(0)]],
    productLimit: [500, [Validators.required, Validators.min(1)]],
    monthlyOrderLimit: [2000, [Validators.required, Validators.min(1)]],
    staffLimit: [5, [Validators.required, Validators.min(1)]],
  });

  readonly featForm = this.formBuilder.nonNullable.group({
    key: ['', [Validators.required]],
    name: ['', [Validators.required]],
    category: ['CORE_OPERATIONS' as FeatureCategory, [Validators.required]],
    addonPriceBdt: [299, [Validators.required, Validators.min(0)]],
    icon: ['extension', [Validators.required]],
    routePath: ['/admin/settings/all-settings', [Validators.required]],
    description: ['', [Validators.required]],
  });

  readonly blockForm = this.formBuilder.nonNullable.group({
    id: ['', [Validators.required]],
    slot: ['HEADER' as BlockSlot, [Validators.required]],
    name: ['', [Validators.required]],
    tier: ['FREE' as TierLevel, [Validators.required]],
    unlockPriceBdt: [0, [Validators.required, Validators.min(0)]],
  });

  readonly cmsForm = this.formBuilder.nonNullable.group({
    brandName: ['Ecomsentrix', [Validators.required]],
    adminVersion: ['v1.1.0', [Validators.required]],
    heroTitle: ['Launch, Protect & Scale Your Bangladesh E-Commerce Brand', [Validators.required]],
    heroSubtitle: ['Multi-tenant Bangladesh e-commerce platform with Live Fraud Check & Meta Pixel Isolate.'],
    primaryColor: [DEFAULT_BRAND_PRIMARY, [Validators.required]],
    accentColor: [DEFAULT_BRAND_ACCENT, [Validators.required]],
    menuActiveColor: [DEFAULT_MENU_ACTIVE_COLOR, [Validators.required]],
    menuBorderRadiusPx: [DEFAULT_MENU_BORDER_RADIUS_PX, [Validators.required, Validators.min(0), Validators.max(999)]],
    buttonEffectEnabled: [DEFAULT_BUTTON_EFFECT_ENABLED],
    buttonEffectStyle: [DEFAULT_BUTTON_EFFECT_STYLE as ButtonEffectStyle],
    manualBkashNumber: ['01700-000111'],
    manualNagadNumber: ['01800-000222'],
    supportWhatsapp: ['01700000111'],
    freeTrialEnabled: [true],
    trialPackageId: ['starter'],
    trialDays: [14, [Validators.min(1), Validators.max(90)]],
    gracePeriodEnabled: [true],
    gracePeriodDays: [2, [Validators.min(0), Validators.max(30)]],
    platformEnFontFamily: ['Plus Jakarta Sans'],
    platformBnFontFamily: ['Anek Bangla'],
  });

  readonly fontForm = this.formBuilder.nonNullable.group({
    language: ['BN' as 'EN' | 'BN', [Validators.required]],
    sourceType: ['WOFF2_URL' as 'GOOGLE' | 'WOFF2_URL', [Validators.required]],
    familyName: ['', [Validators.required]],
    fontUrl: ['', [Validators.required]],
  });

  readonly savingCms = signal(false);
  readonly savingPkgBtnColor = signal(false);
  readonly pkgBtnFormTick = signal(0);
  private cmsInitialized = false;
  private pkgBtnInitialized = false;

  readonly savingFraudAdmin = signal(false);
  readonly fraudApiKeys = signal<{
    id: string;
    courierName: string;
    tenantId: string | null;
    allocationType: 'platform' | 'purchased';
    maskedKeyPreview: string;
    dailyLimit: number;
    usedToday: number;
    status: string;
  }[]>([]);
  readonly selectedFraudTenantId = signal<string>('');
  readonly fraudTenantUsage = signal<{
    quota: {
      dailyCheckLimit: number;
      checksUsedToday: number;
      remainingDailyChecks: number;
      purchasedCreditsRemaining: number;
    };
  } | null>(null);
  readonly fraudTenantChannels = signal<{
    channel: 'sms' | 'whatsapp' | 'email';
    displayName: string;
    allowedBySuperAdmin: boolean;
    secretConfigured: boolean;
    dailyCap: number;
    status?: string;
  }[]>([]);
  readonly fraudChannelSecretDrafts = signal<Record<'sms' | 'whatsapp' | 'email', string>>({
    sms: '',
    whatsapp: '',
    email: '',
  });
  readonly fraudHubLoading = signal(false);
  readonly fraudHubFilterTenantId = signal('');
  readonly fraudHubFilterRisk = signal('');
  readonly fraudHubFilterDecision = signal('');
  readonly fraudHubSearchQ = signal('');
  readonly fraudHubStats = signal<{
    totalProfiles: number;
    totalChecks: number;
    highRiskCount: number;
    blockedCount: number;
    activeBdCourierKeys: number;
    bdCourierCapacityToday: number;
    bdCourierRemainingToday: number;
    activeStoresCount: number;
  }>({
    totalProfiles: 0,
    totalChecks: 0,
    highRiskCount: 0,
    blockedCount: 0,
    activeBdCourierKeys: 0,
    bdCourierCapacityToday: 0,
    bdCourierRemainingToday: 0,
    activeStoresCount: 0,
  });
  readonly fraudHubProfiles = signal<{
    id: string;
    phone: string;
    maskedPhone: string;
    totalOrders: number;
    totalDelivery: number;
    totalCancel: number;
    successRate: number;
    riskScore: number;
    riskLevel: string;
    decision: string;
    dataStatus: string;
    courierSummary: { courier: string; orders: number }[];
    lastProviders: { provider: string; status: string }[];
    storesChecked: string[];
    lastCheckedAt: string;
  }[]>([]);
  readonly fraudHubStoreBreakdown = signal<{
    tenantId: string;
    totalChecks: number;
    blockedCount: number;
    reviewCount: number;
    lastCheckAt: string;
  }[]>([]);

  readonly fraudKeyForm = this.formBuilder.nonNullable.group({
    courierName: ['BD Courier', [Validators.required]],
    allocationType: ['platform' as 'platform' | 'purchased', [Validators.required]],
    tenantId: [''],
    dailyLimit: [50, [Validators.required, Validators.min(1)]],
    keyValue: ['', [Validators.required, Validators.minLength(6)]],
  });

  readonly fraudQuotaForm = this.formBuilder.nonNullable.group({
    dailyLimit: [30, [Validators.required, Validators.min(1)]],
    creditsToAdd: [100, [Validators.required, Validators.min(1)]],
  });

  readonly savingTenantValidity = signal(false);
  readonly tenantValidityMode = signal<'SET' | 'ADD'>('SET');
  readonly tenantValidityTick = signal(0);

  readonly tenantValidityPresets: { id: string; label: string; years: number; months: number; days: number }[] = [
    { id: '7d', label: '7d', years: 0, months: 0, days: 7 },
    { id: '15d', label: '15d', years: 0, months: 0, days: 15 },
    { id: '1m', label: '1M', years: 0, months: 1, days: 0 },
    { id: '3m', label: '3M', years: 0, months: 3, days: 0 },
    { id: '6m', label: '6M', years: 0, months: 6, days: 0 },
    { id: '1y', label: '1Y', years: 1, months: 0, days: 0 },
  ];

  readonly tenantValidityForm = this.formBuilder.nonNullable.group({
    years: [1, [Validators.min(0), Validators.max(10)]],
    months: [0, [Validators.min(0), Validators.max(36)]],
    days: [0, [Validators.min(0), Validators.max(3650)]],
  });

  readonly pkgBtnColorPresets: {
    id: string;
    label: string;
    mode: PackageButtonColorMode;
    start: string;
    end: string;
    border: string;
  }[] = [
    { id: 'royal_sunset', label: 'Royal Sunset', mode: 'GRADIENT', start: '#032679', end: '#f37700', border: '#fb923c' },
    { id: 'violet_pulse', label: 'Violet Pulse', mode: 'GRADIENT', start: '#5b21b6', end: '#d946ef', border: '#c084fc' },
    { id: 'ocean_teal', label: 'Ocean Teal', mode: 'GRADIENT', start: '#0c4a6e', end: '#0d9488', border: '#38bdf8' },
    { id: 'emerald_solid', label: 'Emerald Solid', mode: 'SOLID', start: '#059669', end: '#059669', border: '#34d399' },
    { id: 'obsidian_gold', label: 'Obsidian Gold', mode: 'SOLID', start: '#111827', end: '#111827', border: '#f59e0b' },
  ];

  readonly menuCornerPresets: { labelEn: string; labelBn: string; value: number }[] = [
    { labelEn: 'Sharp', labelBn: 'শার্প', value: 4 },
    { labelEn: 'Soft', labelBn: 'সফট', value: 11 },
    { labelEn: 'Curved', labelBn: 'কার্ভড', value: 20 },
    { labelEn: 'Full Round', labelBn: 'ফুল রাউন্ড', value: 999 },
  ];

  readonly pkgCornerPresets: { labelEn: string; labelBn: string; value: number }[] = [
    { labelEn: 'Sharp', labelBn: 'শার্প', value: 4 },
    { labelEn: 'Soft', labelBn: 'সফট', value: 12 },
    { labelEn: 'Curved', labelBn: 'কার্ভড', value: 20 },
    { labelEn: 'Full Round', labelBn: 'ফুল রাউন্ড', value: 999 },
  ];

  readonly pkgBtnForm = this.formBuilder.nonNullable.group({
    packageId: ['starter', [Validators.required]],
    buttonColorMode: ['GRADIENT' as PackageButtonColorMode, [Validators.required]],
    buttonColorStart: ['#032679', [Validators.required]],
    buttonColorEnd: ['#f37700', [Validators.required]],
    buttonBorderColor: ['#fb923c', [Validators.required]],
    buttonBorderRadiusPx: [14, [Validators.required, Validators.min(0), Validators.max(999)]],
    buttonEffectEnabled: [true],
    buttonEffectStyle: ['RISING_BUBBLES' as ButtonEffectStyle],
  });

  readonly selectedPkgForButton = computed<SubscriptionPackage | undefined>(() => {
    this.pkgBtnFormTick();
    const id = this.pkgBtnForm.controls.packageId.value;
    return this.store.packages().find((p) => p.id === id) ?? this.store.packages()[0];
  });

  readonly pkgBtnPreviewVisual = computed(() =>
    resolvePackageVisual(this.selectedPkgForButton() ?? this.pkgBtnForm.controls.packageId.value),
  );

  readonly pkgBtnPreviewStyle = computed(() => {
    this.pkgBtnFormTick();
    const v = this.pkgBtnForm.getRawValue();
    return resolvePackageButtonStyle({
      id: v.packageId,
      buttonColorMode: v.buttonColorMode,
      buttonColorStart: v.buttonColorStart,
      buttonColorEnd: v.buttonColorEnd,
      buttonBorderColor: v.buttonBorderColor,
      buttonBorderRadiusPx: Number(v.buttonBorderRadiusPx),
      buttonEffectEnabled: Boolean(v.buttonEffectEnabled),
      buttonEffectStyle: v.buttonEffectStyle,
    });
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      if (localStorage.getItem(SUPER_SIDEBAR_COLLAPSE_KEY) === '1') {
        this.sidebarCollapsed.set(true);
      }
      const savedTheme = localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
      if (savedTheme === 'dark') {
        this.darkMode.set(true);
        this.doc.documentElement.classList.add('dark');
      } else {
        this.darkMode.set(false);
        this.doc.documentElement.classList.remove('dark');
      }
      const onFocus = () => {
        if (this.fb.isSuperAdmin()) {
          void this.refreshSuperAdminData(false);
        }
      };
      window.addEventListener('focus', onFocus);
      this.destroyRef.onDestroy(() => window.removeEventListener('focus', onFocus));
    }

    effect(() => {
      const tab = this.activeTab();
      const isAdmin = this.fb.isSuperAdmin();
      if (isAdmin && (tab === 'overview' || tab === 'tenants' || tab === 'billing' || tab === 'notifications_hub')) {
        void this.refreshSuperAdminData(false);
      }
      if (isAdmin && tab === 'fraud_hub') {
        void this.loadFraudAdminWorkspace();
      }
      if (isAdmin && tab === 'notifications_hub') {
        void this.loadPlatformBroadcasts();
      }
    });

    this.broadcastForm.valueChanges.pipe().subscribe(() => {
      this.broadcastFormTick.update((n) => n + 1);
    });

    effect(() => {
      const s = this.store.platformSettings();
      if (s && (!this.cmsInitialized || !this.cmsForm.dirty)) {
        this.cmsInitialized = true;
        this.cmsForm.patchValue(
          {
            brandName: s.brandName,
            adminVersion: s.adminVersion,
            heroTitle: s.heroTitle,
            heroSubtitle: s.heroSubtitle ?? '',
            primaryColor: s.primaryColor || DEFAULT_BRAND_PRIMARY,
            accentColor: s.accentColor || DEFAULT_BRAND_ACCENT,
            menuActiveColor: s.menuActiveColor || s.primaryColor || DEFAULT_MENU_ACTIVE_COLOR,
            menuBorderRadiusPx:
              typeof s.menuBorderRadiusPx === 'number' && Number.isFinite(s.menuBorderRadiusPx)
                ? s.menuBorderRadiusPx
                : DEFAULT_MENU_BORDER_RADIUS_PX,
            buttonEffectEnabled: s.buttonEffectEnabled ?? DEFAULT_BUTTON_EFFECT_ENABLED,
            buttonEffectStyle: s.buttonEffectStyle ?? DEFAULT_BUTTON_EFFECT_STYLE,
            manualBkashNumber: s.manualBkashNumber ?? '',
            manualNagadNumber: s.manualNagadNumber ?? '',
            supportWhatsapp: s.supportWhatsapp ?? '',
            freeTrialEnabled: s.freeTrialEnabled !== false,
            trialPackageId: s.trialPackageId || 'starter',
            trialDays: s.trialDays ?? 14,
            gracePeriodEnabled: s.gracePeriodEnabled !== false,
            gracePeriodDays: s.gracePeriodDays ?? 2,
            platformEnFontFamily: s.platformEnFontFamily ?? 'Plus Jakarta Sans',
            platformBnFontFamily: s.platformBnFontFamily ?? 'Anek Bangla',
          },
          { emitEvent: false },
        );
        this.cmsForm.markAsPristine();
      }
    });

    effect(() => {
      const pkgs = this.store.packages();
      if (pkgs.length === 0) return;
      if (!this.pkgBtnInitialized) {
        this.pkgBtnInitialized = true;
        this.selectPkgForButtonColor(pkgs[0].id);
      } else if (!this.pkgBtnForm.dirty) {
        const currentId = this.pkgBtnForm.controls.packageId.value;
        const matched = pkgs.find((p) => p.id === currentId) ?? pkgs[0];
        this.selectPkgForButtonColor(matched.id);
      }
    });
  }

  async refreshSuperAdminData(manual = false): Promise<void> {
    const u = this.fb.currentUser();
    if (!u || !this.fb.isSuperAdmin()) return;
    const now = Date.now();
    if (!manual && now - this.lastRefreshAt < 4000) return;
    this.lastRefreshAt = now;
    this.refreshingTenants.set(true);
    try {
      await this.store.refreshUserContext(u.uid, true);
      const curSelected = this.selectedTenant();
      if (curSelected) {
        this.selectedTenant.set(this.store.allTenants().find((x) => x.id === curSelected.id) ?? null);
      }
      if (manual) {
        this.toast.show(
          this.i18n.bi('Stores refreshed', 'স্টোর লিস্ট রিফ্রেশ হয়েছে'),
          `${this.store.allTenants().length} ${this.i18n.bi('registered store(s)', 'টি রেজিস্টার্ড স্টোর')}`,
          'success',
        );
      }
    } finally {
      this.refreshingTenants.set(false);
    }
  }

  toggleSidebarCollapse(): void {
    this.sidebarCollapsed.update((prev) => {
      const next = !prev;
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(SUPER_SIDEBAR_COLLAPSE_KEY, next ? '1' : '0');
      }
      return next;
    });
  }

  toggleDarkMode(): void {
    const next = !this.darkMode();
    this.darkMode.set(next);
    if (isPlatformBrowser(this.platformId)) {
      this.doc.documentElement.classList.toggle('dark', next);
      localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next ? 'dark' : 'light');
    }
  }

  toggleSection(sectionId: string): void {
    this.openSections.update((set) => {
      const next = new Set(set);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }

  applyColorPreset(preset: BrandColorPreset): void {
    this.cmsForm.patchValue({
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      menuActiveColor: preset.menuActiveColor,
    });
    this.cmsForm.markAsDirty();
    this.previewBrandTheme();
  }

  previewBrandTheme(): void {
    const v = this.cmsForm.getRawValue();
    this.fonts.applyBrandColors(v.primaryColor, v.accentColor, v.menuActiveColor);
  }

  toggleButtonEffect(): void {
    const next = !this.cmsForm.controls.buttonEffectEnabled.value;
    this.cmsForm.controls.buttonEffectEnabled.setValue(next);
    this.cmsForm.markAsDirty();
    this.previewButtonEffect();
  }

  selectButtonEffectStyle(style: ButtonEffectStyle): void {
    this.cmsForm.controls.buttonEffectStyle.setValue(style);
    this.cmsForm.markAsDirty();
    this.previewButtonEffect();
  }

  previewButtonEffect(): void {
    const v = this.cmsForm.getRawValue();
    this.fonts.applyButtonEffect(v.buttonEffectEnabled, v.buttonEffectStyle);
  }

  isMenuFullRound(): boolean {
    return Number(this.cmsForm.controls.menuBorderRadiusPx.value) >= 999;
  }

  menuRadiusSliderValue(): number {
    const val = Number(this.cmsForm.controls.menuBorderRadiusPx.value);
    if (!Number.isFinite(val) || val < 0) return DEFAULT_MENU_BORDER_RADIUS_PX;
    return val >= 999 ? 32 : Math.min(32, Math.round(val));
  }

  setMenuBorderRadius(px: number): void {
    this.cmsForm.controls.menuBorderRadiusPx.setValue(px);
    this.cmsForm.markAsDirty();
    this.fonts.applyMenuBorderRadius(px);
  }

  onMenuRadiusSliderInput(raw: string): void {
    const parsed = Math.max(0, Math.min(32, Math.round(Number(raw) || 0)));
    this.cmsForm.controls.menuBorderRadiusPx.setValue(parsed);
    this.cmsForm.markAsDirty();
    this.fonts.applyMenuBorderRadius(parsed);
  }

  previewFonts(): void {
    const v = this.cmsForm.getRawValue();
    const enMatch = this.enFontOptions().find((f) => f.familyName === v.platformEnFontFamily);
    const bnMatch = this.bnFontOptions().find((f) => f.familyName === v.platformBnFontFamily);
    this.fonts.applyPlatformFonts(
      v.platformEnFontFamily,
      enMatch?.fontUrl,
      v.platformBnFontFamily,
      bnMatch?.fontUrl,
    );
  }

  async signInAsAdmin(): Promise<void> {
    try {
      await this.fb.signInWithGoogle();
    } catch (err) {
      this.toast.show('Sign-in failed', this.fb.formatAuthError(err), 'warning');
    }
  }

  async bootstrapCatalog(): Promise<void> {
    try {
      await this.store.bootstrapPlatformCatalog();
      this.toast.show(
        this.i18n.bi('Catalog synced safely', 'ক্যাটালগ নিরাপদে সিঙ্ক হয়েছে'),
        this.i18n.bi(
          'Missing defaults synced while preserving all your custom brand colors, menu styles & package button designs.',
          'আপনার সেভ করা ব্র্যান্ড কালার, মেনু স্টাইল এবং প্যাকেজ বাটন ডিজাইন অক্ষুণ্ণ রেখে ক্যাটালগ সিঙ্ক করা হয়েছে।',
        ),
        'success',
      );
    } catch (err) {
      this.toast.show('Error', err instanceof Error ? err.message : 'Failed to sync catalog', 'danger');
    }
  }

  selectTenantForOverride(t: Tenant): void {
    this.selectedTenant.set(t);
  }

  toggleFreeTrialEnabled(): void {
    const next = !this.cmsForm.controls.freeTrialEnabled.value;
    this.cmsForm.controls.freeTrialEnabled.setValue(next);
  }

  toggleGracePeriodEnabled(): void {
    const next = !this.cmsForm.controls.gracePeriodEnabled.value;
    this.cmsForm.controls.gracePeriodEnabled.setValue(next);
  }

  private async patchServerTenant(storeId: string, patch: Record<string, unknown>): Promise<void> {
    const idToken = await this.fb.getFirebaseIdToken();
    if (!idToken) throw new Error('Super Admin authentication token missing.');
    const resp = await fetch(`/api/v1/super-admin/tenants/${encodeURIComponent(storeId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ patch }),
    });
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to update server-backed store.');
    }
  }

  async toggleDomainVerified(t: Tenant): Promise<void> {
    const next = !t.domainVerified;
    if (t.storageSource === 'SERVER') {
      await this.patchServerTenant(t.id, { domainVerified: next });
    } else {
      await this.fb.updateDocData('tenants', t.id, {
        domainVerified: next,
        updatedAt: this.fb.serverTime(),
      });
    }
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.selectedTenant.set(this.store.allTenants().find((x) => x.id === t.id) ?? null);
    this.toast.show(next ? 'Custom domain verified' : 'Domain verification paused', t.name, 'success');
  }

  tenantLifecycleFor(t: Tenant) {
    return computeSubscriptionLifecycle(t, this.store.platformSettings());
  }

  formatExpiryShort(iso: string | null): string {
    if (!iso) return '—';
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '—';
    return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  bumpValidityPreview(): void {
    this.tenantValidityTick.update((n) => n + 1);
  }

  setTenantValidityMode(mode: 'SET' | 'ADD'): void {
    this.tenantValidityMode.set(mode);
    this.bumpValidityPreview();
  }

  applyTenantValidityPreset(preset: { years: number; months: number; days: number }): void {
    this.tenantValidityForm.patchValue({
      years: preset.years,
      months: preset.months,
      days: preset.days,
    });
    this.bumpValidityPreview();
  }

  isValidityPresetActive(preset: { years: number; months: number; days: number }): boolean {
    this.tenantValidityTick();
    const v = this.tenantValidityForm.getRawValue();
    return (
      Math.max(0, Math.floor(Number(v.years) || 0)) === preset.years &&
      Math.max(0, Math.floor(Number(v.months) || 0)) === preset.months &&
      Math.max(0, Math.floor(Number(v.days) || 0)) === preset.days
    );
  }

  tenantValidityInputDays(): number {
    this.tenantValidityTick();
    const v = this.tenantValidityForm.getRawValue();
    const y = Math.max(0, Math.min(10, Math.floor(Number(v.years) || 0)));
    const m = Math.max(0, Math.min(36, Math.floor(Number(v.months) || 0)));
    const d = Math.max(0, Math.min(3650, Math.floor(Number(v.days) || 0)));
    return Math.min(3650, y * 365 + m * 30 + d);
  }

  tenantValidityPreviewSummary(t: Tenant): { totalDays: number; expiresIso: string } {
    this.tenantValidityTick();
    const inputDays = this.tenantValidityInputDays();
    const nowMs = Date.now();
    const DAY_MS = 86_400_000;
    const lc = this.tenantLifecycleFor(t);
    let nextExpMs = nowMs + inputDays * DAY_MS;
    if (this.tenantValidityMode() === 'ADD') {
      const existingExpMs = lc.expiresAtIso ? Date.parse(lc.expiresAtIso) : Number.NaN;
      const baseMs = Number.isFinite(existingExpMs) && existingExpMs > nowMs ? existingExpMs : nowMs;
      nextExpMs = Math.min(nowMs + 3650 * DAY_MS, baseMs + inputDays * DAY_MS);
    }
    const totalDays = Math.max(0, Math.min(3650, Math.ceil((nextExpMs - nowMs) / DAY_MS)));
    return {
      totalDays,
      expiresIso: new Date(nextExpMs).toISOString(),
    };
  }

  async applyTenantCustomValidity(t: Tenant): Promise<void> {
    if (this.savingTenantValidity()) return;
    const inputDays = this.tenantValidityInputDays();
    if (inputDays <= 0) {
      this.toast.show(
        this.i18n.bi('Invalid duration', 'সঠিক মেয়াদ দিন'),
        this.i18n.bi('Enter at least 1 day, month, or year.', 'কমপক্ষে ১ দিন, মাস বা বছর নির্বাচন করুন।'),
        'warning',
      );
      return;
    }

    const preview = this.tenantValidityPreviewSummary(t);
    const totalDays = Math.max(1, preview.totalDays);
    const expiresIso = preview.expiresIso;
    const nextStatus: SubscriptionStatus = t.subscriptionStatus === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
    const cycleMonths = Math.max(1, Math.min(36, Math.round(totalDays / 30)));

    this.savingTenantValidity.set(true);
    try {
      if (t.storageSource === 'SERVER') {
        await this.patchServerTenant(t.id, {
          subscriptionStatus: nextStatus,
          subscriptionDaysLeft: totalDays,
          subscriptionExpiresAt: expiresIso,
          billingCycleMonths: cycleMonths,
          active: true,
        });
      } else {
        await this.fb.updateDocData('tenants', t.id, {
          subscriptionStatus: nextStatus,
          subscriptionDaysLeft: totalDays,
          subscriptionExpiresAt: expiresIso,
          billingCycleMonths: cycleMonths,
          active: true,
          updatedAt: this.fb.serverTime(),
        });
      }
      const u = this.fb.currentUser();
      if (u) await this.store.refreshUserContext(u.uid, true);
      this.selectedTenant.set(this.store.allTenants().find((x) => x.id === t.id) ?? null);
      this.toast.show(
        this.i18n.bi('Custom validity applied', 'কাস্টম মেয়াদ আপডেট হয়েছে'),
        `${t.name} · ${totalDays}d (${this.i18n.bi('until', 'পর্যন্ত')} ${this.formatExpiryShort(expiresIso)})`,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Failed to update validity', 'মেয়াদ আপডেট ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : 'Unable to update subscription validity.',
        'danger',
      );
    } finally {
      this.savingTenantValidity.set(false);
    }
  }

  async updateTenantPlan(t: Tenant, packageId: string, status: SubscriptionStatus): Promise<void> {
    const pkg = this.store.packages().find((p) => p.id === packageId);
    const isActive = status === 'ACTIVE' || status === 'TRIAL';
    const lc = this.tenantLifecycleFor(t);
    const currentDays = lc.daysLeft;
    const nextDays =
      status === 'ACTIVE'
        ? currentDays > 0 && t.subscriptionStatus === 'ACTIVE'
          ? currentDays
          : Math.max(30, currentDays)
        : status === 'TRIAL'
          ? currentDays > 0
            ? currentDays
            : this.store.trialDays()
          : 0;
    const preserveExistingExpiry =
      status === 'ACTIVE' &&
      t.subscriptionStatus === 'ACTIVE' &&
      currentDays > 0 &&
      Boolean(lc.expiresAtIso);
    const expiresIso = isActive
      ? preserveExistingExpiry && lc.expiresAtIso
        ? lc.expiresAtIso
        : new Date(Date.now() + nextDays * 86_400_000).toISOString()
      : new Date(Date.now() - 1000).toISOString();
    if (t.storageSource === 'SERVER') {
      await this.patchServerTenant(t.id, {
        packageId,
        packageName: pkg?.name ?? packageId,
        subscriptionStatus: status,
        subscriptionDaysLeft: nextDays,
        subscriptionExpiresAt: expiresIso,
        active: isActive,
      });
    } else {
      await this.fb.updateDocData('tenants', t.id, {
        packageId,
        packageName: pkg?.name ?? packageId,
        subscriptionStatus: status,
        subscriptionDaysLeft: nextDays,
        subscriptionExpiresAt: expiresIso,
        active: isActive,
        updatedAt: this.fb.serverTime(),
      });
    }
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.selectedTenant.set(this.store.allTenants().find((x) => x.id === t.id) ?? null);
    this.toast.show('Tenant plan updated', `${t.name} → ${packageId} (${status})`, 'success');
  }

  async setFeatureOverride(t: Tenant, featureKey: string, mode: 'GRANT' | 'INHERIT' | 'REVOKE'): Promise<void> {
    const granted = new Set(t.grantedFeatures ?? []);
    const revoked = new Set(t.revokedFeatures ?? []);
    granted.delete(featureKey);
    revoked.delete(featureKey);
    if (mode === 'GRANT') granted.add(featureKey);
    if (mode === 'REVOKE') revoked.add(featureKey);

    if (t.storageSource === 'SERVER') {
      await this.patchServerTenant(t.id, {
        grantedFeatures: Array.from(granted),
        revokedFeatures: Array.from(revoked),
      });
    } else {
      await this.fb.updateDocData('tenants', t.id, {
        grantedFeatures: Array.from(granted),
        revokedFeatures: Array.from(revoked),
        updatedAt: this.fb.serverTime(),
      });
    }
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    const updated = this.store.allTenants().find((x) => x.id === t.id) ?? null;
    this.selectedTenant.set(updated);

    if (updated) {
      const pkg = this.store.packages().find((p) => p.id === updated.packageId);
      const eff = resolveEffectiveFeatureKeys(updated, pkg);
      this.toast.show('Override saved', `${featureKey} is now ${eff.has(featureKey) ? 'ENABLED' : 'LOCKED'}`, 'success');
    }
  }

  togglePkgFeature(key: string): void {
    this.selectedPkgFeatures.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  editPackage(pkg: SubscriptionPackage): void {
    const visual = resolvePackageVisual(pkg);
    this.pkgForm.patchValue({
      id: pkg.id,
      name: pkg.name,
      nameBn: pkg.nameBn || visual.nameBn,
      icon: pkg.icon || visual.icon,
      monthlyPriceBdt: pkg.monthlyPriceBdt,
      yearlyPriceBdt: pkg.yearlyPriceBdt,
      productLimit: pkg.productLimit,
      monthlyOrderLimit: pkg.monthlyOrderLimit,
      staffLimit: pkg.staffLimit,
    });
    this.selectedPkgFeatures.set(new Set(pkg.featureKeys));
  }

  async savePackage(): Promise<void> {
    if (this.pkgForm.invalid) return;
    const v = this.pkgForm.getRawValue();
    const id = sanitizeId(v.id);
    const existing =
      (await this.fb.getDocDataFromServer<SubscriptionPackage>('packages', id)) ??
      this.store.packages().find((p) => p.id === id);
    const visual = resolvePackageVisual({ id, name: v.name.trim(), nameBn: v.nameBn.trim(), icon: v.icon.trim() });
    await this.fb.setDocData('packages', id, {
      id,
      name: v.name.trim(),
      nameBn: v.nameBn.trim() || visual.nameBn,
      icon: v.icon.trim() || visual.icon,
      audience: existing?.audience ?? 'Custom subscription plan',
      monthlyPriceBdt: Number(v.monthlyPriceBdt),
      yearlyPriceBdt: Number(v.yearlyPriceBdt),
      productLimit: Number(v.productLimit),
      monthlyOrderLimit: Number(v.monthlyOrderLimit),
      staffLimit: Number(v.staffLimit),
      featureKeys: Array.from(this.selectedPkgFeatures()),
      isPopular: existing?.isPopular ?? false,
      sortOrder: existing?.sortOrder ?? 10,
      ...(existing?.buttonColorMode ? { buttonColorMode: existing.buttonColorMode } : {}),
      ...(existing?.buttonColorStart ? { buttonColorStart: existing.buttonColorStart } : {}),
      ...(existing?.buttonColorEnd ? { buttonColorEnd: existing.buttonColorEnd } : {}),
      ...(existing?.buttonBorderColor ? { buttonBorderColor: existing.buttonBorderColor } : {}),
      ...(typeof existing?.buttonBorderRadiusPx === 'number' ? { buttonBorderRadiusPx: existing.buttonBorderRadiusPx } : {}),
      ...(typeof existing?.buttonEffectEnabled === 'boolean' ? { buttonEffectEnabled: existing.buttonEffectEnabled } : {}),
      ...(existing?.buttonEffectStyle ? { buttonEffectStyle: existing.buttonEffectStyle } : {}),
      active: true,
      createdAt: existing?.createdAt ?? this.fb.serverTime(),
      updatedAt: this.fb.serverTime(),
    });
    await this.store.refreshPublicCatalog();
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.toast.show('Package saved', v.name, 'success');
  }

  pkgButtonStyleFor(pkg: SubscriptionPackage) {
    return resolvePackageButtonStyle(pkg);
  }

  pkgVisualFor(pkg: SubscriptionPackage) {
    return resolvePackageVisual(pkg);
  }

  bumpPkgBtnPreview(): void {
    this.pkgBtnFormTick.update((n) => n + 1);
  }

  isPkgBtnFullRound(): boolean {
    return Number(this.pkgBtnForm.controls.buttonBorderRadiusPx.value) >= 999;
  }

  pkgBtnSliderValue(): number {
    const val = Number(this.pkgBtnForm.controls.buttonBorderRadiusPx.value);
    if (!Number.isFinite(val) || val < 0) return 14;
    return val >= 999 ? 32 : Math.min(32, Math.round(val));
  }

  setPkgBtnRadius(px: number): void {
    this.pkgBtnForm.controls.buttonBorderRadiusPx.setValue(px);
    this.pkgBtnForm.markAsDirty();
    this.bumpPkgBtnPreview();
  }

  onPkgBtnSliderInput(raw: string): void {
    const parsed = Math.max(0, Math.min(32, Math.round(Number(raw) || 0)));
    this.pkgBtnForm.controls.buttonBorderRadiusPx.setValue(parsed);
    this.pkgBtnForm.markAsDirty();
    this.bumpPkgBtnPreview();
  }

  togglePkgBtnEffect(): void {
    const next = !this.pkgBtnForm.controls.buttonEffectEnabled.value;
    this.pkgBtnForm.controls.buttonEffectEnabled.setValue(next);
    this.pkgBtnForm.markAsDirty();
    this.bumpPkgBtnPreview();
  }

  selectPkgBtnEffectStyle(style: ButtonEffectStyle): void {
    this.pkgBtnForm.controls.buttonEffectStyle.setValue(style);
    this.pkgBtnForm.markAsDirty();
    this.bumpPkgBtnPreview();
  }

  pkgEffectShortLabel(style: ButtonEffectStyle): string {
    switch (style) {
      case 'SOFT_SPARKLE':
        return 'Twinkle';
      case 'GENTLE_DRIFT':
        return 'Orbs';
      case 'SHIMMER_SWEEP':
        return 'Shimmer';
      default:
        return 'Bubbles';
    }
  }

  private normalizeHexColor(raw: string | null | undefined, fallback: string): string {
    const trimmed = (raw ?? '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
    if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toLowerCase()}`;
    return fallback;
  }

  selectPkgForButtonColor(pkgId: string): void {
    const pkg = this.store.packages().find((p) => p.id === pkgId);
    const resolved = resolvePackageButtonStyle(pkg ?? pkgId);
    this.pkgBtnForm.patchValue(
      {
        packageId: pkg?.id ?? pkgId,
        buttonColorMode: resolved.mode,
        buttonColorStart: resolved.colorStart,
        buttonColorEnd: resolved.colorEnd,
        buttonBorderColor: resolved.borderColor,
        buttonBorderRadiusPx: resolved.borderRadiusPx,
        buttonEffectEnabled: resolved.effectEnabled,
        buttonEffectStyle: resolved.effectStyle,
      },
      { emitEvent: false },
    );
    this.pkgBtnForm.markAsPristine();
    this.bumpPkgBtnPreview();
  }

  setPkgBtnColorMode(mode: PackageButtonColorMode): void {
    this.pkgBtnForm.controls.buttonColorMode.setValue(mode);
    this.pkgBtnForm.markAsDirty();
    this.bumpPkgBtnPreview();
  }

  applyPkgBtnPreset(preset: {
    mode: PackageButtonColorMode;
    start: string;
    end: string;
    border: string;
  }): void {
    this.pkgBtnForm.patchValue({
      buttonColorMode: preset.mode,
      buttonColorStart: preset.start,
      buttonColorEnd: preset.end,
      buttonBorderColor: preset.border,
    });
    this.pkgBtnForm.markAsDirty();
    this.bumpPkgBtnPreview();
  }

  async savePackageButtonStyle(): Promise<void> {
    if (this.pkgBtnForm.invalid || this.savingPkgBtnColor()) return;
    const v = this.pkgBtnForm.getRawValue();
    const target = this.store.packages().find((p) => p.id === v.packageId);
    if (!target) {
      this.toast.show('Select a package first', 'No matching subscription package found.', 'warning');
      return;
    }

    const colorStart = this.normalizeHexColor(v.buttonColorStart, '#032679');
    const colorEnd = this.normalizeHexColor(v.buttonColorEnd, colorStart);
    const borderColor = this.normalizeHexColor(v.buttonBorderColor, colorEnd);
    const rawRadius = Number(v.buttonBorderRadiusPx);
    const buttonBorderRadiusPx =
      Number.isFinite(rawRadius) && rawRadius >= 0 ? Math.min(999, Math.round(rawRadius)) : 14;
    const buttonEffectEnabled = Boolean(v.buttonEffectEnabled);
    const buttonEffectStyle: ButtonEffectStyle = v.buttonEffectStyle || 'RISING_BUBBLES';

    const stylePatch = {
      buttonColorMode: v.buttonColorMode,
      buttonColorStart: colorStart,
      buttonColorEnd: colorEnd,
      buttonBorderColor: borderColor,
      buttonBorderRadiusPx,
      buttonEffectEnabled,
      buttonEffectStyle,
    };

    this.savingPkgBtnColor.set(true);
    try {
      await this.fb.updateDocData('packages', target.id, {
        ...stylePatch,
        updatedAt: this.fb.serverTime(),
      });
      this.store.patchLocalPackage(target.id, stylePatch);
      this.pkgBtnForm.patchValue(stylePatch, { emitEvent: false });
      this.pkgBtnForm.markAsPristine();
      this.bumpPkgBtnPreview();
      await this.store.refreshPublicCatalog();
      this.selectPkgForButtonColor(target.id);
      this.toast.show(
        this.i18n.bi('Package button style saved', 'প্যাকেজ বাটন স্টাইল সেভ হয়েছে'),
        `${target.name} · ${buttonBorderRadiusPx >= 999 ? 'Full Round' : buttonBorderRadiusPx + 'px'} · ${buttonEffectEnabled ? this.pkgEffectShortLabel(buttonEffectStyle) : 'Anim Off'}`,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Failed to save style', 'স্টাইল সেভ ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : 'Unable to update package button style.',
        'danger',
      );
    } finally {
      this.savingPkgBtnColor.set(false);
    }
  }

  editFeature(f: PlatformFeature): void {
    this.featForm.patchValue({
      key: f.key,
      name: f.name,
      category: f.category,
      addonPriceBdt: f.addonPriceBdt,
      icon: f.icon,
      routePath: f.routePath,
      description: f.description,
    });
  }

  async saveFeature(): Promise<void> {
    if (this.featForm.invalid) return;
    const v = this.featForm.getRawValue();
    const key = sanitizeId(v.key).replace(/-/g, '_');
    await this.fb.setDocData('features', key, {
      key,
      name: v.name.trim(),
      category: v.category,
      description: v.description.trim(),
      icon: v.icon.trim(),
      routePath: v.routePath.trim(),
      addonPriceBdt: Number(v.addonPriceBdt),
      billingCycle: 'MONTHLY',
      previewSummary: v.description.trim(),
      sortOrder: this.store.features().length + 1,
      active: true,
      updatedAt: this.fb.serverTime(),
    });
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.toast.show('Feature registered', `${v.name} (${key})`, 'success');
  }

  async saveBlock(): Promise<void> {
    if (this.blockForm.invalid) return;
    const v = this.blockForm.getRawValue();
    const id = sanitizeId(v.id);
    await this.fb.setDocData('themeBlocks', id, {
      id,
      slot: v.slot,
      variantKey: id.replace(/^(header|slider|cat|card|footer)_?/, '') || id,
      name: v.name.trim(),
      description: `${v.slot} Plug & Play block`,
      tier: v.tier,
      unlockPriceBdt: Number(v.unlockPriceBdt),
      active: true,
      updatedAt: this.fb.serverTime(),
    });
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.blockForm.reset({ id: '', slot: 'HEADER', name: '', tier: 'FREE', unlockPriceBdt: 0 });
    this.toast.show('Theme block saved', v.name, 'success');
  }

  async approveBilling(req: SubscriptionRequest): Promise<void> {
    const tenant = this.store.allTenants().find((t) => t.id === req.tenantId);
    if (!tenant) return;

    if (req.storageSource === 'SERVER' || tenant.storageSource === 'SERVER') {
      const idToken = await this.fb.getFirebaseIdToken();
      if (!idToken) throw new Error('Super Admin authentication required.');
      const pkg = this.store.packages().find((p) => p.id === req.targetKey);
      const resp = await fetch(`/api/v1/super-admin/subscription-requests/${encodeURIComponent(req.id)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          decision: 'APPROVED',
          reviewNote: 'Verified & unlocked by Super Admin',
          packageName: pkg?.name ?? req.targetLabel ?? req.targetKey,
        }),
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        this.toast.show('Approval failed', err.error || 'Unable to approve request', 'danger');
        return;
      }
      const u = this.fb.currentUser();
      if (u) await this.store.refreshUserContext(u.uid, true);
      this.toast.show('Approved & Unlocked', `${req.targetLabel || req.targetKey} unlocked for ${tenant.name}`, 'success');
      return;
    }

    await this.fb.updateDocData('subscriptionRequests', req.id, {
      status: 'APPROVED',
      reviewNote: 'Verified & unlocked by Super Admin',
      updatedAt: this.fb.serverTime(),
    });

    if (req.requestType === 'PACKAGE_UPGRADE') {
      const pkg = this.store.packages().find((p) => p.id === req.targetKey);
      const cycleMonths =
        req.billingCycleMonths === 12 || req.billingCycleMonths === 6 || req.billingCycleMonths === 3
          ? req.billingCycleMonths
          : 1;
      const addDays = billingCycleDays(cycleMonths);
      const nowMs = Date.now();
      const existingExpMs = tenant.subscriptionExpiresAt ? Date.parse(tenant.subscriptionExpiresAt) : Number.NaN;
      const isRenewalOfActive =
        tenant.packageId === req.targetKey &&
        tenant.subscriptionStatus === 'ACTIVE' &&
        Number.isFinite(existingExpMs) &&
        existingExpMs > nowMs;
      const baseMs = isRenewalOfActive ? existingExpMs : nowMs;
      const nextExpMs = baseMs + addDays * 86_400_000;
      const totalDaysLeft = Math.max(addDays, Math.ceil((nextExpMs - nowMs) / 86_400_000));

      await this.fb.updateDocData('tenants', tenant.id, {
        packageId: req.targetKey,
        packageName: pkg?.name ?? req.targetKey,
        subscriptionStatus: 'ACTIVE',
        subscriptionDaysLeft: totalDaysLeft,
        subscriptionExpiresAt: new Date(nextExpMs).toISOString(),
        billingCycleMonths: cycleMonths,
        active: true,
        updatedAt: this.fb.serverTime(),
      });
    } else if (req.requestType === 'FEATURE_UNLOCK') {
      const grants = Array.from(new Set([...(tenant.grantedFeatures ?? []), req.targetKey]));
      const revokes = (tenant.revokedFeatures ?? []).filter((k) => k !== req.targetKey);
      await this.fb.updateDocData('tenants', tenant.id, {
        grantedFeatures: grants,
        revokedFeatures: revokes,
        updatedAt: this.fb.serverTime(),
      });
    } else if (req.requestType === 'THEME_UNLOCK') {
      const themes = Array.from(new Set([...(tenant.unlockedThemeIds ?? []), req.targetKey]));
      await this.fb.updateDocData('tenants', tenant.id, {
        unlockedThemeIds: themes,
        updatedAt: this.fb.serverTime(),
      });
    } else if (req.requestType === 'BLOCK_UNLOCK') {
      const blocks = Array.from(new Set([...(tenant.unlockedBlockIds ?? []), req.targetKey]));
      await this.fb.updateDocData('tenants', tenant.id, {
        unlockedBlockIds: blocks,
        updatedAt: this.fb.serverTime(),
      });
    }

    await this.fb.setDocData(
      `tenants/${tenant.id}/notifications`,
      `notif_${Date.now()}`,
      {
        id: `notif_${Date.now()}`,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        type: 'BILLING_APPROVED',
        title: `Unlocked: ${req.targetLabel || req.targetKey}`,
        body: `Your ${req.paymentMethod} payment (${req.trxId}) was approved. Access is active immediately.`,
        isRead: false,
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.toast.show('Approved & Unlocked', `${req.targetLabel || req.targetKey} unlocked for ${tenant.name}`, 'success');
  }

  async rejectBilling(req: SubscriptionRequest): Promise<void> {
    if (req.storageSource === 'SERVER') {
      const idToken = await this.fb.getFirebaseIdToken();
      if (!idToken) throw new Error('Super Admin authentication required.');
      await fetch(`/api/v1/super-admin/subscription-requests/${encodeURIComponent(req.id)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          decision: 'REJECTED',
          reviewNote: 'TrxID could not be verified. Contact billing support.',
        }),
      });
      const u = this.fb.currentUser();
      if (u) await this.store.refreshUserContext(u.uid, true);
      this.toast.show('Request rejected', req.trxId, 'warning');
      return;
    }

    await this.fb.updateDocData('subscriptionRequests', req.id, {
      status: 'REJECTED',
      reviewNote: 'TrxID could not be verified. Contact billing support.',
      updatedAt: this.fb.serverTime(),
    });
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.toast.show('Request rejected', req.trxId, 'warning');
  }

  async saveCms(): Promise<void> {
    if (this.cmsForm.invalid || this.savingCms()) return;
    const v = this.cmsForm.getRawValue();
    const existing = this.store.platformSettings();
    const enMatch = this.enFontOptions().find((f) => f.familyName === v.platformEnFontFamily);
    const bnMatch = this.bnFontOptions().find((f) => f.familyName === v.platformBnFontFamily);
    const safeTrialDays = Math.min(90, Math.max(1, Math.floor(Number(v.trialDays) || 14)));
    const safeGraceDays = Math.min(30, Math.max(0, Math.floor(Number(v.gracePeriodDays) || 0)));
    const safeMenuRadius = Math.max(0, Math.min(999, Math.round(Number(v.menuBorderRadiusPx) || 0)));
    const primaryColor = this.normalizeHexColor(v.primaryColor, DEFAULT_BRAND_PRIMARY);
    const accentColor = this.normalizeHexColor(v.accentColor, DEFAULT_BRAND_ACCENT);
    const menuActiveColor = this.normalizeHexColor(v.menuActiveColor, primaryColor);
    const buttonEffectEnabled = Boolean(v.buttonEffectEnabled);
    const buttonEffectStyle: ButtonEffectStyle = v.buttonEffectStyle || DEFAULT_BUTTON_EFFECT_STYLE;

    const payload = {
      id: 'global',
      brandName: (v.brandName.trim() || 'Ecomsentrix').slice(0, 80),
      tagline: (existing?.tagline?.trim() || 'Bangladesh Multi-Tenant E-Commerce & Store Admin SaaS').slice(0, 180),
      heroTitle: (v.heroTitle.trim() || 'Launch, Protect & Scale Your Bangladesh E-Commerce Brand').slice(0, 160),
      heroSubtitle: v.heroSubtitle.trim().slice(0, 360),
      heroCtaText: (existing?.heroCtaText?.trim() || 'Create Your Store Free').slice(0, 48),
      adminVersion: (v.adminVersion.trim() || 'v1.1.0').slice(0, 24),
      lastUpdatedLabel: (existing?.lastUpdatedLabel?.trim() || '20 Nov 2026').slice(0, 32),
      platformEnFontId: (enMatch?.id ?? existing?.platformEnFontId ?? 'en_plus_jakarta').slice(0, 64),
      platformBnFontId: (bnMatch?.id ?? existing?.platformBnFontId ?? 'bn_anek_bangla').slice(0, 64),
      platformEnFontFamily: v.platformEnFontFamily.slice(0, 120),
      platformBnFontFamily: v.platformBnFontFamily.slice(0, 120),
      platformEnFontUrl: (enMatch?.fontUrl ?? existing?.platformEnFontUrl ?? '').slice(0, 320),
      platformBnFontUrl: (bnMatch?.fontUrl ?? existing?.platformBnFontUrl ?? '').slice(0, 320),
      primaryColor,
      accentColor,
      menuActiveColor,
      menuBorderRadiusPx: safeMenuRadius,
      buttonEffectEnabled,
      buttonEffectStyle,
      manualBkashNumber: v.manualBkashNumber.trim().slice(0, 32),
      manualNagadNumber: v.manualNagadNumber.trim().slice(0, 32),
      supportWhatsapp: v.supportWhatsapp.trim().slice(0, 32),
      freeTrialEnabled: Boolean(v.freeTrialEnabled),
      trialPackageId: (v.trialPackageId.trim() || 'starter').slice(0, 64),
      trialDays: safeTrialDays,
      gracePeriodEnabled: Boolean(v.gracePeriodEnabled),
      gracePeriodDays: safeGraceDays,
    };

    this.savingCms.set(true);
    try {
      await this.fb.setDocData('platformSettings', 'global', {
        ...payload,
        updatedAt: this.fb.serverTime(),
      });

      this.store.setLocalPlatformSettings(payload);
      this.cmsForm.patchValue(
        {
          primaryColor,
          accentColor,
          menuActiveColor,
          menuBorderRadiusPx: safeMenuRadius,
          buttonEffectEnabled,
          buttonEffectStyle,
        },
        { emitEvent: false },
      );
      this.cmsForm.markAsPristine();
      await this.store.refreshPublicCatalog();
      this.toast.show(
        this.i18n.bi('Platform Settings saved', 'প্ল্যাটফর্ম সেটিংস সেভ হয়েছে'),
        `${primaryColor} · ${menuActiveColor} · ${buttonEffectEnabled ? buttonEffectStyle : 'EFFECT OFF'}`,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Failed to save settings', 'সেটিংস সেভ ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : 'Unable to save platform settings to Firestore.',
        'danger',
      );
    } finally {
      this.savingCms.set(false);
    }
  }

  async registerFont(): Promise<void> {
    if (this.fontForm.invalid) return;
    const v = this.fontForm.getRawValue();
    const id = `font_${sanitizeId(v.familyName)}`;
    await this.fb.setDocData('customFonts', id, {
      id,
      scope: 'PLATFORM',
      language: v.language,
      familyName: v.familyName.trim(),
      sourceType: v.sourceType,
      fontUrl: v.fontUrl.trim(),
      active: true,
      createdAt: this.fb.serverTime(),
    });
    await this.store.refreshPublicCatalog();
    this.fontForm.reset({ language: 'BN', sourceType: 'WOFF2_URL', familyName: '', fontUrl: '' });
    this.toast.show('Custom font registered', v.familyName, 'success');
  }

  async resolveTicket(tk: SupportTicket): Promise<void> {
    if (tk.storageSource === 'SERVER') {
      const idToken = await this.fb.getFirebaseIdToken();
      if (!idToken) return;
      await fetch(`/api/v1/super-admin/support-tickets/${encodeURIComponent(tk.id)}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          adminReply: 'Reviewed by Super Admin engineering team and resolved.',
        }),
      });
      const u = this.fb.currentUser();
      if (u) await this.store.refreshUserContext(u.uid, true);
      this.toast.show('Ticket resolved', tk.subject, 'success');
      return;
    }
    await this.fb.updateDocData('supportTickets', tk.id, {
      status: 'RESOLVED',
      adminReply: 'Reviewed by Super Admin engineering team and resolved.',
      updatedAt: this.fb.serverTime(),
    });
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.toast.show('Ticket resolved', tk.subject, 'success');
  }

  private async getSuperAdminHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const token = await this.fb.auth.currentUser?.getIdToken();
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // Ignore
    }
    return headers;
  }

  openFraudAdminTab(): void {
    this.activeTab.set('fraud_hub');
    void this.loadFraudAdminWorkspace();
  }

  async loadFraudAdminWorkspace(): Promise<void> {
    const firstTenant = this.store.allTenants()[0]?.id || 'default_store';
    if (!this.selectedFraudTenantId()) {
      this.selectedFraudTenantId.set(firstTenant);
    }
    const tenantId = this.selectedFraudTenantId() || firstTenant;
    const headers = await this.getSuperAdminHeaders();

    try {
      const [keysResp, usageResp, chResp] = await Promise.all([
        fetch('/api/v1/admin/api-keys', { headers }),
        fetch(`/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/usage`, { headers }),
        fetch(`/api/v1/admin/fraud-channels/${encodeURIComponent(tenantId)}`, { headers }),
      ]);
      if (keysResp.ok) {
        const kd = (await keysResp.json()) as {
          keys?: {
            id: string;
            courierName: string;
            tenantId: string | null;
            allocationType: 'platform' | 'purchased';
            maskedKeyPreview?: string;
            maskedPreview?: string;
            dailyLimit: number;
            usedToday?: number;
            usageCount?: number;
            status: string;
          }[];
        };
        if (Array.isArray(kd.keys)) {
          this.fraudApiKeys.set(
            kd.keys.map((k) => ({
              id: k.id,
              courierName: k.courierName,
              tenantId: k.tenantId,
              allocationType: k.allocationType,
              maskedKeyPreview: k.maskedKeyPreview ?? k.maskedPreview ?? '••••••••',
              dailyLimit: Number(k.dailyLimit ?? 0),
              usedToday: Number(k.usedToday ?? k.usageCount ?? 0),
              status: k.status,
            })),
          );
        }
      }
      if (usageResp.ok) {
        const ud = (await usageResp.json()) as {
          quota?: {
            dailyCheckLimit: number;
            checksUsedToday: number;
            remainingDailyChecks: number;
            purchasedCreditsRemaining: number;
          };
          summary?: {
            dailyLimit: number;
            used: number;
            remaining: number;
            purchasedCreditsRemaining: number;
          };
        };
        const normalizedQuota = ud.quota ?? (ud.summary
          ? {
              dailyCheckLimit: Number(ud.summary.dailyLimit ?? 0),
              checksUsedToday: Number(ud.summary.used ?? 0),
              remainingDailyChecks: Number(ud.summary.remaining ?? 0),
              purchasedCreditsRemaining: Number(ud.summary.purchasedCreditsRemaining ?? 0),
            }
          : null);
        if (normalizedQuota) {
          this.fraudTenantUsage.set({ quota: normalizedQuota });
          this.fraudQuotaForm.patchValue({ dailyLimit: normalizedQuota.dailyCheckLimit });
        }
      }
      if (chResp.ok) {
        const cd = (await chResp.json()) as {
          channels?: {
            channel: 'sms' | 'whatsapp' | 'email';
            displayName: string;
            allowedBySuperAdmin: boolean;
            secretConfigured: boolean;
            dailyCap?: number;
            dailyLimit?: number;
          }[];
        };
        if (Array.isArray(cd.channels)) {
          this.fraudTenantChannels.set(
            cd.channels.map((c) => ({
              channel: c.channel,
              displayName: c.displayName,
              allowedBySuperAdmin: c.allowedBySuperAdmin,
              secretConfigured: c.secretConfigured,
              dailyCap: Number(c.dailyCap ?? c.dailyLimit ?? 0),
            })),
          );
        }
      }
    } catch {
      // Non-blocking
    }
    await this.loadFraudMasterHubDatabase();
  }

  resolveTenantName(tenantId: string): string {
    const match = this.store.allTenants().find((t) => t.id === tenantId || t.slug === tenantId);
    return match ? match.name : tenantId;
  }

  onFraudHubFilterChange(field: 'tenant' | 'risk' | 'decision', value: string): void {
    if (field === 'tenant') this.fraudHubFilterTenantId.set(value);
    else if (field === 'risk') this.fraudHubFilterRisk.set(value);
    else this.fraudHubFilterDecision.set(value);
    void this.loadFraudMasterHubDatabase();
  }

  onFraudHubSearchInput(value: string): void {
    this.fraudHubSearchQ.set(value);
    void this.loadFraudMasterHubDatabase();
  }

  async loadFraudMasterHubDatabase(): Promise<void> {
    this.fraudHubLoading.set(true);
    try {
      const headers = await this.getSuperAdminHeaders();
      const params = new URLSearchParams();
      if (this.fraudHubFilterTenantId()) params.set('tenantId', this.fraudHubFilterTenantId());
      if (this.fraudHubFilterRisk()) params.set('riskLevel', this.fraudHubFilterRisk());
      if (this.fraudHubFilterDecision()) params.set('decision', this.fraudHubFilterDecision());
      if (this.fraudHubSearchQ().trim()) params.set('q', this.fraudHubSearchQ().trim());
      const resp = await fetch(`/api/v1/admin/fraud-hub/database?${params.toString()}`, { headers });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        stats?: {
          totalProfiles: number;
          totalChecks: number;
          highRiskCount: number;
          blockedCount: number;
          activeBdCourierKeys: number;
          bdCourierCapacityToday: number;
          bdCourierRemainingToday: number;
          activeStoresCount: number;
        };
        profiles?: {
          id: string;
          phone: string;
          maskedPhone: string;
          totalOrders: number;
          totalDelivery: number;
          totalCancel: number;
          successRate: number;
          riskScore: number;
          riskLevel: string;
          decision: string;
          dataStatus: string;
          courierSummary: { courier: string; orders: number }[];
          lastProviders: { provider: string; status: string }[];
          storesChecked: string[];
          lastCheckedAt: string;
        }[];
        storeBreakdown?: {
          tenantId: string;
          totalChecks: number;
          blockedCount: number;
          reviewCount: number;
          lastCheckAt: string;
        }[];
      };
      if (data.stats) this.fraudHubStats.set(data.stats);
      if (Array.isArray(data.profiles)) this.fraudHubProfiles.set(data.profiles);
      if (Array.isArray(data.storeBreakdown)) this.fraudHubStoreBreakdown.set(data.storeBreakdown);
    } catch {
      // Non-blocking
    } finally {
      this.fraudHubLoading.set(false);
    }
  }

  async applyMasterHubDecision(phone: string, decision: 'allow' | 'review' | 'block'): Promise<void> {
    const headers = await this.getSuperAdminHeaders();
    const resp = await fetch('/api/v1/admin/fraud-hub/decision', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        phone,
        decision,
        tenantId: this.fraudHubFilterTenantId() || 'platform_hub',
        note: `Super Admin Master Hub override (${decision.toUpperCase()})`,
      }),
    });
    if (resp.ok) {
      await this.loadFraudMasterHubDatabase();
      this.toast.show(`Global decision: ${decision.toUpperCase()}`, phone, decision === 'block' ? 'warning' : 'success');
    }
  }

  onSelectFraudTenant(tenantId: string): void {
    this.selectedFraudTenantId.set(tenantId);
    void this.loadFraudAdminWorkspace();
  }

  async addFraudApiKey(): Promise<void> {
    if (this.fraudKeyForm.invalid || this.savingFraudAdmin()) return;
    this.savingFraudAdmin.set(true);
    try {
      const v = this.fraudKeyForm.getRawValue();
      const headers = await this.getSuperAdminHeaders();
      const resp = await fetch('/api/v1/admin/api-keys', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          courierName: v.courierName,
          allocationType: v.allocationType,
          tenantId: v.tenantId.trim() || null,
          dailyLimit: Number(v.dailyLimit),
          keyValue: v.keyValue.trim(),
        }),
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Failed to add key');
      }
      this.fraudKeyForm.patchValue({ keyValue: '' });
      await this.loadFraudAdminWorkspace();
      this.toast.show('API Key encrypted & added', v.courierName, 'success');
    } catch (err) {
      this.toast.show('Error', err instanceof Error ? err.message : 'Unable to save key', 'danger');
    } finally {
      this.savingFraudAdmin.set(false);
    }
  }

  async toggleFraudKeyStatus(key: { id: string; status: string }): Promise<void> {
    const nextStatus = key.status === 'active' ? 'paused' : 'active';
    const headers = await this.getSuperAdminHeaders();
    const resp = await fetch(`/api/v1/admin/api-keys/${encodeURIComponent(key.id)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: nextStatus }),
    });
    if (resp.ok) {
      await this.loadFraudAdminWorkspace();
      this.toast.show('Pool key updated', `Status: ${nextStatus}`, 'default');
    }
  }

  async revokeFraudKey(id: string): Promise<void> {
    const headers = await this.getSuperAdminHeaders();
    const resp = await fetch(`/api/v1/admin/api-keys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
    });
    if (resp.ok) {
      await this.loadFraudAdminWorkspace();
      this.toast.show('API Key revoked', id, 'warning');
    }
  }

  async saveTenantQuota(): Promise<void> {
    const tenantId = this.selectedFraudTenantId();
    if (!tenantId || this.savingFraudAdmin()) return;
    this.savingFraudAdmin.set(true);
    try {
      const headers = await this.getSuperAdminHeaders();
      const resp = await fetch(`/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/quota`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          dailyLimit: Number(this.fraudQuotaForm.controls.dailyLimit.getRawValue()),
        }),
      });
      if (resp.ok) {
        await this.loadFraudAdminWorkspace();
        this.toast.show('Daily quota updated', tenantId, 'success');
      }
    } finally {
      this.savingFraudAdmin.set(false);
    }
  }

  async grantTenantCredits(): Promise<void> {
    const tenantId = this.selectedFraudTenantId();
    if (!tenantId || this.savingFraudAdmin()) return;
    this.savingFraudAdmin.set(true);
    try {
      const headers = await this.getSuperAdminHeaders();
      const credits = Number(this.fraudQuotaForm.controls.creditsToAdd.getRawValue());
      const resp = await fetch(`/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/credits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ credits, planReference: 'SUPER_ADMIN_GRANT' }),
      });
      if (resp.ok) {
        await this.loadFraudAdminWorkspace();
        this.toast.show('Credits granted', `+${credits} checks`, 'success');
      }
    } finally {
      this.savingFraudAdmin.set(false);
    }
  }

  async toggleSuperAdminChannelAllowance(
    channel: 'sms' | 'whatsapp' | 'email',
    allowedBySuperAdmin: boolean,
  ): Promise<void> {
    const tenantId = this.selectedFraudTenantId();
    if (!tenantId) return;
    const headers = await this.getSuperAdminHeaders();
    const resp = await fetch(
      `/api/v1/admin/fraud-channels/${encodeURIComponent(tenantId)}/${encodeURIComponent(channel)}`,
      {
        method: 'PUT',
        headers,
        body: JSON.stringify({ allowedBySuperAdmin }),
      },
    );
    if (resp.ok) {
      await this.loadFraudAdminWorkspace();
      this.toast.show(
        `${channel.toUpperCase()} channel ${allowedBySuperAdmin ? 'allowed' : 'locked'}`,
        tenantId,
        'success',
      );
    }
  }

  setFraudChannelSecretDraft(channel: 'sms' | 'whatsapp' | 'email', value: string): void {
    this.fraudChannelSecretDrafts.update((prev) => ({ ...prev, [channel]: value }));
  }

  async saveSuperAdminChannelSecret(channel: 'sms' | 'whatsapp' | 'email'): Promise<void> {
    const tenantId = this.selectedFraudTenantId();
    const secretValue = this.fraudChannelSecretDrafts()[channel].trim();
    if (!tenantId || !secretValue || this.savingFraudAdmin()) return;
    this.savingFraudAdmin.set(true);
    try {
      const headers = await this.getSuperAdminHeaders();
      const resp = await fetch(
        `/api/v1/admin/fraud-channels/${encodeURIComponent(tenantId)}/${encodeURIComponent(channel)}`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({ secretValue, allowedBySuperAdmin: true }),
        },
      );
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Failed to save channel token');
      }
      this.setFraudChannelSecretDraft(channel, '');
      await this.loadFraudAdminWorkspace();
      this.toast.show(`${channel.toUpperCase()} token encrypted & activated`, tenantId, 'success');
    } catch (err) {
      this.toast.show('Error', err instanceof Error ? err.message : 'Unable to save token', 'danger');
    } finally {
      this.savingFraudAdmin.set(false);
    }
  }

  async loadPlatformBroadcasts(): Promise<void> {
    if (!this.fb.isSuperAdmin()) return;
    this.loadingBroadcasts.set(true);
    try {
      const logs = await this.fb.listDocs<PlatformBroadcastLog>('platformBroadcasts');
      this.platformBroadcasts.set(
        [...logs].sort((a, b) => String(b.id).localeCompare(String(a.id))),
      );
    } catch {
      // Non-blocking
    } finally {
      this.loadingBroadcasts.set(false);
    }
  }

  setBroadcastTargetType(mode: 'ALL' | 'PACKAGE' | 'STORE'): void {
    this.broadcastForm.controls.targetType.setValue(mode);
    if (mode === 'STORE' && this.selectedBroadcastStoreIds().length === 0) {
      const firstId = this.store.allTenants()[0]?.id;
      if (firstId) {
        this.selectedBroadcastStoreIds.set([firstId]);
        this.broadcastForm.controls.targetTenantId.setValue(firstId);
      }
    }
    this.broadcastFormTick.update((n) => n + 1);
  }

  isBroadcastStoreSelected(storeId: string): boolean {
    return this.selectedBroadcastStoreIds().includes(storeId);
  }

  toggleBroadcastStoreSelection(storeId: string): void {
    this.selectedBroadcastStoreIds.update((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId],
    );
    const first = this.selectedBroadcastStoreIds()[0] ?? '';
    this.broadcastForm.controls.targetTenantId.setValue(first);
    this.broadcastFormTick.update((n) => n + 1);
  }

  selectAllVisibleBroadcastStores(): void {
    const visibleIds = this.filteredBroadcastStores().map((t) => t.id);
    this.selectedBroadcastStoreIds.update((prev) => Array.from(new Set([...prev, ...visibleIds])));
    const first = this.selectedBroadcastStoreIds()[0] ?? '';
    this.broadcastForm.controls.targetTenantId.setValue(first);
    this.broadcastFormTick.update((n) => n + 1);
  }

  clearBroadcastStoreSelection(): void {
    this.selectedBroadcastStoreIds.set([]);
    this.broadcastForm.controls.targetTenantId.setValue('');
    this.broadcastFormTick.update((n) => n + 1);
  }

  selectSingleStoreForBroadcast(t: Tenant): void {
    this.notificationsHubTab.set('broadcast');
    this.broadcastForm.controls.targetType.setValue('STORE');
    this.broadcastForm.controls.targetTenantId.setValue(t.id);
    this.selectedBroadcastStoreIds.set([t.id]);
    this.broadcastFormTick.update((n) => n + 1);
    if (typeof document !== 'undefined') {
      setTimeout(() => {
        const el = document.getElementById('sa-broadcast-title') as HTMLInputElement | null;
        el?.focus();
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 40);
    }
  }

  closeHeaderPopovers(): void {
    this.profileMenuOpen.set(false);
    this.saNotifPopoverOpen.set(false);
  }

  toggleSaProfileMenu(): void {
    this.saNotifPopoverOpen.set(false);
    this.profileMenuOpen.update((v) => !v);
  }

  toggleSaNotifPopover(): void {
    this.profileMenuOpen.set(false);
    const next = !this.saNotifPopoverOpen();
    this.saNotifPopoverOpen.set(next);
    if (next) {
      void this.store.refreshServerSuperAdminNotifications();
      const validIds = new Set(
        this.store
          .superAdminNotifications()
          .filter((n) => !n.isRead)
          .map((n) => n.id),
      );
      this.selectedSaPopoverIds.update((ids) => ids.filter((id) => validIds.has(id)));
    }
  }

  isSaPopoverAlertSelected(id: string): boolean {
    return this.selectedSaPopoverIds().includes(id);
  }

  toggleSaPopoverAlertSelection(id: string): void {
    this.selectedSaPopoverIds.update((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  toggleSelectAllSaPopoverAlerts(): void {
    const visibleIds = this.saPopoverUnreadAlerts().map((n) => n.id);
    if (this.isAllSaPopoverSelected()) {
      const visibleSet = new Set(visibleIds);
      this.selectedSaPopoverIds.update((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      this.selectedSaPopoverIds.update((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  async markSelectedSaPopoverAlertsRead(): Promise<void> {
    const sel = new Set(this.selectedSaPopoverIds());
    if (sel.size === 0) return;
    const items = this.store.superAdminNotifications().filter((n) => sel.has(n.id));
    this.selectedSaPopoverIds.set([]);
    await this.store.markSuperAdminNotificationsRead(items);
  }

  async clearSelectedSaPopoverAlerts(): Promise<void> {
    const sel = new Set(this.selectedSaPopoverIds());
    if (sel.size === 0) return;
    const items = this.store.superAdminNotifications().filter((n) => sel.has(n.id));
    this.selectedSaPopoverIds.set([]);
    await this.store.deleteSuperAdminNotifications(items);
  }

  async deleteSingleSaPopoverAlert(event: Event, n: SuperAdminNotification): Promise<void> {
    event.stopPropagation();
    this.selectedSaPopoverIds.update((prev) => prev.filter((id) => id !== n.id));
    await this.store.deleteSuperAdminNotification(n);
  }

  async openSuperAdminAlertFromPopover(n: SuperAdminNotification): Promise<void> {
    this.saNotifPopoverOpen.set(false);
    this.selectedSaPopoverIds.update((prev) => prev.filter((id) => id !== n.id));
    await this.store.markSuperAdminNotificationRead(n);
    this.activeTab.set('notifications_hub');
    this.notificationsHubTab.set('inbox');
    this.focusedSaAlertId.set(n.id);
  }

  openSuperAdminAlertsInbox(): void {
    this.saNotifPopoverOpen.set(false);
    this.activeTab.set('notifications_hub');
    this.notificationsHubTab.set('inbox');
  }

  openSuperAdminBroadcastStudio(): void {
    this.saNotifPopoverOpen.set(false);
    this.activeTab.set('notifications_hub');
    this.notificationsHubTab.set('broadcast');
  }

  setSaInboxView(mode: 'unread' | 'history'): void {
    this.saInboxView.set(mode);
    this.selectedSaInboxIds.set([]);
  }

  isSaInboxSelected(id: string): boolean {
    return this.selectedSaInboxIds().includes(id);
  }

  toggleSaInboxSelection(id: string): void {
    this.selectedSaInboxIds.update((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  toggleSelectAllSaInbox(): void {
    const visibleIds = this.filteredSaInbox().map((n) => n.id);
    if (this.isAllSaInboxSelected()) {
      const visibleSet = new Set(visibleIds);
      this.selectedSaInboxIds.update((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      this.selectedSaInboxIds.update((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  async inspectSaAlertInReader(n: SuperAdminNotification): Promise<void> {
    this.focusedSaAlertId.set(n.id);
    this.selectedSaInboxIds.update((prev) => prev.filter((id) => id !== n.id));
    if (!n.isRead) {
      await this.store.markSuperAdminNotificationRead(n);
    }
  }

  async markSingleSaAlertRead(n: SuperAdminNotification): Promise<void> {
    this.selectedSaInboxIds.update((prev) => prev.filter((id) => id !== n.id));
    await this.store.markSuperAdminNotificationRead(n);
  }

  async markSelectedSaInboxRead(): Promise<void> {
    const sel = new Set(this.selectedSaInboxIds());
    if (sel.size === 0) return;
    const items = this.store.superAdminNotifications().filter((n) => sel.has(n.id));
    this.selectedSaInboxIds.set([]);
    await this.store.markSuperAdminNotificationsRead(items);
  }

  async deleteSingleSaInboxAlert(n: SuperAdminNotification): Promise<void> {
    this.selectedSaInboxIds.update((prev) => prev.filter((id) => id !== n.id));
    if (this.focusedSaAlertId() === n.id) {
      this.focusedSaAlertId.set(null);
    }
    await this.store.deleteSuperAdminNotification(n);
  }

  async clearSelectedSaInbox(): Promise<void> {
    const sel = new Set(this.selectedSaInboxIds());
    if (sel.size === 0) return;
    const items = this.store.superAdminNotifications().filter((n) => sel.has(n.id));
    this.selectedSaInboxIds.set([]);
    if (this.focusedSaAlertId() && sel.has(this.focusedSaAlertId()!)) {
      this.focusedSaAlertId.set(null);
    }
    await this.store.deleteSuperAdminNotifications(items);
  }

  async jumpToAlertTargetModule(n: SuperAdminNotification): Promise<void> {
    if (!n.isRead) {
      await this.store.markSuperAdminNotificationRead(n);
    }
    const target = n.targetTab || 'overview';
    if (target === 'fraud_hub') {
      this.openFraudAdminTab();
      return;
    }
    this.activeTab.set(target);
  }

  saAlertTypeIcon(type: SuperAdminNotificationType): string {
    switch (type) {
      case 'NEW_STORE':
        return 'storefront';
      case 'BILLING_REQUEST':
        return 'payments';
      case 'SUPPORT_TICKET':
        return 'support_agent';
      case 'FRAUD_EVENT':
        return 'gpp_bad';
      case 'DOMAIN_UPDATE':
        return 'language';
      default:
        return 'notifications_active';
    }
  }

  saAlertBadgeClass(type: SuperAdminNotificationType): string {
    switch (type) {
      case 'NEW_STORE':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
      case 'BILLING_REQUEST':
        return 'bg-orange-50 text-[#ea580c] dark:bg-orange-500/15 dark:text-orange-300';
      case 'SUPPORT_TICKET':
        return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300';
      case 'FRAUD_EVENT':
        return 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300';
      case 'DOMAIN_UPDATE':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-neutral-200';
    }
  }

  saAlertTargetActionLabel(target: SuperAdminTargetTab): string {
    switch (target) {
      case 'billing':
        return this.i18n.bi('Review Billing', 'বিলিং দেখুন');
      case 'tenants':
        return this.i18n.bi('Manage Store', 'স্টোর দেখুন');
      case 'support':
        return this.i18n.bi('Open Ticket', 'টিকিট দেখুন');
      case 'fraud_hub':
        return this.i18n.bi('Fraud Hub', 'ফ্রড হাব');
      default:
        return this.i18n.bi('Open Module', 'মডিউল খুলুন');
    }
  }

  applyBroadcastPreset(kind: 'feature' | 'maintenance' | 'renewal'): void {
    if (kind === 'feature') {
      this.broadcastForm.patchValue({
        title: this.i18n.bi('New Platform Feature Live!', 'নতুন ফিচার যুক্ত হয়েছে!'),
        body: this.i18n.bi(
          'Visitor Campaigns & Bangla QR Checkout are now live in your Store Admin panel. Explore them today!',
          'আপনার স্টোর অ্যাডমিনে এখন Visitor Campaigns ও Bangla QR চেকআউট চালু হয়েছে। আজই ব্যবহার করে দেখুন!',
        ),
      });
    } else if (kind === 'maintenance') {
      this.broadcastForm.patchValue({
        title: this.i18n.bi('Scheduled System Upgrade Notice', 'নির্ধারিত সিস্টেম আপগ্রেড নোটিশ'),
        body: this.i18n.bi(
          'Routine server maintenance will run tonight from 2:00 AM to 2:20 AM BST. Storefronts will stay online.',
          'আজ রাত ২:০০ থেকে ২:২০ পর্যন্ত সিস্টেম আপগ্রেড চলবে। আপনার স্টোরফ্রন্ট স্বাভাবিক থাকবে।',
        ),
      });
    } else {
      this.broadcastForm.patchValue({
        title: this.i18n.bi('Subscription Renewal Reminder', 'সাবস্ক্রিপশন নবায়ন রিমাইন্ডার'),
        body: this.i18n.bi(
          'Please verify your active billing cycle under Billing & Packages to ensure uninterrupted store operations.',
          'নিরবচ্ছিন্ন সেবা পেতে অনুগ্রহ করে Billing & Packages থেকে আপনার সাবস্ক্রিপশন মেয়াদ যাচাই করুন।',
        ),
      });
    }
    this.broadcastFormTick.update((n) => n + 1);
  }

  async sendPlatformBroadcast(): Promise<void> {
    if (this.broadcastForm.invalid || this.sendingBroadcast()) return;
    const u = this.fb.currentUser();
    if (!u || !this.fb.isSuperAdmin()) return;

    const v = this.broadcastForm.getRawValue();
    const recipients = this.broadcastRecipientTenants();
    if (recipients.length === 0) return;

    this.sendingBroadcast.set(true);
    try {
      const nowStamp = Date.now();
      const logId = `pb_${nowStamp}`;
      const cleanTitle = v.title.trim().slice(0, 120);
      const cleanBody = v.body.trim().slice(0, 300);
      const pkgName =
        this.store.packages().find((p) => p.id === v.targetPackageId)?.name || v.targetPackageId;
      const storeLabel =
        recipients.length === 1
          ? `Store: ${recipients[0].name}`
          : `${recipients.length} Stores: ${recipients
              .slice(0, 3)
              .map((r) => r.name)
              .join(', ')}${recipients.length > 3 ? '…' : ''}`;
      const targetLabel = (
        v.targetType === 'ALL'
          ? 'All Registered Stores'
          : v.targetType === 'PACKAGE'
            ? `Package: ${pkgName}`
            : storeLabel
      ).slice(0, 120);

      const logPayload: PlatformBroadcastLog = {
        id: logId,
        title: cleanTitle,
        body: cleanBody,
        targetType: v.targetType,
        ...(v.targetType === 'PACKAGE' ? { targetPackageId: v.targetPackageId } : {}),
        ...(v.targetType === 'STORE' && recipients[0] ? { targetTenantId: recipients[0].id } : {}),
        targetLabel,
        recipientsCount: recipients.length,
        createdByUid: u.uid,
        createdAt: this.fb.serverTime(),
      };

      await this.fb.setDocData('platformBroadcasts', logId, { ...logPayload }, OperationType.CREATE);

      const firestoreRecipients = recipients.filter((t) => t.storageSource !== 'SERVER');
      const serverRecipients = recipients.filter((t) => t.storageSource === 'SERVER');
      let dispatched = 0;

      for (let i = 0; i < firestoreRecipients.length; i++) {
        const t = firestoreRecipients[i];
        if (t.orderSettings?.notificationPrefs?.notifyOnPlatformBroadcast === false) continue;
        const nid = sanitizeId(`pb_${nowStamp}_${i}`);
        const notifPayload: TenantNotification = {
          id: nid,
          tenantId: t.id,
          ownerUid: t.ownerUid,
          staffUids: t.staffUids ?? [t.ownerUid],
          type: 'PLATFORM_BROADCAST',
          title: cleanTitle,
          body: cleanBody,
          isRead: false,
          createdAt: this.fb.serverTime(),
        };
        try {
          await this.fb.setDocData(
            `tenants/${t.id}/notifications`,
            nid,
            { ...notifPayload },
            OperationType.CREATE,
          );
          dispatched++;
        } catch {
          // Skip transient tenant permission mismatch without aborting batch
        }
      }

      if (serverRecipients.length > 0) {
        const idToken = await this.fb.getFirebaseIdToken();
        if (idToken) {
          try {
            const resp = await fetch('/api/v1/super-admin/notifications/dispatch', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                storeIds: serverRecipients.map((s) => s.id),
                title: cleanTitle,
                body: cleanBody,
              }),
            });
            if (resp.ok) {
              const data = (await resp.json()) as { dispatched?: number };
              dispatched += Number(data.dispatched ?? 0);
            }
          } catch {
            // Non-blocking fallback
          }
        }
      }

      this.broadcastForm.patchValue({ title: '', body: '' });
      this.broadcastFormTick.update((n) => n + 1);
      await this.loadPlatformBroadcasts();
      this.toast.show(
        this.i18n.bi('Broadcast sent', 'ব্রডকাস্ট পাঠানো হয়েছে'),
        `${dispatched} ${this.i18n.bi('store(s) notified', 'টি স্টোরকে জানানো হয়েছে')}`,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Broadcast failed', 'ব্রডকাস্ট পাঠানো যায়নি'),
        err instanceof Error ? err.message : 'Unable to send notification',
        'danger',
      );
    } finally {
      this.sendingBroadcast.set(false);
    }
  }
}
