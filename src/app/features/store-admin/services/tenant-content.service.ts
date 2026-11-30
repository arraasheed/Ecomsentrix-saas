import { Injectable, effect, inject, signal } from '@angular/core';
import { QueryConstraint, Unsubscribe, where } from 'firebase/firestore';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import {
  FraudBlockRule,
  FraudBlockType,
  ProductReview,
  StoreBlogPost,
  StoreMediaAsset,
  Tenant,
  TenantPolicyPages,
  computeFraudTokenHash,
  normalizeFraudBlockValue,
  sanitizeId,
} from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { TenantAdminService } from './tenant-admin.service';

@Injectable({
  providedIn: 'root',
})
export class TenantContentService {
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);
  private readonly tenantAdmin = inject(TenantAdminService);

  readonly blogs = signal<StoreBlogPost[]>([]);
  readonly mediaAssets = signal<StoreMediaAsset[]>([]);
  readonly reviews = signal<ProductReview[]>([]);
  readonly fraudBlocks = signal<FraudBlockRule[]>([]);
  readonly loading = signal<boolean>(false);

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
    this.blogs.set([]);
    this.mediaAssets.set([]);
    this.reviews.set([]);
    this.fraudBlocks.set([]);
  }

  private bindStreams(tenant: Tenant): void {
    this.clearListeners();
    this.boundTenantId = tenant.id;
    this.loading.set(true);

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
      this.fb.subscribeCollection<StoreBlogPost>(
        `tenants/${tenant.id}/blogs`,
        scopeConstraints,
        (items) => {
          this.blogs.set(items);
          this.loading.set(false);
        },
        () => this.loading.set(false),
      ),
      this.fb.subscribeCollection<StoreMediaAsset>(
        `tenants/${tenant.id}/mediaAssets`,
        scopeConstraints,
        (items) => this.mediaAssets.set(items),
      ),
      this.fb.subscribeCollection<ProductReview>(
        `tenants/${tenant.id}/reviews`,
        scopeConstraints,
        (items) => this.reviews.set(items),
      ),
      this.fb.subscribeCollection<FraudBlockRule>(
        `tenants/${tenant.id}/fraudBlocks`,
        scopeConstraints,
        (items) => this.fraudBlocks.set(items),
      ),
    );
  }

  async saveBlog(input: {
    id?: string;
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    coverImageUrl: string;
    category: string;
    status: StoreBlogPost['status'];
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('Select a store first.');

    const cleanSlug = sanitizeId(input.slug || input.title);
    if (cleanSlug.length < 2) throw new Error('Blog URL slug must be at least 2 characters.');

    if (input.id) {
      await this.fb.updateDocData(`tenants/${tenant.id}/blogs`, input.id, {
        title: input.title.trim().slice(0, 180),
        slug: cleanSlug,
        excerpt: input.excerpt.trim().slice(0, 400),
        content: input.content.trim().slice(0, 12000),
        coverImageUrl: input.coverImageUrl.trim().slice(0, 400),
        category: input.category.trim().slice(0, 64),
        status: input.status,
        updatedAt: this.fb.serverTime(),
      });
      return;
    }

    const id = `blog_${cleanSlug}_${Date.now().toString().slice(-4)}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/blogs`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids ?? [tenant.ownerUid],
        title: input.title.trim().slice(0, 180),
        slug: cleanSlug,
        excerpt: input.excerpt.trim().slice(0, 400),
        content: input.content.trim().slice(0, 12000),
        coverImageUrl: input.coverImageUrl.trim().slice(0, 400),
        category: input.category.trim().slice(0, 64),
        status: input.status,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
  }

  async toggleBlogStatus(post: StoreBlogPost): Promise<void> {
    const nextStatus = post.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    await this.fb.updateDocData(`tenants/${post.tenantId}/blogs`, post.id, {
      status: nextStatus,
      updatedAt: this.fb.serverTime(),
    });
  }

  async deleteBlog(post: StoreBlogPost): Promise<void> {
    await this.fb.deleteDocData(`tenants/${post.tenantId}/blogs`, post.id);
  }

  async addMediaAsset(input: {
    title: string;
    url: string;
    folder: StoreMediaAsset['folder'];
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('Select a store first.');

    const cleanUrl = input.url.trim().slice(0, 500);
    if (!cleanUrl) throw new Error('Media URL is required.');

    const id = `med_${sanitizeId(input.title) || 'asset'}_${Date.now().toString().slice(-4)}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/mediaAssets`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids ?? [tenant.ownerUid],
        title: (input.title.trim() || 'Store Asset').slice(0, 120),
        url: cleanUrl,
        folder: input.folder,
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
  }

  async deleteMediaAsset(asset: StoreMediaAsset): Promise<void> {
    await this.fb.deleteDocData(`tenants/${asset.tenantId}/mediaAssets`, asset.id);
  }

  async savePolicyPages(pages: TenantPolicyPages): Promise<void> {
    await this.tenantAdmin.updateTenantSettings({
      policyPages: {
        aboutUs: (pages.aboutUs || '').trim().slice(0, 12000),
        returnPolicy: (pages.returnPolicy || '').trim().slice(0, 12000),
        termsConditions: (pages.termsConditions || '').trim().slice(0, 12000),
        privacyPolicy: (pages.privacyPolicy || '').trim().slice(0, 12000),
      },
    });
  }

  // =========================================================================
  // PHASE 6.2: CUSTOMER PRODUCT REVIEWS MODERATION
  // =========================================================================

  async moderateReview(
    review: ProductReview,
    status: ProductReview['status'],
    merchantReply?: string,
  ): Promise<void> {
    const cleanReply = (merchantReply ?? review.merchantReply ?? '').trim().slice(0, 500);
    await this.fb.updateDocData(`tenants/${review.tenantId}/reviews`, review.id, {
      status,
      merchantReply: cleanReply,
      updatedAt: this.fb.serverTime(),
    });
  }

  async deleteReview(review: ProductReview): Promise<void> {
    await this.fb.deleteDocData(`tenants/${review.tenantId}/reviews`, review.id);
  }

  // =========================================================================
  // PHASE 6.3: FRAUD IP, PHONE & DEVICE BLOCKER + ORDER SHIELD
  // =========================================================================

  async addFraudBlock(input: {
    blockType: FraudBlockType;
    value: string;
    reason: string;
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('Select a store first.');

    const norm = normalizeFraudBlockValue(input.blockType, input.value);
    if (norm.length < 3) {
      throw new Error('Enter a valid phone number, IP address, or device token.');
    }

    const valueHash = computeFraudTokenHash(input.blockType, norm);
    const existing = this.fraudBlocks().find((r) => r.valueHash === valueHash);
    if (existing) {
      if (!existing.active) {
        await this.fb.updateDocData(`tenants/${tenant.id}/fraudBlocks`, existing.id, {
          active: true,
          reason: (input.reason.trim() || existing.reason).slice(0, 240),
          updatedAt: this.fb.serverTime(),
        });
        await this.syncHashesArray(
          this.fraudBlocks().map((r) => (r.id === existing.id ? { ...r, active: true } : r)),
        );
      }
      return;
    }

    const id = `blk_${input.blockType.toLowerCase()}_${Date.now().toString().slice(-6)}`;
    const newRule: FraudBlockRule = {
      id,
      tenantId: tenant.id,
      ownerUid: tenant.ownerUid,
      staffUids: tenant.staffUids ?? [tenant.ownerUid],
      blockType: input.blockType,
      value: norm.slice(0, 160),
      valueHash,
      reason: (input.reason.trim() || 'Blocked by Store Admin Fraud Shield').slice(0, 240),
      hitCount: 0,
      active: true,
      createdByUid: this.fb.currentUser()?.uid ?? tenant.ownerUid,
    };

    await this.fb.setDocData(
      `tenants/${tenant.id}/fraudBlocks`,
      id,
      {
        ...newRule,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    await this.syncHashesArray([...this.fraudBlocks(), newRule]);
  }

  async toggleFraudBlock(rule: FraudBlockRule): Promise<void> {
    const nextActive = !rule.active;
    await this.fb.updateDocData(`tenants/${rule.tenantId}/fraudBlocks`, rule.id, {
      active: nextActive,
      updatedAt: this.fb.serverTime(),
    });
    await this.syncHashesArray(
      this.fraudBlocks().map((r) => (r.id === rule.id ? { ...r, active: nextActive } : r)),
    );
  }

  async deleteFraudBlock(rule: FraudBlockRule): Promise<void> {
    await this.fb.deleteDocData(`tenants/${rule.tenantId}/fraudBlocks`, rule.id);
    await this.syncHashesArray(this.fraudBlocks().filter((r) => r.id !== rule.id));
  }

  async saveFraudShieldRules(rules: {
    enabled: boolean;
    autoCheckOnCheckout: boolean;
    minSafeSuccessRate: number;
    blockHighRiskCod: boolean;
    autoHoldBelowRate: number;
    duplicateCooldownMinutes: number;
    fraudBlockPopupMessage?: string;
    fraudBlockWhatsappNumber?: string;
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('Select a store first.');

    const activeHashes = Array.from(
      new Set(this.fraudBlocks().filter((r) => r.active).map((r) => r.valueHash)),
    ).slice(0, 100);
    const prev = tenant.fraudPublicConfig;
    const msg =
      rules.fraudBlockPopupMessage !== undefined
        ? rules.fraudBlockPopupMessage.trim().slice(0, 500)
        : prev?.fraudBlockPopupMessage;
    const waNum =
      rules.fraudBlockWhatsappNumber !== undefined
        ? rules.fraudBlockWhatsappNumber.trim().slice(0, 30)
        : prev?.fraudBlockWhatsappNumber;

    await this.tenantAdmin.updateTenantSettings({
      fraudPublicConfig: {
        enabled: rules.enabled,
        autoCheckOnCheckout: rules.autoCheckOnCheckout,
        minSafeSuccessRate: Math.max(10, Math.min(100, Number(rules.minSafeSuccessRate) || 65)),
        blockHighRiskCod: rules.blockHighRiskCod,
        autoHoldBelowRate: Math.max(0, Math.min(95, Number(rules.autoHoldBelowRate) || 45)),
        duplicateCooldownMinutes: Math.max(0, Math.min(1440, Number(rules.duplicateCooldownMinutes) || 15)),
        blockedHashes: activeHashes,
        ...(msg ? { fraudBlockPopupMessage: msg } : {}),
        ...(waNum ? { fraudBlockWhatsappNumber: waNum } : {}),
      },
    });
  }

  private async syncHashesArray(list: FraudBlockRule[]): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) return;
    const prev = tenant.fraudPublicConfig;
    const activeHashes = Array.from(
      new Set(list.filter((r) => r.active).map((r) => r.valueHash)),
    ).slice(0, 100);

    await this.tenantAdmin.updateTenantSettings({
      fraudPublicConfig: {
        enabled: prev?.enabled ?? true,
        autoCheckOnCheckout: prev?.autoCheckOnCheckout ?? true,
        minSafeSuccessRate: prev?.minSafeSuccessRate ?? 65,
        blockHighRiskCod: prev?.blockHighRiskCod ?? false,
        autoHoldBelowRate: prev?.autoHoldBelowRate ?? 45,
        duplicateCooldownMinutes: prev?.duplicateCooldownMinutes ?? 15,
        blockedHashes: activeHashes,
        ...(prev?.fraudBlockPopupMessage ? { fraudBlockPopupMessage: prev.fraudBlockPopupMessage } : {}),
        ...(prev?.fraudBlockWhatsappNumber ? { fraudBlockWhatsappNumber: prev.fraudBlockWhatsappNumber } : {}),
      },
    });
  }
}

