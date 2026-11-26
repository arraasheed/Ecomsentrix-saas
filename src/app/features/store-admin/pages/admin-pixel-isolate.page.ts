import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { PixelIsolateEvent } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';

@Component({
  selector: 'app-admin-pixel-isolate-page',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 text-xs">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-xl font-bold tracking-tight text-zinc-950">
              {{ i18n.bi('Pixel Isolate & CAPI Shield', 'পিক্সেল আইসোলেট ও CAPI শিল্ড') }}
            </h1>
            <span
              class="rounded-md border px-2 py-0.5 text-[10px] font-semibold"
              [class]="
                saas.activeTenant()?.pixelPublicConfig?.isolateModeEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-zinc-200 bg-zinc-100 text-zinc-600'
              "
            >
              {{
                saas.activeTenant()?.pixelPublicConfig?.isolateModeEnabled
                  ? i18n.bi('ISOLATION ACTIVE', 'আইসোলেশন চালু')
                  : i18n.bi('STANDARD MODE', 'সাধারণ মোড')
              }}
            </span>
          </div>
          <p class="mt-1 text-xs text-zinc-500">
            {{ i18n.bi('Isolate browser Purchase events on unverified COD orders and dispatch clean server-side Conversions API (CAPI) events upon confirmation or delivery.', 'অযাচাইকৃত COD অর্ডারে ব্রাউজার Purchase ইভেন্ট আটকে রাখুন এবং ভেরিফাইড/ডেলিভার্ড অর্ডারে নির্ভুল সার্ভার CAPI ইভেন্ট পাঠান।') }}
          </p>
        </div>
      </div>

      <!-- KPI Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Total Queued Events', 'মোট কিউ ইভেন্ট') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-zinc-950 tabular-nums">{{ tenantAdmin.pixelEvents().length }}</p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Held (Protected)', 'হোল্ড (সুরক্ষিত)') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">{{ heldCount() }}</p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Dispatched (Sent)', 'সফলভাবে প্রেরিত') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{{ sentCount() }}</p>
        </div>
        <div class="rounded-xl border border-zinc-200 bg-white p-4">
          <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Failed / Retry', 'ব্যর্থ ইভেন্ট') }}</p>
          <p class="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">{{ failedCount() }}</p>
        </div>
      </div>

      <!-- Configuration Card -->
      <form [formGroup]="pixelForm" (ngSubmit)="savePixelSettings()" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <h2 class="text-sm font-bold text-zinc-950">
          {{ i18n.bi('Meta Pixel & Conversions API Configuration', 'মেটা পিক্সেল ও কনভার্সন এপিআই সেটিংস') }}
        </h2>
        <label class="flex items-center gap-2.5 rounded-lg border border-zinc-200 p-3 cursor-pointer">
          <input type="checkbox" formControlName="isolateModeEnabled" class="h-4 w-4 accent-zinc-950" />
          <span class="font-medium text-zinc-900">
            {{ i18n.bi('Enable Meta Pixel Isolate (Suppress instant fake/unverified Purchase events)', 'মেটা পিক্সেল আইসোলেট চালু রাখুন') }}
          </span>
        </label>

        <div class="grid gap-4 sm:grid-cols-2">
          <label class="block font-medium text-zinc-700">
            <span>{{ i18n.bi('Meta Pixel ID', 'মেটা পিক্সেল আইডি') }}</span>
            <input formControlName="pixelId" placeholder="123456789012345" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
          </label>
          <label class="block font-medium text-zinc-700">
            <span>{{ i18n.bi('Test Event Code (Optional)', 'টেস্ট ইভেন্ট কোড (ঐচ্ছিক)') }}</span>
            <input formControlName="metaTestEventCode" placeholder="TEST12345" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
          </label>
        </div>

        <label class="block font-medium text-zinc-700">
          <span>{{ i18n.bi('Meta CAPI Access Token', 'মেটা CAPI অ্যাক্সেস টোকেন') }}</span>
          <input formControlName="metaCapiAccessToken" type="password" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
        </label>

        <button
          type="submit"
          [disabled]="saving()"
          class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2.5 font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
        >
          <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
          <span>{{ saving() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Pixel Isolate Settings', 'পিক্সেল আইসোলেট সেভ করুন') }}</span>
        </button>
      </form>

      <!-- Outbox Queue Table -->
      <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div class="border-b border-zinc-200 px-5 py-3.5 flex items-center justify-between">
          <h2 class="text-sm font-bold text-zinc-950">
            {{ i18n.bi('Pixel Isolate Event Queue', 'পিক্সেল আইসোলেট ইভেন্ট কিউ') }} ({{ tenantAdmin.pixelEvents().length }})
          </h2>
        </div>

        @if (tenantAdmin.pixelEvents().length === 0) {
          <div class="p-8 text-center text-zinc-500">
            <mat-icon class="!text-[30px] text-zinc-300">track_changes</mat-icon>
            <p class="mt-2 font-medium text-zinc-800">{{ i18n.bi('No purchase events queued yet.', 'এখনও কোনো পিক্সেল ইভেন্ট জমা হয়নি।') }}</p>
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                <tr>
                  <th class="px-4 py-2.5">Order</th>
                  <th class="px-4 py-2.5">Event</th>
                  <th class="px-4 py-2.5">Value</th>
                  <th class="px-4 py-2.5">Status</th>
                  <th class="px-4 py-2.5">Response</th>
                  <th class="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-zinc-100">
                @for (evt of tenantAdmin.pixelEvents(); track evt.id) {
                  <tr class="hover:bg-zinc-50">
                    <td class="px-4 py-2.5 font-mono font-semibold text-zinc-950">{{ evt.orderNumber || evt.orderId }}</td>
                    <td class="px-4 py-2.5">{{ evt.eventName }}</td>
                    <td class="px-4 py-2.5 font-mono tabular-nums">৳{{ evt.eventValue | number }}</td>
                    <td
                      class="px-4 py-2.5 font-mono font-semibold"
                      [class]="evt.status === 'SENT' ? 'text-emerald-700' : evt.status === 'FAILED' ? 'text-red-600' : 'text-amber-700'"
                    >
                      {{ evt.status }}
                    </td>
                    <td class="px-4 py-2.5 max-w-xs truncate text-zinc-500">{{ evt.lastResponse }}</td>
                    <td class="px-4 py-2.5 text-right">
                      @if (evt.status !== 'SENT') {
                        <button
                          type="button"
                          (click)="retryPixel(evt)"
                          class="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-900 hover:bg-zinc-100"
                        >
                          {{ i18n.bi('Dispatch CAPI', 'CAPI পাঠান') }}
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class AdminPixelIsolatePage {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);

  readonly heldCount = computed(
    () => this.tenantAdmin.pixelEvents().filter((e) => e.status === 'HELD' || e.status === 'PENDING_SEND').length,
  );
  readonly sentCount = computed(
    () => this.tenantAdmin.pixelEvents().filter((e) => e.status === 'SENT').length,
  );
  readonly failedCount = computed(
    () => this.tenantAdmin.pixelEvents().filter((e) => e.status === 'FAILED').length,
  );

  readonly pixelForm = this.fb.nonNullable.group({
    pixelId: [''],
    isolateModeEnabled: [true],
    metaCapiAccessToken: [''],
    metaTestEventCode: [''],
  });

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      const s = this.tenantAdmin.secrets();
      if (!t) return;
      this.pixelForm.patchValue({
        pixelId: t.pixelPublicConfig?.pixelId ?? '',
        isolateModeEnabled: t.pixelPublicConfig?.isolateModeEnabled ?? true,
        metaCapiAccessToken: s?.metaCapiAccessToken ?? '',
        metaTestEventCode: s?.metaTestEventCode ?? '',
      });
    });
  }

  async savePixelSettings(): Promise<void> {
    this.saving.set(true);
    try {
      const v = this.pixelForm.getRawValue();
      await this.tenantAdmin.updateTenantSettings({
        pixelPublicConfig: {
          pixelId: v.pixelId.trim(),
          isolateModeEnabled: v.isolateModeEnabled,
        },
      });
      await this.tenantAdmin.updateTenantSecrets({
        metaCapiAccessToken: v.metaCapiAccessToken.trim(),
        metaTestEventCode: v.metaTestEventCode.trim(),
      });
      this.toast.show(
        this.i18n.bi('Pixel Isolate settings saved', 'পিক্সেল আইসোলেট সেটিংস সংরক্ষিত হয়েছে'),
        undefined,
        'success',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async retryPixel(evt: PixelIsolateEvent): Promise<void> {
    await this.tenantAdmin.dispatchPixelEvent(evt);
    this.toast.show(
      this.i18n.bi('Dispatch triggered', 'CAPI পাঠানো হয়েছে'),
      `Order ${evt.orderNumber || evt.orderId}`,
      'default',
    );
  }
}
