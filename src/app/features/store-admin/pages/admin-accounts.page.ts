import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LedgerEntryType, WalletType } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantErpService } from '../services/tenant-erp.service';

@Component({
  selector: 'app-admin-accounts-page',
  imports: [ReactiveFormsModule, DecimalPipe, DatePipe, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-zinc-950">{{ i18n.bi('Accounts, Wallets & P&L Ledger', 'অ্যাকাউন্টস, ওয়ালেট ও লাভ-ক্ষতি খতিয়ান') }}</h1>
          <p class="text-xs text-zinc-500">
            {{ i18n.bi('Double-sided store cashbook across Cash, Bank, bKash & Nagad wallets plus real-time COGS & Operating P&L.', 'নগদ, ব্যাংক, বিকাশ ও নগদ ওয়ালেটের ডাবল-এন্ট্রি ক্যাশবুক এবং রিয়েল-টাইম COGS ও অপারেটিং লাভ-ক্ষতি।') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="exportLedgerCsv()"
            class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">download</mat-icon>
            <span>{{ i18n.bi('Export CSV', 'CSV ডাউনলোড') }}</span>
          </button>
          <button
            type="button"
            (click)="openEntryModal('EXPENSE')"
            class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">remove_circle_outline</mat-icon>
            <span>{{ i18n.bi('Record Expense', 'খরচ যোগ করুন') }}</span>
          </button>
          <button
            type="button"
            (click)="openEntryModal('INCOME')"
            class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">add_circle_outline</mat-icon>
            <span>{{ i18n.bi('Add Income / Settlement', 'আয় / সেটেলমেন্ট যোগ') }}</span>
          </button>
        </div>
      </div>

      <!-- Financial Statement KPI Grid -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
          <div class="flex items-center justify-between text-xs text-zinc-500">
            <span>{{ i18n.bi('Total Wallet Liquidity', 'মোট ওয়ালেট ব্যালেন্স') }}</span>
            <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600">
              <mat-icon class="!text-[16px] !w-4 !h-4">account_balance_wallet</mat-icon>
            </span>
          </div>
          <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950">
            ৳{{ erp.totalWalletLiquidityBdt() | number }}
          </p>
          <p class="mt-1 text-[11px] text-zinc-500">{{ i18n.bi('Across', 'মোট') }} {{ erp.wallets().length }} {{ i18n.bi('active account(s)', 'টি সক্রিয় অ্যাকাউন্ট') }}</p>
        </div>

        <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
          <div class="flex items-center justify-between text-xs text-zinc-500">
            <span>{{ i18n.bi('Delivered Gross Profit', 'ডেলিভার্ড মোট লাভ') }}</span>
            <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <mat-icon class="!text-[16px] !w-4 !h-4">trending_up</mat-icon>
            </span>
          </div>
          <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            ৳{{ erp.grossSalesProfitBdt() | number }}
          </p>
          <p class="mt-1 text-[11px] text-zinc-500">
            {{ i18n.bi('Sales', 'বিক্রয়') }} ৳{{ erp.deliveredSalesBdt() | number }} − {{ i18n.bi('COGS', 'ক্রয়মূল্য') }} ৳{{ erp.deliveredCogsBdt() | number }}
          </p>
        </div>

        <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
          <div class="flex items-center justify-between text-xs text-zinc-500">
            <span>{{ i18n.bi('Expenses & Damage Loss', 'অপারেটিং খরচ ও ড্যামেজ ক্ষতি') }}</span>
            <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <mat-icon class="!text-[16px] !w-4 !h-4">receipt_long</mat-icon>
            </span>
          </div>
          <p class="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950">
            ৳{{ (erp.totalExpensesBdt() + erp.totalDamageLossBdt()) | number }}
          </p>
          <p class="mt-1 text-[11px] text-zinc-500">
            {{ i18n.bi('OpEx', 'খরচ') }} ৳{{ erp.totalExpensesBdt() | number }} · {{ i18n.bi('Damage', 'ড্যামেজ') }} ৳{{ erp.totalDamageLossBdt() | number }}
          </p>
        </div>

        <div class="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition-colors">
          <div class="flex items-center justify-between text-xs text-zinc-500">
            <span>{{ i18n.bi('Net Operating Profit', 'নিট অপারেটিং মুনাফা') }}</span>
            <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900">
              <mat-icon class="!text-[16px] !w-4 !h-4">analytics</mat-icon>
            </span>
          </div>
          <p
            class="mt-2 font-mono text-2xl font-bold tabular-nums"
            [class]="erp.netOperatingProfitBdt() >= 0 ? 'text-emerald-700' : 'text-red-600'"
          >
            ৳{{ erp.netOperatingProfitBdt() | number }}
          </p>
          <p class="mt-1 text-[11px] text-zinc-500">
            {{ i18n.bi('Supplier Payable Due:', 'সাপ্লায়ার বকেয়া:') }} <span class="font-mono font-semibold text-zinc-900">৳{{ erp.totalSupplierDueBdt() | number }}</span>
          </p>
        </div>
      </div>

      <!-- Quick Navigation Links to Connected ERP Submodules -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
        <a routerLink="/admin/suppliers" class="rounded-xl border border-zinc-200 bg-white p-3.5 hover:border-zinc-950 transition-colors flex items-center justify-between">
          <div>
            <p class="font-semibold text-zinc-950">{{ i18n.bi('Suppliers & Due', 'সাপ্লায়ার ও বকেয়া') }}</p>
            <p class="text-[11px] text-zinc-500">৳{{ erp.totalSupplierDueBdt() | number }} {{ i18n.bi('payable', 'পরিশোধযোগ্য') }}</p>
          </div>
          <mat-icon class="!text-[18px] text-zinc-400">arrow_forward</mat-icon>
        </a>
        <a routerLink="/admin/suppliers/direct-purchase" class="rounded-xl border border-zinc-200 bg-white p-3.5 hover:border-zinc-950 transition-colors flex items-center justify-between">
          <div>
            <p class="font-semibold text-zinc-950">{{ i18n.bi('Direct Purchase', 'সরাসরি ক্রয়') }}</p>
            <p class="text-[11px] text-zinc-500">{{ erp.purchases().length }} {{ i18n.bi('purchase orders', 'টি পারচেজ অর্ডার') }}</p>
          </div>
          <mat-icon class="!text-[18px] text-zinc-400">arrow_forward</mat-icon>
        </a>
        <a routerLink="/admin/reports/asset-valuation" class="rounded-xl border border-zinc-200 bg-white p-3.5 hover:border-zinc-950 transition-colors flex items-center justify-between">
          <div>
            <p class="font-semibold text-zinc-950">{{ i18n.bi('Asset Valuation', 'সম্পদ মূল্যায়ন') }}</p>
            <p class="text-[11px] text-zinc-500">৳{{ erp.assetCostValuationBdt() | number }} {{ i18n.bi('cost', 'ক্রয়মূল্যে') }}</p>
          </div>
          <mat-icon class="!text-[18px] text-zinc-400">arrow_forward</mat-icon>
        </a>
        <a routerLink="/admin/stock-adjustment" class="rounded-xl border border-zinc-200 bg-white p-3.5 hover:border-zinc-950 transition-colors flex items-center justify-between">
          <div>
            <p class="font-semibold text-zinc-950">{{ i18n.bi('Stock & Damage', 'স্টক ও ড্যামেজ') }}</p>
            <p class="text-[11px] text-zinc-500">{{ erp.damages().length }} {{ i18n.bi('damage logs', 'টি ড্যামেজ লগ') }}</p>
          </div>
          <mat-icon class="!text-[18px] text-zinc-400">arrow_forward</mat-icon>
        </a>
      </div>

      <!-- Wallets Section -->
      <div class="rounded-xl border border-zinc-200 bg-white p-5">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3">
          <div>
            <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Cash, Bank, bKash & Nagad Wallets', 'ক্যাশ, ব্যাংক, বিকাশ ও নগদ ওয়ালেট') }}</h2>
            <p class="text-xs text-zinc-500">{{ i18n.bi('Every supplier payment, purchase, or expense automatically updates the chosen wallet.', 'প্রতিটি সাপ্লায়ার পেমেন্ট, ক্রয় বা খরচ নির্বাচিত ওয়ালেটে স্বয়ংক্রিয়ভাবে আপডেট হয়।') }}</p>
          </div>
          <div class="flex items-center gap-2">
            @if (erp.wallets().length === 0) {
              <button
                type="button"
                (click)="erp.initStarterWallets()"
                class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-100 whitespace-nowrap"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">auto_fix_high</mat-icon>
                <span>{{ i18n.bi('Initialize Default Wallets', 'ডিফল্ট ওয়ালেট তৈরি করুন') }}</span>
              </button>
            }
            <button
              type="button"
              (click)="openWalletModal()"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
              <span>{{ i18n.bi('Add Wallet', 'নতুন ওয়ালেট') }}</span>
            </button>
          </div>
        </div>

        @if (erp.wallets().length === 0) {
          <div class="py-8 text-center text-xs text-zinc-500">
            {{ i18n.bi('No wallets added yet. Click "Initialize Default Wallets" to create Cash Drawer, bKash Merchant, and Bank accounts.', 'এখনও কোনো ওয়ালেট যোগ করা হয়নি। ক্যাশ ড্রয়ার, বিকাশ ও ব্যাংক অ্যাকাউন্ট তৈরি করতে "ডিফল্ট ওয়ালেট তৈরি করুন"-এ ক্লিক করুন।') }}
          </div>
        } @else {
          <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (w of erp.wallets(); track w.id) {
              <div class="rounded-xl border border-zinc-200 bg-zinc-50 p-4 hover:border-zinc-300 transition-colors flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-[11px] font-mono text-zinc-500">{{ w.walletType }} · {{ w.accountNumber || 'DEFAULT' }}</p>
                  <p class="mt-0.5 text-sm font-semibold text-zinc-950 truncate">{{ w.name }}</p>
                  <p class="mt-1 font-mono text-lg font-bold tabular-nums text-zinc-950">৳{{ w.balanceBdt | number }}</p>
                </div>
                <button
                  type="button"
                  (click)="editWallet(w.id)"
                  class="rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 hover:text-zinc-950 shrink-0"
                  [title]="i18n.bi('Edit wallet', 'ওয়ালেট এডিট')"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">edit</mat-icon>
                </button>
              </div>
            }
          </div>
        }
      </div>

      <!-- Ledger Journal Table -->
      <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5">
          <div class="flex items-center gap-1.5 text-xs">
            @for (tab of ['ALL', 'IN', 'OUT']; track tab) {
              <button
                type="button"
                (click)="directionFilter.set(tab)"
                class="rounded-lg px-3 py-1.5 font-medium transition-colors whitespace-nowrap"
                [class]="directionFilter() === tab ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'"
              >
                {{ tab === 'ALL' ? i18n.bi('All Entries', 'সব লেনদেন') : tab === 'IN' ? i18n.bi('Cash In', 'জমা (+)') : i18n.bi('Cash Out', 'খরচ (−)') }}
              </button>
            }
          </div>

          <label class="block w-full sm:w-auto text-xs">
            <span class="sr-only">{{ i18n.bi('Search ledger', 'খতিয়ান খুঁজুন') }}</span>
            <input
              type="search"
              [value]="searchText()"
              (input)="searchText.set($any($event.target).value)"
              [placeholder]="i18n.bi('Search category, wallet, or note...', 'ক্যাটাগরি, ওয়ালেট বা নোট খুঁজুন...')"
              class="w-full sm:w-64 max-w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 focus:border-zinc-950 focus:outline-none"
            />
          </label>
        </div>

        @if (filteredEntries().length === 0) {
          <div class="p-10 text-center text-xs text-zinc-500">
            {{ i18n.bi('No financial ledger entries recorded yet.', 'এখনও কোনো আর্থিক লেনদেন রেকর্ড করা হয়নি।') }}
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                <tr>
                  <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Type', 'ধরন') }}</th>
                  <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Category & Note', 'খাত ও বিবরণ') }}</th>
                  <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Wallet', 'ওয়ালেট') }}</th>
                  <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Reference', 'রেফারেন্স') }}</th>
                  <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Amount', 'পরিমাণ') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-zinc-100">
                @for (e of filteredEntries(); track e.id) {
                  <tr class="hover:bg-zinc-50/70">
                    <td class="px-5 py-3 font-mono text-[11px] font-semibold text-zinc-700 whitespace-nowrap">
                      {{ e.entryType }}
                    </td>
                    <td class="px-5 py-3">
                      <p class="font-medium text-zinc-950">{{ e.category }}</p>
                      @if (e.note) {
                        <p class="text-[11px] text-zinc-500">{{ e.note }}</p>
                      }
                    </td>
                    <td class="px-5 py-3 text-zinc-700 whitespace-nowrap">{{ e.walletName || '—' }}</td>
                    <td class="px-5 py-3 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                      {{ e.referenceLabel || '—' }}
                      @if (formatTs(e.createdAt); as dt) {
                        <span class="block text-[10px] text-zinc-400">{{ dt | date: 'dd MMM y, HH:mm' }}</span>
                      }
                    </td>
                    <td
                      class="px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap"
                      [class]="e.direction === 'IN' ? 'text-emerald-700' : 'text-red-600'"
                    >
                      {{ e.direction === 'IN' ? '+' : '−' }}৳{{ e.amountBdt | number }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      <!-- Modal: Add / Edit Wallet -->
      @if (walletModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close wallet modal"
            (click)="walletModalOpen.set(false)"
            class="fixed inset-0 bg-black/50"
          ></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ editingWalletId() ? i18n.bi('Edit Wallet', 'ওয়ালেট এডিট') : i18n.bi('New Financial Wallet', 'নতুন ওয়ালেট যোগ') }}</h2>
            <form [formGroup]="walletForm" (ngSubmit)="submitWallet()" class="mt-4 space-y-3.5 text-xs">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Wallet Name', 'ওয়ালেটের নাম') }}</span>
                <input formControlName="name" placeholder="e.g. bKash Merchant / City Bank" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950" />
              </label>

              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Type', 'ধরন') }}</span>
                  <select formControlName="walletType" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                    <option value="CASH">Cash</option>
                    <option value="BKASH">bKash</option>
                    <option value="NAGAD">Nagad</option>
                    <option value="BANK">Bank Account</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>

                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Account / Phone No.', 'অ্যাকাউন্ট / ফোন নম্বর') }}</span>
                  <input formControlName="accountNumber" placeholder="Optional" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
                </label>
              </div>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Current Balance (BDT)', 'বর্তমান ব্যালেন্স (টাকা)') }}</span>
                <input type="number" formControlName="balanceBdt" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="walletModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="walletForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800 disabled:opacity-50">
                  {{ saving() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Wallet', 'ওয়ালেট সেভ করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Modal: Record Expense / Income -->
      @if (entryModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close entry modal"
            (click)="entryModalOpen.set(false)"
            class="fixed inset-0 bg-black/50"
          ></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 class="text-base font-bold text-zinc-950">{{ i18n.bi('Record Financial Journal Entry', 'আর্থিক লেনদেন এন্ট্রি করুন') }}</h2>
            <form [formGroup]="entryForm" (ngSubmit)="submitEntry()" class="mt-4 space-y-3.5 text-xs">
              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Entry Type', 'এন্ট্রির ধরন') }}</span>
                  <select formControlName="entryType" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                    <option value="EXPENSE">Operating Expense (Out)</option>
                    <option value="INCOME">Direct Income (In)</option>
                    <option value="COD_SETTLEMENT">Courier COD Settlement (In)</option>
                    <option value="WALLET_ADJUST">Wallet Adjustment</option>
                  </select>
                </label>

                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Cash Direction', 'ক্যাশের দিক') }}</span>
                  <select formControlName="direction" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                    <option value="OUT">Cash Out (−)</option>
                    <option value="IN">Cash In (+)</option>
                  </select>
                </label>
              </div>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Category', 'খাত / ক্যাটাগরি') }}</span>
                <select formControlName="category" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                  <option value="Ads Spend">Meta / TikTok Ads Spend</option>
                  <option value="Office Rent">Office Rent</option>
                  <option value="Staff Salary">Staff Salary</option>
                  <option value="Packaging">Packaging & Poly</option>
                  <option value="Courier Fee">Courier / Delivery Charge</option>
                  <option value="Utility">Internet / Utility</option>
                  <option value="Sales Settlement">Steadfast / Pathao Settlement</option>
                  <option value="Owner Capital">Owner Capital Deposit</option>
                  <option value="Other">Other</option>
                </select>
              </label>

              <div class="grid grid-cols-2 gap-3">
                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Amount (BDT)', 'পরিমাণ (টাকা)') }}</span>
                  <input type="number" formControlName="amountBdt" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-zinc-950" />
                </label>

                <label class="block font-medium text-zinc-700">
                  <span>{{ i18n.bi('Wallet', 'ওয়ালেট') }}</span>
                  <select formControlName="walletId" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-zinc-950">
                    <option value="">{{ i18n.bi('No Wallet / Memo Only', 'ওয়ালেট ছাড়া / মেমো') }}</option>
                    @for (w of erp.wallets(); track w.id) {
                      <option [value]="w.id">{{ w.name }} (৳{{ w.balanceBdt | number }})</option>
                    }
                  </select>
                </label>
              </div>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Note / Reference', 'নোট / রেফারেন্স') }}</span>
                <textarea formControlName="note" rows="2" placeholder="Optional voucher or courier payout ref..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950"></textarea>
              </label>

              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="entryModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">{{ i18n.bi('Cancel', 'বাতিল') }}</button>
                <button type="submit" [disabled]="entryForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800 disabled:opacity-50">
                  {{ saving() ? i18n.bi('Posting...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Post Ledger Entry', 'খতিয়ানে পোস্ট করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminAccountsPage {
  readonly erp = inject(TenantErpService);
  readonly i18n = inject(AdminI18nService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly directionFilter = signal<string>('ALL');
  readonly searchText = signal<string>('');
  readonly walletModalOpen = signal(false);
  readonly entryModalOpen = signal(false);
  readonly editingWalletId = signal<string | null>(null);
  readonly saving = signal(false);

  readonly filteredEntries = computed(() => {
    const dir = this.directionFilter();
    const q = this.searchText().trim().toLowerCase();
    return this.erp.ledgerEntries().filter((e) => {
      if (dir !== 'ALL' && e.direction !== dir) return false;
      if (q) {
        const hay = `${e.category} ${e.entryType} ${e.walletName || ''} ${e.note || ''} ${e.referenceLabel || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly walletForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    walletType: ['CASH' as WalletType, [Validators.required]],
    accountNumber: [''],
    balanceBdt: [0, [Validators.required]],
  });

  readonly entryForm = this.fb.nonNullable.group({
    entryType: ['EXPENSE' as LedgerEntryType, [Validators.required]],
    direction: ['OUT' as 'IN' | 'OUT', [Validators.required]],
    category: ['Ads Spend', [Validators.required]],
    amountBdt: [500, [Validators.required, Validators.min(1)]],
    walletId: [''],
    note: [''],
  });

  openWalletModal(): void {
    this.editingWalletId.set(null);
    this.walletForm.reset({ name: '', walletType: 'CASH', accountNumber: '', balanceBdt: 0 });
    this.walletModalOpen.set(true);
  }

  editWallet(walletId: string): void {
    const w = this.erp.wallets().find((x) => x.id === walletId);
    if (!w) return;
    this.editingWalletId.set(w.id);
    this.walletForm.patchValue({
      name: w.name,
      walletType: w.walletType,
      accountNumber: w.accountNumber ?? '',
      balanceBdt: w.balanceBdt,
    });
    this.walletModalOpen.set(true);
  }

  async submitWallet(): Promise<void> {
    if (this.walletForm.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const v = this.walletForm.getRawValue();
      await this.erp.saveWallet({
        id: this.editingWalletId() ?? undefined,
        name: v.name,
        walletType: v.walletType,
        accountNumber: v.accountNumber,
        balanceBdt: v.balanceBdt,
        active: true,
      });
      this.walletModalOpen.set(false);
    } catch (err) {
      this.toast.show('Wallet error', err instanceof Error ? err.message : 'Unable to save wallet.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  openEntryModal(mode: 'EXPENSE' | 'INCOME'): void {
    const defaultWallet = this.erp.wallets()[0]?.id || '';
    this.entryForm.reset({
      entryType: mode,
      direction: mode === 'INCOME' ? 'IN' : 'OUT',
      category: mode === 'INCOME' ? 'Sales Settlement' : 'Ads Spend',
      amountBdt: 500,
      walletId: defaultWallet,
      note: '',
    });
    this.entryModalOpen.set(true);
  }

  async submitEntry(): Promise<void> {
    if (this.entryForm.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const v = this.entryForm.getRawValue();
      await this.erp.recordLedgerEntry({
        entryType: v.entryType,
        category: v.category,
        amountBdt: v.amountBdt,
        direction: v.direction,
        walletId: v.walletId || undefined,
        note: v.note,
      });
      this.entryModalOpen.set(false);
      this.toast.show('Ledger posted', `${v.category}: ৳${v.amountBdt}`, 'success');
    } catch (err) {
      this.toast.show('Ledger error', err instanceof Error ? err.message : 'Unable to post entry.', 'danger');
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

  exportLedgerCsv(): void {
    const rows = [
      ['Type', 'Direction', 'Category', 'AmountBDT', 'Wallet', 'Reference', 'Note'],
      ...this.filteredEntries().map((e) => [
        e.entryType,
        e.direction,
        e.category,
        String(e.amountBdt),
        e.walletName ?? '',
        e.referenceLabel ?? '',
        (e.note ?? '').replace(/"/g, '""'),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecomsentrix-ledger-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
