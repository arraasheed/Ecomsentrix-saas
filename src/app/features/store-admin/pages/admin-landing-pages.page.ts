import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { LandingPageRecord, StoreOffer } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantMarketingService } from '../services/tenant-marketing.service';

type MarketingTab = 'landing-pages' | 'offers';

@Component({
  selector: 'app-admin-landing-pages-page',
  imports: [ReactiveFormsModule, DecimalPipe, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header + Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-zinc-950">{{ i18n.bi('Landing Page Builder & Flash Offers', 'ল্যান্ডিং পেজ বিল্ডার ও অফার') }}</h1>
          <p class="text-xs text-zinc-500">
            {{ i18n.bi('Launch single-product campaign landing pages and promo coupon codes synced directly to your storefront checkout.', 'সিঙ্গেল-প্রোডাক্ট ল্যান্ডিং পেজ এবং প্রোমো কুপন তৈরি করুন যা সরাসরি স্টোর চেকআউটে কাজ করে।') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white p-1 text-xs">
          <button
            type="button"
            (click)="activeTab.set('landing-pages')"
            class="rounded-lg px-3.5 py-1.5 font-medium transition-colors"
            [class]="activeTab() === 'landing-pages' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'"
          >
            {{ i18n.bi('Landing Pages', 'ল্যান্ডিং পেজ') }} ({{ mkt.landingPages().length }})
          </button>
          <button
            type="button"
            (click)="activeTab.set('offers')"
            class="rounded-lg px-3.5 py-1.5 font-medium transition-colors"
            [class]="activeTab() === 'offers' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'"
          >
            {{ i18n.bi('Offers & Coupons', 'অফার ও কুপন') }} ({{ mkt.offers().length }})
          </button>
        </div>
      </div>

      <!-- TAB 1: CAMPAIGN LANDING PAGES -->
      @if (activeTab() === 'landing-pages') {
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <label class="block">
                <span class="sr-only">Search landing pages</span>
                <input
                  type="search"
                  [value]="lpSearch()"
                  (input)="lpSearch.set($any($event.target).value)"
                  [placeholder]="i18n.bi('Search landing page title or slug...', 'শিরোনাম বা স্লাগ খুঁজুন...')"
                  class="w-full sm:w-60 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 focus:border-zinc-950 focus:outline-none"
                />
              </label>

              @for (st of ['ALL', 'PUBLISHED', 'DRAFT']; track st) {
                <button
                  type="button"
                  (click)="lpStatusFilter.set(st)"
                  class="rounded-lg px-3 py-1.5 font-medium"
                  [class]="lpStatusFilter() === st ? 'bg-zinc-950 text-white' : 'border border-zinc-200 text-zinc-600 hover:bg-zinc-50'"
                >
                  {{ st }}
                </button>
              }
            </div>

            <button
              type="button"
              (click)="openLpModal()"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
              <span>{{ i18n.bi('Create Landing Page', 'নতুন ল্যান্ডিং পেজ') }}</span>
            </button>
          </div>

          <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            @if (filteredLandingPages().length === 0) {
              <div class="p-10 text-center text-xs text-zinc-500">
                {{ i18n.bi('No campaign landing pages created yet. Create a 1-page offer funnel with built-in BD fraud shield & COD checkout.', 'এখনও কোনো ল্যান্ডিং পেজ তৈরি করা হয়নি।') }}
              </div>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Campaign Page', 'ক্যাম্পেইন পেজ') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Linked Product', 'যুক্ত পণ্য') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Offer Price', 'অফার মূল্য') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Layout', 'লেআউট') }}</th>
                      <th class="px-5 py-2.5 font-medium">{{ i18n.bi('Status', 'স্ট্যাটাস') }}</th>
                      <th class="px-5 py-2.5 font-medium text-right">{{ i18n.bi('Actions', 'অ্যাকশন') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (lp of filteredLandingPages(); track lp.id) {
                      <tr class="hover:bg-zinc-50/70">
                        <td class="px-5 py-3">
                          <p class="font-semibold text-zinc-950">{{ lp.title }}</p>
                          <p class="font-mono text-[11px] text-zinc-500">/store/{{ storeSlug() }}/lp/{{ lp.slug }}</p>
                        </td>
                        <td class="px-5 py-3 text-zinc-700">{{ lp.productName || lp.productId }}</td>
                        <td class="px-5 py-3 text-right font-mono tabular-nums">
                          <span class="font-semibold text-zinc-950">৳{{ lp.offerPriceBdt | number }}</span>
                          @if (lp.regularPriceBdt > lp.offerPriceBdt) {
                            <span class="ml-1 text-[11px] text-zinc-400 line-through">৳{{ lp.regularPriceBdt | number }}</span>
                          }
                        </td>
                        <td class="px-5 py-3 font-mono text-[11px] text-zinc-600">{{ lp.templateStyle }}</td>
                        <td class="px-5 py-3">
                          <button
                            type="button"
                            (click)="mkt.toggleLandingStatus(lp)"
                            class="font-mono text-[11px] font-semibold underline decoration-dotted"
                            [class]="lp.status === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'"
                          >
                            {{ lp.status }}
                          </button>
                        </td>
                        <td class="px-5 py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            (click)="copyShareUrl(lp)"
                            class="rounded border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-100"
                          >
                            Copy URL
                          </button>
                          <a
                            [href]="'/store/' + storeSlug() + '/lp/' + lp.slug"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-block rounded border border-zinc-200 px-2.5 py-1 font-medium text-zinc-900 hover:bg-zinc-100"
                          >
                            Preview
                          </a>
                          <button
                            type="button"
                            (click)="openLpModal(lp)"
                            class="rounded border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            (click)="removeLp(lp)"
                            class="rounded border border-red-200 px-2 py-1 font-medium text-red-600 hover:bg-red-50"
                          >
                            Delete
                          </button>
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

      <!-- TAB 2: OFFERS & COUPONS -->
      @if (activeTab() === 'offers') {
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 text-xs">
            <p class="text-zinc-600">
              {{ i18n.bi('Active promo codes work live inside Storefront Checkout and single-product Landing Pages.', 'সক্রিয় প্রোমো কোড সরাসরি স্টোর চেকআউট ও ল্যান্ডিং পেজে কাজ করবে।') }}
            </p>
            <button
              type="button"
              (click)="openOfferModal()"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">local_offer</mat-icon>
              <span>{{ i18n.bi('Add New Offer', 'নতুন অফার যোগ') }}</span>
            </button>
          </div>

          @if (mkt.offers().length === 0) {
            <div class="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-xs text-zinc-500">
              {{ i18n.bi('No promo codes or flash offers created yet. Add codes like EID10 or WELCOME100 to boost conversion.', 'এখনও কোনো অফার বা কুপন তৈরি করা হয়নি।') }}
            </div>
          } @else {
            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
              @for (o of mkt.offers(); track o.id) {
                <div class="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col justify-between space-y-4 hover:border-zinc-300 transition-colors">
                  <div class="space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <p class="text-sm font-bold text-zinc-950">{{ o.title }}</p>
                        <p class="mt-0.5 font-mono text-xs font-semibold text-zinc-800">CODE: {{ o.code }}</p>
                      </div>
                      <button
                        type="button"
                        (click)="mkt.toggleOfferActive(o)"
                        class="font-mono text-[11px] font-semibold"
                        [class]="o.active ? 'text-emerald-700' : 'text-zinc-400'"
                      >
                        {{ o.active ? 'ACTIVE' : 'PAUSED' }}
                      </button>
                    </div>
                    <p class="text-zinc-600">
                      Discount:
                      <strong class="font-mono text-zinc-950">
                        {{ o.discountType === 'PERCENT' ? o.discountValue + '%' : '৳' + o.discountValue }} OFF
                      </strong>
                      · Min order ৳{{ o.minOrderBdt | number }}
                    </p>
                    @if (o.bannerText) {
                      <p class="rounded-lg bg-zinc-50 p-2 text-[11px] text-zinc-600">{{ o.bannerText }}</p>
                    }
                  </div>
                  <div class="flex items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                    <button
                      type="button"
                      (click)="openOfferModal(o)"
                      class="rounded border border-zinc-200 px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      (click)="removeOffer(o)"
                      class="rounded border border-red-200 px-2.5 py-1 font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>

    <!-- LANDING PAGE CREATE / EDIT MODAL -->
    @if (lpModalOpen()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <button type="button" aria-label="Close modal" (click)="lpModalOpen.set(false)" class="fixed inset-0 bg-black/50"></button>
        <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
          <div class="flex items-center justify-between border-b border-zinc-100 pb-3">
            <h2 class="text-sm font-bold text-zinc-950">{{ editingLpId() ? 'Edit Landing Page' : 'Create Campaign Landing Page' }}</h2>
            <button type="button" (click)="lpModalOpen.set(false)" class="text-zinc-400 hover:text-zinc-900">
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <form [formGroup]="lpForm" (ngSubmit)="submitLp()" class="space-y-3">
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>Campaign Title</span>
                <input formControlName="title" placeholder="Eid Premium Panjabi Offer" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>URL Slug</span>
                <input formControlName="slug" placeholder="eid-panjabi-offer" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>Linked Catalog Product</span>
                <select formControlName="productId" (change)="onProductSelect($any($event.target).value)" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="">Choose product...</option>
                  @for (p of tenantAdmin.products(); track p.id) {
                    <option [value]="p.id">{{ p.name }} (৳{{ p.salePrice }})</option>
                  }
                </select>
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Layout Style</span>
                <select formControlName="templateStyle" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="SPOTLIGHT">Product Spotlight + Direct Checkout</option>
                  <option value="SPLIT_ORDER">Hero Split + Trust Strip</option>
                  <option value="LONG_FORM">Long-Form Video + Benefits Funnel</option>
                </select>
              </label>
            </div>

            <label class="block font-medium text-zinc-700">
              <span>Main Headline (BN or EN)</span>
              <input formControlName="headline" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>

            <label class="block font-medium text-zinc-700">
              <span>Subheadline / Hook</span>
              <textarea formControlName="subheadline" rows="2" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2"></textarea>
            </label>

            <div class="grid gap-3 sm:grid-cols-3">
              <label class="block font-medium text-zinc-700">
                <span>Offer Price (৳)</span>
                <input formControlName="offerPriceBdt" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Regular Price (৳)</span>
                <input formControlName="regularPriceBdt" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Top Badge Text</span>
                <input formControlName="badgeText" placeholder="LIMITED EID OFFER" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>Hero Image URL</span>
                <input formControlName="heroImageUrl" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>YouTube Video URL (Optional)</span>
                <input formControlName="youtubeUrl" placeholder="https://www.youtube.com/watch?v=..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
            </div>

            <label class="block font-medium text-zinc-700">
              <span>Key Benefits (One per line)</span>
              <textarea formControlName="benefitsText" rows="3" placeholder="100% Egyptian Combed Cotton&#10;Cash on Delivery Across Bangladesh&#10;7-Day Easy Size Exchange" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2"></textarea>
            </label>

            <div class="grid gap-3 sm:grid-cols-3">
              <label class="block font-medium text-zinc-700">
                <span>Order Box Title</span>
                <input formControlName="checkoutHeadline" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>CTA Button Label</span>
                <input formControlName="ctaText" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Publish Status</span>
                <select formControlName="status" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="DRAFT">DRAFT</option>
                </select>
              </label>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="lpModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">Cancel</button>
              <button type="submit" [disabled]="lpForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
                {{ saving() ? 'Saving...' : 'Save Landing Page' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- OFFER / COUPON MODAL -->
    @if (offerModalOpen()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <button type="button" aria-label="Close modal" (click)="offerModalOpen.set(false)" class="fixed inset-0 bg-black/50"></button>
        <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
          <h2 class="text-sm font-bold text-zinc-950">{{ editingOfferId() ? 'Edit Promo Offer' : 'Create Promo Offer / Coupon' }}</h2>
          <form [formGroup]="offerForm" (ngSubmit)="submitOffer()" class="space-y-3">
            <label class="block font-medium text-zinc-700">
              <span>Offer Title</span>
              <input formControlName="title" placeholder="Eid Flash 10% Off" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>
            <div class="grid grid-cols-2 gap-3">
              <label class="block font-medium text-zinc-700">
                <span>Promo Code</span>
                <input formControlName="code" placeholder="EID10" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono uppercase" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Discount Type</span>
                <select formControlName="discountType" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="PERCENT">Percentage (%)</option>
                  <option value="FLAT">Flat Amount (৳)</option>
                </select>
              </label>
            </div>
            <div class="grid grid-cols-3 gap-3">
              <label class="block font-medium text-zinc-700">
                <span>Value</span>
                <input formControlName="discountValue" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Min Order (৳)</span>
                <input formControlName="minOrderBdt" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Max Cap (৳)</span>
                <input formControlName="maxDiscountBdt" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
            </div>
            <label class="block font-medium text-zinc-700">
              <span>Storefront Banner Strip (Optional)</span>
              <input formControlName="bannerText" placeholder="Use code EID10 for 10% OFF orders above ৳1,000" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>
            <label class="flex items-center gap-2 pt-1">
              <input type="checkbox" formControlName="active" class="h-4 w-4 accent-zinc-950" />
              <span class="font-medium text-zinc-800">Offer Active on Storefront</span>
            </label>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="offerModalOpen.set(false)" class="rounded-lg border border-zinc-200 px-4 py-2 font-medium text-zinc-700">Cancel</button>
              <button type="submit" [disabled]="offerForm.invalid || saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                Save Offer
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class AdminLandingPagesPage implements OnInit {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly mkt = inject(TenantMarketingService);
  readonly i18n = inject(AdminI18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly activeTab = signal<MarketingTab>('landing-pages');
  readonly lpSearch = signal('');
  readonly lpStatusFilter = signal('ALL');
  readonly lpModalOpen = signal(false);
  readonly offerModalOpen = signal(false);
  readonly editingLpId = signal<string | null>(null);
  readonly editingOfferId = signal<string | null>(null);
  readonly saving = signal(false);

  readonly storeSlug = computed(() => this.saas.activeTenant()?.slug ?? '');

  readonly filteredLandingPages = computed(() => {
    const q = this.lpSearch().trim().toLowerCase();
    const st = this.lpStatusFilter();
    return this.mkt.landingPages().filter((p) => {
      if (st !== 'ALL' && p.status !== st) return false;
      if (!q) return true;
      return p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q);
    });
  });

  readonly lpForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    slug: ['', Validators.required],
    productId: ['', Validators.required],
    productName: [''],
    headline: ['', Validators.required],
    subheadline: [''],
    heroImageUrl: ['/src/assets/images/product_panjabi_navy_1795042507249.jpg'],
    offerPriceBdt: [1990, [Validators.required, Validators.min(0)]],
    regularPriceBdt: [2490, [Validators.required, Validators.min(0)]],
    badgeText: ['FLASH OFFER'],
    benefitsText: ['100% Authentic Quality Guaranteed\nCash on Delivery Across Bangladesh\nFast 24-48h Express Dispatch'],
    youtubeUrl: [''],
    checkoutHeadline: ['অর্ডার করতে নিচের ফর্মটি পূরণ করুন'],
    ctaText: ['অর্ডার কনফার্ম করুন'],
    templateStyle: ['SPOTLIGHT' as LandingPageRecord['templateStyle']],
    status: ['PUBLISHED' as LandingPageRecord['status']],
  });

  readonly offerForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    code: ['', [Validators.required, Validators.minLength(2)]],
    discountType: ['PERCENT' as 'PERCENT' | 'FLAT'],
    discountValue: [10, [Validators.required, Validators.min(1)]],
    minOrderBdt: [500, [Validators.required, Validators.min(0)]],
    maxDiscountBdt: [500, [Validators.min(0)]],
    bannerText: [''],
    active: [true],
  });

  ngOnInit(): void {
    const tab = this.route.snapshot.data['tab'] as MarketingTab | undefined;
    if (tab) this.activeTab.set(tab);
  }

  onProductSelect(productId: string): void {
    const prod = this.tenantAdmin.products().find((p) => p.id === productId);
    if (!prod) return;
    this.lpForm.patchValue({
      productName: prod.name,
      offerPriceBdt: prod.salePrice,
      regularPriceBdt: prod.regularPrice,
      heroImageUrl: prod.desktopImage || '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
      headline: this.lpForm.getRawValue().headline || prod.name,
    });
  }

  openLpModal(lp?: LandingPageRecord): void {
    if (lp) {
      this.editingLpId.set(lp.id);
      this.lpForm.patchValue({
        title: lp.title,
        slug: lp.slug,
        productId: lp.productId,
        productName: lp.productName ?? '',
        headline: lp.headline,
        subheadline: lp.subheadline ?? '',
        heroImageUrl: lp.heroImageUrl ?? '',
        offerPriceBdt: lp.offerPriceBdt,
        regularPriceBdt: lp.regularPriceBdt,
        badgeText: lp.badgeText ?? '',
        benefitsText: (lp.benefits ?? []).join('\n'),
        youtubeUrl: lp.youtubeUrl ?? '',
        checkoutHeadline: lp.checkoutHeadline ?? 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন',
        ctaText: lp.ctaText ?? 'অর্ডার কনফার্ম করুন',
        templateStyle: lp.templateStyle,
        status: lp.status,
      });
    } else {
      this.editingLpId.set(null);
      const firstProd = this.tenantAdmin.products()[0];
      this.lpForm.reset({
        title: '',
        slug: '',
        productId: firstProd?.id ?? '',
        productName: firstProd?.name ?? '',
        headline: firstProd?.name ?? '',
        subheadline: '',
        heroImageUrl: firstProd?.desktopImage || '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        offerPriceBdt: firstProd?.salePrice ?? 1990,
        regularPriceBdt: firstProd?.regularPrice ?? 2490,
        badgeText: 'SPECIAL OFFER',
        benefitsText: '100% Authentic Quality Guaranteed\nCash on Delivery Across Bangladesh\nFast 24-48h Express Dispatch',
        youtubeUrl: '',
        checkoutHeadline: 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন',
        ctaText: 'অর্ডার কনফার্ম করুন',
        templateStyle: 'SPOTLIGHT',
        status: 'PUBLISHED',
      });
    }
    this.lpModalOpen.set(true);
  }

  async submitLp(): Promise<void> {
    if (this.lpForm.invalid) return;
    this.saving.set(true);
    try {
      const v = this.lpForm.getRawValue();
      const prod = this.tenantAdmin.products().find((p) => p.id === v.productId);
      await this.mkt.saveLandingPage({
        id: this.editingLpId() ?? undefined,
        title: v.title,
        slug: v.slug,
        headline: v.headline,
        subheadline: v.subheadline,
        heroImageUrl: v.heroImageUrl,
        productId: v.productId,
        productName: prod?.name || v.productName,
        offerPriceBdt: Number(v.offerPriceBdt),
        regularPriceBdt: Number(v.regularPriceBdt),
        badgeText: v.badgeText,
        benefits: v.benefitsText.split('\n'),
        youtubeUrl: v.youtubeUrl,
        checkoutHeadline: v.checkoutHeadline,
        ctaText: v.ctaText,
        templateStyle: v.templateStyle,
        status: v.status,
      });
      this.toast.show('Landing page saved', v.title, 'success');
      this.lpModalOpen.set(false);
    } catch (err) {
      this.toast.show('Save failed', err instanceof Error ? err.message : 'Unable to save landing page', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async copyShareUrl(lp: LandingPageRecord): Promise<void> {
    const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/store/${this.storeSlug()}/lp/${lp.slug}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      this.toast.show('URL copied', url, 'success');
    }
  }

  async removeLp(lp: LandingPageRecord): Promise<void> {
    await this.mkt.deleteLandingPage(lp);
    this.toast.show('Landing page deleted', lp.title, 'warning');
  }

  openOfferModal(o?: StoreOffer): void {
    if (o) {
      this.editingOfferId.set(o.id);
      this.offerForm.patchValue({
        title: o.title,
        code: o.code,
        discountType: o.discountType,
        discountValue: o.discountValue,
        minOrderBdt: o.minOrderBdt,
        maxDiscountBdt: o.maxDiscountBdt ?? 0,
        bannerText: o.bannerText ?? '',
        active: o.active,
      });
    } else {
      this.editingOfferId.set(null);
      this.offerForm.reset({
        title: '',
        code: '',
        discountType: 'PERCENT',
        discountValue: 10,
        minOrderBdt: 500,
        maxDiscountBdt: 500,
        bannerText: '',
        active: true,
      });
    }
    this.offerModalOpen.set(true);
  }

  async submitOffer(): Promise<void> {
    if (this.offerForm.invalid) return;
    this.saving.set(true);
    try {
      await this.mkt.saveOffer({
        id: this.editingOfferId() ?? undefined,
        ...this.offerForm.getRawValue(),
      });
      this.toast.show('Offer saved', this.offerForm.getRawValue().code.toUpperCase(), 'success');
      this.offerModalOpen.set(false);
    } catch (err) {
      this.toast.show('Offer error', err instanceof Error ? err.message : 'Failed to save offer', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async removeOffer(o: StoreOffer): Promise<void> {
    await this.mkt.deleteOffer(o);
    this.toast.show('Offer deleted', o.code, 'warning');
  }
}
