import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { FeatureCategory, PlatformFeature } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';

@Component({
  selector: 'app-admin-settings-hub-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Subscription Summary Banner -->
      @if (saas.activeTenant(); as tenant) {
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-5">
          <div>
            <div class="flex items-center gap-2 text-xs font-medium text-zinc-500">
              <span>{{ i18n.t('hub.active_plan') }}</span>
              <span>·</span>
              <span class="font-mono text-zinc-900">{{ tenant.subscriptionStatus }}</span>
              <span>·</span>
              <span class="font-mono tabular-nums">{{ tenant.subscriptionDaysLeft ?? 14 }} {{ i18n.t('hub.days_left') }}</span>
            </div>
            <h1 class="mt-1 text-lg font-bold tracking-tight text-zinc-950">
              {{ saas.activePackage()?.name || tenant.packageName || 'Starter Store' }} — {{ i18n.t('hub.title_suffix') }}
            </h1>
            <p class="mt-0.5 text-xs text-zinc-600">
              {{ i18n.t('hub.subtitle') }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="openPackageUpgrade()"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">upgrade</mat-icon>
              <span>{{ i18n.t('hub.upgrade_pkg') }}</span>
            </button>
          </div>
        </div>
      }

      <!-- Category Filter + Search -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          @for (cat of categories; track cat.key) {
            <button
              type="button"
              (click)="activeCategory.set(cat.key)"
              class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              [class]="
                activeCategory() === cat.key
                  ? 'border-zinc-950 bg-zinc-950 text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
              "
            >
              {{ i18n.bi(cat.label, cat.labelBn) }}
            </button>
          }
        </div>

        <input
          type="search"
          [value]="searchQuery()"
          (input)="searchQuery.set($any($event.target).value)"
          [placeholder]="i18n.t('hub.search_placeholder')"
          class="w-full sm:w-60 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs focus:border-zinc-950 focus:outline-none"
        />
      </div>

      <!-- Features Grid -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (feat of filteredFeatures(); track feat.key) {
          @let unlocked = isUnlocked(feat.key);
          <div
            class="flex flex-col justify-between rounded-xl border bg-white p-5 transition-all duration-150"
            [class]="unlocked ? 'border-zinc-200 hover:border-zinc-400 hover:shadow-xs' : 'border-zinc-200 bg-zinc-50/70 hover:border-zinc-300'"
          >
            <div>
              <div class="flex items-start justify-between gap-3">
                <div class="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900">
                  <mat-icon class="!text-[20px] !w-5 !h-5">{{ feat.icon }}</mat-icon>
                </div>

                @if (unlocked) {
                  <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">check_circle</mat-icon>
                    <span>{{ i18n.t('hub.active') }}</span>
                  </span>
                } @else {
                  <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 font-mono tabular-nums">
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                    <span>৳{{ feat.addonPriceBdt | number }}/mo</span>
                  </span>
                }
              </div>

              <h2 class="mt-3.5 text-sm font-semibold text-zinc-950">{{ feat.name }}</h2>
              <p class="mt-1 text-xs leading-relaxed text-zinc-600">{{ feat.description }}</p>
            </div>

            <div class="mt-5 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
              @if (unlocked) {
                <a
                  [routerLink]="feat.routePath"
                  class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">tune</mat-icon>
                  <span>{{ i18n.t('hub.configure') }}</span>
                </a>
              } @else {
                <button
                  type="button"
                  (click)="previewFeature.set(feat)"
                  class="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap"
                >
                  {{ i18n.t('hub.preview') }}
                </button>
                <button
                  type="button"
                  (click)="openFeatureUnlock(feat)"
                  class="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">lock_open</mat-icon>
                  <span>{{ i18n.t('hub.unlock') }}</span>
                </button>
              }
            </div>
          </div>
        }
      </div>

      <!-- Merchant Billing & Unlock Request History -->
      <div class="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.t('hub.requests_title') }}</h2>
        @if (myRequests().length === 0) {
          <p class="mt-2 text-xs text-zinc-500">
            {{ i18n.t('hub.requests_empty') }}
          </p>
        } @else {
          <div class="mt-3 divide-y divide-zinc-100 text-xs">
            @for (req of myRequests(); track req.id) {
              <div class="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p class="font-semibold text-zinc-950">
                    {{ req.targetLabel || req.targetKey }}
                    <span class="ml-1 font-mono text-[11px] text-zinc-500">({{ req.requestType }})</span>
                  </p>
                  <p class="mt-0.5 text-zinc-500">
                    {{ req.paymentMethod }} · TrxID: <span class="font-mono text-zinc-800">{{ req.trxId }}</span>
                    @if (req.reviewNote) {
                      <span> · Note: {{ req.reviewNote }}</span>
                    }
                  </p>
                </div>
                <div class="text-right">
                  <p class="font-mono font-semibold tabular-nums text-zinc-950">৳{{ req.amountBdt | number }}</p>
                  <p
                    class="text-[11px] font-semibold"
                    [class]="
                      req.status === 'APPROVED'
                        ? 'text-emerald-700'
                        : req.status === 'REJECTED'
                          ? 'text-red-600'
                          : 'text-amber-700'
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

      <!-- FEATURE PREVIEW MODAL -->
      @if (previewFeature(); as pf) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="previewFeature.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl text-xs">
            <div class="flex items-start justify-between gap-3 border-b border-zinc-200 pb-3">
              <div class="flex items-center gap-2.5">
                <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-950 text-white">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ pf.icon }}</mat-icon>
                </div>
                <div>
                  <h3 class="text-sm font-semibold text-zinc-950">{{ pf.name }}</h3>
                  <p class="text-[11px] text-zinc-500 font-mono">৳{{ pf.addonPriceBdt | number }} / {{ pf.billingCycle }}</p>
                </div>
              </div>
              <button type="button" (click)="previewFeature.set(null)" class="text-zinc-400 hover:text-zinc-900">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="mt-4 space-y-3">
              <p class="text-zinc-700 leading-relaxed">{{ pf.previewSummary || pf.description }}</p>
              <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-1">
                <p class="font-semibold text-zinc-900">Included inside:</p>
                <p class="text-zinc-600">
                  Unlock this module individually for ৳{{ pf.addonPriceBdt | number }} or upgrade to a higher plan so Super Admin grants instant access.
                </p>
              </div>
            </div>

            <div class="mt-5 flex items-center justify-end gap-2">
              <a
                [routerLink]="pf.routePath"
                (click)="previewFeature.set(null)"
                class="rounded-lg border border-zinc-200 px-3 py-2 font-medium text-zinc-800 hover:bg-zinc-100"
              >
                Inspect Interface
              </a>
              <button
                type="button"
                (click)="openFeatureUnlock(pf); previewFeature.set(null)"
                class="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">lock_open</mat-icon>
                <span>Unlock Module Now</span>
              </button>
            </div>
          </div>
        </div>
      }

      <!-- HYBRID BILLING UNLOCK MODAL (Manual bKash/Nagad TrxID or Auto Gateway) -->
      @if (unlockTarget(); as target) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="unlockTarget.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl text-xs">
            <div class="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div>
                <h3 class="text-sm font-semibold text-zinc-950">Unlock {{ target.label }}</h3>
                <p class="text-zinc-500 font-mono tabular-nums">Payable Amount: ৳{{ target.amount | number }}</p>
              </div>
              <button type="button" (click)="unlockTarget.set(null)" class="text-zinc-400 hover:text-zinc-900">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-1 text-zinc-700">
              <p class="font-semibold text-zinc-950">Merchant Payment Numbers:</p>
              <p>bKash Send Money: <span class="font-mono font-semibold">{{ saas.platformSettings()?.manualBkashNumber || '01700-000111' }}</span></p>
              <p>Nagad Send Money: <span class="font-mono font-semibold">{{ saas.platformSettings()?.manualNagadNumber || '01800-000222' }}</span></p>
            </div>

            <form [formGroup]="unlockForm" (ngSubmit)="submitUnlock()" class="mt-4 space-y-3">
              @if (target.requestType === 'PACKAGE_UPGRADE') {
                <label class="block font-medium text-zinc-700">
                  <span>Select Target Package</span>
                  <select
                    formControlName="packageId"
                    (change)="onPackagePick($any($event.target).value)"
                    class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2"
                  >
                    @for (p of saas.packages(); track p.id) {
                      <option [value]="p.id">{{ p.name }} — ৳{{ p.monthlyPriceBdt }}/mo</option>
                    }
                  </select>
                </label>
              }

              <label class="block font-medium text-zinc-700">
                <span>Payment Channel</span>
                <select formControlName="paymentMethod" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="BKASH_MANUAL">bKash Manual (TrxID Review)</option>
                  <option value="NAGAD_MANUAL">Nagad Manual (TrxID Review)</option>
                  <option value="BANK_TRANSFER">Bank / NPSB Transfer</option>
                  <option value="AUTO_GATEWAY">Auto Payment Reference</option>
                </select>
              </label>

              <label class="block font-medium text-zinc-700">
                <span>Sender Phone Number</span>
                <input
                  formControlName="senderPhone"
                  placeholder="017XXXXXXXX"
                  class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono"
                />
              </label>

              <label class="block font-medium text-zinc-700">
                <span>Transaction ID (TrxID)</span>
                <input
                  formControlName="trxId"
                  placeholder="e.g. BKH8A9X21"
                  class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono"
                />
              </label>

              <button
                type="submit"
                [disabled]="unlockForm.invalid || submittingUnlock()"
                class="w-full rounded-lg bg-zinc-950 py-2.5 font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {{ submittingUnlock() ? 'Submitting...' : 'Submit Payment for Instant Activation' }}
              </button>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminSettingsHubPage {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly activeCategory = signal<'ALL' | FeatureCategory>('ALL');
  readonly searchQuery = signal('');
  readonly previewFeature = signal<PlatformFeature | null>(null);
  readonly submittingUnlock = signal(false);

  readonly unlockTarget = signal<{
    requestType: 'PACKAGE_UPGRADE' | 'FEATURE_UNLOCK';
    key: string;
    label: string;
    amount: number;
  } | null>(null);

  readonly categories: { key: 'ALL' | FeatureCategory; label: string; labelBn: string }[] = [
    { key: 'ALL', label: 'All Modules', labelBn: 'সকল মডিউল' },
    { key: 'LOGISTICS', label: 'Logistics & Courier', labelBn: 'কুরিয়ার ও ডেলিভারি' },
    { key: 'FRAUD_SECURITY', label: 'Fraud Shield', labelBn: 'ফ্রড সুরক্ষা' },
    { key: 'PAYMENTS', label: 'Payments', labelBn: 'পেমেন্টস' },
    { key: 'MARKETING_PIXEL', label: 'Pixel & Marketing', labelBn: 'পিক্সেল ও মার্কেটিং' },
    { key: 'DESIGN_BRANDING', label: 'Design & Fonts', labelBn: 'ডিজাইন ও ফন্ট' },
    { key: 'CORE_OPERATIONS', label: 'Operations', labelBn: 'অপারেশনস' },
    { key: 'ACCOUNTS_ERP', label: 'Accounts ERP', labelBn: 'অ্যাকাউন্টস ERP' },
  ];

  readonly unlockForm = this.fb.nonNullable.group({
    packageId: ['growth'],
    paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY'],
    senderPhone: ['', [Validators.required, Validators.minLength(10)]],
    trxId: ['', [Validators.required, Validators.minLength(3)]],
  });

  readonly filteredFeatures = computed(() => {
    const cat = this.activeCategory();
    const q = this.searchQuery().trim().toLowerCase();
    return this.saas.features().filter((f) => {
      if (cat !== 'ALL' && f.category !== cat) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q);
    });
  });

  readonly myRequests = computed(() => {
    const tid = this.saas.activeTenant()?.id;
    return this.saas.subscriptionRequests().filter((r) => !tid || r.tenantId === tid);
  });

  isUnlocked(featureKey: string): boolean {
    return this.saas.effectiveFeatureKeys().has(featureKey);
  }

  openFeatureUnlock(feat: PlatformFeature): void {
    this.unlockTarget.set({
      requestType: 'FEATURE_UNLOCK',
      key: feat.key,
      label: feat.name,
      amount: feat.addonPriceBdt,
    });
  }

  openPackageUpgrade(): void {
    const defaultPkg =
      this.saas.packages().find((p) => p.id !== this.saas.activeTenant()?.packageId) ??
      this.saas.packages()[0];
    if (!defaultPkg) return;
    this.unlockForm.patchValue({ packageId: defaultPkg.id });
    this.unlockTarget.set({
      requestType: 'PACKAGE_UPGRADE',
      key: defaultPkg.id,
      label: defaultPkg.name,
      amount: defaultPkg.monthlyPriceBdt,
    });
  }

  onPackagePick(pkgId: string): void {
    const pkg = this.saas.packages().find((p) => p.id === pkgId);
    if (!pkg) return;
    this.unlockTarget.set({
      requestType: 'PACKAGE_UPGRADE',
      key: pkg.id,
      label: pkg.name,
      amount: pkg.monthlyPriceBdt,
    });
  }

  async submitUnlock(): Promise<void> {
    const target = this.unlockTarget();
    if (!target || this.unlockForm.invalid) return;
    const v = this.unlockForm.getRawValue();
    this.submittingUnlock.set(true);
    try {
      await this.tenantAdmin.submitUnlockRequest({
        requestType: target.requestType,
        targetKey: target.key,
        targetLabel: target.label,
        amountBdt: target.amount,
        paymentMethod: v.paymentMethod,
        trxId: v.trxId,
        senderPhone: v.senderPhone,
      });
      this.unlockTarget.set(null);
      this.unlockForm.patchValue({ trxId: '' });
      this.toast.show(
        'Payment Request Submitted',
        'Sent to Super Admin Billing Queue. Module unlocks immediately upon verification.',
        'success',
      );
    } catch (err) {
      this.toast.show('Request failed', err instanceof Error ? err.message : 'Check input values.', 'danger');
    } finally {
      this.submittingUnlock.set(false);
    }
  }
}
