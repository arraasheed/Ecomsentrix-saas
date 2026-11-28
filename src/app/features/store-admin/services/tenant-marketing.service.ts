import { Injectable, effect, inject, signal } from '@angular/core';
import { QueryConstraint, Unsubscribe, where } from 'firebase/firestore';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import {
  LandingPageRecord,
  StoreOffer,
  Tenant,
  sanitizeId,
} from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';

@Injectable({
  providedIn: 'root',
})
export class TenantMarketingService {
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);

  readonly landingPages = signal<LandingPageRecord[]>([]);
  readonly offers = signal<StoreOffer[]>([]);

  private unsubs: Unsubscribe[] = [];
  private boundTenantId: string | null = null;

  constructor() {
    effect(() => {
      const tenant = this.saas.activeTenant();
      const ready = this.fb.authReady();
      const user = this.fb.currentUser();

      if (!ready) return;
      if (!tenant || !user || !user.emailVerified || !this.fb.isFirebaseNativeAuth()) {
        this.clearListeners();
        return;
      }
      if (this.boundTenantId !== tenant.id) {
        this.bindStreams(tenant);
      }
    });
  }

  private clearListeners(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.boundTenantId = null;
    this.landingPages.set([]);
    this.offers.set([]);
  }

  private bindStreams(tenant: Tenant): void {
    this.clearListeners();
    this.boundTenantId = tenant.id;

    const user = this.fb.currentUser();
    const isOwner = !!user && tenant.ownerUid === user.uid;
    const isSuper = this.fb.isSuperAdmin();

    const scopeConstraints: QueryConstraint[] =
      isSuper && !isOwner
        ? []
        : isOwner
          ? [where('ownerUid', '==', tenant.ownerUid)]
          : [where('staffUids', 'array-contains', user?.uid ?? '__none__')];

    this.unsubs.push(
      this.fb.subscribeCollection<LandingPageRecord>(
        `tenants/${tenant.id}/landingPages`,
        scopeConstraints,
        (items) => this.landingPages.set(items),
      ),
      this.fb.subscribeCollection<StoreOffer>(
        `tenants/${tenant.id}/offers`,
        scopeConstraints,
        (items) => this.offers.set(items),
      ),
    );
  }

  async saveLandingPage(input: {
    id?: string;
    title: string;
    slug: string;
    headline: string;
    subheadline: string;
    heroImageUrl: string;
    productId: string;
    productName: string;
    offerPriceBdt: number;
    regularPriceBdt: number;
    badgeText: string;
    benefits: string[];
    youtubeUrl: string;
    checkoutHeadline: string;
    ctaText: string;
    templateStyle: LandingPageRecord['templateStyle'];
    status: LandingPageRecord['status'];
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('Select a store first.');

    const cleanSlug = sanitizeId(input.slug || input.title);
    if (cleanSlug.length < 2) throw new Error('Landing page URL slug must be at least 2 characters.');

    const cleanBenefits = input.benefits.map((b) => b.trim()).filter(Boolean).slice(0, 12);

    if (input.id) {
      await this.fb.updateDocData(`tenants/${tenant.id}/landingPages`, input.id, {
        title: input.title.trim().slice(0, 120),
        slug: cleanSlug,
        headline: input.headline.trim().slice(0, 180),
        subheadline: input.subheadline.trim().slice(0, 400),
        heroImageUrl: input.heroImageUrl.trim().slice(0, 400),
        productId: input.productId,
        productName: input.productName.slice(0, 140),
        offerPriceBdt: Math.max(0, Number(input.offerPriceBdt)),
        regularPriceBdt: Math.max(0, Number(input.regularPriceBdt)),
        badgeText: input.badgeText.trim().slice(0, 60),
        benefits: cleanBenefits,
        youtubeUrl: input.youtubeUrl.trim().slice(0, 300),
        checkoutHeadline: input.checkoutHeadline.trim().slice(0, 140),
        ctaText: input.ctaText.trim().slice(0, 60),
        templateStyle: input.templateStyle,
        status: input.status,
        updatedAt: this.fb.serverTime(),
      });
      return;
    }

    const id = `lp_${cleanSlug}_${Date.now().toString().slice(-4)}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/landingPages`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids ?? [tenant.ownerUid],
        title: input.title.trim().slice(0, 120),
        slug: cleanSlug,
        headline: input.headline.trim().slice(0, 180),
        subheadline: input.subheadline.trim().slice(0, 400),
        heroImageUrl: input.heroImageUrl.trim().slice(0, 400),
        productId: input.productId,
        productName: input.productName.slice(0, 140),
        offerPriceBdt: Math.max(0, Number(input.offerPriceBdt)),
        regularPriceBdt: Math.max(0, Number(input.regularPriceBdt)),
        badgeText: input.badgeText.trim().slice(0, 60),
        benefits: cleanBenefits,
        youtubeUrl: input.youtubeUrl.trim().slice(0, 300),
        checkoutHeadline: input.checkoutHeadline.trim().slice(0, 140),
        ctaText: input.ctaText.trim().slice(0, 60),
        templateStyle: input.templateStyle,
        status: input.status,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
  }

  async toggleLandingStatus(page: LandingPageRecord): Promise<void> {
    const nextStatus = page.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    await this.fb.updateDocData(`tenants/${page.tenantId}/landingPages`, page.id, {
      status: nextStatus,
      updatedAt: this.fb.serverTime(),
    });
  }

  async deleteLandingPage(page: LandingPageRecord): Promise<void> {
    await this.fb.deleteDocData(`tenants/${page.tenantId}/landingPages`, page.id);
  }

  async saveOffer(input: {
    id?: string;
    title: string;
    code: string;
    discountType: 'PERCENT' | 'FLAT';
    discountValue: number;
    minOrderBdt: number;
    maxDiscountBdt: number;
    bannerText: string;
    active: boolean;
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('Select a store first.');

    const cleanCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    if (cleanCode.length < 2) throw new Error('Promo code must be at least 2 characters.');

    if (input.id) {
      await this.fb.updateDocData(`tenants/${tenant.id}/offers`, input.id, {
        title: input.title.trim().slice(0, 100),
        code: cleanCode,
        discountType: input.discountType,
        discountValue: Math.max(1, Number(input.discountValue)),
        minOrderBdt: Math.max(0, Number(input.minOrderBdt)),
        maxDiscountBdt: Math.max(0, Number(input.maxDiscountBdt)),
        bannerText: input.bannerText.trim().slice(0, 180),
        active: input.active,
        updatedAt: this.fb.serverTime(),
      });
      return;
    }

    const id = `off_${sanitizeId(cleanCode)}_${Date.now().toString().slice(-4)}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/offers`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids ?? [tenant.ownerUid],
        title: input.title.trim().slice(0, 100),
        code: cleanCode,
        discountType: input.discountType,
        discountValue: Math.max(1, Number(input.discountValue)),
        minOrderBdt: Math.max(0, Number(input.minOrderBdt)),
        maxDiscountBdt: Math.max(0, Number(input.maxDiscountBdt)),
        bannerText: input.bannerText.trim().slice(0, 180),
        active: input.active,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
  }

  async toggleOfferActive(offer: StoreOffer): Promise<void> {
    await this.fb.updateDocData(`tenants/${offer.tenantId}/offers`, offer.id, {
      active: !offer.active,
      updatedAt: this.fb.serverTime(),
    });
  }

  async deleteOffer(offer: StoreOffer): Promise<void> {
    await this.fb.deleteDocData(`tenants/${offer.tenantId}/offers`, offer.id);
  }
}
