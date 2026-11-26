import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import { FirebaseService } from '../../core/firebase/firebase.service';
import { AdminI18nService } from '../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { PwaInstallButton } from '../../shared/pwa/pwa-install-button';
import { TenantAdminService } from './services/tenant-admin.service';

const CLIENT_VERSION_STORAGE_KEY = 'ecomsentrix_client_admin_version';
const SIDEBAR_COLLAPSE_STORAGE_KEY = 'ecomsentrix_sidebar_collapsed';

interface NavGroup {
  id: string;
  labelKey: string;
  icon: string;
  route?: string;
  highlighted?: boolean;
  children?: { labelKey: string; route: string }[];
}

@Component({
  selector: 'app-store-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule, PwaInstallButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-background text-foreground flex flex-col lg:flex-row pb-20 lg:pb-0">
      <!-- DESKTOP LEFT SIDEBAR (DropX Collapsible 256px <-> 72px rail) -->
      <aside
        [class]="
          (sidebarCollapsed() ? 'lg:w-[72px]' : 'lg:w-[256px]') +
          ' hidden lg:flex lg:shrink-0 lg:flex-col lg:justify-between border-r border-border bg-card sticky top-0 h-screen transition-[width] duration-200'
        "
      >
        <div class="flex flex-col min-h-0 flex-1">
          <!-- Brand Container + Collapse Toggle -->
          <div
            [class]="
              (sidebarCollapsed() ? 'justify-center px-2' : 'justify-between px-4') +
              ' flex h-[68px] items-center gap-2 border-b border-border shrink-0'
            "
          >
            @if (!sidebarCollapsed()) {
              <a routerLink="/admin/dashboard" class="flex items-center gap-2.5 min-w-0">
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg gradient-primary text-white shadow-sm">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">storefront</mat-icon>
                </span>
                <span class="text-sm font-bold tracking-tight text-foreground truncate">
                  {{ saas.activeTenant()?.name || i18n.t('shell.store_admin') }}
                </span>
              </a>
            }
            <div class="flex items-center gap-1 shrink-0">
              @if (!sidebarCollapsed() && saas.activeTenant(); as t) {
                <a
                  [routerLink]="['/store', t.slug]"
                  [title]="i18n.t('shell.view_store')"
                  class="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
                >
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">open_in_new</mat-icon>
                </a>
              }
              <button
                type="button"
                (click)="toggleSidebarCollapse()"
                [title]="sidebarCollapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
                [attr.aria-label]="sidebarCollapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
                class="rounded-lg border border-border bg-background p-1 text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">
                  {{ sidebarCollapsed() ? 'chevron_right' : 'chevron_left' }}
                </mat-icon>
              </button>
            </div>
          </div>

          <!-- Store Switcher (if merchant owns multiple stores) -->
          @if (!sidebarCollapsed() && saas.myTenants().length > 1) {
            <div class="border-b border-border px-3 py-2.5">
              <select
                [value]="saas.activeTenant()?.id || ''"
                (change)="switchTenant($any($event.target).value)"
                class="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
              >
                @for (t of saas.myTenants(); track t.id) {
                  <option [value]="t.id">{{ t.name }} (/{{ t.slug }})</option>
                }
              </select>
            </div>
          }

          <!-- Accordion Navigation -->
          <nav [class]="(sidebarCollapsed() ? 'px-2' : 'px-3') + ' flex-1 overflow-y-auto py-3.5 space-y-1'">
            @for (group of navGroups; track group.id) {
              @if (group.route) {
                <a
                  [routerLink]="group.route"
                  routerLinkActive
                  #rla="routerLinkActive"
                  [title]="i18n.t(group.labelKey)"
                  [class]="
                    'flex items-center rounded-lg py-2 text-[13px] font-medium transition-colors duration-150 ' +
                    (sidebarCollapsed() ? 'justify-center px-2 ' : 'justify-between gap-2.5 px-3 ') +
                    (rla.isActive
                      ? 'gradient-primary text-white shadow-sm'
                      : group.highlighted
                        ? 'border border-emerald-200 bg-emerald-50/80 text-emerald-950 font-semibold hover:bg-emerald-100/80'
                        : 'text-gray-700 hover:bg-muted hover:text-foreground')
                  "
                >
                  <span class="flex items-center gap-2.5 min-w-0">
                    <mat-icon
                      [class]="
                        '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                        (rla.isActive ? 'text-white' : group.highlighted ? 'text-emerald-700' : 'text-gray-500')
                      "
                    >
                      {{ group.icon }}
                    </mat-icon>
                    @if (!sidebarCollapsed()) {
                      <span class="whitespace-nowrap truncate">{{ i18n.t(group.labelKey) }}</span>
                    }
                  </span>
                  @if (!sidebarCollapsed() && group.highlighted) {
                    <span
                      [class]="
                        'rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ' +
                        (rla.isActive ? 'bg-white/20 text-white' : 'bg-emerald-600 text-white')
                      "
                    >
                      PRO
                    </span>
                  }
                  @if (!sidebarCollapsed() && group.route === '/admin/notifications' && tenantAdmin.unreadNotificationCount() > 0) {
                    <span
                      [class]="
                        'rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ' +
                        (rla.isActive ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary')
                      "
                    >
                      {{ tenantAdmin.unreadNotificationCount() }}
                    </span>
                  }
                </a>
              } @else {
                <div>
                  <button
                    type="button"
                    (click)="handleGroupClick(group.id)"
                    [title]="i18n.t(group.labelKey)"
                    [class]="
                      'flex w-full items-center rounded-lg py-2 text-[13px] font-medium transition-colors duration-150 ' +
                      (sidebarCollapsed() ? 'justify-center px-2 ' : 'justify-between gap-2 px-3 ') +
                      (openGroup() === group.id || isGroupRouteActive(group)
                        ? 'bg-primary/10 text-primary font-semibold'
                        : 'text-gray-700 hover:bg-muted hover:text-foreground')
                    "
                  >
                    <span class="flex items-center gap-2.5 min-w-0">
                      <mat-icon
                        [class]="
                          '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                          (openGroup() === group.id || isGroupRouteActive(group) ? 'text-primary' : 'text-gray-500')
                        "
                      >
                        {{ group.icon }}
                      </mat-icon>
                      @if (!sidebarCollapsed()) {
                        <span class="whitespace-nowrap truncate">{{ i18n.t(group.labelKey) }}</span>
                      }
                    </span>
                    @if (!sidebarCollapsed()) {
                      <mat-icon
                        [class]="
                          '!text-[16px] !w-4 !h-4 shrink-0 ' +
                          (openGroup() === group.id || isGroupRouteActive(group) ? 'text-primary' : 'text-muted-foreground')
                        "
                      >
                        {{ openGroup() === group.id ? 'expand_less' : 'expand_more' }}
                      </mat-icon>
                    }
                  </button>
                  @if (!sidebarCollapsed() && openGroup() === group.id && group.children) {
                    <ul class="mt-1 ml-4 space-y-0.5 border-l border-border pl-3">
                      @for (child of group.children; track child.route) {
                        <li>
                          <a
                            [routerLink]="child.route"
                            routerLinkActive
                            #cRla="routerLinkActive"
                            [routerLinkActiveOptions]="{ exact: true }"
                            [class]="
                              'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ' +
                              (cRla.isActive
                                ? 'text-primary font-semibold bg-primary/10'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground')
                            "
                          >
                            <span class="truncate">{{ i18n.t(child.labelKey) }}</span>
                          </a>
                        </li>
                      }
                    </ul>
                  }
                </div>
              }
            }
          </nav>
        </div>

        <!-- Admin Panel Version & OTA Meta Card -->
        <div [class]="(sidebarCollapsed() ? 'p-2' : 'p-3') + ' border-t border-border'">
          @if (!sidebarCollapsed()) {
            <div class="rounded-xl border border-border bg-background p-3 text-xs">
              <div class="flex items-center justify-between text-foreground font-semibold">
                <span class="flex items-center gap-1.5">
                  <mat-icon class="!text-[15px] !w-4 !h-4 text-primary">info</mat-icon>
                  <span>{{ i18n.t('shell.admin_panel') }}</span>
                </span>
                <span class="font-mono text-[11px] text-muted-foreground">{{ clientVersion() }}</span>
              </div>
              <p class="mt-1 text-[11px] text-muted-foreground">
                {{ saas.platformSettings()?.lastUpdatedLabel || '20 Nov 2026' }}
              </p>
              <div class="mt-2 flex items-center justify-between">
                <span [class]="hasOtaUpdate() ? 'text-[11px] font-semibold text-amber-600' : 'text-[11px] font-medium text-emerald-600'">
                  {{ hasOtaUpdate() ? i18n.t('shell.update_ready') + ' (' + latestAdminVersion() + ')' : i18n.t('shell.up_to_date') }}
                </span>
                <button
                  type="button"
                  (click)="checkOtaUpdate()"
                  class="font-semibold text-[11px] text-primary hover:underline"
                >
                  {{ hasOtaUpdate() ? i18n.t('shell.install') : i18n.t('shell.check_ota') }}
                </button>
              </div>
            </div>
          } @else {
            <button
              type="button"
              (click)="checkOtaUpdate()"
              [title]="i18n.t('shell.admin_panel') + ' ' + clientVersion() + (hasOtaUpdate() ? ' · ' + i18n.t('shell.update_ready') : '')"
              class="flex w-full items-center justify-center rounded-lg border border-border bg-background py-2 text-primary hover:bg-primary/5"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                {{ hasOtaUpdate() ? 'system_update' : 'info' }}
              </mat-icon>
            </button>
          }
        </div>
      </aside>

      <!-- MAIN CONTENT COLUMN -->
      <div class="flex-1 min-w-0 flex flex-col">
        <!-- Global DropX Top Utility Bar (h-[68px]) -->
        <header class="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm px-3.5 sm:px-6">
          <div class="flex h-[68px] items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <!-- Mobile Header Menu Button -->
              <button
                type="button"
                (click)="mobileDrawerOpen.set(true)"
                aria-label="Open menu drawer"
                class="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-primary shrink-0"
              >
                <mat-icon class="!text-[20px] !w-5 !h-5">menu</mat-icon>
              </button>

              <span class="lg:hidden text-sm font-bold text-foreground truncate">
                {{ saas.activeTenant()?.name || i18n.t('shell.store_admin') }}
              </span>
              <span class="hidden lg:inline text-xs text-muted-foreground whitespace-nowrap">
                {{ i18n.t('shell.store_admin') }} <span class="mx-1.5">/</span>
                <span class="font-semibold text-foreground">{{ saas.activeTenant()?.name || i18n.t('shell.no_store') }}</span>
              </span>
            </div>

            <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <!-- Quick Tutorial & Support Controls -->
              <a
                routerLink="/admin/tutorials"
                class="hidden xl:inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/60 px-3 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100/70 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">play_circle</mat-icon>
                <span>{{ i18n.bi('Tutorial', 'টিউটোরিয়াল') }}</span>
              </a>

              <a
                routerLink="/admin/support"
                class="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg gradient-primary px-3.5 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">support_agent</mat-icon>
                <span>{{ i18n.bi('Support', 'সাপোর্ট') }}</span>
              </a>

              <!-- Instant EN / Bangla Switcher -->
              <button
                type="button"
                (click)="i18n.toggleLang()"
                [title]="i18n.bi('Switch to বাংলা', 'Switch to English')"
                class="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 text-primary">translate</mat-icon>
                <span>{{ i18n.lang() === 'EN' ? 'বাং' : 'EN' }}</span>
              </button>

              @if (saas.activeTenant(); as t) {
                <a
                  [routerLink]="['/store', t.slug]"
                  class="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-primary">storefront</mat-icon>
                  <span>{{ i18n.t('shell.view_store') }}</span>
                </a>

                <a
                  routerLink="/admin/settings/all-settings"
                  class="hidden md:inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-900 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4 text-indigo-300">diamond</mat-icon>
                  <span>{{ t.packageName || t.packageId }} · {{ t.subscriptionDaysLeft ?? 14 }}d</span>
                </a>
              }

              <app-pwa-install-button />

              <a
                routerLink="/admin/notifications"
                class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary shrink-0"
                aria-label="Notifications"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">notifications</mat-icon>
                @if (tenantAdmin.unreadNotificationCount() > 0) {
                  <span class="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {{ tenantAdmin.unreadNotificationCount() }}
                  </span>
                }
              </a>

              @if (fb.isSuperAdmin()) {
                <a
                  routerLink="/super-admin"
                  class="hidden sm:inline-flex h-9 items-center gap-1 rounded-lg border border-primary/25 bg-primary/5 px-2.5 text-xs font-semibold text-primary hover:bg-primary/10 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">admin_panel_settings</mat-icon>
                  <span>{{ i18n.t('shell.super') }}</span>
                </a>
              }
            </div>
          </div>
        </header>

        <!-- Auth / Tenant Provisioning Gate -->
        @if (!fb.authReady()) {
          <div class="p-8 space-y-4">
            <div class="h-8 w-56 animate-pulse rounded-lg bg-muted"></div>
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              @for (i of [1, 2, 3, 4]; track i) {
                <div class="h-24 animate-pulse rounded-xl bg-muted"></div>
              }
            </div>
          </div>
        } @else if (!fb.isSignedIn()) {
          <div class="p-6 lg:p-10 max-w-lg">
            <div class="dx-card p-6 sm:p-8 space-y-4">
              <div class="flex h-12 w-12 items-center justify-center rounded-xl gradient-primary text-white">
                <mat-icon class="!text-[24px]">storefront</mat-icon>
              </div>
              <div>
                <h1 class="text-lg font-bold text-foreground">
                  {{ i18n.bi('Sign in to open Store Admin', 'স্টোর অ্যাডমিন খুলতে সাইন ইন করুন') }}
                </h1>
                <p class="mt-1 text-sm text-muted-foreground">
                  {{ i18n.bi('Sign in with your Google merchant account to access your store dashboard, orders, products, and settings.', 'ড্যাশবোর্ড, অর্ডার, পণ্য এবং সেটিংস পরিচালনা করতে আপনার Google মার্চেন্ট অ্যাকাউন্ট দিয়ে সাইন ইন করুন।') }}
                </p>
              </div>
              <div class="flex flex-wrap gap-3">
                <button
                  type="button"
                  (click)="signIn()"
                  class="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-primary-600"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                  <span>{{ i18n.bi('Sign In with Google', 'Google দিয়ে সাইন ইন') }}</span>
                </button>
                <a
                  routerLink="/signup"
                  class="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <span>{{ i18n.bi('Create a New Store', 'নতুন স্টোর তৈরি করুন') }}</span>
                </a>
              </div>
            </div>
          </div>
        } @else if (!saas.activeTenant()) {
          <div class="p-6 lg:p-10 max-w-lg">
            <div class="dx-card p-6 sm:p-8 space-y-4">
              <div class="flex h-12 w-12 items-center justify-center rounded-xl gradient-primary text-white">
                <mat-icon class="!text-[24px]">add_business</mat-icon>
              </div>
              <div>
                <h1 class="text-lg font-bold text-foreground">
                  {{ i18n.bi('Create your first store', 'আপনার প্রথম স্টোর তৈরি করুন') }}
                </h1>
                <p class="mt-1 text-sm text-muted-foreground">
                  {{ i18n.bi('No store is linked to', 'কোনো স্টোর যুক্ত নেই') }} {{ fb.currentUser()?.email }}.
                </p>
              </div>
              <a
                routerLink="/signup"
                class="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-primary-600"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">rocket_launch</mat-icon>
                <span>{{ i18n.bi('Provision Store Now', 'এখনই স্টোর চালু করুন') }}</span>
              </a>
            </div>
          </div>
        } @else {
          <main class="flex-1 p-4 sm:p-6">
            <router-outlet />
          </main>
        }
      </div>
    </div>

    <!-- MOBILE PWA 5-TAB STICKY BOTTOM BAR (< 1024px) -->
    <nav
      aria-label="Mobile navigation"
      class="fixed bottom-0 left-0 right-0 z-40 w-full grid grid-cols-5 border-t border-border bg-card/95 backdrop-blur-sm shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:hidden"
    >
      <a
        routerLink="/admin/dashboard"
        routerLinkActive
        #mDash="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (mDash.isActive ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">space_dashboard</mat-icon>
        <span>{{ i18n.t('mob.dashboard') }}</span>
      </a>
      <a
        routerLink="/admin/products"
        routerLinkActive
        #mProd="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (mProd.isActive ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">inventory_2</mat-icon>
        <span>{{ i18n.t('mob.product') }}</span>
      </a>
      <a
        routerLink="/admin/orders"
        routerLinkActive
        #mOrd="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (mOrd.isActive ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">reorder</mat-icon>
        <span>{{ i18n.t('mob.orders') }}</span>
      </a>
      <a
        routerLink="/admin/notifications"
        routerLinkActive
        #mNotif="routerLinkActive"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (mNotif.isActive ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">notifications</mat-icon>
        <span>{{ i18n.t('mob.alerts') }}</span>
      </a>
      <button
        type="button"
        (click)="mobileDrawerOpen.set(true)"
        class="flex flex-col items-center justify-center py-2 text-[11px] text-muted-foreground hover:text-primary"
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">menu</mat-icon>
        <span>{{ i18n.t('mob.menu') }}</span>
      </button>
    </nav>

    <!-- MOBILE FULL-SCREEN SLIDE-OUT MENU DRAWER -->
    @if (mobileDrawerOpen()) {
      <div class="fixed inset-0 z-50 flex lg:hidden">
        <button
          type="button"
          aria-label="Close mobile menu"
          (click)="mobileDrawerOpen.set(false)"
          class="fixed inset-0 bg-black/45"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          class="relative z-10 h-full w-80 max-w-[85vw] bg-card p-4 overflow-y-auto flex flex-col justify-between shadow-xl"
        >
          <div>
            <div class="flex items-center justify-between border-b border-border pb-3">
              <div class="flex items-center gap-2">
                <span class="flex h-7 w-7 items-center justify-center rounded-lg gradient-primary text-white">
                  <mat-icon class="!text-[16px] !w-4 !h-4">storefront</mat-icon>
                </span>
                <span class="text-sm font-bold text-foreground">{{ saas.activeTenant()?.name || i18n.t('shell.store_admin') }}</span>
              </div>
              <button
                type="button"
                (click)="mobileDrawerOpen.set(false)"
                class="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            @if (saas.myTenants().length > 1) {
              <div class="mt-3 pb-2 border-b border-border">
                <select
                  [value]="saas.activeTenant()?.id || ''"
                  (change)="switchTenant($any($event.target).value)"
                  class="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs font-medium text-foreground"
                >
                  @for (t of saas.myTenants(); track t.id) {
                    <option [value]="t.id">{{ t.name }} (/{{ t.slug }})</option>
                  }
                </select>
              </div>
            }

            <nav aria-label="Store Admin Drawer Menu" class="mt-3 space-y-1">
              @for (group of navGroups; track group.id) {
                @if (group.route) {
                  <a
                    [routerLink]="group.route"
                    routerLinkActive
                    #mRla="routerLinkActive"
                    (click)="mobileDrawerOpen.set(false)"
                    [class]="
                      'flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ' +
                      (mRla.isActive
                        ? 'gradient-primary text-white shadow-sm'
                        : group.highlighted
                          ? 'border border-emerald-200 bg-emerald-50/80 text-emerald-950 font-semibold hover:bg-emerald-100/80'
                          : 'text-gray-700 hover:bg-muted hover:text-foreground')
                    "
                  >
                    <span class="flex items-center gap-2.5 min-w-0">
                      <mat-icon
                        [class]="
                          '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                          (mRla.isActive ? 'text-white' : group.highlighted ? 'text-emerald-700' : 'text-gray-500')
                        "
                      >
                        {{ group.icon }}
                      </mat-icon>
                      <span class="truncate">{{ i18n.t(group.labelKey) }}</span>
                    </span>
                    @if (group.highlighted) {
                      <span
                        [class]="
                          'rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ' +
                          (mRla.isActive ? 'bg-white/20 text-white' : 'bg-emerald-600 text-white')
                        "
                      >
                        PRO
                      </span>
                    }
                    @if (group.route === '/admin/notifications' && tenantAdmin.unreadNotificationCount() > 0) {
                      <span class="font-mono text-[11px] tabular-nums">{{ tenantAdmin.unreadNotificationCount() }}</span>
                    }
                  </a>
                } @else if (group.children) {
                  <div>
                    <button
                      type="button"
                      (click)="toggleGroup(group.id)"
                      [attr.aria-expanded]="openGroup() === group.id"
                      [class]="
                        'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ' +
                        (openGroup() === group.id || isGroupRouteActive(group)
                          ? 'bg-primary/10 text-primary font-semibold'
                          : 'text-gray-700 hover:bg-muted hover:text-foreground')
                      "
                    >
                      <span class="flex items-center gap-2.5 min-w-0">
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ group.icon }}</mat-icon>
                        <span class="truncate">{{ i18n.t(group.labelKey) }}</span>
                      </span>
                      <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0">
                        {{ openGroup() === group.id ? 'expand_less' : 'expand_more' }}
                      </mat-icon>
                    </button>

                    @if (openGroup() === group.id) {
                      <ul class="mt-1 ml-4 space-y-0.5 border-l border-border pl-3">
                        @for (child of group.children; track child.route) {
                          <li>
                            <a
                              [routerLink]="child.route"
                              routerLinkActive
                              #mChildRla="routerLinkActive"
                              [routerLinkActiveOptions]="{ exact: true }"
                              (click)="mobileDrawerOpen.set(false)"
                              [class]="
                                'flex items-center gap-2 rounded-md px-2.5 py-2 text-xs transition-colors ' +
                                (mChildRla.isActive
                                  ? 'text-primary font-semibold bg-primary/10'
                                  : 'text-muted-foreground hover:bg-muted hover:text-foreground')
                              "
                            >
                              <span class="truncate">{{ i18n.t(child.labelKey) }}</span>
                            </a>
                          </li>
                        }
                      </ul>
                    }
                  </div>
                }
              }
            </nav>
          </div>

          <div class="border-t border-border pt-3 mt-4 space-y-2">
            @if (fb.isSuperAdmin()) {
              <a
                routerLink="/super-admin"
                (click)="mobileDrawerOpen.set(false)"
                class="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">admin_panel_settings</mat-icon>
                <span>{{ i18n.t('sa.title') }}</span>
              </a>
            }
            @if (saas.activeTenant(); as t) {
              <a
                [routerLink]="['/store', t.slug]"
                (click)="mobileDrawerOpen.set(false)"
                class="flex items-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-xs font-semibold text-white"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">storefront</mat-icon>
                <span>{{ i18n.t('shell.visit_store') }}</span>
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

    <!-- OTA UPDATE AVAILABLE DIALOG -->
    @if (otaModalVisible()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <button
          type="button"
          aria-label="Dismiss update available dialog"
          (click)="dismissOtaModal()"
          class="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ota-dialog-title"
          class="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-xl space-y-5"
        >
          <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl gradient-primary text-white">
            <mat-icon class="!text-[24px]">download</mat-icon>
          </div>

          <div>
            <h2 id="ota-dialog-title" class="text-lg font-bold text-foreground">{{ i18n.t('shell.update_available') }}</h2>
            <p class="mt-1 text-xs text-muted-foreground">{{ i18n.t('shell.update_subtitle') }}</p>
          </div>

          <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-border bg-background px-4 py-3 text-left">
            <div>
              <p class="text-[10px] font-semibold text-muted-foreground">{{ i18n.t('shell.current_ver') }}</p>
              <p class="mt-0.5 font-mono text-xs font-bold text-foreground">{{ clientVersion() }}</p>
            </div>
            <mat-icon class="!text-[16px] !w-4 !h-4 text-muted-foreground">arrow_forward</mat-icon>
            <div class="text-right">
              <p class="text-[10px] font-semibold text-muted-foreground">{{ i18n.t('shell.latest_ver') }}</p>
              <p class="mt-0.5 font-mono text-xs font-bold text-primary">{{ latestAdminVersion() }}</p>
            </div>
          </div>

          <div class="space-y-2">
            <button
              type="button"
              (click)="applyOtaUpdate()"
              [disabled]="applyingOta()"
              class="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-primary-600 disabled:opacity-60"
            >
              {{ applyingOta() ? i18n.t('shell.updating') : i18n.t('shell.update_now') }}
            </button>
            <button
              type="button"
              (click)="dismissOtaModal()"
              class="w-full rounded-xl px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {{ i18n.t('shell.not_now') }}
            </button>
          </div>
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
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly sidebarCollapsed = signal(false);
  readonly openGroup = signal<string | null>(null);
  readonly currentUrl = signal<string>('');
  readonly mobileDrawerOpen = signal(false);

  readonly clientVersion = signal<string>('v1.1.0');
  readonly swUpdateReady = signal(false);
  readonly otaDismissed = signal(false);
  readonly otaForcedOpen = signal(false);
  readonly applyingOta = signal(false);

  readonly latestAdminVersion = computed(
    () => this.saas.platformSettings()?.adminVersion || 'v1.1.0',
  );

  readonly hasOtaUpdate = computed(
    () => this.swUpdateReady() || this.latestAdminVersion() !== this.clientVersion(),
  );

  readonly otaModalVisible = computed(
    () => this.otaForcedOpen() || (this.hasOtaUpdate() && !this.otaDismissed()),
  );

  readonly navGroups: NavGroup[] = [
    { id: 'dashboard', labelKey: 'nav.dashboard', icon: 'space_dashboard', route: '/admin/dashboard' },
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
    {
      id: 'landing',
      labelKey: 'nav.landing_offers',
      icon: 'campaign',
      children: [
        { labelKey: 'nav.landing_pages', route: '/admin/landing-pages' },
        { labelKey: 'nav.offers_coupons', route: '/admin/marketing/offers' },
      ],
    },
    { id: 'theme', labelKey: 'nav.theme_studio', icon: 'dashboard_customize', route: '/admin/customization/theme-view' },
    { id: 'fraud_checker_api', labelKey: 'nav.fraud_checker_api', icon: 'verified_user', route: '/admin/fraud-checker-api', highlighted: true },
    { id: 'pixel_isolate', labelKey: 'nav.pixel_isolate', icon: 'ads_click', route: '/admin/pixel-isolate', highlighted: true },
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
    { id: 'settings', labelKey: 'nav.settings_hub', icon: 'settings', route: '/admin/settings/all-settings' },
    { id: 'customers', labelKey: 'nav.customers', icon: 'groups', route: '/admin/customers' },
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
    { id: 'notifications', labelKey: 'nav.notifications', icon: 'notifications', route: '/admin/notifications' },
    {
      id: 'support',
      labelKey: 'nav.support_staff',
      icon: 'support_agent',
      children: [
        { labelKey: 'nav.support_tickets', route: '/admin/support' },
        { labelKey: 'nav.tutorials', route: '/admin/tutorials' },
        { labelKey: 'nav.changelog', route: '/admin/changelog' },
        { labelKey: 'nav.staff_rbac', route: '/admin/staff' },
        { labelKey: 'nav.staff_office', route: '/admin/staff/office-management' },
        { labelKey: 'nav.store_profile', route: '/admin/profile' },
      ],
    },
  ];

  readonly activeStoreName = computed(() => this.saas.activeTenant()?.name ?? 'Store');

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
  }

  private syncGroupWithUrl(url: string): void {
    const clean = url.split('?')[0];
    this.currentUrl.set(clean);
    const matching = this.navGroups.find((g) =>
      g.children?.some((c) => clean === c.route || clean.startsWith(c.route + '/')),
    );
    this.openGroup.set(matching ? matching.id : null);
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

  handleGroupClick(id: string): void {
    if (this.sidebarCollapsed()) {
      this.sidebarCollapsed.set(false);
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, '0');
      }
      this.openGroup.set(id);
      return;
    }
    this.toggleGroup(id);
  }

  toggleGroup(id: string): void {
    this.openGroup.update((cur) => (cur === id ? null : id));
  }

  switchTenant(tenantId: string): void {
    const found = this.saas.myTenants().find((t) => t.id === tenantId);
    if (found) this.saas.selectActiveTenant(found);
  }

  async signIn(): Promise<void> {
    try {
      await this.fb.signInWithGoogle();
    } catch (err) {
      this.toast.show('Sign-in failed', this.fb.formatAuthError(err), 'danger');
    }
  }

  async signOut(): Promise<void> {
    this.mobileDrawerOpen.set(false);
    await this.fb.signOut();
    await this.router.navigateByUrl('/');
  }

  async checkOtaUpdate(): Promise<void> {
    if (this.hasOtaUpdate()) {
      this.otaDismissed.set(false);
      this.otaForcedOpen.set(true);
      return;
    }
    if (this.swUpdate?.isEnabled) {
      try {
        const hasUpdate = await this.swUpdate.checkForUpdate();
        if (hasUpdate) {
          this.swUpdateReady.set(true);
          this.otaDismissed.set(false);
          this.otaForcedOpen.set(true);
          return;
        }
      } catch {
        // Ignore transient offline SW check errors
      }
    }
    this.toast.show(this.i18n.t('shell.up_to_date'), `${this.latestAdminVersion()}`, 'default');
  }

  dismissOtaModal(): void {
    this.otaDismissed.set(true);
    this.otaForcedOpen.set(false);
  }

  async applyOtaUpdate(): Promise<void> {
    this.applyingOta.set(true);
    try {
      const targetVer = this.latestAdminVersion();
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(CLIENT_VERSION_STORAGE_KEY, targetVer);
      }
      this.clientVersion.set(targetVer);
      if (this.swUpdate?.isEnabled && this.swUpdateReady()) {
        await this.swUpdate.activateUpdate();
      }
      this.swUpdateReady.set(false);
      this.otaForcedOpen.set(false);
      this.otaDismissed.set(false);
      if (isPlatformBrowser(this.platformId)) {
        this.doc.location?.reload();
      }
    } finally {
      this.applyingOta.set(false);
    }
  }
}
