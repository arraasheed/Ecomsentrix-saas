import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import {
  CustomerBroadcast,
  NotificationAutomationPrefs,
  TenantNotification,
  TenantNotificationType,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  getBrowserPushPermission,
  playNotificationChime,
  requestBrowserPushPermission,
  triggerBrowserPushNotification,
} from '../../../core/utils/push-sound.util';
import { TenantAdminService } from '../services/tenant-admin.service';

type NotifPageTab = 'inbox' | 'automation' | 'customer_push';
type InboxTypeFilter = 'ALL' | TenantNotificationType;

@Component({
  selector: 'app-admin-notifications-page',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 text-xs">
      <!-- Page Header + Mode Switcher -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
            {{ i18n.bi('Push & Automation Notifications', 'পুশ ও অটোমেশন নোটিফিকেশন') }}
          </h1>
          <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
            {{ i18n.bi(
              'Real-time order, fraud shield & low-stock alerts plus direct customer push announcements.',
              'অর্ডার, ফ্রড শিল্ড ও স্টক অ্যালার্ট এবং স্টোরফ্রন্টের গ্রাহকদের কাছে সরাসরি অফার পুশ পাঠান।'
            ) }}
          </p>
        </div>

        <div class="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.04] p-1">
          <button
            type="button"
            (click)="activeTab.set('inbox')"
            class="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-1.5"
            [class]="
              activeTab() === 'inbox'
                ? 'bg-white dark:bg-neutral-900 text-slate-950 dark:text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950'
            "
          >
            <mat-icon class="!text-[15px] !w-4 !h-4">notifications_active</mat-icon>
            <span>{{ i18n.bi('Inbox', 'ইনবক্স') }}</span>
            @if (tenantAdmin.unreadNotificationCount() > 0) {
              <span class="rounded-full bg-[#ea580c] px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                {{ tenantAdmin.unreadNotificationCount() }}
              </span>
            }
          </button>

          <button
            type="button"
            (click)="activeTab.set('automation')"
            class="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-1.5"
            [class]="
              activeTab() === 'automation'
                ? 'bg-white dark:bg-neutral-900 text-slate-950 dark:text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950'
            "
          >
            <mat-icon class="!text-[15px] !w-4 !h-4">tune</mat-icon>
            <span>{{ i18n.bi('Automation & Sound', 'অটোমেশন ও সাউন্ড') }}</span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('customer_push')"
            class="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-1.5"
            [class]="
              activeTab() === 'customer_push'
                ? 'bg-white dark:bg-neutral-900 text-slate-950 dark:text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950'
            "
          >
            <mat-icon class="!text-[15px] !w-4 !h-4">campaign</mat-icon>
            <span>{{ i18n.bi('Customer Push', 'কাস্টমার পুশ') }} ({{ activeBroadcastCount() }})</span>
          </button>
        </div>
      </div>

      <!-- Summary KPI Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 p-4">
          <p class="text-[11px] font-medium text-slate-500 dark:text-neutral-400">{{ i18n.bi('Unread Alerts', 'অপঠিত অ্যালার্ট') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-[#ea580c] tabular-nums">{{ tenantAdmin.unreadNotificationCount() }}</p>
        </div>
        <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 p-4">
          <p class="text-[11px] font-medium text-slate-500 dark:text-neutral-400">{{ i18n.bi('Browser Push', 'ব্রাউজার পুশ') }}</p>
          <p
            class="mt-1 font-mono text-sm font-bold uppercase"
            [class]="pushPermission() === 'granted' ? 'text-emerald-600' : 'text-amber-600'"
          >
            {{ pushPermission() }}
          </p>
        </div>
        <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 p-4">
          <p class="text-[11px] font-medium text-slate-500 dark:text-neutral-400">{{ i18n.bi('Sound Alert', 'সাউন্ড অ্যালার্ট') }}</p>
          <p class="mt-1 font-mono text-sm font-bold text-slate-950 dark:text-white">
            {{ prefsForm.controls.soundAlertEnabled.value ? i18n.bi('ENABLED', 'চালু') : i18n.bi('MUTED', 'বন্ধ') }}
          </p>
        </div>
        <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 p-4">
          <p class="text-[11px] font-medium text-slate-500 dark:text-neutral-400">{{ i18n.bi('Active Storefront Pushes', 'লাইভ কাস্টমার পুশ') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">{{ activeBroadcastCount() }}</p>
        </div>
      </div>

      <!-- TAB 1: INBOX -->
      @if (activeTab() === 'inbox') {
        <div class="space-y-4">
          <!-- Full Message Reader Card (shown when clicked from Popover Bar or expanded from list) -->
          @if (focusedNotification(); as focused) {
            <div class="rounded-2xl border-2 border-[#032679]/35 dark:border-amber-400/40 bg-gradient-to-br from-blue-50/70 via-white to-orange-50/40 dark:from-neutral-900 dark:via-neutral-900/95 dark:to-amber-500/10 p-5 shadow-sm space-y-3">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <span
                    [class]="
                      'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-2xs ' +
                      badgeColorClass(focused.type)
                    "
                  >
                    <mat-icon class="!text-[20px] !w-5 !h-5">{{ typeIcon(focused.type) }}</mat-icon>
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="rounded-md bg-[#032679] dark:bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-bold text-white dark:text-slate-950">
                        {{ i18n.bi('FULL MESSAGE VIEW', 'বিস্তারিত নোটিফিকেশন') }}
                      </span>
                      <span class="rounded bg-slate-100 dark:bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:text-neutral-300">
                        {{ focused.type }}
                      </span>
                      <span
                        class="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold"
                        [class]="focused.isRead ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-orange-100 text-[#ea580c]'"
                      >
                        {{ focused.isRead ? i18n.bi('READ', 'পঠিত') : i18n.bi('UNREAD', 'অপঠিত') }}
                      </span>
                    </div>
                    <h2 class="mt-1.5 text-sm font-bold text-slate-950 dark:text-white">
                      {{ focused.title }}
                    </h2>
                    <p class="mt-1.5 text-xs text-slate-700 dark:text-neutral-200 leading-relaxed whitespace-pre-line">
                      {{ focused.body }}
                    </p>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  @if (!focused.isRead) {
                    <button
                      type="button"
                      (click)="markSingleRead(focused)"
                      class="inline-flex items-center gap-1 rounded-lg bg-[#032679] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">done</mat-icon>
                      <span>{{ i18n.bi('Mark Read', 'পঠিত করুন') }}</span>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="deleteSingleFromInbox(focused)"
                    class="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-50"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_outline</mat-icon>
                    <span>{{ i18n.bi('Delete', 'মুছুন') }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="clearFocusedNotification()"
                    class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">close</mat-icon>
                    <span>{{ i18n.bi('Close', 'বন্ধ করুন') }}</span>
                  </button>
                </div>
              </div>
            </div>
          }

          <div class="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 overflow-hidden">
            <!-- Queue Mode Switcher (Unread Queue vs Read History) + Category Filters -->
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 px-5 py-3.5">
              <div class="flex flex-wrap items-center gap-2">
                <!-- Unread Queue vs Read History Toggle -->
                <div class="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-white/[0.04] p-0.5">
                  <button
                    type="button"
                    (click)="setInboxView('unread')"
                    class="rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors flex items-center gap-1.5"
                    [class]="
                      inboxView() === 'unread'
                        ? 'bg-[#032679] text-white shadow-2xs dark:bg-amber-400 dark:text-slate-950'
                        : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950'
                    "
                  >
                    <span>{{ i18n.bi('Unread Queue', 'অপঠিত কিউ') }}</span>
                    <span class="rounded-full bg-white/20 dark:bg-black/15 px-1.5 py-0.2 font-mono text-[10px]">
                      {{ unreadCountInFilter() }}
                    </span>
                  </button>
                  <button
                    type="button"
                    (click)="setInboxView('history')"
                    class="rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors flex items-center gap-1.5"
                    [class]="
                      inboxView() === 'history'
                        ? 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950'
                    "
                  >
                    <span>{{ i18n.bi('Read History', 'পঠিত হিস্ট্রি') }}</span>
                    <span class="rounded-full bg-slate-200/70 dark:bg-white/15 px-1.5 py-0.2 font-mono text-[10px]">
                      {{ readCountInFilter() }}
                    </span>
                  </button>
                </div>

                <!-- Type Filter Pills -->
                <div class="flex flex-wrap gap-1.5">
                  @for (f of typeFilters; track f.key) {
                    <button
                      type="button"
                      (click)="typeFilter.set(f.key)"
                      class="rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors"
                      [class]="
                        typeFilter() === f.key
                          ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                          : 'border-slate-200 dark:border-white/15 text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-white/10'
                      "
                    >
                      {{ i18n.bi(f.en, f.bn) }}
                    </button>
                  }
                </div>
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="runLowStockScan()"
                  [disabled]="scanningStock()"
                  class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 disabled:opacity-50"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">inventory</mat-icon>
                  <span>{{ i18n.bi('Check Low Stock', 'লো-স্টক স্ক্যান') }}</span>
                </button>
              </div>
            </div>

            <!-- Select All & Bulk Action Bar -->
            @if (filteredInbox().length > 0) {
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.02] px-5 py-2.5">
                <label class="inline-flex items-center gap-2.5 cursor-pointer select-none font-semibold text-slate-800 dark:text-neutral-200">
                  <input
                    type="checkbox"
                    [checked]="isAllInboxSelected()"
                    (change)="toggleSelectAllInbox()"
                    class="h-4 w-4 rounded border-slate-300 accent-[#032679]"
                  />
                  <span>
                    {{ i18n.bi('Select All in View', 'সবগুলো সিলেক্ট করুন') }}
                    @if (selectedInboxIds().length > 0) {
                      <span class="ml-1 rounded-full bg-[#032679]/10 dark:bg-amber-400/20 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#032679] dark:text-amber-300">
                        {{ selectedInboxIds().length }} {{ i18n.bi('selected', 'টি সিলেক্টেড') }}
                      </span>
                    }
                  </span>
                </label>

                <div class="flex flex-wrap items-center gap-2">
                  @if (inboxView() === 'unread') {
                    <button
                      type="button"
                      (click)="markSelectedInboxRead()"
                      [disabled]="selectedInboxIds().length === 0"
                      class="inline-flex items-center gap-1 rounded-lg bg-[#032679] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">done_all</mat-icon>
                      <span>{{ i18n.bi('Mark Selected Read', 'সিলেক্টেড পঠিত করুন') }}</span>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="clearSelectedInbox()"
                    [disabled]="selectedInboxIds().length === 0"
                    class="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50/80 dark:bg-red-500/10 px-3 py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-100 disabled:opacity-40"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_sweep</mat-icon>
                    <span>{{ i18n.bi('Clear Selected', 'সিলেক্টেড মুছুন') }}</span>
                  </button>
                </div>
              </div>
            }

            @if (filteredInbox().length === 0) {
              <div class="p-12 text-center text-slate-500 dark:text-neutral-400">
                <mat-icon class="!text-[34px] text-slate-300 dark:text-neutral-600">notifications_paused</mat-icon>
                <p class="mt-2 font-semibold text-slate-800 dark:text-neutral-200">
                  {{
                    inboxView() === 'unread'
                      ? i18n.bi('No unread notifications in queue', 'অপঠিত কিউতে কোনো নোটিফিকেশন নেই')
                      : i18n.bi('No read notifications in history', 'পঠিত হিস্ট্রিতে কোনো নোটিফিকেশন নেই')
                  }}
                </p>
                <p class="mt-1 text-[11px]">
                  {{ i18n.bi('New orders, fraud shield alerts, billing approvals, and Super Admin pushes appear here in real time.', 'নতুন অর্ডার, ফ্রড অ্যালার্ট, বিলিং ও সুপার অ্যাডমিন পুশ বার্তা এখানে তাৎক্ষণিক দেখাবে।') }}
                </p>
              </div>
            } @else {
              <div class="divide-y divide-slate-100 dark:divide-white/10">
                @for (n of filteredInbox(); track n.id; let idx = $index) {
                  <div
                    class="flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition-colors"
                    [class]="
                      focusedNotifId() === n.id
                        ? 'bg-blue-50/70 dark:bg-amber-500/10'
                        : !n.isRead
                          ? 'bg-orange-50/45 dark:bg-orange-500/[0.06]'
                          : ''
                    "
                  >
                    <div class="flex items-start gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        [checked]="isInboxSelected(n.id)"
                        (change)="toggleInboxSelection(n.id)"
                        [attr.aria-label]="'Select ' + n.title"
                        class="mt-2 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#032679] cursor-pointer"
                      />

                      <span class="mt-1 inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-white/10 px-1.5 font-mono text-[10.5px] font-bold text-slate-700 dark:text-neutral-300 tabular-nums">
                        {{ idx + 1 < 10 ? '0' + (idx + 1) : idx + 1 }}
                      </span>

                      <span
                        [class]="
                          'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ' +
                          badgeColorClass(n.type)
                        "
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">{{ typeIcon(n.type) }}</mat-icon>
                      </span>
                      <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="rounded bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:text-neutral-300">
                            {{ n.type }}
                          </span>
                          @if (!n.isRead) {
                            <span class="h-2 w-2 rounded-full bg-[#ea580c]"></span>
                          }
                          <button
                            type="button"
                            (click)="inspectNotificationInReader(n)"
                            class="font-bold text-slate-950 dark:text-white hover:text-[#032679] dark:hover:text-amber-300 text-left transition-colors"
                          >
                            {{ n.title }}
                          </button>
                        </div>
                        <p class="mt-1 text-slate-600 dark:text-neutral-300 leading-relaxed">{{ n.body }}</p>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        (click)="inspectNotificationInReader(n)"
                        class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-[#032679] dark:text-amber-300 hover:bg-slate-50"
                      >
                        {{ i18n.bi('Read Full', 'বিস্তারিত') }}
                      </button>
                      @if (!n.isRead) {
                        <button
                          type="button"
                          (click)="markSingleRead(n)"
                          class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-100"
                        >
                          {{ i18n.bi('Mark Read', 'পঠিত') }}
                        </button>
                      }
                      <button
                        type="button"
                        (click)="deleteSingleFromInbox(n)"
                        [attr.aria-label]="i18n.bi('Delete notification', 'মুছুন')"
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

      <!-- TAB 2: AUTOMATION & SOUND / BROWSER PUSH -->
      @if (activeTab() === 'automation') {
        <div class="grid gap-6 lg:grid-cols-12">
          <form [formGroup]="prefsForm" (ngSubmit)="savePrefs()" class="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 p-6 space-y-4">
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
              {{ i18n.bi('Automated Alert Triggers', 'অটোমেটেড অ্যালার্ট ট্রিগারস') }}
            </h2>

            <div class="space-y-2.5">
              <label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3.5 cursor-pointer">
                <div>
                  <span class="font-semibold text-slate-950 dark:text-white block">{{ i18n.bi('Instant Sound Chime on New Alerts', 'নতুন অ্যালার্টে সাউন্ড চিম বাজান') }}</span>
                  <span class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Plays a crisp chime whenever a new order or critical notification arrives while Admin is open.', 'অ্যাডমিন প্যানেল খোলা থাকা অবস্থায় নতুন অর্ডার বা জরুরি নোটিফিকেশন এলে শব্দ করবে।') }}</span>
                </div>
                <input type="checkbox" formControlName="soundAlertEnabled" class="h-4 w-4 accent-[#ea580c]" />
              </label>

              <label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3.5 cursor-pointer">
                <div>
                  <span class="font-semibold text-slate-950 dark:text-white block">{{ i18n.bi('Desktop / Mobile Browser Push', 'ব্রাউজার পুশ নোটিফিকেশন') }}</span>
                  <span class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Show OS-level push banners even when switching browser tabs.', 'অন্য ট্যাবে থাকলেও ডেস্কটপ বা মোবাইলে পুশ নোটিফিকেশন দেখাবে।') }}</span>
                </div>
                <input type="checkbox" formControlName="browserPushEnabled" class="h-4 w-4 accent-[#ea580c]" />
              </label>

              <label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3.5 cursor-pointer">
                <span class="font-semibold text-slate-900 dark:text-neutral-100">{{ i18n.bi('New Checkout Order Alert', 'নতুন অর্ডার অ্যালার্ট') }}</span>
                <input type="checkbox" formControlName="notifyOnNewOrder" class="h-4 w-4 accent-slate-950" />
              </label>

              <label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3.5 cursor-pointer">
                <span class="font-semibold text-slate-900 dark:text-neutral-100">{{ i18n.bi('Fraud Shield Block & High-Risk Alert', 'ফ্রড শিল্ড ব্লক অ্যালার্ট') }}</span>
                <input type="checkbox" formControlName="notifyOnFraudBlock" class="h-4 w-4 accent-slate-950" />
              </label>

              <label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3.5 cursor-pointer">
                <span class="font-semibold text-slate-900 dark:text-neutral-100">{{ i18n.bi('Incomplete / Abandoned Lead Alert', 'অসম্পূর্ণ অর্ডার লিড অ্যালার্ট') }}</span>
                <input type="checkbox" formControlName="notifyOnIncompleteLead" class="h-4 w-4 accent-slate-950" />
              </label>

              <label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3.5 cursor-pointer">
                <span class="font-semibold text-slate-900 dark:text-neutral-100">{{ i18n.bi('Low Inventory Warning', 'লো স্টক অ্যালার্ট') }}</span>
                <input type="checkbox" formControlName="notifyOnLowStock" class="h-4 w-4 accent-slate-950" />
              </label>

              <label class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-3.5 cursor-pointer">
                <span class="font-semibold text-slate-900 dark:text-neutral-100">{{ i18n.bi('Platform & Billing Broadcasts', 'প্ল্যাটফর্ম ও বিলিং বার্তা') }}</span>
                <input type="checkbox" formControlName="notifyOnPlatformBroadcast" class="h-4 w-4 accent-slate-950" />
              </label>
            </div>

            <button
              type="submit"
              [disabled]="saving()"
              class="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 dark:bg-white px-5 py-2.5 font-semibold text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-50"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
              <span>{{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Automation Rules', 'অটোমেশন সেভ করুন') }}</span>
            </button>
          </form>

          <!-- Device Push Permission & Sound Test Card -->
          <div class="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 p-6 space-y-4">
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
              {{ i18n.bi('Device Push & Audio Diagnostics', 'ডিভাইস পুশ ও সাউন্ড টেস্ট') }}
            </h2>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400 leading-relaxed">
              {{ i18n.bi(
                'Enable browser push permission on this device so order & fraud notifications appear cleanly even if the tab is minimized.',
                'এই ডিভাইসে ব্রাউজার পুশ পারমিশন চালু রাখলে ট্যাব মিনিমাইজ থাকলেও অর্ডার অ্যালার্ট পাবেন।'
              ) }}
            </p>

            <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4 space-y-3">
              <div class="flex items-center justify-between">
                <span class="font-medium text-slate-700 dark:text-neutral-300">{{ i18n.bi('Permission Status', 'পারমিশন স্ট্যাটাস') }}</span>
                <span
                  class="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase"
                  [class]="pushPermission() === 'granted' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'"
                >
                  {{ pushPermission() }}
                </span>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  (click)="enableDevicePush()"
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">notifications</mat-icon>
                  <span>{{ i18n.bi('Enable Push', 'পুশ চালু করুন') }}</span>
                </button>
                <button
                  type="button"
                  (click)="testChimeAndPush()"
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-3 py-2 font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-100"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">volume_up</mat-icon>
                  <span>{{ i18n.bi('Test Alert', 'টেস্ট অ্যালার্ট') }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- TAB 3: CUSTOMER PUSH BROADCASTS -->
      @if (activeTab() === 'customer_push') {
        <div class="grid gap-6 lg:grid-cols-12">
          <form [formGroup]="broadcastForm" (ngSubmit)="publishCustomerBroadcast()" class="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 p-6 space-y-4">
            <h2 class="text-sm font-bold text-slate-950 dark:text-white">
              {{ i18n.bi('Send Push to Storefront Visitors', 'গ্রাহকদের কাছে স্টোর পুশ পাঠান') }}
            </h2>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400 leading-relaxed">
              {{ i18n.bi(
                'Published announcements appear instantly inside your storefront Notification Bell drawer and trigger browser push for opted-in shoppers.',
                'এখান থেকে পাবলিশ করলে স্টোরফ্রন্টের নোটিফিকেশন বেলে সাথে সাথে দেখাবে এবং গ্রাহক পুশ পাবেন।'
              ) }}
            </p>

            <label class="block font-medium text-slate-700 dark:text-neutral-300">
              <span>{{ i18n.bi('Badge Tag', 'ব্যাজ ট্যাগ') }}</span>
              <select formControlName="badgeText" class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-950 px-3 py-2">
                <option value="FLASH SALE">FLASH SALE</option>
                <option value="NEW ARRIVAL">NEW ARRIVAL</option>
                <option value="RESTOCK">RESTOCK</option>
                <option value="FREE DELIVERY">FREE DELIVERY</option>
                <option value="NOTICE">NOTICE</option>
              </select>
            </label>

            <label class="block font-medium text-slate-700 dark:text-neutral-300">
              <span>{{ i18n.bi('Headline *', 'শিরোনাম *') }}</span>
              <input
                formControlName="title"
                maxlength="120"
                [placeholder]="i18n.bi('e.g. Eid Flash Offer — Flat 20% Off Tonight!', 'যেমন: ঈদ ফ্ল্যাশ অফার — আজ রাতে ২০% ছাড়!')"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-950 px-3 py-2"
              />
            </label>

            <label class="block font-medium text-slate-700 dark:text-neutral-300">
              <span>{{ i18n.bi('Message Body *', 'বিস্তারিত বার্তা *') }}</span>
              <textarea
                formControlName="body"
                rows="3"
                maxlength="360"
                [placeholder]="i18n.bi('Use code EID20 at checkout before midnight...', 'চেকআউটে EID20 কোড ব্যবহার করে ছাড় নিন...')"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-950 px-3 py-2"
              ></textarea>
            </label>

            <div class="grid grid-cols-2 gap-3">
              <label class="block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Button Label', 'বাটন টেক্সট') }}</span>
                <input
                  formControlName="actionLabel"
                  maxlength="48"
                  placeholder="Shop Now"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-950 px-3 py-2"
                />
              </label>
              <label class="block font-medium text-slate-700 dark:text-neutral-300">
                <span>{{ i18n.bi('Target Link / Hash', 'টার্গেট লিংক') }}</span>
                <input
                  formControlName="actionUrl"
                  maxlength="300"
                  placeholder="#catalog"
                  class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-neutral-950 px-3 py-2 font-mono"
                />
              </label>
            </div>

            <button
              type="submit"
              [disabled]="broadcastForm.invalid || publishingBroadcast()"
              class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#ea580c] px-4 py-2.5 font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">send</mat-icon>
              <span>{{ publishingBroadcast() ? i18n.bi('Publishing...', 'পাঠানো হচ্ছে...') : i18n.bi('Publish Push Broadcast', 'কাস্টমার পুশ পাবলিশ করুন') }}</span>
            </button>
          </form>

          <!-- Broadcasts History List -->
          <div class="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/70 overflow-hidden">
            <div class="border-b border-slate-200/80 dark:border-white/10 px-5 py-3.5 flex items-center justify-between">
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Published Customer Broadcasts', 'প্রকাশিত কাস্টমার পুশ তালিকা') }}
              </h2>
              <span class="font-mono text-[11px] text-slate-500">{{ tenantAdmin.customerBroadcasts().length }}</span>
            </div>

            @if (tenantAdmin.customerBroadcasts().length === 0) {
              <p class="p-10 text-center text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('No customer push announcements published yet.', 'এখনও কোনো কাস্টমার পুশ পাবলিশ করা হয়নি।') }}
              </p>
            } @else {
              <div class="divide-y divide-slate-100 dark:divide-white/10">
                @for (b of tenantAdmin.customerBroadcasts(); track b.id) {
                  <div class="p-4 flex items-start justify-between gap-4">
                    <div class="space-y-1 min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        @if (b.badgeText) {
                          <span class="rounded bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-800">
                            {{ b.badgeText }}
                          </span>
                        }
                        <span
                          class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                          [class]="b.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'"
                        >
                          {{ b.active ? 'LIVE' : 'PAUSED' }}
                        </span>
                        <p class="font-bold text-slate-950 dark:text-white">{{ b.title }}</p>
                      </div>
                      <p class="text-slate-600 dark:text-neutral-300 leading-relaxed">{{ b.body }}</p>
                      @if (b.actionLabel) {
                        <p class="font-mono text-[10.5px] text-slate-500">
                          CTA: {{ b.actionLabel }} → {{ b.actionUrl || '#catalog' }}
                        </p>
                      }
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        (click)="toggleBroadcast(b)"
                        class="rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100"
                      >
                        {{ b.active ? i18n.bi('Pause', 'বিরতি') : i18n.bi('Go Live', 'চালু') }}
                      </button>
                      <button
                        type="button"
                        (click)="deleteBroadcast(b)"
                        aria-label="Delete broadcast"
                        class="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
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
    </div>
  `,
})
export class AdminNotificationsPage {
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);

  readonly activeTab = signal<NotifPageTab>('inbox');
  readonly inboxView = signal<'unread' | 'history'>('unread');
  readonly typeFilter = signal<InboxTypeFilter>('ALL');
  readonly focusedNotifId = signal<string | null>(null);
  readonly selectedInboxIds = signal<string[]>([]);
  readonly saving = signal(false);
  readonly scanningStock = signal(false);
  readonly publishingBroadcast = signal(false);
  readonly pushPermission = signal<'default' | 'granted' | 'denied' | 'unsupported'>(
    getBrowserPushPermission(),
  );

  readonly typeFilters: { key: InboxTypeFilter; en: string; bn: string }[] = [
    { key: 'ALL', en: 'All', bn: 'সব' },
    { key: 'NEW_ORDER', en: 'Orders', bn: 'অর্ডার' },
    { key: 'FRAUD_ALERT', en: 'Fraud Alerts', bn: 'ফ্রড অ্যালার্ট' },
    { key: 'LOW_STOCK', en: 'Low Stock', bn: 'স্টক' },
    { key: 'PLATFORM_BROADCAST', en: 'Platform Push', bn: 'প্ল্যাটফর্ম পুশ' },
    { key: 'BILLING_APPROVED', en: 'Billing', bn: 'বিলিং' },
  ];

  readonly prefsForm = this.fb.nonNullable.group({
    soundAlertEnabled: [true],
    browserPushEnabled: [false],
    notifyOnNewOrder: [true],
    notifyOnFraudBlock: [true],
    notifyOnIncompleteLead: [true],
    notifyOnLowStock: [true],
    notifyOnPlatformBroadcast: [true],
  });

  readonly broadcastForm = this.fb.nonNullable.group({
    badgeText: ['FLASH SALE'],
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
    body: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(360)]],
    actionLabel: ['Shop Now'],
    actionUrl: ['#catalog'],
  });

  readonly focusedNotification = computed<TenantNotification | null>(() => {
    const id = this.focusedNotifId();
    if (!id) return null;
    return this.tenantAdmin.notifications().find((n) => n.id === id) ?? null;
  });

  readonly typeFilteredAll = computed<TenantNotification[]>(() => {
    const f = this.typeFilter();
    const list = this.tenantAdmin.notifications();
    return f === 'ALL' ? list : list.filter((n) => n.type === f);
  });

  readonly unreadCountInFilter = computed(
    () => this.typeFilteredAll().filter((n) => !n.isRead).length,
  );

  readonly readCountInFilter = computed(
    () => this.typeFilteredAll().filter((n) => n.isRead).length,
  );

  readonly filteredInbox = computed<TenantNotification[]>(() => {
    const view = this.inboxView();
    return this.typeFilteredAll().filter((n) => (view === 'unread' ? !n.isRead : n.isRead));
  });

  readonly isAllInboxSelected = computed(() => {
    const visible = this.filteredInbox();
    if (visible.length === 0) return false;
    const sel = new Set(this.selectedInboxIds());
    return visible.every((n) => sel.has(n.id));
  });

  readonly activeBroadcastCount = computed(
    () => this.tenantAdmin.customerBroadcasts().filter((b) => b.active).length,
  );

  constructor() {
    this.route.queryParamMap.subscribe((params) => {
      const focusId = params.get('focus');
      if (focusId) {
        this.activeTab.set('inbox');
        this.focusedNotifId.set(focusId);
      }
    });

    effect(() => {
      const focusId = this.focusedNotifId();
      if (!focusId) return;
      const found = this.tenantAdmin.notifications().find((n) => n.id === focusId);
      if (found && !found.isRead) {
        void this.tenantAdmin.markNotificationRead(found);
      }
    });

    effect(() => {
      const prefs = this.saas.activeTenant()?.orderSettings?.notificationPrefs;
      if (!prefs) return;
      this.prefsForm.patchValue(
        {
          soundAlertEnabled: prefs.soundAlertEnabled ?? true,
          browserPushEnabled: prefs.browserPushEnabled ?? false,
          notifyOnNewOrder: prefs.notifyOnNewOrder ?? true,
          notifyOnFraudBlock: prefs.notifyOnFraudBlock ?? true,
          notifyOnIncompleteLead: prefs.notifyOnIncompleteLead ?? true,
          notifyOnLowStock: prefs.notifyOnLowStock ?? true,
          notifyOnPlatformBroadcast: prefs.notifyOnPlatformBroadcast ?? true,
        },
        { emitEvent: false },
      );
    });
  }

  setInboxView(mode: 'unread' | 'history'): void {
    this.inboxView.set(mode);
    this.selectedInboxIds.set([]);
  }

  isInboxSelected(id: string): boolean {
    return this.selectedInboxIds().includes(id);
  }

  toggleInboxSelection(id: string): void {
    this.selectedInboxIds.update((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  toggleSelectAllInbox(): void {
    const visibleIds = this.filteredInbox().map((n) => n.id);
    if (this.isAllInboxSelected()) {
      const visibleSet = new Set(visibleIds);
      this.selectedInboxIds.update((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      this.selectedInboxIds.update((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  async inspectNotificationInReader(n: TenantNotification): Promise<void> {
    this.focusedNotifId.set(n.id);
    this.selectedInboxIds.update((prev) => prev.filter((id) => id !== n.id));
    if (!n.isRead) {
      await this.tenantAdmin.markNotificationRead(n);
    }
  }

  clearFocusedNotification(): void {
    this.focusedNotifId.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { focus: null },
      queryParamsHandling: 'merge',
    });
  }

  async markSingleRead(n: TenantNotification): Promise<void> {
    this.selectedInboxIds.update((prev) => prev.filter((id) => id !== n.id));
    await this.tenantAdmin.markNotificationRead(n);
  }

  async markSelectedInboxRead(): Promise<void> {
    const sel = new Set(this.selectedInboxIds());
    if (sel.size === 0) return;
    const items = this.tenantAdmin.notifications().filter((n) => sel.has(n.id));
    this.selectedInboxIds.set([]);
    await this.tenantAdmin.markNotificationsRead(items);
  }

  async deleteSingleFromInbox(n: TenantNotification): Promise<void> {
    this.selectedInboxIds.update((prev) => prev.filter((id) => id !== n.id));
    if (this.focusedNotifId() === n.id) {
      this.clearFocusedNotification();
    }
    await this.tenantAdmin.deleteNotification(n);
  }

  async clearSelectedInbox(): Promise<void> {
    const sel = new Set(this.selectedInboxIds());
    if (sel.size === 0) return;
    const items = this.tenantAdmin.notifications().filter((n) => sel.has(n.id));
    this.selectedInboxIds.set([]);
    if (this.focusedNotifId() && sel.has(this.focusedNotifId()!)) {
      this.clearFocusedNotification();
    }
    await this.tenantAdmin.deleteNotifications(items);
  }

  typeIcon(type: TenantNotificationType): string {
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

  badgeColorClass(type: TenantNotificationType): string {
    switch (type) {
      case 'NEW_ORDER':
        return 'bg-emerald-50 text-emerald-700';
      case 'FRAUD_ALERT':
        return 'bg-red-50 text-red-600';
      case 'LOW_STOCK':
        return 'bg-amber-50 text-amber-700';
      case 'PLATFORM_BROADCAST':
        return 'bg-orange-50 text-[#ea580c]';
      case 'BILLING_APPROVED':
        return 'bg-blue-50 text-blue-700';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  async enableDevicePush(): Promise<void> {
    const res = await requestBrowserPushPermission();
    this.pushPermission.set(res);
    if (res === 'granted') {
      this.prefsForm.controls.browserPushEnabled.setValue(true);
      await this.savePrefs();
      triggerBrowserPushNotification(
        this.saas.activeTenant()?.name || 'Store Admin',
        'Push notifications are now active on this browser!',
        'push-enabled',
      );
    } else {
      this.toast.show(
        this.i18n.bi('Permission not granted', 'পারমিশন পাওয়া যায়নি'),
        this.i18n.bi('Allow notifications in your browser site settings.', 'ব্রাউজার সেটিংস থেকে নোটিফিকেশন Allow করুন।'),
        'warning',
      );
    }
  }

  testChimeAndPush(): void {
    playNotificationChime();
    triggerBrowserPushNotification(
      this.saas.activeTenant()?.name || 'Store Admin',
      this.i18n.bi('Test real-time order chime & push alert.', 'অর্ডার অ্যালার্ট সাউন্ড ও পুশ সঠিকভাবে কাজ করছে!'),
      'test-alert',
    );
    this.toast.show(
      this.i18n.bi('Test alert triggered', 'টেস্ট অ্যালার্ট পাঠানো হয়েছে'),
      this.i18n.bi('Chime played cleanly.', 'চিম সাউন্ড বাজানো হয়েছে।'),
      'default',
    );
  }

  async savePrefs(): Promise<void> {
    this.saving.set(true);
    try {
      const prefs: NotificationAutomationPrefs = this.prefsForm.getRawValue();
      await this.tenantAdmin.saveNotificationPrefs(prefs);
      this.toast.show(
        this.i18n.bi('Preferences saved', 'সেটিংস সংরক্ষিত হয়েছে'),
        this.i18n.bi('Notification automation rules updated.', 'অটোমেশন রুলস আপডেট হয়েছে।'),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'),
        err instanceof Error ? err.message : 'Unable to save preferences.',
        'danger',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async runLowStockScan(): Promise<void> {
    this.scanningStock.set(true);
    try {
      const count = await this.tenantAdmin.scanLowStockAlerts();
      if (count > 0) {
        playNotificationChime();
        this.toast.show(
          this.i18n.bi('Low stock alerts created', 'লো-স্টক অ্যালার্ট তৈরি হয়েছে'),
          `${count} low stock item(s) detected.`,
          'warning',
        );
      } else {
        this.toast.show(
          this.i18n.bi('Inventory healthy', 'স্টক পর্যাপ্ত আছে'),
          this.i18n.bi('All active products are above threshold.', 'সব প্রোডাক্টের স্টক পর্যাপ্ত রয়েছে।'),
          'success',
        );
      }
    } finally {
      this.scanningStock.set(false);
    }
  }

  async publishCustomerBroadcast(): Promise<void> {
    if (this.broadcastForm.invalid || this.publishingBroadcast()) return;
    this.publishingBroadcast.set(true);
    try {
      const raw = this.broadcastForm.getRawValue();
      await this.tenantAdmin.createCustomerBroadcast(raw);
      this.broadcastForm.patchValue({ title: '', body: '' });
      this.toast.show(
        this.i18n.bi('Customer push published', 'কাস্টমার পুশ প্রকাশিত হয়েছে'),
        this.i18n.bi('Now visible on your storefront notification bell.', 'স্টোরফ্রন্টের নোটিফিকেশন বেলে দেখা যাচ্ছে।'),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Publish failed', 'পাবলিশ ব্যর্থ'),
        err instanceof Error ? err.message : 'Unable to publish broadcast.',
        'danger',
      );
    } finally {
      this.publishingBroadcast.set(false);
    }
  }

  async toggleBroadcast(b: CustomerBroadcast): Promise<void> {
    try {
      await this.tenantAdmin.toggleCustomerBroadcast(b);
    } catch (err) {
      this.toast.show('Update failed', err instanceof Error ? err.message : 'Error', 'danger');
    }
  }

  async deleteBroadcast(b: CustomerBroadcast): Promise<void> {
    try {
      await this.tenantAdmin.deleteCustomerBroadcast(b);
      this.toast.show('Broadcast deleted', b.title, 'default');
    } catch (err) {
      this.toast.show('Delete failed', err instanceof Error ? err.message : 'Error', 'danger');
    }
  }
}
