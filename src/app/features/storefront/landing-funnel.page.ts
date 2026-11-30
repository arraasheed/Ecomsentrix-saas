import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { where } from 'firebase/firestore';
import { debounceTime, distinctUntilChanged, firstValueFrom, map } from 'rxjs';
import { FirebaseService, OperationType } from '../../core/firebase/firebase.service';
import {
  FraudCheckResult,
  LandingPageRecord,
  OrderItem,
  PaymentMethod,
  ProductVariant,
  StoreProduct,
  Tenant,
  computeFraudTokenHash,
  deterministicMetaEventId,
  normalizeBdPhone,
} from '../../core/models/saas.models';
import { FontEngineService } from '../../core/services/font-engine.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { collectCheckoutClientSignals } from '../../core/utils/fraud-client-signals';
import {
  captureBrowserPixelSignals,
  ensureMetaPixelLoaded,
  fireCheckoutPixelOutcome,
} from '../../core/utils/meta-pixel-browser';
import {
  CheckoutEnabledChannel,
  CheckoutGuardModalState,
  CheckoutVerificationModal,
} from './checkout-verification-modal';

const FALLBACK_FUNNEL_IMG = '/src/assets/images/product_leather_bag_1795042507765.jpg';

@Component({
  selector: 'app-landing-funnel-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, CheckoutVerificationModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="min-h-screen bg-[#fafaf9] text-zinc-950"
      [style.font-family]="storeFontStack()"
      [style.--brand-primary]="accentColor()"
      [style.--brand-accent]="accentColor()"
      [style.--color-primary]="accentColor()"
      [style.--color-ring]="accentColor()"
    >
      @if (loading()) {
        <div class="mx-auto max-w-5xl px-6 py-16 space-y-6">
          <div class="h-10 w-64 animate-pulse rounded-lg bg-zinc-200"></div>
          <div class="h-80 animate-pulse rounded-2xl bg-zinc-200"></div>
        </div>
      } @else if (!tenant() || !landingPage()) {
        <div class="mx-auto max-w-md px-6 py-24 text-center space-y-4">
          <mat-icon class="!text-[40px] text-zinc-400">web_asset_off</mat-icon>
          <h1 class="text-xl font-bold text-zinc-950">Campaign page not found</h1>
          <p class="text-sm text-zinc-600">
            This landing page is either in draft or unavailable.
          </p>
          @if (storeSlug()) {
            <a [routerLink]="['/store', storeSlug()]" class="inline-block rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white">
              Visit Store Catalog
            </a>
          }
        </div>
      } @else {
        @let lp = landingPage()!;
        @let t = tenant()!;
        @let activeVar = selectedVariant();
        <!-- Top Brand Strip (3-Zone Top Bar Contract) -->
        <header class="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
          <div class="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-3 sm:px-6">
            <a [routerLink]="['/store', t.slug]" class="text-base sm:text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0">
              {{ t.name }}
            </a>
            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                (click)="toggleLanguage()"
                class="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 whitespace-nowrap"
              >
                {{ isBn() ? 'EN' : 'বাংলা' }}
              </button>
              <a
                href="#quick-order"
                class="rounded-lg px-4 py-2 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap"
                [style.background-color]="accentColor()"
              >
                {{ lp.ctaText || (isBn() ? 'অর্ডার করুন' : 'Order Now') }}
              </a>
            </div>
          </div>
        </header>

        <!-- Hero Funnel Section -->
        <section class="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          <div class="grid items-stretch gap-8 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-10 lg:grid-cols-12">
            <div class="lg:col-span-6 flex flex-col justify-between gap-5">
              <div class="space-y-4">
                @if (lp.badgeText) {
                  <p class="text-xs font-semibold tracking-wide text-emerald-700">
                    {{ lp.badgeText }}
                  </p>
                }
                <h1 class="text-2xl sm:text-4xl font-bold tracking-tight text-zinc-950 [text-wrap:balance] leading-[1.15]">
                  {{ lp.headline }}
                </h1>
                @if (lp.subheadline) {
                  <p class="text-sm text-zinc-600 leading-relaxed">{{ lp.subheadline }}</p>
                }

                <div class="flex items-baseline gap-3 pt-1">
                  <span class="font-mono text-3xl font-bold text-zinc-950 tabular-nums">
                    ৳{{ unitOfferPrice() | number }}
                  </span>
                  @if (lp.regularPriceBdt > unitOfferPrice()) {
                    <span class="font-mono text-base text-zinc-400 line-through tabular-nums">
                      ৳{{ lp.regularPriceBdt | number }}
                    </span>
                    <span class="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      {{ isBn() ? 'সাশ্রয়' : 'Save' }} ৳{{ (lp.regularPriceBdt - unitOfferPrice()) | number }}
                    </span>
                  }
                </div>

                @if (lp.benefits.length > 0) {
                  <ul class="space-y-2 pt-2 text-xs text-zinc-800">
                    @for (b of lp.benefits; track $index) {
                      <li class="flex items-start gap-2">
                        <mat-icon class="!text-[16px] !w-4 !h-4 text-emerald-600 shrink-0 mt-0.5">check_circle</mat-icon>
                        <span>{{ b }}</span>
                      </li>
                    }
                  </ul>
                }
              </div>

              <div class="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="#quick-order"
                  class="inline-flex items-center gap-2 rounded-lg px-5 py-3 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap"
                  [style.background-color]="accentColor()"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">shopping_cart_checkout</mat-icon>
                  <span>{{ lp.ctaText || (isBn() ? 'অর্ডার করতে ক্লিক করুন' : 'Order Now') }}</span>
                </a>
                <span class="text-[11px] text-zinc-500">
                  {{ isBn() ? 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি' : 'Cash on Delivery across Bangladesh' }}
                </span>
              </div>
            </div>

            <div class="lg:col-span-6 flex items-stretch">
              @if (safeYoutubeUrl(); as yt) {
                <div class="aspect-video w-full self-center overflow-hidden rounded-xl border border-zinc-200 bg-black">
                  <iframe
                    [src]="yt"
                    title="Campaign video preview"
                    class="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowfullscreen
                  ></iframe>
                </div>
              } @else if (!heroBroken()) {
                <img
                  [src]="lp.heroImageUrl || product()?.desktopImage || fallbackImg"
                  [alt]="lp.headline"
                  (error)="heroBroken.set(true)"
                  referrerpolicy="no-referrer"
                  class="aspect-[4/3] lg:aspect-auto lg:h-full w-full rounded-xl object-cover border border-zinc-200"
                />
              } @else {
                <div class="aspect-[4/3] lg:h-full w-full rounded-xl border border-zinc-200 bg-zinc-100 flex items-center justify-center text-zinc-400">
                  <mat-icon class="!text-[48px]">storefront</mat-icon>
                </div>
              }
            </div>
          </div>
        </section>

        <!-- Embedded Direct 1-Page Checkout Form -->
        <section id="quick-order" class="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
          <div class="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 space-y-6">
            <div class="border-b border-zinc-100 pb-4">
              <h2 class="text-lg font-bold text-zinc-950">
                {{ lp.checkoutHeadline || (isBn() ? 'অর্ডার কনফার্ম করতে আপনার তথ্য দিন' : 'Complete Your Express Order') }}
              </h2>
              <p class="mt-1 text-xs text-zinc-500">
                {{ isBn()
                  ? 'সারা বাংলাদেশে দ্রুত হোম ডেলিভারি ও ক্যাশ অন ডেলিভারি সুবিধা।'
                  : 'Fast nationwide home delivery with verified Cash on Delivery.' }}
              </p>
            </div>

            @if (confirmedOrderNumber()) {
              <div class="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-3">
                <mat-icon class="!text-[38px] text-emerald-700">check_circle</mat-icon>
                <h3 class="text-lg font-bold text-zinc-950">
                  {{ isBn() ? 'আপনার অর্ডার সফলভাবে গ্রহণ করা হয়েছে!' : 'Your Order Has Been Confirmed!' }}
                </h3>
                <p class="font-mono text-sm font-bold text-emerald-800">{{ confirmedOrderNumber() }}</p>
                <p class="text-xs text-zinc-600">
                  {{ isBn()
                    ? 'শীঘ্রই আমাদের প্রতিনিধি আপনার মোবাইলে কল করে ডেলিভারি নিশ্চিত করবেন।'
                    : 'Our representative will confirm dispatch via phone/SMS shortly.' }}
                </p>
              </div>
            } @else {
              <form [formGroup]="orderForm" (ngSubmit)="submitFunnelOrder()" class="grid gap-6 lg:grid-cols-12 text-xs">
                <div class="lg:col-span-7 space-y-3.5">
                  <label class="block font-medium text-zinc-700">
                    <span>{{ isBn() ? 'আপনার পূর্ণ নাম *' : 'Your Full Name *' }}</span>
                    <input
                      formControlName="customerName"
                      [placeholder]="isBn() ? 'মোঃ তানভীর আহমেদ' : 'e.g. Tanvir Ahmed'"
                      class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                  </label>

                  <div>
                    <label class="block font-medium text-zinc-700">
                      <span>{{ isBn() ? '১১ ডিজিটের মোবাইল নম্বর *' : '11-Digit Mobile Number *' }}</span>
                      <input
                        formControlName="customerPhone"
                        placeholder="017XXXXXXXX"
                        class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2.5 font-mono text-zinc-950 focus:border-zinc-950 focus:outline-none"
                      />
                    </label>
                    @if (shieldBlockReason(); as shieldMsg) {
                      <p class="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-medium text-amber-800">
                        {{ shieldMsg }}
                      </p>
                    } @else if (codRestrictedDueToRisk()) {
                      <p class="mt-1.5 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] font-medium text-red-700">
                        {{ isBn()
                          ? 'উচ্চ রিটার্ন ঝুঁকির কারণে ক্যাশ অন ডেলিভারি বন্ধ আছে। অনুগ্রহ করে bKash বা Nagad ব্যবহার করুন।'
                          : 'Cash on Delivery is restricted for this number due to high return risk. Select bKash or Nagad.' }}
                      </p>
                    } @else if (requiresAdvanceDueToRisk()) {
                      <p class="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-medium text-amber-800">
                        {{ isBn()
                          ? 'নিরাপদ ডেলিভারির জন্য শুধুমাত্র ডেলিভারি চার্জ (৳' + deliveryCharge() + ') অগ্রিম প্রযোজ্য হতে পারে।'
                          : 'Advance delivery fee (৳' + deliveryCharge() + ') may apply for Cash on Delivery verification.' }}
                      </p>
                    }
                  </div>

                  <label class="block font-medium text-zinc-700">
                    <span>{{ isBn() ? 'সম্পূর্ণ ঠিকানা (থানা ও জেলাসহ) *' : 'Full Delivery Address (Thana & District) *' }}</span>
                    <textarea
                      formControlName="customerAddress"
                      rows="2"
                      [placeholder]="isBn() ? 'বাড়ি/রাস্তা, এলাকা, জেলা' : 'House, Road, Thana, District'"
                      class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    ></textarea>
                  </label>

                  <div class="grid grid-cols-2 gap-3">
                    <label class="block font-medium text-zinc-700">
                      <span>{{ isBn() ? 'ডেলিভারি এরিয়া' : 'Delivery Area' }}</span>
                      <select formControlName="deliveryZone" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2.5 text-zinc-950">
                        <option value="INSIDE_DHAKA">{{ isBn() ? 'ঢাকার ভিতরে' : 'Inside Dhaka' }} (৳{{ t.deliveryConfig?.insideDhakaCharge ?? 60 }})</option>
                        <option value="OUTSIDE_DHAKA">{{ isBn() ? 'ঢাকার বাইরে' : 'Outside Dhaka' }} (৳{{ t.deliveryConfig?.outsideDhakaCharge ?? 120 }})</option>
                      </select>
                    </label>
                    <label class="block font-medium text-zinc-700">
                      <span>{{ isBn() ? 'পেমেন্ট মেথড' : 'Payment Method' }}</span>
                      <select formControlName="paymentMethod" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2.5 text-zinc-950">
                        <option value="COD">{{ isBn() ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery' }}</option>
                        <option value="BKASH">bKash</option>
                        <option value="NAGAD">Nagad</option>
                      </select>
                    </label>
                  </div>
                </div>

                <!-- Summary Column -->
                <div class="lg:col-span-5 flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-5 space-y-4">
                  <div class="space-y-3.5">
                    <h3 class="text-sm font-bold text-zinc-950">
                      {{ isBn() ? 'অর্ডার সামারি' : 'Order Summary' }}
                    </h3>
                    <div class="flex items-center justify-between gap-2 border-b border-zinc-200 pb-3">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-950 truncate">{{ lp.productName || lp.title }}</p>
                        <p class="text-[11px] text-zinc-500">
                          {{ isBn() ? 'সংখ্যা' : 'Quantity' }}
                          @if (activeVar) {
                            <span> · {{ formatVariantLabel(activeVar) }}</span>
                          }
                        </p>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          (click)="adjustQty(-1)"
                          class="h-8 w-8 rounded-lg border border-zinc-200 bg-white font-mono font-bold text-zinc-700 hover:bg-zinc-100"
                        >
                          −
                        </button>
                        <span class="w-6 text-center font-mono font-bold tabular-nums">{{ qty() }}</span>
                        <button
                          type="button"
                          (click)="adjustQty(1)"
                          class="h-8 w-8 rounded-lg border border-zinc-200 bg-white font-mono font-bold text-zinc-700 hover:bg-zinc-100"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    @if (product()?.variants; as vars) {
                      @if (vars.length > 0) {
                        <div class="space-y-1.5 border-b border-zinc-200 pb-3">
                          <p class="font-medium text-zinc-700">{{ isBn() ? 'সাইজ / ভ্যারিয়েন্ট বাছাই' : 'Choose Variant' }}</p>
                          <div class="flex flex-wrap gap-1.5">
                            @for (v of vars; track v.sku || $index) {
                              <button
                                type="button"
                                (click)="selectedVariant.set(v)"
                                class="rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors"
                                [class]="activeVar === v ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'"
                              >
                                {{ formatVariantLabel(v) }}
                              </button>
                            }
                          </div>
                        </div>
                      }
                    }

                    <div class="space-y-1.5 font-mono tabular-nums">
                      <div class="flex justify-between text-zinc-600">
                        <span>{{ isBn() ? 'পণ্যের মূল্য' : 'Product Total' }}</span>
                        <span>৳{{ subtotal() | number }}</span>
                      </div>
                      <div class="flex justify-between text-zinc-600">
                        <span>{{ isBn() ? 'ডেলিভারি চার্জ' : 'Delivery Charge' }}</span>
                        <span>{{ deliveryCharge() === 0 ? (isBn() ? 'ফ্রি' : 'Free') : ('৳' + (deliveryCharge() | number)) }}</span>
                      </div>
                      <div class="flex justify-between border-t border-zinc-200 pt-2 text-base font-bold text-zinc-950">
                        <span>{{ isBn() ? 'সর্বমোট প্রদেয়' : 'Total Payable' }}</span>
                        <span>৳{{ grandTotal() | number }}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    [disabled]="orderForm.invalid || submitting()"
                    class="w-full rounded-xl py-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    [style.background-color]="accentColor()"
                  >
                    {{ submitting()
                      ? (isBn() ? 'অর্ডার প্রসেস হচ্ছে...' : 'Placing Order...')
                      : (lp.ctaText || (isBn() ? 'অর্ডার কনফার্ম করুন' : 'Confirm Order')) }} · ৳{{ grandTotal() | number }}
                  </button>
                </div>
              </form>
            }
          </div>
        </section>
      }

      <app-checkout-verification-modal
        [state]="checkoutGuardModal()"
        [isBn]="isBn()"
        (closed)="checkoutGuardModal.set(null)"
        (verified)="onCheckoutOtpVerified($event.verificationProof)"
      />
    </div>
  `,
})
export class LandingFunnelPage {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);
  private readonly fonts = inject(FontEngineService);
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly toast = inject(ToastService);
  private readonly formBuilder = inject(FormBuilder);

  readonly fallbackImg = FALLBACK_FUNNEL_IMG;

  readonly storeSlug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('slug') || '')),
    { initialValue: '' },
  );
  readonly lpSlug = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('lpSlug') || '')),
    { initialValue: '' },
  );

  readonly loading = signal(true);
  readonly tenant = signal<Tenant | null>(null);
  readonly landingPage = signal<LandingPageRecord | null>(null);
  readonly product = signal<StoreProduct | null>(null);
  readonly selectedVariant = signal<ProductVariant | null>(null);
  readonly qty = signal(1);
  readonly submitting = signal(false);
  readonly confirmedOrderNumber = signal<string | null>(null);
  readonly liveFraudResult = signal<FraudCheckResult | null>(null);
  readonly precheckGuard = signal<{
    phone: string;
    decision: 'allow' | 'review' | 'block';
    riskBand?: 'LOW' | 'MEDIUM' | 'HIGH';
    requirePartialAdvanceOnRisk?: boolean;
  } | null>(null);
  private phoneCheckAbort: AbortController | null = null;
  readonly clientHashes = signal<{ ipHash: string; deviceHash: string | null; phoneHash: string | null } | null>(null);
  readonly shieldBlockReason = signal<string | null>(null);
  readonly heroBroken = signal(false);
  readonly langOverride = signal<'EN' | 'BN' | null>(null);
  readonly checkoutGuardModal = signal<CheckoutGuardModalState | null>(null);
  readonly verifiedCheckoutProof = signal<string | null>(null);

  readonly orderForm = this.formBuilder.nonNullable.group({
    customerName: ['', [Validators.required, Validators.minLength(2)]],
    customerPhone: ['', [Validators.required, Validators.minLength(11)]],
    customerAddress: ['', [Validators.required, Validators.minLength(4)]],
    deliveryZone: ['INSIDE_DHAKA' as 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA'],
    paymentMethod: ['COD' as PaymentMethod],
  });

  readonly zone = toSignal(this.orderForm.controls.deliveryZone.valueChanges, {
    initialValue: 'INSIDE_DHAKA' as 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA',
  });

  readonly accentColor = computed(() => this.tenant()?.themeConfig?.accentColor || '#18181b');
  readonly isBn = computed(
    () => (this.langOverride() ?? this.tenant()?.themeConfig?.checkoutLanguage ?? 'BN') === 'BN',
  );

  readonly storeFontStack = computed(() => {
    const en = this.tenant()?.storeFontEn || 'Plus Jakarta Sans';
    const bn = this.tenant()?.storeFontBn || 'Hind Siliguri';
    return `"${en}", "${bn}", sans-serif`;
  });

  readonly safeYoutubeUrl = computed<SafeResourceUrl | null>(() => {
    const raw = this.landingPage()?.youtubeUrl?.trim();
    if (!raw) return null;
    const match = raw.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
    if (!match) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube.com/embed/${match[1]}`);
  });

  readonly unitOfferPrice = computed(() => {
    const v = this.selectedVariant();
    if (v && v.price > 0) return v.price;
    return this.landingPage()?.offerPriceBdt ?? 0;
  });

  readonly subtotal = computed(() => this.unitOfferPrice() * this.qty());

  readonly deliveryCharge = computed(() => {
    const cfg = this.tenant()?.deliveryConfig;
    const sub = this.subtotal();
    if (cfg && cfg.freeDeliveryAbove > 0 && sub >= cfg.freeDeliveryAbove) return 0;
    return this.zone() === 'INSIDE_DHAKA'
      ? (cfg?.insideDhakaCharge ?? 60)
      : (cfg?.outsideDhakaCharge ?? 120);
  });

  readonly grandTotal = computed(() => this.subtotal() + this.deliveryCharge());

  readonly requiresAdvanceDueToRisk = computed(() => {
    const t = this.tenant();
    const guard = this.precheckGuard();
    if (guard?.requirePartialAdvanceOnRisk) {
      return guard.decision !== 'allow' || guard.riskBand === 'HIGH';
    }
    if (!t || !t.paymentMethodsPublic?.advanceDeliveryOnlyOnHighRisk) return false;
    if (guard) return guard.decision !== 'allow' || guard.riskBand === 'HIGH';
    const fr = this.liveFraudResult();
    if (!fr) return false;
    return fr.successRate < (t.fraudPublicConfig?.minSafeSuccessRate ?? 65);
  });

  readonly codRestrictedDueToRisk = computed(() => {
    const t = this.tenant();
    if (!t || !t.fraudPublicConfig?.blockHighRiskCod) return false;
    const guard = this.precheckGuard();
    if (guard) return guard.decision === 'block';
    const fr = this.liveFraudResult();
    if (!fr) return false;
    const holdBelow = t.fraudPublicConfig.autoHoldBelowRate ?? 45;
    return fr.successRate < holdBelow;
  });

  constructor() {
    effect(() => {
      const s = this.storeSlug();
      const l = this.lpSlug();
      if (this.fb.authReady() && s && l) {
        void this.loadFunnel(s, l);
      }
    });

    effect(() => {
      const pixelId = this.tenant()?.pixelPublicConfig?.pixelId;
      if (pixelId) {
        ensureMetaPixelLoaded(pixelId);
      }
    });

    this.orderForm.controls.customerPhone.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged((a, b) => normalizeBdPhone(a) === normalizeBdPhone(b)),
      )
      .subscribe((raw) => {
        this.verifiedCheckoutProof.set(null);
        const phone = normalizeBdPhone(raw);
        if (phone.length === 11 && phone.startsWith('01')) {
          void this.checkPhone(phone);
        } else {
          this.precheckGuard.set(null);
        }
      });
  }

  private async loadFunnel(slug: string, lpSlug: string): Promise<void> {
    this.loading.set(true);
    try {
      const matched = await this.fb.listDocs<Tenant>(
        'tenants',
        where('slug', '==', slug),
        where('active', '==', true),
      );
      const t = matched[0] ?? null;
      this.tenant.set(t);
      if (!t) return;

      this.fonts.applyStoreFonts(t.storeFontEn, t.storeFontBn, this.saas.customFonts());

      const pages = await this.fb.listDocs<LandingPageRecord>(
        `tenants/${t.id}/landingPages`,
        where('slug', '==', lpSlug),
        where('status', '==', 'PUBLISHED'),
      );
      const page = pages[0] ?? null;
      this.landingPage.set(page);
      if (!page) return;

      const prod = await this.fb.getDocData<StoreProduct>(`tenants/${t.id}/products`, page.productId);
      this.product.set(prod);
      if (prod?.variants && prod.variants.length > 0) {
        this.selectedVariant.set(prod.variants[0]);
      }
      void this.refreshClientFingerprint();
    } finally {
      this.loading.set(false);
    }
  }

  toggleLanguage(): void {
    this.langOverride.set(this.isBn() ? 'EN' : 'BN');
  }

  formatVariantLabel(v: ProductVariant): string {
    const parts = [v.size, v.color].map((x) => x?.trim()).filter(Boolean);
    return parts.join(' / ') || v.sku || 'Variant';
  }

  adjustQty(delta: number): void {
    this.qty.update((q) => Math.max(1, Math.min(20, q + delta)));
  }

  private getOrCreateDeviceToken(): string {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return '';
    let token = localStorage.getItem('ecomsentrix_device_token');
    if (!token) {
      token = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('ecomsentrix_device_token', token);
    }
    return token;
  }

  private async refreshClientFingerprint(phone?: string): Promise<void> {
    if (typeof window === 'undefined') return;
    const deviceToken = this.getOrCreateDeviceToken();
    try {
      const res = await firstValueFrom(
        this.http.post<{ ipHash: string; deviceHash: string | null; phoneHash: string | null }>(
          '/api/v1/storefront/client-fingerprint',
          { deviceToken, ...(phone ? { phone } : {}) },
        ),
      );
      this.clientHashes.set(res);
    } catch {
      const fallbackDev = deviceToken ? computeFraudTokenHash('DEVICE', deviceToken) : null;
      const fallbackPhone = phone ? computeFraudTokenHash('PHONE', phone) : null;
      this.clientHashes.set({ ipHash: '', deviceHash: fallbackDev, phoneHash: fallbackPhone });
    }
  }

  private evaluateShieldBlock(
    t: Tenant,
    phone: string,
    paymentMethod: PaymentMethod,
  ): { kind: 'BLACKLIST' | 'COOLDOWN' | 'COD_RISK'; message: string } | null {
    const blocked = new Set(t.fraudPublicConfig?.blockedHashes ?? []);
    const hashes = this.clientHashes();
    const deviceToken = this.getOrCreateDeviceToken();
    const candidateHashes = [
      hashes?.ipHash,
      hashes?.deviceHash || (deviceToken ? computeFraudTokenHash('DEVICE', deviceToken) : null),
      hashes?.phoneHash || computeFraudTokenHash('PHONE', phone),
    ].filter((x): x is string => Boolean(x));

    if (candidateHashes.some((h) => blocked.has(h))) {
      return {
        kind: 'BLACKLIST',
        message: 'FRAUD_SHIELD_WHATSAPP_REDIRECT',
      };
    }

    const cooldownMins = t.fraudPublicConfig?.duplicateCooldownMinutes ?? 0;
    if (cooldownMins > 0 && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const lastRaw = localStorage.getItem(`ecomsentrix_last_order_${t.id}_${phone}`);
      if (lastRaw) {
        const diffMs = Date.now() - Number(lastRaw);
        if (Number.isFinite(diffMs) && diffMs >= 0 && diffMs < cooldownMins * 60_000) {
          return {
            kind: 'COOLDOWN',
            message: this.isBn()
              ? `ডুপ্লিকেট সুরক্ষা: একই নম্বরে অনুগ্রহ করে ${cooldownMins} মিনিট পর আবার অর্ডার করুন।`
              : `Duplicate Protection: Please wait ${cooldownMins} minutes before placing another order with this number.`,
          };
        }
      }
    }

    const guard = this.precheckGuard();
    if (t.fraudPublicConfig?.blockHighRiskCod && paymentMethod === 'COD') {
      if (guard && guard.phone === phone && guard.decision === 'block') {
        return {
          kind: 'COD_RISK',
          message: this.isBn()
            ? 'এই নম্বরে ক্যাশ অন ডেলিভারি সীমাবদ্ধ রয়েছে। অনুগ্রহ করে অনলাইন পেমেন্ট নির্বাচন করুন অথবা সরাসরি হোয়াটসঅ্যাপে অর্ডার করুন।'
            : 'Cash on Delivery is unavailable for this request. Please choose online payment or order via WhatsApp.',
        };
      }
      const fr = this.liveFraudResult();
      const holdBelow = t.fraudPublicConfig.autoHoldBelowRate ?? 45;
      if (fr && fr.successRate < holdBelow) {
        return {
          kind: 'COD_RISK',
          message: this.isBn()
            ? 'এই নম্বরে ক্যাশ অন ডেলিভারি সীমাবদ্ধ রয়েছে। অনুগ্রহ করে অনলাইন পেমেন্ট নির্বাচন করুন অথবা সরাসরি হোয়াটসঅ্যাপে অর্ডার করুন।'
            : 'Cash on Delivery is unavailable for this request. Please choose online payment or order via WhatsApp.',
        };
      }
    }

    return null;
  }

  private openPoliteWhatsappBlockModal(
    t: Tenant,
    phone: string,
    customerName = '',
    customerAddress = '',
    maskedPhone?: string,
  ): void {
    const lp = this.landingPage();
    const cartSummary = lp ? `${lp.productName || lp.title} ×${this.qty()}` : '';
    const grandTotal = this.unitOfferPrice() * this.qty() + this.deliveryCharge();
    this.checkoutGuardModal.set({
      mode: 'block',
      phone,
      maskedPhone: maskedPhone || phone,
      tenantId: t.id,
      storeName: t.name,
      whatsappNumber:
        t.fraudPublicConfig?.fraudBlockWhatsappNumber?.trim() ||
        t.chatWidgetConfig?.whatsappNumber?.trim(),
      fallbackPhone: t.orderSettings?.shopProfile?.phoneNumber?.trim(),
      blockMessage: t.fraudPublicConfig?.fraudBlockPopupMessage?.trim(),
      customerName: customerName.trim(),
      customerAddress: customerAddress.trim(),
      cartSummary,
      grandTotal,
      enabledChannels: [],
      preferredChannel: 'whatsapp',
      enableManualFallback: true,
    });

    if (t.orderSettings?.notificationPrefs?.notifyOnFraudBlock !== false) {
      const alertId = `notif_fraud_${Date.now()}`;
      void this.fb
        .setDocData(
          `tenants/${t.id}/notifications`,
          alertId,
          {
            id: alertId,
            tenantId: t.id,
            ownerUid: t.ownerUid,
            staffUids: t.staffUids ?? [t.ownerUid],
            type: 'FRAUD_ALERT',
            title: `Blocked Funnel Checkout (${maskedPhone || phone})`,
            body: `${customerName.trim() || 'Customer'} was redirected to WhatsApp (${cartSummary || lp?.slug || 'Funnel'}).`,
            isRead: false,
            createdAt: this.fb.serverTime(),
          },
          OperationType.CREATE,
        )
        .catch(() => undefined);
    }
  }

  private async checkPhone(phone: string): Promise<void> {
    const t = this.tenant();
    if (!t) return;
    this.phoneCheckAbort?.abort();
    const controller = new AbortController();
    this.phoneCheckAbort = controller;

    const deviceToken = this.getOrCreateDeviceToken();
    const [, clientSignals] = await Promise.all([
      this.refreshClientFingerprint(phone),
      collectCheckoutClientSignals(deviceToken),
    ]);
    if (controller.signal.aborted) return;

    if (t.fraudPublicConfig?.autoCheckOnCheckout !== false) {
      try {
        const resp = await fetch('/api/v1/fraud/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            phone,
            tenantId: t.id,
            mode: 'checkout',
            checkType: 'checkout',
            deviceProviderId: clientSignals.deviceProviderId,
            browserSignalId: clientSignals.browserSignalId,
            bot: clientSignals.bot,
            incognito: clientSignals.incognito,
            privacyBrowser: clientSignals.privacyBrowser,
          }),
        });
        if (resp.ok) {
          const guard = (await resp.json()) as {
            decision?: 'allow' | 'review' | 'block';
            riskBand?: 'LOW' | 'MEDIUM' | 'HIGH';
            requirePartialAdvanceOnRisk?: boolean;
          };
          if (guard.decision) {
            this.precheckGuard.set({
              phone,
              decision: guard.decision,
              riskBand: guard.riskBand,
              requirePartialAdvanceOnRisk: guard.requirePartialAdvanceOnRisk,
            });
          }
        }
      } catch {
        // Non-blocking background pre-fetch (including AbortError)
      }
    }
    if (controller.signal.aborted) return;
    const shieldCheck = this.evaluateShieldBlock(t, phone, this.orderForm.getRawValue().paymentMethod);
    this.shieldBlockReason.set(
      shieldCheck && shieldCheck.kind !== 'BLACKLIST' ? shieldCheck.message : null,
    );
  }

  onCheckoutOtpVerified(verificationProof: string): void {
    this.verifiedCheckoutProof.set(verificationProof);
    this.checkoutGuardModal.set(null);
    void this.submitFunnelOrder();
  }

  async submitFunnelOrder(): Promise<void> {
    const t = this.tenant();
    const lp = this.landingPage();
    if (!t || !lp || this.orderForm.invalid) return;

    const v = this.orderForm.getRawValue();
    const phone = normalizeBdPhone(v.customerPhone);
    if (phone.length < 10) {
      this.toast.show(
        this.isBn() ? 'সঠিক নম্বর দিন' : 'Invalid mobile number',
        this.isBn() ? '১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন।' : 'Enter an 11-digit BD phone number.',
        'warning',
      );
      return;
    }

    this.submitting.set(true);
    try {
      await this.refreshClientFingerprint(phone);
      const shieldCheck = this.evaluateShieldBlock(t, phone, v.paymentMethod);
      if (shieldCheck) {
        if (shieldCheck.kind === 'COOLDOWN') {
          this.shieldBlockReason.set(shieldCheck.message);
          this.toast.show(
            this.isBn() ? 'কিছুক্ষণ অপেক্ষা করুন' : 'Please wait a moment',
            shieldCheck.message,
            'warning',
          );
          return;
        }
        this.shieldBlockReason.set(null);
        this.openPoliteWhatsappBlockModal(t, phone, v.customerName, v.customerAddress);
        return;
      }
      this.shieldBlockReason.set(null);

      const deviceToken = this.getOrCreateDeviceToken();
      const clientSignals = await collectCheckoutClientSignals(deviceToken);
      const proofToken = this.verifiedCheckoutProof();
      let orderHoldStatus: 'PENDING' | 'HOLD' = 'PENDING';

      // Final server-side fraud check before order confirmation (hits pre-warmed cache in <50ms)
      try {
        const guardResp = await fetch('/api/v1/fraud/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone,
            tenantId: t.id,
            mode: 'checkout',
            checkType: 'order_confirm',
            customerName: v.customerName.trim().slice(0, 100),
            customerAddress: v.customerAddress.trim().slice(0, 300),
            deviceProviderId: clientSignals.deviceProviderId,
            browserSignalId: clientSignals.browserSignalId,
            bot: clientSignals.bot,
            incognito: clientSignals.incognito,
            privacyBrowser: clientSignals.privacyBrowser,
            ...(proofToken ? { verificationProof: proofToken } : {}),
          }),
        });
        if (guardResp.ok) {
          const guard = (await guardResp.json()) as {
            decision?: 'allow' | 'review' | 'block';
            riskBand?: 'LOW' | 'MEDIUM' | 'HIGH';
            requirePartialAdvanceOnRisk?: boolean;
            maskedPhone?: string;
            requiresVerification?: boolean;
            enabledChannels?: CheckoutEnabledChannel[];
            preferredChannel?: 'sms' | 'whatsapp' | 'email';
            enableManualFallback?: boolean;
          };
          if (guard.decision) {
            this.precheckGuard.set({
              phone,
              decision: guard.decision,
              riskBand: guard.riskBand,
              requirePartialAdvanceOnRisk: guard.requirePartialAdvanceOnRisk,
            });
          }
          if (guard.decision === 'block') {
            this.openPoliteWhatsappBlockModal(t, phone, v.customerName, v.customerAddress, guard.maskedPhone);
            return;
          }
          if (guard.decision === 'review' && guard.requiresVerification && !proofToken) {
            const channels = guard.enabledChannels ?? [];
            if (channels.length > 0) {
              this.checkoutGuardModal.set({
                mode: 'review',
                phone,
                maskedPhone: guard.maskedPhone || phone,
                tenantId: t.id,
                storeName: t.name,
                whatsappNumber:
                  t.fraudPublicConfig?.fraudBlockWhatsappNumber?.trim() ||
                  t.chatWidgetConfig?.whatsappNumber,
                enabledChannels: channels,
                preferredChannel: guard.preferredChannel ?? 'whatsapp',
                enableManualFallback: guard.enableManualFallback !== false,
              });
              return;
            }
            if (guard.enableManualFallback === false) {
              this.openPoliteWhatsappBlockModal(t, phone, v.customerName, v.customerAddress, guard.maskedPhone);
              return;
            }
            orderHoldStatus = 'HOLD';
          }
        }
      } catch {
        // Non-blocking fallback
      }

      const ordId = `ord_${Date.now()}`;
      const ordNum = `${t.invoiceSettings?.prefix || 'ORD'}-${Date.now().toString().slice(-5)}`;
      const unitCost = Number(this.product()?.purchaseCost ?? Math.round(this.unitOfferPrice() * 0.6));
      const unitSale = Number(this.unitOfferPrice());
      const q = this.qty();
      const activeVar = this.selectedVariant();
      const items: OrderItem[] = [
        {
          productId: lp.productId,
          name: (lp.productName || lp.title).slice(0, 140),
          sku: activeVar?.sku || this.product()?.sku,
          variantLabel: activeVar ? this.formatVariantLabel(activeVar) : undefined,
          qty: q,
          unitCostSnapshot: unitCost,
          unitSaleSnapshot: unitSale,
          imageUrl: lp.heroImageUrl || this.product()?.desktopImage,
        },
      ];
      const delCharge = this.deliveryCharge();
      const grandTotal = unitSale * q + delCharge;
      const fr = this.liveFraudResult();
      const pixelSignals = captureBrowserPixelSignals();
      const eventTimeIso = new Date().toISOString();
      const isolationEnabled = t.pixelPublicConfig?.isolateModeEnabled ?? true;
      const delayCapiUntil = t.pixelPublicConfig?.delayCapiUntil ?? 'order_confirm';
      const metaEventId = deterministicMetaEventId(t.id, ordId);

      await this.fb.setDocData(
        `tenants/${t.id}/orders`,
        ordId,
        {
          id: ordId,
          tenantId: t.id,
          ownerUid: t.ownerUid,
          staffUids: t.staffUids ?? [t.ownerUid],
          orderNumber: ordNum,
          customerName: v.customerName.trim().slice(0, 100),
          customerPhone: phone,
          customerAddress: v.customerAddress.trim().slice(0, 300),
          deliveryZone: v.deliveryZone,
          isRepeatCustomer: false,
          previousOrderCount: 0,
          fraudSuccessRate: fr?.successRate ?? 100,
          fraudRiskLevel: fr?.riskLevel ?? 'UNKNOWN',
          items,
          subtotalCostSnapshot: unitCost * q,
          subtotalSaleSnapshot: unitSale * q,
          deliveryCharge: delCharge,
          discount: 0,
          grandTotal,
          paymentMethod: v.paymentMethod,
          paymentStatus: this.requiresAdvanceDueToRisk() ? 'PARTIAL_ADVANCE' : 'UNPAID',
          orderStatus: orderHoldStatus,
          isRead: false,
          isPreOrder: false,
          ...(pixelSignals.fbp ? { fbp: pixelSignals.fbp } : {}),
          ...(pixelSignals.fbc ? { fbc: pixelSignals.fbc } : {}),
          note: `Landing Page Funnel: ${lp.slug}`,
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
      void fetch('/api/v1/fraud/alerts/checkout-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: t.id,
          kind: 'new_order',
          orderNumber: ordNum,
          phone,
          customerName: v.customerName.trim().slice(0, 80),
          total: grandTotal,
        }),
      }).catch(() => undefined);

      await this.fb.setDocData(
        `tenants/${t.id}/pixelIsolateEvents`,
        `px_${ordId}`,
        {
          id: `px_${ordId}`,
          tenantId: t.id,
          ownerUid: t.ownerUid,
          staffUids: t.staffUids ?? [t.ownerUid],
          orderId: ordId,
          orderNumber: ordNum,
          pixelId: t.pixelPublicConfig?.pixelId || '',
          eventName: 'Purchase',
          eventId: metaEventId,
          eventValue: grandTotal,
          currency: 'BDT',
          status: isolationEnabled ? 'held' : 'queued',
          isolationEnabled,
          delayCapiUntil,
          customerName: v.customerName.trim().slice(0, 80),
          customerPhone: phone,
          ...(pixelSignals.fbp ? { fbp: pixelSignals.fbp } : {}),
          ...(pixelSignals.fbc ? { fbc: pixelSignals.fbc } : {}),
          ...(pixelSignals.userAgent ? { clientUserAgent: pixelSignals.userAgent.slice(0, 390) } : {}),
          ...(pixelSignals.eventSourceUrl ? { eventSourceUrl: pixelSignals.eventSourceUrl.slice(0, 490) } : {}),
          eventTime: eventTimeIso,
          retryCount: 0,
          dispatchAttempts: [],
          lastResponse: isolationEnabled
            ? `Held by Meta Pixel Isolate (Funnel: ${lp.slug}) until ${delayCapiUntil === 'delivery_confirm' ? 'Delivery Confirmed' : 'Order Confirmed'}.`
            : `Direct mode funnel order (${lp.slug}) — dispatching CAPI immediately.`,
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );

      void fetch(`/api/v1/pixel/orders/${encodeURIComponent(ordId)}/hold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: t.id,
          orderNumber: ordNum,
          value: grandTotal,
          currency: 'BDT',
          phone,
          customerName: v.customerName.trim().slice(0, 80),
          fbp: pixelSignals.fbp,
          fbc: pixelSignals.fbc,
          userAgent: pixelSignals.userAgent,
          eventSourceUrl: pixelSignals.eventSourceUrl,
          eventTime: eventTimeIso,
          pixelId: t.pixelPublicConfig?.pixelId || '',
          isolationEnabled,
          delayCapiUntil,
        }),
      }).catch(() => undefined);

      fireCheckoutPixelOutcome({
        pixelId: t.pixelPublicConfig?.pixelId,
        isolationEnabled,
        orderId: ordId,
        orderNumber: ordNum,
        value: grandTotal,
        currency: 'BDT',
        paymentMethod: v.paymentMethod,
        eventId: metaEventId,
      });

      const notifId = `notif_${Date.now()}`;
      await this.fb.setDocData(
        `tenants/${t.id}/notifications`,
        notifId,
        {
          id: notifId,
          tenantId: t.id,
          ownerUid: t.ownerUid,
          staffUids: t.staffUids ?? [t.ownerUid],
          type: 'NEW_ORDER',
          title: `Funnel Order ${ordNum}`,
          body: `${v.customerName.trim()} ordered ${q}x via /lp/${lp.slug} (৳${grandTotal}).`,
          isRead: false,
          createdAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );

      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(`ecomsentrix_last_order_${t.id}_${phone}`, String(Date.now()));
      }
      this.shieldBlockReason.set(null);
      this.verifiedCheckoutProof.set(null);
      this.confirmedOrderNumber.set(ordNum);
      this.toast.show(this.isBn() ? 'অর্ডার সফল হয়েছে' : 'Order confirmed', ordNum, 'success');
    } catch (err) {
      this.toast.show(
        this.isBn() ? 'অর্ডার ব্যর্থ হয়েছে' : 'Order failed',
        err instanceof Error ? err.message : 'Unable to place order',
        'danger',
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
