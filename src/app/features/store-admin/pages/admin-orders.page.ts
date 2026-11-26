import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import {
  FraudCheckResult,
  OrderStatus,
  StoreOrder,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';

@Component({
  selector: 'app-admin-orders-page',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <!-- Top Action Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1">
          <button
            type="button"
            (click)="viewMode.set('ORDERS')"
            class="rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="viewMode() === 'ORDERS' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('All Orders', 'সকল অর্ডার') }} ({{ tenantAdmin.orders().length }})
          </button>
          <button
            type="button"
            (click)="viewMode.set('INCOMPLETE')"
            class="rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="viewMode() === 'INCOMPLETE' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Incomplete Carts', 'অসম্পূর্ণ অর্ডার') }} ({{ tenantAdmin.incompleteOrders().length }})
          </button>
        </div>

        <div class="flex w-full sm:w-auto items-center gap-2">
          <input
            type="search"
            [value]="searchQuery()"
            (input)="searchQuery.set($any($event.target).value)"
            [placeholder]="i18n.bi('Search order ID, phone, name...', 'অর্ডার আইডি, ফোন বা নাম খুঁজুন...')"
            class="flex-1 sm:w-56 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs focus:border-zinc-950 focus:outline-none"
          />
          <button
            type="button"
            (click)="exportCsv()"
            class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">download</mat-icon>
            <span>{{ i18n.bi('Download CSV', 'CSV ডাউনলোড') }}</span>
          </button>
        </div>
      </div>

      @if (viewMode() === 'ORDERS') {
        <!-- Status Filter Tabs (Sellicom Order Tabs Parity) -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          @for (tab of statusTabs; track tab.key) {
            <button
              type="button"
              (click)="statusFilter.set(tab.key)"
              class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              [class]="
                statusFilter() === tab.key
                  ? 'border-zinc-950 bg-zinc-950 text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
              "
            >
              {{ i18n.bi(tab.label, tab.labelBn) }} ({{ countForTab(tab.key) }})
            </button>
          }
        </div>

        <!-- Orders Table (Desktop) & Cards (Mobile) -->
        @if (filteredOrders().length === 0) {
          <div class="rounded-xl border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
            {{ i18n.bi('No orders match your filter. Orders placed on your storefront appear here live.', 'ফিল্টারের সাথে মিলে যাওয়া কোনো অর্ডার নেই। স্টোর থেকে অর্ডার এলে এখানে দেখা যাবে।') }}
          </div>
        } @else {
          <!-- Desktop Table -->
          <div class="hidden md:block rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                  <tr>
                    <th class="px-4 py-3 font-medium">{{ i18n.bi('Order ID', 'অর্ডার আইডি') }}</th>
                    <th class="px-4 py-3 font-medium">{{ i18n.bi('Customer & Contact', 'কাস্টমার ও যোগাযোগ') }}</th>
                    <th class="px-4 py-3 font-medium">{{ i18n.bi('Fraud Rate', 'ফ্রড রেট') }}</th>
                    <th class="px-4 py-3 font-medium">{{ i18n.bi('Items & Total', 'পণ্য ও মোট') }}</th>
                    <th class="px-4 py-3 font-medium">{{ i18n.bi('Courier', 'কুরিয়ার') }}</th>
                    <th class="px-4 py-3 font-medium">{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                    <th class="px-4 py-3 font-medium text-right">{{ i18n.bi('Actions', 'অ্যাকশন') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-zinc-100">
                  @for (ord of filteredOrders(); track ord.id) {
                    <tr class="hover:bg-zinc-50/70" [class]="!ord.isRead ? 'bg-zinc-50/80' : ''">
                      <td class="px-4 py-3 align-top">
                        <p class="font-mono font-semibold text-zinc-950">{{ ord.orderNumber }}</p>
                        <p class="mt-0.5 text-[11px] font-medium" [class]="ord.isRepeatCustomer ? 'text-amber-700' : 'text-emerald-700'">
                          {{ ord.isRepeatCustomer ? i18n.bi('OLD ORDERS', 'পুরাতন কাস্টমার') + ' · ' + (ord.previousOrderCount || 1) : i18n.bi('NEW ORDER', 'নতুন অর্ডার') }}
                        </p>
                        @if (ord.isPreOrder) {
                          <p class="mt-0.5 font-mono text-[10px] text-blue-700">PRE-ORDER</p>
                        }
                      </td>

                      <td class="px-4 py-3 align-top">
                        <p class="font-semibold text-zinc-950">{{ ord.customerName }}</p>
                        <p class="font-mono text-zinc-700">{{ ord.customerPhone }}</p>
                        <p class="mt-0.5 max-w-[220px] truncate text-[11px] text-zinc-500">{{ ord.customerAddress }}</p>
                        <div class="mt-1.5 flex items-center gap-3 text-[11px] font-medium">
                          <a
                            [href]="'tel:' + ord.customerPhone"
                            class="inline-flex items-center gap-1 text-zinc-700 hover:text-zinc-950"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">call</mat-icon>
                            <span>{{ i18n.bi('Call', 'কল') }}</span>
                          </a>
                          <a
                            [href]="'https://wa.me/88' + ord.customerPhone"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">chat</mat-icon>
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </td>

                      <td class="px-4 py-3 align-top">
                        <p
                          class="font-mono text-sm font-bold tabular-nums"
                          [class]="(ord.fraudSuccessRate ?? 100) < 65 ? 'text-red-600' : (ord.fraudSuccessRate ?? 100) < 82 ? 'text-amber-600' : 'text-emerald-700'"
                        >
                          {{ ord.fraudSuccessRate ?? 100 }}%
                        </p>
                        <button
                          type="button"
                          (click)="openFraudModal(ord)"
                          class="mt-1 text-[11px] font-medium text-zinc-600 underline decoration-zinc-300 hover:text-zinc-950"
                        >
                          {{ i18n.bi('Details', 'বিস্তারিত') }}
                        </button>
                      </td>

                      <td class="px-4 py-3 align-top">
                        <p class="font-mono font-semibold text-zinc-950 tabular-nums">৳{{ ord.grandTotal | number }}</p>
                        <p class="mt-0.5 text-[11px] text-zinc-500">
                          {{ ord.paymentMethod }} · {{ ord.paymentStatus }}
                        </p>
                        <p class="mt-0.5 text-[11px] text-zinc-500 truncate max-w-[180px]">
                          {{ ord.items[0]?.name }} {{ ord.items.length > 1 ? '+' + (ord.items.length - 1) : '' }}
                        </p>
                      </td>

                      <td class="px-4 py-3 align-top">
                        @if (ord.courierName) {
                          <p class="font-medium text-zinc-950">{{ ord.courierName }}</p>
                          <p class="font-mono text-[11px] text-zinc-500">{{ ord.trackingCode }}</p>
                        } @else {
                          <button
                            type="button"
                            (click)="openCourierModal(ord)"
                            class="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">local_shipping</mat-icon>
                            <span>{{ i18n.bi('Book Parcel', 'পার্সেল বুক') }}</span>
                          </button>
                        }
                      </td>

                      <td class="px-4 py-3 align-top">
                        <select
                          [value]="ord.orderStatus"
                          [disabled]="ord.orderStatus === 'CANCELLED' || ord.orderStatus === 'RETURN'"
                          (change)="changeStatus(ord, $any($event.target).value)"
                          class="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-900 disabled:opacity-60"
                        >
                          @for (st of allStatuses; track st) {
                            <option [value]="st">{{ st }}</option>
                          }
                        </select>
                        @if (ord.orderStatus === 'DELIVERED') {
                          <p class="mt-1 text-[10px] font-medium text-emerald-700">{{ i18n.bi('Pixel Released', 'পিক্সেল পাঠানো হয়েছে') }}</p>
                        } @else {
                          <p class="mt-1 text-[10px] text-zinc-400">{{ i18n.bi('Pixel Held', 'পিক্সেল হোল্ড') }}</p>
                        }
                      </td>

                      <td class="px-4 py-3 align-top text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          (click)="invoiceOrder.set(ord)"
                          class="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">receipt_long</mat-icon>
                          <span>{{ i18n.bi('Invoice', 'ইনভয়েস') }}</span>
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- Mobile Order Cards -->
          <div class="space-y-3 md:hidden">
            @for (ord of filteredOrders(); track ord.id) {
              <div class="rounded-xl border border-zinc-200 bg-white p-4 text-xs space-y-2.5 hover:border-zinc-300 transition-colors">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <span class="font-mono font-bold text-zinc-950">{{ ord.orderNumber }}</span>
                    <span class="ml-2 text-[11px] font-medium" [class]="ord.isRepeatCustomer ? 'text-amber-700' : 'text-emerald-700'">
                      {{ ord.isRepeatCustomer ? i18n.bi('Repeat', 'পুরাতন') + ' · ' + (ord.previousOrderCount || 1) : i18n.bi('New', 'নতুন') }}
                    </span>
                  </div>
                  <span class="font-mono font-semibold text-zinc-950 tabular-nums">৳{{ ord.grandTotal | number }}</span>
                </div>
                <div class="flex items-center justify-between gap-2 text-zinc-600">
                  <span class="truncate">{{ ord.customerName }} · {{ ord.customerPhone }}</span>
                  <span class="font-mono font-semibold shrink-0" [class]="(ord.fraudSuccessRate ?? 100) < 65 ? 'text-red-600' : 'text-emerald-700'">
                    {{ ord.fraudSuccessRate ?? 100 }}%
                  </span>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-100">
                  <select
                    [value]="ord.orderStatus"
                    (change)="changeStatus(ord, $any($event.target).value)"
                    class="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs font-medium"
                  >
                    @for (st of allStatuses; track st) {
                      <option [value]="st">{{ st }}</option>
                    }
                  </select>
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      (click)="openFraudModal(ord)"
                      class="rounded border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      {{ i18n.bi('Fraud Info', 'ফ্রড রিপোর্ট') }}
                    </button>
                    <button
                      type="button"
                      (click)="invoiceOrder.set(ord)"
                      class="rounded border border-zinc-200 px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-50"
                    >
                      {{ i18n.bi('Invoice', 'ইনভয়েস') }}
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>
        }
      } @else {
        <!-- INCOMPLETE ORDERS TAB -->
        <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          @if (tenantAdmin.incompleteOrders().length === 0) {
            <p class="p-8 text-center text-xs text-zinc-500">
              {{ i18n.bi('No abandoned checkouts captured yet. When buyers type their phone at checkout without submitting, leads appear here automatically.', 'এখনও কোনো অসম্পূর্ণ চেকআউট আসেনি। ক্রেতা নাম্বার লিখে অর্ডার সাবমিট না করলে তা স্বয়ংক্রিয়ভাবে এখানে জমা হবে।') }}
            </p>
          } @else {
            <div class="divide-y divide-zinc-100">
              @for (inc of tenantAdmin.incompleteOrders(); track inc.id) {
                <div class="flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
                  <div>
                    <p class="font-semibold text-zinc-950">{{ inc.customerName || i18n.bi('Guest Shopper', 'অতিথি ক্রেতা') }} · <span class="font-mono">{{ inc.customerPhone }}</span></p>
                    <p class="mt-0.5 text-zinc-500">{{ inc.cartSummary || i18n.bi('Checkout items', 'চেকআউট পণ্য') }} · Est. ৳{{ inc.estimatedTotal | number }}</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <a
                      [href]="'https://wa.me/88' + inc.customerPhone"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-800"
                    >
                      {{ i18n.bi('WhatsApp Recover', 'WhatsApp-এ রিকভার') }}
                    </a>
                    <a
                      [href]="'tel:' + inc.customerPhone"
                      class="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-800"
                    >
                      {{ i18n.bi('Call', 'কল') }}
                    </a>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- FRAUD DETAILS MODAL -->
      @if (fraudModalOrder(); as fOrd) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="fraudModalOrder.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div class="flex items-center justify-between border-b border-zinc-200 pb-3">
              <div>
                <h3 class="text-sm font-semibold text-zinc-950">Courier Fraud Report · {{ fOrd.customerPhone }}</h3>
                <p class="text-xs text-zinc-500">{{ fOrd.customerName }} ({{ fOrd.orderNumber }})</p>
              </div>
              <button type="button" (click)="fraudModalOrder.set(null)" class="text-zinc-400 hover:text-zinc-900">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="mt-4 space-y-3 text-xs">
              @if (fraudLoading()) {
                <p class="text-zinc-500">Querying live Bangladesh courier parcel history...</p>
              } @else if (fraudResult(); as res) {
                <div class="flex items-center justify-between rounded-lg bg-zinc-50 border border-zinc-200 p-3">
                  <div>
                    <p class="text-zinc-500">Delivery Success Rate</p>
                    <p class="font-mono text-2xl font-bold tabular-nums" [class]="res.successRate < 65 ? 'text-red-600' : 'text-emerald-700'">
                      {{ res.successRate }}%
                    </p>
                  </div>
                  <div class="text-right font-mono tabular-nums">
                    <p>Total: {{ res.totalParcels }}</p>
                    <p class="text-emerald-700">Delivered: {{ res.delivered }}</p>
                    <p class="text-red-600">Cancelled: {{ res.cancelled }}</p>
                  </div>
                </div>

                <div class="divide-y divide-zinc-100 border border-zinc-200 rounded-lg">
                  @for (c of res.couriers; track c.name) {
                    <div class="flex items-center justify-between px-3 py-2">
                      <span class="font-medium text-zinc-900">{{ c.name }}</span>
                      <span class="font-mono tabular-nums text-zinc-600">
                        {{ c.delivered }}/{{ c.total }} ({{ c.successRate }}%)
                      </span>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- COURIER BOOKING MODAL -->
      @if (courierModalOrder(); as cOrd) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="courierModalOrder.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <h3 class="text-sm font-semibold text-zinc-950">Dispatch to Courier · {{ cOrd.orderNumber }}</h3>
            <form [formGroup]="courierForm" (ngSubmit)="submitCourier(cOrd)" class="mt-4 space-y-3 text-xs">
              <label class="block font-medium text-zinc-700">
                <span>Select Courier Partner</span>
                <select formControlName="courierName" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="Steadfast">Steadfast Courier</option>
                  <option value="Pathao">Pathao Courier</option>
                  <option value="RedX">RedX Logistics</option>
                </select>
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Consignment / Tracking Code</span>
                <input formControlName="trackingCode" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <button type="submit" class="w-full rounded-lg bg-zinc-950 py-2 font-medium text-white hover:bg-zinc-800">
                Confirm Courier & Mark Sent
              </button>
            </form>
          </div>
        </div>
      }

      <!-- INVOICE PREVIEW MODAL -->
      @if (invoiceOrder(); as inv) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="invoiceOrder.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl text-xs">
            <div class="flex items-start justify-between border-b border-zinc-200 pb-4">
              <div>
                <p class="text-base font-bold text-zinc-950">{{ saas.activeTenant()?.name }}</p>
                <p class="text-zinc-500">Invoice {{ inv.orderNumber }}</p>
              </div>
              <button type="button" (click)="printInvoice()" class="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 font-medium text-white">
                <mat-icon class="!text-[15px] !w-4 !h-4">print</mat-icon>
                <span>Print</span>
              </button>
            </div>
            <div class="mt-4 space-y-1 text-zinc-700">
              <p><strong>Bill To:</strong> {{ inv.customerName }} ({{ inv.customerPhone }})</p>
              <p><strong>Address:</strong> {{ inv.customerAddress }}</p>
              <p><strong>Payment:</strong> {{ inv.paymentMethod }} · {{ inv.paymentStatus }}</p>
            </div>
            <table class="mt-4 w-full border-t border-zinc-200">
              <thead class="border-b border-zinc-200 text-zinc-500">
                <tr>
                  <th class="py-2 text-left">Item</th>
                  <th class="py-2 text-right">Qty</th>
                  <th class="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-zinc-100">
                @for (it of inv.items; track it.productId) {
                  <tr>
                    <td class="py-2">{{ it.name }}</td>
                    <td class="py-2 text-right font-mono tabular-nums">{{ it.qty }}</td>
                    <td class="py-2 text-right font-mono tabular-nums">৳{{ it.unitSaleSnapshot * it.qty | number }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <div class="mt-4 border-t border-zinc-200 pt-3 flex justify-between font-semibold text-sm text-zinc-950">
              <span>Grand Total (incl. Delivery ৳{{ inv.deliveryCharge }})</span>
              <span class="font-mono tabular-nums">৳{{ inv.grandTotal | number }}</span>
            </div>
            <p class="mt-4 text-[11px] text-zinc-500">{{ saas.activeTenant()?.invoiceSettings?.footerNote }}</p>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminOrdersPage {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly i18n = inject(AdminI18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly formBuilder = inject(FormBuilder);

  readonly viewMode = signal<'ORDERS' | 'INCOMPLETE'>(
    this.route.snapshot.data['incomplete'] ? 'INCOMPLETE' : 'ORDERS',
  );
  readonly statusFilter = signal<string>('ALL');
  readonly searchQuery = signal<string>('');
  readonly fraudModalOrder = signal<StoreOrder | null>(null);
  readonly fraudLoading = signal(false);
  readonly fraudResult = signal<FraudCheckResult | null>(null);
  readonly courierModalOrder = signal<StoreOrder | null>(null);
  readonly invoiceOrder = signal<StoreOrder | null>(null);

  readonly allStatuses: OrderStatus[] = [
    'PENDING',
    'CONFIRMED',
    'PROCESSING',
    'SHIPPED',
    'SENT_TO_COURIER',
    'DELIVERED',
    'CANCELLED',
    'HOLD',
    'RETURN',
  ];

  readonly statusTabs = [
    { key: 'ALL', label: 'All', labelBn: 'সব' },
    { key: 'UNREAD', label: 'Unread', labelBn: 'নতুন' },
    { key: 'PENDING', label: 'Pending', labelBn: 'পেন্ডিং' },
    { key: 'CONFIRMED', label: 'Confirmed', labelBn: 'কনফার্মড' },
    { key: 'SENT_TO_COURIER', label: 'Courier', labelBn: 'কুরিয়ারে' },
    { key: 'DELIVERED', label: 'Delivered', labelBn: 'ডেলিভার্ড' },
    { key: 'HOLD', label: 'Hold', labelBn: 'হোল্ড' },
    { key: 'CANCELLED', label: 'Cancelled', labelBn: 'বাতিল' },
  ];

  readonly courierForm = this.formBuilder.nonNullable.group({
    courierName: ['Steadfast'],
    trackingCode: [`SF-${Date.now().toString().slice(-6)}`],
  });

  readonly filteredOrders = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const st = this.statusFilter();
    return this.tenantAdmin.orders().filter((o) => {
      if (st === 'UNREAD' && o.isRead) return false;
      if (st !== 'ALL' && st !== 'UNREAD' && o.orderStatus !== st) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.includes(q) ||
        o.customerAddress.toLowerCase().includes(q)
      );
    });
  });

  countForTab(key: string): number {
    const all = this.tenantAdmin.orders();
    if (key === 'ALL') return all.length;
    if (key === 'UNREAD') return all.filter((o) => !o.isRead).length;
    return all.filter((o) => o.orderStatus === key).length;
  }

  async changeStatus(ord: StoreOrder, status: OrderStatus): Promise<void> {
    await this.tenantAdmin.updateOrderStatus(ord, status);
    this.toast.show(
      `Order ${ord.orderNumber} → ${status}`,
      status === 'DELIVERED' ? 'Meta Pixel Isolate notified.' : undefined,
      'success',
    );
  }

  async openFraudModal(ord: StoreOrder): Promise<void> {
    this.fraudModalOrder.set(ord);
    this.fraudLoading.set(true);
    try {
      const res = await this.tenantAdmin.runFraudLookup(ord.customerPhone);
      this.fraudResult.set(res);
    } catch {
      this.toast.show('Fraud check failed', 'Could not fetch courier data.', 'warning');
    } finally {
      this.fraudLoading.set(false);
    }
  }

  openCourierModal(ord: StoreOrder): void {
    this.courierForm.patchValue({
      courierName: 'Steadfast',
      trackingCode: `SF-${ord.orderNumber.replace(/\D/g, '')}-${Date.now().toString().slice(-4)}`,
    });
    this.courierModalOrder.set(ord);
  }

  async submitCourier(ord: StoreOrder): Promise<void> {
    const v = this.courierForm.getRawValue();
    await this.tenantAdmin.updateOrderStatus(ord, 'SENT_TO_COURIER', {
      courierName: v.courierName,
      trackingCode: v.trackingCode,
    });
    this.courierModalOrder.set(null);
    this.toast.show('Dispatched to Courier', `${v.courierName} · ${v.trackingCode}`, 'success');
  }

  exportCsv(): void {
    const rows = [
      ['OrderNumber', 'CustomerName', 'Phone', 'Address', 'Status', 'Payment', 'FraudRate', 'GrandTotal'].join(','),
      ...this.filteredOrders().map((o) =>
        [
          o.orderNumber,
          `"${o.customerName.replace(/"/g, '""')}"`,
          o.customerPhone,
          `"${o.customerAddress.replace(/"/g, '""')}"`,
          o.orderStatus,
          o.paymentMethod,
          `${o.fraudSuccessRate ?? 100}%`,
          o.grandTotal,
        ].join(','),
      ),
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders-${this.saas.activeTenant()?.slug || 'store'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  printInvoice(): void {
    window.print();
  }
}
