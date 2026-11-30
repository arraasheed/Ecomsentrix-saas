import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import { FirebaseService } from '../../core/firebase/firebase.service';
import {
  resolvePackageButtonStyle,
  resolvePackageVisual,
  TenantNotification,
  TenantNotificationType,
} from '../../core/models/saas.models';
import { AdminI18nService } from '../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import {
  playNotificationChime,
  triggerBrowserPushNotification,
} from '../../core/utils/push-sound.util';
import { PwaInstallButton } from '../../shared/pwa/pwa-install-button';
import { BtnBubbles } from '../../shared/ui/btn-bubbles';
import { TenantAdminService } from './services/tenant-admin.service';

const CLIENT_VERSION_STORAGE_KEY = 'ecomsentrix_client_admin_version';
const SIDEBAR_COLLAPSE_STORAGE_KEY = 'ecomsentrix_sidebar_collapsed';
const ADMIN_THEME_STORAGE_KEY = 'ecomsentrix_admin_theme';

interface NavGroup {
  id: string;
  labelKey: string;
  icon: string;
  route?: string;
  highlighted?: boolean;
  children?: { labelKey: string; route: string }[];
}

interface NavSection {
  id: string;
  labelKey: string;
  groups: NavGroup[];
}

@Component({
  selector: 'app-store-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule, DecimalPipe, ReactiveFormsModule, PwaInstallButton, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closePopovers()',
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

      <!-- DESKTOP LEFT SIDEBAR (Lokzon Collapsible Sections + Rail 268px <-> 76px) -->
      <aside
        [style.display]="tenantAdmin.fullscreenCustomizerOpen() ? 'none' : ''"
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
          <!-- Brand Header + Collapse Toggle -->
          <div
            [class]="
              (sidebarCollapsed() ? 'justify-center px-2' : 'justify-between px-4') +
              ' flex h-[68px] items-center gap-1.5 border-b border-slate-200 dark:border-white/10 shrink-0'
            "
          >
            <a
              routerLink="/admin/dashboard"
              [title]="saas.activeTenant()?.name || i18n.t('shell.store_admin')"
              class="flex items-center gap-2.5 min-w-0"
            >
              <span class="gradient-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-xs">
                {{ storeMonogram() }}
              </span>
              @if (!sidebarCollapsed()) {
                <span class="text-sm font-bold tracking-tight text-slate-950 dark:text-white truncate">
                  {{ saas.activeTenant()?.name || i18n.t('shell.store_admin') }}
                </span>
              }
            </a>

            @if (!sidebarCollapsed()) {
              <div class="flex items-center gap-1.5 shrink-0">
                @if (saas.activeTenant(); as t) {
                  <a
                    [routerLink]="['/store', t.slug]"
                    [title]="i18n.t('shell.view_store')"
                    class="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-[#032679] dark:hover:text-amber-300 transition-colors"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">open_in_new</mat-icon>
                  </a>
                }
                <button
                  type="button"
                  (click)="toggleSidebarCollapse()"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  class="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-500 dark:text-neutral-300 hover:border-[#032679]/40 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-[#032679] dark:hover:text-amber-300 transition-all"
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

          <!-- Lokzon Collapsible Section Navigation -->
          <nav [class]="(sidebarCollapsed() ? 'px-2 space-y-1.5' : 'px-3 space-y-3') + ' flex-1 overflow-y-auto py-3.5'">
            @for (section of navSections; track section.id) {
              <div>
                @if (!sidebarCollapsed()) {
                  <button
                    type="button"
                    (click)="toggleSection(section.id)"
                    [attr.aria-expanded]="openSections().has(section.id)"
                    class="flex w-full items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-neutral-500 hover:text-slate-700 dark:hover:text-neutral-300 transition-colors"
                  >
                    <span>{{ i18n.t(section.labelKey) }}</span>
                    <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-400 dark:text-neutral-500">
                      {{ openSections().has(section.id) ? 'expand_more' : 'chevron_right' }}
                    </mat-icon>
                  </button>
                }

                @if (sidebarCollapsed() || openSections().has(section.id)) {
                  <div [class]="sidebarCollapsed() ? 'space-y-1' : 'mt-1 ml-2 border-l border-slate-200/90 dark:border-white/10 pl-2 space-y-1'">
                    @for (group of section.groups; track group.id) {
                      @if (group.route) {
                        <a
                          [routerLink]="isRouteLocked(group.route) ? null : group.route"
                          (click)="onNavAttempt($event, group.route, i18n.t(group.labelKey))"
                          routerLinkActive
                          #rla="routerLinkActive"
                          [title]="i18n.t(group.labelKey)"
                          [class]="
                            'flex items-center text-xs font-medium transition-all cursor-pointer ' +
                            (sidebarCollapsed() ? 'justify-center px-2 py-2 ' : 'w-full justify-between gap-2 px-2.5 py-2 ') +
                            (isRouteLocked(group.route)
                              ? 'menu-nav-radius text-slate-400 dark:text-neutral-500 hover:bg-amber-50/70 dark:hover:bg-amber-500/10 hover:text-amber-900 dark:hover:text-amber-300'
                              : rla.isActive
                                ? 'custom-curved-btn gradient-brand min-h-[38px] text-white shadow-xs'
                                : group.highlighted
                                  ? 'pro-nav-highlight menu-nav-radius border font-semibold ' + (group.id === 'pixel_isolate' ? 'pro-nav-delay' : '')
                                  : 'menu-nav-radius text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white')
                          "
                        >
                          @if (rla.isActive && !isRouteLocked(group.route)) {
                            <app-btn-bubbles />
                          }
                          <span [class]="(rla.isActive && !isRouteLocked(group.route) ? 'btn-content ' : 'relative z-[2] flex items-center ') + 'gap-2.5 min-w-0'">
                            <mat-icon
                              [class]="
                                '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                                (isRouteLocked(group.route)
                                  ? 'text-slate-400 dark:text-neutral-500'
                                  : rla.isActive
                                    ? 'text-white'
                                    : group.highlighted
                                      ? 'pro-nav-gradient-flow'
                                      : 'text-slate-500 dark:text-neutral-400')
                              "
                            >
                              {{ group.icon }}
                            </mat-icon>
                            @if (!sidebarCollapsed()) {
                              <span
                                [class]="
                                  'whitespace-nowrap truncate ' +
                                  (!isRouteLocked(group.route) && !rla.isActive && group.highlighted ? 'pro-nav-gradient-flow' : '')
                                "
                              >
                                {{ i18n.t(group.labelKey) }}
                              </span>
                            }
                          </span>
                          @if (!sidebarCollapsed() && isRouteLocked(group.route)) {
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-amber-600 dark:text-amber-400 shrink-0">lock</mat-icon>
                          } @else if (!sidebarCollapsed() && group.highlighted) {
                            <span
                              [class]="
                                'relative z-[2] rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shrink-0 ' +
                                (rla.isActive ? 'bg-white/20 text-white' : 'bg-[#032679] dark:bg-orange-500/20 dark:text-orange-300 dark:border dark:border-orange-400/30 text-white')
                              "
                            >
                              PRO
                            </span>
                          }
                          @if (!sidebarCollapsed() && !isRouteLocked(group.route) && group.route === '/admin/notifications' && tenantAdmin.unreadNotificationCount() > 0) {
                            <span
                              class="relative z-[2] font-mono text-[11px] font-bold tabular-nums"
                              [class]="rla.isActive ? 'text-white' : 'text-[#f37700] dark:text-orange-400'"
                            >
                              {{ tenantAdmin.unreadNotificationCount() }}
                            </span>
                          }
                        </a>
                      } @else {
                        <div>
                          <button
                            type="button"
                            (click)="handleGroupClick(group)"
                            [title]="i18n.t(group.labelKey)"
                            [class]="
                              'flex w-full items-center text-xs font-medium transition-all ' +
                              (sidebarCollapsed() ? 'justify-center px-2 py-2 ' : 'justify-between gap-2 px-2.5 py-2 ') +
                              (isGroupLocked(group)
                                ? 'menu-nav-radius text-slate-400 dark:text-neutral-500 hover:bg-amber-50/70 dark:hover:bg-amber-500/10 hover:text-amber-900 dark:hover:text-amber-300'
                                : openGroup() === group.id || isGroupRouteActive(group)
                                  ? 'custom-curved-btn menu-group-active min-h-[38px] text-white shadow-xs'
                                  : 'menu-nav-radius text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white')
                            "
                          >
                            @if (!isGroupLocked(group) && (openGroup() === group.id || isGroupRouteActive(group))) {
                              <app-btn-bubbles />
                            }
                            <span [class]="(!isGroupLocked(group) && (openGroup() === group.id || isGroupRouteActive(group)) ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                              <mat-icon
                                [class]="
                                  '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                                  (isGroupLocked(group)
                                    ? 'text-slate-400 dark:text-neutral-500'
                                    : openGroup() === group.id || isGroupRouteActive(group)
                                      ? 'text-white'
                                      : 'text-slate-500 dark:text-neutral-400')
                                "
                              >
                                {{ group.icon }}
                              </mat-icon>
                              @if (!sidebarCollapsed()) {
                                <span class="whitespace-nowrap truncate">{{ i18n.t(group.labelKey) }}</span>
                              }
                            </span>
                            @if (!sidebarCollapsed()) {
                              @if (isGroupLocked(group)) {
                                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-amber-600 dark:text-amber-400 shrink-0">lock</mat-icon>
                              } @else {
                                <mat-icon
                                  [class]="
                                    'relative z-[2] !text-[16px] !w-4 !h-4 shrink-0 ' +
                                    (openGroup() === group.id || isGroupRouteActive(group) ? 'text-white/85' : 'text-slate-400 dark:text-neutral-500')
                                  "
                                >
                                  {{ openGroup() === group.id ? 'expand_less' : 'expand_more' }}
                                </mat-icon>
                              }
                            }
                          </button>
                          @if (!sidebarCollapsed() && !isGroupLocked(group) && openGroup() === group.id && group.children) {
                            <ul class="mt-1 ml-3.5 space-y-0.5 border-l border-slate-200 dark:border-white/10 pl-2.5">
                              @for (child of group.children; track child.route) {
                                <li>
                                  <a
                                    [routerLink]="isRouteLocked(child.route) ? null : child.route"
                                    (click)="onNavAttempt($event, child.route, i18n.t(child.labelKey))"
                                    routerLinkActive
                                    #cRla="routerLinkActive"
                                    [routerLinkActiveOptions]="{ exact: child.route !== '/admin/campaigns' }"
                                    [class]="
                                      'group flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-all duration-200 cursor-pointer ' +
                                      (isRouteLocked(child.route)
                                        ? 'text-slate-400 dark:text-neutral-500 hover:bg-amber-50/70 dark:hover:bg-amber-500/10 hover:text-amber-900 dark:hover:text-amber-300'
                                        : cRla.isActive
                                          ? 'text-[var(--brand-primary,#032679)] dark:text-orange-400 font-semibold bg-blue-50/85 dark:bg-white/10'
                                          : 'text-slate-600 dark:text-neutral-400 hover:bg-blue-50/70 dark:hover:bg-white/[0.06] hover:text-[var(--brand-primary,#032679)] dark:hover:text-white hover:font-semibold')
                                    "
                                  >
                                    <span class="flex items-center gap-2 min-w-0">
                                      <span
                                        [class]="
                                          'h-1.5 w-1.5 rounded-full shrink-0 transition-all duration-200 ' +
                                          (cRla.isActive && !isRouteLocked(child.route)
                                            ? 'bg-[var(--brand-accent,#f37700)] dark:bg-orange-400 scale-110'
                                            : 'bg-slate-300 dark:bg-white/25 group-hover:bg-[var(--brand-accent,#f37700)] group-hover:scale-125')
                                        "
                                      ></span>
                                      <span class="truncate transition-transform duration-200 group-hover:translate-x-0.5">{{ i18n.t(child.labelKey) }}</span>
                                    </span>
                                    @if (isRouteLocked(child.route)) {
                                      <mat-icon class="!text-[13px] !w-3.5 !h-3.5 text-amber-600 dark:text-amber-400 shrink-0">lock</mat-icon>
                                    } @else if (child.route === '/admin/campaigns') {
                                      <span class="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:bg-amber-400/20 dark:text-amber-300 shrink-0">
                                        NEW
                                      </span>
                                    }
                                  </a>
                                </li>
                              }
                            </ul>
                          }
                        </div>
                      }
                    }
                  </div>
                }
              </div>
            }

            <!-- Direct Standalone Utility Links Below Divider (No Submenu) -->
            <div [class]="(sidebarCollapsed() ? 'mt-2 pt-2' : 'mt-3 pt-3') + ' border-t border-slate-200/90 dark:border-white/10 space-y-1'">
              @for (item of directFooterNav; track item.id) {
                <a
                  [routerLink]="isRouteLocked(item.route) ? null : item.route"
                  (click)="onNavAttempt($event, item.route, i18n.bi(item.labelEn, item.labelBn))"
                  routerLinkActive
                  #dRla="routerLinkActive"
                  [title]="i18n.bi(item.labelEn, item.labelBn)"
                  [class]="
                    'flex items-center text-xs font-medium transition-all cursor-pointer ' +
                    (sidebarCollapsed() ? 'justify-center px-2 py-2 ' : 'w-full justify-between gap-2.5 px-2.5 py-2 ') +
                    (isRouteLocked(item.route)
                      ? 'menu-nav-radius text-slate-400 dark:text-neutral-500 hover:bg-amber-50/70 dark:hover:bg-amber-500/10 hover:text-amber-900 dark:hover:text-amber-300'
                      : dRla.isActive
                        ? 'custom-curved-btn gradient-brand min-h-[38px] text-white shadow-xs'
                        : 'menu-nav-radius text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white')
                  "
                >
                  @if (dRla.isActive && !isRouteLocked(item.route)) {
                    <app-btn-bubbles />
                  }
                  <span [class]="(dRla.isActive && !isRouteLocked(item.route) ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                    <mat-icon
                      [class]="
                        '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                        (isRouteLocked(item.route) ? 'text-slate-400 dark:text-neutral-500' : dRla.isActive ? 'text-white' : 'text-slate-600 dark:text-neutral-400')
                      "
                    >
                      {{ item.icon }}
                    </mat-icon>
                    @if (!sidebarCollapsed()) {
                      <span class="whitespace-nowrap truncate">{{ i18n.bi(item.labelEn, item.labelBn) }}</span>
                    }
                  </span>
                  @if (!sidebarCollapsed() && isRouteLocked(item.route)) {
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-amber-600 dark:text-amber-400 shrink-0">lock</mat-icon>
                  }
                </a>
              }
            </div>
          </nav>
        </div>

        <!-- Bottom Store Plan & Admin Panel OTA Card -->
        <div [class]="(sidebarCollapsed() ? 'p-2' : 'px-2.5 py-2') + ' border-t border-slate-200/75 dark:border-white/10 bg-white/50 dark:bg-neutral-950/60'">
          @if (!sidebarCollapsed()) {
            <div class="rounded-2xl border border-orange-200/75 dark:border-white/15 bg-white/75 dark:bg-white/[0.06] backdrop-blur-sm shadow-[0_2px_12px_rgba(234,88,12,0.06)] dark:shadow-none px-2.5 pt-2.5 pb-2 text-xs">
              @if (saas.activeTenant(); as t) {
                <div class="flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-[12.5px] font-bold text-slate-950 dark:text-white leading-tight truncate">{{ t.name }}</p>
                    <p
                      [class]="
                        'mt-0.5 text-[10.5px] font-semibold leading-tight truncate ' +
                        (saas.activeSubscriptionLifecycle().isLocked
                          ? 'text-red-600 dark:text-red-400'
                          : saas.activeSubscriptionLifecycle().inGracePeriod
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[#f37700] dark:text-orange-400')
                      "
                    >
                      @if (saas.activeSubscriptionLifecycle().isLocked) {
                        {{ t.packageName || t.packageId }} · {{ i18n.bi('Expired', 'মেয়াদ শেষ') }}
                      } @else if (saas.activeSubscriptionLifecycle().inGracePeriod) {
                        {{ t.packageName || t.packageId }} · {{ i18n.bi('Grace', 'গ্রেস') }} {{ saas.activeSubscriptionLifecycle().graceDaysLeft }}d
                      } @else {
                        {{ t.packageName || t.packageId }} · {{ saas.activeSubscriptionLifecycle().daysLeft }}d
                      }
                    </p>
                  </div>
                  <a
                    routerLink="/admin/billing"
                    [title]="packageBadge().label + ' · ' + i18n.bi('Billing & Packages', 'বিলিং ও প্যাকেজ')"
                    [class]="
                      'pkg-icon-stage flex h-8 w-8 items-center justify-center rounded-lg border bg-white dark:bg-white/10 dark:border-white/20 dark:text-amber-300 transition-colors shrink-0 ' +
                      packageBadge().accentClass
                    "
                  >
                    <span class="pkg-icon-float">
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">{{ packageBadge().icon }}</mat-icon>
                    </span>
                  </a>
                </div>
                <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-orange-100 dark:bg-white/10">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    [style.background]="activePackageBtnStyle().backgroundCss"
                    [style.width.%]="saas.activeSubscriptionLifecycle().progressPct"
                  ></div>
                </div>
                <div class="my-1.5 border-t border-orange-200/70 dark:border-white/10"></div>
              }

              <!-- Panel Version Row -->
              <div class="flex items-center justify-between gap-2 text-[10.5px]">
                <span class="inline-flex items-center gap-1.5 min-w-0">
                  <span class="h-2 w-2 rounded-full bg-[#242847] dark:bg-orange-400 shrink-0" aria-hidden="true"></span>
                  <span class="font-bold text-[#242847] dark:text-white shrink-0">Panel -</span>
                  <span class="text-slate-500 dark:text-neutral-400 truncate">{{ i18n.t('shell.panel_current_ver') }}</span>
                </span>
                <span class="font-mono font-semibold text-[#242847] dark:text-neutral-200 tabular-nums shrink-0">
                  {{ formattedClientVersion() }}
                </span>
              </div>

              <!-- Borderless Soft Ambient Halo OTA Status & Direct Update Now CTA -->
              @if (hasOtaUpdate()) {
                <div class="mt-1.5 flex justify-center">
                  <div class="ota-update-glow inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-0.5 text-[10.5px] font-semibold text-[#b83b00] dark:text-amber-300">
                    <span>{{ i18n.t('shell.new_update_available') }}</span>
                    <span class="ota-dot-pulse" aria-hidden="true"></span>
                  </div>
                </div>
                <button
                  type="button"
                  (click)="applyOtaUpdate()"
                  [disabled]="applyingOta()"
                  class="mt-1.5 custom-curved-btn gradient-brand w-full min-h-[32px] py-1 text-[11.5px] disabled:opacity-60"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">system_update</mat-icon>
                    <span>{{ applyingOta() ? i18n.t('shell.updating') : i18n.t('shell.update_now') }}</span>
                  </span>
                </button>
              } @else {
                <div class="mt-1.5 flex justify-center">
                  <button
                    type="button"
                    (click)="checkOtaUpdate()"
                    title="Check for OTA updates"
                    class="ota-uptodate-glow inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 transition-all"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-emerald-600 dark:text-emerald-400">verified_user</mat-icon>
                    <span>{{ i18n.t('shell.up_to_date') }}</span>
                  </button>
                </div>
              }
            </div>
          } @else {
            @if (hasOtaUpdate()) {
              <button
                type="button"
                (click)="applyOtaUpdate()"
                [disabled]="applyingOta()"
                [title]="i18n.t('shell.new_update_available') + ' · ' + i18n.t('shell.update_now')"
                class="relative flex w-full items-center justify-center rounded-lg border border-orange-200 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/15 py-2 text-[#b83b00] dark:text-amber-300 hover:bg-orange-100 dark:hover:bg-orange-500/25 disabled:opacity-60"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">system_update</mat-icon>
                <span class="ota-dot-pulse absolute top-1 right-1" aria-hidden="true"></span>
              </button>
            } @else {
              <button
                type="button"
                (click)="checkOtaUpdate()"
                [title]="formattedClientVersion() + ' · ' + i18n.t('shell.up_to_date')"
                class="flex w-full items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/15 py-2 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">check_circle</mat-icon>
              </button>
            }
          }
        </div>
      </aside>

      <!-- MAIN CONTENT COLUMN -->
      <div
        [class]="
          tenantAdmin.fullscreenCustomizerOpen()
            ? 'relative z-[100] flex-1 min-w-0 flex flex-col'
            : 'relative z-10 flex-1 min-w-0 flex flex-col'
        "
      >
        <!-- Frosted Top Utility Bar (Desktop & Mobile Glassmorphism Light + Dark) -->
        <header
          [style.display]="tenantAdmin.fullscreenCustomizerOpen() ? 'none' : ''"
          class="sticky top-0 z-30 flex h-[64px] lg:h-[68px] items-center justify-between gap-2 border-b border-slate-200/75 dark:border-white/5 bg-white/75 dark:bg-neutral-950/80 backdrop-blur-md shadow-[0_1px_12px_rgba(15,23,42,0.03)] dark:shadow-none px-4 sm:px-6 transition-colors duration-200"
        >
          <!-- Left Zone: Desktop Section Title Only | Mobile Crisp Brand Logo + Store Name -->
          <div class="flex items-center gap-2.5 min-w-0">
            <!-- Mobile Store Logo Monogram + Store Name -->
            <a
              routerLink="/admin/dashboard"
              class="lg:hidden flex items-center gap-2.5 min-w-0"
            >
              <span class="gradient-brand flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-[9px] text-xs font-extrabold tracking-tight text-white shadow-xs">
                {{ storeMonogram() }}
              </span>
              <span class="text-sm font-bold tracking-tight text-slate-950 dark:text-white truncate max-w-[140px] sm:max-w-[200px]">
                {{ saas.activeTenant()?.name || i18n.t('shell.store_admin') }}
              </span>
            </a>

            <!-- Desktop Clean Main Section Title Only -->
            <span class="hidden lg:block text-[15px] font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap truncate">
              {{ currentPageTitle() }}
            </span>
          </div>

          <!-- Right Zone: Support, Package Pill (Desktop), Storefront, Language, Theme, Notifications, Profile Dropdown -->
          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <!-- Desktop Support Button -->
            <a
              routerLink="/admin/support"
              class="hidden lg:inline-flex items-center gap-1.5 rounded-xl bg-indigo-50/85 hover:bg-indigo-100/90 border border-indigo-200/80 text-indigo-700 dark:bg-indigo-500/20 dark:border-indigo-400/35 dark:hover:bg-indigo-500/30 dark:text-indigo-200 backdrop-blur-sm px-3.5 h-9 text-xs font-semibold shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 text-indigo-600 dark:text-indigo-300">support_agent</mat-icon>
              <span>{{ i18n.bi('Support', 'সাপোর্ট') }}</span>
            </a>

            <!-- Mobile Support Icon Button -->
            <a
              routerLink="/admin/support"
              [title]="i18n.bi('Support', 'সাপোর্ট')"
              aria-label="Support"
              class="lg:hidden inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-indigo-50/85 hover:bg-indigo-100/90 border border-indigo-200/80 text-indigo-700 dark:bg-indigo-500/20 dark:border-indigo-400/35 dark:text-indigo-200 backdrop-blur-sm shadow-xs transition-all shrink-0"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-indigo-600 dark:text-indigo-300">support_agent</mat-icon>
            </a>

            <!-- Desktop Active Package Banner Button (with Bubbles & Floating Icon -> /admin/billing) -->
            @if (saas.activeTenant(); as t) {
              <a
                routerLink="/admin/billing"
                class="custom-curved-btn pkg-custom-pill hidden lg:inline-flex !min-h-[38px] !py-1 !px-3 text-left whitespace-nowrap shrink-0"
                [style.background]="activePackageBtnStyle().backgroundCss"
                [style.border]="activePackageBtnStyle().borderCss"
                [style.border-radius]="activePackageBtnStyle().borderRadiusCss"
              >
                <app-btn-bubbles [effect]="activePackageBtnStyle().localEffectAttr" />
                <span class="btn-content !gap-2">
                  <span class="flex h-6 w-6 items-center justify-center rounded-md bg-white/15 shrink-0">
                    <span class="pkg-icon-float">
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px] text-white">{{ packageBadge().icon }}</mat-icon>
                    </span>
                  </span>
                  <span class="flex flex-col leading-none">
                    <span class="text-[11px] font-bold text-white leading-tight">{{ t.packageName || t.packageId }} Package</span>
                    <span class="text-[9.5px] font-medium text-white/90 tabular-nums leading-tight">
                      @if (saas.activeSubscriptionLifecycle().isLocked) {
                        {{ i18n.bi('Expired · Renew Now', 'মেয়াদ শেষ · রিনিউ করুন') }}
                      } @else if (saas.activeSubscriptionLifecycle().inGracePeriod) {
                        {{ i18n.bi('Grace', 'গ্রেস') }}: {{ saas.activeSubscriptionLifecycle().graceDaysLeft }} {{ i18n.bi('days left', 'দিন বাকি') }}
                      } @else {
                        {{ saas.activeSubscriptionLifecycle().daysLeft }} {{ i18n.bi('days left', 'দিন বাকি') }}
                      }
                    </span>
                  </span>
                </span>
              </a>

              <!-- Desktop Storefront Icon Button (Mobile lives inside slide-out drawer) -->
              <a
                [routerLink]="['/store', t.slug]"
                [title]="i18n.t('shell.view_store')"
                aria-label="View storefront"
                class="admin-icon-btn hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all shrink-0"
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
              class="admin-icon-btn hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all shrink-0"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">translate</mat-icon>
            </button>

            <!-- Light / Dark Theme Mode Toggle Icon Button (Reference Matched Sun/Moon Glass Pill) -->
            <button
              type="button"
              (click)="toggleDarkMode()"
              [title]="darkMode() ? i18n.bi('Switch to Light Mode', 'লাইট মোড চালু করুন') : i18n.bi('Switch to Dark Mode', 'ডার্ক মোড চালু করুন')"
              aria-label="Toggle color theme"
              class="admin-icon-btn inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all shrink-0"
            >
              <mat-icon
                class="!text-[18px] !w-[18px] !h-[18px]"
                [class.text-amber-300]="darkMode()"
              >
                {{ darkMode() ? 'light_mode' : 'dark_mode' }}
              </mat-icon>
            </button>

            <!-- Notifications Icon Button & Responsive Popover Bar -->
            <div class="relative shrink-0">
              <button
                type="button"
                (click)="toggleNotifPopover()"
                [attr.aria-expanded]="notifPopoverOpen()"
                [title]="i18n.t('nav.notifications')"
                aria-label="Notifications"
                class="admin-icon-btn relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all"
                [class.border-[#032679]]="notifPopoverOpen()"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">notifications_none</mat-icon>
                @if (tenantAdmin.unreadNotificationCount() > 0) {
                  <span class="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--brand-accent,#f37700)] px-1 font-mono text-[9.5px] font-bold text-white tabular-nums shadow-sm">
                    {{ tenantAdmin.unreadNotificationCount() }}
                  </span>
                }
              </button>

              @if (notifPopoverOpen()) {
                <!-- Invisible backdrop to close popover on outside click -->
                <div
                  class="fixed inset-0 z-40"
                  (click)="notifPopoverOpen.set(false)"
                  aria-hidden="true"
                ></div>

                <!-- Responsive Notification Popover Bar (Desktop dropdown + Mobile top-anchored full-width bar) -->
                <div
                  role="dialog"
                  aria-label="Notifications summary"
                  class="fixed inset-x-3 top-16 sm:inset-x-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 z-50 sm:w-[400px] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900/95 backdrop-blur-md shadow-xl dark:shadow-2xl overflow-hidden text-xs"
                >
                  <!-- Popover Header -->
                  <div class="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-white/[0.03]">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#032679]/10 text-[#032679] dark:bg-amber-500/15 dark:text-amber-300">
                        <mat-icon class="!text-[16px] !w-4 !h-4">notifications_active</mat-icon>
                      </span>
                      <div class="min-w-0">
                        <p class="font-bold text-slate-950 dark:text-white truncate">
                          {{ i18n.bi('Unread Notifications', 'নতুন নোটিফিকেশন') }}
                        </p>
                        <p class="text-[10.5px] text-slate-500 dark:text-neutral-400">
                          {{ tenantAdmin.unreadNotificationCount() }} {{ i18n.bi('unread in queue', 'টি অপঠিত রয়েছে') }}
                        </p>
                      </div>
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        (click)="openFullNotificationsInbox()"
                        class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1 text-[10.5px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#032679] hover:text-[#032679] dark:hover:text-amber-300 transition-colors"
                      >
                        {{ i18n.bi('Inbox', 'ইনবক্স') }}
                      </button>
                      <button
                        type="button"
                        (click)="notifPopoverOpen.set(false)"
                        aria-label="Close notifications popover"
                        class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4">close</mat-icon>
                      </button>
                    </div>
                  </div>

                  <!-- Selection & Bulk Actions Toolbar -->
                  @if (popoverUnreadNotifications().length > 0) {
                    <div class="px-4 py-2 border-b border-slate-100 dark:border-white/10 bg-white dark:bg-neutral-900 flex flex-wrap items-center justify-between gap-2">
                      <label class="inline-flex items-center gap-2 cursor-pointer select-none text-[11px] font-semibold text-slate-700 dark:text-neutral-200">
                        <input
                          type="checkbox"
                          [checked]="isAllPopoverSelected()"
                          (change)="toggleSelectAllPopoverNotifs()"
                          class="h-3.5 w-3.5 rounded border-slate-300 accent-[#032679]"
                        />
                        <span>
                          {{ i18n.bi('Select All', 'সব সিলেক্ট') }}
                          @if (selectedPopoverNotifIds().length > 0) {
                            <span class="font-mono text-[10px] text-[#032679] dark:text-amber-300">({{ selectedPopoverNotifIds().length }})</span>
                          }
                        </span>
                      </label>

                      <div class="flex items-center gap-1.5">
                        <button
                          type="button"
                          (click)="markSelectedPopoverNotifsRead()"
                          [disabled]="selectedPopoverNotifIds().length === 0"
                          class="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] px-2 py-1 text-[10.5px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                        >
                          <mat-icon class="!text-[13px] !w-3.5 !h-3.5">done_all</mat-icon>
                          <span>{{ i18n.bi('Mark Read', 'পঠিত') }}</span>
                        </button>
                        <button
                          type="button"
                          (click)="clearSelectedPopoverNotifs()"
                          [disabled]="selectedPopoverNotifIds().length === 0"
                          class="inline-flex items-center gap-1 rounded-md border border-red-200/80 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/10 px-2 py-1 text-[10.5px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-100/80 disabled:opacity-40 transition-colors"
                        >
                          <mat-icon class="!text-[13px] !w-3.5 !h-3.5">delete_sweep</mat-icon>
                          <span>{{ i18n.bi('Clear', 'মুছুন') }}</span>
                        </button>
                      </div>
                    </div>
                  }

                  <!-- Concise Unread Summary List (Top 4 items) -->
                  <div class="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-white/10">
                    @if (popoverUnreadNotifications().length === 0) {
                      <div class="px-5 py-8 text-center">
                        <span class="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-white/5 text-slate-400">
                          <mat-icon class="!text-[20px] !w-5 !h-5">notifications_none</mat-icon>
                        </span>
                        <p class="mt-2 font-bold text-slate-800 dark:text-neutral-200">
                          {{ i18n.bi('All caught up!', 'নতুন কোনো অপঠিত নোটিফিকেশন নেই') }}
                        </p>
                        <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                          {{ i18n.bi('Incoming orders, fraud blocks & platform broadcasts will appear here.', 'নতুন অর্ডার, ফ্রড অ্যালার্ট ও সুপার অ্যাডমিন বার্তা এখানে দেখাবে।') }}
                        </p>
                      </div>
                    } @else {
                      @for (n of popoverUnreadNotifications(); track n.id; let idx = $index) {
                        <div class="px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-slate-50/90 dark:hover:bg-white/[0.04] transition-colors">
                          <input
                            type="checkbox"
                            [checked]="isPopoverNotifSelected(n.id)"
                            (change)="togglePopoverNotifSelection(n.id)"
                            [attr.aria-label]="'Select ' + n.title"
                            class="mt-1.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-[#032679] cursor-pointer"
                          />

                          <button
                            type="button"
                            (click)="openNotificationFromPopover(n)"
                            class="flex items-start gap-2.5 min-w-0 flex-1 text-left group"
                          >
                            <span
                              [class]="
                                'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ' +
                                notifBadgeClass(n.type)
                              "
                            >
                              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">{{ notifTypeIcon(n.type) }}</mat-icon>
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
                                <span>{{ i18n.bi('Read full message', 'বিস্তারিত পড়ুন') }}</span>
                                <mat-icon class="!text-[12px] !w-3 !h-3">arrow_forward</mat-icon>
                              </span>
                            </div>
                          </button>

                          <button
                            type="button"
                            (click)="deleteSinglePopoverNotif($event, n)"
                            [title]="i18n.bi('Remove notification', 'মুছে ফেলুন')"
                            aria-label="Delete notification"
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
                    <span class="text-[10.5px] text-slate-500 dark:text-neutral-400">
                      @if (tenantAdmin.unreadNotificationCount() > popoverUnreadNotifications().length) {
                        +{{ tenantAdmin.unreadNotificationCount() - popoverUnreadNotifications().length }} {{ i18n.bi('more unread in inbox', 'টি আরও ইনবক্সে রয়েছে') }}
                      } @else {
                        {{ i18n.bi('Serial queue view', 'সিরিয়াল ইনবক্স ভিউ') }}
                      }
                    </span>
                    <button
                      type="button"
                      (click)="openFullNotificationsInbox()"
                      class="inline-flex items-center gap-1 rounded-lg bg-[#032679] px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs hover:opacity-95 transition-opacity"
                    >
                      <span>{{ i18n.bi('Open Full Inbox', 'সব নোটিফিকেশন দেখুন') }}</span>
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">open_in_new</mat-icon>
                    </button>
                  </div>
                </div>
              }
            </div>

            <!-- User / Admin Profile Dropdown Trigger & Menu -->
            <div class="relative shrink-0">
              <button
                type="button"
                (click)="toggleProfileMenu()"
                [attr.aria-expanded]="profileMenuOpen()"
                aria-label="Account menu"
                class="admin-icon-btn inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[var(--brand-primary,#032679)] transition-all"
                [class.border-[#032679]]="profileMenuOpen()"
              >
                <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">person_outline</mat-icon>
              </button>

              @if (profileMenuOpen()) {
                <!-- Invisible backdrop to close dropdown on outside click -->
                <div
                  class="fixed inset-0 z-40"
                  (click)="profileMenuOpen.set(false)"
                  aria-hidden="true"
                ></div>

                <div
                  role="menu"
                  class="absolute right-0 top-full mt-2 z-50 w-60 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900/95 dark:backdrop-blur-md shadow-lg dark:shadow-2xl overflow-hidden"
                >
                  <!-- Account Header -->
                  <div class="px-4 py-3 border-b border-slate-100 dark:border-white/10">
                    <p class="text-xs font-bold text-slate-950 dark:text-white truncate">
                      {{ saas.activeTenant()?.name || fb.currentUser()?.displayName || i18n.t('shell.store_admin') }}
                    </p>
                    <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                      {{ fb.currentUser()?.email || '' }}
                    </p>
                  </div>

                  <!-- Navigation Actions -->
                  <div class="py-1.5">
                    <a
                      routerLink="/admin/profile"
                      role="menuitem"
                      (click)="profileMenuOpen.set(false)"
                      class="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-slate-500 dark:text-neutral-400">person_outline</mat-icon>
                      <span>{{ i18n.bi('Profile', 'প্রোফাইল') }}</span>
                    </a>
                    <a
                      routerLink="/admin/billing"
                      role="menuitem"
                      (click)="profileMenuOpen.set(false)"
                      class="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-slate-500 dark:text-neutral-400">receipt_long</mat-icon>
                      <span>{{ i18n.bi('Billing & Packages', 'বিলিং ও প্যাকেজ') }}</span>
                    </a>
                    <a
                      routerLink="/admin/settings/all-settings"
                      role="menuitem"
                      (click)="profileMenuOpen.set(false)"
                      class="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-slate-500 dark:text-neutral-400">store</mat-icon>
                      <span>{{ i18n.bi('Manage Shop', 'ম্যানেজ শপ') }}</span>
                    </a>
                    @if (fb.isSuperAdmin()) {
                      <a
                        routerLink="/super-admin"
                        role="menuitem"
                        (click)="profileMenuOpen.set(false)"
                        class="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-[var(--brand-primary,#032679)] dark:text-orange-400 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">admin_panel_settings</mat-icon>
                        <span>{{ i18n.bi('Super Admin', 'সুপার অ্যাডমিন') }}</span>
                      </a>
                    }
                  </div>

                  <!-- Log out -->
                  <div class="border-t border-slate-100 dark:border-white/10 py-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      (click)="signOut()"
                      class="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">logout</mat-icon>
                      <span>{{ i18n.bi('Log out', 'লগ আউট') }}</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>
        </header>

        <!-- Auth / Tenant Provisioning Gate -->
        @if (!fb.authReady()) {
          <div class="p-8 space-y-4">
            <div class="h-8 w-56 rounded-lg bg-slate-200"></div>
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              @for (i of [1, 2, 3, 4]; track i) {
                <div class="h-24 rounded-xl bg-slate-200"></div>
              }
            </div>
          </div>
        } @else if (!fb.isSignedIn()) {
          <div class="p-6 lg:p-10 max-w-lg">
            <div class="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
              <div class="gradient-brand inline-flex h-11 w-11 items-center justify-center rounded-xl text-white">
                <mat-icon class="!text-[24px]">storefront</mat-icon>
              </div>
              <h1 class="mt-4 text-lg font-bold text-slate-950">
                {{ i18n.bi('Sign in to open Store Admin', 'স্টোর অ্যাডমিন খুলতে সাইন ইন করুন') }}
              </h1>
              <p class="mt-1.5 text-sm text-slate-600">
                {{ i18n.bi('Sign in with your Google merchant account to access your store dashboard, orders, products, and settings.', 'ড্যাশবোর্ড, অর্ডার, পণ্য এবং সেটিংস পরিচালনা করতে আপনার Google মার্চেন্ট অ্যাকাউন্ট দিয়ে সাইন ইন করুন।') }}
              </p>
              <div class="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  (click)="signIn()"
                  class="custom-curved-btn gradient-brand text-xs"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                    <span>{{ i18n.bi('Sign In with Google', 'Google দিয়ে সাইন ইন') }}</span>
                  </span>
                </button>
                <a
                  routerLink="/signup"
                  class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  <span>{{ i18n.bi('Create a New Store', 'নতুন স্টোর তৈরি করুন') }}</span>
                </a>
              </div>
            </div>
          </div>
        } @else if (!fb.currentUser()?.emailVerified) {
          <div class="p-6 lg:p-10 max-w-lg">
            <div class="rounded-2xl border border-amber-200 bg-white p-7 shadow-xs">
              <div class="gradient-brand inline-flex h-11 w-11 items-center justify-center rounded-xl text-white">
                <mat-icon class="!text-[24px]">mark_email_unread</mat-icon>
              </div>
              <h1 class="mt-4 text-lg font-bold text-slate-950">
                {{ i18n.bi('Verify your email to continue', 'এগিয়ে যেতে আপনার ইমেইল ভেরিফাই করুন') }}
              </h1>
              <p class="mt-1 text-sm text-slate-600">
                {{ i18n.bi('Please complete email verification for', 'অনুগ্রহ করে ইমেইল ভেরিফিকেশন সম্পন্ন করুন:') }} {{ fb.currentUser()?.email }}.
              </p>
              <a
                routerLink="/signup"
                class="custom-curved-btn gradient-brand mt-5 text-xs"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">verified</mat-icon>
                  <span>{{ i18n.bi('Complete Verification', 'ভেরিফিকেশন সম্পন্ন করুন') }}</span>
                </span>
              </a>
            </div>
          </div>
        } @else {
          <main class="flex-1 p-4 sm:p-6 space-y-5">
            <!-- Grace Period Warning Banner (Active after package expiry until grace period ends; Storefront & Admin stay live) -->
            @if (!isSubscriptionLocked() && saas.activeTenant() && saas.activeSubscriptionLifecycle().inGracePeriod) {
              <div class="rounded-2xl border border-amber-300/90 dark:border-amber-400/35 bg-amber-50/90 dark:bg-amber-500/12 backdrop-blur-md p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
                <div class="flex items-start gap-3 min-w-0">
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                    <mat-icon class="!text-[20px] !w-5 !h-5">notification_important</mat-icon>
                  </span>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <p class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Subscription Expired — Grace Period Active', 'সাবস্ক্রিপশনের মেয়াদ শেষ — গ্রেস পিরিয়ড চলছে') }}
                      </p>
                      <span class="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-900 dark:text-amber-300 tabular-nums">
                        {{ saas.activeSubscriptionLifecycle().graceDaysLeft }} {{ i18n.bi('Extra Grace Days Left', 'দিন অতিরিক্ত সময় বাকি') }}
                      </span>
                    </div>
                    <p class="mt-0.5 text-xs text-slate-700 dark:text-neutral-300 leading-relaxed">
                      {{ i18n.bi('Your storefront and orders are running normally during this grace period. Please renew from Billing before grace expires to avoid Admin lock.', 'এই গ্রেস পিরিয়ডে আপনার ওয়েবসাইট ও অর্ডার স্বাভাবিকভাবে চালু থাকবে। অ্যাডমিন অ্যাক্সেস লক হওয়ার আগে অনুগ্রহ করে বিলিং থেকে প্যাকেজটি রিনিউ করুন।') }}
                    </p>
                  </div>
                </div>
                <a
                  routerLink="/admin/billing"
                  class="custom-curved-btn gradient-brand shrink-0 text-xs min-h-[40px] px-4 whitespace-nowrap"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">autorenew</mat-icon>
                    <span>{{ i18n.bi('Renew Now', 'এখনই রিনিউ করুন') }}</span>
                  </span>
                </a>
              </div>
            }

            <!-- Locked Mode / Pending Subscription Banner (Overview & Billing remain open while operational menus stay locked) -->
            @if (isSubscriptionLocked()) {
              <div
                [class]="
                  'rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs backdrop-blur-md ' +
                  (hasPendingSubscriptionRequest()
                    ? 'border-blue-200 dark:border-blue-400/30 bg-blue-50/85 dark:bg-blue-500/12 text-slate-900 dark:text-white'
                    : 'border-red-300/90 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/12 text-slate-900 dark:text-white')
                "
              >
                <div class="flex items-start gap-3 min-w-0">
                  <span
                    [class]="
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ' +
                      (hasPendingSubscriptionRequest() ? 'bg-[#032679]' : 'bg-red-600')
                    "
                  >
                    <mat-icon class="!text-[20px] !w-5 !h-5">{{ hasPendingSubscriptionRequest() ? 'hourglass_top' : 'lock' }}</mat-icon>
                  </span>
                  <div class="min-w-0">
                    @if (hasPendingSubscriptionRequest()) {
                      <p class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Subscription Payment Pending Super Admin Verification', 'সাবস্ক্রিপশন পেমেন্ট অ্যাপ্রুভালের অপেক্ষায় আছে') }}
                      </p>
                      <p class="mt-0.5 text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
                        {{ i18n.bi('Overview & Billing are open. Orders, Products, Theme Studio & ERP modules will unlock automatically once Super Admin verifies your TrxID.', 'বেসিক ওভারভিউ ও বিলিং খোলা আছে। সুপার অ্যাডমিন আপনার TrxID যাচাই করলে অর্ডার, পণ্য, থিম স্টুডিও এবং সব গুরুত্বপূর্ণ মডিউল আনলক হয়ে যাবে।') }}
                      </p>
                    } @else if (!saas.activeTenant()) {
                      <p class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Locked Dashboard Mode — Subscription Required', 'লকড ড্যাশবোর্ড মোড — সাবস্ক্রিপশন প্রয়োজন') }}
                      </p>
                      <p class="mt-0.5 text-xs text-slate-700 dark:text-neutral-300 leading-relaxed">
                        @if (saas.freeTrialEnabled()) {
                          {{ i18n.bi('Basic Overview is open. Start your free trial on the Trial package or subscribe to a paid plan to unlock Orders, Products, Theme Studio & ERP.', 'ওভারভিউ খোলা আছে। অর্ডার, পণ্য, থিম স্টুডিও ও অন্যান্য মেনু আনলক করতে ট্রায়াল প্যাকেজ চালু করুন অথবা পেইড প্যাকেজে সাবস্ক্রাইব করুন।') }}
                        } @else {
                          {{ i18n.bi('Free trial is currently unavailable. Basic Overview is open — select a subscription package and pay the subscription fee to unlock all operational modules.', 'বর্তমানে ফ্রি ট্রায়াল চালু নেই। বেসিক ওভারভিউ খোলা আছে — সব গুরুত্বপূর্ণ মেনু আনলক করতে একটি প্যাকেজ বেছে নিয়ে সাবস্ক্রিপশন ফি পরিশোধ করুন।') }}
                        }
                      </p>
                    } @else {
                      <p class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Subscription Fee Due — Admin Access Locked', 'সাবস্ক্রিপশন ফি বকেয়া — অ্যাডমিন অ্যাক্সেস লক করা হয়েছে') }}
                      </p>
                      <p class="mt-0.5 text-xs text-slate-700 dark:text-neutral-300 leading-relaxed">
                        {{ i18n.bi('Your public storefront remains online for customers, while Store Admin operational menus are locked until you renew or upgrade in Billing.', 'কাস্টমারদের জন্য আপনার পাবলিক স্টোরফ্রন্ট চালু আছে, তবে বিলিং থেকে প্যাকেজ রিনিউ বা আপগ্রেড না করা পর্যন্ত স্টোর অ্যাডমিনের মডিউলগুলো লক থাকবে।') }}
                      </p>
                    }
                  </div>
                </div>
                @if (saas.activeTenant()) {
                  <a
                    routerLink="/admin/billing"
                    class="custom-curved-btn gradient-brand shrink-0 text-xs min-h-[40px] px-4 whitespace-nowrap"
                  >
                    <app-btn-bubbles />
                    <span class="btn-content">
                      <mat-icon class="!text-[16px] !w-4 !h-4">receipt_long</mat-icon>
                      <span>
                        {{
                          hasPendingSubscriptionRequest()
                            ? i18n.bi('Open Billing & Status', 'বিলিং ও স্ট্যাটাস দেখুন')
                            : i18n.bi('Renew / Upgrade in Billing', 'বিলিং থেকে রিনিউ করুন')
                        }}
                      </span>
                    </span>
                  </a>
                } @else {
                  <button
                    type="button"
                    (click)="openSubscriptionModal(i18n.bi('Store Modules', 'স্টোর মডিউল'))"
                    class="custom-curved-btn gradient-brand shrink-0 text-xs min-h-[40px] px-4"
                  >
                    <app-btn-bubbles />
                    <span class="btn-content">
                      <mat-icon class="!text-[16px] !w-4 !h-4">{{ saas.freeTrialEnabled() ? 'rocket_launch' : 'workspace_premium' }}</mat-icon>
                      <span>
                        {{
                          hasPendingSubscriptionRequest()
                            ? i18n.bi('View / Submit Payment', 'পেমেন্ট দেখুন / জমা দিন')
                            : i18n.bi('Subscribe & Unlock', 'সাবস্ক্রাইব ও আনলক করুন')
                        }}
                      </span>
                    </span>
                  </button>
                }
              </div>
            }

            <!-- Locked Feature Live Read-Only Preview Banner -->
            @if (previewLockedFeature(); as previewFeat) {
              <div class="rounded-2xl border border-amber-300/90 dark:border-amber-400/30 bg-amber-50/90 dark:bg-amber-500/12 backdrop-blur-md px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div class="flex items-center gap-3 min-w-0">
                  <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                    <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">visibility</mat-icon>
                  </span>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <p class="text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
                        {{ previewFeat.name }} — {{ i18n.bi('Read-Only Preview', 'প্রিভিউ মোড (লক করা)') }}
                      </p>
                      <span class="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                        ৳{{ previewFeat.addonPriceBdt | number }}/mo
                      </span>
                    </div>
                    <p class="mt-0.5 text-[11.5px] text-slate-700 dark:text-neutral-300">
                      {{ i18n.bi('You can inspect this tool interface, but editing and actions stay locked until unlocked.', 'আপনি এই টুলের ইন্টারফেসটি দেখতে পারবেন, তবে আনলক না করা পর্যন্ত কোনো পরিবর্তন বা ব্যবহার করতে পারবেন না।') }}
                    </p>
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <a
                    routerLink="/admin/feature-hub"
                    class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">arrow_back</mat-icon>
                    <span>{{ i18n.bi('Feature Hub', 'ফিচার হাব') }}</span>
                  </a>
                  <a
                    [routerLink]="['/admin/feature-hub']"
                    [queryParams]="{ unlock: previewFeat.key }"
                    class="custom-curved-btn gradient-brand min-h-[36px] px-4 text-xs whitespace-nowrap"
                  >
                    <app-btn-bubbles />
                    <span class="btn-content">
                      <mat-icon class="!text-[15px] !w-4 !h-4">lock_open</mat-icon>
                      <span>{{ i18n.bi('Unlock Now', 'আনলক করুন') }}</span>
                    </span>
                  </a>
                </div>
              </div>
            }

            <div
              [class]="previewLockedFeature() ? 'pointer-events-none select-none opacity-95' : ''"
              [attr.aria-disabled]="previewLockedFeature() ? 'true' : null"
            >
              <router-outlet />
            </div>
          </main>
        }
      </div>
    </div>

    <!-- MOBILE PWA 5-TAB STICKY BOTTOM BAR (< 1024px) -->
    <nav
      aria-label="Mobile navigation"
      class="fixed bottom-0 left-0 right-0 z-40 w-full grid grid-cols-5 border-t border-slate-200/80 dark:border-white/10 bg-white/92 dark:bg-neutral-950/94 backdrop-blur-md shadow-[0_-4px_16px_rgba(15,23,42,0.05)] dark:shadow-[0_-8px_24px_rgba(0,0,0,0.45)] lg:hidden"
    >
      <a
        routerLink="/admin/dashboard"
        routerLinkActive
        #mDash="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] transition-colors ' +
          (mDash.isActive
            ? 'text-[#f37700] dark:text-orange-400 font-bold'
            : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">space_dashboard</mat-icon>
        <span>{{ i18n.t('mob.dashboard') }}</span>
      </a>
      <a
        [routerLink]="isRouteLocked('/admin/products') ? null : '/admin/products'"
        (click)="onNavAttempt($event, '/admin/products', i18n.t('mob.product'))"
        routerLinkActive
        #mProd="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] cursor-pointer transition-colors ' +
          (isRouteLocked('/admin/products')
            ? 'text-slate-400 dark:text-neutral-600'
            : mProd.isActive
              ? 'text-[#f37700] dark:text-orange-400 font-bold'
              : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">{{ isRouteLocked('/admin/products') ? 'lock' : 'inventory_2' }}</mat-icon>
        <span>{{ i18n.t('mob.product') }}</span>
      </a>
      <a
        [routerLink]="isRouteLocked('/admin/orders') ? null : '/admin/orders'"
        (click)="onNavAttempt($event, '/admin/orders', i18n.t('mob.orders'))"
        routerLinkActive
        #mOrd="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] cursor-pointer transition-colors ' +
          (isRouteLocked('/admin/orders')
            ? 'text-slate-400 dark:text-neutral-600'
            : mOrd.isActive || currentUrl().startsWith('/admin/orders')
              ? 'text-[#f37700] dark:text-orange-400 font-bold'
              : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">{{ isRouteLocked('/admin/orders') ? 'lock' : 'shopping_bag' }}</mat-icon>
        <span>{{ i18n.t('mob.orders') }}</span>
      </a>
      <a
        [routerLink]="isRouteLocked('/admin/fraud-checker-api') ? null : '/admin/fraud-checker-api'"
        (click)="onNavAttempt($event, '/admin/fraud-checker-api', i18n.t('mob.shield'))"
        routerLinkActive
        #mShield="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] cursor-pointer transition-colors ' +
          (isRouteLocked('/admin/fraud-checker-api')
            ? 'text-slate-400 dark:text-neutral-600'
            : mShield.isActive || currentUrl().startsWith('/admin/fraud-checker-api') || currentUrl().startsWith('/admin/fraud-shield')
              ? 'text-[#f37700] dark:text-orange-400 font-bold'
              : 'text-slate-500 dark:text-neutral-400 font-medium hover:text-slate-900 dark:hover:text-white')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">{{ isRouteLocked('/admin/fraud-checker-api') ? 'lock' : 'verified_user' }}</mat-icon>
        <span>{{ i18n.t('mob.shield') }}</span>
      </a>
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
        <span>{{ i18n.t('mob.menu') }}</span>
      </button>
    </nav>

    <!-- MOBILE FULL-SCREEN SLIDE-OUT MENU DRAWER -->
    @if (mobileDrawerOpen()) {
      <div class="admin-dark-canvas fixed inset-0 z-50 flex lg:hidden">
        <button
          type="button"
          aria-label="Close mobile menu"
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
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="gradient-brand flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-[9px] text-xs font-extrabold text-white">
                  {{ storeMonogram() }}
                </span>
                <span class="text-sm font-bold text-slate-950 dark:text-white truncate">{{ saas.activeTenant()?.name || i18n.t('shell.store_admin') }}</span>
              </div>
              <button
                type="button"
                (click)="mobileDrawerOpen.set(false)"
                class="rounded-md p-1 text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <nav aria-label="Store Admin Drawer Menu" class="mt-3 space-y-3">
              @for (section of navSections; track section.id) {
                <div>
                  <p class="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {{ i18n.t(section.labelKey) }}
                  </p>
                  <div class="mt-1 space-y-1">
                    @for (group of section.groups; track group.id) {
                      @if (group.route) {
                        <a
                          [routerLink]="isRouteLocked(group.route) ? null : group.route"
                          routerLinkActive
                          #mRla="routerLinkActive"
                          (click)="onMobileNavAttempt($event, group.route, i18n.t(group.labelKey))"
                          [class]="
                            'flex items-center justify-between gap-2.5 text-xs font-medium transition-colors cursor-pointer ' +
                            (isRouteLocked(group.route)
                              ? 'rounded-xl px-3 py-2.5 text-slate-400 hover:bg-amber-50 hover:text-amber-900'
                              : mRla.isActive
                                ? 'custom-curved-btn gradient-brand w-full px-3 py-2.5 min-h-[40px] text-white shadow-xs'
                                : group.highlighted
                                  ? 'pro-nav-highlight rounded-xl border px-3 py-2.5 font-semibold ' + (group.id === 'pixel_isolate' ? 'pro-nav-delay' : '')
                                  : 'rounded-xl px-3 py-2.5 text-slate-700 hover:bg-slate-100 hover:text-slate-950')
                          "
                        >
                          @if (mRla.isActive && !isRouteLocked(group.route)) {
                            <app-btn-bubbles />
                          }
                          <span [class]="(mRla.isActive && !isRouteLocked(group.route) ? 'btn-content ' : 'relative z-[2] flex items-center ') + 'gap-2.5 min-w-0'">
                            <mat-icon
                              [class]="
                                '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                                (isRouteLocked(group.route)
                                  ? 'text-slate-400'
                                  : mRla.isActive
                                    ? 'text-white'
                                    : group.highlighted
                                      ? 'pro-nav-gradient-flow'
                                      : '')
                              "
                            >
                              {{ group.icon }}
                            </mat-icon>
                            <span
                              [class]="
                                'truncate ' +
                                (!isRouteLocked(group.route) && !mRla.isActive && group.highlighted ? 'pro-nav-gradient-flow' : '')
                              "
                            >
                              {{ i18n.t(group.labelKey) }}
                            </span>
                          </span>
                          @if (isRouteLocked(group.route)) {
                            <mat-icon class="!text-[15px] !w-4 !h-4 text-amber-600 shrink-0">lock</mat-icon>
                          } @else if (group.highlighted) {
                            <span
                              [class]="
                                'relative z-[2] rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shrink-0 ' +
                                (mRla.isActive ? 'bg-white/20 text-white' : 'bg-[#032679] text-white')
                              "
                            >
                              PRO
                            </span>
                          }
                          @if (!isRouteLocked(group.route) && group.route === '/admin/notifications' && tenantAdmin.unreadNotificationCount() > 0) {
                            <span class="relative z-[2] font-mono text-[11px] font-bold tabular-nums">{{ tenantAdmin.unreadNotificationCount() }}</span>
                          }
                        </a>
                      } @else if (group.children) {
                        <div>
                          <button
                            type="button"
                            (click)="handleMobileGroupClick(group)"
                            [attr.aria-expanded]="openGroup() === group.id"
                            [class]="
                              'flex w-full items-center justify-between gap-2 text-xs font-medium transition-colors ' +
                              (isGroupLocked(group)
                                ? 'rounded-lg px-3 py-2.5 text-slate-400 hover:bg-amber-50 hover:text-amber-900'
                                : openGroup() === group.id || isGroupRouteActive(group)
                                  ? 'custom-curved-btn menu-group-active px-3 py-2.5 min-h-[40px] text-white'
                                  : 'rounded-lg px-3 py-2.5 text-slate-700 hover:bg-slate-100 hover:text-slate-950')
                            "
                          >
                            @if (!isGroupLocked(group) && (openGroup() === group.id || isGroupRouteActive(group))) {
                              <app-btn-bubbles />
                            }
                            <span [class]="(!isGroupLocked(group) && (openGroup() === group.id || isGroupRouteActive(group)) ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ group.icon }}</mat-icon>
                              <span class="truncate">{{ i18n.t(group.labelKey) }}</span>
                            </span>
                            @if (isGroupLocked(group)) {
                              <mat-icon class="!text-[15px] !w-4 !h-4 text-amber-600 shrink-0">lock</mat-icon>
                            } @else {
                              <mat-icon
                                [class]="
                                  'relative z-[2] !text-[16px] !w-4 !h-4 shrink-0 ' +
                                  (openGroup() === group.id || isGroupRouteActive(group) ? 'text-white/85' : 'text-slate-400')
                                "
                              >
                                {{ openGroup() === group.id ? 'expand_less' : 'expand_more' }}
                              </mat-icon>
                            }
                          </button>

                          @if (!isGroupLocked(group) && openGroup() === group.id) {
                            <ul class="mt-1 ml-4 space-y-0.5 border-l border-slate-200 pl-3">
                              @for (child of group.children; track child.route) {
                                <li>
                                  <a
                                    [routerLink]="isRouteLocked(child.route) ? null : child.route"
                                    routerLinkActive
                                    #mChildRla="routerLinkActive"
                                    [routerLinkActiveOptions]="{ exact: true }"
                                    (click)="onMobileNavAttempt($event, child.route, i18n.t(child.labelKey))"
                                    [class]="
                                      'group flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs transition-all duration-200 cursor-pointer ' +
                                      (isRouteLocked(child.route)
                                        ? 'text-slate-400 hover:bg-amber-50 hover:text-amber-900'
                                        : mChildRla.isActive
                                          ? 'text-[var(--brand-primary,#032679)] font-semibold bg-blue-50/85'
                                          : 'text-slate-600 hover:bg-blue-50/70 hover:text-[var(--brand-primary,#032679)] hover:font-semibold')
                                    "
                                  >
                                    <span class="flex items-center gap-2 min-w-0">
                                      <span
                                        [class]="
                                          'h-1.5 w-1.5 rounded-full shrink-0 transition-all duration-200 ' +
                                          (mChildRla.isActive && !isRouteLocked(child.route)
                                            ? 'bg-[var(--brand-accent,#f37700)] scale-110'
                                            : 'bg-slate-300 group-hover:bg-[var(--brand-accent,#f37700)] group-hover:scale-125')
                                        "
                                      ></span>
                                      <span class="truncate transition-transform duration-200 group-hover:translate-x-0.5">{{ i18n.t(child.labelKey) }}</span>
                                    </span>
                                    @if (isRouteLocked(child.route)) {
                                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-amber-600 shrink-0">lock</mat-icon>
                                    }
                                  </a>
                                </li>
                              }
                            </ul>
                          }
                        </div>
                      }
                    }
                  </div>
                </div>
              }

              <!-- Direct Standalone Settings & Help Links -->
              <div class="mt-3 pt-3 border-t border-slate-200/90 space-y-1">
                @for (item of directFooterNav; track item.id) {
                  <a
                    [routerLink]="isRouteLocked(item.route) ? null : item.route"
                    routerLinkActive
                    #mDirectRla="routerLinkActive"
                    (click)="onMobileNavAttempt($event, item.route, i18n.bi(item.labelEn, item.labelBn))"
                    [class]="
                      'flex items-center justify-between gap-2.5 text-xs font-medium transition-colors cursor-pointer ' +
                      (isRouteLocked(item.route)
                        ? 'rounded-lg px-3 py-2.5 text-slate-400 hover:bg-amber-50 hover:text-amber-900'
                        : mDirectRla.isActive
                          ? 'custom-curved-btn gradient-brand w-full justify-start px-3 py-2.5 min-h-[40px] text-white shadow-xs'
                          : 'rounded-lg px-3 py-2.5 text-slate-700 hover:bg-slate-100 hover:text-slate-950')
                    "
                  >
                    @if (mDirectRla.isActive && !isRouteLocked(item.route)) {
                      <app-btn-bubbles />
                    }
                    <span [class]="(mDirectRla.isActive && !isRouteLocked(item.route) ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ item.icon }}</mat-icon>
                      <span class="truncate">{{ i18n.bi(item.labelEn, item.labelBn) }}</span>
                    </span>
                    @if (isRouteLocked(item.route)) {
                      <mat-icon class="!text-[15px] !w-4 !h-4 text-amber-600 shrink-0">lock</mat-icon>
                    }
                  </a>
                }
              </div>
            </nav>
          </div>

          <div class="border-t border-slate-200 dark:border-white/10 pt-3 mt-4 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center">
                <app-pwa-install-button />
              </div>
              <button
                type="button"
                (click)="i18n.toggleLang()"
                class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 text-[#032679] dark:text-orange-400">translate</mat-icon>
                <span>{{ i18n.lang() === 'EN' ? 'EN → বাংলা' : 'বাংলা → EN' }}</span>
              </button>
            </div>
            @if (fb.isSuperAdmin()) {
              <a
                routerLink="/super-admin"
                (click)="mobileDrawerOpen.set(false)"
                class="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#032679]"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">admin_panel_settings</mat-icon>
                <span>{{ i18n.t('sa.title') }} Super Admin</span>
              </a>
            }
            @if (saas.activeTenant(); as t) {
              <a
                [routerLink]="['/store', t.slug]"
                (click)="mobileDrawerOpen.set(false)"
                class="custom-curved-btn gradient-brand flex w-full justify-start px-3 py-2 min-h-[38px] text-xs"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">storefront</mat-icon>
                  <span>{{ i18n.t('shell.visit_store') }}</span>
                </span>
              </a>
            }
            <button
              type="button"
              (click)="signOut()"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">logout</mat-icon>
              <span>{{ i18n.t('shell.sign_out') }}</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- SUBSCRIPTION REQUIRED MODAL (Shown when clicking locked modules in Locked Mode) -->
    @if (subscriptionModalOpen()) {
      <div class="admin-dark-canvas fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
        <div
          role="dialog"
          aria-modal="true"
          class="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-900/95 dark:backdrop-blur-md p-5 sm:p-6 shadow-xl space-y-4 text-slate-900 dark:text-white"
        >
          <div class="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div class="flex items-start gap-3 min-w-0">
              <span class="gradient-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white">
                <mat-icon class="!text-[20px] !w-5 !h-5">lock</mat-icon>
              </span>
              <div class="min-w-0">
                <h2 class="text-base font-bold text-slate-950">
                  {{ i18n.bi('Subscription Required to Unlock', 'আনলক করতে সাবস্ক্রিপশন প্রয়োজন') }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-600">
                  <strong class="text-slate-900">{{ lockedModuleLabel() }}</strong>
                  {{ i18n.bi('is locked until your store has an active subscription.', '— অ্যাক্টিভ সাবস্ক্রিপশন ছাড়া এই মডিউলটি লক থাকবে।') }}
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="subscriptionModalOpen.set(false)"
              class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <form [formGroup]="subModalForm" (ngSubmit)="submitSubscriptionFromModal()" class="space-y-3.5 text-xs">
            @if (!saas.activeTenant()) {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label class="block">
                  <span class="block font-semibold text-slate-800">{{ i18n.bi('Store / Brand Name', 'স্টোরের নাম') }}</span>
                  <input
                    type="text"
                    formControlName="storeName"
                    (input)="syncModalSlug()"
                    placeholder="e.g. Dhaka Loom"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-950 focus:border-[#032679] focus:bg-white focus:outline-none"
                  />
                </label>
                <label class="block">
                  <span class="block font-semibold text-slate-800">{{ i18n.bi('Store URL Slug', 'স্টোর URL স্লাগ') }}</span>
                  <input
                    type="text"
                    formControlName="slug"
                    placeholder="dhaka-loom"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-950 focus:border-[#032679] focus:bg-white focus:outline-none"
                  />
                </label>
              </div>
            }

            <label class="block">
              <span class="block font-semibold text-slate-800">{{ i18n.bi('Select Subscription Package', 'সাবস্ক্রিপশন প্যাকেজ বেছে নিন') }}</span>
              <select
                formControlName="packageId"
                (change)="onModalPackageChange($any($event.target).value)"
                class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-950 focus:border-[#032679] focus:outline-none"
              >
                @for (pkg of saas.packages(); track pkg.id) {
                  <option [value]="pkg.id">
                    @if (!saas.activeTenant() && saas.isPackageTrialEligible(pkg.id)) {
                      {{ pkg.name }} — Free {{ saas.trialDays() }}-Day Trial
                    } @else {
                      {{ pkg.name }} — ৳{{ pkg.monthlyPriceBdt | number }}/mo · Subscription Fee
                    }
                  </option>
                }
                @if (saas.packages().length === 0) {
                  <option value="starter">Starter Store — ৳499/mo</option>
                }
              </select>
            </label>

            @if (isModalPkgFreeTrial()) {
              <div class="rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5 space-y-1">
                <p class="font-bold text-emerald-900">
                  {{ saas.trialDays() }}-Day Free Trial Eligible · ৳0 Today
                </p>
                <p class="text-[11px] text-emerald-800">
                  Your store will activate immediately with all {{ modalSelectedPkg().name || 'Trial' }} features unlocked.
                </p>
              </div>
            } @else {
              <div class="rounded-xl border border-amber-300 bg-amber-50/75 p-3.5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-amber-950">{{ i18n.bi('Subscription Fee', 'সাবস্ক্রিপশন ফি') }}</span>
                  <span class="font-mono text-sm font-extrabold text-[#032679]">
                    ৳{{ modalSelectedPkg().monthlyPriceBdt | number }}/mo
                  </span>
                </div>
                <div class="rounded-lg border border-amber-200 bg-white px-3 py-2 text-[11px] text-slate-700 space-y-0.5">
                  <p>
                    <strong>bKash:</strong>
                    <span class="ml-1 font-mono font-semibold text-[#032679]">{{ saas.platformSettings()?.manualBkashNumber || '01700-000111' }}</span>
                  </p>
                  <p>
                    <strong>Nagad:</strong>
                    <span class="ml-1 font-mono font-semibold text-[#032679]">{{ saas.platformSettings()?.manualNagadNumber || '01800-000222' }}</span>
                  </p>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label class="block">
                    <span class="block text-[11px] font-semibold text-slate-800">Payment Method</span>
                    <select
                      formControlName="paymentMethod"
                      class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-950"
                    >
                      <option value="BKASH_MANUAL">bKash Manual</option>
                      <option value="NAGAD_MANUAL">Nagad Manual</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                    </select>
                  </label>
                  <label class="block">
                    <span class="block text-[11px] font-semibold text-slate-800">Sender Mobile</span>
                    <input
                      type="tel"
                      formControlName="senderPhone"
                      placeholder="01XXXXXXXXX"
                      class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-950"
                    />
                  </label>
                </div>
                <label class="block">
                  <span class="block text-[11px] font-semibold text-slate-800">Transaction ID (TrxID)</span>
                  <input
                    type="text"
                    formControlName="trxId"
                    placeholder="e.g. BKH9012X44"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs uppercase text-slate-950"
                  />
                </label>
              </div>
            }

            @if (subModalError()) {
              <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{{ subModalError() }}</p>
            }

            <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                (click)="subscriptionModalOpen.set(false)"
                class="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {{ i18n.bi('Back to Overview', 'ওভারভিউতে ফিরে যান') }}
              </button>
              <button
                type="submit"
                [disabled]="subModalBusy()"
                class="custom-curved-btn gradient-brand min-h-[38px] px-4 text-xs disabled:opacity-55"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">{{ isModalPkgFreeTrial() ? 'rocket_launch' : 'payments' }}</mat-icon>
                  <span>
                    @if (subModalBusy()) {
                      {{ i18n.bi('Submitting...', 'জমা হচ্ছে...') }}
                    } @else if (isModalPkgFreeTrial()) {
                      {{ i18n.bi('Start Free Trial', 'ফ্রি ট্রায়াল চালু করুন') }}
                    } @else {
                      {{ i18n.bi('Submit Subscription Payment', 'সাবস্ক্রিপশন পেমেন্ট জমা দিন') }}
                    }
                  </span>
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class StoreAdminShell {
  readonly fb = inject(FirebaseService);
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly sidebarCollapsed = signal(false);
  readonly openGroup = signal<string | null>(null);
  readonly openSections = signal<Set<string>>(new Set(['overview', 'store', 'growth', 'design', 'finance', 'admin']));
  readonly currentUrl = signal<string>('');
  readonly previewFeatureKey = signal<string | null>(null);
  readonly mobileDrawerOpen = signal(false);

  readonly previewLockedFeature = computed(() => {
    const key = this.previewFeatureKey();
    if (!key) return null;
    if (this.saas.hasFeature(key)) return null;
    return this.saas.features().find((f) => f.key === key) ?? null;
  });
  readonly profileMenuOpen = signal(false);
  readonly notifPopoverOpen = signal(false);
  readonly selectedPopoverNotifIds = signal<string[]>([]);
  readonly popoverUnreadNotifications = computed(() =>
    this.tenantAdmin
      .notifications()
      .filter((n) => !n.isRead)
      .slice(0, 4),
  );
  readonly isAllPopoverSelected = computed(() => {
    const visible = this.popoverUnreadNotifications();
    if (visible.length === 0) return false;
    const sel = new Set(this.selectedPopoverNotifIds());
    return visible.every((n) => sel.has(n.id));
  });
  readonly darkMode = signal(false);
  readonly subscriptionModalOpen = signal(false);
  readonly lockedModuleLabel = signal<string>('Store Modules');
  readonly subModalBusy = signal(false);
  readonly subModalError = signal<string | null>(null);
  readonly modalPackageId = signal<string>('starter');

  readonly isSubscriptionLocked = computed(() => {
    if (!this.fb.authReady() || !this.saas.userContextReady()) return false;
    if (!this.fb.isSignedIn() || !this.fb.currentUser()?.emailVerified) return false;
    if (!this.saas.activeTenant()) return true;
    return this.saas.activeSubscriptionLifecycle().isLocked;
  });

  readonly hasPendingSubscriptionRequest = computed(() =>
    this.saas.subscriptionRequests().some((r) => r.status === 'PENDING_REVIEW'),
  );

  readonly modalSelectedPkg = computed(() =>
    this.saas.packages().find((p) => p.id === this.modalPackageId()) ?? this.saas.packages()[0],
  );

  readonly isModalPkgFreeTrial = computed(() =>
    !this.saas.activeTenant() && this.saas.isPackageTrialEligible(this.modalPackageId()),
  );

  readonly subModalForm = this.formBuilder.nonNullable.group({
    storeName: ['', [Validators.maxLength(80)]],
    slug: ['', [Validators.maxLength(64)]],
    packageId: ['starter', [Validators.required]],
    paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER'],
    senderPhone: [''],
    trxId: [''],
  });

  readonly clientVersion = signal<string>('v1.1.0');
  readonly swUpdateReady = signal(false);
  readonly applyingOta = signal(false);

  readonly currentPageTitle = computed(() => {
    const clean = this.currentUrl();
    if (clean === '/admin' || clean === '/admin/dashboard') return this.i18n.bi('Overview', 'ওভারভিউ');
    if (clean.startsWith('/admin/analytics')) return this.i18n.bi('Analytics', 'অ্যানালিটিক্স');
    if (clean.startsWith('/admin/orders/incomplete')) return this.i18n.bi('Incomplete Orders', 'অসম্পূর্ণ অর্ডার');
    if (clean.startsWith('/admin/orders')) return this.i18n.bi('Orders', 'অর্ডার');
    if (clean.startsWith('/admin/fraud-checker-api')) return this.i18n.bi('Fraud Checker API', 'ফ্রড চেকার এপিআই');
    if (clean.startsWith('/admin/fraud-shield')) return this.i18n.bi('Fraud Shield', 'ফ্রড শিল্ড');
    if (clean.startsWith('/admin/pixel-isolate')) return this.i18n.bi('Pixel Isolate', 'পিক্সেল আইসোলেট');
    if (clean.startsWith('/admin/products')) return this.i18n.bi('Products', 'পণ্য');
    if (clean.startsWith('/admin/catalog')) return this.i18n.bi('Categories', 'ক্যাটাগরি');
    if (clean.startsWith('/admin/customers')) return this.i18n.bi('Customers', 'কাস্টমার');
    if (clean.startsWith('/admin/landing-pages')) return this.i18n.bi('Landing Pages', 'ল্যান্ডিং পেজ');
    if (clean.startsWith('/admin/marketing/offers')) return this.i18n.bi('Offers & Coupons', 'অফার ও কুপন');
    if (clean.startsWith('/admin/campaigns/new')) return this.i18n.bi('New Campaign', 'নতুন ক্যাম্পেইন');
    if (clean.startsWith('/admin/campaigns/') && clean.endsWith('/edit')) return this.i18n.bi('Edit Campaign', 'ক্যাম্পেইন এডিট');
    if (clean.startsWith('/admin/campaigns')) return this.i18n.bi('Campaigns', 'ভিজিটর ক্যাম্পেইন');
    if (clean.startsWith('/admin/customization')) return this.i18n.bi('Templates', 'টেম্পলেটস');
    if (clean.startsWith('/admin/content/blogs')) return this.i18n.bi('Blogs', 'ব্লগ');
    if (clean.startsWith('/admin/content/media')) return this.i18n.bi('Media Gallery', 'মিডিয়া গ্যালারি');
    if (clean.startsWith('/admin/content/pages')) return this.i18n.bi('Policy Pages', 'পলিসি পেজ');
    if (clean.startsWith('/admin/content/reviews')) return this.i18n.bi('Reviews', 'রিভিউ');
    if (clean.startsWith('/admin/finance/payment-gateways') || clean.startsWith('/admin/settings/payment-methods')) {
      return this.i18n.bi('Payment Gateways', 'পেমেন্ট গেটওয়ে');
    }
    if (clean.startsWith('/admin/accounts')) return this.i18n.bi('Accounts & Ledger', 'অ্যাকাউন্টস ও লেজার');
    if (clean.startsWith('/admin/reports/asset-valuation')) return this.i18n.bi('Asset Valuation', 'অ্যাসেট ভ্যালুয়েশন');
    if (clean.startsWith('/admin/reports')) return this.i18n.bi('Accounts Report', 'অ্যাকাউন্টস রিপোর্ট');
    if (clean.startsWith('/admin/suppliers/direct-purchase')) return this.i18n.bi('Direct Purchase', 'সরাসরি ক্রয়');
    if (clean.startsWith('/admin/suppliers/purchase-history')) return this.i18n.bi('Purchase History', 'ক্রয় ইতিহাস');
    if (clean.startsWith('/admin/suppliers')) return this.i18n.bi('Suppliers', 'সাপ্লায়ার');
    if (clean.startsWith('/admin/requisitions')) return this.i18n.bi('Requisitions', 'রিকুইজিশন');
    if (clean.startsWith('/admin/stock-adjustment')) return this.i18n.bi('Stock Adjustment', 'স্টক অ্যাডজাস্টমেন্ট');
    if (clean.startsWith('/admin/damage')) return this.i18n.bi('Damage Inventory', 'ড্যামেজ ইনভেন্টরি');
    if (clean.startsWith('/admin/billing')) return this.i18n.bi('Billing & Packages', 'বিলিং ও প্যাকেজ');
    if (clean.startsWith('/admin/notifications')) return this.i18n.bi('Notifications', 'নোটিফিকেশন');
    if (clean.startsWith('/admin/support')) return this.i18n.bi('Help & Support', 'হেল্প ও সাপোর্ট');
    if (clean.startsWith('/admin/staff/office-management')) return this.i18n.bi('Agent Office', 'এজেন্ট অফিস');
    if (clean.startsWith('/admin/staff')) return this.i18n.bi('Staff & RBAC', 'স্টাফ ও রোল');
    if (clean.startsWith('/admin/profile')) return this.i18n.bi('Profile', 'প্রোফাইল');
    if (clean.startsWith('/admin/tutorials')) return this.i18n.bi('Tutorials', 'টিউটোরিয়াল');
    if (clean.startsWith('/admin/changelog')) return this.i18n.bi('Changelog', 'চেঞ্জলগ');
    if (clean.startsWith('/admin/feature-hub')) return this.i18n.bi('Advance Feature Hub', 'অ্যাডভান্স ফিচার হাব');
    if (clean.startsWith('/admin/settings/all-settings')) return this.i18n.bi('Manage Shop', 'ম্যানেজ শপ');
    if (clean.startsWith('/admin/settings')) return this.i18n.bi('Settings', 'সেটিংস');
    return this.i18n.bi('Overview', 'ওভারভিউ');
  });

  readonly latestAdminVersion = computed(
    () => this.saas.platformSettings()?.adminVersion || 'v1.1.0',
  );

  readonly formattedClientVersion = computed(() => {
    const clean = this.clientVersion().replace(/^v/i, '');
    return `V-${clean}`;
  });

  readonly storeMonogram = computed(() => {
    const name = (this.saas.activeTenant()?.name || 'Ecomsentrix').trim();
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  readonly packageBadge = computed<{ icon: string; label: string; accentClass: string }>(() => {
    const pkg = this.saas.activePackage();
    const t = this.saas.activeTenant();
    const visual = resolvePackageVisual(pkg ?? t?.packageId);
    if (visual.themeKey === 'enterprise') {
      return {
        icon: visual.icon,
        label: pkg?.name || 'Enterprise Tier',
        accentClass: 'border-sky-200 text-sky-700 hover:border-sky-500',
      };
    }
    if (visual.themeKey === 'growth') {
      return {
        icon: visual.icon,
        label: pkg?.name || 'Growth Tier',
        accentClass: 'border-purple-200 text-purple-700 hover:border-purple-500',
      };
    }
    return {
      icon: visual.icon,
      label: pkg?.name || 'Starter Tier',
      accentClass: 'border-orange-200/90 text-[#032679] hover:border-[#f37700]',
    };
  });

  readonly activePackageBtnStyle = computed(() =>
    resolvePackageButtonStyle(this.saas.activePackage() ?? this.saas.activeTenant()?.packageId),
  );

  readonly hasOtaUpdate = computed(
    () => this.swUpdateReady() || this.latestAdminVersion() !== this.clientVersion(),
  );

  readonly navSections: NavSection[] = [
    {
      id: 'overview',
      labelKey: 'sec.overview',
      groups: [
        { id: 'dashboard', labelKey: 'nav.dashboard', icon: 'space_dashboard', route: '/admin/dashboard' },
        { id: 'analytics', labelKey: 'nav.analytics', icon: 'insights', route: '/admin/analytics' },
      ],
    },
    {
      id: 'store',
      labelKey: 'sec.store',
      groups: [
        {
          id: 'orders',
          labelKey: 'nav.orders',
          icon: 'shopping_bag',
          children: [
            { labelKey: 'nav.orders_all', route: '/admin/orders' },
            { labelKey: 'nav.orders_incomplete', route: '/admin/orders/incomplete' },
            { labelKey: 'nav.fraud_shield', route: '/admin/fraud-shield' },
          ],
        },
        {
          id: 'catalog',
          labelKey: 'nav.products_catalog',
          icon: 'inventory_2',
          children: [
            { labelKey: 'nav.products_all', route: '/admin/products' },
            { labelKey: 'nav.categories', route: '/admin/catalog' },
          ],
        },
        { id: 'customers', labelKey: 'nav.customers', icon: 'groups', route: '/admin/customers' },
        {
          id: 'landing',
          labelKey: 'nav.landing_offers',
          icon: 'campaign',
          children: [
            { labelKey: 'nav.landing_pages', route: '/admin/landing-pages' },
            { labelKey: 'nav.offers_coupons', route: '/admin/marketing/offers' },
            { labelKey: 'nav.campaigns', route: '/admin/campaigns' },
          ],
        },
      ],
    },
    {
      id: 'growth',
      labelKey: 'sec.growth',
      groups: [
        { id: 'fraud_checker_api', labelKey: 'nav.fraud_checker_api', icon: 'verified_user', route: '/admin/fraud-checker-api', highlighted: true },
        { id: 'pixel_isolate', labelKey: 'nav.pixel_isolate', icon: 'ads_click', route: '/admin/pixel-isolate', highlighted: true },
      ],
    },
    {
      id: 'design',
      labelKey: 'sec.design',
      groups: [
        { id: 'theme', labelKey: 'nav.theme_studio', icon: 'dashboard_customize', route: '/admin/customization/theme-view' },
        {
          id: 'content',
          labelKey: 'nav.content_cms',
          icon: 'article',
          children: [
            { labelKey: 'nav.blogs', route: '/admin/content/blogs' },
            { labelKey: 'nav.media_gallery', route: '/admin/content/media' },
            { labelKey: 'nav.policy_pages', route: '/admin/content/pages' },
            { labelKey: 'nav.reviews', route: '/admin/content/reviews' },
          ],
        },
      ],
    },
    {
      id: 'finance',
      labelKey: 'sec.finance',
      groups: [
        {
          id: 'payment_gateways',
          labelKey: 'nav.payment_gateways',
          icon: 'credit_card',
          route: '/admin/finance/payment-gateways',
        },
        {
          id: 'accounts',
          labelKey: 'nav.accounts_finance',
          icon: 'account_balance',
          children: [
            { labelKey: 'nav.wallets_ledger', route: '/admin/accounts/ledger' },
            { labelKey: 'nav.asset_valuation', route: '/admin/reports/asset-valuation' },
          ],
        },
        {
          id: 'erp',
          labelKey: 'nav.suppliers_erp',
          icon: 'local_shipping',
          children: [
            { labelKey: 'nav.suppliers_all', route: '/admin/suppliers' },
            { labelKey: 'nav.direct_purchase', route: '/admin/suppliers/direct-purchase' },
            { labelKey: 'nav.purchase_history', route: '/admin/suppliers/purchase-history' },
            { labelKey: 'nav.requisitions', route: '/admin/requisitions' },
            { labelKey: 'nav.stock_adjustment', route: '/admin/stock-adjustment' },
            { labelKey: 'nav.damage_inventory', route: '/admin/damage' },
          ],
        },
      ],
    },
    {
      id: 'admin',
      labelKey: 'sec.admin',
      groups: [
        { id: 'billing', labelKey: 'nav.billing', icon: 'receipt_long', route: '/admin/billing' },
        { id: 'notifications', labelKey: 'nav.notifications', icon: 'notifications', route: '/admin/notifications' },
        {
          id: 'support',
          labelKey: 'nav.support_staff',
          icon: 'badge',
          children: [
            { labelKey: 'nav.staff_rbac', route: '/admin/staff' },
            { labelKey: 'nav.staff_office', route: '/admin/staff/office-management' },
            { labelKey: 'nav.store_profile', route: '/admin/profile' },
            { labelKey: 'nav.tutorials', route: '/admin/tutorials' },
            { labelKey: 'nav.changelog', route: '/admin/changelog' },
          ],
        },
      ],
    },
  ];

  readonly directFooterNav: { id: string; labelEn: string; labelBn: string; icon: string; route: string }[] = [
    { id: 'feature_hub', labelEn: 'Advance Feature Hub', labelBn: 'অ্যাডভান্স ফিচার হাব', icon: 'widgets', route: '/admin/feature-hub' },
    { id: 'settings', labelEn: 'Manage Shop', labelBn: 'ম্যানেজ শপ', icon: 'store', route: '/admin/settings/all-settings' },
    { id: 'help_support', labelEn: 'Help & Support', labelBn: 'হেল্প ও সাপোর্ট', icon: 'help_outline', route: '/admin/support' },
  ];

  readonly activeStoreName = computed(() => this.saas.activeTenant()?.name ?? 'Store');
  private prevUnreadNotifCount: number | null = null;
  private prevLatestNotifId: string | null = null;

  constructor() {
    this.syncGroupWithUrl(this.router.url);
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => {
      this.syncGroupWithUrl(e.urlAfterRedirects);
    });

    if (isPlatformBrowser(this.platformId)) {
      const savedCollapse = localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY);
      if (savedCollapse === '1') {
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

      const savedVer = localStorage.getItem(CLIENT_VERSION_STORAGE_KEY);
      if (savedVer) {
        this.clientVersion.set(savedVer);
      }

      if (this.swUpdate?.isEnabled) {
        this.swUpdate.versionUpdates.subscribe((evt) => {
          if (evt.type === 'VERSION_READY') {
            this.swUpdateReady.set(true);
          }
        });
      }
    }

    effect(() => {
      const remoteVer = this.saas.platformSettings()?.adminVersion;
      if (!remoteVer || !isPlatformBrowser(this.platformId)) return;
      const savedVer = localStorage.getItem(CLIENT_VERSION_STORAGE_KEY);
      if (!savedVer) {
        localStorage.setItem(CLIENT_VERSION_STORAGE_KEY, remoteVer);
        this.clientVersion.set(remoteVer);
      }
    });

    // Enforce Locked Mode on direct URL visits to protected routes (only after auth + tenant context hydrate)
    effect(() => {
      if (!this.fb.authReady() || !this.saas.userContextReady() || !this.isSubscriptionLocked()) return;
      const url = this.currentUrl();
      if (url && !this.isRouteOpenWhenLocked(url)) {
        const label = this.currentPageTitle();
        if (this.saas.activeTenant()) {
          void this.router.navigateByUrl('/admin/billing');
        } else {
          this.openSubscriptionModal(label);
          void this.router.navigateByUrl('/admin/dashboard');
        }
      }
    });

    // Auto-close Subscription Unlock Modal whenever the store becomes unlocked
    effect(() => {
      if (!this.isSubscriptionLocked() && this.subscriptionModalOpen()) {
        this.subscriptionModalOpen.set(false);
      }
    });

    // Idempotent Grace Period warning notification in Store Admin Inbox
    effect(() => {
      if (!this.fb.authReady() || !this.fb.isSignedIn() || !this.fb.currentUser()?.emailVerified) return;
      if (!this.saas.activeTenant()) return;
      const lc = this.saas.activeSubscriptionLifecycle();
      if (lc.inGracePeriod && lc.graceDaysLeft > 0) {
        void this.tenantAdmin.ensureGracePeriodNotification(lc.graceDaysLeft, lc.expiresAtIso);
      }
    });

    // Live Store Admin audio chime & optional browser push alert on incoming notifications
    effect(() => {
      if (!isPlatformBrowser(this.platformId) || !this.fb.authReady()) return;
      const tenant = this.saas.activeTenant();
      if (!tenant) {
        this.prevUnreadNotifCount = null;
        this.prevLatestNotifId = null;
        return;
      }
      const list = this.tenantAdmin.notifications();
      const unread = this.tenantAdmin.unreadNotificationCount();
      const newest = list[0];

      if (this.prevUnreadNotifCount === null) {
        this.prevUnreadNotifCount = unread;
        this.prevLatestNotifId = newest?.id ?? null;
        return;
      }

      if (unread > this.prevUnreadNotifCount && newest && newest.id !== this.prevLatestNotifId) {
        const prefs = tenant.orderSettings?.notificationPrefs;
        const typeAllowed =
          (newest.type === 'NEW_ORDER' && prefs?.notifyOnNewOrder !== false) ||
          (newest.type === 'FRAUD_ALERT' && prefs?.notifyOnFraudBlock !== false) ||
          (newest.type === 'INCOMPLETE_LEAD' && prefs?.notifyOnIncompleteLead !== false) ||
          (newest.type === 'LOW_STOCK' && prefs?.notifyOnLowStock !== false) ||
          (newest.type === 'PLATFORM_BROADCAST' && prefs?.notifyOnPlatformBroadcast !== false) ||
          newest.type === 'BILLING_APPROVED' ||
          newest.type === 'PIXEL_SENT' ||
          newest.type === 'SYSTEM';

        if (typeAllowed) {
          if (prefs?.soundAlertEnabled !== false) {
            playNotificationChime();
          }
          if (prefs?.browserPushEnabled) {
            triggerBrowserPushNotification(newest.title, newest.body, newest.id);
          }
        }
        this.prevLatestNotifId = newest.id;
      }
      this.prevUnreadNotifCount = unread;
    });
  }

  closePopovers(): void {
    this.profileMenuOpen.set(false);
    this.notifPopoverOpen.set(false);
    this.subscriptionModalOpen.set(false);
  }

  isRouteOpenWhenLocked(route: string): boolean {
    const clean = (route || '').split('?')[0];
    return (
      clean === '' ||
      clean === '/admin' ||
      clean === '/admin/dashboard' ||
      clean.startsWith('/admin/billing') ||
      clean.startsWith('/admin/support') ||
      clean.startsWith('/admin/profile')
    );
  }

  isRouteLocked(route: string): boolean {
    return this.isSubscriptionLocked() && !this.isRouteOpenWhenLocked(route);
  }

  isGroupLocked(group: NavGroup): boolean {
    if (!this.isSubscriptionLocked()) return false;
    if (group.route) return this.isRouteLocked(group.route);
    if (group.children) return group.children.every((c) => this.isRouteLocked(c.route));
    return false;
  }

  openSubscriptionModal(moduleLabel: string): void {
    this.lockedModuleLabel.set(moduleLabel);
    this.subModalError.set(null);
    const active = this.saas.activeTenant();
    const defaultPkg = active?.packageId || this.saas.trialPackageId();
    this.modalPackageId.set(defaultPkg);
    this.subModalForm.patchValue({
      packageId: defaultPkg,
      senderPhone: this.fb.currentUser()?.phoneNumber || '',
      trxId: '',
    });
    this.subscriptionModalOpen.set(true);
  }

  onNavAttempt(event: Event, route: string, label: string): void {
    if (this.isRouteLocked(route)) {
      event.preventDefault();
      event.stopPropagation();
      this.openSubscriptionModal(label);
    }
  }

  onMobileNavAttempt(event: Event, route: string, label: string): void {
    if (this.isRouteLocked(route)) {
      event.preventDefault();
      event.stopPropagation();
      this.mobileDrawerOpen.set(false);
      this.openSubscriptionModal(label);
      return;
    }
    this.mobileDrawerOpen.set(false);
  }

  onModalPackageChange(pkgId: string): void {
    this.modalPackageId.set(pkgId);
    this.subModalError.set(null);
  }

  syncModalSlug(): void {
    const clean = this.subModalForm.controls.storeName.value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    this.subModalForm.controls.slug.setValue(clean);
  }

  async submitSubscriptionFromModal(): Promise<void> {
    if (this.subModalBusy()) return;
    const v = this.subModalForm.getRawValue();
    const active = this.saas.activeTenant();
    const pkg = this.saas.packages().find((p) => p.id === v.packageId) ?? this.saas.packages()[0];
    const resolvedPkgId = pkg?.id ?? v.packageId ?? 'starter';
    const isTrial = !active && this.saas.isPackageTrialEligible(resolvedPkgId);

    if (!active && v.storeName.trim().length < 2) {
      this.subModalError.set('Please enter your Store / Brand Name (at least 2 characters).');
      return;
    }
    if (!isTrial && v.trxId.trim().length < 4) {
      this.subModalError.set(
        `Please enter your bKash/Nagad/Bank Transaction ID (min 4 characters) for ৳${pkg?.monthlyPriceBdt ?? 0}/mo.`,
      );
      return;
    }

    this.subModalBusy.set(true);
    this.subModalError.set(null);
    try {
      if (!active) {
        await this.saas.createStore({
          storeName: v.storeName.trim(),
          slugInput: v.slug.trim() || v.storeName.trim(),
          packageId: resolvedPkgId,
          ownerPhone: v.senderPhone.trim() || this.fb.currentUser()?.phoneNumber || '01700000000',
          seedSampleCatalog: true,
          payment: isTrial
            ? undefined
            : {
                paymentMethod: v.paymentMethod,
                senderPhone: v.senderPhone.trim(),
                trxId: v.trxId.trim(),
              },
        });
        this.subscriptionModalOpen.set(false);
        this.toast.show(
          isTrial ? 'Free Trial Activated!' : 'Subscription Payment Submitted',
          isTrial
            ? 'All store modules are now unlocked.'
            : 'Super Admin will verify your TrxID and unlock your store shortly.',
          isTrial ? 'success' : 'default',
        );
      } else {
        await this.saas.submitSubscriptionRequest({
          tenant: active,
          requestType: 'PACKAGE_UPGRADE',
          targetKey: resolvedPkgId,
          targetLabel: pkg?.name ?? resolvedPkgId,
          amountBdt: pkg?.monthlyPriceBdt ?? 0,
          paymentMethod: v.paymentMethod,
          trxId: v.trxId.trim(),
          senderPhone: v.senderPhone.trim(),
        });
        this.subscriptionModalOpen.set(false);
        this.toast.show(
          'Subscription Payment Submitted',
          'Your TrxID is in the Super Admin Billing Queue for verification.',
          'default',
        );
      }
    } catch (err) {
      this.subModalError.set(err instanceof Error ? err.message : 'Unable to submit subscription.');
    } finally {
      this.subModalBusy.set(false);
    }
  }

  private syncGroupWithUrl(url: string): void {
    const [clean, queryString] = url.split('?');
    this.currentUrl.set(clean);
    if (queryString) {
      const params = new URLSearchParams(queryString);
      const isPreview = params.get('preview') === '1';
      const featKey = params.get('feature');
      this.previewFeatureKey.set(isPreview && featKey ? featKey : null);
    } else {
      this.previewFeatureKey.set(null);
    }
    for (const section of this.navSections) {
      const matchingGroup = section.groups.find(
        (g) =>
          (g.route && (clean === g.route || clean.startsWith(g.route + '/'))) ||
          g.children?.some((c) => clean === c.route || clean.startsWith(c.route + '/')),
      );
      if (matchingGroup) {
        this.openSections.update((set) => {
          const next = new Set(set);
          next.add(section.id);
          return next;
        });
        this.openGroup.set(matchingGroup.children ? matchingGroup.id : null);
        return;
      }
    }
    this.openGroup.set(null);
  }

  toggleSection(sectionId: string): void {
    this.openSections.update((set) => {
      const next = new Set(set);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }

  isGroupRouteActive(group: NavGroup): boolean {
    const clean = this.currentUrl();
    return Boolean(group.children?.some((c) => clean === c.route || clean.startsWith(c.route + '/')));
  }

  toggleSidebarCollapse(): void {
    this.sidebarCollapsed.update((prev) => {
      const next = !prev;
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      }
      return next;
    });
  }

  handleGroupClick(group: NavGroup): void {
    if (this.isGroupLocked(group)) {
      this.openSubscriptionModal(this.i18n.t(group.labelKey));
      return;
    }
    if (this.sidebarCollapsed()) {
      this.sidebarCollapsed.set(false);
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, '0');
      }
      this.openGroup.set(group.id);
      return;
    }
    this.toggleGroup(group.id);
  }

  handleMobileGroupClick(group: NavGroup): void {
    if (this.isGroupLocked(group)) {
      this.mobileDrawerOpen.set(false);
      this.openSubscriptionModal(this.i18n.t(group.labelKey));
      return;
    }
    this.toggleGroup(group.id);
  }

  toggleGroup(id: string): void {
    this.openGroup.update((cur) => (cur === id ? null : id));
  }

  async signIn(): Promise<void> {
    try {
      await this.fb.signInWithGoogle();
    } catch (err) {
      this.toast.show('Sign-in failed', this.fb.formatAuthError(err), 'warning');
    }
  }

  toggleProfileMenu(): void {
    this.notifPopoverOpen.set(false);
    this.profileMenuOpen.update((v) => !v);
  }

  toggleNotifPopover(): void {
    this.profileMenuOpen.set(false);
    const next = !this.notifPopoverOpen();
    this.notifPopoverOpen.set(next);
    if (next) {
      const validUnreadIds = new Set(
        this.tenantAdmin
          .notifications()
          .filter((n) => !n.isRead)
          .map((n) => n.id),
      );
      this.selectedPopoverNotifIds.update((ids) => ids.filter((id) => validUnreadIds.has(id)));
    }
  }

  isPopoverNotifSelected(id: string): boolean {
    return this.selectedPopoverNotifIds().includes(id);
  }

  togglePopoverNotifSelection(id: string): void {
    this.selectedPopoverNotifIds.update((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  toggleSelectAllPopoverNotifs(): void {
    const visibleIds = this.popoverUnreadNotifications().map((n) => n.id);
    if (this.isAllPopoverSelected()) {
      const visibleSet = new Set(visibleIds);
      this.selectedPopoverNotifIds.update((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      this.selectedPopoverNotifIds.update((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  async markSelectedPopoverNotifsRead(): Promise<void> {
    const selectedSet = new Set(this.selectedPopoverNotifIds());
    if (selectedSet.size === 0) return;
    const items = this.tenantAdmin.notifications().filter((n) => selectedSet.has(n.id));
    this.selectedPopoverNotifIds.set([]);
    await this.tenantAdmin.markNotificationsRead(items);
  }

  async clearSelectedPopoverNotifs(): Promise<void> {
    const selectedSet = new Set(this.selectedPopoverNotifIds());
    if (selectedSet.size === 0) return;
    const items = this.tenantAdmin.notifications().filter((n) => selectedSet.has(n.id));
    this.selectedPopoverNotifIds.set([]);
    await this.tenantAdmin.deleteNotifications(items);
  }

  async deleteSinglePopoverNotif(event: Event, n: TenantNotification): Promise<void> {
    event.stopPropagation();
    this.selectedPopoverNotifIds.update((prev) => prev.filter((id) => id !== n.id));
    await this.tenantAdmin.deleteNotification(n);
  }

  async openNotificationFromPopover(n: TenantNotification): Promise<void> {
    this.notifPopoverOpen.set(false);
    this.selectedPopoverNotifIds.update((prev) => prev.filter((id) => id !== n.id));
    await this.tenantAdmin.markNotificationRead(n);
    await this.router.navigate(['/admin/notifications'], {
      queryParams: { focus: n.id },
    });
  }

  async openFullNotificationsInbox(): Promise<void> {
    this.notifPopoverOpen.set(false);
    await this.router.navigate(['/admin/notifications']);
  }

  notifTypeIcon(type: TenantNotificationType): string {
    switch (type) {
      case 'NEW_ORDER':
        return 'shopping_bag';
      case 'FRAUD_ALERT':
        return 'gpp_maybe';
      case 'INCOMPLETE_LEAD':
        return 'shopping_cart_checkout';
      case 'LOW_STOCK':
        return 'inventory_2';
      case 'BILLING_APPROVED':
        return 'verified';
      case 'PLATFORM_BROADCAST':
        return 'campaign';
      case 'PIXEL_SENT':
        return 'hub';
      default:
        return 'notifications';
    }
  }

  notifBadgeClass(type: TenantNotificationType): string {
    switch (type) {
      case 'NEW_ORDER':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
      case 'FRAUD_ALERT':
        return 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300';
      case 'LOW_STOCK':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
      case 'PLATFORM_BROADCAST':
        return 'bg-orange-50 text-[#ea580c] dark:bg-orange-500/15 dark:text-orange-300';
      case 'BILLING_APPROVED':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-neutral-200';
    }
  }

  toggleDarkMode(): void {
    const next = !this.darkMode();
    this.darkMode.set(next);
    if (isPlatformBrowser(this.platformId)) {
      this.doc.documentElement.classList.toggle('dark', next);
      localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next ? 'dark' : 'light');
    }
  }

  async signOut(): Promise<void> {
    this.profileMenuOpen.set(false);
    this.mobileDrawerOpen.set(false);
    await this.fb.signOut();
    await this.router.navigateByUrl('/');
  }

  async checkOtaUpdate(): Promise<void> {
    if (this.hasOtaUpdate()) {
      await this.applyOtaUpdate();
      return;
    }
    if (this.swUpdate?.isEnabled) {
      try {
        const hasUpdate = await this.swUpdate.checkForUpdate();
        if (hasUpdate) {
          this.swUpdateReady.set(true);
          return;
        }
      } catch {
        // Ignore transient offline SW check errors
      }
    }
    this.toast.show(this.i18n.t('shell.up_to_date'), this.formattedClientVersion(), 'success');
  }

  async applyOtaUpdate(): Promise<void> {
    this.applyingOta.set(true);
    try {
      const targetVer = this.latestAdminVersion();
      const shouldReloadSw = Boolean(this.swUpdate?.isEnabled && this.swUpdateReady());
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(CLIENT_VERSION_STORAGE_KEY, targetVer);
      }
      this.clientVersion.set(targetVer);
      if (shouldReloadSw && this.swUpdate) {
        await this.swUpdate.activateUpdate();
      }
      this.swUpdateReady.set(false);
      if (shouldReloadSw && isPlatformBrowser(this.platformId)) {
        this.doc.location?.reload();
        return;
      }
      this.toast.show(this.i18n.t('shell.up_to_date'), `V-${targetVer.replace(/^v/i, '')}`, 'success');
    } finally {
      this.applyingOta.set(false);
    }
  }
}
