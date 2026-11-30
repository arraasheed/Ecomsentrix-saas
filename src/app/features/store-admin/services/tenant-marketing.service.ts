import { Injectable, effect, inject, signal } from '@angular/core';
import { QueryConstraint, Unsubscribe, where } from 'firebase/firestore';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import {
  CampaignStatus,
  LandingPageRecord,
  StoreOffer,
  Tenant,
  VisitorCampaign,
  VisitorCampaignContent,
  VisitorCampaignTargeting,
  sanitizeCampaignButtonTarget,
  sanitizeCampaignImageUrl,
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
  readonly campaigns = signal<VisitorCampaign[]>([]);

  private unsubs: Unsubscribe[] = [];
  private boundTenantId: string | null = null;

  constructor() {
    effect(() => {
      const tenant = this.saas.activeTenant();
      const ready = this.fb.authReady();
      const user = this.fb.currentUser();

      if (!ready) return;
      if (!tenant || !user || !user.emailVerified) {
        this.clearListeners();
        return;
      }
      if (!this.fb.isFirebaseNativeAuth() || tenant.storageSource === 'SERVER') {
        if (this.boundTenantId !== tenant.id) {
          this.clearListeners();
          this.boundTenantId = tenant.id;
          void this.loadServerCampaigns(tenant.id);
        }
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
    this.campaigns.set([]);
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
      this.fb.subscribeCollection<VisitorCampaign>(
        `tenants/${tenant.id}/campaigns`,
        scopeConstraints,
        (items) => this.campaigns.set(items),
      ),
    );
  }

  private async loadServerCampaigns(tenantId: string): Promise<void> {
    const token = this.fb.authBearerToken();
    if (!token) return;
    try {
      const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenantId)}/campaigns`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { campaigns?: VisitorCampaign[] };
      this.campaigns.set(data.campaigns ?? []);
    } catch {
      // Ignore transient network errors
    }
  }

  resolveEffectiveCampaignStatus(c: VisitorCampaign, nowMs = Date.now()): CampaignStatus {
    if (c.status === 'draft' || c.status === 'paused' || c.status === 'expired') {
      return c.status;
    }
    const startsAtMs = c.targeting.startsAt ? Date.parse(c.targeting.startsAt) : NaN;
    const endsAtMs = c.targeting.endsAt ? Date.parse(c.targeting.endsAt) : NaN;
    if (!Number.isNaN(endsAtMs) && nowMs > endsAtMs) {
      return 'expired';
    }
    if (!Number.isNaN(startsAtMs) && nowMs < startsAtMs) {
      return 'scheduled';
    }
    if (c.status === 'scheduled' && (Number.isNaN(startsAtMs) || nowMs >= startsAtMs)) {
      return 'active';
    }
    return c.status;
  }

  async saveCampaign(input: {
    id?: string;
    name: string;
    status: CampaignStatus;
    format: VisitorCampaign['format'];
    content: VisitorCampaignContent;
    targeting: VisitorCampaignTargeting;
  }): Promise<VisitorCampaign> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('Select a store first.');

    const cleanName = input.name.trim().slice(0, 120) || 'Untitled campaign';
    const cleanImg = sanitizeCampaignImageUrl(input.content.imageUrl);
    const cleanTarget = sanitizeCampaignButtonTarget(input.content.buttonTarget);
    const cleanCoupon = (input.content.couponCode ?? '').trim().toUpperCase().slice(0, 32);
    const cleanButtonText = (input.content.buttonText ?? '').trim().slice(0, 48);
    const cleanButtonColor = (input.content.buttonColor ?? '').trim().slice(0, 24);
    const cleanPattern = (input.targeting.customPagePattern ?? '').trim().slice(0, 120);

    const content: VisitorCampaignContent = {
      bannerShape: input.content.bannerShape,
      ...(cleanImg ? { imageUrl: cleanImg } : {}),
      headline: input.content.headline.slice(0, 80),
      headlineAlign: input.content.headlineAlign,
      message: input.content.message.slice(0, 200),
      messageAlign: input.content.messageAlign,
      textAlign: input.content.textAlign,
      widthPx: Math.min(720, Math.max(240, Math.round(Number(input.content.widthPx) || 360))),
      showCoupon: Boolean(input.content.showCoupon),
      ...(cleanCoupon ? { couponCode: cleanCoupon } : {}),
      couponAlign: input.content.couponAlign,
      showButton: Boolean(input.content.showButton),
      ...(cleanButtonText ? { buttonText: cleanButtonText } : {}),
      buttonTarget: cleanTarget,
      ...(cleanButtonColor ? { buttonColor: cleanButtonColor } : {}),
      buttonStyle: input.content.buttonStyle,
      buttonAlign: input.content.buttonAlign,
    };

    const targeting: VisitorCampaignTargeting = {
      showTrigger: input.targeting.showTrigger,
      waitSeconds: Math.min(300, Math.max(0, Number(input.targeting.waitSeconds) || 0)),
      wherePages: input.targeting.wherePages,
      ...(cleanPattern ? { customPagePattern: cleanPattern } : {}),
      whoAudience: input.targeting.whoAudience,
      showAgain: input.targeting.showAgain,
      stayAwayAfterCloseDays: Math.min(
        365,
        Math.max(0, Math.floor(Number(input.targeting.stayAwayAfterCloseDays) || 0)),
      ),
      ...(input.targeting.startsAt?.trim() ? { startsAt: input.targeting.startsAt.trim().slice(0, 40) } : {}),
      ...(input.targeting.endsAt?.trim() ? { endsAt: input.targeting.endsAt.trim().slice(0, 40) } : {}),
    };

    let resolvedStatus = input.status;
    if (resolvedStatus === 'active' && targeting.startsAt) {
      const startMs = Date.parse(targeting.startsAt);
      if (!Number.isNaN(startMs) && startMs > Date.now()) {
        resolvedStatus = 'scheduled';
      }
    }

    const id = input.id || `cmp_${Date.now().toString(36)}`;
    const existing = input.id ? this.campaigns().find((c) => c.id === input.id) : undefined;

    const record: VisitorCampaign = {
      id,
      tenantId: tenant.id,
      ownerUid: tenant.ownerUid,
      staffUids: tenant.staffUids ?? [tenant.ownerUid],
      name: cleanName,
      status: resolvedStatus,
      format: input.format,
      content,
      targeting,
      shownCount: existing?.shownCount ?? 0,
      clickedCount: existing?.clickedCount ?? 0,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (!this.fb.isFirebaseNativeAuth() || tenant.storageSource === 'SERVER') {
      const token = this.fb.authBearerToken();
      if (token) {
        const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenant.id)}/campaigns`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ campaign: record }),
        });
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Failed to save campaign.');
        }
        const data = (await resp.json()) as { campaign?: VisitorCampaign };
        const saved = data.campaign ?? record;
        this.campaigns.update((list) =>
          list.some((c) => c.id === saved.id)
            ? list.map((c) => (c.id === saved.id ? saved : c))
            : [saved, ...list],
        );
        return saved;
      }
      this.campaigns.update((list) =>
        list.some((c) => c.id === record.id)
          ? list.map((c) => (c.id === record.id ? record : c))
          : [record, ...list],
      );
      return record;
    }

    if (input.id) {
      await this.fb.updateDocData(`tenants/${tenant.id}/campaigns`, input.id, {
        name: cleanName,
        status: resolvedStatus,
        format: input.format,
        content,
        targeting,
        staffUids: tenant.staffUids ?? [tenant.ownerUid],
        updatedAt: this.fb.serverTime(),
      });
      return record;
    }

    await this.fb.setDocData(
      `tenants/${tenant.id}/campaigns`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids ?? [tenant.ownerUid],
        name: cleanName,
        status: resolvedStatus,
        format: input.format,
        content,
        targeting,
        shownCount: 0,
        clickedCount: 0,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    return record;
  }

  async toggleCampaignActive(c: VisitorCampaign): Promise<void> {
    const effective = this.resolveEffectiveCampaignStatus(c);
    const nextStatus: CampaignStatus = effective === 'active' || effective === 'scheduled' ? 'paused' : 'active';
    const tenant = this.saas.activeTenant();
    if (!this.fb.isFirebaseNativeAuth() || tenant?.storageSource === 'SERVER') {
      await this.saveCampaign({
        id: c.id,
        name: c.name,
        status: nextStatus,
        format: c.format,
        content: c.content,
        targeting: c.targeting,
      });
      return;
    }
    await this.fb.updateDocData(`tenants/${c.tenantId}/campaigns`, c.id, {
      status: nextStatus,
      updatedAt: this.fb.serverTime(),
    });
  }

  async duplicateCampaign(c: VisitorCampaign): Promise<VisitorCampaign> {
    return this.saveCampaign({
      name: `${c.name.slice(0, 108)} (Copy)`,
      status: 'draft',
      format: c.format,
      content: c.content,
      targeting: c.targeting,
    });
  }

  async deleteCampaign(c: VisitorCampaign): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!this.fb.isFirebaseNativeAuth() || tenant?.storageSource === 'SERVER') {
      const token = this.fb.authBearerToken();
      if (token) {
        await fetch(
          `/api/v1/merchant/stores/${encodeURIComponent(c.tenantId)}/campaigns/${encodeURIComponent(c.id)}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
        );
      }
      this.campaigns.update((list) => list.filter((item) => item.id !== c.id));
      return;
    }
    await this.fb.deleteDocData(`tenants/${c.tenantId}/campaigns`, c.id);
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
