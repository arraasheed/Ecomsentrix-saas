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
import { FontEngineService, PRESET_FONTS } from '../../core/services/font-engine.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { DxBadge, DxBadgeVariant } from '../../shared/ui/dx-badge';
import { DxGradientCard } from '../../shared/ui/dx-gradient-card';

type SuperTab = 'overview' | 'tenants' | 'packages' | 'themes' | 'billing' | 'cms' | 'support';

interface NavGroupSection {
  groupLabel: string;
  groupLabelBn: string;
  items: { id: SuperTab; label: string; labelBn: string; icon: string }[];
}

@Component({
  selector: 'app-super-admin-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, DxGradientCard, DxBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-background text-foreground flex flex-col lg:flex-row pb-20 lg:pb-0">
      <!-- Left Workspace Sidebar (DropX Collapsible 252px <-> 68px) -->
      <aside
        [class]="
          (sidebarCollapsed() ? 'lg:w-[68px]' : 'lg:w-[252px]') +
          ' hidden lg:flex lg:shrink-0 lg:flex-col lg:justify-between border-r border-border bg-card sticky top-0 h-screen transition-[width] duration-200'
        "
      >
        <div class="flex flex-col min-h-0 flex-1">
          <!-- Brand Header -->
          <div
            [class]="
              (sidebarCollapsed() ? 'justify-center px-2' : 'justify-between px-4') +
              ' flex h-[68px] items-center gap-2 border-b border-border shrink-0'
            "
          >
            <a routerLink="/" class="flex items-center gap-2.5 min-w-0">
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg gradient-primary text-white shadow-sm">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">admin_panel_settings</mat-icon>
              </span>
              @if (!sidebarCollapsed()) {
                <span class="min-w-0">
                  <span class="block text-sm font-bold tracking-tight text-foreground truncate">Ecomsentrix</span>
                  <span class="block text-[11px] font-medium text-muted-foreground truncate">
                    {{ i18n.bi('Super Admin', 'সুপার অ্যাডমিন') }}
                  </span>
                </span>
              }
            </a>
          </div>

          <!-- Grouped DropX Navigation -->
          <nav [class]="(sidebarCollapsed() ? 'px-2' : 'px-3') + ' flex-1 overflow-y-auto py-4 space-y-5'" aria-label="Super Admin Navigation">
            @for (section of navSections; track section.groupLabel) {
              <div>
                @if (!sidebarCollapsed()) {
                  <p class="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                    {{ i18n.bi(section.groupLabel, section.groupLabelBn) }}
                  </p>
                }
                <div class="space-y-0.5">
                  @for (item of section.items; track item.id) {
                    <button
                      type="button"
                      (click)="selectTab(item.id)"
                      [title]="i18n.bi(item.label, item.labelBn)"
                      [class]="
                        'flex w-full items-center rounded-lg py-2 text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ' +
                        (sidebarCollapsed() ? 'justify-center px-2 ' : 'justify-between gap-2.5 px-3 ') +
                        (activeTab() === item.id
                          ? 'bg-primary/10 text-primary font-semibold'
                          : 'text-gray-600 hover:bg-muted hover:text-foreground')
                      "
                    >
                      <span class="flex items-center gap-2.5 min-w-0">
                        <mat-icon
                          [class]="
                            '!text-[18px] !w-[18px] !h-[18px] shrink-0 ' +
                            (activeTab() === item.id ? 'text-primary' : 'text-gray-500')
                          "
                        >
                          {{ item.icon }}
                        </mat-icon>
                        @if (!sidebarCollapsed()) {
                          <span class="truncate">{{ i18n.bi(item.label, item.labelBn) }}</span>
                        }
                      </span>
                      @if (!sidebarCollapsed() && item.id === 'billing' && pendingBillingCount() > 0) {
                        <span class="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-700 tabular-nums shrink-0">
                          {{ pendingBillingCount() }}
                        </span>
                      }
                      @if (!sidebarCollapsed() && item.id === 'support' && openSupportCount() > 0) {
                        <span class="rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary tabular-nums shrink-0">
                          {{ openSupportCount() }}
                        </span>
                      }
                    </button>
                  }
                </div>
              </div>
            }
          </nav>
        </div>

        <!-- Bottom Switchers -->
        <div [class]="(sidebarCollapsed() ? 'p-2' : 'p-3') + ' border-t border-border space-y-1.5'">
          <a
            routerLink="/admin/dashboard"
            [title]="i18n.t('sa.open_store_admin')"
            [class]="
              'flex items-center rounded-lg border border-border bg-background py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary ' +
              (sidebarCollapsed() ? 'justify-center px-2' : 'gap-2 px-3')
            "
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0 text-primary">storefront</mat-icon>
            @if (!sidebarCollapsed()) {
              <span class="truncate">{{ i18n.t('sa.open_store_admin') }}</span>
            }
          </a>
          <a
            routerLink="/"
            [title]="i18n.t('sa.public_landing')"
            [class]="
              'flex items-center rounded-lg py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ' +
              (sidebarCollapsed() ? 'justify-center px-2' : 'gap-2 px-3')
            "
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0">arrow_back</mat-icon>
            @if (!sidebarCollapsed()) {
              <span class="truncate">{{ i18n.t('sa.public_landing') }}</span>
            }
          </a>
        </div>
      </aside>

      <!-- Main Viewport -->
      <div class="flex-1 min-w-0 flex flex-col">
        <!-- DropX Top Header Bar (h-[68px]) -->
        <header class="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm px-4 lg:px-6">
          <div class="flex h-[68px] items-center justify-between gap-3">
            <!-- Left: Mobile Drawer Trigger / Desktop Collapse + Search / Breadcrumb -->
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                (click)="mobileDrawerOpen.set(true)"
                aria-label="Open super admin drawer"
                class="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-primary shrink-0"
              >
                <mat-icon class="!text-[20px] !w-5 !h-5">menu</mat-icon>
              </button>

              <button
                type="button"
                (click)="sidebarCollapsed.set(!sidebarCollapsed())"
                [aria-label]="sidebarCollapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
                class="hidden lg:flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary shrink-0"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                  {{ sidebarCollapsed() ? 'chevron_right' : 'chevron_left' }}
                </mat-icon>
              </button>

              <!-- Live Filter Input -->
              <div class="relative hidden sm:block w-full max-w-sm">
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  search
                </mat-icon>
                <input
                  type="text"
                  [value]="searchQuery()"
                  (input)="searchQuery.set($any($event.target).value)"
                  [placeholder]="i18n.bi('Filter stores, features, or TrxID...', 'স্টোর, ফিচার বা TrxID খুঁজুন...')"
                  class="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-8 text-xs text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
                @if (searchQuery()) {
                  <button
                    type="button"
                    (click)="searchQuery.set('')"
                    aria-label="Clear filter"
                    class="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">close</mat-icon>
                  </button>
                }
              </div>

              <span class="sm:hidden text-sm font-bold text-foreground truncate">
                {{ i18n.t('sa.title') }}
              </span>
            </div>

            <!-- Right Utility Actions -->
            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                (click)="i18n.toggleLang()"
                [title]="i18n.bi('Switch to বাংলা', 'Switch to English')"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 text-primary">translate</mat-icon>
                <span>{{ i18n.lang() === 'EN' ? 'বাং' : 'EN' }}</span>
              </button>

              @if (fb.isSuperAdmin()) {
                <button
                  type="button"
                  (click)="bootstrapCatalog()"
                  [disabled]="store.seeding()"
                  class="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/5 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4" [class.animate-spin]="store.seeding()">sync</mat-icon>
                  <span>{{ store.seeding() ? i18n.t('sa.syncing') : i18n.t('sa.sync_catalog') }}</span>
                </button>

                <!-- DropX Admin User Badge -->
                <div class="hidden md:flex h-9 items-center gap-2 rounded-xl border border-border bg-background px-2.5">
                  <span class="flex h-6 w-6 items-center justify-center rounded-md gradient-primary text-[10px] font-bold text-white">
                    {{ adminInitials() }}
                  </span>
                  <span class="text-left leading-tight">
                    <span class="block text-[11px] font-semibold text-foreground max-w-[130px] truncate">
                      {{ fb.currentUser()?.displayName || 'Platform Admin' }}
                    </span>
                    <span class="block text-[10px] text-emerald-600 font-medium">Super Admin</span>
                  </span>
                </div>

                <button
                  type="button"
                  (click)="fb.signOut()"
                  [title]="i18n.t('shell.sign_out')"
                  class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">logout</mat-icon>
                  <span class="hidden sm:inline">{{ i18n.t('shell.sign_out') }}</span>
                </button>
              } @else {
                <button
                  type="button"
                  (click)="signInAsAdmin()"
                  class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white transition-colors hover:bg-primary-600 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                  <span>Sign In</span>
                </button>
              }
            </div>
          </div>
        </header>

        <!-- Auth Gate -->
        @if (!fb.isSuperAdmin()) {
          <div class="p-6 lg:p-10 max-w-xl">
            <div class="dx-card p-6 sm:p-8 space-y-4">
              <div class="flex h-12 w-12 items-center justify-center rounded-xl gradient-primary text-white shadow-sm">
                <mat-icon class="!text-[24px]">lock</mat-icon>
              </div>
              <div>
                <h1 class="text-lg font-bold text-foreground">Super Admin Authorization Required</h1>
                <p class="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                  Sign in with an authorized platform administrator Google account (<span class="font-mono text-xs text-foreground">shopnohinbalokbd&#64;gmail.com</span>) to manage merchant stores, packages, billing approvals, and platform fonts.
                </p>
              </div>
              <button
                type="button"
                (click)="signInAsAdmin()"
                class="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-600"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                <span>Authenticate with Google</span>
              </button>
            </div>
          </div>
        } @else {
          <main class="p-4 sm:p-6 space-y-6 max-w-7xl w-full">
            <!-- DropX Page Header & Breadcrumb -->
            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
              <div>
                <div class="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">home</mat-icon>
                  <span>/</span>
                  <span>{{ i18n.bi('Control Plane', 'কন্ট্রোল প্লেন') }}</span>
                  <span>/</span>
                  <span class="font-medium text-primary">{{ activeTabMeta().label }}</span>
                </div>
                <h1 class="mt-1 text-xl font-bold tracking-tight text-foreground">
                  {{ i18n.bi(activeTabMeta().label, activeTabMeta().labelBn) }}
                </h1>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                @if (activeTab() !== 'tenants') {
                  <a
                    routerLink="/signup"
                    class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted whitespace-nowrap"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-primary">add_business</mat-icon>
                    <span>{{ i18n.bi('Provision Store', 'নতুন স্টোর') }}</span>
                  </a>
                }
                <button
                  type="button"
                  (click)="bootstrapCatalog()"
                  [disabled]="store.seeding()"
                  class="sm:hidden inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white whitespace-nowrap"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">sync</mat-icon>
                  <span>{{ store.seeding() ? i18n.t('sa.syncing') : i18n.t('sa.sync_catalog') }}</span>
                </button>
              </div>
            </div>

            <!-- OVERVIEW TAB -->
            @if (activeTab() === 'overview') {
              <!-- 4 DropX Gradient KPI Cards -->
              <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <app-dx-gradient-card
                  [title]="i18n.bi('Registered Stores', 'নিবন্ধিত স্টোর')"
                  [value]="store.allTenants().length"
                  [subtitle]="activeTenantsCount() + ' ' + i18n.bi('active plans', 'টি সক্রিয় স্টোর')"
                  icon="storefront"
                  variant="primary"
                />
                <app-dx-gradient-card
                  [title]="i18n.bi('Pending Billing Review', 'পেন্ডিং বিলিং রিভিউ')"
                  [value]="pendingBillingCount()"
                  [subtitle]="i18n.bi('TrxID & unlock queue', 'অপেক্ষমাণ পেমেন্ট')"
                  icon="payments"
                  variant="warning"
                />
                <app-dx-gradient-card
                  [title]="i18n.bi('Dynamic Features', 'ডাইনামিক ফিচার')"
                  [value]="store.features().length"
                  [subtitle]="store.packages().length + ' ' + i18n.bi('packages live', 'টি প্যাকেজ চালু')"
                  icon="extension"
                  variant="info"
                />
                <app-dx-gradient-card
                  [title]="i18n.bi('Themes & Blocks', 'থিম ও ব্লক')"
                  [value]="store.themes().length + ' / ' + store.blocks().length"
                  [subtitle]="i18n.bi('Plug & Play storefront slots', 'মডুলার স্টোরফ্রন্ট ব্লক')"
                  icon="dashboard_customize"
                  variant="purple"
                />
              </div>

              <!-- Quick Module Navigation Cards -->
              <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                @for (quick of quickLinks; track quick.tab) {
                  <button
                    type="button"
                    (click)="selectTab(quick.tab)"
                    class="dx-card group flex flex-col items-center gap-2 p-4 text-center transition-all hover:border-primary/40 hover:shadow-md"
                  >
                    <span [class]="'flex h-10 w-10 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110 ' + quick.iconWrap">
                      <mat-icon class="!text-[20px] !w-5 !h-5">{{ quick.icon }}</mat-icon>
                    </span>
                    <span class="text-xs font-semibold text-foreground">{{ i18n.bi(quick.label, quick.labelBn) }}</span>
                    <span class="text-[11px] text-muted-foreground">{{ i18n.bi(quick.sub, quick.subBn) }}</span>
                  </button>
                }
              </div>

              @if (store.packages().length === 0) {
                <div class="dx-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-primary/30 bg-primary/5">
                  <div>
                    <h2 class="text-base font-semibold text-foreground">Bootstrap Initial SaaS Catalog</h2>
                    <p class="mt-1 text-xs text-muted-foreground">
                      Seed 3 Packages, 22 Features, 2 Ready-Made Themes, 16 Plug & Play Blocks, and EN/BN Fonts in one click.
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="bootstrapCatalog()"
                    [disabled]="store.seeding()"
                    class="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-primary-600 shrink-0"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">auto_fix_high</mat-icon>
                    <span>{{ store.seeding() ? 'Seeding...' : 'Initialize Catalog Now' }}</span>
                  </button>
                </div>
              }

              <!-- Recent Billing Queue Data Table -->
              <div class="dx-card overflow-hidden">
                <div class="flex items-center justify-between border-b border-border px-5 py-4">
                  <div>
                    <h2 class="text-sm font-semibold text-foreground">
                      {{ i18n.bi('Recent Billing & Unlock Requests', 'সাম্প্রতিক বিলিং ও আনলক অনুরোধ') }}
                    </h2>
                    <p class="text-xs text-muted-foreground">
                      {{ i18n.bi('Verify manual bKash/Nagad TrxID submissions to unlock store modules.', 'ম্যানুয়াল bKash/Nagad TrxID যাচাই করে স্টোর মডিউল আনলক করুন।') }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="selectTab('billing')"
                    class="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                  >
                    <span>{{ i18n.bi('Open full queue', 'সব দেখুন') }}</span>
                    <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                  </button>
                </div>

                @if (store.subscriptionRequests().length === 0) {
                  <div class="p-8 text-center text-xs text-muted-foreground">
                    No billing unlock submissions yet.
                  </div>
                } @else {
                  <div class="overflow-x-auto">
                    <table class="data-table w-full text-left text-xs">
                      <thead class="border-b border-border bg-muted/60 text-muted-foreground">
                        <tr>
                          <th class="px-5 py-3">Store</th>
                          <th class="px-4 py-3">Target</th>
                          <th class="px-4 py-3">Method & TrxID</th>
                          <th class="px-4 py-3 text-right">Amount</th>
                          <th class="px-4 py-3">Status</th>
                          <th class="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-border">
                        @for (req of store.subscriptionRequests().slice(0, 6); track req.id) {
                          <tr class="hover:bg-muted/40">
                            <td class="px-5 py-3.5 font-semibold text-foreground">{{ req.tenantName || req.tenantId }}</td>
                            <td class="px-4 py-3.5 text-muted-foreground">{{ req.targetLabel || req.targetKey }}</td>
                            <td class="px-4 py-3.5 font-mono text-foreground">{{ req.paymentMethod }} · {{ req.trxId }}</td>
                            <td class="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">৳{{ req.amountBdt | number }}</td>
                            <td class="px-4 py-3.5">
                              <app-dx-badge [variant]="billingBadgeVariant(req.status)">
                                {{ req.status }}
                              </app-dx-badge>
                            </td>
                            <td class="px-5 py-3.5 text-right">
                              @if (req.status === 'PENDING_REVIEW') {
                                <button
                                  type="button"
                                  (click)="approveBilling(req)"
                                  class="inline-flex items-center gap-1 rounded-lg bg-success px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-600"
                                >
                                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">check</mat-icon>
                                  <span>Approve</span>
                                </button>
                              } @else {
                                <span class="text-muted-foreground">Processed</span>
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
                <div class="lg:col-span-7 dx-card overflow-hidden">
                  <div class="border-b border-border px-5 py-4 flex items-center justify-between gap-4">
                    <div>
                      <h2 class="text-sm font-semibold text-foreground">
                        Merchant Stores ({{ filteredTenants().length }})
                      </h2>
                      <p class="text-xs text-muted-foreground">Select any store to customize plan, domain, and module overrides.</p>
                    </div>
                    <a
                      routerLink="/signup"
                      class="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-primary-600 whitespace-nowrap"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
                      <span>New Store</span>
                    </a>
                  </div>

                  @if (filteredTenants().length === 0) {
                    <div class="p-8 text-center text-xs text-muted-foreground">
                      No matching stores found.
                    </div>
                  } @else {
                    <div class="divide-y divide-border">
                      @for (t of filteredTenants(); track t.id) {
                        <div
                          class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/40"
                          [class]="selectedTenant()?.id === t.id ? 'bg-primary/5 ring-1 ring-inset ring-primary/25' : ''"
                        >
                          <button
                            type="button"
                            (click)="selectTenantForOverride(t)"
                            class="min-w-0 text-left flex-1 flex items-center gap-3"
                          >
                            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg gradient-primary text-xs font-bold text-white">
                              {{ t.name.slice(0, 2).toUpperCase() }}
                            </span>
                            <span class="min-w-0">
                              <span class="flex items-center gap-2">
                                <span class="text-sm font-semibold text-foreground truncate">{{ t.name }}</span>
                                <app-dx-badge [variant]="tenantBadgeVariant(t.subscriptionStatus)">
                                  {{ t.subscriptionStatus }}
                                </app-dx-badge>
                              </span>
                              <span class="mt-0.5 block text-xs text-muted-foreground font-mono truncate">
                                /store/{{ t.slug }} · {{ t.packageName || t.packageId }}
                              </span>
                            </span>
                          </button>

                          <div class="flex items-center gap-2 shrink-0">
                            <a
                              [routerLink]="['/store', t.slug]"
                              class="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px] font-medium text-foreground hover:bg-muted"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">open_in_new</mat-icon>
                              <span>Storefront</span>
                            </a>
                            <button
                              type="button"
                              (click)="selectTenantForOverride(t)"
                              class="rounded-lg bg-primary px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-primary-600"
                            >
                              Overrides
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  }
                </div>

                <!-- Right Panel: Per-Tenant Overrides -->
                <div class="lg:col-span-5 dx-card p-5 h-fit">
                  @if (selectedTenant(); as t) {
                    <div class="flex items-center justify-between border-b border-border pb-3.5">
                      <div class="min-w-0">
                        <h3 class="text-sm font-bold text-foreground truncate">{{ t.name }}</h3>
                        <p class="text-xs text-muted-foreground font-mono truncate">{{ t.id }}</p>
                      </div>
                      <button
                        type="button"
                        (click)="toggleDomainVerified(t)"
                        class="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold shrink-0 transition-colors"
                        [class]="t.domainVerified ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-border bg-background text-muted-foreground hover:text-foreground'"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ t.domainVerified ? 'verified' : 'dns' }}</mat-icon>
                        <span>{{ t.domainVerified ? 'Domain Verified' : 'Verify Domain' }}</span>
                      </button>
                    </div>

                    <div class="mt-4 grid grid-cols-2 gap-3">
                      <label class="block text-[11px] font-semibold text-muted-foreground">
                        <span>Package</span>
                        <select
                          [value]="t.packageId"
                          (change)="updateTenantPlan(t, $any($event.target).value, t.subscriptionStatus)"
                          class="mt-1 w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                        >
                          @for (p of store.packages(); track p.id) {
                            <option [value]="p.id">{{ p.name }}</option>
                          }
                        </select>
                      </label>
                      <label class="block text-[11px] font-semibold text-muted-foreground">
                        <span>Subscription Status</span>
                        <select
                          [value]="t.subscriptionStatus"
                          (change)="updateTenantPlan(t, t.packageId, $any($event.target).value)"
                          class="mt-1 w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                        >
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="TRIAL">TRIAL</option>
                          <option value="SUSPENDED">SUSPENDED</option>
                          <option value="EXPIRED">EXPIRED</option>
                        </select>
                      </label>
                    </div>

                    <div class="mt-5">
                      <p class="text-xs font-bold text-foreground">Independent Feature Overrides</p>
                      <p class="mt-0.5 text-[11px] text-muted-foreground">
                        Effective = Package ∪ Grants - Revokes.
                      </p>

                      <div class="mt-3 max-h-80 overflow-y-auto divide-y divide-border border border-border rounded-lg">
                        @for (feat of store.features(); track feat.key) {
                          <div class="flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-muted/30">
                            <div class="min-w-0">
                              <p class="font-medium text-foreground truncate">{{ feat.name }}</p>
                              <p class="font-mono text-[10px] text-muted-foreground truncate">{{ feat.key }}</p>
                            </div>
                            <div class="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                (click)="setFeatureOverride(t, feat.key, 'GRANT')"
                                class="rounded-md px-2 py-1 text-[11px] font-semibold border transition-colors"
                                [class]="t.grantedFeatures.includes(feat.key) ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-border text-muted-foreground hover:bg-muted'"
                              >
                                Grant
                              </button>
                              <button
                                type="button"
                                (click)="setFeatureOverride(t, feat.key, 'INHERIT')"
                                class="rounded-md px-2 py-1 text-[11px] font-semibold border transition-colors"
                                [class]="!t.grantedFeatures.includes(feat.key) && !t.revokedFeatures.includes(feat.key) ? 'border-primary bg-primary text-white' : 'border-border text-muted-foreground hover:bg-muted'"
                              >
                                Pkg
                              </button>
                              <button
                                type="button"
                                (click)="setFeatureOverride(t, feat.key, 'REVOKE')"
                                class="rounded-md px-2 py-1 text-[11px] font-semibold border transition-colors"
                                [class]="t.revokedFeatures.includes(feat.key) ? 'border-red-600 bg-red-600 text-white' : 'border-border text-muted-foreground hover:bg-muted'"
                              >
                                Revoke
                              </button>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  } @else {
                    <div class="py-10 text-center space-y-2">
                      <mat-icon class="!text-[32px] text-primary/40">tune</mat-icon>
                      <p class="text-xs font-medium text-foreground">No Store Selected</p>
                      <p class="text-xs text-muted-foreground">Select a store from the left panel to configure plans, domain verification, and feature overrides.</p>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- PACKAGES & DYNAMIC FEATURES TAB -->
            @if (activeTab() === 'packages') {
              <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <!-- Packages List & Form -->
                <div class="lg:col-span-5 space-y-5">
                  <div class="dx-card p-5">
                    <div class="flex items-center gap-2.5">
                      <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">layers</mat-icon>
                      </span>
                      <div>
                        <h2 class="text-sm font-semibold text-foreground">Create / Update Package</h2>
                        <p class="text-[11px] text-muted-foreground">Define monthly/yearly pricing and resource limits.</p>
                      </div>
                    </div>

                    <form [formGroup]="pkgForm" (ngSubmit)="savePackage()" class="mt-4 space-y-3 text-xs">
                      <div class="grid grid-cols-2 gap-3">
                        <label class="block font-medium text-foreground">
                          <span>Package ID</span>
                          <input formControlName="id" placeholder="pro_scale" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                        </label>
                        <label class="block font-medium text-foreground">
                          <span>Display Name</span>
                          <input formControlName="name" placeholder="Pro Scale" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none" />
                        </label>
                      </div>
                      <div class="grid grid-cols-2 gap-3">
                        <label class="block font-medium text-foreground">
                          <span>Monthly (৳)</span>
                          <input type="number" formControlName="monthlyPriceBdt" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                        </label>
                        <label class="block font-medium text-foreground">
                          <span>Yearly (৳)</span>
                          <input type="number" formControlName="yearlyPriceBdt" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                        </label>
                      </div>
                      <div class="grid grid-cols-3 gap-2">
                        <label class="block font-medium text-foreground">
                          <span>Products</span>
                          <input type="number" formControlName="productLimit" class="mt-1 w-full rounded-lg border border-input bg-background px-2.5 py-1.5 font-mono focus:border-primary focus:outline-none" />
                        </label>
                        <label class="block font-medium text-foreground">
                          <span>Orders/mo</span>
                          <input type="number" formControlName="monthlyOrderLimit" class="mt-1 w-full rounded-lg border border-input bg-background px-2.5 py-1.5 font-mono focus:border-primary focus:outline-none" />
                        </label>
                        <label class="block font-medium text-foreground">
                          <span>Staff</span>
                          <input type="number" formControlName="staffLimit" class="mt-1 w-full rounded-lg border border-input bg-background px-2.5 py-1.5 font-mono focus:border-primary focus:outline-none" />
                        </label>
                      </div>
                      <div>
                        <p class="block font-medium text-foreground mb-1.5">Included Features ({{ selectedPkgFeatures().size }})</p>
                        <div class="max-h-40 overflow-y-auto grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-background p-2.5">
                          @for (f of store.features(); track f.key) {
                            <label class="flex items-center gap-1.5 text-[11px] text-foreground cursor-pointer">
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
                        class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-50"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                        <span>Save Package</span>
                      </button>
                    </form>
                  </div>

                  <div class="dx-card divide-y divide-border overflow-hidden">
                    @for (p of store.packages(); track p.id) {
                      <div class="flex items-center justify-between px-4 py-3.5 text-xs hover:bg-muted/40">
                        <div>
                          <div class="flex items-center gap-2">
                            <p class="font-semibold text-foreground">{{ p.name }}</p>
                            <app-dx-badge variant="secondary">{{ p.id }}</app-dx-badge>
                          </div>
                          <p class="mt-0.5 text-muted-foreground font-mono tabular-nums">৳{{ p.monthlyPriceBdt | number }}/mo · {{ p.featureKeys.length }} features</p>
                        </div>
                        <button
                          type="button"
                          (click)="editPackage(p)"
                          class="rounded-lg border border-border px-3 py-1 text-xs font-medium text-primary hover:bg-primary/5"
                        >
                          Edit
                        </button>
                      </div>
                    }
                  </div>
                </div>

                <!-- Dynamic Feature Registry -->
                <div class="lg:col-span-7 space-y-5">
                  <div class="dx-card p-5">
                    <div class="flex items-center gap-2.5">
                      <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">extension</mat-icon>
                      </span>
                      <div>
                        <h2 class="text-sm font-semibold text-foreground">Dynamic Feature & Add-on Registry</h2>
                        <p class="text-[11px] text-muted-foreground">
                          Modules registered here appear automatically in Store Admin Settings Hub with Lock / Preview / 1-Click Unlock.
                        </p>
                      </div>
                    </div>

                    <form [formGroup]="featForm" (ngSubmit)="saveFeature()" class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <input formControlName="key" placeholder="feature_key (e.g. whatsapp_bot)" class="rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                      <input formControlName="name" placeholder="Feature Display Name" class="rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none" />
                      <select formControlName="category" class="rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none">
                        <option value="CORE_OPERATIONS">CORE_OPERATIONS</option>
                        <option value="LOGISTICS">LOGISTICS</option>
                        <option value="PAYMENTS">PAYMENTS</option>
                        <option value="MARKETING_PIXEL">MARKETING_PIXEL</option>
                        <option value="FRAUD_SECURITY">FRAUD_SECURITY</option>
                        <option value="DESIGN_BRANDING">DESIGN_BRANDING</option>
                        <option value="ACCOUNTS_ERP">ACCOUNTS_ERP</option>
                      </select>
                      <div class="grid grid-cols-2 gap-2">
                        <input type="number" formControlName="addonPriceBdt" placeholder="Add-on ৳" class="rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                        <input formControlName="icon" placeholder="material icon" class="rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                      </div>
                      <input formControlName="routePath" placeholder="/admin/settings/..." class="rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                      <input formControlName="description" placeholder="Short card description" class="rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none" />
                      <div class="sm:col-span-2">
                        <button
                          type="submit"
                          [disabled]="featForm.invalid"
                          class="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-50"
                        >
                          <mat-icon class="!text-[16px] !w-4 !h-4">add_circle</mat-icon>
                          <span>Register / Update Feature</span>
                        </button>
                      </div>
                    </form>
                  </div>

                  <div class="dx-card overflow-hidden">
                    <div class="max-h-96 overflow-y-auto divide-y divide-border">
                      @for (f of filteredFeatures(); track f.key) {
                        <div class="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-muted/40">
                          <div class="flex items-center gap-3 min-w-0">
                            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ f.icon }}</mat-icon>
                            </span>
                            <div class="min-w-0">
                              <div class="flex items-center gap-2">
                                <p class="font-semibold text-foreground truncate">{{ f.name }}</p>
                                <app-dx-badge variant="outline">{{ f.category }}</app-dx-badge>
                              </div>
                              <p class="mt-0.5 font-mono text-[11px] text-muted-foreground truncate">{{ f.key }} · ৳{{ f.addonPriceBdt | number }}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            (click)="editFeature(f)"
                            class="rounded-lg border border-border px-3 py-1 text-xs font-medium text-primary hover:bg-primary/5 shrink-0"
                          >
                            Edit
                          </button>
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
                <div class="dx-card p-5">
                  <div class="flex items-center justify-between">
                    <h2 class="text-sm font-semibold text-foreground">Ready-Made Storefront Themes ({{ store.themes().length }})</h2>
                    <app-dx-badge variant="default">DRY Engine</app-dx-badge>
                  </div>
                  <div class="mt-4 space-y-3">
                    @for (th of store.themes(); track th.id) {
                      <div class="rounded-xl border border-border bg-background p-4 text-xs transition-colors hover:border-primary/30">
                        <div class="flex items-center justify-between gap-2">
                          <p class="font-semibold text-foreground">{{ th.name }}</p>
                          <app-dx-badge [variant]="th.tier === 'FREE' ? 'success' : th.tier === 'PACKAGE' ? 'info' : 'warning'">
                            {{ th.tier }} · ৳{{ th.unlockPriceBdt | number }}
                          </app-dx-badge>
                        </div>
                        <p class="mt-1.5 text-muted-foreground">{{ th.description }}</p>
                        <p class="mt-2 font-mono text-[11px] text-primary">
                          {{ th.headerBlockId }} / {{ th.sliderBlockId }} / {{ th.productCardBlockId }}
                        </p>
                      </div>
                    }
                  </div>
                </div>

                <div class="dx-card p-5">
                  <h2 class="text-sm font-semibold text-foreground">Plug & Play Section Block Registry ({{ store.blocks().length }})</h2>
                  <form [formGroup]="blockForm" (ngSubmit)="saveBlock()" class="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    <input formControlName="id" placeholder="block_id" class="rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                    <select formControlName="slot" class="rounded-lg border border-input bg-background px-2.5 py-2 focus:border-primary focus:outline-none">
                      <option value="HEADER">HEADER</option>
                      <option value="SLIDER">SLIDER</option>
                      <option value="CATEGORY">CATEGORY</option>
                      <option value="PRODUCT_CARD">PRODUCT_CARD</option>
                      <option value="FOOTER">FOOTER</option>
                    </select>
                    <input formControlName="name" placeholder="Block Display Name" class="rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none" />
                    <div class="grid grid-cols-2 gap-2">
                      <select formControlName="tier" class="rounded-lg border border-input bg-background px-2 py-2 focus:border-primary focus:outline-none">
                        <option value="FREE">FREE</option>
                        <option value="PACKAGE">PACKAGE</option>
                        <option value="PREMIUM">PREMIUM</option>
                      </select>
                      <input type="number" formControlName="unlockPriceBdt" placeholder="৳" class="rounded-lg border border-input bg-background px-2 py-2 font-mono focus:border-primary focus:outline-none" />
                    </div>
                    <button type="submit" [disabled]="blockForm.invalid" class="col-span-2 rounded-lg bg-primary py-2 font-semibold text-white hover:bg-primary-600 disabled:opacity-50">
                      Save Plug & Play Block
                    </button>
                  </form>

                  <div class="mt-4 max-h-72 overflow-y-auto divide-y divide-border border border-border rounded-lg">
                    @for (b of store.blocks(); track b.id) {
                      <div class="flex items-center justify-between px-3 py-2.5 text-xs hover:bg-muted/30">
                        <div>
                          <div class="flex items-center gap-2">
                            <p class="font-medium text-foreground">{{ b.name }}</p>
                            <app-dx-badge [variant]="b.tier === 'FREE' ? 'success' : b.tier === 'PACKAGE' ? 'info' : 'warning'">
                              {{ b.tier }}
                            </app-dx-badge>
                          </div>
                          <p class="font-mono text-[11px] text-muted-foreground">{{ b.slot }} · ৳{{ b.unlockPriceBdt }}</p>
                        </div>
                        <span class="font-mono text-[11px] text-muted-foreground">{{ b.variantKey }}</span>
                      </div>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- HYBRID BILLING REVIEW QUEUE -->
            @if (activeTab() === 'billing') {
              <div class="dx-card overflow-hidden">
                <div class="border-b border-border px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 class="text-sm font-semibold text-foreground">Hybrid Auto & Manual TrxID Approval Queue</h2>
                    <p class="text-xs text-muted-foreground">Approving automatically unlocks the feature/theme/package and notifies the store admin.</p>
                  </div>
                  <div class="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/60 p-1 text-xs">
                    @for (st of billingFilters; track st) {
                      <button
                        type="button"
                        (click)="billingStatusFilter.set(st)"
                        class="rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors"
                        [class]="billingStatusFilter() === st ? 'bg-card text-primary shadow-sm font-semibold' : 'text-muted-foreground hover:text-foreground'"
                      >
                        {{ st }}
                      </button>
                    }
                  </div>
                </div>

                @if (filteredBillingRequests().length === 0) {
                  <div class="p-8 text-center text-xs text-muted-foreground">
                    No matching subscription or feature unlock requests in queue.
                  </div>
                } @else {
                  <div class="overflow-x-auto">
                    <table class="data-table w-full text-left text-xs">
                      <thead class="border-b border-border bg-muted/60 text-muted-foreground">
                        <tr>
                          <th class="px-5 py-3">Store</th>
                          <th class="px-4 py-3">Type & Target</th>
                          <th class="px-4 py-3">Method / TrxID / Sender</th>
                          <th class="px-4 py-3 text-right">Amount</th>
                          <th class="px-4 py-3">Status</th>
                          <th class="px-5 py-3 text-right">Decision</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-border">
                        @for (req of filteredBillingRequests(); track req.id) {
                          <tr class="hover:bg-muted/40">
                            <td class="px-5 py-3.5 font-semibold text-foreground">{{ req.tenantName || req.tenantId }}</td>
                            <td class="px-4 py-3.5 text-muted-foreground">{{ req.requestType }} · {{ req.targetLabel || req.targetKey }}</td>
                            <td class="px-4 py-3.5 font-mono text-foreground">
                              {{ req.paymentMethod }} · {{ req.trxId }} {{ req.senderPhone ? '· ' + req.senderPhone : '' }}
                            </td>
                            <td class="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">৳{{ req.amountBdt | number }}</td>
                            <td class="px-4 py-3.5">
                              <app-dx-badge [variant]="billingBadgeVariant(req.status)">
                                {{ req.status }}
                              </app-dx-badge>
                            </td>
                            <td class="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                              @if (req.status === 'PENDING_REVIEW') {
                                <button
                                  type="button"
                                  (click)="approveBilling(req)"
                                  class="rounded-lg bg-success px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-600"
                                >
                                  Approve & Unlock
                                </button>
                                <button
                                  type="button"
                                  (click)="rejectBilling(req)"
                                  class="rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                                >
                                  Reject
                                </button>
                              } @else {
                                <span class="text-muted-foreground">Locked ({{ req.status }})</span>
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

            <!-- LANDING CMS & GLOBAL PLATFORM FONTS -->
            @if (activeTab() === 'cms') {
              <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div class="lg:col-span-7 dx-card p-5">
                  <h2 class="text-sm font-semibold text-foreground">Public Landing Page CMS & Platform Payment Info</h2>
                  <form [formGroup]="cmsForm" (ngSubmit)="saveCms()" class="mt-4 space-y-3 text-xs">
                    <div class="grid grid-cols-2 gap-3">
                      <label class="block font-medium text-foreground">
                        <span>Platform Brand Name</span>
                        <input formControlName="brandName" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none" />
                      </label>
                      <label class="block font-medium text-foreground">
                        <span>Admin Panel Version Tag</span>
                        <input formControlName="adminVersion" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                      </label>
                    </div>
                    <label class="block font-medium text-foreground">
                      <span>Hero Headline</span>
                      <input formControlName="heroTitle" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none" />
                    </label>
                    <label class="block font-medium text-foreground">
                      <span>Hero Subtitle</span>
                      <textarea rows="3" formControlName="heroSubtitle" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none"></textarea>
                    </label>
                    <div class="grid grid-cols-3 gap-3">
                      <label class="block font-medium text-foreground">
                        <span>Manual bKash</span>
                        <input formControlName="manualBkashNumber" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                      </label>
                      <label class="block font-medium text-foreground">
                        <span>Manual Nagad</span>
                        <input formControlName="manualNagadNumber" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                      </label>
                      <label class="block font-medium text-foreground">
                        <span>Support WhatsApp</span>
                        <input formControlName="supportWhatsapp" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                      </label>
                    </div>

                    <div class="border-t border-border pt-4">
                      <h3 class="text-xs font-bold text-foreground">Platform & Admin UI Global Fonts (EN & BN)</h3>
                      <p class="mt-0.5 text-[11px] text-muted-foreground">Controls Platform Landing + Store Admin UI typography (stores manage their own storefront fonts independently).</p>
                      <div class="mt-3 grid grid-cols-2 gap-3">
                        <label class="block font-medium text-foreground">
                          <span>English Font Family</span>
                          <select formControlName="platformEnFontFamily" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none">
                            @for (f of enFontOptions(); track f.id) {
                              <option [value]="f.familyName">{{ f.familyName }}</option>
                            }
                          </select>
                        </label>
                        <label class="block font-medium text-foreground">
                          <span>Bangla Font Family</span>
                          <select formControlName="platformBnFontFamily" class="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none">
                            @for (f of bnFontOptions(); track f.id) {
                              <option [value]="f.familyName">{{ f.familyName }}</option>
                            }
                          </select>
                        </label>
                      </div>
                    </div>

                    <button
                      type="submit"
                      [disabled]="cmsForm.invalid"
                      class="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-50"
                    >
                      <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                      <span>Save CMS & Global Fonts</span>
                    </button>
                  </form>
                </div>

                <!-- Register Custom .woff2 Font -->
                <div class="lg:col-span-5 dx-card p-5 space-y-4 h-fit">
                  <div>
                    <h2 class="text-sm font-semibold text-foreground">Register Custom Font (.woff2 / Google)</h2>
                    <p class="mt-0.5 text-xs text-muted-foreground">Upload or paste a hosted .woff2 URL (e.g., licensed Li Ador Noirrit) for Bangla or English.</p>
                  </div>
                  <form [formGroup]="fontForm" (ngSubmit)="registerFont()" class="space-y-3 text-xs">
                    <div class="grid grid-cols-2 gap-2">
                      <select formControlName="language" class="rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none">
                        <option value="BN">Bangla (BN)</option>
                        <option value="EN">English (EN)</option>
                      </select>
                      <select formControlName="sourceType" class="rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none">
                        <option value="WOFF2_URL">Custom .woff2 URL</option>
                        <option value="GOOGLE">Google Fonts CSS</option>
                      </select>
                    </div>
                    <input formControlName="familyName" placeholder="Font Family (e.g. Li Ador Noirrit)" class="w-full rounded-lg border border-input bg-background px-3 py-2 focus:border-primary focus:outline-none" />
                    <input formControlName="fontUrl" placeholder="https://cdn.../LiAdorNoirrit.woff2" class="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono focus:border-primary focus:outline-none" />
                    <button type="submit" [disabled]="fontForm.invalid" class="w-full rounded-lg bg-primary py-2.5 font-semibold text-white hover:bg-primary-600 disabled:opacity-50">
                      Add Custom Font
                    </button>
                  </form>

                  <div class="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs">
                    <p class="font-medium text-primary">Live Bangla Preview ({{ cmsForm.controls.platformBnFontFamily.value }}):</p>
                    <p class="mt-1.5 text-base font-medium text-foreground">
                      আমাদের ই-কমার্স স্টোরে আপনাকে স্বাগতম — দ্রুত ডেলিভারি ও ক্যাশ অন ডেলিভারি।
                    </p>
                  </div>
                </div>
              </div>
            }

            <!-- SUPPORT TICKETS -->
            @if (activeTab() === 'support') {
              <div class="dx-card overflow-hidden">
                <div class="border-b border-border px-5 py-4">
                  <h2 class="text-sm font-semibold text-foreground">Merchant Support Tickets</h2>
                  <p class="text-xs text-muted-foreground">Respond and resolve technical or billing questions submitted by store owners.</p>
                </div>
                @if (store.supportTickets().length === 0) {
                  <div class="p-8 text-center text-xs text-muted-foreground">No support tickets submitted by merchants.</div>
                } @else {
                  <div class="divide-y divide-border">
                    @for (tk of store.supportTickets(); track tk.id) {
                      <div class="p-5 text-xs space-y-2.5 hover:bg-muted/20">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <p class="font-semibold text-foreground">
                            {{ tk.subject }}
                            <span class="mx-1 text-muted-foreground">·</span>
                            <span class="text-muted-foreground">{{ tk.tenantName || tk.tenantId }}</span>
                          </p>
                          <app-dx-badge [variant]="tk.status === 'RESOLVED' ? 'success' : 'warning'">
                            {{ tk.status }}
                          </app-dx-badge>
                        </div>
                        <p class="text-muted-foreground leading-relaxed">{{ tk.message }}</p>
                        @if (tk.adminReply) {
                          <p class="rounded-lg bg-muted border border-border p-3 text-foreground">Reply: {{ tk.adminReply }}</p>
                        }
                        @if (tk.status !== 'RESOLVED') {
                          <div class="flex gap-2 pt-1">
                            <button
                              type="button"
                              (click)="resolveTicket(tk)"
                              class="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-semibold text-white hover:bg-primary-600"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">check_circle</mat-icon>
                              <span>Mark Resolved with Standard Reply</span>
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
      class="fixed bottom-0 left-0 right-0 z-40 w-full grid grid-cols-5 border-t border-border bg-card/95 backdrop-blur-sm shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:hidden"
    >
      <button
        type="button"
        (click)="selectTab('overview')"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'overview' ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">space_dashboard</mat-icon>
        <span>{{ i18n.t('sa.mob_overview') }}</span>
      </button>
      <button
        type="button"
        (click)="selectTab('tenants')"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'tenants' ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">store</mat-icon>
        <span>{{ i18n.t('sa.mob_stores') }}</span>
      </button>
      <button
        type="button"
        (click)="selectTab('packages')"
        [class]="
          'flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'packages' ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">layers</mat-icon>
        <span>{{ i18n.t('sa.mob_packages') }}</span>
      </button>
      <button
        type="button"
        (click)="selectTab('billing')"
        [class]="
          'relative flex flex-col items-center justify-center py-2 text-[11px] ' +
          (activeTab() === 'billing' ? 'text-primary font-semibold' : 'text-muted-foreground')
        "
      >
        <mat-icon class="!text-[20px] !w-5 !h-5">payments</mat-icon>
        <span>{{ i18n.t('sa.mob_billing') }}</span>
        @if (pendingBillingCount() > 0) {
          <span class="absolute top-1.5 right-3 font-mono text-[10px] font-bold text-amber-600 tabular-nums">
            {{ pendingBillingCount() }}
          </span>
        }
      </button>
      <button
        type="button"
        (click)="mobileDrawerOpen.set(true)"
        class="flex flex-col items-center justify-center py-2 text-[11px] text-muted-foreground hover:text-primary"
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
          class="fixed inset-0 bg-black/45"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          class="relative z-10 h-full w-80 max-w-[85vw] bg-card p-4 overflow-y-auto flex flex-col justify-between shadow-xl"
        >
          <div>
            <div class="flex items-center justify-between border-b border-border pb-3">
              <div class="flex items-center gap-2.5">
                <span class="flex h-8 w-8 items-center justify-center rounded-lg gradient-primary text-white">
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">admin_panel_settings</mat-icon>
                </span>
                <div>
                  <span class="text-sm font-bold text-foreground block">Ecomsentrix</span>
                  <p class="text-[10px] text-muted-foreground">Super Admin Control Plane</p>
                </div>
              </div>
              <button
                type="button"
                (click)="mobileDrawerOpen.set(false)"
                class="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <nav aria-label="Super Admin Drawer Menu" class="mt-4 space-y-5">
              @for (section of navSections; track section.groupLabel) {
                <div>
                  <p class="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                    {{ i18n.bi(section.groupLabel, section.groupLabelBn) }}
                  </p>
                  <div class="space-y-1">
                    @for (item of section.items; track item.id) {
                      <button
                        type="button"
                        (click)="selectTab(item.id); mobileDrawerOpen.set(false)"
                        [class]="
                          'flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ' +
                          (activeTab() === item.id
                            ? 'bg-primary/10 text-primary font-semibold'
                            : 'text-gray-700 hover:bg-muted hover:text-foreground')
                        "
                      >
                        <span class="flex items-center gap-2.5 min-w-0">
                          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ item.icon }}</mat-icon>
                          <span class="truncate">{{ i18n.bi(item.label, item.labelBn) }}</span>
                        </span>
                        @if (item.id === 'billing' && pendingBillingCount() > 0) {
                          <span class="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-700 tabular-nums">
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

          <div class="border-t border-border pt-3 mt-4 space-y-2">
            <a
              routerLink="/admin/dashboard"
              (click)="mobileDrawerOpen.set(false)"
              class="flex items-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-xs font-semibold text-white"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">storefront</mat-icon>
              <span>{{ i18n.t('sa.open_store_admin') }}</span>
            </a>
            <a
              routerLink="/"
              (click)="mobileDrawerOpen.set(false)"
              class="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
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
  readonly sidebarCollapsed = signal(false);
  readonly mobileDrawerOpen = signal(false);
  readonly selectedTenant = signal<Tenant | null>(null);
  readonly selectedPkgFeatures = signal<Set<string>>(new Set());
  readonly searchQuery = signal('');
  readonly billingStatusFilter = signal<'ALL' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'>('ALL');
  readonly billingFilters: ('ALL' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED')[] = [
    'ALL',
    'PENDING_REVIEW',
    'APPROVED',
    'REJECTED',
  ];

  readonly navSections: NavGroupSection[] = [
    {
      groupLabel: 'Platform',
      groupLabelBn: 'প্ল্যাটফর্ম',
      items: [
        { id: 'overview', label: 'Overview', labelBn: 'ওভারভিউ', icon: 'space_dashboard' },
        { id: 'tenants', label: 'Tenants & Overrides', labelBn: 'স্টোর ও ওভাররাইড', icon: 'store' },
        { id: 'packages', label: 'Packages & Features', labelBn: 'প্যাকেজ ও ফিচার', icon: 'layers' },
        { id: 'themes', label: 'Themes & Blocks', labelBn: 'থিম ও ব্লক', icon: 'dashboard_customize' },
      ],
    },
    {
      groupLabel: 'Operations & CMS',
      groupLabelBn: 'অপারেশন ও সিএমএস',
      items: [
        { id: 'billing', label: 'Billing Queue', labelBn: 'বিলিং কিউ', icon: 'payments' },
        { id: 'cms', label: 'Landing CMS & Fonts', labelBn: 'ল্যান্ডিং সিএমএস ও ফন্ট', icon: 'font_download' },
        { id: 'support', label: 'Support Tickets', labelBn: 'সাপোর্ট টিকিট', icon: 'support_agent' },
      ],
    },
  ];

  readonly quickLinks: {
    tab: SuperTab;
    label: string;
    labelBn: string;
    sub: string;
    subBn: string;
    icon: string;
    iconWrap: string;
  }[] = [
    {
      tab: 'tenants',
      label: 'Stores',
      labelBn: 'স্টোরসমূহ',
      sub: 'Plans & overrides',
      subBn: 'প্ল্যান ও ওভাররাইড',
      icon: 'store',
      iconWrap: 'bg-indigo-50 text-indigo-600',
    },
    {
      tab: 'packages',
      label: 'Packages',
      labelBn: 'প্যাকেজ',
      sub: 'Pricing & modules',
      subBn: 'মূল্য ও মডিউল',
      icon: 'layers',
      iconWrap: 'bg-blue-50 text-blue-600',
    },
    {
      tab: 'themes',
      label: 'Themes',
      labelBn: 'থিম',
      sub: 'DRY storefront blocks',
      subBn: 'স্টোরফ্রন্ট ব্লক',
      icon: 'dashboard_customize',
      iconWrap: 'bg-purple-50 text-purple-600',
    },
    {
      tab: 'billing',
      label: 'Billing',
      labelBn: 'বিলিং',
      sub: 'Manual TrxID queue',
      subBn: 'পেমেন্ট অনুমোদন',
      icon: 'payments',
      iconWrap: 'bg-amber-50 text-amber-600',
    },
    {
      tab: 'cms',
      label: 'CMS & Fonts',
      labelBn: 'সিএমএস ও ফন্ট',
      sub: 'Landing & EN/BN UI',
      subBn: 'ল্যান্ডিং ও ফন্ট',
      icon: 'font_download',
      iconWrap: 'bg-emerald-50 text-emerald-600',
    },
    {
      tab: 'support',
      label: 'Support',
      labelBn: 'সাপোর্ট',
      sub: 'Merchant tickets',
      subBn: 'মার্চেন্ট টিকিট',
      icon: 'support_agent',
      iconWrap: 'bg-pink-50 text-pink-600',
    },
  ];

  readonly activeTabMeta = computed(() => {
    const id = this.activeTab();
    for (const sec of this.navSections) {
      const found = sec.items.find((i) => i.id === id);
      if (found) return found;
    }
    return this.navSections[0].items[0];
  });

  readonly adminInitials = computed(() => {
    const name = this.fb.currentUser()?.displayName || this.fb.currentUser()?.email || 'SA';
    const parts = name.split(/[\s@._-]+/).filter(Boolean);
    return (parts[0]?.[0] ?? 'S').toUpperCase() + (parts[1]?.[0] ?? 'A').toUpperCase();
  });

  readonly activeTenantsCount = computed(
    () => this.store.allTenants().filter((t) => t.subscriptionStatus === 'ACTIVE').length,
  );

  readonly pendingBillingCount = computed(
    () => this.store.subscriptionRequests().filter((r) => r.status === 'PENDING_REVIEW').length,
  );

  readonly openSupportCount = computed(
    () => this.store.supportTickets().filter((tk) => tk.status !== 'RESOLVED').length,
  );

  readonly filteredTenants = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.store.allTenants();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.packageId.toLowerCase().includes(q),
    );
  });

  readonly filteredFeatures = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.store.features();
    if (!q) return list;
    return list.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.key.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q),
    );
  });

  readonly filteredBillingRequests = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const st = this.billingStatusFilter();
    return this.store.subscriptionRequests().filter((req) => {
      if (st !== 'ALL' && req.status !== st) return false;
      if (!q) return true;
      return (
        (req.tenantName || req.tenantId).toLowerCase().includes(q) ||
        req.trxId.toLowerCase().includes(q) ||
        (req.targetLabel || req.targetKey).toLowerCase().includes(q)
      );
    });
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
          manualBkashNumber: s.manualBkashNumber ?? '',
          manualNagadNumber: s.manualNagadNumber ?? '',
          supportWhatsapp: s.supportWhatsapp ?? '',
          platformEnFontFamily: s.platformEnFontFamily ?? 'Plus Jakarta Sans',
          platformBnFontFamily: s.platformBnFontFamily ?? 'Anek Bangla',
        });
      }
    });
  }

  selectTab(tab: SuperTab): void {
    this.activeTab.set(tab);
  }

  billingBadgeVariant(status: string): DxBadgeVariant {
    if (status === 'APPROVED') return 'success';
    if (status === 'REJECTED') return 'destructive';
    return 'warning';
  }

  tenantBadgeVariant(status: SubscriptionStatus): DxBadgeVariant {
    if (status === 'ACTIVE') return 'success';
    if (status === 'TRIAL') return 'info';
    if (status === 'SUSPENDED' || status === 'EXPIRED') return 'destructive';
    return 'secondary';
  }

  async signInAsAdmin(): Promise<void> {
    try {
      await this.fb.signInWithGoogle();
    } catch (err) {
      this.toast.show('Sign-in failed', this.fb.formatAuthError(err), 'danger');
    }
  }

  async bootstrapCatalog(): Promise<void> {
    try {
      await this.store.bootstrapPlatformCatalog();
      this.toast.show('Catalog synced', 'Packages, 24 features, themes & fonts synced.', 'success');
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
      manualBkashNumber: v.manualBkashNumber.trim(),
      manualNagadNumber: v.manualNagadNumber.trim(),
      supportWhatsapp: v.supportWhatsapp.trim(),
      updatedAt: this.fb.serverTime(),
    });

    this.fonts.applyPlatformFonts(
      v.platformEnFontFamily,
      enMatch?.fontUrl,
      v.platformBnFontFamily,
      bnMatch?.fontUrl,
    );
    await this.store.refreshPublicCatalog();
    this.toast.show('CMS & Platform Fonts saved', `${v.platformEnFontFamily} + ${v.platformBnFontFamily}`, 'success');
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
