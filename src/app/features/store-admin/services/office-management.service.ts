import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { QueryConstraint, Unsubscribe, where } from 'firebase/firestore';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import {
  CustomerFollowUp,
  CustomerFollowUpStatus,
  OfficeAttendanceShift,
  StoreProduct,
  Tenant,
  TenantRole,
} from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from './tenant-admin.service';

export interface AgentSalarySummary {
  agentUid: string;
  agentName: string;
  agentEmail: string;
  agentRole: string;
  shiftCount: number;
  completedShifts: number;
  openShifts: number;
  totalMinutes: number;
  totalHoursDecimal: number;
  avgHourlyRateBdt: number;
  totalSalaryBdt: number;
}

export interface MultiStoreStockRow {
  storeId: string;
  storeName: string;
  storeSlug: string;
  isActiveStore: boolean;
  product: StoreProduct;
}

export function formatLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysLocalDateKey(days: number, base = new Date()): string {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return formatLocalDateKey(next);
}

export function formatLocalMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

export function formatElapsedHms(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

@Injectable({
  providedIn: 'root',
})
export class OfficeManagementService {
  private readonly fb = inject(FirebaseService);
  private readonly saas = inject(SaasStoreService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly shifts = signal<OfficeAttendanceShift[]>([]);
  readonly followUps = signal<CustomerFollowUp[]>([]);
  readonly secondaryStoreProducts = signal<Map<string, StoreProduct[]>>(new Map());
  readonly loading = signal<boolean>(false);
  readonly stockLoading = signal<boolean>(false);
  readonly stockLastSyncedAt = signal<string | null>(null);
  readonly nowTick = signal<number>(Date.now());

  readonly currentAgentRole = computed<TenantRole | 'STAFF'>(() => {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user) return 'STAFF';
    if (tenant.ownerUid === user.uid) return 'OWNER';
    const member = this.tenantAdmin.members().find((m) => m.uid === user.uid);
    return member?.role ?? 'STAFF';
  });

  readonly isOwnerOrAdmin = computed<boolean>(() => {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user) return false;
    if (tenant.ownerUid === user.uid || this.fb.isSuperAdmin()) return true;
    const role = this.currentAgentRole();
    return role === 'OWNER' || role === 'MANAGER';
  });

  readonly activeShiftForCurrentUser = computed<OfficeAttendanceShift | null>(() => {
    const uid = this.fb.currentUser()?.uid;
    if (!uid) return null;
    return this.shifts().find((s) => s.agentUid === uid && s.status === 'ON_SHIFT') ?? null;
  });

  readonly activeShiftElapsedLabel = computed<string>(() => {
    const shift = this.activeShiftForCurrentUser();
    if (!shift) return '00:00:00';
    const startMs = Date.parse(shift.punchInAtIso);
    if (Number.isNaN(startMs)) return '00:00:00';
    return formatElapsedHms(this.nowTick() - startMs);
  });

  readonly activeShiftLiveMinutes = computed<number>(() => {
    const shift = this.activeShiftForCurrentUser();
    if (!shift) return 0;
    const startMs = Date.parse(shift.punchInAtIso);
    if (Number.isNaN(startMs)) return 0;
    return Math.max(0, Math.floor((this.nowTick() - startMs) / 60000));
  });

  readonly multiStoreStock = computed<MultiStoreStockRow[]>(() => {
    const active = this.saas.activeTenant();
    const stores = this.saas.myTenants();
    const secondary = this.secondaryStoreProducts();
    const rows: MultiStoreStockRow[] = [];

    for (const store of stores) {
      const isCurrent = active?.id === store.id;
      const list = isCurrent ? this.tenantAdmin.products() : (secondary.get(store.id) ?? []);
      for (const product of list) {
        rows.push({
          storeId: store.id,
          storeName: store.name,
          storeSlug: store.slug,
          isActiveStore: isCurrent,
          product,
        });
      }
    }
    return rows;
  });

  readonly dueFollowUpCounts = computed(() => {
    const today = formatLocalDateKey(new Date(this.nowTick()));
    let overdue = 0;
    let dueToday = 0;
    let pending = 0;
    let converted = 0;

    for (const item of this.followUps()) {
      if (item.status === 'PENDING') {
        pending += 1;
        if (item.followUpDate < today) overdue += 1;
        else if (item.followUpDate === today) dueToday += 1;
      } else if (item.status === 'CONVERTED') {
        converted += 1;
      }
    }

    return {
      overdue,
      dueToday,
      urgentTotal: overdue + dueToday,
      pending,
      converted,
    };
  });

  private unsubs: Unsubscribe[] = [];
  private boundTenantId: string | null = null;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const timerId = window.setInterval(() => {
        this.nowTick.set(Date.now());
      }, 1000);
      this.destroyRef.onDestroy(() => window.clearInterval(timerId));
    }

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
        this.bindOfficeStreams(tenant);
      }
    });
  }

  private clearListeners(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.boundTenantId = null;
    this.shifts.set([]);
    this.followUps.set([]);
  }

  private bindOfficeStreams(tenant: Tenant): void {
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
      this.fb.subscribeCollection<OfficeAttendanceShift>(
        `tenants/${tid}/attendanceShifts`,
        scopeConstraints,
        (items) => {
          const sorted = [...items].sort((a, b) => b.punchInAtIso.localeCompare(a.punchInAtIso));
          this.shifts.set(sorted);
          this.loading.set(false);
        },
        () => this.loading.set(false),
      ),
      this.fb.subscribeCollection<CustomerFollowUp>(
        `tenants/${tid}/followUps`,
        scopeConstraints,
        (items) => {
          const sorted = [...items].sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
          this.followUps.set(sorted);
        },
      ),
    );
  }

  private ctx() {
    const tenant = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!tenant || !user) {
      throw new Error('Active store and verified session required.');
    }
    return { tenant, user };
  }

  private isServerLocalFallback(): boolean {
    return !this.fb.isFirebaseNativeAuth() || this.saas.activeTenant()?.storageSource === 'SERVER';
  }

  // ---------------------------------------------------------------------------
  // 7.1 DAILY PUNCH-IN / PUNCH-OUT & MONTHLY SALARY LEDGER
  // ---------------------------------------------------------------------------

  async punchIn(params: { hourlyRateBdt: number; note?: string }): Promise<void> {
    const { tenant, user } = this.ctx();
    if (this.activeShiftForCurrentUser()) {
      throw new Error('You already have an active shift running.');
    }

    const now = new Date();
    const shiftDate = formatLocalDateKey(now);
    const monthKey = formatLocalMonthKey(now);
    const punchInAtIso = now.toISOString();
    const id = `shf_${Date.now()}`;
    const hourlyRate = Math.max(0, Math.min(50000, Number(params.hourlyRateBdt) || 0));
    const agentName = (user.displayName || user.email?.split('@')[0] || 'Office Agent').trim().slice(0, 80);
    const role = this.currentAgentRole();
    const note = (params.note || '').trim().slice(0, 300);

    const payload: OfficeAttendanceShift = {
      id,
      tenantId: tenant.id,
      ownerUid: tenant.ownerUid,
      staffUids: tenant.staffUids,
      agentUid: user.uid,
      agentName,
      agentEmail: (user.email || '').slice(0, 160),
      agentRole: role,
      shiftDate,
      monthKey,
      punchInAtIso,
      workedMinutes: 0,
      hourlyRateBdt: hourlyRate,
      calculatedPayBdt: 0,
      status: 'ON_SHIFT',
      ...(note ? { note } : {}),
    };

    if (this.isServerLocalFallback()) {
      this.shifts.update((list) => [payload, ...list]);
      this.toast.show('Shift started', `Punched in at ${now.toLocaleTimeString()}`, 'success');
      return;
    }

    await this.fb.setDocData(
      `tenants/${tenant.id}/attendanceShifts`,
      id,
      {
        ...payload,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    this.toast.show('Shift started', `Punched in at ${now.toLocaleTimeString()}`, 'success');
  }

  async punchOut(shift: OfficeAttendanceShift, note?: string): Promise<void> {
    const now = new Date();
    const punchOutAtIso = now.toISOString();
    const startMs = Date.parse(shift.punchInAtIso);
    const rawMins = Number.isNaN(startMs) ? 1 : Math.round((now.getTime() - startMs) / 60000);
    const workedMinutes = Math.max(1, Math.min(1440, rawMins));
    const calculatedPayBdt = Math.round(((workedMinutes / 60) * (shift.hourlyRateBdt || 0)) * 100) / 100;
    const cleanNote = (note !== undefined ? note : shift.note || '').trim().slice(0, 300);

    if (this.isServerLocalFallback()) {
      this.shifts.update((list) =>
        list.map((s) =>
          s.id === shift.id
            ? {
                ...s,
                punchOutAtIso,
                workedMinutes,
                calculatedPayBdt,
                status: 'COMPLETED',
                ...(cleanNote ? { note: cleanNote } : {}),
              }
            : s,
        ),
      );
      this.toast.show('Shift completed', `${formatDurationMinutes(workedMinutes)} · ৳${calculatedPayBdt}`, 'success');
      return;
    }

    await this.fb.updateDocData(`tenants/${shift.tenantId}/attendanceShifts`, shift.id, {
      punchOutAtIso,
      workedMinutes,
      calculatedPayBdt,
      status: 'COMPLETED',
      ...(cleanNote ? { note: cleanNote } : {}),
      updatedAt: this.fb.serverTime(),
    });
    this.toast.show('Shift completed', `${formatDurationMinutes(workedMinutes)} · ৳${calculatedPayBdt}`, 'success');
  }

  async updateShiftHourlyRate(shift: OfficeAttendanceShift, nextRateBdt: number): Promise<void> {
    const rate = Math.max(0, Math.min(50000, Number(nextRateBdt) || 0));
    const recalcPay =
      shift.status === 'COMPLETED'
        ? Math.round(((shift.workedMinutes / 60) * rate) * 100) / 100
        : 0;

    if (this.isServerLocalFallback()) {
      this.shifts.update((list) =>
        list.map((s) =>
          s.id === shift.id ? { ...s, hourlyRateBdt: rate, calculatedPayBdt: recalcPay } : s,
        ),
      );
      this.toast.show('Hourly rate updated', `৳${rate}/hr`, 'success');
      return;
    }

    await this.fb.updateDocData(`tenants/${shift.tenantId}/attendanceShifts`, shift.id, {
      hourlyRateBdt: rate,
      calculatedPayBdt: recalcPay,
      updatedAt: this.fb.serverTime(),
    });
    this.toast.show('Hourly rate updated', `৳${rate}/hr`, 'success');
  }

  async deleteShift(shift: OfficeAttendanceShift): Promise<void> {
    if (this.isServerLocalFallback()) {
      this.shifts.update((list) => list.filter((s) => s.id !== shift.id));
      this.toast.show('Shift record removed', undefined, 'default');
      return;
    }
    await this.fb.deleteDocData(`tenants/${shift.tenantId}/attendanceShifts`, shift.id);
    this.toast.show('Shift record removed', undefined, 'default');
  }

  computeMonthlySalaryLedger(monthKey: string): AgentSalarySummary[] {
    const map = new Map<string, AgentSalarySummary & { rateSum: number }>();
    for (const s of this.shifts()) {
      if (s.monthKey !== monthKey) continue;
      const existing = map.get(s.agentUid);
      const isCompleted = s.status === 'COMPLETED';
      if (existing) {
        existing.shiftCount += 1;
        if (isCompleted) existing.completedShifts += 1;
        else existing.openShifts += 1;
        existing.totalMinutes += isCompleted ? s.workedMinutes : 0;
        existing.totalSalaryBdt = Math.round((existing.totalSalaryBdt + (isCompleted ? s.calculatedPayBdt : 0)) * 100) / 100;
        existing.rateSum += s.hourlyRateBdt;
      } else {
        map.set(s.agentUid, {
          agentUid: s.agentUid,
          agentName: s.agentName,
          agentEmail: s.agentEmail || '',
          agentRole: s.agentRole || 'STAFF',
          shiftCount: 1,
          completedShifts: isCompleted ? 1 : 0,
          openShifts: isCompleted ? 0 : 1,
          totalMinutes: isCompleted ? s.workedMinutes : 0,
          totalHoursDecimal: 0,
          avgHourlyRateBdt: s.hourlyRateBdt,
          totalSalaryBdt: isCompleted ? s.calculatedPayBdt : 0,
          rateSum: s.hourlyRateBdt,
        });
      }
    }

    return Array.from(map.values())
      .map((entry) => ({
        agentUid: entry.agentUid,
        agentName: entry.agentName,
        agentEmail: entry.agentEmail,
        agentRole: entry.agentRole,
        shiftCount: entry.shiftCount,
        completedShifts: entry.completedShifts,
        openShifts: entry.openShifts,
        totalMinutes: entry.totalMinutes,
        totalHoursDecimal: Math.round((entry.totalMinutes / 60) * 100) / 100,
        avgHourlyRateBdt: Math.round((entry.rateSum / entry.shiftCount) * 100) / 100,
        totalSalaryBdt: entry.totalSalaryBdt,
      }))
      .sort((a, b) => b.totalMinutes - a.totalMinutes);
  }

  // ---------------------------------------------------------------------------
  // 7.2 LIVE MULTI-STORE STOCK CHECKER
  // ---------------------------------------------------------------------------

  async refreshMultiStoreStock(): Promise<void> {
    const stores = this.saas.myTenants();
    const active = this.saas.activeTenant();
    const user = this.fb.currentUser();
    if (!stores.length || !user) return;

    this.stockLoading.set(true);
    try {
      const nextMap = new Map<string, StoreProduct[]>();
      const otherStores = stores.filter((s) => s.id !== active?.id);

      await Promise.all(
        otherStores.map(async (store) => {
          try {
            if (!this.fb.isFirebaseNativeAuth() || store.storageSource === 'SERVER') {
              const token = this.fb.authBearerToken();
              if (!token) return;
              const resp = await fetch(`/api/v1/merchant/stores/${encodeURIComponent(store.id)}/catalog`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (!resp.ok) return;
              const data = (await resp.json()) as { products?: StoreProduct[] };
              nextMap.set(store.id, data.products ?? []);
              return;
            }

            const isOwner = store.ownerUid === user.uid;
            const isSuper = this.fb.isSuperAdmin();
            const constraints: QueryConstraint[] = isSuper && !isOwner
              ? []
              : isOwner
                ? [where('ownerUid', '==', store.ownerUid)]
                : [where('staffUids', 'array-contains', user.uid)];

            const items = await this.fb.listDocs<StoreProduct>(
              `tenants/${store.id}/products`,
              ...constraints,
            );
            nextMap.set(store.id, items);
          } catch {
            // Keep resilient if a secondary store is inaccessible
          }
        }),
      );

      this.secondaryStoreProducts.set(nextMap);
      this.stockLastSyncedAt.set(new Date().toLocaleTimeString());
    } finally {
      this.stockLoading.set(false);
    }
  }

  // ---------------------------------------------------------------------------
  // 7.3 5-DAY FUTURE CUSTOMER CALL-BACK & RE-ORDER DESK
  // ---------------------------------------------------------------------------

  async createFollowUp(params: {
    customerName: string;
    customerPhone: string;
    productId?: string;
    productName?: string;
    variantLabel?: string;
    estimatedValueBdt?: number;
    callNote: string;
    followUpDays: number;
    followUpDate: string;
  }): Promise<void> {
    const { tenant, user } = this.ctx();
    const id = `flw_${Date.now()}`;
    const agentName = (user.displayName || user.email?.split('@')[0] || 'Office Agent').trim().slice(0, 80);
    const days = Math.max(1, Math.min(365, Math.round(Number(params.followUpDays) || 5)));
    const followUpDate = /^\d{4}-\d{2}-\d{2}$/.test(params.followUpDate)
      ? params.followUpDate
      : addDaysLocalDateKey(days);

    const payload: CustomerFollowUp = {
      id,
      tenantId: tenant.id,
      ownerUid: tenant.ownerUid,
      staffUids: tenant.staffUids,
      customerName: params.customerName.trim().slice(0, 100),
      customerPhone: params.customerPhone.trim().slice(0, 24),
      ...(params.productId ? { productId: params.productId.trim().slice(0, 128) } : {}),
      ...(params.productName ? { productName: params.productName.trim().slice(0, 140) } : {}),
      ...(params.variantLabel ? { variantLabel: params.variantLabel.trim().slice(0, 80) } : {}),
      ...(params.estimatedValueBdt !== undefined && Number(params.estimatedValueBdt) >= 0
        ? { estimatedValueBdt: Math.min(10000000, Math.round(Number(params.estimatedValueBdt))) }
        : {}),
      callNote: params.callNote.trim().slice(0, 500),
      followUpDate,
      followUpDays: days,
      status: 'PENDING',
      assignedAgentUid: user.uid,
      assignedAgentName: agentName,
    };

    if (this.isServerLocalFallback()) {
      this.followUps.update((list) =>
        [...list, payload].sort((a, b) => a.followUpDate.localeCompare(b.followUpDate)),
      );
      this.toast.show('Follow-up scheduled', `Reminder set for ${followUpDate}`, 'success');
      return;
    }

    await this.fb.setDocData(
      `tenants/${tenant.id}/followUps`,
      id,
      {
        ...payload,
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    this.toast.show('Follow-up scheduled', `Reminder set for ${followUpDate}`, 'success');
  }

  async updateFollowUpStatus(
    item: CustomerFollowUp,
    status: CustomerFollowUpStatus,
  ): Promise<void> {
    if (this.isServerLocalFallback()) {
      this.followUps.update((list) =>
        list.map((f) => (f.id === item.id ? { ...f, status } : f)),
      );
      this.toast.show('Follow-up updated', `${item.customerName} → ${status}`, 'success');
      return;
    }

    await this.fb.updateDocData(`tenants/${item.tenantId}/followUps`, item.id, {
      status,
      updatedAt: this.fb.serverTime(),
    });
    this.toast.show('Follow-up updated', `${item.customerName} → ${status}`, 'success');
  }

  async snoozeFollowUp(item: CustomerFollowUp, extraDays = 5): Promise<void> {
    const nextDate = addDaysLocalDateKey(extraDays);
    if (this.isServerLocalFallback()) {
      this.followUps.update((list) =>
        list.map((f) =>
          f.id === item.id
            ? { ...f, followUpDate: nextDate, followUpDays: extraDays, status: 'PENDING' }
            : f,
        ),
      );
      this.toast.show('Follow-up snoozed', `Rescheduled +${extraDays} days (${nextDate})`, 'success');
      return;
    }

    await this.fb.updateDocData(`tenants/${item.tenantId}/followUps`, item.id, {
      followUpDate: nextDate,
      followUpDays: extraDays,
      status: 'PENDING',
      updatedAt: this.fb.serverTime(),
    });
    this.toast.show('Follow-up snoozed', `Rescheduled +${extraDays} days (${nextDate})`, 'success');
  }

  async deleteFollowUp(item: CustomerFollowUp): Promise<void> {
    if (this.isServerLocalFallback()) {
      this.followUps.update((list) => list.filter((f) => f.id !== item.id));
      this.toast.show('Follow-up deleted', undefined, 'default');
      return;
    }
    await this.fb.deleteDocData(`tenants/${item.tenantId}/followUps`, item.id);
    this.toast.show('Follow-up deleted', undefined, 'default');
  }
}
