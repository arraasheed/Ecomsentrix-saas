import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { DamageReason } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantErpService } from '../services/tenant-erp.service';

type InventoryTab = 'adjustments' | 'damage' | 'valuation';

@Component({
  selector: 'app-admin-inventory-erp-page',
  imports: [ReactiveFormsModule, DecimalPipe, DatePipe, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header & Sub-Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-zinc-950">{{ i18n.bi('Stock Adjustment, Damage & Asset Valuation', 'স্টক অ্যাডজাস্টমেন্ট, ড্যামেজ ও সম্পদ মূল্যায়ন') }}</h1>
          <p class="text-xs text-zinc-500">
            {{ i18n.bi('Audit every stock movement, write off damaged inventory, and inspect live asset valuation at cost vs retail.', 'প্রতিটি স্টক মুভমেন্ট অডিট করুন, নষ্ট পণ্য বাদ দিন এবং ক্রয় বনাম বিক্রয়মূল্যে মজুদ পণ্যের মূল্যায়ন দেখুন।') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white p-1 text-xs">
          @for (tab of tabs; track tab.id) {
            <button
              type="button"
              (click)="activeTab.set(tab.id)"
              class="rounded-lg px-3 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0"
              [class]="activeTab() === tab.id ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'"
            >
              {{ i18n.bi(tab.label, tab.labelBn) }}
            </button>
          }
        </div>
      </div>

      <!-- TAB 1: STOCK ADJUSTMENT LIST -->
      @if (activeTab() === 'adjustments') {
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs">
            <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <label class="block w-full sm:w-auto">
                <span class="sr-only">{{ i18n.bi('Search stock movements', 'স্টক মুভমেন্ট খুঁজুন') }}</span>
                <input
                  type="search"
                  [value]="adjSearch()"
                  (input)="adjSearch.set($any($event.target).value)"
                  [placeholder]="i18n.bi('Search product or note...', 'প্রোডাক্ট বা নোট খুঁজুন...')"
                  class="w-full sm:w-56 max-w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-zinc-950 focus:outline-none"
                />
              </label>

              <label class="block">
                <span class="sr-only">{{ i18n.bi('Movement type filter', 'ধরন ফিল্টার') }}</span>
                <select
                  [value]="adjTypeFilter()"
                  (change)="adjTypeFilter.set($any($event.target).value)"
                  class="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-900"
                >
                  <option value="ALL">{{ i18n.bi('All Types', 'সব ধরন') }}</option>
                  <option value="STOCK_IN">STOCK_IN</option>
                  <option value="STOCK_OUT">STOCK_OUT</option>
                  <option value="PURCHASE_IN">PURCHASE_IN</option>
                  <option value="PURCHASE_RETURN">PURCHASE_RETURN</option>
                  <option value="DAMAGE_OUT">DAMAGE_OUT</option>
                  <option value="SALE">SALE</option>
                  <option value="CANCEL_RESTORE">CANCEL_RESTORE</option>
                  <option value="MANUAL_ADJUST">MANUAL_ADJUST</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              (click)="adjModalOpen.set(true)"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
              <span>{{ i18n.bi('New Adjustment', 'নতুন অ্যাডজাস্টমেন্ট') }}</span>
            </button>
          </div>

          <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            @if (filteredMovements().length === 0) {
              <div class="p-10 text-center text-xs text-zinc-500">
                {{ i18n.bi('No stock adjustments or movements match this filter.', 'এই ফিল্টারে কোনো স্টক মুভমেন্ট পাওয়া যায়নি।') }}
              </div>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Product', 'প্রোডাক্ট') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Movement Type', 'ধরন') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Qty Delta', 'সংখ্যা পরিবর্তন') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Unit Cost', 'একক ক্রয়মূল্য') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Reason / Note', 'কারণ / নোট') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (m of filteredMovements(); track m.id) {
                      <tr class="hover:bg-zinc-50/70">
                        <td class="px-5 py-3">
                          <p class="font-medium text-zinc-950">{{ m.productName || m.productId }}</p>
                          @if (formatTs(m.createdAt); as dt) {
                            <p class="font-mono text-[10px] text-zinc-400">{{ dt | date: 'dd MMM y, HH:mm' }}</p>
                          }
                        </td>
                        <td class="px-5 py-3 font-mono text-[11px] font-semibold text-zinc-700">{{ m.movementType }}</td>
                        <td
                          class="px-5 py-3 text-right font-mono font-semibold tabular-nums"
                          [class]="m.qtyDelta >= 0 ? 'text-emerald-700' : 'text-red-600'"
                        >
                          {{ m.qtyDelta >= 0 ? '+' : '' }}{{ m.qtyDelta }}
                        </td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">৳{{ m.unitCostSnapshot | number }}</td>
                        <td class="px-5 py-3 text-zinc-600">{{ m.note || '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>
      }

      <!-- TAB 2: DAMAGE INVENTORY -->
      @if (activeTab() === 'damage') {
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs">
            <div class="flex items-center gap-6">
              <div>
                <p class="text-zinc-500">{{ i18n.bi('Total Damaged Records', 'মোট ড্যামেজ রেকর্ড') }}</p>
                <p class="font-mono text-lg font-bold tabular-nums text-zinc-950">{{ erp.damages().length }}</p>
              </div>
              <div>
                <p class="text-zinc-500">{{ i18n.bi('Total Write-Off Cost', 'মোট ড্যামেজ ক্ষতি') }}</p>
                <p class="font-mono text-lg font-bold tabular-nums text-red-600">৳{{ erp.totalDamageLossBdt() | number }}</p>
              </div>
            </div>

            <button
              type="button"
              (click)="dmgModalOpen.set(true)"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">report_problem</mat-icon>
              <span>{{ i18n.bi('Record Damage', 'ড্যামেজ এন্ট্রি করুন') }}</span>
            </button>
          </div>

          <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            @if (erp.damages().length === 0) {
              <div class="p-10 text-center text-xs text-zinc-500">
                {{ i18n.bi('No damaged stock logged yet.', 'এখনও কোনো ড্যামেজ স্টক লগ করা হয়নি।') }}
              </div>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Product', 'প্রোডাক্ট') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Reason', 'কারণ') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Qty', 'সংখ্যা') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Unit Cost', 'একক খরচ') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Loss Amount', 'ক্ষতির পরিমাণ') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Note', 'নোট') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (d of erp.damages(); track d.id) {
                      <tr class="hover:bg-zinc-50/70">
                        <td class="px-5 py-3">
                          <p class="font-medium text-zinc-950">{{ d.productName }}</p>
                          @if (formatTs(d.createdAt); as dt) {
                            <p class="font-mono text-[10px] text-zinc-400">{{ dt | date: 'dd MMM y, HH:mm' }}</p>
                          }
                        </td>
                        <td class="px-5 py-3 font-mono text-[11px] text-zinc-700">{{ d.reason }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums text-red-600">-{{ d.qty }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">৳{{ d.unitCostSnapshot | number }}</td>
                        <td class="px-5 py-3 text-right font-mono font-semibold tabular-nums text-red-600">৳{{ d.totalLossBdt | number }}</td>
                        <td class="px-5 py-3 text-zinc-600">{{ d.note || '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>
      }

      <!-- TAB 3: ASSET VALUATION REPORT -->
      @if (activeTab() === 'valuation') {
        <div class="space-y-4">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
              <p class="text-xs text-zinc-500">{{ i18n.bi('Total Asset Value (Cost)', 'মোট সম্পদ মূল্য (ক্রয়মূল্যে)') }}</p>
              <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950">
                ৳{{ erp.assetCostValuationBdt() | number }}
              </p>
              <p class="mt-1 text-[11px] text-zinc-500">{{ i18n.bi('Physical inventory at purchase rate', 'ক্রয়দরে বর্তমান স্টক মূল্য') }}</p>
            </div>

            <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
              <p class="text-xs text-zinc-500">{{ i18n.bi('Retail Value', 'খুচরা বিক্রয়মূল্য') }}</p>
              <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950">
                ৳{{ erp.assetRetailValuationBdt() | number }}
              </p>
              <p class="mt-1 text-[11px] text-zinc-500">{{ i18n.bi('Projected revenue at current sale prices', 'বর্তমান বিক্রয়দরে সম্ভাব্য আয়') }}</p>
            </div>

            <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
              <p class="text-xs text-zinc-500">{{ i18n.bi('Potential Gross Profit', 'সম্ভাব্য মোট লাভ') }}</p>
              <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
                ৳{{ erp.potentialRetailProfitBdt() | number }}
              </p>
              <p class="mt-1 text-[11px] text-zinc-500">{{ i18n.bi('Estimated margin inside warehouse', 'মজুদ স্টকের সম্ভাব্য মুনাফা') }}</p>
            </div>

            <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
              <p class="text-xs text-zinc-500">{{ i18n.bi('Catalog SKUs', 'ক্যাটালগ পণ্য') }}</p>
              <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950">
                {{ activeProductCount() }} / {{ tenantAdmin.products().length }}
              </p>
              <p class="mt-1 text-[11px] text-zinc-500">{{ i18n.bi('Published / Total products', 'প্রকাশিত / মোট প্রোডাক্ট') }}</p>
            </div>
          </div>

          <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5 text-xs">
              <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Stock Valuation Lines', 'স্টক মূল্যায়ন তালিকা') }} ({{ valuedProducts().length }})</h2>
              <label class="block w-full sm:w-auto">
                <span class="sr-only">{{ i18n.bi('Search products in valuation', 'প্রোডাক্ট খুঁজুন') }}</span>
                <input
                  type="search"
                  [value]="valSearch()"
                  (input)="valSearch.set($any($event.target).value)"
                  [placeholder]="i18n.bi('Search product or SKU...', 'প্রোডাক্ট বা SKU খুঁজুন...')"
                  class="w-full sm:w-60 max-w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-zinc-900 focus:border-zinc-950 focus:outline-none"
                />
              </label>
            </div>

            @if (valuedProducts().length === 0) {
              <div class="p-10 text-center text-xs text-zinc-500">{{ i18n.bi('No products with available stock to value.', 'মূল্যায়নের জন্য পর্যাপ্ত স্টকসহ কোনো পণ্য নেই।') }}</div>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Product / SKU', 'প্রোডাক্ট / SKU') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Stock', 'স্টক') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Unit Cost', 'ক্রয়দর') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Sale Price', 'বিক্রয়দর') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Cost Valuation', 'মোট ক্রয়মূল্য') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Retail Valuation', 'মোট বিক্রয়মূল্য') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Est. Profit', 'সম্ভাব্য লাভ') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (p of valuedProducts(); track p.id) {
                      <tr class="hover:bg-zinc-50/70">
                        <td class="px-5 py-3">
                          <p class="font-medium text-zinc-950">{{ p.name }}</p>
                          <p class="font-mono text-[11px] text-zinc-500">{{ p.sku || p.slug }}</p>
                        </td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">{{ p.stockQty }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">৳{{ p.purchaseCost | number }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">৳{{ p.salePrice | number }}</td>
                        <td class="px-5 py-3 text-right font-mono font-semibold tabular-nums">৳{{ (p.stockQty * p.purchaseCost) | number }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">৳{{ (p.stockQty * p.salePrice) | number }}</td>
                        <td class="px-5 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700">
                          ৳{{ (p.stockQty * (p.salePrice - p.purchaseCost)) | number }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>
      }

      <!-- MODAL: NEW STOCK ADJUSTMENT -->
      @if (adjModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close adjustment modal" (click)="adjModalOpen.set(false)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ i18n.bi('New Stock Adjustment', 'নতুন স্টক অ্যাডজাস্টমেন্ট') }}</h2>
            <form [formGroup]="adjForm" (ngSubmit)="submitAdjustment()" class="mt-4 space-y-3 text-xs">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Product *', 'প্রোডাক্ট *') }}</span>
                <select formControlName="productId" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="">{{ i18n.bi('-- Select Product --', '-- প্রোডাক্ট বাছাই করুন --') }}</option>
                  @for (p of tenantAdmin.products(); track p.id) {
                    <option [value]="p.id">{{ p.name }} (Stock: {{ p.stockQty }})</option>
                  }
                </select>
              </label>

              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Adjustment Type', 'অ্যাডজাস্টমেন্ট ধরন') }}</span>
                  <select formControlName="direction" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                    <option value="STOCK_IN">Stock In (+)</option>
                    <option value="STOCK_OUT">Stock Out (−)</option>
                  </select>
                </label>

                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Quantity', 'পরিমাণ') }}</span>
                  <input type="number" formControlName="qty" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
                </label>
              </div>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Reason / Audit Note', 'কারণ / অডিট নোট') }}</span>
                <input formControlName="note" placeholder="Physical count variance..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="adjModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="adjForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                  {{ i18n.bi('Apply Adjustment', 'অ্যাডজাস্টমেন্ট সেভ') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- MODAL: RECORD DAMAGE -->
      @if (dmgModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close damage modal" (click)="dmgModalOpen.set(false)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ i18n.bi('Record Damaged Inventory', 'ড্যামেজ স্টক রেকর্ড করুন') }}</h2>
            <form [formGroup]="dmgForm" (ngSubmit)="submitDamage()" class="mt-4 space-y-3 text-xs">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Product *', 'প্রোডাক্ট *') }}</span>
                <select formControlName="productId" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="">{{ i18n.bi('-- Select Product --', '-- প্রোডাক্ট বাছাই করুন --') }}</option>
                  @for (p of tenantAdmin.products(); track p.id) {
                    <option [value]="p.id">{{ p.name }} (Stock: {{ p.stockQty }} · Cost: ৳{{ p.purchaseCost }})</option>
                  }
                </select>
              </label>

              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Damaged Qty', 'ড্যামেজ সংখ্যা') }}</span>
                  <input type="number" formControlName="qty" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
                </label>

                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Reason', 'কারণ') }}</span>
                  <select formControlName="reason" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                    <option value="TRANSIT_DAMAGE">Transit Damage</option>
                    <option value="WAREHOUSE_DEFECT">Warehouse Defect</option>
                    <option value="CUSTOMER_RETURN_DAMAGED">Customer Return Damaged</option>
                    <option value="EXPIRED">Expired</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
              </div>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Note', 'নোট') }}</span>
                <input formControlName="note" placeholder="Courier parcel ID or warehouse note..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="dmgModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="dmgForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                  {{ i18n.bi('Write Off Damage', 'ড্যামেজ বাদ দিন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminInventoryErpPage implements OnInit {
  readonly erp = inject(TenantErpService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly tabs: { id: InventoryTab; label: string; labelBn: string }[] = [
    { id: 'adjustments', label: 'Stock Adjustments', labelBn: 'স্টক অ্যাডজাস্টমেন্ট' },
    { id: 'damage', label: 'Damage Inventory', labelBn: 'ড্যামেজ তালিকা' },
    { id: 'valuation', label: 'Asset Valuation', labelBn: 'সম্পদ মূল্যায়ন' },
  ];

  readonly activeTab = signal<InventoryTab>('adjustments');
  readonly adjSearch = signal('');
  readonly adjTypeFilter = signal('ALL');
  readonly valSearch = signal('');
  readonly adjModalOpen = signal(false);
  readonly dmgModalOpen = signal(false);
  readonly saving = signal(false);

  readonly activeProductCount = computed(
    () => this.tenantAdmin.products().filter((p) => p.status === 'ACTIVE').length,
  );

  readonly filteredMovements = computed(() => {
    const q = this.adjSearch().trim().toLowerCase();
    const tp = this.adjTypeFilter();
    return this.tenantAdmin.stockMovements().filter((m) => {
      if (tp !== 'ALL' && m.movementType !== tp) return false;
      if (q) {
        const hay = `${m.productName || ''} ${m.note || ''} ${m.movementType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly valuedProducts = computed(() => {
    const q = this.valSearch().trim().toLowerCase();
    return this.tenantAdmin.products().filter((p) => {
      if (q) {
        return `${p.name} ${p.sku || ''} ${p.slug}`.toLowerCase().includes(q);
      }
      return true;
    });
  });

  readonly adjForm = this.fb.nonNullable.group({
    productId: ['', [Validators.required]],
    direction: ['STOCK_IN' as 'STOCK_IN' | 'STOCK_OUT', [Validators.required]],
    qty: [5, [Validators.required, Validators.min(1)]],
    note: [''],
  });

  readonly dmgForm = this.fb.nonNullable.group({
    productId: ['', [Validators.required]],
    qty: [1, [Validators.required, Validators.min(1)]],
    reason: ['TRANSIT_DAMAGE' as DamageReason, [Validators.required]],
    note: [''],
  });

  ngOnInit(): void {
    const tab = this.route.snapshot.data['tab'] as InventoryTab | undefined;
    if (tab) this.activeTab.set(tab);
  }

  async submitAdjustment(): Promise<void> {
    if (this.adjForm.invalid || this.saving()) return;
    const v = this.adjForm.getRawValue();
    const prod = this.tenantAdmin.products().find((p) => p.id === v.productId);
    if (!prod) return;

    this.saving.set(true);
    try {
      await this.erp.recordStockAdjustment({
        product: prod,
        direction: v.direction,
        qty: v.qty,
        note: v.note,
      });
      this.adjModalOpen.set(false);
    } catch (err) {
      this.toast.show('Adjustment error', err instanceof Error ? err.message : 'Unable to adjust stock.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async submitDamage(): Promise<void> {
    if (this.dmgForm.invalid || this.saving()) return;
    const v = this.dmgForm.getRawValue();
    const prod = this.tenantAdmin.products().find((p) => p.id === v.productId);
    if (!prod) return;

    this.saving.set(true);
    try {
      await this.erp.recordDamage({
        product: prod,
        qty: v.qty,
        reason: v.reason,
        note: v.note,
      });
      this.dmgModalOpen.set(false);
    } catch (err) {
      this.toast.show('Damage error', err instanceof Error ? err.message : 'Unable to log damage.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  formatTs(val: unknown): Date | null {
    if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate();
    }
    return null;
  }
}
