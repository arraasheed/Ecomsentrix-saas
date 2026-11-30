import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { OrderItem } from '../../../core/models/saas.models';
import { SentrixConfirmedOrderView } from './sentrix-checkout-and-confirm';

export type CustomerPortalTab =
  | 'dashboard'
  | 'orders'
  | 'returns'
  | 'wishlist'
  | 'chat'
  | 'profile'
  | 'addresses'
  | 'tickets'
  | 'password'
  | 'terms'
  | 'privacy';

export type CustomerOrderStatus =
  | 'Pending'
  | 'Confirm'
  | 'Pickup'
  | 'Processing'
  | 'On The Way'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  country: string;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  avatarInitials: string;
  avatarColor: string;
  verified: boolean;
  notifyApp: boolean;
  notifyWhatsapp: boolean;
  password: string;
  autoCreated?: boolean;
}

export interface CustomerAddress {
  id: string;
  tag: 'HOME' | 'OFFICE' | 'OTHER';
  fullName: string;
  phone: string;
  addressLine: string;
  area: string;
  isDefault: boolean;
}

export interface CustomerOrderRecord {
  orderNumber: string;
  placedAt: string;
  qty: number;
  amount: number;
  status: CustomerOrderStatus;
  paymentMethod: string;
  shippingAddress: string;
  items: OrderItem[];
  isReturn?: boolean;
}

export interface CustomerTicketRecord {
  id: string;
  subject: string;
  category: string;
  status: 'Running' | 'Completed' | 'Cancel';
  createdAt: string;
  message: string;
  reply?: string;
}

export interface StoreChatMessage {
  id: string;
  sender: 'customer' | 'store';
  text: string;
  timestamp: string;
}

interface PersistedCustomerState {
  profile: CustomerProfile | null;
  addresses: CustomerAddress[];
  orders: CustomerOrderRecord[];
  tickets: CustomerTicketRecord[];
  messages: StoreChatMessage[];
  recentlyViewedIds: string[];
}

const DEMO_ORDERS: CustomerOrderRecord[] = [
  {
    orderNumber: 'SC-10094',
    placedAt: '24 Nov, 2026 02:15 PM',
    qty: 2,
    amount: 4740,
    status: 'Processing',
    paymentMethod: 'Cash on Delivery (COD)',
    shippingAddress: 'House 14, Road 6, Dhanmondi, Dhaka',
    items: [],
  },
  {
    orderNumber: 'SC-10088',
    placedAt: '18 Nov, 2026 11:40 AM',
    qty: 1,
    amount: 2850,
    status: 'On The Way',
    paymentMethod: 'bKash',
    shippingAddress: 'House 14, Road 6, Dhanmondi, Dhaka',
    items: [],
  },
  {
    orderNumber: 'SC-10072',
    placedAt: '09 Nov, 2026 06:20 PM',
    qty: 1,
    amount: 3690,
    status: 'Delivered',
    paymentMethod: 'Nagad',
    shippingAddress: 'Suite 4B, Gulshan Avenue, Dhaka',
    items: [],
  },
  {
    orderNumber: 'SC-10051',
    placedAt: '28 Oct, 2026 09:50 AM',
    qty: 1,
    amount: 1890,
    status: 'Refunded',
    paymentMethod: 'bKash',
    shippingAddress: 'House 14, Road 6, Dhanmondi, Dhaka',
    items: [],
    isReturn: true,
  },
];

const DEMO_ADDRESSES: CustomerAddress[] = [
  {
    id: 'addr_home_1',
    tag: 'HOME',
    fullName: 'Tanvir Ahmed',
    phone: '01711000405',
    addressLine: 'House 14, Road 6, Dhanmondi, Dhaka 1205',
    area: 'Dhaka City (Inside Dhaka)',
    isDefault: true,
  },
  {
    id: 'addr_office_1',
    tag: 'OFFICE',
    fullName: 'Tanvir Ahmed',
    phone: '01711000405',
    addressLine: 'Level 7, Crystal Tower, Banani C/A, Dhaka',
    area: 'Dhaka City (Inside Dhaka)',
    isDefault: false,
  },
];

const DEMO_MESSAGES: StoreChatMessage[] = [
  {
    id: 'msg_1',
    sender: 'store',
    text: 'Welcome! Ask us anything about your order, sizing, or nationwide Cash on Delivery.',
    timestamp: 'Just now',
  },
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

@Injectable({ providedIn: 'root' })
export class SentrixCustomerAuth {
  private readonly platformId = inject(PLATFORM_ID);
  private activeStoreKey = 'default';

  readonly profile = signal<CustomerProfile | null>(null);
  readonly addresses = signal<CustomerAddress[]>([]);
  readonly orders = signal<CustomerOrderRecord[]>([]);
  readonly tickets = signal<CustomerTicketRecord[]>([]);
  readonly messages = signal<StoreChatMessage[]>([]);
  readonly recentlyViewedIds = signal<string[]>([]);
  readonly lastAutoAccountBanner = signal<boolean>(false);

  readonly isLoggedIn = computed(() => this.profile() !== null);
  readonly displayName = computed(() => this.profile()?.name || 'Account');
  readonly initials = computed(() => this.profile()?.avatarInitials || 'CU');
  readonly defaultAddress = computed(() => this.addresses().find((a) => a.isDefault) ?? this.addresses()[0] ?? null);
  readonly ongoingOrderCount = computed(
    () => this.orders().filter((o) => !['Delivered', 'Cancelled', 'Refunded'].includes(o.status)).length,
  );
  readonly totalOrderedCount = computed(() => this.orders().length);
  readonly returnOrders = computed(() => this.orders().filter((o) => o.isReturn || o.status === 'Refunded'));

  initForStore(storeSlug: string): void {
    const slug = (storeSlug || 'default').trim().toLowerCase();
    if (this.activeStoreKey === slug && this.profile() !== null) return;
    this.activeStoreKey = slug;
    if (!isPlatformBrowser(this.platformId)) return;

    try {
      const raw = localStorage.getItem(this.storageKey());
      if (!raw) {
        this.profile.set(null);
        this.addresses.set([]);
        this.orders.set([]);
        this.tickets.set([]);
        this.messages.set([...DEMO_MESSAGES]);
        this.recentlyViewedIds.set([]);
        return;
      }
      const parsed = JSON.parse(raw) as PersistedCustomerState;
      this.profile.set(parsed.profile ?? null);
      this.addresses.set(Array.isArray(parsed.addresses) ? parsed.addresses : []);
      this.orders.set(Array.isArray(parsed.orders) ? parsed.orders : []);
      this.tickets.set(Array.isArray(parsed.tickets) ? parsed.tickets : []);
      this.messages.set(Array.isArray(parsed.messages) && parsed.messages.length > 0 ? parsed.messages : [...DEMO_MESSAGES]);
      this.recentlyViewedIds.set(Array.isArray(parsed.recentlyViewedIds) ? parsed.recentlyViewedIds : []);
    } catch {
      this.profile.set(null);
    }
  }

  login(identifier: string, password: string): { ok: boolean; error?: string } {
    const id = identifier.trim();
    const pwd = password.trim();
    if (!id || !pwd) {
      return { ok: false, error: 'Please enter your email/phone and password.' };
    }

    const isDemo =
      id.toLowerCase() === 'user@sentrixcommerce.com' ||
      id === '01711000405' ||
      id.toLowerCase() === 'demo';

    const name = isDemo ? 'Tanvir Ahmed' : id.includes('@') ? id.split('@')[0].replace(/[._-]+/g, ' ') : 'Valued Customer';
    const titleName = name.replace(/\b\w/g, (c) => c.toUpperCase());

    this.profile.set({
      id: `cust_${Date.now().toString(36)}`,
      name: titleName,
      phone: isDemo ? '01711000405' : /^01\d{9}$/.test(id) ? id : '01711000405',
      email: id.includes('@') ? id : 'user@sentrixcommerce.com',
      country: 'Bangladesh',
      gender: 'Male',
      dob: '1997-06-14',
      avatarInitials: initialsOf(titleName),
      avatarColor: '#EE2B55',
      verified: true,
      notifyApp: true,
      notifyWhatsapp: false,
      password: pwd,
      autoCreated: false,
    });

    if (this.addresses().length === 0) {
      this.addresses.set([...DEMO_ADDRESSES]);
    }
    if (this.orders().length === 0) {
      this.orders.set([...DEMO_ORDERS]);
    }
    if (this.messages().length === 0) {
      this.messages.set([...DEMO_MESSAGES]);
    }
    this.lastAutoAccountBanner.set(false);
    this.persist();
    return { ok: true };
  }

  signup(input: { name: string; phone: string; email: string; password: string }): { ok: boolean; error?: string } {
    const name = input.name.trim();
    const phone = input.phone.trim();
    const email = input.email.trim();
    const password = input.password.trim();
    if (!name || (!phone && !email) || password.length < 4) {
      return { ok: false, error: 'Please complete your name, phone/email, and password (min 4 chars).' };
    }

    this.profile.set({
      id: `cust_${Date.now().toString(36)}`,
      name,
      phone: phone || '01700000000',
      email: email || `${phone}@customer.sentrix.local`,
      country: 'Bangladesh',
      gender: 'Male',
      dob: '',
      avatarInitials: initialsOf(name),
      avatarColor: '#EE2B55',
      verified: true,
      notifyApp: true,
      notifyWhatsapp: true,
      password,
      autoCreated: false,
    });

    if (this.messages().length === 0) {
      this.messages.set([...DEMO_MESSAGES]);
    }
    this.lastAutoAccountBanner.set(false);
    this.persist();
    return { ok: true };
  }

  autoCreateOrAttachFromOrder(order: SentrixConfirmedOrderView): void {
    const wasGuest = !this.isLoggedIn();
    if (wasGuest) {
      const cleanName = order.customerName.trim() || 'Valued Customer';
      this.profile.set({
        id: `cust_${Date.now().toString(36)}`,
        name: cleanName,
        phone: order.customerPhone,
        email: order.customerEmail?.trim() || `${order.customerPhone.replace(/\D/g, '')}@sentrix.customer`,
        country: 'Bangladesh',
        gender: 'Male',
        dob: '',
        avatarInitials: initialsOf(cleanName),
        avatarColor: '#EE2B55',
        verified: true,
        notifyApp: true,
        notifyWhatsapp: true,
        password: 'auto',
        autoCreated: true,
      });
      this.lastAutoAccountBanner.set(true);
    }

    // Save shipping address if not already saved
    if (order.customerAddress.trim()) {
      const exists = this.addresses().some(
        (a) => a.addressLine.toLowerCase() === order.customerAddress.trim().toLowerCase(),
      );
      if (!exists) {
        this.addresses.update((list) => [
          {
            id: `addr_${Date.now().toString(36)}`,
            tag: order.addressTag,
            fullName: order.customerName,
            phone: order.customerPhone,
            addressLine: order.customerAddress,
            area: order.areaLabel,
            isDefault: list.length === 0,
          },
          ...list,
        ]);
      }
    }

    // Attach order record to customer's order history
    const alreadyRecorded = this.orders().some((o) => o.orderNumber === order.orderNumber);
    if (!alreadyRecorded) {
      const totalQty = order.items.reduce((sum, it) => sum + it.qty, 0) || 1;
      this.orders.update((list) => [
        {
          orderNumber: order.orderNumber,
          placedAt: order.placedAt,
          qty: totalQty,
          amount: order.grandTotal,
          status: 'Pending',
          paymentMethod: order.paymentMethodLabel,
          shippingAddress: `${order.customerAddress} (${order.areaLabel})`,
          items: order.items,
        },
        ...list,
      ]);
    }

    this.persist();
  }

  logout(): void {
    this.profile.set(null);
    this.lastAutoAccountBanner.set(false);
    this.persist();
  }

  updateProfile(patch: Partial<CustomerProfile>): void {
    this.profile.update((cur) => {
      if (!cur) return null;
      const next = { ...cur, ...patch };
      next.avatarInitials = initialsOf(next.name);
      return next;
    });
    this.persist();
  }

  changePassword(current: string, nextPwd: string, confirmPwd: string): { ok: boolean; message: string } {
    const cur = this.profile();
    if (!cur) return { ok: false, message: 'Not signed in.' };
    if (!current.trim() || !nextPwd.trim()) {
      return { ok: false, message: 'Please fill in all password fields.' };
    }
    if (nextPwd.trim().length < 4) {
      return { ok: false, message: 'New password must be at least 4 characters.' };
    }
    if (nextPwd !== confirmPwd) {
      return { ok: false, message: 'New password and confirmation do not match.' };
    }
    this.profile.set({ ...cur, password: nextPwd.trim(), autoCreated: false });
    this.persist();
    return { ok: true, message: 'Password updated successfully.' };
  }

  saveAddress(addr: Omit<CustomerAddress, 'id'>, editId?: string): void {
    this.addresses.update((list) => {
      let next = addr.isDefault ? list.map((a) => ({ ...a, isDefault: false })) : [...list];
      if (editId) {
        next = next.map((a) => (a.id === editId ? { ...addr, id: editId } : a));
      } else {
        const isFirst = next.length === 0;
        next = [{ ...addr, id: `addr_${Date.now().toString(36)}`, isDefault: addr.isDefault || isFirst }, ...next];
      }
      return next;
    });
    this.persist();
  }

  setDefaultAddress(id: string): void {
    this.addresses.update((list) => list.map((a) => ({ ...a, isDefault: a.id === id })));
    this.persist();
  }

  deleteAddress(id: string): void {
    this.addresses.update((list) => {
      const filtered = list.filter((a) => a.id !== id);
      if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
        filtered[0] = { ...filtered[0], isDefault: true };
      }
      return filtered;
    });
    this.persist();
  }

  createTicket(subject: string, category: string, message: string): void {
    const cleanSub = subject.trim();
    const cleanMsg = message.trim();
    if (!cleanSub || !cleanMsg) return;
    this.tickets.update((list) => [
      {
        id: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
        subject: cleanSub,
        category: category || 'Order Inquiry',
        status: 'Running',
        createdAt: new Date().toLocaleDateString(),
        message: cleanMsg,
        reply: 'Our support team has received your ticket and will respond shortly.',
      },
      ...list,
    ]);
    this.persist();
  }

  sendChatMessage(text: string): void {
    const clean = text.trim();
    if (!clean) return;
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.messages.update((list) => [
      ...list,
      { id: `msg_${Date.now()}`, sender: 'customer', text: clean, timestamp: nowLabel },
      {
        id: `msg_reply_${Date.now() + 1}`,
        sender: 'store',
        text: 'Thanks for reaching out! A store representative has received your message and will reply shortly.',
        timestamp: nowLabel,
      },
    ]);
    this.persist();
  }

  trackRecentlyViewed(productId: string): void {
    this.recentlyViewedIds.update((list) => {
      const next = [productId, ...list.filter((id) => id !== productId)].slice(0, 8);
      return next;
    });
    this.persist();
  }

  private storageKey(): string {
    return `sentrix_customer_v1_${this.activeStoreKey}`;
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const state: PersistedCustomerState = {
        profile: this.profile(),
        addresses: this.addresses(),
        orders: this.orders(),
        tickets: this.tickets(),
        messages: this.messages(),
        recentlyViewedIds: this.recentlyViewedIds(),
      };
      localStorage.setItem(this.storageKey(), JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
}
