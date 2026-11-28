import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../services/tenant-admin.service';

@Component({
  selector: 'app-admin-general-settings-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Top Store Plan & Quick Hub Card -->
      @if (saas.activeTenant(); as tenant) {
        <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] p-5 flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#032679] to-[#f37700] text-white shadow-md">
              <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">settings</mat-icon>
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-neutral-400">
                <span>{{ i18n.bi('Store Settings & Preferences', 'স্টোর সেটিংস ও পছন্দসমূহ') }}</span>
                <span>·</span>
                <span class="font-mono font-semibold text-slate-900 dark:text-white">{{ tenant.subscriptionStatus }}</span>
                <span>·</span>
                <span class="font-mono tabular-nums">
                  @if (saas.activeSubscriptionLifecycle().isLocked) {
                    {{ i18n.bi('Expired', 'মেয়াদ শেষ') }}
                  } @else if (saas.activeSubscriptionLifecycle().inGracePeriod) {
                    {{ i18n.bi('Grace', 'গ্রেস') }}: {{ saas.activeSubscriptionLifecycle().graceDaysLeft }} {{ i18n.t('hub.days_left') }}
                  } @else {
                    {{ saas.activeSubscriptionLifecycle().daysLeft }} {{ i18n.t('hub.days_left') }}
                  }
                </span>
              </div>
              <h1 class="mt-0.5 text-lg font-bold tracking-tight text-slate-950 dark:text-white truncate">
                {{ tenant.name }}
              </h1>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <a
              routerLink="/admin/feature-hub"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.07] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 text-indigo-600 dark:text-indigo-400">widgets</mat-icon>
              <span>{{ i18n.bi('Advance Feature Hub', 'অ্যাডভান্স ফিচার হাব') }}</span>
            </a>

            <a
              routerLink="/admin/billing"
              class="custom-curved-btn gradient-brand min-h-[38px] px-4 text-xs whitespace-nowrap"
            >
              <app-btn-bubbles />
              <span class="btn-content">
                <mat-icon class="!text-[16px] !w-4 !h-4">upgrade</mat-icon>
                <span>{{ i18n.t('hub.upgrade_pkg') }}</span>
              </span>
            </a>
          </div>
        </div>
      }

      <!-- Two-Column Settings Workspace -->
      <div class="grid gap-6 lg:grid-cols-3">
        <!-- Left 2 Cols: General Store Configuration -->
        <form
          [formGroup]="generalForm"
          (ngSubmit)="saveGeneralSettings()"
          class="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] p-6 space-y-5 text-xs"
        >
          <div class="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-4">
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('General Store Configuration', 'সাধারণ স্টোর কনফিগারেশন') }}
              </h2>
              <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Manage core store identity, currency, invoice defaults, and order thresholds.', 'স্টোরের নাম, কারেন্সি, ইনভয়েস ও অর্ডারের সাধারণ নিয়ম পরিচালনা করুন।') }}
              </p>
            </div>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <label class="block font-medium text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('Store / Brand Name', 'স্টোর / ব্র্যান্ডের নাম') }}</span>
              <input
                formControlName="name"
                class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:outline-none"
              />
            </label>

            <label class="block font-medium text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('Currency Symbol', 'কারেন্সি চিহ্ন') }}</span>
              <input
                formControlName="currencySymbol"
                class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-xs focus:outline-none"
              />
            </label>

            <label class="block font-medium text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('Invoice Number Prefix', 'ইনভয়েস নম্বর প্রিফিক্স') }}</span>
              <input
                formControlName="invoicePrefix"
                class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-xs focus:outline-none"
              />
            </label>

            <label class="block font-medium text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('Duplicate Order Guard (Minutes)', 'ডুপ্লিকেট অর্ডার গার্ড (মিনিট)') }}</span>
              <input
                formControlName="duplicateGuardMinutes"
                type="number"
                class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-xs focus:outline-none"
              />
            </label>

            <label class="block font-medium text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('Low Stock Alert Threshold', 'লো স্টক অ্যালার্ট লিমিট') }}</span>
              <input
                formControlName="defaultLowStockThreshold"
                type="number"
                class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-xs focus:outline-none"
              />
            </label>

            <label class="block font-medium text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('Invoice Footer Note', 'ইনভয়েস ফুটার নোট') }}</span>
              <input
                formControlName="invoiceFooterNote"
                placeholder="Thank you for shopping with us!"
                class="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:outline-none"
              />
            </label>
          </div>

          <div class="grid gap-3 sm:grid-cols-2 pt-1">
            <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-3 cursor-pointer">
              <input type="checkbox" formControlName="preOrderEnabled" class="h-4 w-4 accent-[#032679]" />
              <div>
                <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Allow Pre-Orders', 'প্রি-অর্ডার চালু রাখুন') }}</p>
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Accept pre-orders for upcoming products.', 'আপকামিং পণ্যের জন্য প্রি-অর্ডার গ্রহণ করুন।') }}</p>
              </div>
            </label>

            <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-3 cursor-pointer">
              <input type="checkbox" formControlName="allowOutOfStockOrder" class="h-4 w-4 accent-[#032679]" />
              <div>
                <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Out-of-Stock Checkout', 'আউট-অফ-স্টক অর্ডার') }}</p>
                <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Allow checkout even when stock reaches zero.', 'স্টক শূন্য হলেও অর্ডার নেওয়ার অনুমতি দিন।') }}</p>
              </div>
            </label>
          </div>

          <div class="flex items-center justify-end pt-2 border-t border-slate-100 dark:border-white/10">
            <button
              type="submit"
              [disabled]="saving()"
              class="custom-curved-btn gradient-brand min-h-[38px] px-5 text-xs disabled:opacity-55"
            >
              <app-btn-bubbles />
              <span class="btn-content">
                <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                <span>{{ saving() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Store Settings', 'সেটিংস সংরক্ষণ করুন') }}</span>
              </span>
            </button>
          </div>
        </form>

        <!-- Right Col: Storefront Link, Plan Summary & Shortcuts -->
        <div class="space-y-5 text-xs">
          <!-- Storefront URL Card -->
          @if (saas.activeTenant(); as tenant) {
            <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] p-5 space-y-3">
              <div class="flex items-center gap-2.5">
                <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">storefront</mat-icon>
                </div>
                <div>
                  <h3 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.bi('Storefront Address', 'স্টোরফ্রন্ট ঠিকানা') }}</h3>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Live customer shopping link', 'কাস্টমারদের লাইভ শপিং লিংক') }}</p>
                </div>
              </div>

              <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-3 py-2.5 font-mono text-[11px] text-slate-800 dark:text-neutral-200 break-all">
                {{ storefrontUrl() }}
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="copyStorefrontUrl()"
                  class="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/[0.12] transition-colors"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">content_copy</mat-icon>
                  <span>{{ i18n.bi('Copy Link', 'লিংক কপি করুন') }}</span>
                </button>
                <a
                  [routerLink]="['/store', tenant.slug]"
                  class="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 px-3 py-2 font-semibold hover:opacity-90 transition-opacity"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">open_in_new</mat-icon>
                  <span>{{ i18n.bi('Visit Store', 'স্টোর দেখুন') }}</span>
                </a>
              </div>
            </div>

            <!-- Plan & Module Status Card -->
            <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] p-5 space-y-3.5">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.bi('Subscription & Modules', 'সাবস্ক্রিপশন ও মডিউল') }}</h3>
                <span class="rounded-lg bg-emerald-500/12 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                  {{ tenant.subscriptionStatus }}
                </span>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Current Package', 'বর্তমান প্যাকেজ') }}</p>
                  <p class="mt-0.5 font-bold text-slate-950 dark:text-white truncate">{{ tenant.packageName || tenant.packageId }}</p>
                </div>
                <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Active Modules', 'সক্রিয় মডিউল') }}</p>
                  <p class="mt-0.5 font-mono font-bold text-slate-950 dark:text-white">
                    {{ unlockedCount() }} / {{ saas.features().length }}
                  </p>
                </div>
              </div>

              <a
                routerLink="/admin/billing"
                class="flex items-center justify-between rounded-xl border border-orange-200/80 dark:border-orange-400/25 bg-orange-50/70 dark:bg-orange-500/10 px-3.5 py-2.5 font-semibold text-orange-800 dark:text-orange-300 hover:bg-orange-100/70 dark:hover:bg-orange-500/20 transition-colors"
              >
                <span class="inline-flex items-center gap-2">
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">receipt_long</mat-icon>
                  <span>{{ i18n.bi('Manage Billing & Packages', 'বিলিং ও প্যাকেজ পরিচালনা করুন') }}</span>
                </span>
                <mat-icon class="!text-[16px] !w-4 !h-4">arrow_forward</mat-icon>
              </a>

              <a
                routerLink="/admin/feature-hub"
                class="flex items-center justify-between rounded-xl border border-indigo-200/80 dark:border-indigo-400/25 bg-indigo-50/70 dark:bg-indigo-500/10 px-3.5 py-2.5 font-semibold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/20 transition-colors"
              >
                <span class="inline-flex items-center gap-2">
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">widgets</mat-icon>
                  <span>{{ i18n.bi('Explore Advance Feature Hub', 'অ্যাডভান্স ফিচার হাব দেখুন') }}</span>
                </span>
                <mat-icon class="!text-[16px] !w-4 !h-4">arrow_forward</mat-icon>
              </a>
            </div>
          }
        </div>
      </div>

      <!-- Merchant Billing & Upgrade Request History -->
      <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] p-5">
        <h2 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.t('hub.requests_title') }}</h2>
        @if (myRequests().length === 0) {
          <p class="mt-2 text-xs text-slate-500 dark:text-neutral-400">
            {{ i18n.t('hub.requests_empty') }}
          </p>
        } @else {
          <div class="mt-3 divide-y divide-slate-100 dark:divide-white/10 text-xs">
            @for (req of myRequests(); track req.id) {
              <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p class="font-semibold text-slate-950 dark:text-white">
                    {{ req.targetLabel || req.targetKey }}
                    <span class="ml-1 font-mono text-[11px] text-slate-500 dark:text-neutral-400">({{ req.requestType }})</span>
                  </p>
                  <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                    {{ req.paymentMethod }} · TrxID: <span class="font-mono text-slate-800 dark:text-neutral-200">{{ req.trxId }}</span>
                    @if (req.reviewNote) {
                      <span> · Note: {{ req.reviewNote }}</span>
                    }
                  </p>
                </div>
                <div class="text-right">
                  <p class="font-mono font-semibold tabular-nums text-slate-950 dark:text-white">৳{{ req.amountBdt | number }}</p>
                  <p
                    class="text-[11px] font-semibold"
                    [class]="
                      req.status === 'APPROVED'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : req.status === 'REJECTED'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                    "
                  >
                    {{ req.status }}
                  </p>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- PACKAGE UPGRADE MODAL -->
      @if (upgradeTarget(); as target) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="upgradeTarget.set(null)" class="fixed inset-0 bg-black/55 backdrop-blur-xs"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] p-6 shadow-2xl text-xs">
            <div class="flex items-start justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <div>
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">Upgrade to {{ target.label }}</h3>
                <p class="text-slate-500 dark:text-neutral-400 font-mono tabular-nums">Payable Amount: ৳{{ target.amount | number }}</p>
              </div>
              <button type="button" (click)="upgradeTarget.set(null)" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="mt-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-3 space-y-1 text-slate-700 dark:text-neutral-300">
              <p class="font-semibold text-slate-950 dark:text-white">Merchant Payment Numbers:</p>
              <p>bKash Send Money: <span class="font-mono font-semibold">{{ saas.platformSettings()?.manualBkashNumber || '01700-000111' }}</span></p>
              <p>Nagad Send Money: <span class="font-mono font-semibold">{{ saas.platformSettings()?.manualNagadNumber || '01800-000222' }}</span></p>
            </div>

            <form [formGroup]="upgradeForm" (ngSubmit)="submitUpgrade()" class="mt-4 space-y-3">
              <label class="block font-medium text-slate-700 dark:text-neutral-200">
                <span>Select Target Package</span>
                <select
                  formControlName="packageId"
                  (change)="onPackagePick($any($event.target).value)"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  @for (p of saas.packages(); track p.id) {
                    <option [value]="p.id">{{ p.name }} — ৳{{ p.monthlyPriceBdt }}/mo</option>
                  }
                </select>
              </label>

              <label class="block font-medium text-slate-700 dark:text-neutral-200">
                <span>Payment Channel</span>
                <select formControlName="paymentMethod" class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2">
                  <option value="BKASH_MANUAL">bKash Manual (TrxID Review)</option>
                  <option value="NAGAD_MANUAL">Nagad Manual (TrxID Review)</option>
                  <option value="BANK_TRANSFER">Bank / NPSB Transfer</option>
                  <option value="AUTO_GATEWAY">Auto Payment Reference</option>
                </select>
              </label>

              <label class="block font-medium text-slate-700 dark:text-neutral-200">
                <span>Sender Phone Number</span>
                <input
                  formControlName="senderPhone"
                  placeholder="017XXXXXXXX"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </label>

              <label class="block font-medium text-slate-700 dark:text-neutral-200">
                <span>Transaction ID (TrxID)</span>
                <input
                  formControlName="trxId"
                  placeholder="e.g. BKH8A9X21"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </label>

              <button
                type="submit"
                [disabled]="upgradeForm.invalid || submittingUpgrade()"
                class="custom-curved-btn gradient-brand w-full min-h-[40px] text-xs disabled:opacity-50"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">payments</mat-icon>
                  <span>{{ submittingUpgrade() ? 'Submitting...' : 'Submit Payment for Activation' }}</span>
                </span>
              </button>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminGeneralSettingsPage {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly saving = signal(false);
  readonly submittingUpgrade = signal(false);
  readonly upgradeTarget = signal<{ key: string; label: string; amount: number } | null>(null);

  readonly generalForm = this.fb.nonNullable.group({
    name: ['', [Validators.required]],
    currencySymbol: ['৳'],
    invoicePrefix: ['INV'],
    invoiceFooterNote: [''],
    duplicateGuardMinutes: [15],
    defaultLowStockThreshold: [5],
    preOrderEnabled: [true],
    allowOutOfStockOrder: [false],
  });

  readonly upgradeForm = this.fb.nonNullable.group({
    packageId: ['growth'],
    paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY'],
    senderPhone: ['', [Validators.required, Validators.minLength(10)]],
    trxId: ['', [Validators.required, Validators.minLength(3)]],
  });

  readonly unlockedCount = computed(() => {
    const keys = this.saas.effectiveFeatureKeys();
    return this.saas.features().filter((f) => keys.has(f.key)).length;
  });

  readonly storefrontUrl = computed(() => {
    const slug = this.saas.activeTenant()?.slug || 'your-store';
    const origin = isPlatformBrowser(this.platformId)
      ? this.doc.location?.origin || 'https://ecomsentrix.app'
      : 'https://ecomsentrix.app';
    return `${origin}/store/${slug}`;
  });

  readonly myRequests = computed(() => {
    const tid = this.saas.activeTenant()?.id;
    return this.saas.subscriptionRequests().filter((r) => !tid || r.tenantId === tid);
  });

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      if (!t) return;
      this.generalForm.patchValue({
        name: t.name,
        currencySymbol: t.currencySymbol ?? '৳',
        invoicePrefix: t.invoiceSettings?.prefix ?? 'INV',
        invoiceFooterNote: t.invoiceSettings?.footerNote ?? '',
        duplicateGuardMinutes: t.orderSettings?.duplicateGuardMinutes ?? 15,
        defaultLowStockThreshold: t.productSettings?.defaultLowStockThreshold ?? 5,
        preOrderEnabled: t.orderSettings?.preOrderEnabled ?? true,
        allowOutOfStockOrder: t.productSettings?.allowOutOfStockOrder ?? false,
      });
    });
  }

  async saveGeneralSettings(): Promise<void> {
    if (this.saving()) return;
    const v = this.generalForm.getRawValue();
    const t = this.saas.activeTenant();
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        name: v.name.trim() || t?.name,
        currencySymbol: v.currencySymbol.trim() || '৳',
        invoiceSettings: {
          prefix: v.invoicePrefix.trim() || 'INV',
          footerNote: v.invoiceFooterNote.trim(),
        },
        orderSettings: {
          autoConfirm: t?.orderSettings?.autoConfirm ?? false,
          duplicateGuardMinutes: Number(v.duplicateGuardMinutes) || 15,
          preOrderEnabled: v.preOrderEnabled,
        },
        productSettings: {
          defaultLowStockThreshold: Number(v.defaultLowStockThreshold) || 5,
          allowOutOfStockOrder: v.allowOutOfStockOrder,
        },
      });
      this.toast.show('Store settings updated', undefined, 'success');
    } catch (err) {
      this.toast.show('Update failed', err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async copyStorefrontUrl(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      await navigator.clipboard.writeText(this.storefrontUrl());
      this.toast.show('Storefront URL copied', this.storefrontUrl(), 'success');
    } catch {
      this.toast.show('Copy ready', this.storefrontUrl(), 'default');
    }
  }

  openPackageUpgrade(): void {
    const defaultPkg =
      this.saas.packages().find((p) => p.id !== this.saas.activeTenant()?.packageId) ??
      this.saas.packages()[0];
    if (!defaultPkg) return;
    this.upgradeForm.patchValue({ packageId: defaultPkg.id });
    this.upgradeTarget.set({
      key: defaultPkg.id,
      label: defaultPkg.name,
      amount: defaultPkg.monthlyPriceBdt,
    });
  }

  onPackagePick(pkgId: string): void {
    const pkg = this.saas.packages().find((p) => p.id === pkgId);
    if (!pkg) return;
    this.upgradeTarget.set({
      key: pkg.id,
      label: pkg.name,
      amount: pkg.monthlyPriceBdt,
    });
  }

  async submitUpgrade(): Promise<void> {
    const target = this.upgradeTarget();
    if (!target || this.upgradeForm.invalid) return;
    const v = this.upgradeForm.getRawValue();
    this.submittingUpgrade.set(true);
    try {
      await this.tenantAdmin.submitUnlockRequest({
        requestType: 'PACKAGE_UPGRADE',
        targetKey: target.key,
        targetLabel: target.label,
        amountBdt: target.amount,
        paymentMethod: v.paymentMethod,
        trxId: v.trxId,
        senderPhone: v.senderPhone,
      });
      this.upgradeTarget.set(null);
      this.upgradeForm.patchValue({ trxId: '' });
      this.toast.show(
        'Upgrade Request Submitted',
        'Sent to Super Admin Billing Queue for verification.',
        'success',
      );
    } catch (err) {
      this.toast.show('Request failed', err instanceof Error ? err.message : 'Check input values.', 'danger');
    } finally {
      this.submittingUpgrade.set(false);
    }
  }
}
