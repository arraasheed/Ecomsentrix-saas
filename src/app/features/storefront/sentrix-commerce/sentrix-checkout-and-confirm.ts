import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import * as QRCode from 'qrcode';
import {
  CodZonePolicy,
  CustomPaymentGateway,
  FraudCheckResult,
  OrderItem,
  PaymentMethod,
  SelfMfsAccount,
  StoreOffer,
  StoreProduct,
  Tenant,
} from '../../../core/models/saas.models';
import { buildDynamicEmvCoBanglaQr, isValidEmvCoString } from '../../../core/utils/bangla-qr.util';

export interface SentrixCartLine {
  key: string;
  product: StoreProduct;
  variantLabel?: string;
  unitPrice: number;
  qty: number;
}

export interface SentrixConfirmedOrderView {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerAddress: string;
  areaLabel: string;
  addressTag: 'HOME' | 'OFFICE' | 'OTHER';
  paymentMethodLabel: string;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  grandTotal: number;
  placedAt: string;
  estimatedDelivery: string;
}

export type BdOnlineGatewayId = 'BKASH' | 'NAGAD' | 'ROCKET' | 'UPAY' | 'SSLCOMMERZ' | 'AAMARPAY';

const BD_AREAS: { id: string; label: string; labelBn: string; zone: 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA' }[] = [
  { id: 'dhaka_metro', label: 'Dhaka City (Inside Dhaka)', labelBn: 'ঢাকা সিটি (ঢাকার ভেতরে)', zone: 'INSIDE_DHAKA' },
  { id: 'dhaka_sub', label: 'Dhaka Sub-Urban (Savar / Gazipur / Narayanganj)', labelBn: 'ঢাকা সাব-আরবান (সাভার / গাজীপুর / নারায়ণগঞ্জ)', zone: 'OUTSIDE_DHAKA' },
  { id: 'chattogram', label: 'Chattogram Division', labelBn: 'চট্টগ্রাম বিভাগ', zone: 'OUTSIDE_DHAKA' },
  { id: 'sylhet', label: 'Sylhet Division', labelBn: 'সিলেট বিভাগ', zone: 'OUTSIDE_DHAKA' },
  { id: 'rajshahi', label: 'Rajshahi Division', labelBn: 'রাজশাহী বিভাগ', zone: 'OUTSIDE_DHAKA' },
  { id: 'khulna', label: 'Khulna Division', labelBn: 'খুলনা বিভাগ', zone: 'OUTSIDE_DHAKA' },
  { id: 'barishal', label: 'Barishal Division', labelBn: 'বরিশাল বিভাগ', zone: 'OUTSIDE_DHAKA' },
  { id: 'rangpur', label: 'Rangpur Division', labelBn: 'রংপুর বিভাগ', zone: 'OUTSIDE_DHAKA' },
  { id: 'mymensingh', label: 'Mymensingh Division', labelBn: 'ময়মনসিংহ বিভাগ', zone: 'OUTSIDE_DHAKA' },
];

const BD_ONLINE_GATEWAYS: {
  id: BdOnlineGatewayId;
  mappedMethod: PaymentMethod;
  label: string;
  badgeText: string;
  brandColor: string;
}[] = [
  { id: 'BKASH', mappedMethod: 'BKASH', label: 'bKash', badgeText: 'bKash', brandColor: '#E2136E' },
  { id: 'NAGAD', mappedMethod: 'NAGAD', label: 'Nagad', badgeText: 'নগদ', brandColor: '#F6921E' },
  { id: 'ROCKET', mappedMethod: 'SSLCOMMERZ', label: 'Rocket', badgeText: 'রকেট', brandColor: '#8C3494' },
  { id: 'UPAY', mappedMethod: 'SSLCOMMERZ', label: 'Upay', badgeText: 'উপায়', brandColor: '#0056A6' },
  { id: 'SSLCOMMERZ', mappedMethod: 'SSLCOMMERZ', label: 'SSLCommerz', badgeText: 'SSLCommerz', brandColor: '#1E3A8A' },
  { id: 'AAMARPAY', mappedMethod: 'SSLCOMMERZ', label: 'aamarPay', badgeText: 'aamarPay', brandColor: '#0D9488' },
];

@Component({
  selector: 'app-sentrix-checkout-and-confirm',
  imports: [ReactiveFormsModule, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'checkout') {
      <!-- ==================== PAGE 4: CHECKOUT / ORDER PAGE ==================== -->
      <section [class]="isMobileView() ? 'py-4' : 'py-6 sm:py-8'">
        <!-- Breadcrumb -->
        <nav class="mb-5 flex items-center gap-1.5 text-xs" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
          <button type="button" (click)="goHome.emit()" class="inline-flex items-center gap-1 hover:underline">
            <mat-icon class="!text-[15px] !w-4 !h-4">home</mat-icon>
            <span>{{ isBn() ? 'হোম' : 'Home' }}</span>
          </button>
          <span>/</span>
          <button type="button" (click)="goCatalog.emit()" class="hover:underline">
            {{ isBn() ? 'কার্ট' : 'Cart' }}
          </button>
          <span>/</span>
          <span class="font-semibold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
            {{ isBn() ? 'চেকআউট' : 'Checkout' }}
          </span>
        </nav>

        @if (cart().length === 0) {
          <div
            class="mx-auto max-w-lg rounded-2xl border p-10 text-center space-y-4"
            [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200 bg-white'"
          >
            <div
              class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
              [style.background-color]="primarySoft()"
              [style.color]="primaryColor()"
            >
              <mat-icon class="!text-[28px] !w-7 !h-7">shopping_bag</mat-icon>
            </div>
            <h2 class="text-lg font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
              {{ isBn() ? 'আপনার কার্ট এখনো খালি' : 'Your checkout cart is empty' }}
            </h2>
            <p class="text-xs" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
              {{ isBn() ? 'অর্ডার করতে যেকোনো পছন্দের পণ্য কার্টে যোগ করুন বা Buy Now চাপুন।' : 'Add products to your cart or click Buy Now to proceed with your order.' }}
            </p>
            <button
              type="button"
              (click)="goCatalog.emit()"
              class="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              [style.background-color]="primaryColor()"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">storefront</mat-icon>
              <span>{{ isBn() ? 'শপিং শুরু করুন' : 'Browse Products' }}</span>
            </button>
          </div>
        } @else {
          <form
            [formGroup]="checkoutForm()"
            (ngSubmit)="submitRequested.emit()"
            [class]="isMobileView() ? 'grid grid-cols-1 gap-4 items-start' : 'grid gap-6 lg:grid-cols-12 items-start'"
          >
            <!-- LEFT COLUMN (8 cols) -->
            <div [class]="isMobileView() ? 'space-y-4' : 'lg:col-span-8 space-y-5'">
              <!-- Card 1: Your Order (Collapsible) -->
              <div
                class="rounded-2xl border overflow-hidden"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-white'"
              >
                <button
                  type="button"
                  (click)="orderExpanded.set(!orderExpanded())"
                  class="flex w-full items-center justify-between px-5 py-4 text-left"
                >
                  <div class="flex items-center gap-2.5">
                    <h2 class="text-sm sm:text-base font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                      {{ isBn() ? 'আপনার অর্ডার' : 'Your Order' }}
                    </h2>
                    <span
                      class="rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                      [style.background-color]="primarySoft()"
                      [style.color]="primaryColor()"
                    >
                      {{ totalItemCount() }} {{ isBn() ? 'টি আইটেম' : 'Items' }}
                    </span>
                  </div>
                  <mat-icon class="!text-[20px] !w-5 !h-5" [style.color]="primaryColor()">
                    {{ orderExpanded() ? 'expand_less' : 'expand_more' }}
                  </mat-icon>
                </button>

                @if (orderExpanded()) {
                  <div class="border-t px-5 py-4 space-y-4" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                    <p class="text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                      {{ storeName() }}
                    </p>

                    <div class="divide-y" [class]="darkMode() ? 'divide-white/10' : 'divide-slate-100'">
                      @for (line of cart(); track line.key) {
                        <div class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                          <div class="flex items-center gap-3 min-w-0 flex-1">
                            <div
                              class="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border p-1.5 overflow-hidden"
                              [class]="darkMode() ? 'border-white/10 bg-white/[0.04]' : 'border-slate-200 bg-slate-50'"
                            >
                              @if (line.product.desktopImage) {
                                <img
                                  [src]="line.product.desktopImage"
                                  [alt]="line.product.name"
                                  loading="lazy"
                                  decoding="async"
                                  class="h-full w-full object-contain"
                                  referrerpolicy="no-referrer"
                                />
                              } @else {
                                <mat-icon class="!text-[22px] text-slate-400">inventory_2</mat-icon>
                              }
                            </div>
                            <div class="min-w-0">
                              <p class="text-xs sm:text-sm font-semibold truncate" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                                {{ line.product.name }}
                              </p>
                              <div class="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                                @if (line.variantLabel) {
                                  <span
                                    class="rounded border px-1.5 py-0.5 font-medium"
                                    [class]="darkMode() ? 'border-white/15 bg-white/[0.06] text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600'"
                                  >
                                    {{ line.variantLabel }}
                                  </span>
                                }
                                <span class="tabular-nums" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                                  {{ currency() }}{{ line.unitPrice | number }} × {{ line.qty }}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div class="flex flex-col items-end gap-1.5 shrink-0">
                            <span class="text-sm font-bold tabular-nums" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                              {{ currency() }}{{ line.unitPrice * line.qty | number }}
                            </span>
                            <div class="flex items-center gap-1.5">
                              <button
                                type="button"
                                (click)="qtyChange.emit({ key: line.key, delta: -1 })"
                                [attr.aria-label]="isBn() ? 'কমান' : 'Decrease quantity'"
                                class="flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-bold transition-colors"
                                [class]="darkMode() ? 'border-white/15 bg-white/[0.05] text-white hover:bg-white/10' : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'"
                              >
                                −
                              </button>
                              <span class="w-6 text-center text-xs font-bold tabular-nums" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                                {{ line.qty }}
                              </span>
                              <button
                                type="button"
                                (click)="qtyChange.emit({ key: line.key, delta: 1 })"
                                [attr.aria-label]="isBn() ? 'বাড়ান' : 'Increase quantity'"
                                class="flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-bold transition-colors"
                                [class]="darkMode() ? 'border-white/15 bg-white/[0.05] text-white hover:bg-white/10' : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>

              <!-- Card 2: Shipping Address (Exact Screenshot 4 Layout + Bangladesh Delivery Area DC) -->
              <div
                class="rounded-2xl border p-5 sm:p-6 space-y-5"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-white'"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-sm sm:text-base font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                    {{ isBn() ? 'ডেলিভারি ঠিকানা (Shipping Address)' : 'Shipping Address' }}
                  </h2>
                  <span class="text-[11px] font-medium" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                    {{ isBn() ? 'সারা বাংলাদেশে হোম ডেলিভারি' : 'Nationwide Bangladesh Delivery' }}
                  </span>
                </div>

                <div
                  class="rounded-xl border space-y-4"
                  [class]="(isMobileView() ? 'p-3.5 ' : 'p-4 sm:p-5 ') + (darkMode() ? 'border-white/10 bg-white/[0.02]' : 'border-slate-200/80 bg-slate-50/40')"
                >
                  <div [class]="isMobileView() ? 'grid grid-cols-1 gap-3' : 'grid gap-4 sm:grid-cols-2'">
                    <div>
                      <label for="sc-name" class="block text-xs font-semibold mb-1.5" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                        {{ isBn() ? 'আপনার নাম' : 'Name' }} <span class="text-rose-500">*</span>
                      </label>
                      <input
                        id="sc-name"
                        type="text"
                        formControlName="customerName"
                        [placeholder]="isBn() ? 'সম্পূর্ণ নাম লিখুন' : 'Enter full name'"
                        class="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors"
                        [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white placeholder:text-slate-500' : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400'"
                      />
                    </div>

                    <div>
                      <label for="sc-email" class="block text-xs font-semibold mb-1.5" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                        {{ isBn() ? 'ইমেইল (ঐচ্ছিক)' : 'Email (Optional)' }}
                      </label>
                      <input
                        id="sc-email"
                        type="email"
                        [value]="customerEmail()"
                        (input)="customerEmailChange.emit($any($event.target).value)"
                        [placeholder]="isBn() ? 'ইমেইল লিখুন (ঐচ্ছিক)' : 'Enter email address'"
                        class="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors"
                        [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white placeholder:text-slate-500' : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400'"
                      />
                    </div>
                  </div>

                  <div [class]="isMobileView() ? 'grid grid-cols-1 gap-3' : 'grid gap-4 sm:grid-cols-2'">
                    <div>
                      <label for="sc-phone" class="block text-xs font-semibold mb-1.5" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                        {{ isBn() ? 'মোবাইল নম্বর (বাংলাদেশ)' : 'Phone (Bangladesh)' }} <span class="text-rose-500">*</span>
                      </label>
                      <input
                        id="sc-phone"
                        type="tel"
                        formControlName="customerPhone"
                        placeholder="01XXXXXXXXX"
                        class="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-mono focus:outline-none transition-colors"
                        [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white placeholder:text-slate-500' : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400'"
                      />
                      @if (liveFraudResult(); as fr) {
                        <p class="mt-1 text-[11px] font-medium" [class]="fr.riskLevel === 'HIGH' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'">
                          {{ fr.riskLevel === 'HIGH'
                            ? (isBn() ? 'সতর্কতা: উচ্চ ঝুঁকি শনাক্ত — অগ্রিম ডেলিভারি চার্জ প্রযোজ্য হতে পারে।' : 'Notice: Partial advance delivery charge may be required.')
                            : (isBn() ? 'নম্বর যাচাইকৃত ✓ দ্রুত ডেলিভারির জন্য প্রস্তুত' : 'Verified phone ✓ Eligible for express COD') }}
                        </p>
                      }
                    </div>

                    <!-- Bangladesh Area & Delivery Charge (DC) Selector -->
                    <div>
                      <label for="sc-area" class="block text-xs font-semibold mb-1.5" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                        {{ isBn() ? 'ডেলিভারি এরিয়া / জেলা (ডিসি)' : 'Delivery Area / Zone (DC)' }} <span class="text-rose-500">*</span>
                      </label>
                      <select
                        id="sc-area"
                        [value]="selectedAreaId()"
                        (change)="onAreaSelect($any($event.target).value)"
                        class="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors"
                        [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-white text-slate-900'"
                      >
                        @for (a of bdAreas; track a.id) {
                          <option [value]="a.id">
                            {{ isBn() ? a.labelBn : a.label }} — {{ currency() }}{{ a.zone === 'INSIDE_DHAKA' ? insideDhakaCharge() : outsideDhakaCharge() }}
                          </option>
                        }
                      </select>
                    </div>
                  </div>

                  <div>
                    <label for="sc-address" class="block text-xs font-semibold mb-1.5" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                      {{ isBn() ? 'সম্পূর্ণ ঠিকানা (বাসা, রোড, থানা)' : 'Address Line (House, Road, Thana)' }} <span class="text-rose-500">*</span>
                    </label>
                    <input
                      id="sc-address"
                      type="text"
                      formControlName="customerAddress"
                      [placeholder]="isBn() ? 'বাসা নং, রোড নং, এলাকা, থানা লিখুন...' : 'Enter house, road, sector, thana...'"
                      class="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors"
                      [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white placeholder:text-slate-500' : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400'"
                    />
                  </div>

                  <!-- Address Tag Radio Pills (HOME / OFFICE / OTHER) -->
                  <div>
                    <p class="text-xs font-semibold mb-2" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                      {{ isBn() ? 'ঠিকানার ধরন (Address Tag)' : 'Address Tag' }}
                    </p>
                    <div class="flex flex-wrap items-center gap-2.5">
                      @for (tag of addressTags; track tag.id) {
                        <button
                          type="button"
                          (click)="addressTagChange.emit(tag.id)"
                          class="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all"
                          [class]="
                            addressTag() === tag.id
                              ? ''
                              : darkMode()
                                ? 'border-white/15 bg-[#0f1117] text-slate-300 hover:border-white/30'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          "
                          [style.border-color]="addressTag() === tag.id ? primaryColor() : ''"
                          [style.color]="addressTag() === tag.id ? primaryColor() : ''"
                          [style.background-color]="addressTag() === tag.id ? primarySoft() : ''"
                        >
                          <span
                            class="flex h-3.5 w-3.5 items-center justify-center rounded-full border"
                            [style.border-color]="addressTag() === tag.id ? primaryColor() : '#94a3b8'"
                          >
                            @if (addressTag() === tag.id) {
                              <span class="h-2 w-2 rounded-full" [style.background-color]="primaryColor()"></span>
                            }
                          </span>
                          <span>{{ isBn() ? tag.labelBn : tag.label }}</span>
                        </button>
                      }
                    </div>
                  </div>
                </div>
              </div>

              <!-- Card 3: Note (Optional) -->
              <div
                class="rounded-2xl border p-5 space-y-2.5"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-white'"
              >
                <label for="sc-note" class="block text-sm font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                  {{ isBn() ? 'নোট' : 'Note' }}
                  <span class="font-normal text-xs" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                    ({{ isBn() ? 'ঐচ্ছিক' : 'Optional' }})
                  </span>
                </label>
                <textarea
                  id="sc-note"
                  rows="3"
                  formControlName="note"
                  [placeholder]="isBn() ? 'ডেলিভারি সংক্রান্ত কোনো নির্দেশনা থাকলে লিখুন...' : 'Write your delivery note here...'"
                  class="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none"
                  [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white placeholder:text-slate-500' : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400'"
                ></textarea>
              </div>
            </div>

            <!-- RIGHT COLUMN (4 cols Sticky Order Summary & BD Payment Method) -->
            <aside [class]="isMobileView() ? 'space-y-4' : 'lg:col-span-4 lg:sticky lg:top-6 space-y-4'">
              <div
                class="rounded-2xl border p-5 space-y-4"
                [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-white'"
              >
                <h2 class="text-base font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                  {{ isBn() ? 'অর্ডার সামারি' : 'Order Summary' }}
                </h2>

                <!-- Coupon Code Row -->
                @if (offers().length > 0) {
                  <div class="flex gap-2">
                    <input
                      type="text"
                      [value]="couponInput()"
                      (input)="couponInput.set($any($event.target).value)"
                      [placeholder]="isBn() ? 'কুপন কোড লিখুন' : 'Promo / Coupon code'"
                      class="flex-1 min-w-0 rounded-xl border px-3 py-2 text-xs focus:outline-none"
                      [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                    />
                    <button
                      type="button"
                      (click)="applyCoupon.emit(couponInput())"
                      class="rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                      [style.background-color]="primaryColor()"
                    >
                      {{ isBn() ? 'প্রয়োগ' : 'Apply' }}
                    </button>
                  </div>
                  @if (appliedOffer(); as off) {
                    <div class="flex items-center justify-between rounded-lg bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <span>{{ off.code }} {{ isBn() ? 'প্রয়োগ হয়েছে' : 'applied' }}</span>
                      <button type="button" (click)="clearCoupon.emit()" class="underline">
                        {{ isBn() ? 'বাদ দিন' : 'Remove' }}
                      </button>
                    </div>
                  }
                }

                <!-- Totals Breakdown -->
                <div class="space-y-2.5 text-xs sm:text-sm tabular-nums">
                  <div class="flex items-center justify-between">
                    <span [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'">
                      {{ isBn() ? 'সাবটোটাল' : 'Subtotal' }}
                    </span>
                    <span class="font-semibold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                      {{ currency() }}{{ subtotal() | number }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'">
                      {{ isBn() ? 'ডেলিভারি চার্জ (DC)' : 'Shipping Charge (DC)' }}
                    </span>
                    <span class="font-semibold" [class]="deliveryCharge() === 0 ? 'text-emerald-600 dark:text-emerald-400' : darkMode() ? 'text-white' : 'text-slate-900'">
                      {{ deliveryCharge() === 0 ? (isBn() ? 'ফ্রি' : 'Free') : currency() + (deliveryCharge() | number) }}
                    </span>
                  </div>
                  @if (discountAmount() > 0) {
                    <div class="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                      <span>{{ isBn() ? 'ডিসকাউন্ট' : 'Discount' }}</span>
                      <span class="font-semibold">−{{ currency() }}{{ discountAmount() | number }}</span>
                    </div>
                  }

                  <div
                    class="flex items-center justify-between border-t pt-3 text-base font-extrabold"
                    [class]="darkMode() ? 'border-white/10 text-white' : 'border-slate-200 text-slate-900'"
                  >
                    <span>{{ isBn() ? 'সর্বমোট প্রদেয়' : 'Total Payable' }}</span>
                    <span [style.color]="primaryColor()">{{ currency() }}{{ grandTotal() | number }}</span>
                  </div>
                </div>

                <!-- Payment Method (Live Merchant Gateways + Self MFS + COD Zone Rules) -->
                <div class="space-y-2.5 pt-1">
                  <p class="text-xs font-bold" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                    {{ isBn() ? 'পেমেন্ট মেথড (বাংলাদেশ)' : 'Payment Method' }}
                  </p>

                  @if (activeCodPolicy() === 'PREPAID_ONLY') {
                    <div
                      class="rounded-xl border px-3 py-2 text-[11px] leading-relaxed"
                      [class]="darkMode() ? 'border-amber-500/30 bg-amber-500/10 text-amber-200' : 'border-amber-300/80 bg-amber-50 text-amber-900'"
                    >
                      {{ isBn() ? 'এই ডেলিভারি জোন বা অর্ডার মূল্যের জন্য শুধু অনলাইন প্রিপেইড পেমেন্ট প্রযোজ্য।' : 'Prepaid online payment is required for this delivery zone / order value.' }}
                    </div>
                  }

                  <!-- Option 1: Cash on Delivery -->
                  @if (codEnabledByMerchant()) {
                    <button
                      type="button"
                      (click)="selectCod()"
                      [disabled]="isCodDisabled()"
                      class="flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all disabled:opacity-45 disabled:cursor-not-allowed"
                      [class]="
                        paymentGroup() === 'COD'
                          ? ''
                          : darkMode()
                            ? 'border-white/10 bg-white/[0.02] hover:border-white/25'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                      "
                      [style.border-color]="paymentGroup() === 'COD' ? primaryColor() : ''"
                      [style.background-color]="paymentGroup() === 'COD' ? primarySoft() : ''"
                    >
                      <span
                        class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                        [style.border-color]="paymentGroup() === 'COD' ? primaryColor() : '#94a3b8'"
                      >
                        @if (paymentGroup() === 'COD') {
                          <span class="h-2 w-2 rounded-full" [style.background-color]="primaryColor()"></span>
                        }
                      </span>
                      <mat-icon class="!text-[20px] !w-5 !h-5 shrink-0 mt-0.5" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">payments</mat-icon>
                      <div class="min-w-0 flex-1">
                        <p class="text-xs font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                          {{ isBn() ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery' }}
                        </p>
                        <p class="text-[11px]" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                          @if (activeCodPolicy() === 'ADVANCE_REQUIRED') {
                            {{ isBn()
                              ? ('ডেলিভারি চার্জ ' + currency() + deliveryCharge() + ' অগ্রিম অনলাইনে পরিশোধ করতে হবে')
                              : ('Advance delivery charge ' + currency() + deliveryCharge() + ' required online before dispatch') }}
                          } @else {
                            {{ isBn() ? 'পণ্য হাতে পেয়ে টাকা পরিশোধ করুন' : 'Pay with cash upon delivery' }}
                          }
                        </p>
                      </div>
                    </button>
                  }

                  <!-- Option 2: Online / Mobile Banking / Self MFS -->
                  @if (hasOnlinePaymentOption()) {
                    <div
                      class="rounded-xl border transition-all overflow-hidden"
                      [class]="
                        paymentGroup() === 'ONLINE'
                          ? ''
                          : darkMode()
                            ? 'border-white/10 bg-white/[0.02]'
                            : 'border-slate-200 bg-white'
                      "
                      [style.border-color]="paymentGroup() === 'ONLINE' ? primaryColor() : ''"
                    >
                      <button
                        type="button"
                        (click)="selectOnlineGroup()"
                        class="flex w-full items-center justify-between gap-2 p-3.5 text-left"
                        [style.background-color]="paymentGroup() === 'ONLINE' ? primarySoft() : ''"
                      >
                        <div class="flex items-center gap-3 min-w-0">
                          <span
                            class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                            [style.border-color]="paymentGroup() === 'ONLINE' ? primaryColor() : '#94a3b8'"
                          >
                            @if (paymentGroup() === 'ONLINE') {
                              <span class="h-2 w-2 rounded-full" [style.background-color]="primaryColor()"></span>
                            }
                          </span>
                          <mat-icon class="!text-[20px] !w-5 !h-5 shrink-0" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">credit_card</mat-icon>
                          <div class="min-w-0">
                            <p class="text-xs font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                              {{ isBn() ? 'মোবাইল ব্যাংকিং / অনলাইন পেমেন্ট' : 'Mobile Banking / Online Pay' }}
                            </p>
                            <p class="text-[11px] truncate" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                              {{ onlinePaymentSubtitle() }}
                            </p>
                          </div>
                        </div>
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0" [style.color]="primaryColor()">
                          {{ paymentGroup() === 'ONLINE' ? 'expand_less' : 'expand_more' }}
                        </mat-icon>
                      </button>

                      @if (paymentGroup() === 'ONLINE') {
                        <div class="border-t p-3 space-y-3" [class]="darkMode() ? 'border-white/10 bg-[#0f1117]/60' : 'border-slate-100 bg-white'">
                          @if (availableGateways().length > 0 || banglaQrActive() || enabledCustomGateways().length > 0) {
                            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              @for (gw of availableGateways(); track gw.id) {
                                <button
                                  type="button"
                                  (click)="selectOnlineGateway(gw)"
                                  class="flex flex-col items-center justify-center rounded-lg border px-2 py-2.5 text-[11px] font-extrabold transition-all"
                                  [class]="
                                    !selectedSelfMfsId() && !selectedBanglaQr() && !selectedCustomGwId() && selectedGateway() === gw.id
                                      ? 'ring-2 ring-offset-1'
                                      : darkMode()
                                        ? 'border-white/10 bg-white/[0.04] hover:border-white/25'
                                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                                  "
                                  [style.border-color]="!selectedSelfMfsId() && !selectedBanglaQr() && !selectedCustomGwId() && selectedGateway() === gw.id ? gw.brandColor : ''"
                                  [style.color]="gw.brandColor"
                                >
                                  <span class="truncate">{{ gw.badgeText }}</span>
                                </button>
                              }

                              @if (banglaQrActive()) {
                                <button
                                  type="button"
                                  (click)="selectBanglaQr()"
                                  class="flex items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-[11px] font-extrabold transition-all text-[#059669]"
                                  [class]="
                                    selectedBanglaQr()
                                      ? 'ring-2 ring-offset-1 ring-emerald-500 border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10'
                                      : darkMode()
                                        ? 'border-white/10 bg-white/[0.04] hover:border-white/25'
                                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                                  "
                                >
                                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5">qr_code_2</mat-icon>
                                  <span class="truncate">Bangla QR</span>
                                </button>
                              }

                              @for (cg of enabledCustomGateways(); track cg.id) {
                                <button
                                  type="button"
                                  (click)="selectCustomGateway(cg)"
                                  class="flex flex-col items-center justify-center rounded-lg border px-2 py-2.5 text-[11px] font-extrabold transition-all"
                                  [class]="
                                    selectedCustomGwId() === cg.id
                                      ? 'ring-2 ring-offset-1'
                                      : darkMode()
                                        ? 'border-white/10 bg-white/[0.04] hover:border-white/25'
                                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                                  "
                                  [style.border-color]="selectedCustomGwId() === cg.id ? (cg.brandColor || '#2563EB') : ''"
                                  [style.color]="cg.brandColor || '#2563EB'"
                                >
                                  <span class="truncate">{{ cg.badgeText || cg.name }}</span>
                                </button>
                              }
                            </div>
                          }

                          <!-- Active Bangla QR Scan Panel -->
                          @if (selectedBanglaQr() && banglaQrConfig(); as bqr) {
                            <div
                              class="rounded-xl border p-3.5 space-y-2.5 text-xs"
                              [class]="darkMode() ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-emerald-200 bg-emerald-50/50'"
                            >
                              <div class="flex items-center justify-between gap-2">
                                <div class="min-w-0">
                                  <p class="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                                    {{ isBn() ? 'বাংলা QR (সব ব্যাংক ও MFS অ্যাপ)' : 'Bangla QR (All BD Banks & MFS)' }}
                                  </p>
                                  @if (bqr.merchantName || bqr.acquirerBank) {
                                    <p class="text-[11px] truncate" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                                      {{ bqr.merchantName || storeName() }}{{ bqr.acquirerBank ? ' · ' + bqr.acquirerBank : '' }}
                                    </p>
                                  }
                                </div>
                                <span class="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums shrink-0">
                                  {{ currency() }}{{ grandTotal() | number }}
                                </span>
                              </div>

                              @if (banglaQrRenderSrc(); as qrImg) {
                                <div class="flex flex-col items-center gap-1.5 rounded-xl border bg-white p-3" [class]="darkMode() ? 'border-white/10' : 'border-emerald-100'">
                                  <img
                                    [src]="qrImg"
                                    alt="Bangla QR Code"
                                    class="h-40 w-40 object-contain"
                                    referrerpolicy="no-referrer"
                                  />
                                  <p class="text-[10px] font-semibold text-slate-600 text-center">
                                    {{ bqr.emvPayload && bqr.autoAmountEmv
                                      ? (isBn() ? 'অর্ডার অ্যামাউন্ট সহ অটো-QR তৈরি হয়েছে · স্ক্যান করে পে করুন' : 'Amount embedded automatically · Scan with any bank/MFS app')
                                      : (isBn() ? 'বিকাশ, নগদ, রকেট, উপায় বা যেকোনো ব্যাংক অ্যাপ দিয়ে স্ক্যান করুন' : 'Scan using bKash, Nagad, Rocket, Upay or any bank app') }}
                                  </p>
                                </div>
                              } @else {
                                <p class="text-[11px] font-medium" [class]="darkMode() ? 'text-emerald-200' : 'text-emerald-800'">
                                  {{ isBn() ? 'ডাইনামিক বাংলা QR গেটওয়ে — অর্ডার কনফার্ম করলে পেমেন্ট লিংক/QR প্রদর্শিত হবে।' : 'Dynamic Bangla QR Acquirer ready for instant checkout settlement.' }}
                                </p>
                              }

                              @if (bqr.instructions) {
                                <p class="text-[11px] leading-relaxed" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                                  {{ bqr.instructions }}
                                </p>
                              }
                            </div>
                          }

                          <!-- Active Custom Gateway Details -->
                          @if (activeCustomGateway(); as activeCg) {
                            <div
                              class="rounded-xl border p-3 space-y-2 text-xs"
                              [class]="darkMode() ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/70'"
                            >
                              <div class="flex items-center justify-between gap-2">
                                <div class="min-w-0">
                                  <p class="text-xs font-extrabold" [style.color]="activeCg.brandColor || '#2563EB'">
                                    {{ activeCg.name }}
                                  </p>
                                  @if (activeCg.gatewayType === 'MANUAL' && activeCg.accountNumber) {
                                    <p class="text-[11px]" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                                      {{ activeCg.accountLabel || (isBn() ? 'অ্যাকাউন্ট নম্বর' : 'Account Number') }}
                                    </p>
                                    <p class="text-sm font-extrabold font-mono" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                                      {{ activeCg.accountNumber }}
                                    </p>
                                  } @else {
                                    <p class="text-[11px]" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                                      {{ isBn() ? 'অনলাইন গেটওয়ে ভেরিফাইড পেমেন্ট' : 'Verified online gateway payment' }}
                                      ({{ activeCg.environment === 'PRODUCTION' ? 'Live' : 'Sandbox' }})
                                    </p>
                                  }
                                </div>
                                @if (activeCg.gatewayType === 'MANUAL' && activeCg.accountNumber) {
                                  <button
                                    type="button"
                                    (click)="copyMfsNumber(activeCg.accountNumber)"
                                    class="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors shrink-0"
                                    [class]="darkMode() ? 'border-white/15 bg-white/[0.06] text-white' : 'border-slate-200 bg-white text-slate-800'"
                                  >
                                    <mat-icon class="!text-[13px] !w-3.5 !h-3.5">{{ copiedMfsNumber() ? 'check' : 'content_copy' }}</mat-icon>
                                    <span>{{ copiedMfsNumber() ? (isBn() ? 'কপি হয়েছে' : 'Copied') : (isBn() ? 'কপি' : 'Copy') }}</span>
                                  </button>
                                }
                              </div>
                              @if (activeCg.instructions) {
                                <p class="text-[11px] leading-relaxed" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                                  {{ activeCg.instructions }}
                                </p>
                              }
                              @if (activeCg.qrImageUrl) {
                                <div class="pt-1 flex justify-center">
                                  <img
                                    [src]="activeCg.qrImageUrl"
                                    [alt]="activeCg.name"
                                    class="h-28 w-28 rounded-xl border border-slate-200 bg-white p-1 object-contain"
                                    referrerpolicy="no-referrer"
                                  />
                                </div>
                              }
                            </div>
                          }

                          <!-- Direct Self MFS Accounts (Merchant Configured) -->
                          @if (enabledSelfMfsAccounts().length > 0) {
                            <div class="space-y-2">
                              <p class="text-[11px] font-bold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                                {{ isBn() ? 'সরাসরি MFS অ্যাকাউন্ট (Send Money / Payment)' : 'Direct MFS Accounts' }}
                              </p>
                              <div class="space-y-1.5">
                                @for (acc of enabledSelfMfsAccounts(); track acc.id) {
                                  <button
                                    type="button"
                                    (click)="selectSelfMfsAccount(acc)"
                                    class="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all"
                                    [class]="
                                      selectedSelfMfsId() === acc.id
                                        ? ''
                                        : darkMode()
                                          ? 'border-white/10 bg-white/[0.03] hover:border-white/25'
                                          : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                                    "
                                    [style.border-color]="selectedSelfMfsId() === acc.id ? primaryColor() : ''"
                                    [style.background-color]="selectedSelfMfsId() === acc.id ? primarySoft() : ''"
                                  >
                                    <div class="min-w-0">
                                      <p class="text-xs font-bold truncate" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                                        {{ acc.displayName || (acc.provider + ' ' + acc.accountType) }}
                                      </p>
                                      <p class="text-[11px] font-mono" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                                        {{ acc.mobileNumber }} · {{ acc.accountType }}
                                      </p>
                                    </div>
                                    <span
                                      class="rounded-md px-2 py-0.5 text-[10px] font-bold text-white shrink-0"
                                      [style.background-color]="selfMfsBrandColor(acc.provider)"
                                    >
                                      {{ acc.provider }}
                                    </span>
                                  </button>
                                }
                              </div>

                              @if (activeSelfMfsAccount(); as activeAcc) {
                                <div
                                  class="rounded-xl border p-3 space-y-2 text-xs"
                                  [class]="darkMode() ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/70'"
                                >
                                  <div class="flex items-center justify-between gap-2">
                                    <div class="min-w-0">
                                      <p class="text-[11px]" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                                        {{ activeAcc.holderName || (activeAcc.provider + ' ' + activeAcc.accountType) }}
                                      </p>
                                      <p class="text-sm font-extrabold font-mono" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                                        {{ activeAcc.mobileNumber }}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      (click)="copyMfsNumber(activeAcc.mobileNumber)"
                                      class="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors"
                                      [class]="darkMode() ? 'border-white/15 bg-white/[0.06] text-white' : 'border-slate-200 bg-white text-slate-800'"
                                    >
                                      <mat-icon class="!text-[13px] !w-3.5 !h-3.5">{{ copiedMfsNumber() ? 'check' : 'content_copy' }}</mat-icon>
                                      <span>{{ copiedMfsNumber() ? (isBn() ? 'কপি হয়েছে' : 'Copied') : (isBn() ? 'কপি' : 'Copy') }}</span>
                                    </button>
                                  </div>
                                  @if (activeAcc.instructions) {
                                    <p class="text-[11px] leading-relaxed" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                                      {{ activeAcc.instructions }}
                                    </p>
                                  }
                                  @if (activeAcc.qrCodeUrl) {
                                    <div class="pt-1 flex justify-center">
                                      <img
                                        [src]="activeAcc.qrCodeUrl"
                                        [alt]="activeAcc.displayName || activeAcc.provider"
                                        class="h-28 w-28 rounded-xl border border-slate-200 bg-white p-1 object-contain"
                                        referrerpolicy="no-referrer"
                                      />
                                    </div>
                                  }
                                </div>
                              }
                            </div>
                          }

                          <div class="space-y-1.5">
                            <label for="sc-trx" class="block text-[11px] font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                              {{ isBn() ? 'ট্রানজেকশন আইডি / পেমেন্ট রেফারেন্স' : 'Transaction ID / Payment Reference' }}
                              @if (enabledSelfMfsAccounts().length === 0) {
                                <span>({{ isBn() ? 'ঐচ্ছিক' : 'Optional' }})</span>
                              }
                            </label>
                            <input
                              id="sc-trx"
                              type="text"
                              [value]="trxReference()"
                              (input)="trxReferenceChange.emit($any($event.target).value)"
                              [placeholder]="isBn() ? 'যেমন: TrxID 9GH4K2...' : 'e.g., TrxID 9GH4K2...'"
                              class="w-full rounded-lg border px-3 py-2 text-xs font-mono focus:outline-none"
                              [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-white' : 'border-slate-200 bg-slate-50 text-slate-900'"
                            />
                          </div>
                        </div>
                      }
                    </div>
                  }
                </div>

                <!-- Merchant Custom Payment Note -->
                @if (merchantPaymentNote()) {
                  <div
                    class="rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed flex items-start gap-2"
                    [class]="darkMode() ? 'border-white/10 bg-white/[0.03] text-slate-300' : 'border-slate-200/90 bg-slate-50/80 text-slate-600'"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4 shrink-0 mt-0.5" [style.color]="primaryColor()">info</mat-icon>
                    <span>{{ merchantPaymentNote() }}</span>
                  </div>
                }

                @if (shieldBlockReason()) {
                  <div class="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                    {{ shieldBlockReason() }}
                  </div>
                }

                <!-- Submit CTA -->
                <button
                  type="submit"
                  [disabled]="submitting() || checkoutForm().invalid"
                  class="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:opacity-95 disabled:opacity-50"
                  [style.background-color]="primaryColor()"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                    {{ submitting() ? 'hourglass_top' : 'check_circle' }}
                  </mat-icon>
                  <span>
                    {{ submitting()
                      ? (isBn() ? 'অর্ডার প্রসেস হচ্ছে...' : 'Placing Order...')
                      : (isBn() ? 'অর্ডার কনফার্ম করুন' : 'Place Order') }}
                  </span>
                </button>
              </div>
            </aside>
          </form>
        }
      </section>
    } @else {
      <!-- ==================== PAGE 5: ORDER CONFIRMED / THANK YOU WELCOME PAGE ==================== -->
      <section [class]="isMobileView() ? 'py-5' : 'py-8 sm:py-12'">
        @if (confirmedOrder(); as ord) {
          <div class="mx-auto max-w-3xl space-y-5">
            <!-- Celebration Welcome Hero -->
            <div
              class="relative overflow-hidden rounded-3xl border text-center space-y-4"
              [class]="(isMobileView() ? 'p-5 ' : 'p-6 sm:p-10 ') + (darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/80 bg-white')"
              [style.background-image]="darkMode()
                ? 'radial-gradient(circle at top center, ' + primarySoft() + ', transparent 65%)'
                : 'radial-gradient(circle at top center, ' + primarySoft() + ', transparent 70%)'"
            >
              <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-md">
                <mat-icon class="!text-[34px] !w-9 !h-9">check_circle</mat-icon>
              </div>

              <div class="space-y-1.5">
                <p class="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {{ isBn() ? 'অর্ডার সফলভাবে গৃহীত হয়েছে!' : 'Order Confirmed Successfully!' }}
                </p>
                <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                  {{ isBn() ? 'ধন্যবাদ, ' + ord.customerName + '!' : 'Thank you, ' + ord.customerName + '!' }}
                </h1>
                <p class="mx-auto max-w-md text-xs sm:text-sm" [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'">
                  {{ isBn()
                    ? 'আমরা আপনার অর্ডারটি পেয়েছি এবং শীঘ্রই কল করে কনফার্ম করে ডেলিভারির জন্য পাঠিয়ে দেব।'
                    : 'We have received your order and our team is preparing it for fast delivery across Bangladesh.' }}
                </p>
              </div>

              <!-- Copyable Order ID Pill -->
              <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
                <div
                  class="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold"
                  [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-slate-200' : 'border-slate-200 bg-slate-50 text-slate-800'"
                >
                  <span [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                    {{ isBn() ? 'অর্ডার নম্বর:' : 'Order ID:' }}
                  </span>
                  <span class="font-mono font-extrabold tabular-nums" [style.color]="primaryColor()">
                    {{ ord.orderNumber }}
                  </span>
                  <button
                    type="button"
                    (click)="copyOrderId(ord.orderNumber)"
                    class="inline-flex items-center text-xs hover:opacity-80"
                    [style.color]="primaryColor()"
                    [title]="isBn() ? 'কপি করুন' : 'Copy Order ID'"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">{{ copiedOrderId() ? 'done' : 'content_copy' }}</mat-icon>
                  </button>
                </div>

                <div
                  class="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium"
                  [class]="darkMode() ? 'border-white/15 bg-[#0f1117] text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-700'"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-emerald-500">local_shipping</mat-icon>
                  <span>{{ isBn() ? 'সম্ভাব্য ডেলিভারি: ' : 'Est. Delivery: ' }}{{ ord.estimatedDelivery }}</span>
                </div>
              </div>

              <!-- 4-Step Order Progress Bar -->
              <div class="mx-auto max-w-xl pt-5">
                <div class="grid grid-cols-4 gap-2 text-center">
                  @for (step of statusSteps; track step.id; let idx = $index) {
                    <div class="flex flex-col items-center gap-1.5">
                      <span
                        class="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold"
                        [class]="idx === 0 ? 'text-white shadow-xs' : darkMode() ? 'bg-white/10 text-slate-400' : 'bg-slate-100 text-slate-400'"
                        [style.background-color]="idx === 0 ? primaryColor() : ''"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4">{{ step.icon }}</mat-icon>
                      </span>
                      <span
                        class="text-[11px] font-semibold"
                        [class]="idx === 0 ? (darkMode() ? 'text-white' : 'text-slate-900') : (darkMode() ? 'text-slate-500' : 'text-slate-400')"
                      >
                        {{ isBn() ? step.labelBn : step.label }}
                      </span>
                    </div>
                  }
                </div>
              </div>
            </div>

            <!-- Structured Order Receipt Card -->
            <div
              class="rounded-2xl border p-5 sm:p-6 space-y-5"
              [class]="darkMode() ? 'border-white/10 bg-[#151821]' : 'border-slate-200/90 bg-white'"
            >
              <div
                [class]="(isMobileView() ? 'grid grid-cols-1 gap-3 border-b pb-4 ' : 'grid gap-4 sm:grid-cols-2 border-b pb-5 ') + (darkMode() ? 'border-white/10' : 'border-slate-100')"
              >
                <div class="space-y-1">
                  <p class="text-[11px] font-bold uppercase tracking-wider" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                    {{ isBn() ? 'ডেলিভারি তথ্য' : 'Delivery Details' }}
                  </p>
                  <p class="text-sm font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                    {{ ord.customerName }} · <span class="font-mono">{{ ord.customerPhone }}</span>
                  </p>
                  <p class="text-xs leading-relaxed" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                    {{ ord.customerAddress }} ({{ ord.areaLabel }})
                  </p>
                  <p class="text-[11px] font-semibold" [style.color]="primaryColor()">
                    {{ ord.addressTag }}
                  </p>
                </div>

                <div [class]="isMobileView() ? 'space-y-1' : 'space-y-1 sm:text-right'">
                  <p class="text-[11px] font-bold uppercase tracking-wider" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                    {{ isBn() ? 'পেমেন্ট ও সময়' : 'Payment & Date' }}
                  </p>
                  <p class="text-sm font-bold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                    {{ ord.paymentMethodLabel }}
                  </p>
                  <p class="text-xs" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                    {{ ord.placedAt }}
                  </p>
                </div>
              </div>

              <!-- Ordered Items List -->
              <div class="space-y-3">
                <p class="text-xs font-bold" [class]="darkMode() ? 'text-slate-200' : 'text-slate-800'">
                  {{ isBn() ? 'অর্ডারকৃত পণ্যসমূহ' : 'Ordered Items' }}
                </p>
                <div class="divide-y" [class]="darkMode() ? 'divide-white/10' : 'divide-slate-100'">
                  @for (it of ord.items; track it.productId + (it.variantLabel || '')) {
                    <div class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div class="flex items-center gap-3 min-w-0">
                        <div
                          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border p-1"
                          [class]="darkMode() ? 'border-white/10 bg-white/[0.04]' : 'border-slate-200 bg-slate-50'"
                        >
                          @if (it.imageUrl) {
                            <img [src]="it.imageUrl" [alt]="it.name" loading="lazy" decoding="async" class="h-full w-full object-contain" referrerpolicy="no-referrer" />
                          } @else {
                            <mat-icon class="!text-[18px] text-slate-400">inventory_2</mat-icon>
                          }
                        </div>
                        <div class="min-w-0">
                          <p class="text-xs sm:text-sm font-semibold truncate" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                            {{ it.name }}
                          </p>
                          <p class="text-[11px] tabular-nums" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                            {{ it.variantLabel ? it.variantLabel + ' · ' : '' }}Qty: {{ it.qty }} × {{ currency() }}{{ it.unitSaleSnapshot | number }}
                          </p>
                        </div>
                      </div>
                      <span class="text-xs sm:text-sm font-bold tabular-nums shrink-0" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                        {{ currency() }}{{ it.unitSaleSnapshot * it.qty | number }}
                      </span>
                    </div>
                  }
                </div>
              </div>

              <!-- Totals -->
              <div class="border-t pt-4 space-y-2 text-xs sm:text-sm tabular-nums" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
                <div class="flex justify-between">
                  <span [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'">{{ isBn() ? 'সাবটোটাল' : 'Subtotal' }}</span>
                  <span class="font-semibold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">{{ currency() }}{{ ord.subtotal | number }}</span>
                </div>
                <div class="flex justify-between">
                  <span [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'">{{ isBn() ? 'ডেলিভারি চার্জ (DC)' : 'Delivery Charge (DC)' }}</span>
                  <span class="font-semibold" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                    {{ ord.deliveryCharge === 0 ? (isBn() ? 'ফ্রি' : 'Free') : currency() + (ord.deliveryCharge | number) }}
                  </span>
                </div>
                @if (ord.discount > 0) {
                  <div class="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>{{ isBn() ? 'ডিসকাউন্ট' : 'Discount' }}</span>
                    <span class="font-semibold">−{{ currency() }}{{ ord.discount | number }}</span>
                  </div>
                }
                <div class="flex justify-between pt-2 border-t text-base font-extrabold" [class]="darkMode() ? 'border-white/10 text-white' : 'border-slate-200 text-slate-900'">
                  <span>{{ isBn() ? 'সর্বমোট' : 'Total Payable' }}</span>
                  <span [style.color]="primaryColor()">{{ currency() }}{{ ord.grandTotal | number }}</span>
                </div>
              </div>

              <!-- Auto-Account Created Confirmation Banner -->
              @if (autoAccountCreated()) {
                <div
                  class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs"
                  [class]="darkMode() ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200' : 'border-emerald-200 bg-emerald-50/80 text-emerald-900'"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                      <mat-icon class="!text-[17px] !w-4 !h-4">person_check</mat-icon>
                    </span>
                    <div class="min-w-0">
                      <p class="font-bold">
                        {{ isBn() ? 'আপনার অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে তৈরি হয়েছে!' : 'Your customer account is ready!' }}
                      </p>
                      <p class="text-[11px] opacity-85">
                        {{ isBn() ? 'এখন থেকে ড্যাশবোর্ডে গিয়ে অর্ডার ট্র্যাক ও হিস্ট্রি দেখতে পারবেন।' : 'Track this order, manage addresses, and view history anytime from your Dashboard.' }}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="openDashboard.emit()"
                    class="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-[11px] font-bold text-white shadow-xs transition-opacity hover:opacity-90 shrink-0"
                    [style.background-color]="primaryColor()"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">grid_view</mat-icon>
                    <span>{{ isBn() ? 'ড্যাশবোর্ডে যান' : 'View My Dashboard' }}</span>
                  </button>
                </div>
              }

              <!-- Bottom CTAs -->
              <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div class="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    (click)="goHome.emit()"
                    class="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-90"
                    [style.background-color]="primaryColor()"
                  >
                    <mat-icon class="!text-[17px] !w-4 !h-4">shopping_bag</mat-icon>
                    <span>{{ isBn() ? 'আরও শপিং করুন' : 'Continue Shopping' }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="openDashboard.emit()"
                    class="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors"
                    [style.border-color]="primaryColor()"
                    [style.color]="primaryColor()"
                  >
                    <mat-icon class="!text-[17px] !w-4 !h-4">receipt_long</mat-icon>
                    <span>{{ isBn() ? 'অর্ডার ট্র্যাক করুন' : 'Track in Dashboard' }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="printInvoice()"
                    class="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors"
                    [class]="darkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'"
                  >
                    <mat-icon class="!text-[17px] !w-4 !h-4">print</mat-icon>
                    <span>{{ isBn() ? 'ইনভয়েস প্রিন্ট' : 'Print Invoice' }}</span>
                  </button>
                </div>

                @if (hotline()) {
                  <span class="inline-flex items-center gap-1.5 text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-600'">
                    <mat-icon class="!text-[16px] !w-4 !h-4" [style.color]="primaryColor()">support_agent</mat-icon>
                    <span>{{ isBn() ? 'সাপোর্ট:' : 'Need help?' }} {{ hotline() }}</span>
                  </span>
                }
              </div>
            </div>
          </div>
        }
      </section>
    }
  `,
})
export class SentrixCheckoutAndConfirm {
  readonly mode = input<'checkout' | 'confirmed'>('checkout');
  readonly tenant = input<Tenant | null>(null);
  readonly storeName = input<string>('Sentrix Commerce');
  readonly hotline = input<string>('');
  readonly currency = input<string>('৳');
  readonly primaryColor = input<string>('#EE2B55');
  readonly primarySoft = input<string>('#FFF1F3');
  readonly darkMode = input<boolean>(false);
  readonly isBn = input<boolean>(false);
  readonly isMobileView = input<boolean>(false);

  readonly cart = input<SentrixCartLine[]>([]);
  readonly checkoutForm = input.required<FormGroup>();
  readonly subtotal = input<number>(0);
  readonly deliveryCharge = input<number>(60);
  readonly discountAmount = input<number>(0);
  readonly grandTotal = input<number>(0);
  readonly offers = input<StoreOffer[]>([]);
  readonly appliedOffer = input<StoreOffer | null>(null);
  readonly liveFraudResult = input<FraudCheckResult | null>(null);
  readonly codRestricted = input<boolean>(false);
  readonly shieldBlockReason = input<string | null>(null);
  readonly submitting = input<boolean>(false);

  readonly customerEmail = input<string>('');
  readonly addressTag = input<'HOME' | 'OFFICE' | 'OTHER'>('HOME');
  readonly selectedAreaId = input<string>('dhaka_metro');
  readonly selectedGateway = input<BdOnlineGatewayId>('BKASH');
  readonly trxReference = input<string>('');
  readonly confirmedOrder = input<SentrixConfirmedOrderView | null>(null);
  readonly autoAccountCreated = input<boolean>(false);

  readonly goHome = output<void>();
  readonly goCatalog = output<void>();
  readonly openDashboard = output<void>();
  readonly qtyChange = output<{ key: string; delta: number }>();
  readonly zoneChange = output<'INSIDE_DHAKA' | 'OUTSIDE_DHAKA'>();
  readonly areaChange = output<{ id: string; label: string; zone: 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA' }>();
  readonly addressTagChange = output<'HOME' | 'OFFICE' | 'OTHER'>();
  readonly customerEmailChange = output<string>();
  readonly paymentMethodChange = output<{ method: PaymentMethod; gatewayLabel: string; gatewayId?: BdOnlineGatewayId }>();
  readonly trxReferenceChange = output<string>();
  readonly applyCoupon = output<string>();
  readonly clearCoupon = output<void>();
  readonly submitRequested = output<void>();

  private readonly platformId = inject(PLATFORM_ID);

  readonly orderExpanded = signal(true);
  readonly couponInput = signal('');
  readonly paymentGroup = signal<'COD' | 'ONLINE'>('COD');
  readonly selectedSelfMfsId = signal<string | null>(null);
  readonly selectedBanglaQr = signal(false);
  readonly selectedCustomGwId = signal<string | null>(null);
  readonly dynamicBanglaQrDataUrl = signal<string>('');
  readonly copiedOrderId = signal(false);
  readonly copiedMfsNumber = signal(false);

  readonly bdAreas = BD_AREAS;
  readonly bdGateways = BD_ONLINE_GATEWAYS;
  readonly addressTags: { id: 'HOME' | 'OFFICE' | 'OTHER'; label: string; labelBn: string }[] = [
    { id: 'HOME', label: 'HOME', labelBn: 'বাসা (HOME)' },
    { id: 'OFFICE', label: 'OFFICE', labelBn: 'অফিস (OFFICE)' },
    { id: 'OTHER', label: 'OTHER', labelBn: 'অন্যান্য (OTHER)' },
  ];

  readonly statusSteps = [
    { id: 'placed', icon: 'receipt_long', label: 'Order Placed', labelBn: 'অর্ডার গৃহীত' },
    { id: 'confirmed', icon: 'verified', label: 'Confirmed', labelBn: 'কনফার্মড' },
    { id: 'shipped', icon: 'local_shipping', label: 'Shipped', labelBn: 'কুরিয়ারে প্রেরিত' },
    { id: 'delivered', icon: 'home', label: 'Delivered', labelBn: 'ডেলিভারি সম্পন্ন' },
  ];

  readonly totalItemCount = computed(() => this.cart().reduce((acc, l) => acc + l.qty, 0));

  readonly insideDhakaCharge = computed(() => this.tenant()?.deliveryConfig?.insideDhakaCharge ?? 60);
  readonly outsideDhakaCharge = computed(() => this.tenant()?.deliveryConfig?.outsideDhakaCharge ?? 120);

  readonly codEnabledByMerchant = computed(() => this.tenant()?.paymentMethodsPublic?.codEnabled ?? true);

  readonly merchantPaymentNote = computed(() => (this.tenant()?.paymentMethodsPublic?.paymentNote ?? '').trim());

  readonly banglaQrConfig = computed(() => this.tenant()?.paymentMethodsPublic?.banglaQr ?? null);

  readonly banglaQrActive = computed(() => {
    const pm = this.tenant()?.paymentMethodsPublic;
    return Boolean(pm?.banglaQrEnabled && pm.banglaQr);
  });

  readonly banglaQrRenderSrc = computed(() => {
    const dyn = this.dynamicBanglaQrDataUrl();
    if (dyn) return dyn;
    return this.banglaQrConfig()?.qrImageUrl || '';
  });

  readonly enabledCustomGateways = computed<CustomPaymentGateway[]>(() => {
    const pm = this.tenant()?.paymentMethodsPublic;
    return (pm?.customGateways ?? []).filter((g) => g.enabled && g.configured);
  });

  readonly activeCustomGateway = computed<CustomPaymentGateway | null>(() => {
    const id = this.selectedCustomGwId();
    if (!id) return null;
    return this.enabledCustomGateways().find((g) => g.id === id) ?? null;
  });

  readonly enabledSelfMfsAccounts = computed<SelfMfsAccount[]>(() => {
    const pm = this.tenant()?.paymentMethodsPublic;
    if (!pm?.selfMfsEnabled) return [];
    return (pm.selfMfsAccounts ?? []).filter((a) => a.enabled);
  });

  readonly availableGateways = computed(() => {
    const pm = this.tenant()?.paymentMethodsPublic;
    if (!pm) return this.bdGateways;
    const active: (typeof BD_ONLINE_GATEWAYS)[number][] = [];
    if (pm.bkashEnabled) active.push(this.bdGateways.find((g) => g.id === 'BKASH')!);
    if (pm.nagadEnabled) active.push(this.bdGateways.find((g) => g.id === 'NAGAD')!);
    if (pm.sslcommerzEnabled) active.push(this.bdGateways.find((g) => g.id === 'SSLCOMMERZ')!);
    if (pm.aamarpayEnabled) active.push(this.bdGateways.find((g) => g.id === 'AAMARPAY')!);
    return active.filter(Boolean);
  });

  readonly hasOnlinePaymentOption = computed(
    () =>
      this.availableGateways().length > 0 ||
      this.banglaQrActive() ||
      this.enabledCustomGateways().length > 0 ||
      this.enabledSelfMfsAccounts().length > 0,
  );

  readonly onlinePaymentSubtitle = computed(() => {
    const labels: string[] = this.availableGateways().map((g) => g.label);
    if (this.banglaQrActive()) labels.push('Bangla QR');
    for (const cg of this.enabledCustomGateways()) {
      if (!labels.includes(cg.name)) labels.push(cg.name);
    }
    for (const acc of this.enabledSelfMfsAccounts()) {
      const name = acc.displayName || acc.provider;
      if (!labels.includes(name)) labels.push(name);
    }
    if (labels.length === 0) {
      return this.isBn() ? 'বিকাশ, নগদ, কার্ড' : 'bKash, Nagad, Cards';
    }
    return labels.slice(0, 4).join(', ');
  });

  readonly activeCodPolicy = computed<CodZonePolicy>(() => {
    const rules = this.tenant()?.paymentMethodsPublic?.codZoneRules ?? [];
    if (rules.length === 0) return 'NO_ADVANCE';
    const area = this.bdAreas.find((a) => a.id === this.selectedAreaId()) ?? this.bdAreas[0];
    const zoneKey = area.zone === 'INSIDE_DHAKA' ? 'inside' : 'outside';
    const rule = rules.find((r) => r.zoneId === zoneKey);
    if (!rule) return 'NO_ADVANCE';
    const orderTotal = this.subtotal();
    if (rule.minOrderValue != null && orderTotal < rule.minOrderValue) return 'NO_ADVANCE';
    if (rule.maxOrderValue != null && orderTotal > rule.maxOrderValue) return 'NO_ADVANCE';
    return rule.policy;
  });

  readonly isCodDisabled = computed(
    () => this.codRestricted() || !this.codEnabledByMerchant() || this.activeCodPolicy() === 'PREPAID_ONLY',
  );

  readonly activeSelfMfsAccount = computed<SelfMfsAccount | null>(() => {
    const id = this.selectedSelfMfsId();
    if (!id) return null;
    return this.enabledSelfMfsAccounts().find((a) => a.id === id) ?? null;
  });

  constructor() {
    // Auto-switch to Online Payment if COD becomes restricted/disabled by zone rule or merchant setting
    effect(() => {
      if (this.isCodDisabled() && this.paymentGroup() === 'COD' && this.hasOnlinePaymentOption()) {
        this.selectOnlineGroup();
      }
    });

    // Live EMVCo Bangla QR generation embedding exact payable grandTotal() in Tag 54 + CRC16
    effect(() => {
      const bqr = this.banglaQrConfig();
      const total = this.grandTotal();
      const active = this.banglaQrActive();
      if (!isPlatformBrowser(this.platformId) || !active || !bqr?.emvPayload || !isValidEmvCoString(bqr.emvPayload)) {
        this.dynamicBanglaQrDataUrl.set('');
        return;
      }
      const payload = bqr.autoAmountEmv ? buildDynamicEmvCoBanglaQr(bqr.emvPayload, total) : bqr.emvPayload.trim();
      void QRCode.toDataURL(payload, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
        .then((url) => this.dynamicBanglaQrDataUrl.set(url))
        .catch(() => this.dynamicBanglaQrDataUrl.set(''));
    });
  }

  onAreaSelect(areaId: string): void {
    const found = this.bdAreas.find((a) => a.id === areaId) ?? this.bdAreas[0];
    this.zoneChange.emit(found.zone);
    this.areaChange.emit({
      id: found.id,
      label: this.isBn() ? found.labelBn : found.label,
      zone: found.zone,
    });
  }

  selectCod(): void {
    if (this.isCodDisabled()) return;
    this.paymentGroup.set('COD');
    this.selectedSelfMfsId.set(null);
    this.selectedBanglaQr.set(false);
    this.selectedCustomGwId.set(null);
    this.paymentMethodChange.emit({
      method: 'COD',
      gatewayLabel: this.isBn() ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)',
    });
  }

  selectOnlineGroup(): void {
    this.paymentGroup.set('ONLINE');
    const gws = this.availableGateways();
    if (gws.length > 0) {
      this.selectedSelfMfsId.set(null);
      this.selectedBanglaQr.set(false);
      this.selectedCustomGwId.set(null);
      const gw = gws.find((g) => g.id === this.selectedGateway()) ?? gws[0];
      this.paymentMethodChange.emit({
        method: gw.mappedMethod,
        gatewayLabel: gw.label,
        gatewayId: gw.id,
      });
      return;
    }
    if (this.banglaQrActive()) {
      this.selectBanglaQr();
      return;
    }
    const customs = this.enabledCustomGateways();
    if (customs.length > 0) {
      this.selectCustomGateway(customs[0]);
      return;
    }
    const mfs = this.enabledSelfMfsAccounts();
    if (mfs.length > 0) {
      const def = mfs.find((a) => a.isDefault) ?? mfs[0];
      this.selectSelfMfsAccount(def);
    }
  }

  selectOnlineGateway(gw: (typeof BD_ONLINE_GATEWAYS)[number]): void {
    this.paymentGroup.set('ONLINE');
    this.selectedSelfMfsId.set(null);
    this.selectedBanglaQr.set(false);
    this.selectedCustomGwId.set(null);
    this.paymentMethodChange.emit({
      method: gw.mappedMethod,
      gatewayLabel: gw.label,
      gatewayId: gw.id,
    });
  }

  selectBanglaQr(): void {
    this.paymentGroup.set('ONLINE');
    this.selectedSelfMfsId.set(null);
    this.selectedCustomGwId.set(null);
    this.selectedBanglaQr.set(true);
    const bank = this.banglaQrConfig()?.acquirerBank;
    this.paymentMethodChange.emit({
      method: 'SSLCOMMERZ',
      gatewayLabel: bank ? `Bangla QR (${bank})` : 'Bangla QR (NPSB)',
    });
  }

  selectCustomGateway(cg: CustomPaymentGateway): void {
    this.paymentGroup.set('ONLINE');
    this.selectedSelfMfsId.set(null);
    this.selectedBanglaQr.set(false);
    this.selectedCustomGwId.set(cg.id);
    this.paymentMethodChange.emit({
      method: 'SSLCOMMERZ',
      gatewayLabel: cg.accountNumber ? `${cg.name} (${cg.accountNumber})` : cg.name,
    });
  }

  selectSelfMfsAccount(acc: SelfMfsAccount): void {
    this.paymentGroup.set('ONLINE');
    this.selectedBanglaQr.set(false);
    this.selectedCustomGwId.set(null);
    this.selectedSelfMfsId.set(acc.id);
    const mapped: PaymentMethod =
      acc.provider === 'BKASH' ? 'BKASH' : acc.provider === 'NAGAD' ? 'NAGAD' : 'SSLCOMMERZ';
    this.paymentMethodChange.emit({
      method: mapped,
      gatewayLabel: `${acc.displayName || acc.provider} (${acc.mobileNumber})`,
    });
  }

  selfMfsBrandColor(provider: SelfMfsAccount['provider']): string {
    if (provider === 'BKASH') return '#E2136E';
    if (provider === 'NAGAD') return '#F6921E';
    if (provider === 'ROCKET') return '#8C3494';
    if (provider === 'UPAY') return '#0056A6';
    return '#475569';
  }

  copyMfsNumber(mobile: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(mobile).catch(() => undefined);
    }
    this.copiedMfsNumber.set(true);
    setTimeout(() => this.copiedMfsNumber.set(false), 1800);
  }

  copyOrderId(orderNumber: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(orderNumber).catch(() => undefined);
    }
    this.copiedOrderId.set(true);
    setTimeout(() => this.copiedOrderId.set(false), 1800);
  }

  printInvoice(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}
