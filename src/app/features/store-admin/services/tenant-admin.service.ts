import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { QueryConstraint, Unsubscribe, where } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import {
  FraudCheckResult,
  IncompleteOrder,
  OrderStatus,
  PixelIsolateEvent,
  StockMovement,
  StoreCategory,
  StoreCustomer,
  StoreOrder,
  StoreProduct,
  StoreThemeConfig,
  Tenant,
  TenantMember,
  TenantNotification,
  TenantRole,
  TenantSecrets,
  normalizeBdPhone,
  sanitizeId,
} from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';

@Injectable({
  providedIn: 'root',
})
export class TenantAdminService {
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  readonly orders = signal<StoreOrder[]>([]);
  readonly incompleteOrders = signal<IncompleteOrder[]>([]);
  readonly products = signal<StoreProduct[]>([]);
  readonly categories = signal<StoreCategory[]>([]);
  readonly customers = signal<StoreCustomer[]>([]);
  readonly pixelEvents = signal<PixelIsolateEvent[]>([]);
  readonly stockMovements = signal<StockMovement[]>([]);
  readonly notifications = signal<TenantNotification[]>([]);
  readonly members = signal<TenantMember[]>([]);
  readonly secrets = signal<TenantSecrets | null>(null);
  readonly loading = signal<boolean>(false);

  readonly unreadOrderCount = computed(
    () => this.orders().filter((o) => !o.isRead).length,
  );
  readonly unreadNotificationCount = computed(
    () => this.notifications().filter((n) => !n.isRead).length,
  );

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

      if (this.boundTenantId !== tenant.id) {
        this.bindTenantStreams(tenant);
      }
    });
  }

  private clearListeners(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.boundTenantId = null;
    this.orders.set([]);
    this.incompleteOrders.set([]);
    this.products.set([]);
    this.categories.set([]);
    this.customers.set([]);
    this.pixelEvents.set([]);
    this.stockMovements.set([]);
    this.notifications.set([]);
    this.members.set([]);
    this.secrets.set(null);
  }

  private bindTenantStreams(tenant: Tenant): void {
    this.clearListeners();
    this.boundTenantId = tenant.id;
    this.loading.set(true);
    const tid = tenant.id;
    const user = this.fb.currentUser();
    const isOwner = !!user && tenant.ownerUid === user.uid;
    const isSuper = this.fb.isSuperAdmin();

    // Match firestore.rules allow list: isStaffListed(resource.data) || isBootstrappedAdmin()
    const scopeConstraints: QueryConstraint[] = isSuper && !isOwner
      ? []
      : isOwner
        ? [where('ownerUid', '==', tenant.ownerUid)]
        : [where('staffUids', 'array-contains', user?.uid ?? '__none__')];

    this.unsubs.push(
      this.fb.subscribeCollection<StoreOrder>(
        `tenants/${tid}/orders`,
        scopeConstraints,
        (items) => {
          this.orders.set(items);
          this.loading.set(false);
        },
        () => this.loading.set(false),
      ),
      this.fb.subscribeCollection<IncompleteOrder>(
        `tenants/${tid}/incompleteOrders`,
        scopeConstraints,
        (items) => this.incompleteOrders.set(items),
      ),
      this.fb.subscribeCollection<StoreProduct>(
        `tenants/${tid}/products`,
        scopeConstraints,
        (items) => this.products.set(items),
      ),
      this.fb.subscribeCollection<StoreCategory>(
        `tenants/${tid}/categories`,
        scopeConstraints,
        (items) => this.categories.set([...items].sort((a, b) => a.priority - b.priority)),
      ),
      this.fb.subscribeCollection<StoreCustomer>(
        `tenants/${tid}/customers`,
        scopeConstraints,
        (items) => this.customers.set(items),
      ),
      this.fb.subscribeCollection<PixelIsolateEvent>(
        `tenants/${tid}/pixelIsolateEvents`,
        scopeConstraints,
        (items) => this.pixelEvents.set(items),
      ),
      this.fb.subscribeCollection<StockMovement>(
        `tenants/${tid}/stockMovements`,
        scopeConstraints,
        (items) => this.stockMovements.set(items),
      ),
      this.fb.subscribeCollection<TenantNotification>(
        `tenants/${tid}/notifications`,
        scopeConstraints,
        (items) => this.notifications.set(items),
      ),
    );

    if (isOwner || isSuper) {
      this.unsubs.push(
        this.fb.subscribeCollection<TenantMember>(
          `tenants/${tid}/members`,
          isSuper && !isOwner ? [] : [where('ownerUid', '==', tenant.ownerUid)],
          (items) => this.members.set(items),
        ),
      );

      void this.fb.getDocData<TenantSecrets>(`tenants/${tid}/private`, 'secrets').then((sec) => {
        this.secrets.set(sec);
      });
    }
  }

  async updateOrderStatus(
    order: StoreOrder,
    nextStatus: OrderStatus,
    extras?: { courierName?: string; trackingCode?: string; note?: string },
  ): Promise<void> {
    const tid = order.tenantId;
    const prev = order.orderStatus;

    await this.fb.updateDocData(`tenants/${tid}/orders`, order.id, {
      orderStatus: nextStatus,
      isRead: true,
      ...(extras?.courierName !== undefined ? { courierName: extras.courierName } : {}),
      ...(extras?.trackingCode !== undefined ? { trackingCode: extras.trackingCode } : {}),
      ...(extras?.note !== undefined ? { note: extras.note } : {}),
      updatedAt: this.fb.serverTime(),
    });

    // V1->V2 Stock Ledger Hooks: Deduct on CONFIRMED, Restore on CANCELLED / RETURN
    const userUid = this.fb.currentUser()?.uid ?? order.ownerUid;
    if (prev === 'PENDING' && nextStatus === 'CONFIRMED') {
      await this.adjustInventoryForOrder(order, 'SALE', -1, userUid);
    } else if (
      prev !== 'PENDING' &&
      prev !== 'CANCELLED' &&
      prev !== 'RETURN' &&
      (nextStatus === 'CANCELLED' || nextStatus === 'RETURN')
    ) {
      await this.adjustInventoryForOrder(
        order,
        nextStatus === 'CANCELLED' ? 'CANCEL_RESTORE' : 'RETURN_RESTORE',
        1,
        userUid,
      );
    }

    // Meta Pixel Isolate Dispatch Hook: Release HELD Purchase event ONLY when Delivered
    if (nextStatus === 'DELIVERED') {
      await this.releasePixelIsolateForOrder(order);
    }
  }

  private async adjustInventoryForOrder(
    order: StoreOrder,
    movementType: StockMovement['movementType'],
    sign: 1 | -1,
    actorUid: string,
  ): Promise<void> {
    for (const item of order.items) {
      const prod = this.products().find((p) => p.id === item.productId);
      if (prod) {
        const nextStock = Math.max(0, prod.stockQty + sign * item.qty);
        await this.fb.updateDocData(`tenants/${order.tenantId}/products`, prod.id, {
          stockQty: nextStock,
          updatedAt: this.fb.serverTime(),
        });
      }
      const movId = `mov_${order.id}_${item.productId}_${Date.now()}`;
      await this.fb.setDocData(
        `tenants/${order.tenantId}/stockMovements`,
        movId,
        {
          id: movId,
          tenantId: order.tenantId,
          ownerUid: order.ownerUid,
          staffUids: order.staffUids ?? [order.ownerUid],
          productId: item.productId,
          productName: item.name.slice(0, 140),
          movementType,
          qtyDelta: sign * item.qty,
          unitCostSnapshot: item.unitCostSnapshot,
          orderId: order.id,
          actorUid,
          note: `Auto ${movementType} from ${order.orderNumber}`,
          createdAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }
  }

  async releasePixelIsolateForOrder(order: StoreOrder): Promise<void> {
    const heldEvent = this.pixelEvents().find((e) => e.orderId === order.id && e.status === 'HELD');
    if (!heldEvent) return;
    await this.dispatchPixelEvent(heldEvent, order);
  }

  async dispatchPixelEvent(evt: PixelIsolateEvent, matchedOrder?: StoreOrder): Promise<void> {
    const tenant = this.saas.activeTenant();
    const order = matchedOrder ?? this.orders().find((o) => o.id === evt.orderId);
    const pixelId = tenant?.pixelPublicConfig?.pixelId || evt.pixelId || '';
    const token = this.secrets()?.metaCapiAccessToken || '';

    if (!pixelId || !token) {
      await this.fb.updateDocData(`tenants/${evt.tenantId}/pixelIsolateEvents`, evt.id, {
        status: 'PENDING_SEND',
        lastResponse: 'Order Delivered — Add Pixel ID & CAPI Access Token in Settings to fire to Meta.',
        updatedAt: this.fb.serverTime(),
      });
      return;
    }

    try {
      const res = await firstValueFrom(
        this.http.post<{ dispatched: boolean; statusCode?: number; metaResponse?: string; reason?: string }>(
          '/api/v1/pixel/dispatch',
          {
            pixelId,
            accessToken: token,
            eventId: evt.id,
            orderNumber: order?.orderNumber || evt.orderNumber || evt.orderId,
            value: order?.grandTotal ?? evt.eventValue,
            currency: evt.currency || 'BDT',
            fbp: order?.fbp ?? evt.fbp,
            fbc: order?.fbc ?? evt.fbc,
            testEventCode: this.secrets()?.metaTestEventCode,
          },
        ),
      );

      await this.fb.updateDocData(`tenants/${evt.tenantId}/pixelIsolateEvents`, evt.id, {
        status: res.dispatched ? 'SENT' : 'FAILED',
        lastResponse: (res.metaResponse || res.reason || 'Dispatched').slice(0, 290),
        updatedAt: this.fb.serverTime(),
      });
    } catch (err) {
      await this.fb.updateDocData(`tenants/${evt.tenantId}/pixelIsolateEvents`, evt.id, {
        status: 'FAILED',
        lastResponse: (err instanceof Error ? err.message : 'CAPI dispatch failed').slice(0, 290),
        updatedAt: this.fb.serverTime(),
      });
    }
  }

  async updateIncompleteStatus(
    inc: IncompleteOrder,
    status: IncompleteOrder['status'],
    note?: string,
  ): Promise<void> {
    await this.fb.updateDocData(`tenants/${inc.tenantId}/incompleteOrders`, inc.id, {
      status,
      ...(note !== undefined ? { note: note.slice(0, 300) } : {}),
      updatedAt: this.fb.serverTime(),
    });
  }

  async checkFraudForOrder(order: StoreOrder): Promise<FraudCheckResult> {
    const phone = normalizeBdPhone(order.customerPhone);
    const res = await firstValueFrom(
      this.http.post<FraudCheckResult>('/api/v1/storefront/fraud-check', {
        phone,
        apiKey: this.secrets()?.fraudApiKey || '',
      }),
    );

    await this.fb.updateDocData(`tenants/${order.tenantId}/orders`, order.id, {
      customerPhone: phone,
      note: order.note ?? '',
      updatedAt: this.fb.serverTime(),
    });
    return res;
  }

  async runFraudLookup(phoneRaw: string): Promise<FraudCheckResult> {
    const phone = normalizeBdPhone(phoneRaw);
    return firstValueFrom(
      this.http.post<FraudCheckResult>('/api/v1/storefront/fraud-check', {
        phone,
        apiKey: this.secrets()?.fraudApiKey || '',
      }),
    );
  }

  async saveProduct(data: {
    id?: string;
    name: string;
    categoryId: string;
    categoryName: string;
    sku: string;
    regularPrice: number;
    salePrice: number;
    purchaseCost: number;
    stockQty: number;
    lowStockThreshold: number;
    desktopImage: string;
    description: string;
    status: 'ACTIVE' | 'DRAFT' | 'INACTIVE';
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) throw new Error('No active store selected.');
    const id = data.id || `prod_${sanitizeId(data.name)}_${Date.now().toString().slice(-4)}`;
    const slug = sanitizeId(data.name) || id;

    if (data.id) {
      await this.fb.updateDocData(`tenants/${tenant.id}/products`, id, {
        name: data.name.trim(),
        slug,
        categoryId: data.categoryId,
        categoryName: data.categoryName,
        sku: data.sku.trim(),
        regularPrice: Number(data.regularPrice),
        salePrice: Number(data.salePrice),
        purchaseCost: Number(data.purchaseCost),
        stockQty: Number(data.stockQty),
        lowStockThreshold: Number(data.lowStockThreshold),
        desktopImage: data.desktopImage.trim(),
        description: data.description.trim(),
        status: data.status,
        updatedAt: this.fb.serverTime(),
      });
    } else {
      await this.fb.setDocData(
        `tenants/${tenant.id}/products`,
        id,
        {
          id,
          tenantId: tenant.id,
          ownerUid: tenant.ownerUid,
          staffUids: tenant.staffUids,
          name: data.name.trim(),
          slug,
          categoryId: data.categoryId,
          categoryName: data.categoryName,
          sku: data.sku.trim(),
          regularPrice: Number(data.regularPrice),
          salePrice: Number(data.salePrice),
          purchaseCost: Number(data.purchaseCost),
          stockQty: Number(data.stockQty),
          openingStock: Number(data.stockQty),
          lowStockThreshold: Number(data.lowStockThreshold),
          desktopImage: data.desktopImage.trim() || '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
          description: data.description.trim(),
          tags: [],
          variants: [],
          status: data.status,
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }
  }

  async quickUpdateStock(product: StoreProduct, nextQty: number): Promise<void> {
    const safeQty = Math.max(0, Math.floor(nextQty));
    await this.fb.updateDocData(`tenants/${product.tenantId}/products`, product.id, {
      stockQty: safeQty,
      updatedAt: this.fb.serverTime(),
    });
    const movId = `mov_adj_${product.id}_${Date.now()}`;
    await this.fb.setDocData(
      `tenants/${product.tenantId}/stockMovements`,
      movId,
      {
        id: movId,
        tenantId: product.tenantId,
        ownerUid: product.ownerUid,
        staffUids: product.staffUids ?? [product.ownerUid],
        productId: product.id,
        productName: product.name.slice(0, 140),
        movementType: 'MANUAL_ADJUST',
        qtyDelta: safeQty - product.stockQty,
        unitCostSnapshot: product.purchaseCost,
        actorUid: this.fb.currentUser()?.uid ?? product.ownerUid,
        note: `Inline stock adjustment to ${safeQty}`,
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
  }

  async saveCategory(name: string, imageUrl?: string): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) return;
    const slug = sanitizeId(name);
    const id = `cat_${slug}_${Date.now().toString().slice(-3)}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/categories`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        name: name.trim(),
        slug,
        imageUrl: imageUrl || '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        priority: this.categories().length + 1,
        active: true,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
  }

  async updateTenantSettings(patch: Partial<Tenant>): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) return;
    await this.fb.updateDocData('tenants', tenant.id, {
      ...patch,
      updatedAt: this.fb.serverTime(),
    });
    const user = this.fb.currentUser();
    if (user) {
      await this.saas.refreshUserContext(user.uid, this.fb.isSuperAdmin());
    }
  }

  async updateTenantThemeConfig(themeConfig: StoreThemeConfig, storeFontEn?: string, storeFontBn?: string): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) return;
    await this.updateTenantSettings({
      themeConfig,
      ...(storeFontEn ? { storeFontEn } : {}),
      ...(storeFontBn ? { storeFontBn } : {}),
    });
  }

  async updateTenantSecrets(patch: Partial<TenantSecrets>): Promise<void> {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user?.email) return;

    const current = this.secrets();
    if (current) {
      await this.fb.updateDocData(`tenants/${tenant.id}/private`, 'secrets', {
        ...current,
        ...patch,
        updatedAt: this.fb.serverTime(),
      });
    } else {
      await this.fb.setDocData(
        `tenants/${tenant.id}/private`,
        'secrets',
        {
          tenantId: tenant.id,
          ownerUid: tenant.ownerUid,
          ownerEmail: user.email,
          ...patch,
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }
    const updated = await this.fb.getDocData<TenantSecrets>(`tenants/${tenant.id}/private`, 'secrets');
    this.secrets.set(updated);
  }

  async submitUnlockRequest(params: {
    requestType: 'PACKAGE_UPGRADE' | 'FEATURE_UNLOCK' | 'THEME_UNLOCK' | 'BLOCK_UNLOCK';
    targetKey: string;
    targetLabel: string;
    amountBdt: number;
    paymentMethod: 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY';
    trxId: string;
    senderPhone: string;
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user) throw new Error('Sign in required.');

    const id = `req_${Date.now()}`;
    await this.fb.setDocData(
      'subscriptionRequests',
      id,
      {
        id,
        tenantId: tenant.id,
        tenantName: tenant.name,
        requesterUid: user.uid,
        requestType: params.requestType,
        targetKey: params.targetKey,
        targetLabel: params.targetLabel,
        amountBdt: Number(params.amountBdt),
        paymentMethod: params.paymentMethod,
        trxId: params.trxId.trim(),
        senderPhone: params.senderPhone.trim(),
        status: 'PENDING_REVIEW',
        reviewNote: '',
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    await this.saas.refreshUserContext(user.uid, this.fb.isSuperAdmin());
  }

  async addStaffMember(uid: string, displayName: string, email: string, role: TenantRole): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) return;
    const cleanUid = sanitizeId(uid);
    if (!cleanUid) throw new Error('Valid staff UID is required.');

    const nextStaffUids = Array.from(new Set([...(tenant.staffUids ?? [tenant.ownerUid]), cleanUid])).slice(0, 10);
    await this.fb.updateDocData('tenants', tenant.id, {
      staffUids: nextStaffUids,
      updatedAt: this.fb.serverTime(),
    });

    await this.fb.setDocData(
      `tenants/${tenant.id}/members`,
      cleanUid,
      {
        uid: cleanUid,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        displayName: displayName.trim(),
        email: email.trim(),
        role,
        status: 'ACTIVE',
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
  }

  async markNotificationRead(n: TenantNotification): Promise<void> {
    if (n.isRead) return;
    await this.fb.updateDocData(`tenants/${n.tenantId}/notifications`, n.id, {
      isRead: true,
    });
  }

  async submitSupportTicket(subject: string, message: string, priority: 'LOW' | 'NORMAL' | 'URGENT'): Promise<void> {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user) return;
    const id = `tkt_${Date.now()}`;
    await this.fb.setDocData(
      'supportTickets',
      id,
      {
        id,
        tenantId: tenant.id,
        tenantName: tenant.name,
        authorUid: user.uid,
        subject: subject.trim(),
        message: message.trim(),
        priority,
        status: 'OPEN',
        adminReply: '',
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    await this.saas.refreshUserContext(user.uid, this.fb.isSuperAdmin());
    this.toast.show('Ticket submitted', subject, 'success');
  }
}
