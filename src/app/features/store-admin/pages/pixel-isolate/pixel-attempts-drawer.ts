import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  PixelCanonicalState,
  PixelIsolateEvent,
  maskCustomerPhone,
  normalizeMetaBdPhone,
  normalizePixelState,
} from '../../../../core/models/saas.models';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BtnBubbles } from '../../../../shared/ui/btn-bubbles';

@Component({
  selector: 'app-pixel-attempts-drawer',
  imports: [MatIconModule, DecimalPipe, DatePipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (event(); as evt) {
      <div class="fixed inset-0 z-50 flex justify-end">
        <button
          type="button"
          (click)="closed.emit()"
          aria-label="Close audit drawer"
          class="absolute inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity cursor-default"
        ></button>
        <aside
          class="relative z-10 flex h-full w-full max-w-xl flex-col bg-white dark:bg-[#0b1328] text-slate-900 dark:text-slate-100 shadow-2xl border-l border-slate-200/90 dark:border-white/10"
          role="dialog"
          aria-modal="true"
        >
          <!-- Header -->
          <div class="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 px-5 py-4 bg-slate-50/80 dark:bg-white/[0.03]">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-sm font-bold text-[#032679] dark:text-blue-300">
                  {{ evt.orderNumber || evt.orderId }}
                </span>
                <span [class]="stateBadgeClass(canonicalState())">
                  {{ stateLabel(canonicalState()) }}
                </span>
              </div>
              <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {{ i18n.bi('Meta CAPI Audit Trail & Attribution Diagnostics', 'মেটা CAPI ডিসপ্যাচ অডিট ও অ্যাট্রিবিউশন বিবরণ') }}
              </p>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/12 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              aria-label="Close drawer"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <!-- Body -->
          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
            <!-- Core Summary Grid -->
            <div class="grid grid-cols-2 gap-3">
              <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                <p class="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Order Value', 'অর্ডার মূল্য') }}
                </p>
                <p class="mt-1 font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                  ৳{{ evt.eventValue | number }} <span class="text-[11px] font-normal text-slate-400">{{ evt.currency || 'BDT' }}</span>
                </p>
              </div>
              <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                <p class="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Retry Attempts', 'রিট্রাই সংখ্যা') }}
                </p>
                <p class="mt-1 font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                  {{ evt.retryCount ?? 0 }} / 5
                </p>
              </div>
            </div>

            <!-- Deterministic Event ID & Trace Metadata -->
            <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-3.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  {{ i18n.bi('Deterministic Event ID', 'ইভেন্ট আইডি (আইডেমপোটেন্ট)') }}
                </span>
                <button
                  type="button"
                  (click)="copyText(evt.eventId || evt.id, 'Event ID')"
                  class="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-white/12 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5">content_copy</mat-icon>
                  <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                </button>
              </div>
              <p class="rounded-lg bg-slate-100/90 dark:bg-slate-900/70 px-2.5 py-1.5 font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
                {{ evt.eventId || evt.id }}
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <span class="text-slate-400">{{ i18n.bi('Milestone:', 'মাইলস্টোন:') }}</span>
                  <span class="ml-1 font-medium text-slate-800 dark:text-slate-200">
                    {{ evt.delayCapiUntil === 'delivery_confirm' ? i18n.bi('Delivery Confirmed', 'ডেলিভারি কনফার্ম') : i18n.bi('Order Confirmed', 'অর্ডার কনফার্ম') }}
                  </span>
                </div>
                <div>
                  <span class="text-slate-400">{{ i18n.bi('Mode:', 'মোড:') }}</span>
                  <span class="ml-1 font-medium text-slate-800 dark:text-slate-200">
                    {{ evt.isolationEnabled === false ? i18n.bi('Direct CAPI', 'ডাইরেক্ট CAPI') : i18n.bi('Isolated Hold', 'আইসোলেটেড হোল্ড') }}
                  </span>
                </div>
                <div>
                  <span class="text-slate-400">{{ i18n.bi('Order Time:', 'অর্ডারের সময়:') }}</span>
                  <span class="ml-1 font-mono text-slate-700 dark:text-slate-300">
                    {{ formatIso(evt.eventTime || evt.createdAt) ? (formatIso(evt.eventTime || evt.createdAt) | date: 'dd MMM y, hh:mm a') : '—' }}
                  </span>
                </div>
                <div>
                  <span class="text-slate-400">{{ i18n.bi('Confirmed At:', 'কনফার্ম সময়:') }}</span>
                  <span class="ml-1 font-mono text-slate-700 dark:text-slate-300">
                    {{ evt.confirmedAt ? (evt.confirmedAt | date: 'dd MMM y, hh:mm a') : '—' }}
                  </span>
                </div>
                <div>
                  <span class="text-slate-400">{{ i18n.bi('Sent At:', 'প্রেরণের সময়:') }}</span>
                  <span class="ml-1 font-mono text-emerald-700 dark:text-emerald-400">
                    {{ evt.sentAt ? (evt.sentAt | date: 'dd MMM y, hh:mm a') : '—' }}
                  </span>
                </div>
                @if (evt.nextRetryAt) {
                  <div>
                    <span class="text-slate-400">{{ i18n.bi('Next Retry:', 'পরবর্তী রিট্রাই:') }}</span>
                    <span class="ml-1 font-mono text-amber-700 dark:text-amber-400">
                      {{ evt.nextRetryAt | date: 'dd MMM, hh:mm:ss a' }}
                    </span>
                  </div>
                }
              </div>

              @if (evt.fbtraceId) {
                <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <div class="min-w-0">
                    <span class="text-[10px] text-slate-400 block">Meta fbtrace_id</span>
                    <span class="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">{{ evt.fbtraceId }}</span>
                  </div>
                  <button
                    type="button"
                    (click)="copyText(evt.fbtraceId, 'fbtrace_id')"
                    class="shrink-0 rounded-md border border-slate-200 dark:border-white/12 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    {{ i18n.bi('Copy', 'কপি') }}
                  </button>
                </div>
              }
            </div>

            <!-- EMQ Signal Readiness Card -->
            <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-3.5 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-blue-400">verified_user</mat-icon>
                  <h3 class="text-xs font-bold text-slate-900 dark:text-white">
                    {{ i18n.bi('EMQ & Attribution Signals', 'EMQ ও অ্যাট্রিবিউশন সিগন্যাল') }}
                  </h3>
                </div>
                <span class="font-mono text-[11px] font-bold text-[#032679] dark:text-orange-300">
                  {{ emqScore() }} / 5
                </span>
              </div>

              <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                <div
                  class="h-full rounded-full bg-gradient-to-r from-[#032679] to-[#f37700] transition-all duration-300"
                  [style.width.%]="(emqScore() / 5) * 100"
                ></div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div class="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 border border-slate-200/60 dark:border-white/8">
                  <span class="text-slate-500 dark:text-slate-400">Phone (880 SHA-256)</span>
                  <span class="font-mono font-semibold" [class]="hasValidPhone() ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'">
                    {{ maskedPhone() }}
                  </span>
                </div>
                <div class="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 border border-slate-200/60 dark:border-white/8">
                  <span class="text-slate-500 dark:text-slate-400">Customer Name (fn/ln)</span>
                  <span class="font-medium truncate max-w-[130px]" [class]="evt.customerName ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'">
                    {{ evt.customerName || '—' }}
                  </span>
                </div>
                <div class="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 border border-slate-200/60 dark:border-white/8">
                  <span class="text-slate-500 dark:text-slate-400">_fbp Browser Cookie</span>
                  <span class="font-mono font-semibold" [class]="evt.fbp ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'">
                    {{ evt.fbp ? i18n.bi('Captured', 'সংরক্ষিত') : i18n.bi('Missing', 'অনুপস্থিত') }}
                  </span>
                </div>
                <div class="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 border border-slate-200/60 dark:border-white/8">
                  <span class="text-slate-500 dark:text-slate-400">_fbc / fbclid Click</span>
                  <span class="font-mono font-semibold" [class]="evt.fbc ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'">
                    {{ evt.fbc ? i18n.bi('Captured', 'সংরক্ষিত') : i18n.bi('Organic', 'অর্গানিক') }}
                  </span>
                </div>
                <div class="sm:col-span-2 flex items-center justify-between rounded-lg bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 border border-slate-200/60 dark:border-white/8">
                  <span class="text-slate-500 dark:text-slate-400">Client IP & User Agent</span>
                  <span class="font-mono font-semibold" [class]="evt.clientIp || evt.clientUserAgent ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'">
                    {{ evt.clientIp ? 'IP ✓' : 'IP —' }} · {{ evt.clientUserAgent ? 'UA ✓' : 'UA —' }}
                  </span>
                </div>
              </div>

              @if (evt.eventSourceUrl) {
                <p class="text-[10px] text-slate-400 truncate">
                  Source URL: <span class="font-mono text-slate-600 dark:text-slate-300">{{ evt.eventSourceUrl }}</span>
                </p>
              }
            </div>

            <!-- Last Error / Response Banner -->
            @if (evt.lastError || evt.lastResponse) {
              <div
                class="rounded-xl border p-3.5 space-y-1"
                [class]="
                  canonicalState() === 'permanent_failed' || canonicalState() === 'retryable_failed'
                    ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200'
                    : canonicalState() === 'sent'
                      ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300'
                "
              >
                <p class="text-[10px] font-bold uppercase tracking-wider opacity-80">
                  {{ i18n.bi('Latest Engine Status Note', 'সর্বশেষ স্ট্যাটাস বার্তা') }}
                </p>
                <p class="leading-relaxed break-words">{{ evt.lastError || evt.lastResponse }}</p>
              </div>
            }

            <!-- Dispatch Attempts Timeline -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">history</mat-icon>
                  <span>{{ i18n.bi('Meta Graph v21.0 Dispatch Attempts', 'মেটা Graph v21.0 ডিসপ্যাচ লগ') }}</span>
                </h3>
                <span class="font-mono text-[11px] text-slate-400">
                  {{ evt.dispatchAttempts?.length ?? 0 }}
                </span>
              </div>

              @if (!evt.dispatchAttempts || evt.dispatchAttempts.length === 0) {
                <div class="rounded-xl border border-dashed border-slate-200 dark:border-white/12 p-5 text-center text-slate-500 dark:text-slate-400">
                  <mat-icon class="!text-[24px] text-slate-300 dark:text-slate-600">hourglass_empty</mat-icon>
                  <p class="mt-1.5 font-medium">
                    {{ i18n.bi('No CAPI dispatch attempts sent yet.', 'এখনও কোনো CAPI ডিসপ্যাচ পাঠানো হয়নি।') }}
                  </p>
                  <p class="mt-0.5 text-[11px] opacity-80">
                    {{ i18n.bi('Event stays safely isolated until your store milestone is reached or you trigger Send Now.', 'মাইলস্টোন পূরণ হওয়া বা ম্যানুয়ালি পাঠানোর আগ পর্যন্ত ইভেন্টটি সুরক্ষিত থাকবে।') }}
                  </p>
                </div>
              } @else {
                <div class="space-y-2">
                  @for (att of reversedAttempts(); track att.attemptNumber) {
                    <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] p-3 space-y-1.5">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <span class="font-mono font-bold text-slate-900 dark:text-white">
                            #{{ att.attemptNumber }}
                          </span>
                          <span
                            class="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                            [class]="
                              att.httpStatus && att.httpStatus >= 200 && att.httpStatus < 300
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                            "
                          >
                            HTTP {{ att.httpStatus ?? 'ERR' }}
                          </span>
                          @if (att.eventsReceived !== null && att.eventsReceived !== undefined) {
                            <span class="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                              events_received: {{ att.eventsReceived }}
                            </span>
                          }
                        </div>
                        <span class="font-mono text-[10px] text-slate-400">
                          {{ att.createdAt | date: 'dd MMM, hh:mm:ss a' }}
                        </span>
                      </div>
                      @if (att.responseSummary) {
                        <p class="text-[11px] text-slate-700 dark:text-slate-300 break-words">
                          {{ att.responseSummary }}
                        </p>
                      }
                      @if (att.errorMessage) {
                        <p class="text-[11px] text-rose-600 dark:text-rose-400 break-words">
                          {{ att.errorMessage }}
                        </p>
                      }
                      @if (att.fbtraceId) {
                        <p class="font-mono text-[10px] text-slate-400 break-all">
                          fbtrace_id: {{ att.fbtraceId }}
                        </p>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 dark:border-white/10 px-5 py-3.5 bg-slate-50/90 dark:bg-white/[0.03]">
            <button
              type="button"
              (click)="closed.emit()"
              class="rounded-xl border border-slate-200 dark:border-white/12 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            >
              {{ i18n.bi('Close', 'বন্ধ করুন') }}
            </button>

            @if (canonicalState() !== 'sent' && canonicalState() !== 'suppressed') {
              @if (canonicalState() === 'retryable_failed' || canonicalState() === 'permanent_failed') {
                <button
                  type="button"
                  [disabled]="busy()"
                  (click)="retryNow.emit(evt)"
                  class="custom-curved-btn gradient-brand min-h-[38px] px-4 py-2 text-xs font-semibold text-white disabled:opacity-55"
                >
                  <app-btn-bubbles />
                  <span class="btn-content gap-1.5">
                    <mat-icon class="!text-[16px] !w-4 !h-4">refresh</mat-icon>
                    <span>{{ busy() ? i18n.bi('Retrying...', 'রিট্রাই হচ্ছে...') : i18n.bi('Retry Dispatch Now', 'এখনই রিট্রাই করুন') }}</span>
                  </span>
                </button>
              } @else {
                <button
                  type="button"
                  [disabled]="busy()"
                  (click)="dispatchNow.emit(evt)"
                  class="custom-curved-btn gradient-brand min-h-[38px] px-4 py-2 text-xs font-semibold text-white disabled:opacity-55"
                >
                  <app-btn-bubbles />
                  <span class="btn-content gap-1.5">
                    <mat-icon class="!text-[16px] !w-4 !h-4">send</mat-icon>
                    <span>{{ busy() ? i18n.bi('Sending...', 'পাঠানো হচ্ছে...') : i18n.bi('Send CAPI Now', 'এখনই CAPI পাঠান') }}</span>
                  </span>
                </button>
              }
            }
          </div>
        </aside>
      </div>
    }
  `,
})
export class PixelAttemptsDrawer {
  readonly event = input<PixelIsolateEvent | null>(null);
  readonly busy = input<boolean>(false);
  readonly closed = output<void>();
  readonly dispatchNow = output<PixelIsolateEvent>();
  readonly retryNow = output<PixelIsolateEvent>();

  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);

  readonly canonicalState = computed<PixelCanonicalState>(() =>
    normalizePixelState(this.event()?.status),
  );

  readonly hasValidPhone = computed(() =>
    normalizeMetaBdPhone(this.event()?.customerPhone).length >= 11,
  );

  readonly maskedPhone = computed(() => maskCustomerPhone(this.event()?.customerPhone));

  readonly emqScore = computed(() => {
    const e = this.event();
    if (!e) return 0;
    let score = 0;
    if (normalizeMetaBdPhone(e.customerPhone).length >= 11) score++;
    if (e.customerName?.trim()) score++;
    if (e.fbp?.trim()) score++;
    if (e.fbc?.trim()) score++;
    if (e.clientIp?.trim() || e.clientUserAgent?.trim()) score++;
    return score;
  });

  readonly reversedAttempts = computed(() => {
    const list = this.event()?.dispatchAttempts ?? [];
    return [...list].reverse();
  });

  onEscape(): void {
    if (this.event()) {
      this.closed.emit();
    }
  }

  formatIso(val: unknown): string | null {
    if (!val) return null;
    if (typeof val === 'string') return val;
    if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate().toISOString();
    }
    return null;
  }

  async copyText(value: string, label: string): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      this.toast.show(
        this.i18n.bi(`${label} copied`, `${label} কপি হয়েছে`),
        undefined,
        'success',
      );
    } catch {
      // Ignore clipboard permission errors
    }
  }

  stateLabel(state: PixelCanonicalState): string {
    switch (state) {
      case 'held':
        return this.i18n.bi('Held', 'হোল্ড');
      case 'queued':
        return this.i18n.bi('Queued', 'কিউড');
      case 'sending':
        return this.i18n.bi('Sending', 'পাঠানো হচ্ছে');
      case 'sent':
        return this.i18n.bi('Sent', 'প্রেরিত');
      case 'retryable_failed':
        return this.i18n.bi('Retrying', 'রিট্রাই');
      case 'permanent_failed':
        return this.i18n.bi('Failed', 'ব্যর্থ');
      case 'suppressed':
        return this.i18n.bi('Suppressed', 'সাপ্রেসড');
    }
  }

  stateBadgeClass(state: PixelCanonicalState): string {
    const base = 'inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide';
    switch (state) {
      case 'held':
        return `${base} bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300`;
      case 'queued':
        return `${base} bg-blue-100 text-[#032679] dark:bg-blue-500/20 dark:text-blue-300`;
      case 'sending':
        return `${base} bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300`;
      case 'sent':
        return `${base} bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300`;
      case 'retryable_failed':
        return `${base} bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300`;
      case 'permanent_failed':
        return `${base} bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300`;
      case 'suppressed':
        return `${base} bg-slate-200 text-slate-700 dark:bg-white/15 dark:text-slate-300`;
    }
  }
}
