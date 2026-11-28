import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { QueryConstraint, Unsubscribe, where } from 'firebase/firestore';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import {
  AccountWallet,
  DamageReason,
  DamageRecord,
  LedgerEntry,
  LedgerEntryType,
  PurchaseRecord,
  RequisitionRecord,
  StoreProduct,
  Supplier,
  Tenant,
  WalletType,
  sanitizeId,
} from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from './tenant-admin.service';

@Injectable({
  providedIn: 'root',
})
export class TenantErpService {
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);

  readonly suppliers = signal<Supplier[]>([]);
  readonly purchases = signal<PurchaseRecord[]>([]);
  readonly requisitions = signal<RequisitionRecord[]>([]);
  readonly damages = signal<DamageRecord[]>([]);
  readonly wallets = signal<AccountWallet[]>([]);
  readonly ledgerEntries = signal<LedgerEntry[]>([]);
  readonly loading = signal<boolean>(false);

  readonly totalWalletLiquidityBdt = computed(() =>
    this.wallets()
      .filter((w) => w.active)
      .reduce((acc, w) => acc + (w.balanceBdt || 0), 0),
  );

  readonly totalSupplierDueBdt = computed(() =>
    this.suppliers().reduce((acc, s) => acc + (s.dueBdt || 0), 0),
  );

  readonly totalPurchaseValueBdt = computed(() =>
    this.purchases().reduce((acc, p) => acc + (p.totalCostBdt || 0), 0),
  );

  readonly totalDamageLossBdt = computed(() =>
    this.damages().reduce((acc, d) => acc + (d.totalLossBdt || 0), 0),
  );

  readonly totalExpensesBdt = computed(() =>
    this.ledgerEntries()
      .filter((e) => e.entryType === 'EXPENSE')
      .reduce((acc, e) => acc + (e.amountBdt || 0), 0),
  );

  readonly totalOtherIncomeBdt = computed(() =>
    this.ledgerEntries()
      .filter((e) => e.direction === 'IN' && (e.entryType === 'INCOME' || e.entryType === 'COD_SETTLEMENT'))
      .reduce((acc, e) => acc + (e.amountBdt || 0), 0),
  );

  readonly deliveredSalesBdt = computed(() =>
    this.tenantAdmin
      .orders()
      .filter((o) => o.orderStatus === 'DELIVERED')
      .reduce((acc, o) => acc + o.subtotalSaleSnapshot, 0),
  );

  readonly deliveredCogsBdt = computed(() =>
    this.tenantAdmin
      .orders()
      .filter((o) => o.orderStatus === 'DELIVERED')
      .reduce((acc, o) => acc + o.subtotalCostSnapshot, 0),
  );

  readonly grossSalesProfitBdt = computed(
    () => this.deliveredSalesBdt() - this.deliveredCogsBdt(),
  );

  readonly netOperatingProfitBdt = computed(
    () => this.grossSalesProfitBdt() - this.totalExpensesBdt() - this.totalDamageLossBdt(),
  );

  readonly assetCostValuationBdt = computed(() =>
    this.tenantAdmin.products().reduce((acc, p) => acc + p.stockQty * p.purchaseCost, 0),
  );

  readonly assetRetailValuationBdt = computed(() =>
    this.tenantAdmin.products().reduce((acc, p) => acc + p.stockQty * p.salePrice, 0),
  );

  readonly potentialRetailProfitBdt = computed(
    () => this.assetRetailValuationBdt() - this.assetCostValuationBdt(),
  );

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
        this.bindErpStreams(tenant);
      }
    });
  }

  private clearListeners(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.boundTenantId = null;
    this.suppliers.set([]);
    this.purchases.set([]);
    this.requisitions.set([]);
    this.damages.set([]);
    this.wallets.set([]);
    this.ledgerEntries.set([]);
  }

  private bindErpStreams(tenant: Tenant): void {
    this.clearListeners();
    this.boundTenantId = tenant.id;
    this.loading.set(true);

    const tid = tenant.id;
    const user = this.fb.currentUser();
    const isOwner = !!user && tenant.ownerUid === user.uid;
    const isSuper = this.fb.isSuperAdmin();

    const scopeConstraints: QueryConstraint[] = isSuper && !isOwner
      ? []
      : isOwner
        ? [where('ownerUid', '==', tenant.ownerUid)]
        : [where('staffUids', 'array-contains', user?.uid ?? '__none__')];

    this.unsubs.push(
      this.fb.subscribeCollection<Supplier>(
        `tenants/${tid}/suppliers`,
        scopeConstraints,
        (items) => {
          this.suppliers.set(items);
          this.loading.set(false);
        },
        () => this.loading.set(false),
      ),
      this.fb.subscribeCollection<PurchaseRecord>(
        `tenants/${tid}/purchases`,
        scopeConstraints,
        (items) => this.purchases.set(items),
      ),
      this.fb.subscribeCollection<RequisitionRecord>(
        `tenants/${tid}/requisitions`,
        scopeConstraints,
        (items) => this.requisitions.set(items),
      ),
      this.fb.subscribeCollection<DamageRecord>(
        `tenants/${tid}/damages`,
        scopeConstraints,
        (items) => this.damages.set(items),
      ),
      this.fb.subscribeCollection<AccountWallet>(
        `tenants/${tid}/accountWallets`,
        scopeConstraints,
        (items) => this.wallets.set(items),
      ),
      this.fb.subscribeCollection<LedgerEntry>(
        `tenants/${tid}/ledgerEntries`,
        scopeConstraints,
        (items) => this.ledgerEntries.set(items),
      ),
    );
  }

  private ctx() {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user) throw new Error('Active store and verified session required.');
    return { tenant, user };
  }

  async initStarterWallets(): Promise<void> {
    const { tenant } = this.ctx();
    if (this.wallets().length > 0) return;

    const defaults: { id: string; name: string; walletType: WalletType; accountNumber: string }[] = [
      { id: 'wal_cash_main', name: 'Main Cash Drawer', walletType: 'CASH', accountNumber: 'OFFICE-CASH' },
      { id: 'wal_bkash_biz', name: 'bKash Merchant Wallet', walletType: 'BKASH', accountNumber: '017XXXXXXXX' },
      { id: 'wal_bank_main', name: 'Primary Bank Account', walletType: 'BANK', accountNumber: 'AC-0001' },
    ];

    for (const w of defaults) {
      await this.fb.setDocData(
        `tenants/${tenant.id}/accountWallets`,
        w.id,
        {
          id: w.id,
          tenantId: tenant.id,
          ownerUid: tenant.ownerUid,
          staffUids: tenant.staffUids,
          name: w.name,
          walletType: w.walletType,
          accountNumber: w.accountNumber,
          balanceBdt: 0,
          active: true,
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }
    this.toast.show('Wallets initialized', 'Cash, bKash, and Bank wallets ready.', 'success');
  }

  async saveWallet(data: {
    id?: string;
    name: string;
    walletType: WalletType;
    accountNumber: string;
    balanceBdt: number;
    active: boolean;
  }): Promise<void> {
    const { tenant } = this.ctx();
    const id = data.id || `wal_${sanitizeId(data.name)}_${Date.now().toString().slice(-4)}`;

    if (data.id) {
      await this.fb.updateDocData(`tenants/${tenant.id}/accountWallets`, id, {
        name: data.name.trim().slice(0, 80),
        walletType: data.walletType,
        accountNumber: data.accountNumber.trim().slice(0, 64),
        balanceBdt: Number(data.balanceBdt),
        active: data.active,
        updatedAt: this.fb.serverTime(),
      });
    } else {
      await this.fb.setDocData(
        `tenants/${tenant.id}/accountWallets`,
        id,
        {
          id,
          tenantId: tenant.id,
          ownerUid: tenant.ownerUid,
          staffUids: tenant.staffUids,
          name: data.name.trim().slice(0, 80),
          walletType: data.walletType,
          accountNumber: data.accountNumber.trim().slice(0, 64),
          balanceBdt: Number(data.balanceBdt),
          active: data.active,
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }
    this.toast.show('Wallet saved', data.name, 'success');
  }

  async recordLedgerEntry(params: {
    entryType: LedgerEntryType;
    category: string;
    amountBdt: number;
    direction: 'IN' | 'OUT';
    walletId?: string;
    referenceId?: string;
    referenceLabel?: string;
    note?: string;
  }): Promise<void> {
    const { tenant, user } = this.ctx();
    const amount = Math.max(0, Number(params.amountBdt));
    const wallet = params.walletId ? this.wallets().find((w) => w.id === params.walletId) : undefined;
    const entryId = `led_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    await this.fb.setDocData(
      `tenants/${tenant.id}/ledgerEntries`,
      entryId,
      {
        id: entryId,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        entryType: params.entryType,
        category: params.category.trim().slice(0, 64) || 'General',
        amountBdt: amount,
        direction: params.direction,
        ...(wallet ? { walletId: wallet.id, walletName: wallet.name.slice(0, 80) } : {}),
        ...(params.referenceId ? { referenceId: params.referenceId.slice(0, 128) } : {}),
        ...(params.referenceLabel ? { referenceLabel: params.referenceLabel.slice(0, 120) } : {}),
        note: (params.note || '').trim().slice(0, 300),
        actorUid: user.uid,
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    if (wallet && amount > 0) {
      const nextBalance =
        params.direction === 'IN' ? wallet.balanceBdt + amount : wallet.balanceBdt - amount;
      await this.fb.updateDocData(`tenants/${tenant.id}/accountWallets`, wallet.id, {
        balanceBdt: nextBalance,
        updatedAt: this.fb.serverTime(),
      });
    }
  }

  async saveSupplier(data: {
    id?: string;
    name: string;
    company: string;
    phone: string;
    email: string;
    address: string;
    openingBalanceBdt: number;
    status: 'ACTIVE' | 'INACTIVE';
    note: string;
  }): Promise<void> {
    const { tenant } = this.ctx();
    const id = data.id || `sup_${sanitizeId(data.name)}_${Date.now().toString().slice(-4)}`;

    if (data.id) {
      await this.fb.updateDocData(`tenants/${tenant.id}/suppliers`, id, {
        name: data.name.trim().slice(0, 100),
        company: data.company.trim().slice(0, 120),
        phone: data.phone.trim().slice(0, 24),
        email: data.email.trim().slice(0, 160),
        address: data.address.trim().slice(0, 300),
        status: data.status,
        note: data.note.trim().slice(0, 300),
        updatedAt: this.fb.serverTime(),
      });
    } else {
      const openingDue = Number(data.openingBalanceBdt) || 0;
      await this.fb.setDocData(
        `tenants/${tenant.id}/suppliers`,
        id,
        {
          id,
          tenantId: tenant.id,
          ownerUid: tenant.ownerUid,
          staffUids: tenant.staffUids,
          name: data.name.trim().slice(0, 100),
          company: data.company.trim().slice(0, 120),
          phone: data.phone.trim().slice(0, 24),
          email: data.email.trim().slice(0, 160),
          address: data.address.trim().slice(0, 300),
          openingBalanceBdt: openingDue,
          totalPurchasedBdt: 0,
          totalPaidBdt: 0,
          dueBdt: openingDue,
          status: data.status,
          note: data.note.trim().slice(0, 300),
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }
    this.toast.show('Supplier saved', data.name, 'success');
  }

  async recordSupplierPayment(params: {
    supplier: Supplier;
    amountBdt: number;
    walletId?: string;
    note?: string;
  }): Promise<void> {
    const { tenant } = this.ctx();
    const amt = Math.max(0, Number(params.amountBdt));
    if (amt <= 0) throw new Error('Payment amount must be greater than zero.');

    await this.fb.updateDocData(`tenants/${tenant.id}/suppliers`, params.supplier.id, {
      totalPaidBdt: params.supplier.totalPaidBdt + amt,
      dueBdt: params.supplier.dueBdt - amt,
      updatedAt: this.fb.serverTime(),
    });

    await this.recordLedgerEntry({
      entryType: 'SUPPLIER_PAYMENT',
      category: 'Supplier Payment',
      amountBdt: amt,
      direction: 'OUT',
      walletId: params.walletId,
      referenceId: params.supplier.id,
      referenceLabel: params.supplier.name,
      note: params.note || `Due settlement to ${params.supplier.name}`,
    });

    this.toast.show('Payment recorded', `Paid ৳${amt} to ${params.supplier.name}`, 'success');
  }

  async recordDirectPurchase(params: {
    supplierId: string;
    productId: string;
    qty: number;
    unitCost: number;
    paidBdt: number;
    walletId?: string;
    note?: string;
  }): Promise<void> {
    const { tenant, user } = this.ctx();
    const supplier = this.suppliers().find((s) => s.id === params.supplierId);
    const product = this.tenantAdmin.products().find((p) => p.id === params.productId);
    if (!supplier || !product) throw new Error('Select both a valid supplier and product.');

    const qty = Math.max(1, Math.floor(Number(params.qty)));
    const unitCost = Math.max(0, Number(params.unitCost));
    const totalCostBdt = qty * unitCost;
    const paidBdt = Math.min(totalCostBdt, Math.max(0, Number(params.paidBdt)));
    const dueBdt = Math.max(0, totalCostBdt - paidBdt);
    const wallet = params.walletId ? this.wallets().find((w) => w.id === params.walletId) : undefined;

    const purId = `pur_${Date.now()}`;
    const purchaseNumber = `PO-${Date.now().toString().slice(-6)}`;

    await this.fb.setDocData(
      `tenants/${tenant.id}/purchases`,
      purId,
      {
        id: purId,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        purchaseNumber,
        supplierId: supplier.id,
        supplierName: supplier.name.slice(0, 100),
        productId: product.id,
        productName: product.name.slice(0, 140),
        sku: (product.sku || '').slice(0, 64),
        qty,
        returnedQty: 0,
        unitCost,
        totalCostBdt,
        paidBdt,
        dueBdt,
        ...(wallet ? { walletId: wallet.id, walletName: wallet.name.slice(0, 80) } : {}),
        status: 'COMPLETED',
        note: (params.note || '').trim().slice(0, 300),
        createdByUid: user.uid,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    // Increase physical stock and update latest purchase cost
    await this.fb.updateDocData(`tenants/${tenant.id}/products`, product.id, {
      stockQty: product.stockQty + qty,
      purchaseCost: unitCost,
      updatedAt: this.fb.serverTime(),
    });

    // Immutable stock movement
    const movId = `mov_pur_${purId}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/stockMovements`,
      movId,
      {
        id: movId,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        productId: product.id,
        productName: product.name.slice(0, 140),
        movementType: 'PURCHASE_IN',
        qtyDelta: qty,
        unitCostSnapshot: unitCost,
        orderId: purId,
        actorUid: user.uid,
        note: `${purchaseNumber} from ${supplier.name}`.slice(0, 240),
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    // Update supplier totals
    await this.fb.updateDocData(`tenants/${tenant.id}/suppliers`, supplier.id, {
      totalPurchasedBdt: supplier.totalPurchasedBdt + totalCostBdt,
      totalPaidBdt: supplier.totalPaidBdt + paidBdt,
      dueBdt: supplier.dueBdt + dueBdt,
      updatedAt: this.fb.serverTime(),
    });

    // Record wallet cash outflow if paid upfront
    if (paidBdt > 0) {
      await this.recordLedgerEntry({
        entryType: 'PURCHASE',
        category: 'Stock Purchase',
        amountBdt: paidBdt,
        direction: 'OUT',
        walletId: wallet?.id,
        referenceId: purId,
        referenceLabel: `${purchaseNumber} · ${supplier.name}`,
        note: `Paid ৳${paidBdt} of ৳${totalCostBdt} for ${product.name}`,
      });
    }

    this.toast.show('Purchase recorded', `${purchaseNumber} added +${qty} stock.`, 'success');
  }

  async returnPurchaseQty(params: {
    purchase: PurchaseRecord;
    returnQty: number;
    walletId?: string;
    note?: string;
  }): Promise<void> {
    const { tenant, user } = this.ctx();
    const p = params.purchase;
    const remaining = p.qty - p.returnedQty;
    const rQty = Math.floor(Number(params.returnQty));
    if (rQty < 1 || rQty > remaining) {
      throw new Error(`Return qty must be between 1 and ${remaining}.`);
    }

    const returnVal = rQty * p.unitCost;
    const nextReturned = p.returnedQty + rQty;
    const nextStatus = nextReturned >= p.qty ? 'RETURNED' : 'PARTIAL_RETURN';
    const dueReduction = Math.min(p.dueBdt, returnVal);
    const cashRefund = Math.max(0, returnVal - dueReduction);

    await this.fb.updateDocData(`tenants/${tenant.id}/purchases`, p.id, {
      returnedQty: nextReturned,
      dueBdt: Math.max(0, p.dueBdt - dueReduction),
      paidBdt: Math.max(0, p.paidBdt - cashRefund),
      status: nextStatus,
      note: (params.note || p.note || '').slice(0, 300),
      updatedAt: this.fb.serverTime(),
    });

    const prod = this.tenantAdmin.products().find((x) => x.id === p.productId);
    if (prod) {
      await this.fb.updateDocData(`tenants/${tenant.id}/products`, prod.id, {
        stockQty: Math.max(0, prod.stockQty - rQty),
        updatedAt: this.fb.serverTime(),
      });
    }

    const movId = `mov_pret_${p.id}_${Date.now()}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/stockMovements`,
      movId,
      {
        id: movId,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        productId: p.productId,
        productName: (p.productName || 'Product').slice(0, 140),
        movementType: 'PURCHASE_RETURN',
        qtyDelta: -rQty,
        unitCostSnapshot: p.unitCost,
        orderId: p.id,
        actorUid: user.uid,
        note: `Return ${rQty} units on ${p.purchaseNumber}`.slice(0, 240),
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    const sup = this.suppliers().find((s) => s.id === p.supplierId);
    if (sup) {
      await this.fb.updateDocData(`tenants/${tenant.id}/suppliers`, sup.id, {
        dueBdt: sup.dueBdt - dueReduction,
        totalPaidBdt: Math.max(0, sup.totalPaidBdt - cashRefund),
        updatedAt: this.fb.serverTime(),
      });
    }

    if (cashRefund > 0) {
      await this.recordLedgerEntry({
        entryType: 'PURCHASE_RETURN',
        category: 'Purchase Return Refund',
        amountBdt: cashRefund,
        direction: 'IN',
        walletId: params.walletId,
        referenceId: p.id,
        referenceLabel: p.purchaseNumber,
        note: params.note || `Supplier cash refund for ${rQty} returned units`,
      });
    }

    this.toast.show('Purchase return saved', `Returned ${rQty} units from ${p.purchaseNumber}.`, 'success');
  }

  async createRequisition(params: {
    productId: string;
    supplierId?: string;
    requestedQty: number;
    estimatedUnitCost: number;
    priority: 'LOW' | 'NORMAL' | 'URGENT';
    note?: string;
  }): Promise<void> {
    const { tenant } = this.ctx();
    const product = this.tenantAdmin.products().find((p) => p.id === params.productId);
    if (!product) throw new Error('Select a valid product.');
    const supplier = params.supplierId
      ? this.suppliers().find((s) => s.id === params.supplierId)
      : undefined;

    const id = `reqn_${Date.now()}`;
    const requisitionNumber = `REQ-${Date.now().toString().slice(-6)}`;

    await this.fb.setDocData(
      `tenants/${tenant.id}/requisitions`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        requisitionNumber,
        productId: product.id,
        productName: product.name.slice(0, 140),
        ...(supplier ? { supplierId: supplier.id, supplierName: supplier.name.slice(0, 100) } : {}),
        requestedQty: Math.max(1, Math.floor(Number(params.requestedQty))),
        estimatedUnitCost: Math.max(0, Number(params.estimatedUnitCost)),
        priority: params.priority,
        status: 'PENDING',
        note: (params.note || '').trim().slice(0, 300),
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    this.toast.show('Requisition created', requisitionNumber, 'success');
  }

  async updateRequisitionStatus(
    reqItem: RequisitionRecord,
    status: RequisitionRecord['status'],
  ): Promise<void> {
    await this.fb.updateDocData(`tenants/${reqItem.tenantId}/requisitions`, reqItem.id, {
      status,
      updatedAt: this.fb.serverTime(),
    });
    this.toast.show('Requisition updated', `${reqItem.requisitionNumber} -> ${status}`, 'success');
  }

  async recordStockAdjustment(params: {
    product: StoreProduct;
    direction: 'STOCK_IN' | 'STOCK_OUT';
    qty: number;
    note?: string;
  }): Promise<void> {
    const { tenant, user } = this.ctx();
    const qty = Math.max(1, Math.floor(Number(params.qty)));
    const delta = params.direction === 'STOCK_IN' ? qty : -qty;
    const nextQty = Math.max(0, params.product.stockQty + delta);

    await this.fb.updateDocData(`tenants/${tenant.id}/products`, params.product.id, {
      stockQty: nextQty,
      updatedAt: this.fb.serverTime(),
    });

    const movId = `mov_${params.direction.toLowerCase()}_${params.product.id}_${Date.now()}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/stockMovements`,
      movId,
      {
        id: movId,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        productId: params.product.id,
        productName: params.product.name.slice(0, 140),
        movementType: params.direction,
        qtyDelta: delta,
        unitCostSnapshot: params.product.purchaseCost,
        actorUid: user.uid,
        note: (params.note || `${params.direction} (${delta})`).slice(0, 240),
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    this.toast.show('Stock adjusted', `${params.product.name}: now ${nextQty} units`, 'success');
  }

  async recordDamage(params: {
    product: StoreProduct;
    qty: number;
    reason: DamageReason;
    note?: string;
  }): Promise<void> {
    const { tenant, user } = this.ctx();
    const qty = Math.max(1, Math.floor(Number(params.qty)));
    const loss = qty * params.product.purchaseCost;
    const id = `dmg_${Date.now()}`;

    await this.fb.setDocData(
      `tenants/${tenant.id}/damages`,
      id,
      {
        id,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        productId: params.product.id,
        productName: params.product.name.slice(0, 140),
        sku: (params.product.sku || '').slice(0, 64),
        qty,
        unitCostSnapshot: params.product.purchaseCost,
        totalLossBdt: loss,
        reason: params.reason,
        note: (params.note || '').trim().slice(0, 300),
        reportedByUid: user.uid,
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    await this.fb.updateDocData(`tenants/${tenant.id}/products`, params.product.id, {
      stockQty: Math.max(0, params.product.stockQty - qty),
      updatedAt: this.fb.serverTime(),
    });

    const movId = `mov_dmg_${id}`;
    await this.fb.setDocData(
      `tenants/${tenant.id}/stockMovements`,
      movId,
      {
        id: movId,
        tenantId: tenant.id,
        ownerUid: tenant.ownerUid,
        staffUids: tenant.staffUids,
        productId: params.product.id,
        productName: params.product.name.slice(0, 140),
        movementType: 'DAMAGE_OUT',
        qtyDelta: -qty,
        unitCostSnapshot: params.product.purchaseCost,
        orderId: id,
        actorUid: user.uid,
        note: `Damage (${params.reason}): ${params.note || ''}`.slice(0, 240),
        createdAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    this.toast.show('Damage logged', `Write-off ৳${loss} (${qty} units).`, 'warning');
  }
}
