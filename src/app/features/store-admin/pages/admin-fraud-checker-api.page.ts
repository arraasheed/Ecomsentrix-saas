import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { FraudCheckResult } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { TenantAdminService } from '../services/tenant-admin.service';

@Component({
  selector: 'app-admin-fraud-checker-api-page',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 text-xs">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-xl font-bold tracking-tight text-zinc-950">
              {{ i18n.bi('Fraud Checker API', 'ফ্রড চেকার এপিআই') }}
            </h1>
            <span class="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              {{ i18n.bi('BUILT-IN 4-SOURCE ENGINE', 'বিল্ট-ইন ৪-সোর্স ইঞ্জিন') }}
            </span>
          </div>
          <p class="mt-1 text-xs text-zinc-500">
            {{ i18n.bi('Platform-managed live courier ratio checking across multiple BD courier data sources with automatic guest rotation & instant checkout detection.', 'অতিরিক্ত এক্সটার্নাল কী ছাড়াই লাইভ কুরিয়ার রেশিও চেক ও ১১-ডিজিট ইনস্ট্যান্ট ফ্রড ডিটেকশন হাব।') }}
          </p>
        </div>

        <div class="flex items-center gap-2">
          <a
            routerLink="/admin/fraud-shield"
            class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 font-medium text-zinc-800 hover:bg-zinc-100"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">shield</mat-icon>
            <span>{{ i18n.bi('IP & Device Shield', 'IP ও ডিভাইস শিল্ড') }}</span>
          </a>
          <a
            routerLink="/admin/settings/fraud-check"
            class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-2 font-medium text-white hover:bg-zinc-800"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">vpn_key</mat-icon>
            <span>{{ i18n.bi('External Custom API Format', 'কাস্টম এক্সটার্নাল API সেটআপ') }}</span>
          </a>
        </div>
      </div>

      <!-- KPI Summary Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Live Checkout Auto-Check', 'লাইভ চেকআউট অটো-চেক') }}</p>
          <p class="mt-1 font-mono text-lg font-bold" [class]="saas.activeTenant()?.fraudPublicConfig?.autoCheckOnCheckout ? 'text-emerald-700' : 'text-zinc-500'">
            {{ saas.activeTenant()?.fraudPublicConfig?.autoCheckOnCheckout ? i18n.bi('ACTIVE', 'সক্রিয়') : i18n.bi('PAUSED', 'বন্ধ') }}
          </p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Min Safe Success Rate', 'ন্যূনতম নিরাপদ হার') }}</p>
          <p class="mt-1 font-mono text-lg font-bold text-zinc-950 tabular-nums">
            {{ saas.activeTenant()?.fraudPublicConfig?.minSafeSuccessRate ?? 65 }}%
          </p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Blocked Identifiers', 'ব্লকড তালিকা') }}</p>
          <p class="mt-1 font-mono text-lg font-bold text-zinc-950 tabular-nums">
            {{ saas.activeTenant()?.fraudPublicConfig?.blockedHashes?.length ?? 0 }}
          </p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Store Orders Checked', 'মোট অর্ডার যাচাই') }}</p>
          <p class="mt-1 font-mono text-lg font-bold text-zinc-950 tabular-nums">
            {{ tenantAdmin.orders().length | number }}
          </p>
        </div>
      </div>

      <!-- Quick Live Tester Card -->
      <div class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-bold text-zinc-950">
              {{ i18n.bi('Instant 11-Digit Courier Fraud Lookup', '১১-ডিজিট নম্বর ইনস্ট্যান্ট ফ্রড চেকার') }}
            </h2>
            <p class="text-[11px] text-zinc-500">
              {{ i18n.bi('Enter any Bangladesh mobile number (01XXXXXXXXX) to preview courier success & cancellation metrics.', 'যেকোনো ১১-ডিজিট বাংলাদেশি মোবাইল নম্বর দিয়ে কুরিয়ার ডেলিভারি ও ক্যানসেল রেশিও যাচাই করুন।') }}
            </p>
          </div>
        </div>

        <form [formGroup]="lookupForm" (ngSubmit)="runLookup()" class="flex flex-col sm:flex-row gap-2.5 max-w-xl">
          <input
            formControlName="phone"
            placeholder="017XXXXXXXX"
            class="flex-1 rounded-lg border border-zinc-200 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
          />
          <button
            type="submit"
            [disabled]="lookupForm.invalid || loading()"
            class="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-5 py-2.5 font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">search</mat-icon>
            <span>{{ loading() ? i18n.bi('Checking...', 'যাচাই হচ্ছে...') : i18n.bi('Check Number', 'চেক করুন') }}</span>
          </button>
        </form>

        @if (result(); as res) {
          <div class="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-3 max-w-2xl">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
              <div class="flex items-center gap-3">
                <span
                  class="font-mono text-2xl font-bold tabular-nums"
                  [class]="res.successRate < (saas.activeTenant()?.fraudPublicConfig?.minSafeSuccessRate ?? 65) ? 'text-red-600' : 'text-emerald-700'"
                >
                  {{ res.successRate }}% {{ i18n.bi('Success', 'সফলতা') }}
                </span>
                <span class="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
                  {{ res.riskLevel }} RISK
                </span>
              </div>
              <span class="font-mono text-[11px] text-zinc-500">{{ res.source }}</span>
            </div>

            <div class="grid gap-2 sm:grid-cols-2">
              @for (c of res.couriers; track c.name) {
                <div class="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2">
                  <span class="font-semibold text-zinc-900">{{ c.name }}</span>
                  <span class="font-mono tabular-nums text-zinc-700">
                    {{ c.delivered }}/{{ c.total }} ({{ c.successRate }}%)
                  </span>
                </div>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class AdminFraudCheckerApiPage {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly fb = inject(FormBuilder);

  readonly loading = signal(false);
  readonly result = signal<FraudCheckResult | null>(null);

  readonly lookupForm = this.fb.nonNullable.group({
    phone: ['', [Validators.required, Validators.pattern(/^(\+?88)?01[3-9]\d{8}$/)]],
  });

  async runLookup(): Promise<void> {
    if (this.lookupForm.invalid) return;
    this.loading.set(true);
    try {
      const res = await this.tenantAdmin.runFraudLookup(this.lookupForm.getRawValue().phone);
      this.result.set(res);
    } finally {
      this.loading.set(false);
    }
  }
}
