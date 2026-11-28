import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BtnBubbles } from '../../../../shared/ui/btn-bubbles';
import {
  CustomerVerificationItem,
  FraudCustomerProfile,
  FraudDecisionAction,
  FraudShieldService,
  VerificationChannelType,
} from '../../services/fraud-shield.service';

type DrawerTab = 'overview' | 'signals' | 'orders' | 'verification' | 'activity';

@Component({
  selector: 'app-fraud-shield-customer-drawer',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (profile(); as p) {
      <div
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 flex justify-end transition-opacity"
      >
        <button
          type="button"
          aria-label="Close customer details"
          (click)="closed.emit()"
          class="absolute inset-0 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px] cursor-default"
        ></button>
        <aside
          class="relative z-10 flex h-full w-full max-w-[680px] flex-col bg-white dark:bg-[#0c1018] border-l border-slate-200 dark:border-white/12 shadow-2xl overflow-hidden text-xs"
        >
          <!-- Drawer Top Header -->
          <div class="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 px-6 py-4">
            <div>
              <h2 class="text-base font-bold tracking-tight text-slate-950 dark:text-white">
                {{ i18n.bi('Customer Details', 'কাস্টমার বিবরণ') }}
              </h2>
              <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Complete customer profile, risk analysis and review actions.', 'সম্পূর্ণ কাস্টমার প্রোফাইল, ঝুঁকি বিশ্লেষণ ও রিভিউ অ্যাকশন।') }}
              </p>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              aria-label="Close drawer"
              class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 text-slate-500 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <!-- Scrollable Content -->
          <div class="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <!-- Profile Identity + Risk Score Banner -->
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div class="sm:col-span-8 flex items-center gap-3.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50/75 dark:bg-white/[0.04] p-3.5">
                <div class="flex h-12 w-12 items-center justify-center rounded-full bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
                  <mat-icon class="!text-[24px] !w-6 !h-6">person_outline</mat-icon>
                </div>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-sm font-bold text-slate-950 dark:text-white truncate">{{ p.name }}</span>
                    <span
                      class="inline-flex items-center gap-1 text-[11px] font-semibold"
                      [class]="
                        p.riskLevel === 'HIGH'
                          ? 'text-red-600 dark:text-red-400'
                          : p.riskLevel === 'MEDIUM'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      "
                    >
                      <mat-icon class="!text-[13px] !w-3.5 !h-3.5">
                        {{ p.riskLevel === 'HIGH' ? 'gpp_bad' : p.riskLevel === 'MEDIUM' ? 'warning_amber' : 'verified_user' }}
                      </mat-icon>
                      {{ p.riskLevel === 'HIGH' ? 'High Risk' : p.riskLevel === 'MEDIUM' ? 'Medium Risk' : 'Low Risk' }}
                    </span>
                    <span class="text-slate-300 dark:text-white/20">·</span>
                    <span class="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {{ p.queueStatus }}
                    </span>
                  </div>
                  <p class="mt-1 font-mono text-[11px] text-slate-500 dark:text-neutral-400 tabular-nums">
                    Customer ID: {{ p.customerId }} <span class="mx-1 text-slate-300 dark:text-white/20">|</span> Order: {{ p.orderId }}
                  </p>
                </div>
              </div>

              <div class="sm:col-span-4 flex flex-col justify-center rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50/75 dark:bg-white/[0.04] px-4 py-3">
                <div class="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-neutral-400">
                  <span>{{ i18n.bi('Risk Score', 'রিস্ক স্কোর') }}</span>
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 opacity-60">info_outline</mat-icon>
                </div>
                <div class="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                  <span
                    class="text-2xl font-extrabold"
                    [class]="
                      p.riskScore >= 75
                        ? 'text-red-600 dark:text-red-400'
                        : p.riskScore >= 50
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    "
                  >
                    {{ p.riskScore }}
                  </span>
                  <span class="text-xs font-semibold text-slate-400 dark:text-neutral-500">/100</span>
                </div>
              </div>
            </div>

            <!-- 5 Drawer Navigation Tabs -->
            <div class="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-100/75 dark:bg-white/[0.04] p-1">
              @for (tab of drawerTabs(); track tab.id) {
                <button
                  type="button"
                  (click)="activeTab.set(tab.id)"
                  class="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-all whitespace-nowrap"
                  [class]="
                    activeTab() === tab.id
                      ? 'custom-curved-btn gradient-brand text-white shadow-xs'
                      : 'text-slate-600 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white'
                  "
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">{{ tab.icon }}</mat-icon>
                  <span>{{ tab.label }}</span>
                </button>
              }
            </div>

            <!-- TAB 1: OVERVIEW -->
            @if (activeTab() === 'overview') {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <!-- Customer Information -->
                <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-4 space-y-3">
                  <div class="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-orange-400">badge</mat-icon>
                    <span>{{ i18n.bi('Customer Information', 'কাস্টমার তথ্য') }}</span>
                  </div>
                  <div class="space-y-2 text-[11.5px]">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Phone</span>
                      <div class="flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        <span>{{ p.maskedPhone }}</span>
                        <button
                          type="button"
                          (click)="copyText(p.phone, 'Phone')"
                          class="text-slate-400 hover:text-[#ea580c] transition-colors"
                          title="Copy phone"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                        </button>
                      </div>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Email</span>
                      <div class="flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-white">
                        <span class="truncate max-w-[150px]">{{ p.email }}</span>
                        <button
                          type="button"
                          (click)="copyText(p.email, 'Email')"
                          class="text-slate-400 hover:text-[#ea580c] transition-colors"
                          title="Copy email"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                        </button>
                      </div>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Name</span>
                      <span class="font-semibold text-slate-900 dark:text-white">{{ p.name }}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Location (IP)</span>
                      <span class="font-semibold text-slate-900 dark:text-white">{{ p.locationIp }}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Network</span>
                      <span class="font-semibold text-slate-900 dark:text-white">{{ p.networkIsp }}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-slate-500 dark:text-neutral-400">Device</span>
                      <span class="font-semibold text-slate-900 dark:text-white">{{ p.deviceLabel }}</span>
                    </div>
                  </div>
                </div>

                <!-- Risk Summary -->
                <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-4 space-y-3">
                  <div class="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#ea580c] dark:text-orange-400">gpp_maybe</mat-icon>
                    <span>{{ i18n.bi('Risk Summary', 'ঝুঁকি সারসংক্ষেপ') }}</span>
                  </div>
                  <div class="space-y-2">
                    @for (sig of p.signals; track sig.id) {
                      <div class="flex items-start justify-between gap-2 text-[11.5px]">
                        <div class="flex items-start gap-1.5 min-w-0">
                          <mat-icon
                            class="!text-[15px] !w-[15px] !h-[15px] mt-0.5 shrink-0"
                            [class]="
                              sig.severity === 'HIGH'
                                ? 'text-red-500'
                                : sig.severity === 'MEDIUM'
                                  ? 'text-amber-500'
                                  : 'text-sky-500'
                            "
                          >
                            {{ sig.severity === 'HIGH' ? 'cancel' : sig.severity === 'MEDIUM' ? 'warning' : 'info' }}
                          </mat-icon>
                          <span class="text-slate-700 dark:text-neutral-200 leading-snug">{{ sig.label }}</span>
                        </div>
                        <span
                          class="text-[10.5px] font-bold shrink-0"
                          [class]="
                            sig.severity === 'HIGH'
                              ? 'text-red-600 dark:text-red-400'
                              : sig.severity === 'MEDIUM'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-sky-600 dark:text-sky-400'
                          "
                        >
                          {{ sig.severity === 'HIGH' ? 'High' : sig.severity === 'MEDIUM' ? 'Medium' : 'Low' }}
                        </span>
                      </div>
                    }
                  </div>
                </div>

                <!-- Verification Status -->
                <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-4 space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <mat-icon class="!text-[16px] !w-4 !h-4 text-emerald-600 dark:text-emerald-400">verified_user</mat-icon>
                      <span>{{ i18n.bi('Verification Status', 'ভেরিফিকেশন স্ট্যাটাস') }}</span>
                    </div>
                    <button
                      type="button"
                      (click)="openVerifyModal.emit(p)"
                      class="text-[11px] font-semibold text-[#ea580c] dark:text-orange-400 hover:underline"
                    >
                      {{ i18n.bi('Verify Customer', 'ভেরিফাই করুন') }}
                    </button>
                  </div>
                  <div class="space-y-2.5 text-[11.5px]">
                    @for (v of localVerifications(); track v.channel) {
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-medium text-slate-700 dark:text-neutral-200">{{ v.label }}</span>
                        <div class="flex items-center gap-2">
                          <span
                            class="font-semibold text-[11px]"
                            [class]="
                              v.status === 'Verified'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : v.status === 'Verification sent'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-neutral-400'
                            "
                          >
                            {{ v.status }}
                          </span>
                          @if (v.status === 'Not verified' || v.status === 'Expired') {
                            <button
                              type="button"
                              (click)="triggerChannelSend(v.channel)"
                              class="rounded-md bg-[#032679] dark:bg-orange-500 px-2 py-0.5 text-[10.5px] font-semibold text-white hover:opacity-90 transition-opacity"
                            >
                              Send
                            </button>
                          } @else {
                            <span class="font-mono text-[10.5px] text-slate-400 dark:text-neutral-500 tabular-nums">
                              {{ v.timestampLabel }}
                            </span>
                          }
                        </div>
                      </div>
                    }
                  </div>
                </div>

                <!-- Order Summary -->
                <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-4 space-y-3">
                  <div class="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-orange-400">shopping_cart</mat-icon>
                    <span>{{ i18n.bi('Order Summary', 'অর্ডার সারসংক্ষেপ') }}</span>
                  </div>
                  <div class="space-y-2 text-[11.5px] tabular-nums">
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Total Orders</span>
                      <span class="font-mono font-bold text-slate-900 dark:text-white">{{ p.orderSummary.totalOrders }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Delivered</span>
                      <span class="font-mono font-bold text-emerald-600 dark:text-emerald-400">{{ p.orderSummary.delivered }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Returned / Failed</span>
                      <span class="font-mono font-bold text-red-600 dark:text-red-400">{{ p.orderSummary.returnedFailed }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Last Order</span>
                      <span class="font-mono font-semibold text-slate-800 dark:text-neutral-200">{{ p.orderSummary.lastOrderLabel }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">Courier</span>
                      <span class="font-semibold text-slate-900 dark:text-white">{{ p.orderSummary.courier }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-slate-500 dark:text-neutral-400">COD Amount</span>
                      <span class="font-mono font-bold text-slate-950 dark:text-white">৳ {{ p.orderSummary.codAmountBdt | number }}</span>
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- TAB 2: RISK SIGNALS -->
            @if (activeTab() === 'signals') {
              <div class="rounded-xl border border-slate-200/80 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/10 bg-white dark:bg-white/[0.03]">
                @for (sig of p.signals; track sig.id) {
                  <div class="flex items-center justify-between gap-3 px-4 py-3">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <mat-icon
                        class="!text-[18px] !w-[18px] !h-[18px] shrink-0"
                        [class]="
                          sig.severity === 'HIGH'
                            ? 'text-red-500'
                            : sig.severity === 'MEDIUM'
                              ? 'text-amber-500'
                              : 'text-sky-500'
                        "
                      >
                        {{ sig.severity === 'HIGH' ? 'error' : sig.severity === 'MEDIUM' ? 'warning' : 'info' }}
                      </mat-icon>
                      <div class="min-w-0">
                        <p class="font-semibold text-slate-900 dark:text-white">{{ sig.label }}</p>
                        <p class="text-[11px] text-slate-500 dark:text-neutral-400">Category: {{ sig.category.replace('_', ' / ') }}</p>
                      </div>
                    </div>
                    <span
                      class="font-semibold text-[11px]"
                      [class]="
                        sig.severity === 'HIGH'
                          ? 'text-red-600 dark:text-red-400'
                          : sig.severity === 'MEDIUM'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-sky-600 dark:text-sky-400'
                      "
                    >
                      {{ sig.severity }}
                    </span>
                  </div>
                }
              </div>
            }

            <!-- TAB 3: ORDERS -->
            @if (activeTab() === 'orders') {
              <div class="rounded-xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-white dark:bg-white/[0.03]">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] text-[11px] text-slate-500 dark:text-neutral-400">
                      <th class="px-4 py-2.5 font-semibold">Order ID</th>
                      <th class="px-4 py-2.5 font-semibold">Date</th>
                      <th class="px-4 py-2.5 font-semibold">Courier</th>
                      <th class="px-4 py-2.5 font-semibold text-right">COD</th>
                      <th class="px-4 py-2.5 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200/70 dark:divide-white/10 text-[11.5px] tabular-nums">
                    @for (ord of p.orders; track ord.orderId) {
                      <tr>
                        <td class="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-white">{{ ord.orderId }}</td>
                        <td class="px-4 py-2.5 text-slate-500 dark:text-neutral-400">{{ ord.dateLabel }}</td>
                        <td class="px-4 py-2.5 text-slate-700 dark:text-neutral-200">{{ ord.courier }}</td>
                        <td class="px-4 py-2.5 font-mono font-semibold text-right text-slate-900 dark:text-white">৳ {{ ord.codAmountBdt | number }}</td>
                        <td class="px-4 py-2.5 text-right font-semibold" [class]="ord.status === 'Delivered' ? 'text-emerald-600 dark:text-emerald-400' : ord.status === 'Returned' || ord.status === 'Failed' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'">
                          {{ ord.status }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            <!-- TAB 4: VERIFICATION -->
            @if (activeTab() === 'verification') {
              <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-4 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <p class="font-bold text-slate-900 dark:text-white">
                    {{ i18n.bi('Customer Verification Channels', 'কাস্টমার ভেরিফিকেশন চ্যানেল') }}
                  </p>
                  <button
                    type="button"
                    (click)="openVerifyModal.emit(p)"
                    class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white hover:border-[#ea580c] transition-colors"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-[#ea580c]">verified_user</mat-icon>
                    <span>{{ i18n.bi('Open Verify Modal', 'ভেরিফাই মডাল খুলুন') }}</span>
                  </button>
                </div>
                <div class="divide-y divide-slate-200/70 dark:divide-white/10">
                  @for (v of localVerifications(); track v.channel) {
                    <div class="flex items-center justify-between py-2.5">
                      <div>
                        <p class="font-semibold text-slate-900 dark:text-white">{{ v.label }}</p>
                        <p class="text-[11px] text-slate-500 dark:text-neutral-400">Last update: {{ v.timestampLabel }}</p>
                      </div>
                      <div class="flex items-center gap-2">
                        <span class="font-semibold text-[11px]" [class]="v.status === 'Verified' ? 'text-emerald-600 dark:text-emerald-400' : v.status === 'Verification sent' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-neutral-400'">
                          {{ v.status }}
                        </span>
                        <button
                          type="button"
                          (click)="triggerChannelSend(v.channel)"
                          class="rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
                        >
                          {{ v.status === 'Verification sent' ? 'Resend' : 'Send' }}
                        </button>
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- TAB 5: ACTIVITY LOG -->
            @if (activeTab() === 'activity') {
              <div class="rounded-xl border border-slate-200/80 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/10 bg-white dark:bg-white/[0.03]">
                @for (act of p.activityLog; track act.id) {
                  <div class="px-4 py-3 space-y-0.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-slate-900 dark:text-white">{{ act.action }}</span>
                      <span class="font-mono text-[10.5px] text-slate-400 dark:text-neutral-500 tabular-nums">{{ act.timestamp }}</span>
                    </div>
                    <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                      {{ act.actor }}@if (act.note) { · {{ act.note }} }
                    </p>
                  </div>
                }
              </div>
            }

            <!-- Decision Control Card -->
            <form
              [formGroup]="decisionForm"
              (ngSubmit)="submitDecision()"
              class="rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50/75 dark:bg-white/[0.04] p-4 space-y-3"
            >
              <div class="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-orange-400">gavel</mat-icon>
                <span>{{ i18n.bi('Decision', 'সিদ্ধান্ত') }}</span>
              </div>

              <div class="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  (click)="selectedDecision.set('ALLOW')"
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-all"
                  [class]="
                    selectedDecision() === 'ALLOW'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                      : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-neutral-200 hover:border-emerald-400'
                  "
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">check</mat-icon>
                  <span>Allow</span>
                </button>
                <button
                  type="button"
                  (click)="selectedDecision.set('REVIEW')"
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-all"
                  [class]="
                    selectedDecision() === 'REVIEW'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/40'
                      : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-neutral-200 hover:border-amber-400'
                  "
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">visibility</mat-icon>
                  <span>Review</span>
                </button>
                <button
                  type="button"
                  (click)="selectedDecision.set('BLOCK')"
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-all"
                  [class]="
                    selectedDecision() === 'BLOCK'
                      ? 'border-red-500 bg-red-50 dark:bg-red-500/20 text-red-700 dark:text-red-300 ring-1 ring-red-500/40'
                      : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-neutral-200 hover:border-red-400'
                  "
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">block</mat-icon>
                  <span>Block</span>
                </button>
              </div>

              <label class="block">
                <span class="block text-[11px] font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  {{ i18n.bi('Review Note (Optional)', 'রিভিউ নোট (ঐচ্ছিক)') }}
                </span>
                <textarea
                  formControlName="note"
                  rows="2"
                  placeholder="Add a note about this customer or decision..."
                  class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-neutral-500 focus:border-[#ea580c] focus:outline-none"
                ></textarea>
              </label>

              <div class="flex justify-end">
                <button
                  type="submit"
                  class="custom-curved-btn gradient-brand min-h-[38px] px-5 text-xs"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[16px] !w-4 !h-4">check</mat-icon>
                    <span>{{ i18n.bi('Save Decision', 'সিদ্ধান্ত সেভ করুন') }}</span>
                  </span>
                </button>
              </div>
            </form>
          </div>
        </aside>
      </div>
    }
  `,
})
export class FraudShieldCustomerDrawer {
  readonly i18n = inject(AdminI18nService);
  private readonly shield = inject(FraudShieldService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly profile = input<FraudCustomerProfile | null>(null);
  readonly closed = output<void>();
  readonly decisionSaved = output<{ decision: FraudDecisionAction; note: string }>();
  readonly openVerifyModal = output<FraudCustomerProfile>();

  readonly activeTab = signal<DrawerTab>('overview');
  readonly selectedDecision = signal<FraudDecisionAction>('REVIEW');
  readonly localVerifications = signal<CustomerVerificationItem[]>([]);

  readonly decisionForm = this.fb.nonNullable.group({
    note: [''],
  });

  readonly drawerTabs = computed<{ id: DrawerTab; label: string; icon: string }[]>(() => {
    const p = this.profile();
    return [
      { id: 'overview', label: 'Overview', icon: 'dashboard' },
      { id: 'signals', label: `Risk Signals (${p?.signals.length ?? 0})`, icon: 'layers' },
      { id: 'orders', label: `Orders (${p?.orders.length ?? 0})`, icon: 'shopping_bag' },
      { id: 'verification', label: 'Verification', icon: 'verified_user' },
      { id: 'activity', label: 'Activity Log', icon: 'history' },
    ];
  });

  constructor() {
    effect(() => {
      const p = this.profile();
      if (p) {
        this.activeTab.set('overview');
        this.selectedDecision.set(
          p.queueStatus === 'Allowed' ? 'ALLOW' : p.queueStatus === 'Blocked' ? 'BLOCK' : 'REVIEW',
        );
        this.localVerifications.set([...p.verifications]);
        this.decisionForm.reset({ note: '' });
      }
    });
  }

  copyText(val: string, label: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
      this.toast.show(`${label} copied`, val, 'default');
    }
  }

  async triggerChannelSend(channel: VerificationChannelType): Promise<void> {
    const p = this.profile();
    if (!p) return;
    try {
      const res = await this.shield.sendVerificationOtp({
        phone: p.phone,
        channel,
        orderRef: p.orderId,
      });
      if (!res.sent) {
        this.toast.show('Verification unavailable', res.message, 'warning');
        return;
      }
      const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      this.localVerifications.update((list) =>
        list.map((v) =>
          v.channel === channel ? { ...v, status: 'Verification sent', timestampLabel: `Today, ${nowTime}` } : v,
        ),
      );
      this.toast.show('Verification dispatched', res.message, 'success');
    } catch (err) {
      this.toast.show(
        'Send failed',
        err instanceof Error ? err.message : 'Unable to send OTP.',
        'danger',
      );
    }
  }

  submitDecision(): void {
    this.decisionSaved.emit({
      decision: this.selectedDecision(),
      note: this.decisionForm.getRawValue().note.trim(),
    });
  }
}
