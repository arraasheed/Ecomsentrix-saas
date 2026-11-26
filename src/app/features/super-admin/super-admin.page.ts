import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { FirebaseService, OperationType } from '../../core/firebase/firebase.service';
import {
  BlockSlot,
  FeatureCategory,
  PlatformFeature,
  SubscriptionPackage,
  SubscriptionRequest,
  SubscriptionStatus,
  SupportTicket,
  Tenant,
  TierLevel,
  resolveEffectiveFeatureKeys,
  sanitizeId,
} from '../../core/models/saas.models';
import { AdminI18nService } from '../../core/services/admin-i18n.service';
import {
  BRAND_COLOR_PRESETS,
  BrandColorPreset,
  DEFAULT_BRAND_ACCENT,
  DEFAULT_BRAND_PRIMARY,
  FontEngineService,
  PRESET_FONTS,
} from '../../core/services/font-engine.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { BtnBubbles } from '../../shared/ui/btn-bubbles';

type SuperTab = 'overview' | 'tenants' | 'packages' | 'themes' | 'billing' | 'settings' | 'support';
type SettingsSubTab = 'brand' | 'fonts' | 'cms';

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
  template: `
    <div class="min-h-screen bg-slate-50 text-slate-950 flex flex-col lg:flex-row pb-20 lg:pb-0">
      <!-- Left Workspace Sidebar (272px Lokzon Collapsible Section Style) -->
      <aside class="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col lg:justify-between border-r border-slate-200 bg-white sticky top-0 h-screen">
        <div class="flex flex-col min-h-0 flex-1">
          <!-- Brand Header -->
          <div class="flex h-[68px] items-center justify-between px-4 border-b border-slate-200 shrink-0">
            <a routerLink="/" class="flex items-center gap-2.5 min-w-0">
              <span class="gradient-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-xs">
                E
              </span>
              <div class="min-w-0">
                <p class="text-sm font-bold tracking-tight text-slate-950 truncate">
                  {{ store.platformSettings()?.brandName || i18n.t('sa.title') }}
                </p>
                <p class="font-mono text-[10px] font-medium uppercase tracking-wider text-slate-500">
                  SUPER ADMIN · ROOT
                </p>
              </div>
            </a>
          </div>

          <!-- Collapsible Section Navigation -->
          <nav aria-label="Super admin navigation" class="flex-1 overflow-y-auto px-3 py-4 space-y-3">
            @for (section of navSections; track section.id) {
              <div>
                <button
                  type="button"
                  (click)="toggleSection(section.id)"
                  [attr.aria-expanded]="openSections().has(section.id)"
                  class="flex w-full items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <span>{{ i18n.bi(section.titleEn, section.titleBn) }}</span>
                  <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-400">
                    {{ openSections().has(section.id) ? 'expand_more' : 'chevron_right' }}
                  </mat-icon>
                </button>

                @if (openSections().has(section.id)) {
                  <div class="mt-1.5 ml-2 border-l border-slate-200/90 pl-2.5 space-y-1">
                    @for (item of section.items; track item.id) {
                      <button
                        type="button"
                        (click)="activeTab.set(item.id)"
                        [class]="
                          'flex w-full items-center justify-between gap-2.5 text-xs font-medium transition-all whitespace-nowrap ' +
                          (activeTab() === item.id
                            ? 'custom-curved-btn gradient-brand px-3 py-2 min-h-[38px] text-white shadow-xs'
                            : 'rounded-xl px-3 py-2 text-slate-600 hover:bg-slate-100 hover:text-slate-950')
                        "
                      >
                        @if (activeTab() === item.id) {
                          <app-btn-bubbles />
                        }
                        <span [class]="(activeTab() === item.id ? 'btn-content ' : 'flex items-center ') + 'gap-2.5 min-w-0'">
                          <mat-icon
                            [class]="
                              '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                              (activeTab() === item.id ? 'text-white' : 'text-slate-500')
                            "
                          >
                            {{ item.icon }}
                          </mat-icon>
                          <span class="truncate">{{ i18n.bi(item.label, item.labelBn) }}</span>
                        </span>
                        @if (item.id === 'billing' && pendingBillingCount() > 0) {
                          <span
                            class="relative z-[2] font-mono text-[11px] font-bold tabular-nums shrink-0"
                            [class]="activeTab() === item.id ? 'text-white' : 'text-[#f37700]'"
                          >
                            {{ pendingBillingCount() }}
                          </span>
                        }
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </nav>
        </div>

        <!-- Bottom Root Workspace Card -->
        <div class="border-t border-slate-200 p-3 space-y-2 bg-slate-50/70">
          <div class="rounded-xl border border-orange-200/80 bg-orange-50/50 p-3">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-950 truncate">
                  {{ fb.isSuperAdmin() ? 'Root Administrator' : 'Admin Gate' }}
                </p>
                <p class="text-[11px] font-medium text-[#f37700] truncate">
                  {{ fb.currentUser()?.email || 'ahmedbijoybd@gmail.com' }}
                </p>
              </div>
              <a
                routerLink="/"
                title="Public Landing Page"
                class="rounded-lg border border-orange-200 bg-white p-1.5 text-slate-600 hover:text-[#032679] shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">open_in_new</mat-icon>
              </a>
            </div>
            <div class="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-orange-100">
              <div class="gradient-brand h-full w-full rounded-full"></div>
            </div>
            <div class="mt-2 flex items-center justify-between text-[11px]">
              <span class="font-mono text-slate-500">{{ store.platformSettings()?.adminVersion || 'v1.1.0' }}</span>
              <a routerLink="/admin/dashboard" class="font-semibold text-[#032679] hover:underline whitespace-nowrap">
                {{ i18n.t('sa.open_store_admin') }}
              </a>
            </div>
          </div>
        </div>
      </aside>

      <!-- Main Viewport -->
      <div class="flex-1 min-w-0 flex flex-col">
        <!-- Frosted Top Header Bar (68px DropX Style) -->
        <header class="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-slate-200 bg-white/90 backdrop-blur-md px-4 sm:px-6">
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              (click)="mobileDrawerOpen.set(true)"
              aria-label="Open super admin drawer"
              class="lg:hidden inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 shrink-0"
            >
              <mat-icon class="!text-[20px] !w-5 !h-5">menu</mat-icon>
            </button>
            <span class="lg:hidden text-sm font-bold text-slate-950 truncate">
              {{ store.platformSettings()?.brandName || i18n.t('sa.title') }}
            </span>
            <div class="hidden lg:flex items-center gap-2 text-xs text-slate-500">
              <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679]">shield</mat-icon>
              <span>{{ i18n.bi('Control Plane', 'কন্ট্রোল প্লেন') }}</span>
              <span>/</span>
              <span class="font-semibold text-slate-950">{{ activeTabLabel() }}</span>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="i18n.toggleLang()"
              [title]="i18n.bi('Switch to বাংলা', 'Switch to English')"
              class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-600">translate</mat-icon>
              <span>{{ i18n.lang() === 'EN' ? 'বাং' : 'EN' }}</span>
            </button>

            <a
              routerLink="/admin/dashboard"
              class="lg:hidden inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">storefront</mat-icon>
              <span>{{ i18n.bi('Store Admin', 'স্টোর অ্যাডমিন') }}</span>
            </a>

            @if (fb.isSuperAdmin()) {
              <button
                type="button"
                (click)="bootstrapCatalog()"
                [disabled]="store.seeding()"
                class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679]">sync</mat-icon>
                <span class="hidden sm:inline">{{ store.seeding() ? i18n.t('sa.syncing') : i18n.t('sa.sync_catalog') }}</span>
              </button>
              <button
                type="button"
                (click)="activeTab.set('settings')"
                title="Platform Settings & Brand Colors"
                class="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">tune</mat-icon>
                <span>{{ i18n.bi('Settings', 'সেটিংস') }}</span>
              </button>
              <button
                type="button"
                (click)="fb.signOut()"
                class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">logout</mat-icon>
                <span class="hidden sm:inline">{{ i18n.t('shell.sign_out') }}</span>
              </button>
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
                Sign in with the verified platform administrator Google account (<span class="font-mono text-xs text-slate-800">ahmedbijoybd&#64;gmail.com</span>) to manage tenants, dynamic features, billing approvals, brand colors, and global platform fonts.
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
          <main class="p-4 sm:p-6 space-y-6 max-w-7xl w-full">
            <!-- OVERVIEW TAB -->
            @if (activeTab() === 'overview') {
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 class="text-xl font-bold tracking-tight text-slate-950">
                    {{ i18n.bi('Platform Overview', 'প্ল্যাটফর্ম ওভারভিউ') }}
                  </h1>
                  <p class="text-xs text-slate-500">
                    {{ i18n.bi('Multi-tenant health, revenue queue, and module catalog status', 'মাল্টি-টেন্যান্ট স্টোর, বিলিং ও মডিউল ক্যাটালগের সার্বিক চিত্র') }}
                  </p>
                </div>
                <button
                  type="button"
                  (click)="activeTab.set('settings')"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">palette</mat-icon>
                  <span>{{ i18n.bi('Theme & Font Settings', 'থিম ও ফন্ট সেটিংস') }}</span>
                </button>
              </div>

              <!-- DropX Gradient KPI Cards -->
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  (click)="activeTab.set('tenants')"
                  class="metric-card gradient-navy text-left text-white shadow-sm"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-start justify-between gap-2 w-full">
                    <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                      <mat-icon class="!text-[20px] !w-5 !h-5 text-white">storefront</mat-icon>
                    </span>
                    <span class="font-mono text-[11px] font-medium text-white/80">TENANTS</span>
                  </div>
                  <div class="relative z-10">
                    <p class="text-xs font-medium text-white/85 leading-tight">Registered Stores</p>
                    <p class="mt-0.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums leading-tight">{{ store.allTenants().length }}</p>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="activeTab.set('billing')"
                  class="metric-card gradient-tangerine text-left text-white shadow-sm"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-start justify-between gap-2 w-full">
                    <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                      <mat-icon class="!text-[20px] !w-5 !h-5 text-white">payments</mat-icon>
                    </span>
                    <span class="font-mono text-[11px] font-medium text-white/80">QUEUE</span>
                  </div>
                  <div class="relative z-10">
                    <p class="text-xs font-medium text-white/85 leading-tight">Pending Billing Review</p>
                    <p class="mt-0.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums leading-tight">{{ pendingBillingCount() }}</p>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="activeTab.set('packages')"
                  class="metric-card gradient-success text-left text-white shadow-sm"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-start justify-between gap-2 w-full">
                    <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                      <mat-icon class="!text-[20px] !w-5 !h-5 text-white">extension</mat-icon>
                    </span>
                    <span class="font-mono text-[11px] font-medium text-white/80">MODULES</span>
                  </div>
                  <div class="relative z-10">
                    <p class="text-xs font-medium text-white/85 leading-tight">Dynamic Features</p>
                    <p class="mt-0.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums leading-tight">{{ store.features().length }}</p>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="activeTab.set('themes')"
                  class="metric-card gradient-purple text-left text-white shadow-sm"
                >
                  <div class="card-bg-circle"></div>
                  <div class="relative z-10 flex items-start justify-between gap-2 w-full">
                    <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                      <mat-icon class="!text-[20px] !w-5 !h-5 text-white">dashboard_customize</mat-icon>
                    </span>
                    <span class="font-mono text-[11px] font-medium text-white/80">PLUG & PLAY</span>
                  </div>
                  <div class="relative z-10">
                    <p class="text-xs font-medium text-white/85 leading-tight">Themes / Section Blocks</p>
                    <p class="mt-0.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums leading-tight">
                      {{ store.themes().length }} / {{ store.blocks().length }}
                    </p>
                  </div>
                </button>
              </div>

              @if (store.packages().length === 0) {
                <div class="rounded-xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
                  <div>
                    <h2 class="text-base font-bold text-slate-950">Bootstrap Initial SaaS Catalog</h2>
                    <p class="mt-1 text-xs text-slate-600">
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

              <div class="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                <div class="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                  <div>
                    <h2 class="text-sm font-bold text-slate-950">Recent Billing & Unlock Requests</h2>
                    <p class="text-[11px] text-slate-500">Latest bKash / Nagad / Auto payment requests awaiting Super Admin approval</p>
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
                            <p class="text-sm font-semibold text-slate-950 truncate">{{ t.name }}</p>
                            <p class="mt-0.5 text-xs text-slate-500 font-mono">
                              /store/{{ t.slug }} · {{ t.packageId }} · {{ t.subscriptionStatus }}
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
                          <span>Display Name</span>
                          <input formControlName="name" placeholder="Pro Scale" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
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
                        <div>
                          <p class="font-semibold text-slate-950">{{ p.name }} <span class="font-mono text-slate-400">({{ p.id }})</span></p>
                          <p class="text-slate-500 font-mono">৳{{ p.monthlyPriceBdt }}/mo · {{ p.featureKeys.length }} features</p>
                        </div>
                        <button type="button" (click)="editPackage(p)" class="font-semibold text-[#032679] hover:text-[#f37700]">Edit</button>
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
                            <td class="text-slate-700">{{ req.requestType }} · {{ req.targetLabel || req.targetKey }}</td>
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

            <!-- UNIFIED SETTINGS TAB (BRAND COLORS, TYPOGRAPHY & FONTS, LANDING CMS & PAYMENTS) -->
            @if (activeTab() === 'settings') {
              <div class="space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 class="text-xl font-bold tracking-tight text-slate-950">
                      {{ i18n.bi('Global Platform Settings', 'গ্লোবাল প্ল্যাটফর্ম সেটিংস') }}
                    </h1>
                    <p class="text-xs text-slate-500">
                      {{ i18n.bi('Configure official brand gradient colors, crisp EN/BN UI fonts, Landing CMS, manual payment channels, and OTA version.', 'ব্র্যান্ডের কালার, ইংলিশ ও বাংলা ফন্ট, ল্যান্ডিং সিএমএস ও পেমেন্ট নম্বর কনফিগার করুন।') }}
                    </p>
                  </div>
                </div>

                <!-- Clean Underline Sub-Tabs -->
                <div class="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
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
                    (click)="settingsSubTab.set('cms')"
                    [class]="
                      'pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ' +
                      (settingsSubTab() === 'cms'
                        ? 'border-[#032679] text-[#032679]'
                        : 'border-transparent text-slate-500 hover:text-slate-900')
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">web</mat-icon>
                    <span>{{ i18n.bi('Landing CMS & Payments', 'ল্যান্ডিং সিএমএস ও পেমেন্ট') }}</span>
                  </button>
                </div>

                <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <!-- Main Unified Form Column -->
                  <div class="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                    <form [formGroup]="cmsForm" (ngSubmit)="saveCms()" class="space-y-5 text-xs">
                      @if (settingsSubTab() === 'brand') {
                        <div class="space-y-5">
                          <div>
                            <h2 class="text-sm font-bold text-slate-950">Brand Identity Colors & Gradient</h2>
                            <p class="mt-0.5 text-slate-500">
                              Controls the global sidebar active accents, primary action gradients, and brand highlights across Super Admin and Store Admin.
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
                          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                              <span class="block font-semibold text-slate-800">Primary Brand Color</span>
                              <p class="text-[11px] text-slate-500 mb-2.5">Default Royal Navy: #032679</p>
                              <div class="flex items-center gap-2.5">
                                <input
                                  type="color"
                                  formControlName="primaryColor"
                                  (input)="previewBrandTheme()"
                                  class="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                                />
                                <input
                                  formControlName="primaryColor"
                                  (input)="previewBrandTheme()"
                                  placeholder="#032679"
                                  class="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs uppercase"
                                />
                              </div>
                            </div>

                            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                              <span class="block font-semibold text-slate-800">Secondary / Accent Color</span>
                              <p class="text-[11px] text-slate-500 mb-2.5">Default Tangerine: #f37700</p>
                              <div class="flex items-center gap-2.5">
                                <input
                                  type="color"
                                  formControlName="accentColor"
                                  (input)="previewBrandTheme()"
                                  class="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                                />
                                <input
                                  formControlName="accentColor"
                                  (input)="previewBrandTheme()"
                                  placeholder="#f37700"
                                  class="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs uppercase"
                                />
                              </div>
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

                      @if (settingsSubTab() === 'cms') {
                        <div class="space-y-4">
                          <div>
                            <h2 class="text-sm font-bold text-slate-950">Public Landing CMS, Payments & OTA Version</h2>
                            <p class="mt-0.5 text-slate-500">
                              Manage SaaS landing headline copy, manual billing numbers, and admin PWA version tag.
                            </p>
                          </div>
                          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <label class="block font-semibold text-slate-700">
                              <span>Platform Brand Name</span>
                              <input formControlName="brandName" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
                            </label>
                            <label class="block font-semibold text-slate-700">
                              <span>Admin Panel Version Tag</span>
                              <input formControlName="adminVersion" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                            </label>
                          </div>
                          <label class="block font-semibold text-slate-700">
                            <span>Hero Headline</span>
                            <input formControlName="heroTitle" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
                          </label>
                          <label class="block font-semibold text-slate-700">
                            <span>Hero Subtitle</span>
                            <textarea rows="3" formControlName="heroSubtitle" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"></textarea>
                          </label>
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
                              <span>Support WhatsApp</span>
                              <input formControlName="supportWhatsapp" class="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono" />
                            </label>
                          </div>
                        </div>
                      }

                      <div class="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-3">
                        <span class="text-[11px] text-slate-500">
                          Changes apply globally across Platform & Store Admin.
                        </span>
                        <button
                          type="submit"
                          [disabled]="cmsForm.invalid"
                          class="custom-curved-btn gradient-brand text-xs disabled:opacity-50"
                        >
                          <app-btn-bubbles />
                          <span class="btn-content">
                            <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                            <span>Save Platform Settings</span>
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>

                  <!-- Right Column: Custom .woff2 Font Registration & Typography Guide -->
                  <div class="lg:col-span-5 space-y-4">
                    <div class="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs">
                      <div>
                        <h2 class="text-sm font-bold text-slate-950">Register Custom Font (.woff2 / Google)</h2>
                        <p class="mt-0.5 text-xs text-slate-500">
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

                    <div class="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 text-xs shadow-xs">
                      <p class="font-bold text-slate-950">Recommended SaaS Typography Presets</p>
                      <ul class="space-y-1.5 text-slate-600">
                        <li><strong class="text-slate-900">Plus Jakarta Sans:</strong> Default clean SaaS headings & crisp metrics</li>
                        <li><strong class="text-slate-900">Geist:</strong> Sharp Vercel-style modern engineering & ERP tables</li>
                        <li><strong class="text-slate-900">Manrope / Outfit:</strong> Friendly geometric e-commerce dashboards</li>
                        <li><strong class="text-slate-900">Anek Bangla / Li Ador Noirrit:</strong> Balanced Bengali UI & checkout copy</li>
                      </ul>
                    </div>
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
          </main>
        }
      </div>
    </div>

    <!-- SUPER ADMIN MOBILE 5-TAB STICKY BOTTOM BAR (< 1024px) -->
    <nav
      aria-label="Super admin mobile navigation"
      class="fixed bottom-0 left-0 right-0 z-40 w-full grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-sm shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:hidden"
    >
      <button
        type="button"
        (click)="activeTab.set('overview')"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'overview' ? 'text-[#032679] font-bold' : 'text-slate-500')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">space_dashboard</mat-icon>
        <span>{{ i18n.t('sa.mob_overview') }}</span>
      </button>
      <button
        type="button"
        (click)="activeTab.set('tenants')"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'tenants' ? 'text-[#032679] font-bold' : 'text-slate-500')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">store</mat-icon>
        <span>{{ i18n.t('sa.mob_stores') }}</span>
      </button>
      <button
        type="button"
        (click)="activeTab.set('billing')"
        [class]="
          'relative flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'billing' ? 'text-[#032679] font-bold' : 'text-slate-500')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">payments</mat-icon>
        <span>{{ i18n.t('sa.mob_billing') }}</span>
        @if (pendingBillingCount() > 0) {
          <span class="absolute top-1.5 right-3 font-mono text-[10px] font-bold text-[#f37700] tabular-nums">
            {{ pendingBillingCount() }}
          </span>
        }
      </button>
      <button
        type="button"
        (click)="activeTab.set('settings')"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'settings' ? 'text-[#032679] font-bold' : 'text-slate-500')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">tune</mat-icon>
        <span>{{ i18n.bi('Settings', 'সেটিংস') }}</span>
      </button>
      <button
        type="button"
        (click)="mobileDrawerOpen.set(true)"
        class="flex flex-col items-center justify-center py-2 text-[11px] text-slate-600 hover:text-slate-950"
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">menu</mat-icon>
        <span>{{ i18n.t('sa.mob_menu') }}</span>
      </button>
    </nav>

    <!-- SUPER ADMIN MOBILE SLIDE-OUT DRAWER -->
    @if (mobileDrawerOpen()) {
      <div class="fixed inset-0 z-50 flex lg:hidden">
        <button
          type="button"
          aria-label="Close super admin drawer"
          (click)="mobileDrawerOpen.set(false)"
          class="fixed inset-0 bg-black/50"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          class="relative z-10 h-full w-80 max-w-[85vw] bg-white p-4 overflow-y-auto flex flex-col justify-between"
        >
          <div>
            <div class="flex items-center justify-between border-b border-slate-200 pb-3">
              <div class="flex items-center gap-2.5">
                <span class="gradient-brand flex h-8 w-8 items-center justify-center rounded-lg text-xs font-extrabold text-white">
                  E
                </span>
                <div>
                  <span class="text-sm font-bold text-slate-950">{{ store.platformSettings()?.brandName || i18n.t('sa.title') }}</span>
                  <p class="font-mono text-[10px] text-slate-500">ROOT</p>
                </div>
              </div>
              <button
                type="button"
                (click)="mobileDrawerOpen.set(false)"
                class="rounded-md p-1 text-slate-500 hover:bg-slate-100"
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
            </nav>
          </div>

          <div class="border-t border-slate-200 pt-3 mt-4 space-y-2">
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

  readonly activeTab = signal<SuperTab>('overview');
  readonly settingsSubTab = signal<SettingsSubTab>('brand');
  readonly mobileDrawerOpen = signal(false);
  readonly selectedTenant = signal<Tenant | null>(null);
  readonly selectedPkgFeatures = signal<Set<string>>(new Set());
  readonly openSections = signal<Set<string>>(new Set(['overview', 'platform', 'catalog', 'system']));

  readonly colorPresets = BRAND_COLOR_PRESETS;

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
        { id: 'support', label: 'Support Tickets', labelBn: 'সাপোর্ট টিকিট', icon: 'support_agent' },
      ],
    },
    {
      id: 'catalog',
      titleEn: 'CATALOG & DESIGN',
      titleBn: 'ক্যাটালগ ও ডিজাইন',
      items: [
        { id: 'packages', label: 'Packages & Features', labelBn: 'প্যাকেজ ও ফিচার', icon: 'layers' },
        { id: 'themes', label: 'Themes & Blocks', labelBn: 'থিম ও ব্লক', icon: 'dashboard_customize' },
      ],
    },
    {
      id: 'system',
      titleEn: 'SYSTEM',
      titleBn: 'সিস্টেম',
      items: [{ id: 'settings', label: 'Settings', labelBn: 'সেটিংস', icon: 'tune' }],
    },
  ];

  readonly activeTabLabel = computed(() => {
    const id = this.activeTab();
    for (const sec of this.navSections) {
      const found = sec.items.find((i) => i.id === id);
      if (found) return this.i18n.bi(found.label, found.labelBn);
    }
    return id;
  });

  readonly pendingBillingCount = computed(
    () => this.store.subscriptionRequests().filter((r) => r.status === 'PENDING_REVIEW').length,
  );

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
    manualBkashNumber: ['01700-000111'],
    manualNagadNumber: ['01800-000222'],
    supportWhatsapp: ['01700000111'],
    platformEnFontFamily: ['Plus Jakarta Sans'],
    platformBnFontFamily: ['Anek Bangla'],
  });

  readonly fontForm = this.formBuilder.nonNullable.group({
    language: ['BN' as 'EN' | 'BN', [Validators.required]],
    sourceType: ['WOFF2_URL' as 'GOOGLE' | 'WOFF2_URL', [Validators.required]],
    familyName: ['', [Validators.required]],
    fontUrl: ['', [Validators.required]],
  });

  constructor() {
    effect(() => {
      const s = this.store.platformSettings();
      if (s) {
        this.cmsForm.patchValue({
          brandName: s.brandName,
          adminVersion: s.adminVersion,
          heroTitle: s.heroTitle,
          heroSubtitle: s.heroSubtitle ?? '',
          primaryColor: s.primaryColor || DEFAULT_BRAND_PRIMARY,
          accentColor: s.accentColor || DEFAULT_BRAND_ACCENT,
          manualBkashNumber: s.manualBkashNumber ?? '',
          manualNagadNumber: s.manualNagadNumber ?? '',
          supportWhatsapp: s.supportWhatsapp ?? '',
          platformEnFontFamily: s.platformEnFontFamily ?? 'Plus Jakarta Sans',
          platformBnFontFamily: s.platformBnFontFamily ?? 'Anek Bangla',
        });
      }
    });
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
    });
    this.previewBrandTheme();
  }

  previewBrandTheme(): void {
    const v = this.cmsForm.getRawValue();
    this.fonts.applyBrandColors(v.primaryColor, v.accentColor);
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
      const msg = err instanceof Error ? err.message : 'Google authentication was not completed.';
      const isPopupBlocked = msg.toLowerCase().includes('popup-blocked') || msg.toLowerCase().includes('popup-closed');
      this.toast.show(
        'Sign-in failed',
        isPopupBlocked ? 'Please allow the Google sign-in popup in your browser.' : msg,
        'warning',
      );
    }
  }

  async bootstrapCatalog(): Promise<void> {
    try {
      await this.store.bootstrapPlatformCatalog();
      this.toast.show('Catalog synced', 'Packages, 24 features, themes, brand colors & fonts synced.', 'success');
    } catch (err) {
      this.toast.show('Error', err instanceof Error ? err.message : 'Failed to sync catalog', 'danger');
    }
  }

  selectTenantForOverride(t: Tenant): void {
    this.selectedTenant.set(t);
  }

  async toggleDomainVerified(t: Tenant): Promise<void> {
    const next = !t.domainVerified;
    await this.fb.updateDocData('tenants', t.id, {
      domainVerified: next,
      updatedAt: this.fb.serverTime(),
    });
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.selectedTenant.set(this.store.allTenants().find((x) => x.id === t.id) ?? null);
    this.toast.show(next ? 'Custom domain verified' : 'Domain verification paused', t.name, 'success');
  }

  async updateTenantPlan(t: Tenant, packageId: string, status: SubscriptionStatus): Promise<void> {
    const pkg = this.store.packages().find((p) => p.id === packageId);
    await this.fb.updateDocData('tenants', t.id, {
      packageId,
      packageName: pkg?.name ?? packageId,
      subscriptionStatus: status,
      updatedAt: this.fb.serverTime(),
    });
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

    await this.fb.updateDocData('tenants', t.id, {
      grantedFeatures: Array.from(granted),
      revokedFeatures: Array.from(revoked),
      updatedAt: this.fb.serverTime(),
    });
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
    this.pkgForm.patchValue({
      id: pkg.id,
      name: pkg.name,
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
    const existing = this.store.packages().find((p) => p.id === id);
    await this.fb.setDocData('packages', id, {
      id,
      name: v.name.trim(),
      audience: existing?.audience ?? 'Custom subscription plan',
      monthlyPriceBdt: Number(v.monthlyPriceBdt),
      yearlyPriceBdt: Number(v.yearlyPriceBdt),
      productLimit: Number(v.productLimit),
      monthlyOrderLimit: Number(v.monthlyOrderLimit),
      staffLimit: Number(v.staffLimit),
      featureKeys: Array.from(this.selectedPkgFeatures()),
      isPopular: existing?.isPopular ?? false,
      sortOrder: existing?.sortOrder ?? 10,
      active: true,
      createdAt: existing?.createdAt ?? this.fb.serverTime(),
      updatedAt: this.fb.serverTime(),
    });
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.toast.show('Package saved', v.name, 'success');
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

    await this.fb.updateDocData('subscriptionRequests', req.id, {
      status: 'APPROVED',
      reviewNote: 'Verified & unlocked by Super Admin',
      updatedAt: this.fb.serverTime(),
    });

    if (req.requestType === 'PACKAGE_UPGRADE') {
      const pkg = this.store.packages().find((p) => p.id === req.targetKey);
      await this.fb.updateDocData('tenants', tenant.id, {
        packageId: req.targetKey,
        packageName: pkg?.name ?? req.targetKey,
        subscriptionStatus: 'ACTIVE',
        subscriptionDaysLeft: 30,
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
    if (this.cmsForm.invalid) return;
    const v = this.cmsForm.getRawValue();
    const enMatch = this.enFontOptions().find((f) => f.familyName === v.platformEnFontFamily);
    const bnMatch = this.bnFontOptions().find((f) => f.familyName === v.platformBnFontFamily);

    await this.fb.setDocData('platformSettings', 'global', {
      id: 'global',
      brandName: v.brandName.trim(),
      tagline: 'Bangladesh Multi-Tenant E-Commerce & Store Admin SaaS',
      heroTitle: v.heroTitle.trim(),
      heroSubtitle: v.heroSubtitle.trim(),
      heroCtaText: 'Create Your Store Free',
      adminVersion: v.adminVersion.trim(),
      lastUpdatedLabel: '20 Nov 2026',
      platformEnFontId: enMatch?.id ?? 'en_plus_jakarta',
      platformBnFontId: bnMatch?.id ?? 'bn_anek_bangla',
      platformEnFontFamily: v.platformEnFontFamily,
      platformBnFontFamily: v.platformBnFontFamily,
      platformEnFontUrl: enMatch?.fontUrl ?? '',
      platformBnFontUrl: bnMatch?.fontUrl ?? '',
      primaryColor: v.primaryColor.trim() || DEFAULT_BRAND_PRIMARY,
      accentColor: v.accentColor.trim() || DEFAULT_BRAND_ACCENT,
      manualBkashNumber: v.manualBkashNumber.trim(),
      manualNagadNumber: v.manualNagadNumber.trim(),
      supportWhatsapp: v.supportWhatsapp.trim(),
      updatedAt: this.fb.serverTime(),
    });

    this.fonts.applyBrandColors(v.primaryColor, v.accentColor);
    this.fonts.applyPlatformFonts(
      v.platformEnFontFamily,
      enMatch?.fontUrl,
      v.platformBnFontFamily,
      bnMatch?.fontUrl,
    );
    await this.store.refreshPublicCatalog();
    this.toast.show(
      'Platform Settings saved',
      `${v.primaryColor} · ${v.platformEnFontFamily} + ${v.platformBnFontFamily}`,
      'success',
    );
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
    await this.fb.updateDocData('supportTickets', tk.id, {
      status: 'RESOLVED',
      adminReply: 'Reviewed by Super Admin engineering team and resolved.',
      updatedAt: this.fb.serverTime(),
    });
    const u = this.fb.currentUser();
    if (u) await this.store.refreshUserContext(u.uid, true);
    this.toast.show('Ticket resolved', tk.subject, 'success');
  }
}
