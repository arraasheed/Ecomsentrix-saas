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
  SupportTicket,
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

  private shouldUseServerStorage(tenant?: Tenant | null): boolean {
    return (
      !this.fb.isFirebaseNativeAuth() ||
      (tenant ?? this.saas.activeTenant())?.storageSource === 'SERVER'
    );
  }

  private bindTenantStreams(tenant: Tenant): void {
    this.clearListeners();
    this.boundTenantId = tenant.id;
    const tid = tenant.id;
    const user = this.fb.currentUser();

    if (this.shouldUseServerStorage(tenant)) {
      void this.loadServerTenantCatalog(tenant);
      return;
    }

    this.loading.set(true);
    const isOwner = !!user && tenant.ownerUid === user.uid;
    const isSuper = this.fb.isSuperAdmin();

    // Match firestore.rules allow list: isStaffListed(resource.data) || isBootstrappedAdmin()
    const scopeConstraints: QueryConstraint[] = isSuper && !isOwner
      ? []
      : isOwner
        ? [where('ownerUid', '==', tenant.ownerUid)]
        : [where('staffUids', 'array-contains', user?.uid ?? '__none__')];

    const onStreamError = (err: unknown): void => {
      this.loading.set(false);
      if (this.fb.isPermissionDeniedError(err)) {
        void this.fb.activateServerBridgeForFirebaseUser().then((bridged) => {
          if (bridged) {
            void this.loadServerTenantCatalog(tenant);
          }
        });
      }
    };

    this.unsubs.push(
      this.fb.subscribeCollection<StoreOrder>(
        `tenants/${tid}/orders`,
        scopeConstraints,
        (items) => {
          this.orders.set(items);
          this.loading.set(false);
        },
        onStreamError,
      ),
      this.fb.subscribeCollection<IncompleteOrder>(
        `tenants/${tid}/incompleteOrders`,
        scopeConstraints,
        (items) => this.incompleteOrders.set(items),
        onStreamError,
      ),
      this.fb.subscribeCollection<StoreProduct>(
        `tenants/${tid}/products`,
        scopeConstraints,
        (items) => this.products.set(items),
        onStreamError,
      ),
      this.fb.subscribeCollection<StoreCategory>(
        `tenants/${tid}/categories`,
        scopeConstraints,
        (items) => this.categories.set([...items].sort((a, b) => a.priority - b.priority)),
        onStreamError,
      ),
      this.fb.subscribeCollection<StoreCustomer>(
        `tenants/${tid}/customers`,
        scopeConstraints,
        (items) => this.customers.set(items),
        onStreamError,
      ),
      this.fb.subscribeCollection<PixelIsolateEvent>(
        `tenants/${tid}/pixelIsolateEvents`,
        scopeConstraints,
        (items) => this.pixelEvents.set(items),
        onStreamError,
      ),
      this.fb.subscribeCollection<StockMovement>(
        `tenants/${tid}/stockMovements`,
        scopeConstraints,
        (items) => this.stockMovements.set(items),
        onStreamError,
      ),
      this.fb.subscribeCollection<TenantNotification>(
        `tenants/${tid}/notifications`,
        scopeConstraints,
        (items) => this.notifications.set(items),
        onStreamError,
      ),
    );

    if (isOwner || isSuper) {
      this.unsubs.push(
        this.fb.subscribeCollection<TenantMember>(
          `tenants/${tid}/members`,
          isSuper && !isOwner ? [] : [where('ownerUid', '==', tenant.ownerUid)],
          (items) => this.members.set(items),
          onStreamError,
        ),
      );

      void this.fb
        .getDocData<TenantSecrets>(`tenants/${tid}/private`, 'secrets')
        .then((sec) => {
          this.secrets.set(sec);
        })
        .catch(() => {
          this.secrets.set(null);
        });
    }
  }

  private async loadServerTenantCatalog(tenant: Tenant): Promise<void> {
    this.loading.set(true);
    try {
      const token = this.fb.authBearerToken();
      if (!token) return;
      const [catalogResp, secretsResp] = await Promise.all([
        fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenant.id)}/catalog`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenant.id)}/secrets`, {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null),
      ]);
      if (catalogResp.ok) {
        const data = (await catalogResp.json()) as {
          categories?: StoreCategory[];
          products?: StoreProduct[];
          orders?: StoreOrder[];
        };
        this.categories.set([...(data.categories ?? [])].sort((a, b) => a.priority - b.priority));
        this.products.set(data.products ?? []);
        this.orders.set(data.orders ?? []);
      }
      if (secretsResp?.ok) {
        const secData = (await secretsResp.json()) as { secrets?: TenantSecrets };
        if (secData.secrets) {
          this.secrets.set(secData.secrets);
        }
      }
    } finally {
      this.loading.set(false);
    }
  }

  async updateOrderStatus(
    order: StoreOrder,
    nextStatus: OrderStatus,
    extras?: { courierName?: string; trackingCode?: string; note?: string },
  ): Promise<void> {
    const tid = order.tenantId;
    const prev = order.orderStatus;

    if (this.shouldUseServerStorage()) {
      const token = this.fb.authBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const resp = await fetch(
        `/api/v1/merchant/stores/${encodeURIComponent(tid)}/orders/${encodeURIComponent(order.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            orderStatus: nextStatus,
            ...(extras?.courierName !== undefined ? { courierName: extras.courierName } : {}),
            ...(extras?.trackingCode !== undefined ? { trackingCode: extras.trackingCode } : {}),
            ...(extras?.note !== undefined ? { note: extras.note } : {}),
          }),
        },
      );
      const data = (await resp.json()) as { order?: StoreOrder; error?: string };
      if (!resp.ok || !data.order) {
        throw new Error(data.error || 'Failed to update order status.');
      }
      this.orders.update((list) => list.map((o) => (o.id === order.id ? data.order! : o)));
      return;
    }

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
    const tenant = this.saas.activeTenant();
    const token = this.fb.authBearerToken() || (await this.fb.getFirebaseIdToken(false));
    const resp = await fetch('/api/v1/fraud/check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        phone,
        ...(tenant?.id ? { tenantId: tenant.id } : {}),
        ...(this.secrets()?.fraudApiKey ? { apiKey: this.secrets()?.fraudApiKey } : {}),
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as FraudCheckResult & { error?: string };
    if (!resp.ok) {
      throw new Error(data.error || 'Unable to run fraud lookup.');
    }
    return data;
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

    if (this.shouldUseServerStorage(tenant)) {
      const token = this.fb.authBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const existing = this.products().find((p) => p.id === id);
      const payload: StoreProduct = {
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
        openingStock: existing?.openingStock ?? Number(data.stockQty),
        lowStockThreshold: Number(data.lowStockThreshold),
        desktopImage: data.desktopImage.trim() || '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        description: data.description.trim(),
        tags: existing?.tags ?? [],
        variants: existing?.variants ?? [],
        status: data.status,
      };
      const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenant.id)}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ product: payload }),
      });
      const resData = (await resp.json()) as { products?: StoreProduct[]; error?: string };
      if (!resp.ok || !resData.products) {
        throw new Error(resData.error || 'Failed to save product.');
      }
      this.products.set(resData.products);
      return;
    }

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
    if (this.shouldUseServerStorage()) {
      const token = this.fb.authBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(product.tenantId)}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ product: { ...product, stockQty: safeQty } }),
      });
      const resData = (await resp.json()) as { products?: StoreProduct[]; error?: string };
      if (!resp.ok || !resData.products) {
        throw new Error(resData.error || 'Failed to update stock.');
      }
      this.products.set(resData.products);
      return;
    }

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

    if (this.shouldUseServerStorage(tenant)) {
      const token = this.fb.authBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenant.id)}/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          category: {
            id,
            tenantId: tenant.id,
            ownerUid: tenant.ownerUid,
            staffUids: tenant.staffUids,
            name: name.trim(),
            slug,
            imageUrl: imageUrl || '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
            priority: this.categories().length + 1,
            active: true,
          },
        }),
      });
      const resData = (await resp.json()) as { categories?: StoreCategory[]; error?: string };
      if (!resp.ok || !resData.categories) {
        throw new Error(resData.error || 'Failed to save category.');
      }
      this.categories.set([...resData.categories].sort((a, b) => a.priority - b.priority));
      return;
    }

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

    if (this.shouldUseServerStorage(tenant)) {
      const token = this.fb.authBearerToken();
      if (!token) {
        throw new Error('Session expired. Please sign in again.');
      }
      const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenant.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ patch }),
      });
      const data = (await resp.json()) as { store?: Tenant; error?: string };
      if (!resp.ok || !data.store) {
        throw new Error(data.error || 'Unable to publish store changes.');
      }
      this.saas.activeTenant.set(data.store);
      this.saas.myTenants.update((list) =>
        list.map((t) => (t.id === data.store!.id ? data.store! : t)),
      );
      return;
    }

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

    if (this.shouldUseServerStorage(tenant)) {
      const token = this.fb.authBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(tenant.id)}/secrets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ patch }),
      });
      const data = (await resp.json().catch(() => ({}))) as { secrets?: TenantSecrets; error?: string };
      if (!resp.ok || !data.secrets) {
        throw new Error(data.error || 'Failed to save store secrets.');
      }
      this.secrets.set(data.secrets);
      return;
    }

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
    billingCycleMonths?: number;
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user) throw new Error('Sign in required.');

    await this.saas.submitSubscriptionRequest({
      tenant,
      requestType: params.requestType,
      targetKey: params.targetKey,
      targetLabel: params.targetLabel,
      amountBdt: Number(params.amountBdt),
      paymentMethod: params.paymentMethod,
      trxId: params.trxId,
      senderPhone: params.senderPhone,
      billingCycleMonths: params.billingCycleMonths,
    });
  }

  async ensureGracePeriodNotification(graceDaysLeft: number, expiresAtIso: string | null): Promise<void> {
    const tenant = this.saas.activeTenant();
    if (!tenant) return;
    const dateKey = (expiresAtIso ? expiresAtIso.slice(0, 10) : new Date().toISOString().slice(0, 10)).replace(/[^0-9]/g, '');
    const notifId = `notif_grace_${dateKey || 'active'}`;
    if (this.notifications().some((n) => n.id === notifId)) {
      return;
    }

    const title = `Subscription Expired — ${graceDaysLeft} Extra Grace Day${graceDaysLeft === 1 ? '' : 's'} Left`;
    const body = `Your package validity has ended. Renew within ${graceDaysLeft} day(s) from Billing to keep Store Admin unlocked. Your storefront remains online.`;

    if (!this.fb.isFirebaseNativeAuth() || tenant.storageSource === 'SERVER') {
      this.notifications.update((list) => [
        {
          id: notifId,
          tenantId: tenant.id,
          ownerUid: tenant.ownerUid,
          staffUids: tenant.staffUids,
          type: 'SYSTEM',
          title,
          body,
          isRead: false,
          createdAt: new Date().toISOString(),
        },
        ...list,
      ]);
      return;
    }

    try {
      await this.fb.setDocData(
        `tenants/${tenant.id}/notifications`,
        notifId,
        {
          id: notifId,
          tenantId: tenant.id,
          ownerUid: tenant.ownerUid,
          staffUids: tenant.staffUids ?? [tenant.ownerUid],
          type: 'SYSTEM',
          title,
          body,
          isRead: false,
          createdAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    } catch {
      // Ignore duplicate creation race if already present in Firestore
    }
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

    const postServerTicket = async (): Promise<void> => {
      const token = this.fb.authBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const resp = await fetch('/api/v1/merchant/support-tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId: tenant.id,
          subject: subject.trim(),
          message: message.trim(),
          priority,
        }),
      });
      const data = (await resp.json()) as { ticket?: SupportTicket; error?: string };
      if (!resp.ok || !data.ticket) {
        throw new Error(data.error || 'Unable to submit support ticket.');
      }
      this.saas.supportTickets.update((list) => [data.ticket!, ...list]);
      this.toast.show('Ticket submitted', subject, 'success');
    };

    if (this.shouldUseServerStorage(tenant)) {
      await postServerTicket();
      return;
    }

    const id = `tkt_${Date.now()}`;
    try {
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
    } catch (err) {
      if (this.fb.isPermissionDeniedError(err)) {
        const bridged = await this.fb.activateServerBridgeForFirebaseUser();
        if (bridged) {
          await postServerTicket();
          return;
        }
      }
      throw err;
    }
  }
}
