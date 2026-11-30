import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { StoreProduct } from '../../../core/models/saas.models';
import { SentrixCartLine } from './sentrix-checkout-and-confirm';
import {
  CustomerAddress,
  CustomerOrderRecord,
  CustomerOrderStatus,
  CustomerPortalTab,
  SentrixCustomerAuth,
} from './sentrix-customer-auth';
import { SentrixProductCard } from './sentrix-product-card';

const ORDER_STATUS_TABS: ('All' | CustomerOrderStatus)[] = [
  'Pending',
  'Confirm',
  'Pickup',
  'Processing',
  'On The Way',
  'Delivered',
  'Cancelled',
  'All',
];

@Component({
  selector: 'app-sentrix-customer-portal',
  imports: [DecimalPipe, ReactiveFormsModule, MatIconModule, SentrixProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.profile(); as user) {
      <section [class]="isMobileView() ? 'py-4 space-y-4' : 'py-6 sm:py-8'">
        <div [class]="isMobileView() ? 'space-y-4' : 'grid grid-cols-12 gap-6 items-start'">
          <!-- ==================== LEFT SIDEBAR (DESKTOP) / COMPACT MOBILE TAB BAR ==================== -->
          @if (isMobileView()) {
            <!-- Mobile Native Profile Header + Quick Horizontal Section Switcher -->
            <div
              class="rounded-2xl border p-4 space-y-3"
              [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <div
                    class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-xs"
                    [style.background-color]="primaryColor()"
                  >
                    {{ user.avatarInitials }}
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <h2 class="text-sm font-extrabold truncate">{{ user.name }}</h2>
                      @if (user.verified) {
                        <span class="inline-flex items-center rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                          ✓ {{ isBn() ? 'ভেরিফায়েড' : 'Verified' }}
                        </span>
                      }
                    </div>
                    <p class="text-[11px] opacity-65 tabular-nums truncate">{{ user.phone }}</p>
                  </div>
                </div>
                <button
                  type="button"
                  (click)="logoutRequested.emit()"
                  class="inline-flex items-center gap-1 rounded-xl border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-500"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">logout</mat-icon>
                  <span>{{ isBn() ? 'লগআউট' : 'Logout' }}</span>
                </button>
              </div>

              <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                @for (item of navItems(); track item.id) {
                  <button
                    type="button"
                    (click)="selectTab(item.id)"
                    class="inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap"
                    [style.background-color]="activeTab() === item.id ? primarySoft() : ''"
                    [style.border-color]="activeTab() === item.id ? primaryColor() : ''"
                    [style.color]="activeTab() === item.id ? primaryColor() : ''"
                    [class]="activeTab() === item.id ? '' : (darkMode() ? 'border-white/10 bg-white/[0.03] text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-700')"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">{{ item.icon }}</mat-icon>
                    <span>{{ isBn() ? item.labelBn : item.label }}</span>
                  </button>
                }
              </div>
            </div>
          } @else {
            <aside class="col-span-12 lg:col-span-3 space-y-4">
              <!-- User Avatar Card -->
              <div class="flex flex-col items-center text-center pt-1">
                <div
                  class="flex h-20 w-20 items-center justify-center rounded-full border-4 text-xl font-black text-white shadow-sm"
                  [style.background-color]="primaryColor()"
                  [style.border-color]="primarySoft()"
                >
                  {{ user.avatarInitials }}
                </div>
                <h2 class="mt-3 text-base font-extrabold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                  {{ user.name }}
                </h2>
                <p class="text-xs tabular-nums" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                  {{ user.phone }}
                </p>
              </div>

              <!-- Vertical Navigation Card (Matches Reference Screenshots) -->
              <nav
                class="rounded-2xl border p-2 space-y-0.5"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
              >
                @for (item of navItems(); track item.id) {
                  @let active = activeTab() === item.id;
                  <button
                    type="button"
                    (click)="selectTab(item.id)"
                    class="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-all"
                    [style.background-color]="active ? primarySoft() : ''"
                    [style.color]="active ? primaryColor() : ''"
                    [style.border-right]="active ? '3px solid ' + primaryColor() : '3px solid transparent'"
                    [class]="active ? 'font-bold' : (darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950')"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ item.icon }}</mat-icon>
                    <span class="truncate">{{ isBn() ? item.labelBn : item.label }}</span>
                  </button>
                }

                <div class="pt-1.5 mt-1.5 border-t" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                  <button
                    type="button"
                    (click)="logoutRequested.emit()"
                    class="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold text-rose-500 transition-colors hover:bg-rose-500/10"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">logout</mat-icon>
                    <span>{{ isBn() ? 'লগআউট' : 'Log Out' }}</span>
                  </button>
                </div>
              </nav>
            </aside>
          }

          <!-- ==================== RIGHT PORTAL CONTENT PANE ==================== -->
          <div [class]="isMobileView() ? 'space-y-4' : 'col-span-12 lg:col-span-9 space-y-5'">
            <!-- Page Header -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 class="text-lg sm:text-xl font-extrabold tracking-tight" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                  {{ activeTitle() }}
                </h1>
              </div>
              <div class="flex items-center gap-2">
                @if (activeTab() === 'tickets') {
                  <button
                    type="button"
                    (click)="showTicketForm.set(!showTicketForm())"
                    class="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90"
                    [style.background-color]="primaryColor()"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">add_circle_outline</mat-icon>
                    <span>{{ isBn() ? 'নতুন টিকিট' : 'Create Ticket' }}</span>
                  </button>
                }
                @if (activeTab() === 'addresses') {
                  <button
                    type="button"
                    (click)="startAddAddress()"
                    class="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90"
                    [style.background-color]="primaryColor()"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">add_location_alt</mat-icon>
                    <span>{{ isBn() ? 'নতুন ঠিকানা' : 'Add Address' }}</span>
                  </button>
                }
                <button
                  type="button"
                  (click)="goHome.emit()"
                  class="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors"
                  [class]="darkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">storefront</mat-icon>
                  <span>{{ isBn() ? 'শপে ফিরুন' : 'Back to Shop' }}</span>
                </button>
              </div>
            </div>

            <!-- Feedback Toast Banner -->
            @if (feedbackBanner()) {
              <div class="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <span class="inline-flex items-center gap-2">
                  <mat-icon class="!text-[16px] !w-4 !h-4">check_circle</mat-icon>
                  <span>{{ feedbackBanner() }}</span>
                </span>
                <button type="button" (click)="feedbackBanner.set('')" class="opacity-70 hover:opacity-100">
                  <mat-icon class="!text-[15px] !w-4 !h-4">close</mat-icon>
                </button>
              </div>
            }

            <!-- ==================== TAB 1: DASHBOARD ==================== -->
            @if (activeTab() === 'dashboard') {
              <div class="grid gap-5 lg:grid-cols-12">
                <!-- Left Main Column (8 cols) -->
                <div class="lg:col-span-8 space-y-5">
                  <!-- 4 Crisp Colored-Border KPI Cards (Matches Reference Dashboard) -->
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <button
                      type="button"
                      (click)="selectTab('orders')"
                      class="rounded-2xl border p-3.5 text-left transition-transform hover:-translate-y-0.5"
                      [class]="darkMode() ? 'border-emerald-500/40 bg-[#151821]' : 'border-emerald-300/80 bg-white shadow-2xs'"
                    >
                      <div class="flex items-center justify-between">
                        <span class="text-xl font-extrabold tabular-nums">{{ auth.ongoingOrderCount() }}</span>
                        <mat-icon class="!text-[20px] !w-5 !h-5 text-emerald-500">local_shipping</mat-icon>
                      </div>
                      <p class="mt-2 text-[11px] font-semibold opacity-75">
                        {{ isBn() ? 'চলমান অর্ডার' : 'On Going Order' }}
                      </p>
                    </button>

                    <button
                      type="button"
                      (click)="openCheckout.emit()"
                      class="rounded-2xl border p-3.5 text-left transition-transform hover:-translate-y-0.5"
                      [style.border-color]="primaryColor() + '75'"
                      [class]="darkMode() ? 'bg-[#151821]' : 'bg-white shadow-2xs'"
                    >
                      <div class="flex items-center justify-between">
                        <span class="text-xl font-extrabold tabular-nums">{{ cartCount() }}</span>
                        <mat-icon class="!text-[20px] !w-5 !h-5" [style.color]="primaryColor()">shopping_bag</mat-icon>
                      </div>
                      <p class="mt-2 text-[11px] font-semibold opacity-75">
                        {{ isBn() ? 'কার্টে পণ্য' : 'Products in Cart' }}
                      </p>
                    </button>

                    <button
                      type="button"
                      (click)="selectTab('wishlist')"
                      class="rounded-2xl border p-3.5 text-left transition-transform hover:-translate-y-0.5"
                      [class]="darkMode() ? 'border-rose-500/40 bg-[#151821]' : 'border-rose-300/80 bg-white shadow-2xs'"
                    >
                      <div class="flex items-center justify-between">
                        <span class="text-xl font-extrabold tabular-nums">{{ wishlistedProducts().length }}</span>
                        <mat-icon class="!text-[20px] !w-5 !h-5 text-rose-500">favorite_border</mat-icon>
                      </div>
                      <p class="mt-2 text-[11px] font-semibold opacity-75">
                        {{ isBn() ? 'উইশলিস্টে পণ্য' : 'Products in Wishlist' }}
                      </p>
                    </button>

                    <button
                      type="button"
                      (click)="selectTab('orders')"
                      class="rounded-2xl border p-3.5 text-left transition-transform hover:-translate-y-0.5"
                      [class]="darkMode() ? 'border-blue-500/40 bg-[#151821]' : 'border-blue-300/80 bg-white shadow-2xs'"
                    >
                      <div class="flex items-center justify-between">
                        <span class="text-xl font-extrabold tabular-nums">{{ auth.totalOrderedCount() }}</span>
                        <mat-icon class="!text-[20px] !w-5 !h-5 text-blue-500">inventory_2</mat-icon>
                      </div>
                      <p class="mt-2 text-[11px] font-semibold opacity-75">
                        {{ isBn() ? 'মোট অর্ডার' : 'Products Ordered' }}
                      </p>
                    </button>
                  </div>

                  <!-- My Cart Live Preview Card -->
                  <div
                    class="rounded-2xl border p-5"
                    [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                  >
                    <div class="flex items-center justify-between border-b pb-3" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                      <h3 class="text-sm font-extrabold">{{ isBn() ? 'আমার কার্ট' : 'My Cart' }}</h3>
                      <span class="text-xs font-bold tabular-nums" [style.color]="primaryColor()">
                        {{ cartCount() > 0 ? cartCount() + (isBn() ? ' টি পণ্য' : ' items') : (isBn() ? 'কোনো পণ্য নেই' : 'No items') }}
                      </span>
                    </div>

                    @if (cart().length === 0) {
                      <div class="py-14 text-center space-y-2 opacity-60">
                        <mat-icon class="!text-[44px] !w-11 !h-11">remove_shopping_cart</mat-icon>
                        <p class="text-xs font-semibold">
                          {{ isBn() ? 'আপনার কার্টে এখনো কোনো পণ্য নেই।' : 'There is no product in your cart.' }}
                        </p>
                      </div>
                    } @else {
                      <div class="mt-3 divide-y" [class]="darkMode() ? 'divide-white/10' : 'divide-slate-100'">
                        @for (line of cart(); track line.key) {
                          <div class="flex items-center justify-between gap-3 py-3">
                            <div class="flex items-center gap-3 min-w-0">
                              <img
                                [src]="line.product.desktopImage"
                                [alt]="line.product.name"
                                loading="lazy"
                                decoding="async"
                                class="h-12 w-12 rounded-xl object-cover shrink-0 border"
                                [class]="darkMode() ? 'border-white/10' : 'border-slate-200'"
                                referrerpolicy="no-referrer"
                              />
                              <div class="min-w-0">
                                <p class="text-xs font-bold truncate">{{ line.product.name }}</p>
                                <p class="text-[11px] opacity-65 tabular-nums">
                                  Qty {{ line.qty }} × {{ currency() }}{{ line.unitPrice | number }}
                                </p>
                              </div>
                            </div>
                            <span class="text-xs font-extrabold tabular-nums" [style.color]="primaryColor()">
                              {{ currency() }}{{ line.unitPrice * line.qty | number }}
                            </span>
                          </div>
                        }
                      </div>
                      <div class="mt-4 flex justify-end">
                        <button
                          type="button"
                          (click)="openCheckout.emit()"
                          class="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white"
                          [style.background-color]="primaryColor()"
                        >
                          <span>{{ isBn() ? 'চেকআউট করুন' : 'Proceed to Checkout' }}</span>
                          <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                        </button>
                      </div>
                    }
                  </div>
                </div>

                <!-- Right Side Column (4 cols): Default Shipping Address + Recently Viewed -->
                <div class="lg:col-span-4 space-y-5">
                  <!-- Default Shipping Address -->
                  <div
                    class="rounded-2xl border p-4 space-y-3"
                    [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                  >
                    <h3 class="text-sm font-extrabold">{{ isBn() ? 'ডিফল্ট ডেলিভারি ঠিকানা' : 'Default Shipping Address' }}</h3>
                    @if (auth.defaultAddress(); as addr) {
                      <div class="space-y-1 text-xs">
                        <div class="flex items-center gap-2">
                          <span class="font-bold">{{ addr.fullName }}</span>
                          <span class="rounded bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                            {{ addr.tag }}
                          </span>
                        </div>
                        <p class="opacity-75 tabular-nums">{{ addr.phone }}</p>
                        <p class="opacity-75 leading-relaxed">{{ addr.addressLine }}</p>
                      </div>
                    } @else {
                      <button
                        type="button"
                        (click)="selectTab('addresses'); startAddAddress()"
                        class="w-full rounded-xl border border-dashed p-5 text-center space-y-1 transition-colors"
                        [style.border-color]="primaryColor() + '66'"
                      >
                        <p class="text-xs font-semibold opacity-65">{{ isBn() ? 'কোনো ঠিকানা যোগ করা হয়নি' : 'No address added yet' }}</p>
                        <p class="text-xs font-bold" [style.color]="primaryColor()">
                          {{ isBn() ? 'নতুন ঠিকানা যোগ করতে ক্লিক করুন' : 'Click to add new address' }}
                        </p>
                      </button>
                    }
                  </div>

                  <!-- Recently Viewed Products -->
                  <div
                    class="rounded-2xl border p-4 space-y-3"
                    [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                  >
                    <h3 class="text-sm font-extrabold">{{ isBn() ? 'সম্প্রতি দেখা পণ্য' : 'Recently Viewed' }}</h3>
                    <div class="space-y-2.5">
                      @for (rp of recentlyViewedProducts(); track rp.id) {
                        <div
                          class="flex items-center gap-3 rounded-xl border p-2.5"
                          [class]="darkMode() ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50/50'"
                        >
                          <img
                            [src]="rp.desktopImage"
                            [alt]="rp.name"
                            loading="lazy"
                            decoding="async"
                            class="h-12 w-12 rounded-lg object-cover shrink-0"
                            referrerpolicy="no-referrer"
                          />
                          <div class="min-w-0 flex-1 space-y-0.5">
                            <p class="text-xs font-bold truncate">{{ rp.name }}</p>
                            <div class="flex items-center gap-1.5 text-xs tabular-nums">
                              <span class="font-extrabold" [style.color]="primaryColor()">{{ currency() }}{{ rp.salePrice | number }}</span>
                              @if (rp.regularPrice > rp.salePrice) {
                                <span class="text-[10px] line-through opacity-50">{{ currency() }}{{ rp.regularPrice | number }}</span>
                              }
                            </div>
                            <button
                              type="button"
                              (click)="buyNow.emit(rp)"
                              class="inline-flex items-center gap-1 text-[10.5px] font-bold hover:underline"
                              [style.color]="primaryColor()"
                            >
                              <span>{{ isBn() ? 'এখনই কিনুন' : 'Buy Now' }}</span>
                              <mat-icon class="!text-[12px] !w-3 !h-3">arrow_forward</mat-icon>
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- ==================== TAB 2: ORDER HISTORY ==================== -->
            @if (activeTab() === 'orders') {
              <div class="space-y-4">
                <!-- Status Tabs -->
                <div class="flex items-center gap-4 overflow-x-auto border-b pb-2 no-scrollbar" [class]="darkMode() ? 'border-white/10' : 'border-slate-200'">
                  @for (st of orderStatusTabs; track st) {
                    <button
                      type="button"
                      (click)="orderStatusFilter.set(st)"
                      class="relative pb-2 text-xs font-bold whitespace-nowrap transition-colors"
                      [style.color]="orderStatusFilter() === st ? primaryColor() : ''"
                      [class]="orderStatusFilter() === st ? '' : (darkMode() ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900')"
                    >
                      <span>{{ st }} ({{ orderCountForStatus(st) }})</span>
                      @if (orderStatusFilter() === st) {
                        <span class="absolute bottom-0 left-0 right-0 h-0.5 rounded-full" [style.background-color]="primaryColor()"></span>
                      }
                    </button>
                  }
                </div>

                <div
                  class="rounded-2xl border p-4 space-y-3"
                  [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                >
                  @if (filteredOrders().length === 0) {
                    <p class="py-8 text-center text-xs opacity-65">
                      {{ isBn() ? 'এই স্ট্যাটাসে কোনো অর্ডার পাওয়া যায়নি।' : 'No orders found in this status.' }}
                    </p>
                  } @else {
                    @for (ord of filteredOrders(); track ord.orderNumber) {
                      <div
                        class="rounded-xl border p-3.5 transition-colors"
                        [class]="darkMode() ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50/40'"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div class="min-w-[160px]">
                            <p class="font-bold">
                              Order ID <span class="text-blue-600 dark:text-blue-400">#{{ ord.orderNumber }}</span>
                            </p>
                            <p class="text-[11px] opacity-65 mt-0.5">Placed on {{ ord.placedAt }}</p>
                          </div>
                          <div class="tabular-nums">
                            <span class="opacity-65">QTY:</span> <span class="font-bold">{{ ord.qty }}</span>
                          </div>
                          <div class="tabular-nums">
                            <span class="opacity-65">Amount:</span> <span class="font-extrabold">{{ currency() }}{{ ord.amount | number }}</span>
                          </div>
                          <span class="rounded-full px-3 py-1 text-[10.5px] font-bold" [class]="statusBadgeClass(ord.status)">
                            {{ ord.status }}
                          </span>
                          <button
                            type="button"
                            (click)="toggleOrderExpand(ord.orderNumber)"
                            class="text-xs font-bold hover:underline"
                            [style.color]="primaryColor()"
                          >
                            {{ expandedOrderId() === ord.orderNumber ? (isBn() ? 'বন্ধ করুন' : 'Hide Details') : (isBn() ? 'বিস্তারিত দেখুন' : 'View Details') }}
                          </button>
                        </div>

                        @if (expandedOrderId() === ord.orderNumber) {
                          <div class="mt-3 pt-3 border-t text-xs space-y-1.5 opacity-85" [class]="darkMode() ? 'border-white/10' : 'border-slate-200'">
                            <p><strong>{{ isBn() ? 'পেমেন্ট:' : 'Payment:' }}</strong> {{ ord.paymentMethod }}</p>
                            <p><strong>{{ isBn() ? 'ঠিকানা:' : 'Shipping Address:' }}</strong> {{ ord.shippingAddress }}</p>
                          </div>
                        }
                      </div>
                    }
                  }
                </div>
              </div>
            }

            <!-- ==================== TAB 3: RETURN ORDERS ==================== -->
            @if (activeTab() === 'returns') {
              <div
                class="rounded-2xl border p-4 space-y-3"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
              >
                @if (auth.returnOrders().length === 0) {
                  <p class="py-10 text-center text-xs opacity-65">
                    {{ isBn() ? 'কোনো রিটার্ন অর্ডার নেই।' : 'No return orders found.' }}
                  </p>
                } @else {
                  @for (ord of auth.returnOrders(); track ord.orderNumber) {
                    <div
                      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
                      [class]="darkMode() ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50/40'"
                    >
                      <div>
                        <p class="font-bold">Order ID <span class="text-blue-600 dark:text-blue-400">#{{ ord.orderNumber }}</span></p>
                        <p class="text-[11px] opacity-65">Placed on {{ ord.placedAt }}</p>
                      </div>
                      <span class="tabular-nums">QTY: <strong>{{ ord.qty }}</strong></span>
                      <span class="tabular-nums">Amount: <strong>{{ currency() }}{{ ord.amount | number }}</strong></span>
                      <span class="rounded-full bg-emerald-500 px-3 py-1 text-[10.5px] font-bold text-white">{{ ord.status }}</span>
                    </div>
                  }
                }
              </div>
            }

            <!-- ==================== TAB 4: WISHLIST ==================== -->
            @if (activeTab() === 'wishlist') {
              <div
                class="rounded-2xl border p-4 sm:p-5"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
              >
                @if (wishlistedProducts().length === 0) {
                  <p class="py-10 text-center text-xs italic opacity-65">
                    {{ isBn() ? 'আপনার উইশলিস্ট খালি আছে।' : 'Wishlist is empty' }}
                  </p>
                } @else {
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                    @for (p of wishlistedProducts(); track p.id) {
                      <app-sentrix-product-card
                        [product]="p"
                        [currency]="currency()"
                        [primaryColor]="primaryColor()"
                        [darkMode]="darkMode()"
                        [isBn]="isBn()"
                        [wishlisted]="true"
                        (viewProduct)="viewProduct.emit($event)"
                        (addToCart)="addToCart.emit($event)"
                        (buyNow)="buyNow.emit($event)"
                        (toggleWishlist)="toggleWishlist.emit($event)"
                      />
                    }
                  </div>
                }
              </div>
            }

            <!-- ==================== TAB 5: STORE CHAT (SINGLE-STORE FOCUSED) ==================== -->
            @if (activeTab() === 'chat') {
              <div
                class="rounded-2xl border overflow-hidden flex flex-col h-[460px]"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
              >
                <div class="flex items-center justify-between border-b px-4 py-3" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                  <div class="flex items-center gap-2.5">
                    <span class="flex h-9 w-9 items-center justify-center rounded-full text-white" [style.background-color]="primaryColor()">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">support_agent</mat-icon>
                    </span>
                    <div>
                      <p class="text-xs font-extrabold">{{ storeName() }} {{ isBn() ? 'সাপোর্ট' : 'Support' }}</p>
                      <p class="text-[10.5px] text-emerald-500 font-semibold">● {{ isBn() ? 'অনলাইন আছে' : 'Online now' }}</p>
                    </div>
                  </div>
                </div>

                <div class="flex-1 overflow-y-auto p-4 space-y-3">
                  @for (m of auth.messages(); track m.id) {
                    <div class="flex" [class]="m.sender === 'customer' ? 'justify-end' : 'justify-start'">
                      <div
                        class="max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed"
                        [style.background-color]="m.sender === 'customer' ? primaryColor() : ''"
                        [class]="m.sender === 'customer' ? 'text-white rounded-br-sm' : (darkMode() ? 'bg-white/[0.06] text-slate-200 rounded-bl-sm' : 'bg-slate-100 text-slate-800 rounded-bl-sm')"
                      >
                        <p>{{ m.text }}</p>
                        <span class="mt-1 block text-[9.5px] opacity-70 text-right">{{ m.timestamp }}</span>
                      </div>
                    </div>
                  }
                </div>

                <form (submit)="submitChat($event)" class="flex items-center gap-2 border-t p-3" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                  <input
                    type="text"
                    [value]="chatDraft()"
                    (input)="chatDraft.set($any($event.target).value)"
                    [placeholder]="isBn() ? 'স্টোরে মেসেজ লিখুন...' : 'Type your message to store support...'"
                    class="flex-1 rounded-xl border px-3.5 py-2 text-xs focus:outline-none"
                    [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-slate-50'"
                  />
                  <button
                    type="submit"
                    class="flex h-9 w-10 items-center justify-center rounded-xl text-white"
                    [style.background-color]="primaryColor()"
                    aria-label="Send message"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">send</mat-icon>
                  </button>
                </form>
              </div>
            }

            <!-- ==================== TAB 6: MY PROFILE ==================== -->
            @if (activeTab() === 'profile') {
              <div class="space-y-4">
                <form
                  [formGroup]="profileForm"
                  (ngSubmit)="saveProfile()"
                  class="rounded-2xl border p-5 sm:p-6 space-y-5"
                  [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                >
                  <div class="flex items-center justify-between border-b pb-4" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                    <div class="flex items-center gap-3.5">
                      <div
                        class="flex h-16 w-16 items-center justify-center rounded-full text-lg font-black text-white shadow-xs"
                        [style.background-color]="primaryColor()"
                      >
                        {{ user.avatarInitials }}
                      </div>
                      <div>
                        <p class="text-xs font-bold" [style.color]="primaryColor()">{{ isBn() ? 'প্রোফাইল তথ্য' : 'Profile Picture' }}</p>
                        <p class="text-xs opacity-65">{{ user.email }}</p>
                      </div>
                    </div>
                    <span class="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">verified</mat-icon>
                      <span>{{ isBn() ? 'ভেরিফায়েড' : 'Verified' }}</span>
                    </span>
                  </div>

                  <div class="grid gap-4 sm:grid-cols-2 text-xs">
                    <div class="space-y-1.5">
                      <label for="sc-prof-name" class="font-semibold">{{ isBn() ? 'নাম' : 'Name' }}</label>
                      <input id="sc-prof-name" type="text" formControlName="name" class="w-full rounded-xl border px-3 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'" />
                    </div>
                    <div class="space-y-1.5">
                      <label for="sc-prof-country" class="font-semibold">{{ isBn() ? 'দেশ' : 'Country' }}</label>
                      <input id="sc-prof-country" type="text" formControlName="country" class="w-full rounded-xl border px-3 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'" />
                    </div>
                    <div class="space-y-1.5">
                      <label for="sc-prof-phone" class="font-semibold">{{ isBn() ? 'মোবাইল নম্বর' : 'Mobile Number' }}</label>
                      <input id="sc-prof-phone" type="tel" formControlName="phone" class="w-full rounded-xl border px-3 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'" />
                    </div>
                    <div class="space-y-1.5">
                      <label for="sc-prof-gender" class="font-semibold">{{ isBn() ? 'লিঙ্গ' : 'Gender' }}</label>
                      <select id="sc-prof-gender" formControlName="gender" class="w-full rounded-xl border px-3 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'">
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div class="space-y-1.5">
                      <label for="sc-prof-dob" class="font-semibold">{{ isBn() ? 'জন্ম তারিখ' : 'Date of Birth' }}</label>
                      <input id="sc-prof-dob" type="date" formControlName="dob" class="w-full rounded-xl border px-3 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'" />
                    </div>
                    <div class="space-y-1.5">
                      <label for="sc-prof-email" class="font-semibold">{{ isBn() ? 'ইমেইল' : 'Email Address' }}</label>
                      <input id="sc-prof-email" type="email" formControlName="email" class="w-full rounded-xl border px-3 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'" />
                    </div>
                  </div>

                  <button
                    type="submit"
                    class="rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90"
                    [style.background-color]="primaryColor()"
                  >
                    {{ isBn() ? 'প্রোফাইল আপডেট করুন' : 'Update Profile' }}
                  </button>
                </form>

                <!-- Notification Toggles Card (Matches Reference Profile Bottom Card) -->
                <div
                  class="rounded-2xl border p-5 space-y-4"
                  [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                >
                  <div class="flex items-center justify-between gap-4">
                    <div>
                      <p class="text-xs font-bold">{{ isBn() ? 'স্টোর নোটিফিকেশন' : 'Notifications in the app' }}</p>
                      <p class="text-[11px] opacity-65">{{ isBn() ? 'প্রাইস ড্রপ, অর্ডার আপডেট ও ব্যাক-ইন-স্টক অ্যালার্ট।' : 'Back in stock, price drops and order updates.' }}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      [attr.aria-checked]="user.notifyApp"
                      (click)="auth.updateProfile({ notifyApp: !user.notifyApp })"
                      class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                      [style.background-color]="user.notifyApp ? primaryColor() : ''"
                      [class]="user.notifyApp ? '' : 'bg-slate-300 dark:bg-white/20'"
                    >
                      <span class="inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform" [class]="user.notifyApp ? 'translate-x-4.5' : 'translate-x-1'"></span>
                    </button>
                  </div>

                  <div class="flex items-center justify-between gap-4 border-t pt-4" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                    <div>
                      <p class="text-xs font-bold">{{ isBn() ? 'হোয়াটসঅ্যাপ অফার ও রিমাইন্ডার' : 'Offers and reminders on WhatsApp' }}</p>
                      <p class="text-[11px] opacity-65">{{ isBn() ? 'এক্সক্লুসিভ ডিল ও অর্ডার আপডেট হোয়াটসঅ্যাপে পান।' : 'Receive exclusive discounts and order delivery alerts.' }}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      [attr.aria-checked]="user.notifyWhatsapp"
                      (click)="auth.updateProfile({ notifyWhatsapp: !user.notifyWhatsapp })"
                      class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                      [style.background-color]="user.notifyWhatsapp ? primaryColor() : ''"
                      [class]="user.notifyWhatsapp ? '' : 'bg-slate-300 dark:bg-white/20'"
                    >
                      <span class="inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform" [class]="user.notifyWhatsapp ? 'translate-x-4.5' : 'translate-x-1'"></span>
                    </button>
                  </div>
                </div>
              </div>
            }

            <!-- ==================== TAB 7: MANAGE ADDRESS ==================== -->
            @if (activeTab() === 'addresses') {
              <div class="space-y-4">
                @if (showAddressForm()) {
                  <form
                    [formGroup]="addressForm"
                    (ngSubmit)="submitAddress()"
                    class="rounded-2xl border p-5 space-y-3.5 text-xs"
                    [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white shadow-2xs'"
                  >
                    <div class="flex items-center justify-between">
                      <h3 class="text-sm font-extrabold">
                        {{ editingAddressId() ? (isBn() ? 'ঠিকানা এডিট করুন' : 'Edit Address') : (isBn() ? 'নতুন ঠিকানা যোগ করুন' : 'Add New Address') }}
                      </h3>
                      <button type="button" (click)="showAddressForm.set(false)" class="opacity-60 hover:opacity-100">
                        <mat-icon class="!text-[18px]">close</mat-icon>
                      </button>
                    </div>
                    <div class="grid gap-3 sm:grid-cols-3">
                      <input type="text" formControlName="fullName" [placeholder]="isBn() ? 'প্রাপকের নাম' : 'Recipient Name'" class="rounded-xl border px-3 py-2" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'" />
                      <input type="tel" formControlName="phone" [placeholder]="isBn() ? 'ফোন নম্বর' : 'Phone Number'" class="rounded-xl border px-3 py-2" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'" />
                      <select formControlName="tag" class="rounded-xl border px-3 py-2" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'">
                        <option value="HOME">HOME</option>
                        <option value="OFFICE">OFFICE</option>
                        <option value="OTHER">OTHER</option>
                      </select>
                    </div>
                    <input type="text" formControlName="addressLine" [placeholder]="isBn() ? 'বাড়ি, রোড, এলাকা ও জেলা' : 'House, Road, Area & City'" class="w-full rounded-xl border px-3 py-2" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'" />
                    <div class="flex items-center justify-between">
                      <label class="inline-flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" formControlName="isDefault" />
                        <span>{{ isBn() ? 'ডিফল্ট ঠিকানা হিসেবে সেট করুন' : 'Set as Default Address' }}</span>
                      </label>
                      <button type="submit" class="rounded-xl px-5 py-2 font-bold text-white" [style.background-color]="primaryColor()">
                        {{ isBn() ? 'সংরক্ষণ করুন' : 'Save Address' }}
                      </button>
                    </div>
                  </form>
                }

                <div class="space-y-3">
                  @for (addr of auth.addresses(); track addr.id) {
                    <div
                      class="flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4"
                      [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                    >
                      <div class="flex items-start gap-3.5">
                        <div class="flex flex-col items-center gap-1 rounded-xl px-3 py-2.5 shrink-0" [class]="darkMode() ? 'bg-white/[0.04]' : 'bg-slate-50'">
                          <mat-icon class="!text-[20px] !w-5 !h-5" [style.color]="primaryColor()">location_on</mat-icon>
                          <span class="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-extrabold text-white">{{ addr.tag }}</span>
                        </div>
                        <div class="space-y-1 text-xs">
                          <p class="font-extrabold text-sm">{{ addr.fullName }}</p>
                          <p class="opacity-70 tabular-nums">{{ addr.phone }}</p>
                          <p class="opacity-80">{{ addr.addressLine }}</p>
                          @if (addr.isDefault) {
                            <span class="inline-block text-[11px] font-bold text-blue-600 dark:text-blue-400">
                              {{ isBn() ? 'ডিফল্ট ঠিকানা' : 'Default Address' }}
                            </span>
                          } @else {
                            <button type="button" (click)="auth.setDefaultAddress(addr.id)" class="text-[11px] font-semibold hover:underline" [style.color]="primaryColor()">
                              {{ isBn() ? 'ডিফল্ট করুন' : 'Make Default' }}
                            </button>
                          }
                        </div>
                      </div>

                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          (click)="startEditAddress(addr)"
                          class="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors"
                          [style.border-color]="primaryColor()"
                          [style.color]="primaryColor()"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">edit</mat-icon>
                          <span>{{ isBn() ? 'এডিট' : 'Edit' }}</span>
                        </button>
                        <button
                          type="button"
                          (click)="auth.deleteAddress(addr.id)"
                          class="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/25 text-rose-500 hover:bg-rose-500/10"
                          aria-label="Delete address"
                        >
                          <mat-icon class="!text-[15px] !w-4 !h-4">delete_outline</mat-icon>
                        </button>
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- ==================== TAB 8: SUPPORT TICKETS ==================== -->
            @if (activeTab() === 'tickets') {
              <div class="space-y-4">
                <div class="flex items-center gap-5 border-b pb-2 text-xs font-bold" [class]="darkMode() ? 'border-white/10' : 'border-slate-200'">
                  @for (tStatus of ticketTabs; track tStatus) {
                    <button
                      type="button"
                      (click)="ticketFilter.set(tStatus)"
                      class="relative pb-2"
                      [style.color]="ticketFilter() === tStatus ? primaryColor() : ''"
                    >
                      <span>{{ tStatus }} ({{ ticketCountFor(tStatus) }})</span>
                      @if (ticketFilter() === tStatus) {
                        <span class="absolute bottom-0 left-0 right-0 h-0.5 rounded-full" [style.background-color]="primaryColor()"></span>
                      }
                    </button>
                  }
                </div>

                @if (showTicketForm()) {
                  <form
                    [formGroup]="ticketForm"
                    (ngSubmit)="submitTicket()"
                    class="rounded-2xl border p-5 space-y-3 text-xs"
                    [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'"
                  >
                    <input type="text" formControlName="subject" [placeholder]="isBn() ? 'টিকিটের বিষয়' : 'Ticket Subject'" class="w-full rounded-xl border px-3 py-2" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'" />
                    <textarea rows="3" formControlName="message" [placeholder]="isBn() ? 'সমস্যার বিস্তারিত লিখুন...' : 'Describe your issue...'" class="w-full rounded-xl border px-3 py-2" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'"></textarea>
                    <div class="flex justify-end gap-2">
                      <button type="button" (click)="showTicketForm.set(false)" class="rounded-xl border px-4 py-2 font-semibold">{{ isBn() ? 'বাতিল' : 'Cancel' }}</button>
                      <button type="submit" class="rounded-xl px-5 py-2 font-bold text-white" [style.background-color]="primaryColor()">{{ isBn() ? 'জমা দিন' : 'Submit Ticket' }}</button>
                    </div>
                  </form>
                }

                <div
                  class="rounded-2xl border p-4 space-y-3"
                  [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
                >
                  @if (filteredTickets().length === 0) {
                    <p class="py-8 text-center text-xs opacity-65">{{ isBn() ? 'কোনো টিকিট পাওয়া যায়নি' : 'No Ticket Found' }}</p>
                  } @else {
                    @for (tk of filteredTickets(); track tk.id) {
                      <div class="rounded-xl border p-3.5 space-y-1.5 text-xs" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-extrabold">{{ tk.id }} — {{ tk.subject }}</span>
                          <span class="rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300">{{ tk.status }}</span>
                        </div>
                        <p class="opacity-75">{{ tk.message }}</p>
                        @if (tk.reply) {
                          <p class="rounded-lg p-2 text-[11px]" [style.background-color]="primarySoft()">
                            <strong>{{ storeName() }}:</strong> {{ tk.reply }}
                          </p>
                        }
                      </div>
                    }
                  }
                </div>
              </div>
            }

            <!-- ==================== TAB 9: CHANGE PASSWORD ==================== -->
            @if (activeTab() === 'password') {
              <form
                [formGroup]="passwordForm"
                (ngSubmit)="submitPassword()"
                class="max-w-xl rounded-2xl border p-5 sm:p-6 space-y-4 text-xs"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white shadow-2xs'"
              >
                <div class="space-y-1.5">
                  <label for="sc-pwd-current" class="font-semibold">{{ isBn() ? 'বর্তমান পাসওয়ার্ড' : 'Current Password' }}</label>
                  <input id="sc-pwd-current" type="password" formControlName="current" placeholder="Enter Current Password" class="w-full rounded-xl border px-3.5 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'" />
                </div>
                <div class="space-y-1.5">
                  <label for="sc-pwd-next" class="font-semibold">{{ isBn() ? 'নতুন পাসওয়ার্ড' : 'Create New Password' }}</label>
                  <input id="sc-pwd-next" type="password" formControlName="next" placeholder="Enter Create New Password" class="w-full rounded-xl border px-3.5 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'" />
                </div>
                <div class="space-y-1.5">
                  <label for="sc-pwd-confirm" class="font-semibold">{{ isBn() ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password' }}</label>
                  <input id="sc-pwd-confirm" type="password" formControlName="confirm" placeholder="Confirm New Password" class="w-full rounded-xl border px-3.5 py-2.5 focus:outline-none" [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200'" />
                </div>
                <button
                  type="submit"
                  class="rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90"
                  [style.background-color]="primaryColor()"
                >
                  {{ isBn() ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password' }}
                </button>
              </form>
            }

            <!-- ==================== TAB 10 & 11: TERMS / PRIVACY ==================== -->
            @if (activeTab() === 'terms' || activeTab() === 'privacy') {
              <div
                class="rounded-2xl border p-6 space-y-3 text-xs sm:text-sm leading-relaxed"
                [class]="darkMode() ? 'border-white/10 bg-[#151821] text-slate-300' : 'border-slate-200/80 bg-white text-slate-600 shadow-2xs'"
              >
                @if (activeTab() === 'terms') {
                  <p>
                    {{ isBn()
                      ? 'এই স্টোর থেকে যেকোনো পণ্য অর্ডার করলে ক্যাশ অন ডেলিভারি ও ডিজিটাল পেমেন্টের শর্তাবলী প্রযোজ্য হবে। ৭ দিনের সহজ রিটার্ন পলিসি কার্যকর রয়েছে।'
                      : 'By placing orders on ' + storeName() + ', you agree to our standard delivery timelines, Cash on Delivery verification, and 7-day hassle-free return policy for unused items in original packaging.' }}
                  </p>
                } @else {
                  <p>
                    {{ isBn()
                      ? 'আপনার নাম, ফোন নম্বর ও ডেলিভারি ঠিকানা শুধুমাত্র অর্ডার প্রসেস ও কুরিয়ার ডেলিভারির কাজে ব্যবহৃত হয়। আমরা কোনো তৃতীয় পক্ষের সাথে আপনার তথ্য শেয়ার করি না।'
                      : 'Your personal information (name, mobile number, email, and delivery address) is strictly used to process orders, provide courier updates, and support your account. We never sell your personal data.' }}
                  </p>
                }
              </div>
            }
          </div>
        </div>
      </section>
    }
  `,
})
export class SentrixCustomerPortal {
  readonly auth = inject(SentrixCustomerAuth);
  private readonly fb = inject(FormBuilder);

  readonly storeName = input<string>('Sentrix Commerce');
  readonly currency = input<string>('৳');
  readonly primaryColor = input<string>('#EE2B55');
  readonly primarySoft = input<string>('#FFF1F3');
  readonly darkMode = input<boolean>(false);
  readonly isBn = input<boolean>(false);
  readonly isMobileView = input<boolean>(false);
  readonly initialTab = input<CustomerPortalTab>('dashboard');
  readonly products = input<StoreProduct[]>([]);
  readonly wishlistIds = input<Set<string>>(new Set());
  readonly cart = input<SentrixCartLine[]>([]);
  readonly cartCount = input<number>(0);

  readonly goHome = output<void>();
  readonly openCheckout = output<void>();
  readonly viewProduct = output<StoreProduct>();
  readonly addToCart = output<StoreProduct>();
  readonly buyNow = output<StoreProduct>();
  readonly toggleWishlist = output<string>();
  readonly logoutRequested = output<void>();

  readonly tabOverride = signal<CustomerPortalTab | null>(null);
  readonly activeTab = computed<CustomerPortalTab>(() => this.tabOverride() ?? this.initialTab());

  readonly orderStatusTabs = ORDER_STATUS_TABS;
  readonly orderStatusFilter = signal<'All' | CustomerOrderStatus>('All');
  readonly expandedOrderId = signal<string | null>(null);

  readonly ticketTabs: ('Running' | 'Completed' | 'Cancel')[] = ['Running', 'Completed', 'Cancel'];
  readonly ticketFilter = signal<'Running' | 'Completed' | 'Cancel'>('Running');
  readonly showTicketForm = signal(false);

  readonly showAddressForm = signal(false);
  readonly editingAddressId = signal<string | null>(null);
  readonly chatDraft = signal('');
  readonly feedbackBanner = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    name: [this.auth.profile()?.name || ''],
    country: [this.auth.profile()?.country || 'Bangladesh'],
    phone: [this.auth.profile()?.phone || ''],
    gender: [(this.auth.profile()?.gender || 'Male') as 'Male' | 'Female' | 'Other'],
    dob: [this.auth.profile()?.dob || ''],
    email: [this.auth.profile()?.email || ''],
  });

  readonly addressForm = this.fb.nonNullable.group({
    fullName: [''],
    phone: [''],
    tag: ['HOME' as 'HOME' | 'OFFICE' | 'OTHER'],
    addressLine: [''],
    area: ['Dhaka City (Inside Dhaka)'],
    isDefault: [true],
  });

  readonly ticketForm = this.fb.nonNullable.group({
    subject: [''],
    category: ['Order Inquiry'],
    message: [''],
  });

  readonly passwordForm = this.fb.nonNullable.group({
    current: [''],
    next: [''],
    confirm: [''],
  });

  readonly navItems = computed<{ id: CustomerPortalTab; icon: string; label: string; labelBn: string }[]>(() => [
    { id: 'dashboard', icon: 'grid_view', label: 'Dashboard', labelBn: 'ড্যাশবোর্ড' },
    { id: 'orders', icon: 'inventory_2', label: 'Order History', labelBn: 'অর্ডার হিস্ট্রি' },
    { id: 'returns', icon: 'assignment_return', label: 'Return Orders', labelBn: 'রিটার্ন অর্ডার' },
    { id: 'wishlist', icon: 'favorite_border', label: 'Wishlist', labelBn: 'উইশলিস্ট' },
    { id: 'chat', icon: 'chat_bubble_outline', label: 'Store Chat', labelBn: 'স্টোর চ্যাট' },
    { id: 'profile', icon: 'person_outline', label: 'My Profile', labelBn: 'আমার প্রোফাইল' },
    { id: 'addresses', icon: 'location_on', label: 'Manage Address', labelBn: 'ঠিকানা ম্যানেজ' },
    { id: 'tickets', icon: 'confirmation_number', label: 'Support Ticket', labelBn: 'সাপোর্ট টিকিট' },
    { id: 'password', icon: 'vpn_key', label: 'Change Password', labelBn: 'পাসওয়ার্ড পরিবর্তন' },
    { id: 'terms', icon: 'description', label: 'Terms & Conditions', labelBn: 'শর্তাবলী' },
    { id: 'privacy', icon: 'verified_user', label: 'Privacy Policy', labelBn: 'গোপনীয়তা নীতি' },
  ]);

  readonly activeTitle = computed(() => {
    const found = this.navItems().find((i) => i.id === this.activeTab());
    return found ? (this.isBn() ? found.labelBn : found.label) : 'Dashboard';
  });

  readonly wishlistedProducts = computed(() => {
    const ids = this.wishlistIds();
    return this.products().filter((p) => ids.has(p.id));
  });

  readonly recentlyViewedProducts = computed(() => {
    const ids = this.auth.recentlyViewedIds();
    const all = this.products();
    if (ids.length === 0) return all.slice(0, 4);
    const map = new Map(all.map((p) => [p.id, p]));
    const resolved = ids.map((id) => map.get(id)).filter((p): p is StoreProduct => Boolean(p));
    return resolved.length > 0 ? resolved.slice(0, 4) : all.slice(0, 4);
  });

  readonly filteredOrders = computed<CustomerOrderRecord[]>(() => {
    const f = this.orderStatusFilter();
    const list = this.auth.orders();
    if (f === 'All') return list;
    return list.filter((o) => o.status === f);
  });

  readonly filteredTickets = computed(() =>
    this.auth.tickets().filter((t) => t.status === this.ticketFilter()),
  );

  selectTab(tab: CustomerPortalTab): void {
    this.tabOverride.set(tab);
    this.feedbackBanner.set('');
    if (tab === 'profile') {
      const u = this.auth.profile();
      if (u) {
        this.profileForm.patchValue({
          name: u.name,
          country: u.country,
          phone: u.phone,
          gender: u.gender,
          dob: u.dob,
          email: u.email,
        });
      }
    }
  }

  orderCountForStatus(st: 'All' | CustomerOrderStatus): number {
    const list = this.auth.orders();
    return st === 'All' ? list.length : list.filter((o) => o.status === st).length;
  }

  ticketCountFor(st: 'Running' | 'Completed' | 'Cancel'): number {
    return this.auth.tickets().filter((t) => t.status === st).length;
  }

  toggleOrderExpand(orderNumber: string): void {
    this.expandedOrderId.update((cur) => (cur === orderNumber ? null : orderNumber));
  }

  statusBadgeClass(status: CustomerOrderStatus): string {
    switch (status) {
      case 'Delivered':
      case 'Refunded':
        return 'bg-emerald-500 text-white';
      case 'Pending':
        return 'bg-amber-500 text-white';
      case 'Cancelled':
        return 'bg-rose-500 text-white';
      default:
        return 'bg-blue-500 text-white';
    }
  }

  saveProfile(): void {
    const val = this.profileForm.getRawValue();
    this.auth.updateProfile(val);
    this.feedbackBanner.set(this.isBn() ? 'প্রোফাইল সফলভাবে আপডেট হয়েছে।' : 'Profile updated successfully.');
  }

  startAddAddress(): void {
    const u = this.auth.profile();
    this.editingAddressId.set(null);
    this.addressForm.reset({
      fullName: u?.name || '',
      phone: u?.phone || '',
      tag: 'HOME',
      addressLine: '',
      area: 'Dhaka City (Inside Dhaka)',
      isDefault: true,
    });
    this.showAddressForm.set(true);
  }

  startEditAddress(addr: CustomerAddress): void {
    this.editingAddressId.set(addr.id);
    this.addressForm.patchValue({
      fullName: addr.fullName,
      phone: addr.phone,
      tag: addr.tag,
      addressLine: addr.addressLine,
      area: addr.area,
      isDefault: addr.isDefault,
    });
    this.showAddressForm.set(true);
  }

  submitAddress(): void {
    const val = this.addressForm.getRawValue();
    if (!val.fullName.trim() || !val.addressLine.trim()) return;
    this.auth.saveAddress(val, this.editingAddressId() ?? undefined);
    this.showAddressForm.set(false);
    this.feedbackBanner.set(this.isBn() ? 'ঠিকানা সংরক্ষণ করা হয়েছে।' : 'Address saved successfully.');
  }

  submitTicket(): void {
    const val = this.ticketForm.getRawValue();
    if (!val.subject.trim() || !val.message.trim()) return;
    this.auth.createTicket(val.subject, val.category, val.message);
    this.ticketForm.reset({ subject: '', category: 'Order Inquiry', message: '' });
    this.showTicketForm.set(false);
    this.feedbackBanner.set(this.isBn() ? 'সাপোর্ট টিকিট তৈরি হয়েছে।' : 'Support ticket created.');
  }

  submitPassword(): void {
    const val = this.passwordForm.getRawValue();
    const res = this.auth.changePassword(val.current, val.next, val.confirm);
    this.feedbackBanner.set(res.message);
    if (res.ok) {
      this.passwordForm.reset({ current: '', next: '', confirm: '' });
    }
  }

  submitChat(ev: Event): void {
    ev.preventDefault();
    const txt = this.chatDraft().trim();
    if (!txt) return;
    this.auth.sendChatMessage(txt);
    this.chatDraft.set('');
  }
}
