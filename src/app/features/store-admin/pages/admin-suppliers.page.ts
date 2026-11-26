import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { PurchaseRecord, RequisitionRecord, Supplier } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantErpService } from '../services/tenant-erp.service';

type SuppliersTab = 'suppliers' | 'direct-purchase' | 'history' | 'requisitions';

@Component({
  selector: 'app-admin-suppliers-page',
  imports: [ReactiveFormsModule, DecimalPipe, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header + Workspace Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-zinc-950">{{ i18n.bi('Suppliers, Purchases & Requisitions', 'সাপ্লায়ার, ক্রয় ও রিকুইজিশন') }}</h1>
          <p class="text-xs text-zinc-500">
            {{ i18n.bi('Manage wholesale vendors, direct stock purchases, supplier returns, and internal restock requisitions.', 'হোলসেল সাপ্লায়ার, সরাসরি স্টক ক্রয়, সাপ্লায়ার রিটার্ন ও রিস্টক রিকুইজিশন পরিচালনা করুন।') }}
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

      <!-- TAB 1: SUPPLIERS LIST & DUE PAYMENTS -->
      @if (activeTab() === 'suppliers') {
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs">
            <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <label class="block w-full sm:w-auto">
                <span class="sr-only">{{ i18n.bi('Search suppliers', 'সাপ্লায়ার খুঁজুন') }}</span>
                <input
                  type="search"
                  [value]="supplierSearch()"
                  (input)="supplierSearch.set($any($event.target).value)"
                  [placeholder]="i18n.bi('Search supplier name, company or phone...', 'সাপ্লায়ার নাম, কোম্পানি বা ফোন...')"
                  class="w-full sm:w-64 max-w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-zinc-950 focus:outline-none"
                />
              </label>

              @for (st of ['ALL', 'ACTIVE', 'DUE', 'INACTIVE']; track st) {
                <button
                  type="button"
                  (click)="supplierStatusFilter.set(st)"
                  class="rounded-lg px-3 py-1.5 font-medium transition-colors"
                  [class]="supplierStatusFilter() === st ? 'bg-zinc-950 text-white' : 'border border-zinc-200 text-zinc-600 hover:bg-zinc-50'"
                >
                  {{ st === 'DUE' ? i18n.bi('With Due', 'বকেয়া আছে') : st === 'ALL' ? i18n.bi('All', 'সব') : st }}
                </button>
              }
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-zinc-600 mr-2">
                {{ i18n.bi('Total Payable Due:', 'মোট বকেয়া:') }} <strong class="text-zinc-950">৳{{ erp.totalSupplierDueBdt() | number }}</strong>
              </span>
              <button
                type="button"
                (click)="openSupplierModal()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
                <span>{{ i18n.bi('Add Supplier', 'সাপ্লায়ার যোগ') }}</span>
              </button>
            </div>
          </div>

          <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            @if (filteredSuppliers().length === 0) {
              <div class="p-10 text-center text-xs text-zinc-500">
                {{ i18n.bi('No suppliers found. Add your first vendor to record direct stock purchases and payable dues.', 'কোনো সাপ্লায়ার পাওয়া যায়নি। প্রথম সাপ্লায়ার যোগ করুন।') }}
              </div>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Supplier / Company', 'সাপ্লায়ার / কোম্পানি') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Phone', 'ফোন') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Purchased', 'মোট ক্রয়') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Paid', 'পরিশোধিত') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Due', 'বকেয়া') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Actions', 'অ্যাকশন') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (s of filteredSuppliers(); track s.id) {
                      <tr class="hover:bg-zinc-50/70">
                        <td class="px-5 py-3">
                          <p class="font-semibold text-zinc-950">{{ s.name }}</p>
                          @if (s.company) {
                            <p class="text-[11px] text-zinc-500">{{ s.company }}</p>
                          }
                        </td>
                        <td class="px-5 py-3 font-mono text-zinc-700 whitespace-nowrap">{{ s.phone }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">৳{{ s.totalPurchasedBdt | number }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums text-emerald-700">৳{{ s.totalPaidBdt | number }}</td>
                        <td class="px-5 py-3 text-right font-mono font-semibold tabular-nums" [class]="s.dueBdt > 0 ? 'text-amber-700' : 'text-zinc-900'">
                          ৳{{ s.dueBdt | number }}
                        </td>
                        <td class="px-5 py-3 font-mono text-[11px]">{{ s.status }}</td>
                        <td class="px-5 py-3 text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              (click)="openPaymentModal(s)"
                              class="rounded-md bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                            >
                              {{ i18n.bi('Pay Due', 'বকেয়া পরিশোধ') }}
                            </button>
                            <button
                              type="button"
                              (click)="editSupplier(s)"
                              class="rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                            >
                              {{ i18n.bi('Edit', 'এডিট') }}
                            </button>
                          </div>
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

      <!-- TAB 2: DIRECT STOCK PURCHASE -->
      @if (activeTab() === 'direct-purchase') {
        <div class="max-w-2xl rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div class="border-b border-zinc-200 bg-zinc-950 px-6 py-4 text-white">
            <h2 class="text-base font-bold">{{ i18n.bi('Direct Stock Purchase', 'সরাসরি স্টক ক্রয়') }}</h2>
            <p class="text-xs text-zinc-300">
              {{ i18n.bi('Record a supplier purchase, auto-update physical stock & cost price, and log wallet outflow / supplier due.', 'সাপ্লায়ার ক্রয় এন্ট্রি করুন, স্বয়ংক্রিয়ভাবে স্টক ও ক্রয়মূল্য আপডেট করুন এবং ওয়ালেট/বকেয়া সমন্বয় করুন।') }}
            </p>
          </div>

          <form [formGroup]="purchaseForm" (ngSubmit)="submitPurchase()" class="p-6 space-y-4 text-xs">
            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Select Supplier *', 'সাপ্লায়ার নির্বাচন *') }}</span>
              <select formControlName="supplierId" class="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-zinc-950">
                <option value="">{{ i18n.bi('-- Choose supplier --', '-- সাপ্লায়ার বাছাই করুন --') }}</option>
                @for (s of erp.suppliers(); track s.id) {
                  <option [value]="s.id">{{ s.name }}{{ s.company ? ' (' + s.company + ')' : '' }} · Due: ৳{{ s.dueBdt | number }}</option>
                }
              </select>
            </label>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Select Product *', 'প্রোডাক্ট নির্বাচন *') }}</span>
              <select formControlName="productId" (change)="onPurchaseProductChange()" class="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-zinc-950">
                <option value="">{{ i18n.bi('-- Choose product --', '-- প্রোডাক্ট বাছাই করুন --') }}</option>
                @for (p of tenantAdmin.products(); track p.id) {
                  <option [value]="p.id">{{ p.name }} ({{ p.sku || 'NO-SKU' }}) · Stock: {{ p.stockQty }} · Cost: ৳{{ p.purchaseCost }}</option>
                }
              </select>
            </label>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Purchase Qty *', 'ক্রয়ের পরিমাণ *') }}</span>
                <input type="number" formControlName="qty" class="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2.5 font-mono text-zinc-950" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Purchase Rate (Per Unit BDT) *', 'প্রতি পিস ক্রয়দর (টাকা) *') }}</span>
                <input type="number" formControlName="unitCost" class="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2.5 font-mono text-zinc-950" />
              </label>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Paid Upfront (BDT)', 'অগ্রিম পরিশোধ (টাকা)') }}</span>
                <input type="number" formControlName="paidBdt" class="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2.5 font-mono text-zinc-950" />
              </label>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Pay From Wallet', 'ওয়ালেট থেকে পরিশোধ') }}</span>
                <select formControlName="walletId" class="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-zinc-950">
                  <option value="">{{ i18n.bi('No Wallet / Memo', 'ওয়ালেট ছাড়া / মেমো') }}</option>
                  @for (w of erp.wallets(); track w.id) {
                    <option [value]="w.id">{{ w.name }} (৳{{ w.balanceBdt | number }})</option>
                  }
                </select>
              </label>
            </div>

            <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3 flex flex-wrap items-center justify-between gap-2 font-mono">
              <span>{{ i18n.bi('Total Purchase:', 'মোট ক্রয়মূল্য:') }} <strong class="text-zinc-950">৳{{ purchaseTotal() | number }}</strong></span>
              <span>{{ i18n.bi('Balance Added to Supplier Due:', 'সাপ্লায়ার বকেয়ায় যুক্ত:') }} <strong class="text-amber-700">৳{{ purchaseDue() | number }}</strong></span>
            </div>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Invoice / Note', 'চালান / নোট') }}</span>
              <textarea formControlName="note" rows="2" placeholder="Challan number or batch notes..." class="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950"></textarea>
            </label>

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                [disabled]="purchaseForm.invalid || saving()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-5 py-2.5 font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">check</mat-icon>
                <span>{{ saving() ? i18n.bi('Recording...', 'রেকর্ড হচ্ছে...') : i18n.bi('Record Purchase', 'ক্রয় রেকর্ড করুন') }}</span>
              </button>
            </div>
          </form>
        </div>
      }

      <!-- TAB 3: PURCHASE HISTORY & RETURNS -->
      @if (activeTab() === 'history') {
        <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5 text-xs">
            <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Purchase History', 'ক্রয় ইতিহাস') }} ({{ erp.purchases().length }})</h2>
            <span class="font-mono text-zinc-600">{{ i18n.bi('Total Purchased:', 'মোট ক্রয়:') }} <strong class="text-zinc-950">৳{{ erp.totalPurchaseValueBdt() | number }}</strong></span>
          </div>

          @if (erp.purchases().length === 0) {
            <div class="p-10 text-center text-xs text-zinc-500">
              {{ i18n.bi('No direct purchases recorded yet.', 'এখনও কোনো সরাসরি ক্রয় রেকর্ড করা হয়নি।') }}
            </div>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                  <tr>
                    <th class="px-5 py-2.5 font-medium">{{ i18n.bi('PO #', 'অর্ডার #') }}</th>
                    <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Product', 'প্রোডাক্ট') }}</th>
                    <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Supplier', 'সাপ্লায়ার') }}</th>
                    <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Qty (Ret)', 'সংখ্যা (ফেরত)') }}</th>
                    <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Total', 'মোট') }}</th>
                    <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Due', 'বকেয়া') }}</th>
                    <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                    <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Action', 'অ্যাকশন') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-zinc-100">
                  @for (p of erp.purchases(); track p.id) {
                    <tr class="hover:bg-zinc-50/70">
                      <td class="px-5 py-3 font-mono font-semibold text-zinc-950">{{ p.purchaseNumber }}</td>
                      <td class="px-5 py-3">
                        <p class="font-medium text-zinc-950">{{ p.productName }}</p>
                        <p class="font-mono text-[11px] text-zinc-500">Rate: ৳{{ p.unitCost | number }}</p>
                      </td>
                      <td class="px-5 py-3 text-zinc-700">{{ p.supplierName }}</td>
                      <td class="px-5 py-3 text-right font-mono tabular-nums">
                        {{ p.qty }} @if (p.returnedQty > 0) { <span class="text-red-600">(-{{ p.returnedQty }})</span> }
                      </td>
                      <td class="px-5 py-3 text-right font-mono tabular-nums">৳{{ p.totalCostBdt | number }}</td>
                      <td class="px-5 py-3 text-right font-mono tabular-nums text-amber-700">৳{{ p.dueBdt | number }}</td>
                      <td class="px-5 py-3 font-mono text-[11px]">{{ p.status }}</td>
                      <td class="px-5 py-3 text-right">
                        @if (p.qty > p.returnedQty) {
                          <button
                            type="button"
                            (click)="openReturnModal(p)"
                            class="rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                          >
                            {{ i18n.bi('Return', 'রিটার্ন') }}
                          </button>
                        } @else {
                          <span class="text-[11px] text-zinc-400">{{ i18n.bi('Returned', 'ফেরত হয়েছে') }}</span>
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

      <!-- TAB 4: REQUISITION LIST -->
      @if (activeTab() === 'requisitions') {
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs">
            <p class="text-zinc-600">{{ i18n.bi('Track staff/warehouse restock requests and convert approved requisitions to purchases.', 'স্টাফ/ওয়্যারহাউসের রিস্টক রিকোয়েস্ট ট্র্যাক করুন এবং সরাসরি ক্রয়ে রূপান্তর করুন।') }}</p>
            <button
              type="button"
              (click)="reqModalOpen.set(true)"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
              <span>{{ i18n.bi('New Requisition', 'নতুন রিকুইজিশন') }}</span>
            </button>
          </div>

          <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            @if (erp.requisitions().length === 0) {
              <div class="p-10 text-center text-xs text-zinc-500">{{ i18n.bi('No restock requisitions submitted yet.', 'এখনও কোনো রিস্টক রিকুইজিশন জমা দেওয়া হয়নি।') }}</div>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Req #', 'রিক #') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Product', 'প্রোডাক্ট') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Preferred Supplier', 'পছন্দের সাপ্লায়ার') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Qty', 'সংখ্যা') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Priority', 'অগ্রাধিকার') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Actions', 'অ্যাকশন') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (r of erp.requisitions(); track r.id) {
                      <tr class="hover:bg-zinc-50/70">
                        <td class="px-5 py-3 font-mono font-semibold text-zinc-950">{{ r.requisitionNumber }}</td>
                        <td class="px-5 py-3 font-medium text-zinc-950">{{ r.productName }}</td>
                        <td class="px-5 py-3 text-zinc-600">{{ r.supplierName || i18n.bi('Any', 'যেকোনো') }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">{{ r.requestedQty }}</td>
                        <td class="px-5 py-3 font-mono text-[11px]">{{ r.priority }}</td>
                        <td class="px-5 py-3 font-mono text-[11px]">{{ r.status }}</td>
                        <td class="px-5 py-3 text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1.5">
                            @if (r.status === 'PENDING') {
                              <button
                                type="button"
                                (click)="erp.updateRequisitionStatus(r, 'APPROVED')"
                                class="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium hover:bg-zinc-100"
                              >
                                {{ i18n.bi('Approve', 'অনুমোদন') }}
                              </button>
                            }
                            @if (r.status === 'PENDING' || r.status === 'APPROVED') {
                              <button
                                type="button"
                                (click)="convertRequisitionToPurchase(r)"
                                class="rounded-md bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                              >
                                {{ i18n.bi('To Purchase', 'ক্রয়ে নিন') }}
                              </button>
                            }
                          </div>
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

      <!-- MODAL: ADD / EDIT SUPPLIER -->
      @if (supplierModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close supplier modal" (click)="supplierModalOpen.set(false)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ editingSupplierId() ? i18n.bi('Edit Supplier', 'সাপ্লায়ার এডিট') : i18n.bi('Add Wholesale Supplier', 'নতুন হোলসেল সাপ্লায়ার') }}</h2>
            <form [formGroup]="supplierForm" (ngSubmit)="submitSupplier()" class="mt-4 space-y-3 text-xs">
              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Contact Name *', 'যোগাযোগকারীর নাম *') }}</span>
                  <input formControlName="name" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
                </label>
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Company / Factory', 'কোম্পানি / ফ্যাক্টরি') }}</span>
                  <input formControlName="company" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
                </label>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Phone *', 'ফোন *') }}</span>
                  <input formControlName="phone" placeholder="017XXXXXXXX" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
                </label>
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Opening Payable Due (BDT)', 'শুরুতে বকেয়া (টাকা)') }}</span>
                  <input type="number" formControlName="openingBalanceBdt" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
                </label>
              </div>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Address', 'ঠিকানা') }}</span>
                <input formControlName="address" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Status', 'স্ট্যাটাস') }}</span>
                <select formControlName="status" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="supplierModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="supplierForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                  {{ saving() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Supplier', 'সেভ করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- MODAL: PAY SUPPLIER DUE -->
      @if (payingSupplier(); as sup) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close payment modal" (click)="payingSupplier.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ i18n.bi('Pay Supplier Due', 'বকেয়া পরিশোধ') }} · {{ sup.name }}</h2>
            <p class="mt-1 text-xs text-zinc-500">{{ i18n.bi('Current Payable Balance:', 'বর্তমান বকেয়া:') }} <strong class="font-mono text-zinc-950">৳{{ sup.dueBdt | number }}</strong></p>
            <form [formGroup]="paymentForm" (ngSubmit)="submitSupplierPayment()" class="mt-4 space-y-3 text-xs">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Payment Amount (BDT)', 'পরিশোধের পরিমাণ (টাকা)') }}</span>
                <input type="number" formControlName="amountBdt" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Deduct From Wallet', 'ওয়ালেট থেকে খরচ') }}</span>
                <select formControlName="walletId" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="">{{ i18n.bi('Memo Only', 'শুধু মেমো') }}</option>
                  @for (w of erp.wallets(); track w.id) {
                    <option [value]="w.id">{{ w.name }} (৳{{ w.balanceBdt | number }})</option>
                  }
                </select>
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Note', 'নোট') }}</span>
                <input formControlName="note" placeholder="TrxID / bank slip ref..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
              </label>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="payingSupplier.set(null)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="paymentForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                  {{ i18n.bi('Confirm Payment', 'পেমেন্ট নিশ্চিত করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- MODAL: PURCHASE RETURN -->
      @if (returningPurchase(); as pur) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close return modal" (click)="returningPurchase.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ i18n.bi('Return Stock', 'স্টক রিটার্ন') }} · {{ pur.purchaseNumber }}</h2>
            <p class="mt-1 text-xs text-zinc-500">{{ i18n.bi('Returnable Qty:', 'ফেরতযোগ্য সংখ্যা:') }} <strong class="font-mono text-zinc-950">{{ pur.qty - pur.returnedQty }}</strong></p>
            <form [formGroup]="returnForm" (ngSubmit)="submitPurchaseReturn()" class="mt-4 space-y-3 text-xs">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Quantity to Return', 'ফেরতের সংখ্যা') }}</span>
                <input type="number" formControlName="returnQty" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Refund Wallet (if paid upfront exceeds due)', 'রিফান্ড ওয়ালেট (যদি অগ্রিম বেশি হয়)') }}</span>
                <select formControlName="walletId" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="">{{ i18n.bi('Adjust Due / None', 'বকেয়া সমন্বয় / কিছু না') }}</option>
                  @for (w of erp.wallets(); track w.id) {
                    <option [value]="w.id">{{ w.name }}</option>
                  }
                </select>
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Return Reason', 'রিটার্নের কারণ') }}</span>
                <input formControlName="note" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
              </label>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="returningPurchase.set(null)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="returnForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                  {{ i18n.bi('Process Return', 'রিটার্ন সম্পন্ন করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- MODAL: NEW REQUISITION -->
      @if (reqModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close requisition modal" (click)="reqModalOpen.set(false)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ i18n.bi('New Restock Requisition', 'নতুন রিস্টক রিকুইজিশন') }}</h2>
            <form [formGroup]="reqForm" (ngSubmit)="submitRequisition()" class="mt-4 space-y-3 text-xs">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Product *', 'প্রোডাক্ট *') }}</span>
                <select formControlName="productId" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="">{{ i18n.bi('-- Select Product --', '-- প্রোডাক্ট বাছাই করুন --') }}</option>
                  @for (p of tenantAdmin.products(); track p.id) {
                    <option [value]="p.id">{{ p.name }} (Stock: {{ p.stockQty }})</option>
                  }
                </select>
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Preferred Supplier', 'পছন্দের সাপ্লায়ার') }}</span>
                <select formControlName="supplierId" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="">{{ i18n.bi('Optional', 'ঐচ্ছিক') }}</option>
                  @for (s of erp.suppliers(); track s.id) {
                    <option [value]="s.id">{{ s.name }}</option>
                  }
                </select>
              </label>
              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Requested Qty', 'চাহিদাকৃত সংখ্যা') }}</span>
                  <input type="number" formControlName="requestedQty" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
                </label>
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Priority', 'অগ্রাধিকার') }}</span>
                  <select formControlName="priority" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                    <option value="LOW">LOW</option>
                    <option value="NORMAL">NORMAL</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </label>
              </div>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Note', 'নোট') }}</span>
                <input formControlName="note" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
              </label>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="reqModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="reqForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                  {{ i18n.bi('Submit Requisition', 'রিকুইজিশন জমা দিন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminSuppliersPage implements OnInit {
  readonly erp = inject(TenantErpService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly tabs: { id: SuppliersTab; label: string; labelBn: string }[] = [
    { id: 'suppliers', label: 'Suppliers', labelBn: 'সাপ্লায়ার' },
    { id: 'direct-purchase', label: 'Direct Purchase', labelBn: 'সরাসরি ক্রয়' },
    { id: 'history', label: 'Purchase History', labelBn: 'ক্রয় ইতিহাস' },
    { id: 'requisitions', label: 'Requisitions', labelBn: 'রিকুইজিশন' },
  ];

  readonly activeTab = signal<SuppliersTab>('suppliers');
  readonly supplierSearch = signal('');
  readonly supplierStatusFilter = signal('ALL');
  readonly supplierModalOpen = signal(false);
  readonly editingSupplierId = signal<string | null>(null);
  readonly payingSupplier = signal<Supplier | null>(null);
  readonly returningPurchase = signal<PurchaseRecord | null>(null);
  readonly reqModalOpen = signal(false);
  readonly saving = signal(false);

  readonly filteredSuppliers = computed(() => {
    const q = this.supplierSearch().trim().toLowerCase();
    const st = this.supplierStatusFilter();
    return this.erp.suppliers().filter((s) => {
      if (st === 'ACTIVE' && s.status !== 'ACTIVE') return false;
      if (st === 'INACTIVE' && s.status !== 'INACTIVE') return false;
      if (st === 'DUE' && s.dueBdt <= 0) return false;
      if (q) {
        const hay = `${s.name} ${s.company || ''} ${s.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly supplierForm = this.fb.nonNullable.group({
    name: ['', [Validators.required]],
    company: [''],
    phone: ['', [Validators.required, Validators.minLength(6)]],
    email: [''],
    address: [''],
    openingBalanceBdt: [0],
    status: ['ACTIVE' as 'ACTIVE' | 'INACTIVE'],
    note: [''],
  });

  readonly purchaseForm = this.fb.nonNullable.group({
    supplierId: ['', [Validators.required]],
    productId: ['', [Validators.required]],
    qty: [10, [Validators.required, Validators.min(1)]],
    unitCost: [500, [Validators.required, Validators.min(0)]],
    paidBdt: [0, [Validators.min(0)]],
    walletId: [''],
    note: [''],
  });

  readonly paymentForm = this.fb.nonNullable.group({
    amountBdt: [1000, [Validators.required, Validators.min(1)]],
    walletId: [''],
    note: [''],
  });

  readonly returnForm = this.fb.nonNullable.group({
    returnQty: [1, [Validators.required, Validators.min(1)]],
    walletId: [''],
    note: ['Damaged / mismatched batch'],
  });

  readonly reqForm = this.fb.nonNullable.group({
    productId: ['', [Validators.required]],
    supplierId: [''],
    requestedQty: [20, [Validators.required, Validators.min(1)]],
    estimatedUnitCost: [0],
    priority: ['NORMAL' as 'LOW' | 'NORMAL' | 'URGENT'],
    note: [''],
  });

  purchaseTotal(): number {
    const v = this.purchaseForm.getRawValue();
    return Math.max(0, Number(v.qty) * Number(v.unitCost));
  }

  purchaseDue(): number {
    const v = this.purchaseForm.getRawValue();
    return Math.max(0, this.purchaseTotal() - Math.max(0, Number(v.paidBdt)));
  }

  ngOnInit(): void {
    const tab = this.route.snapshot.data['tab'] as SuppliersTab | undefined;
    if (tab) this.activeTab.set(tab);
  }

  openSupplierModal(): void {
    this.editingSupplierId.set(null);
    this.supplierForm.reset({
      name: '',
      company: '',
      phone: '',
      email: '',
      address: '',
      openingBalanceBdt: 0,
      status: 'ACTIVE',
      note: '',
    });
    this.supplierModalOpen.set(true);
  }

  editSupplier(s: Supplier): void {
    this.editingSupplierId.set(s.id);
    this.supplierForm.patchValue({
      name: s.name,
      company: s.company ?? '',
      phone: s.phone,
      email: s.email ?? '',
      address: s.address ?? '',
      openingBalanceBdt: s.openingBalanceBdt ?? 0,
      status: s.status,
      note: s.note ?? '',
    });
    this.supplierModalOpen.set(true);
  }

  async submitSupplier(): Promise<void> {
    if (this.supplierForm.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const v = this.supplierForm.getRawValue();
      await this.erp.saveSupplier({
        id: this.editingSupplierId() ?? undefined,
        ...v,
      });
      this.supplierModalOpen.set(false);
    } catch (err) {
      this.toast.show('Supplier error', err instanceof Error ? err.message : 'Unable to save supplier.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  openPaymentModal(s: Supplier): void {
    this.payingSupplier.set(s);
    this.paymentForm.reset({
      amountBdt: Math.max(1, s.dueBdt),
      walletId: this.erp.wallets()[0]?.id || '',
      note: '',
    });
  }

  async submitSupplierPayment(): Promise<void> {
    const sup = this.payingSupplier();
    if (!sup || this.paymentForm.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const v = this.paymentForm.getRawValue();
      await this.erp.recordSupplierPayment({
        supplier: sup,
        amountBdt: v.amountBdt,
        walletId: v.walletId || undefined,
        note: v.note,
      });
      this.payingSupplier.set(null);
    } catch (err) {
      this.toast.show('Payment error', err instanceof Error ? err.message : 'Unable to pay due.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  onPurchaseProductChange(): void {
    const pid = this.purchaseForm.controls.productId.value;
    const prod = this.tenantAdmin.products().find((p) => p.id === pid);
    if (prod) {
      this.purchaseForm.controls.unitCost.setValue(prod.purchaseCost);
    }
  }

  async submitPurchase(): Promise<void> {
    if (this.purchaseForm.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const v = this.purchaseForm.getRawValue();
      await this.erp.recordDirectPurchase({
        supplierId: v.supplierId,
        productId: v.productId,
        qty: v.qty,
        unitCost: v.unitCost,
        paidBdt: v.paidBdt,
        walletId: v.walletId || undefined,
        note: v.note,
      });
      this.activeTab.set('history');
      this.purchaseForm.reset({ supplierId: '', productId: '', qty: 10, unitCost: 500, paidBdt: 0, walletId: '', note: '' });
    } catch (err) {
      this.toast.show('Purchase error', err instanceof Error ? err.message : 'Failed to record purchase.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  openReturnModal(p: PurchaseRecord): void {
    this.returningPurchase.set(p);
    this.returnForm.reset({
      returnQty: 1,
      walletId: this.erp.wallets()[0]?.id || '',
      note: 'Returned batch to supplier',
    });
  }

  async submitPurchaseReturn(): Promise<void> {
    const pur = this.returningPurchase();
    if (!pur || this.returnForm.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const v = this.returnForm.getRawValue();
      await this.erp.returnPurchaseQty({
        purchase: pur,
        returnQty: v.returnQty,
        walletId: v.walletId || undefined,
        note: v.note,
      });
      this.returningPurchase.set(null);
    } catch (err) {
      this.toast.show('Return error', err instanceof Error ? err.message : 'Unable to return stock.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async submitRequisition(): Promise<void> {
    if (this.reqForm.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const v = this.reqForm.getRawValue();
      const prod = this.tenantAdmin.products().find((p) => p.id === v.productId);
      await this.erp.createRequisition({
        productId: v.productId,
        supplierId: v.supplierId || undefined,
        requestedQty: v.requestedQty,
        estimatedUnitCost: v.estimatedUnitCost || prod?.purchaseCost || 0,
        priority: v.priority,
        note: v.note,
      });
      this.reqModalOpen.set(false);
    } catch (err) {
      this.toast.show('Requisition error', err instanceof Error ? err.message : 'Failed to create requisition.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  convertRequisitionToPurchase(r: RequisitionRecord): void {
    this.purchaseForm.patchValue({
      supplierId: r.supplierId ?? '',
      productId: r.productId,
      qty: r.requestedQty,
      unitCost: r.estimatedUnitCost,
      note: `Fulfilling ${r.requisitionNumber}`,
    });
    void this.erp.updateRequisitionStatus(r, 'FULFILLED');
    this.activeTab.set('direct-purchase');
  }
}
