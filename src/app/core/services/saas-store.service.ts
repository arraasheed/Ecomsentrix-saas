import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { Unsubscribe, where } from 'firebase/firestore';
import { FirebaseService, OperationType } from '../firebase/firebase.service';
import {
  BillingCycleMonths,
  CustomFont,
  PlatformChangelog,
  PlatformFeature,
  PlatformSettings,
  PlatformTutorial,
  StoreCategory,
  StoreOrder,
  StoreProduct,
  StoreThemeConfig,
  SubscriptionPackage,
  SubscriptionRequest,
  SuperAdminNotification,
  SuperAdminNotificationType,
  SuperAdminTargetTab,
  SupportTicket,
  Tenant,
  ThemeBlock,
  ThemeTemplate,
  computeCyclePricing,
  computeSubscriptionLifecycle,
  resolveEffectiveFeatureKeys,
  sanitizeId,
} from '../models/saas.models';
import { FontEngineService, PRESET_FONTS } from './font-engine.service';

export const DEFAULT_THEME_CONFIG: StoreThemeConfig = {
  activeThemeId: 'theme_dhaka_minimal',
  headerBlockId: 'header_minimal',
  sliderBlockId: 'slider_split',
  categoryBlockId: 'cat_grid_4',
  productCardBlockId: 'card_studio',
  footerBlockId: 'footer_clean',
  accentColor: '#18181b',
  heroTitle: 'Artisan Heritage Menswear & Everyday Carry',
  heroSubtitle: 'Tailored cotton Panjabis, brushed steel timepieces, and full-grain leather essentials crafted for Dhaka & beyond.',
  heroCtaText: 'Shop Collection',
  heroImageUrl: '/src/assets/images/hero_ecommerce_bd_1795042505868.jpg',
  announcementText: 'Cash on Delivery across Bangladesh · Inside Dhaka 24h Express Dispatch',
  checkoutLanguage: 'EN',
  searchHint: 'Search Panjabi, Leather Bag, Watch...',
};

export const DEFAULT_PLATFORM_TUTORIALS: PlatformTutorial[] = [
  {
    id: 'tut_getting_started',
    title: 'Launch Your Bangladesh Storefront & Custom Domain in 5 Minutes',
    titleBn: '৫ মিনিটে স্টোরফ্রন্ট ও কাস্টম ডোমেইন সেটআপ করার পূর্ণাঙ্গ গাইড',
    category: 'GETTING_STARTED',
    youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    durationLabel: '05:20',
    summary: 'Step-by-step walkthrough: adding products with size/color variants, configuring Dhaka vs Nationwide delivery tariffs, and going live.',
    summaryBn: 'প্রোডাক্ট ভ্যারিয়েন্ট যোগ করা, ঢাকার ভিতরে/বাইরে ডেলিভারি চার্জ সেট করা এবং স্টোর লাইভ করার সম্পূর্ণ টিউটোরিয়াল।',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'tut_fraud_shield',
    title: 'Stop Fake COD Orders Using Live Courier Fraud Check & IP Blocker',
    titleBn: 'লাইভ কুরিয়ার ফ্রড চেক ও IP/ডিভাইস ব্লকার দিয়ে ফেক COD অর্ডার বন্ধ করুন',
    category: 'ORDERS_COURIER',
    youtubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    durationLabel: '06:45',
    summary: 'Learn how to inspect Steadfast/Pathao/RedX customer history automatically at checkout, enforce delivery advance fees, and block repeat fraudsters.',
    summaryBn: 'চেকআউটে অটো ফ্রড রেশিও যাচাই, ডেলিভারি চার্জ অগ্রিম নিয়ম এবং সন্দেহভাজন ফোন/IP/ডিভাইস ব্লক করার কার্যকর কৌশল।',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'tut_pixel_isolate',
    title: 'Train Meta Ads on Delivered Orders Only with Pixel Isolate & CAPI',
    titleBn: 'Meta Pixel Isolate ও CAPI দিয়ে শুধুমাত্র ডেলিভার্ড অর্ডার ট্র্যাক করুন',
    category: 'MARKETING_PIXEL',
    youtubeUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    durationLabel: '07:10',
    summary: 'Prevent fake COD orders from polluting your Facebook Pixel dataset by holding Purchase events until parcels reach Delivered status.',
    summaryBn: 'ক্যানসেল হওয়া অর্ডার বাদ দিয়ে শুধু ডেলিভার্ড অর্ডারের ডাটা Meta CAPI-তে পাঠিয়ে অ্যাড খরচ কমানোর উপায়।',
    sortOrder: 3,
    active: true,
  },
  {
    id: 'tut_accounts_erp',
    title: 'Manage Suppliers, Direct Purchases & Daily Cashbook in Accounts ERP',
    titleBn: 'সাপ্লায়ার বাকি, ডিরেক্ট ক্রয় ও দৈনিক ক্যাশবুক Accounts ERP দিয়ে ম্যানেজ করুন',
    category: 'ACCOUNTS_ERP',
    youtubeUrl: 'https://www.youtube.com/watch?v=ysz5S6PUM-U',
    durationLabel: '08:15',
    summary: 'Track bKash, Nagad, Cash & Bank wallets alongside wholesale supplier payables, stock adjustments, and real net profit.',
    summaryBn: 'ক্যাশ/ব্যাংক/বিকাশ ওয়ালেট, সাপ্লায়ার ডিউ পেমেন্ট, ড্যামেজ স্টক এবং প্রকৃত নিট লাভের হিসাব রাখুন।',
    sortOrder: 4,
    active: true,
  },
  {
    id: 'tut_theme_funnel',
    title: 'Build High-Converting Bangla Landing Pages & Plug-and-Play Themes',
    titleBn: 'এক পেজের বাংলা ল্যান্ডিং পেজ ও Plug & Play থিম কাস্টমাইজেশন',
    category: 'THEME_BUILDER',
    youtubeUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    durationLabel: '05:55',
    summary: 'Combine WoodMart-style header, hero, category, and 1-tap COD cards with single-product campaign landing funnels.',
    summaryBn: 'ড্র্যাগ ছাড়াই প্রিমিয়াম হেডার/কার্ড/ফুটার ব্লক এবং ১-পেজ ক্যাম্পেইন ল্যান্ডিং ফানেল তৈরি করুন।',
    sortOrder: 5,
    active: true,
  },
];

export const DEFAULT_PLATFORM_CHANGELOGS: PlatformChangelog[] = [
  {
    id: 'chg_v1_1_0',
    version: 'v1.1.0',
    releaseDate: '20 Nov 2026',
    title: 'Trust, Reviews & Automated Fraud Shield Suite',
    titleBn: 'রিভিউ মডারেশন, ফ্রড IP/ডিভাইস শিল্ড ও টিউটোরিয়াল লাইব্রেরি',
    highlights: [
      'Customer Product Reviews & Star Ratings with Store Admin moderation & merchant replies (zero customer PII exposed publicly).',
      'Fraud IP, Phone & Device Blocker with server-verified client fingerprint hashing and Automated Order Shield rules.',
      'In-panel bilingual Video Tutorials Library & Release Changelog Viewer synced via OTA.',
      'Storefront Policy Pages (/about, /return-policy, /terms, /privacy-policy), Store Blog Journal & Reusable Media Gallery.',
    ],
    category: 'FEATURE',
    active: true,
  },
  {
    id: 'chg_v1_0_47',
    version: 'v1.0.47',
    releaseDate: '18 Nov 2026',
    title: 'A-to-Z Dashboard Analytics, Bilingual UI & Mobile Drawer Polish',
    titleBn: 'এ-টু-জেড ড্যাশবোর্ড অ্যানালিটিক্স, বাংলা/ইংরেজি UI ও মোবাইল নেভিগেশন',
    highlights: [
      '24-card A-to-Z Dashboard Overview with See More / See Less toggle, Revenue Bar Chart & Category Donut Chart.',
      'Full EN / বাংলা instant language switcher across Store Admin and Super Admin panels.',
      'Collapsible desktop sidebar (260px <-> 76px) and 5-tab mobile footer bar with accordion drawers.',
    ],
    category: 'IMPROVEMENT',
    active: true,
  },
  {
    id: 'chg_v1_0_45',
    version: 'v1.0.45',
    releaseDate: '12 Nov 2026',
    title: 'Accounts ERP, Campaign Landing Funnels & Marketing Pixels',
    titleBn: 'অ্যাকাউন্টস ও সাপ্লায়ার ERP, ল্যান্ডিং ফানেল ও পিক্সেল স্ট্যাক',
    highlights: [
      'Double-sided Wallets & Cashbook Ledger, Suppliers Due Settlement, Direct Purchase & Inventory Valuation.',
      'Single-product Campaign Landing Page Builder with YouTube preview & 1-page COD funnel.',
      'Live Meta Catalog CSV feed, TikTok Pixel & GTM GA4 Data Layer integrations.',
    ],
    category: 'FEATURE',
    active: true,
  },
];

@Injectable({
  providedIn: 'root',
})
export class SaasStoreService {
  private readonly fb = inject(FirebaseService);
  private readonly fonts = inject(FontEngineService);

  readonly platformSettings = signal<PlatformSettings | null>(null);
  readonly packages = signal<SubscriptionPackage[]>([]);
  readonly features = signal<PlatformFeature[]>([]);
  readonly themes = signal<ThemeTemplate[]>([]);
  readonly blocks = signal<ThemeBlock[]>([]);
  readonly customFonts = signal<CustomFont[]>([]);
  readonly tutorials = signal<PlatformTutorial[]>(DEFAULT_PLATFORM_TUTORIALS);
  readonly changelogs = signal<PlatformChangelog[]>(DEFAULT_PLATFORM_CHANGELOGS);
  readonly myTenants = signal<Tenant[]>([]);
  readonly allTenants = signal<Tenant[]>([]);
  readonly activeTenant = signal<Tenant | null>(null);
  readonly subscriptionRequests = signal<SubscriptionRequest[]>([]);
  readonly supportTickets = signal<SupportTicket[]>([]);
  readonly superAdminNotifications = signal<SuperAdminNotification[]>([]);
  readonly unreadSuperAdminNotificationCount = computed(
    () => this.superAdminNotifications().filter((n) => !n.isRead).length,
  );
  readonly catalogLoading = signal<boolean>(true);
  readonly userContextReady = signal<boolean>(false);
  readonly seeding = signal<boolean>(false);

  readonly activePackage = computed(() => {
    const t = this.activeTenant();
    if (!t) return undefined;
    return this.packages().find((p) => p.id === t.packageId);
  });

  readonly activeSubscriptionLifecycle = computed(() =>
    computeSubscriptionLifecycle(this.activeTenant(), this.platformSettings()),
  );

  readonly effectiveFeatureKeys = computed(() => {
    const t = this.activeTenant();
    if (!t) return new Set<string>();
    return resolveEffectiveFeatureKeys(t, this.activePackage(), this.activeSubscriptionLifecycle().isLocked);
  });

  readonly freeTrialEnabled = computed(() => this.platformSettings()?.freeTrialEnabled !== false);
  readonly trialPackageId = computed(() => this.platformSettings()?.trialPackageId?.trim() || 'starter');
  readonly trialDays = computed(() => {
    const d = Number(this.platformSettings()?.trialDays ?? 14);
    return Number.isFinite(d) && d >= 1 && d <= 90 ? Math.floor(d) : 14;
  });
  readonly gracePeriodEnabled = computed(() => this.platformSettings()?.gracePeriodEnabled !== false);
  readonly gracePeriodDays = computed(() => {
    const d = Number(this.platformSettings()?.gracePeriodDays ?? 2);
    return Number.isFinite(d) && d >= 0 && d <= 30 ? Math.floor(d) : 2;
  });

  isPackageTrialEligible(packageId: string): boolean {
    if (!this.freeTrialEnabled()) return false;
    const target = (packageId || '').trim().toLowerCase();
    return Boolean(target) && target === this.trialPackageId().toLowerCase();
  }

  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private realtimeSyncStarted = false;
  private unsubSettings: Unsubscribe | null = null;
  private unsubPackages: Unsubscribe | null = null;
  private unsubSuperAdminNotifs: Unsubscribe | null = null;
  private serverAdminSyncTimer: ReturnType<typeof setInterval> | null = null;
  private firestoreSuperAdminAlertsCache: SuperAdminNotification[] = [];
  private serverSuperAdminAlertsCache: SuperAdminNotification[] = [];

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.unsubSettings?.();
      this.unsubPackages?.();
      this.stopSuperAdminRealtimeSync();
      this.unsubSettings = null;
      this.unsubPackages = null;
    });

    effect(() => {
      if (this.fb.authReady()) {
        this.startPublicRealtimeSync();
        void this.refreshPublicCatalog();
        const user = this.fb.currentUser();
        if (user && user.emailVerified) {
          if (!this.activeTenant()) {
            this.userContextReady.set(false);
          }
          void this.refreshUserContext(user.uid, this.fb.isSuperAdmin());
        } else {
          this.stopSuperAdminRealtimeSync();
          this.myTenants.set([]);
          this.allTenants.set([]);
          this.activeTenant.set(null);
          this.subscriptionRequests.set([]);
          this.supportTickets.set([]);
          this.superAdminNotifications.set([]);
          this.firestoreSuperAdminAlertsCache = [];
          this.serverSuperAdminAlertsCache = [];
          this.userContextReady.set(true);
        }
      }
    });
  }

  private applyPlatformSettingsSnapshot(settings: PlatformSettings): void {
    this.platformSettings.set(settings);
    this.fonts.applyPlatformFonts(
      settings.platformEnFontFamily,
      settings.platformEnFontUrl,
      settings.platformBnFontFamily,
      settings.platformBnFontUrl,
    );
    this.fonts.applyBrandColors(settings.primaryColor, settings.accentColor, settings.menuActiveColor);
    this.fonts.applyMenuBorderRadius(settings.menuBorderRadiusPx);
    this.fonts.applyButtonEffect(settings.buttonEffectEnabled, settings.buttonEffectStyle);
  }

  setLocalPlatformSettings(settings: PlatformSettings): void {
    this.applyPlatformSettingsSnapshot(settings);
  }

  patchLocalPackage(packageId: string, patch: Partial<SubscriptionPackage>): void {
    this.packages.update((list) =>
      list.map((pkg) => (pkg.id === packageId ? { ...pkg, ...patch } : pkg)),
    );
  }

  private startPublicRealtimeSync(): void {
    if (this.realtimeSyncStarted || !isPlatformBrowser(this.platformId)) return;
    this.realtimeSyncStarted = true;

    this.unsubSettings = this.fb.subscribeDoc<PlatformSettings>(
      'platformSettings',
      'global',
      (settings) => {
        if (settings) {
          this.applyPlatformSettingsSnapshot(settings);
        }
      },
      () => {
        // Ignore transient offline listener errors; server fetch remains available
      },
    );

    this.unsubPackages = this.fb.subscribeCollection<SubscriptionPackage>(
      'packages',
      [where('active', '==', true)],
      (pkgs) => {
        if (pkgs.length > 0) {
          this.packages.set([...pkgs].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)));
        }
      },
      () => {
        // Ignore transient offline listener errors
      },
    );
  }

  async refreshPublicCatalog(): Promise<void> {
    this.catalogLoading.set(true);
    try {
      const [settings, pkgs, feats, themeList, blockList, fontList, tutList, chgList] = await Promise.all([
        this.fb.getDocDataFromServer<PlatformSettings>('platformSettings', 'global'),
        this.fb.listDocsFromServer<SubscriptionPackage>('packages', where('active', '==', true)),
        this.fb.listDocs<PlatformFeature>('features', where('active', '==', true)),
        this.fb.listDocs<ThemeTemplate>('themeTemplates', where('active', '==', true)),
        this.fb.listDocs<ThemeBlock>('themeBlocks', where('active', '==', true)),
        this.fb.listDocs<CustomFont>('customFonts', where('active', '==', true)),
        this.fb.listDocs<PlatformTutorial>('tutorials', where('active', '==', true)),
        this.fb.listDocs<PlatformChangelog>('changelogs', where('active', '==', true)),
      ]);

      if (settings) {
        this.applyPlatformSettingsSnapshot(settings);
      }

      this.packages.set([...pkgs].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)));
      this.features.set([...feats].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)));
      this.themes.set(themeList);
      this.blocks.set(blockList);
      this.customFonts.set(fontList);
      if (tutList.length > 0) {
        this.tutorials.set([...tutList].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)));
      }
      if (chgList.length > 0) {
        this.changelogs.set([...chgList].sort((a, b) => b.version.localeCompare(a.version)));
      }
    } finally {
      this.catalogLoading.set(false);
    }
  }

  async refreshUserContext(uid: string, isSuperAdmin: boolean): Promise<void> {
    try {
      if (!this.fb.isFirebaseNativeAuth()) {
        const token = this.fb.authBearerToken();
        if (!token) {
          this.myTenants.set([]);
          this.subscriptionRequests.set([]);
          return;
        }
      try {
        const [storesResp, reqsResp, ticketsResp] = await Promise.all([
          fetch('/api/v1/merchant/stores', {
            credentials: 'include',
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/v1/merchant/subscription-requests', {
            credentials: 'include',
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/v1/merchant/support-tickets', {
            credentials: 'include',
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        if (!storesResp.ok) {
          this.myTenants.set([]);
          this.subscriptionRequests.set([]);
          this.supportTickets.set([]);
          return;
        }
        const data = (await storesResp.json()) as { stores?: Tenant[] };
        const mine = (data.stores ?? []).map((s) => ({ ...s, storageSource: 'SERVER' as const }));
        this.myTenants.set(mine);
        const currentActive = this.activeTenant();
        if (!currentActive && mine.length > 0) {
          this.activeTenant.set(mine[0]);
        } else if (currentActive) {
          const refreshed = mine.find((t) => t.id === currentActive.id);
          if (refreshed) this.activeTenant.set(refreshed);
        }
        if (reqsResp.ok) {
          const rData = (await reqsResp.json()) as { subscriptionRequests?: SubscriptionRequest[] };
          this.subscriptionRequests.set(rData.subscriptionRequests ?? []);
        }
        if (ticketsResp.ok) {
          const tData = (await ticketsResp.json()) as { supportTickets?: SupportTicket[] };
          this.supportTickets.set(tData.supportTickets ?? []);
        }
      } catch {
        this.myTenants.set([]);
        this.subscriptionRequests.set([]);
        this.supportTickets.set([]);
      }
      return;
    }

    const owned = await this.fb.listDocs<Tenant>('tenants', where('ownerUid', '==', uid));
    let staff: Tenant[] = [];
    try {
      staff = await this.fb.listDocs<Tenant>('tenants', where('staffUids', 'array-contains', uid));
    } catch {
      staff = [];
    }
    const mergedMap = new Map<string, Tenant>();
    for (const t of [...owned, ...staff]) {
      mergedMap.set(t.id, { ...t, storageSource: 'FIRESTORE' });
    }
    const mine = Array.from(mergedMap.values());
    this.myTenants.set(mine);

    const currentActive = this.activeTenant();
    if (!currentActive && mine.length > 0) {
      this.activeTenant.set(mine[0]);
    } else if (currentActive) {
      const refreshed = mergedMap.get(currentActive.id);
      if (refreshed) this.activeTenant.set(refreshed);
    }

    if (isSuperAdmin) {
      const fetchServerAdminData = async (): Promise<{
        stores: Tenant[];
        subscriptionRequests: SubscriptionRequest[];
        supportTickets: SupportTicket[];
        notifications: SuperAdminNotification[];
      }> => {
        try {
          let idToken = await this.fb.getFirebaseIdToken(false);
          if (!idToken) return { stores: [], subscriptionRequests: [], supportTickets: [], notifications: [] };
          let resp = await fetch('/api/v1/super-admin/tenants', {
            cache: 'no-store',
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (resp.status === 401 || resp.status === 403) {
            idToken = await this.fb.getFirebaseIdToken(true);
            if (idToken) {
              resp = await fetch('/api/v1/super-admin/tenants', {
                cache: 'no-store',
                headers: { Authorization: `Bearer ${idToken}` },
              });
            }
          }
          if (!resp.ok) return { stores: [], subscriptionRequests: [], supportTickets: [], notifications: [] };
          const payload = (await resp.json()) as {
            stores?: Tenant[];
            subscriptionRequests?: SubscriptionRequest[];
            supportTickets?: SupportTicket[];
            notifications?: SuperAdminNotification[];
          };
          return {
            stores: (payload.stores ?? []).map((s) => ({ ...s, storageSource: 'SERVER' as const })),
            subscriptionRequests: (payload.subscriptionRequests ?? []).map((req) => ({
              ...req,
              storageSource: 'SERVER' as const,
            })),
            supportTickets: (payload.supportTickets ?? []).map((tk) => ({
              ...tk,
              storageSource: 'SERVER' as const,
            })),
            notifications: (payload.notifications ?? []).map((n) => ({
              ...n,
              storageSource: 'SERVER' as const,
            })),
          };
        } catch {
          return { stores: [], subscriptionRequests: [], supportTickets: [], notifications: [] };
        }
      };
      const serverAdminPromise = fetchServerAdminData();

      const [tenants, allReqs, allTickets, allNotifs, allPkgs, allFeats, allThemes, allBlocks, allTuts, allChgs, serverData] =
        await Promise.all([
          this.fb.listDocs<Tenant>('tenants'),
          this.fb.listDocs<SubscriptionRequest>('subscriptionRequests'),
          this.fb.listDocs<SupportTicket>('supportTickets'),
          this.fb.listDocs<SuperAdminNotification>('superAdminNotifications').catch(() => [] as SuperAdminNotification[]),
          this.fb.listDocsFromServer<SubscriptionPackage>('packages'),
          this.fb.listDocs<PlatformFeature>('features'),
          this.fb.listDocs<ThemeTemplate>('themeTemplates'),
          this.fb.listDocs<ThemeBlock>('themeBlocks'),
          this.fb.listDocs<PlatformTutorial>('tutorials'),
          this.fb.listDocs<PlatformChangelog>('changelogs'),
          serverAdminPromise,
        ]);

      const combinedTenants = new Map<string, Tenant>();
      for (const t of tenants) {
        combinedTenants.set(t.id, { ...t, storageSource: 'FIRESTORE' });
      }
      for (const st of serverData.stores) {
        if (!combinedTenants.has(st.id)) {
          combinedTenants.set(st.id, { ...st, storageSource: 'SERVER' });
        }
      }
      this.allTenants.set(Array.from(combinedTenants.values()));

      const combinedReqs = new Map<string, SubscriptionRequest>();
      for (const req of allReqs) {
        combinedReqs.set(req.id, { ...req, storageSource: 'FIRESTORE' });
      }
      for (const sReq of serverData.subscriptionRequests) {
        if (!combinedReqs.has(sReq.id)) {
          combinedReqs.set(sReq.id, { ...sReq, storageSource: 'SERVER' });
        }
      }
      const sortedReqs = Array.from(combinedReqs.values()).sort((a, b) => {
        if (a.status === 'PENDING_REVIEW' && b.status !== 'PENDING_REVIEW') return -1;
        if (b.status === 'PENDING_REVIEW' && a.status !== 'PENDING_REVIEW') return 1;
        return 0;
      });
      this.subscriptionRequests.set(sortedReqs);

      const combinedTickets = new Map<string, SupportTicket>();
      for (const tk of allTickets) {
        combinedTickets.set(tk.id, { ...tk, storageSource: 'FIRESTORE' });
      }
      for (const sTk of serverData.supportTickets) {
        if (!combinedTickets.has(sTk.id)) {
          combinedTickets.set(sTk.id, { ...sTk, storageSource: 'SERVER' });
        }
      }
      this.supportTickets.set(Array.from(combinedTickets.values()));

      this.firestoreSuperAdminAlertsCache = allNotifs.map((n) => ({ ...n, storageSource: 'FIRESTORE' }));
      this.serverSuperAdminAlertsCache = serverData.notifications.map((n) => ({ ...n, storageSource: 'SERVER' }));
      this.recomputeMergedSuperAdminNotifications();
      this.startSuperAdminRealtimeSync();

      if (allPkgs.length) this.packages.set([...allPkgs].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)));
      if (allFeats.length) this.features.set([...allFeats].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)));
      if (allThemes.length) this.themes.set(allThemes);
      if (allBlocks.length) this.blocks.set(allBlocks);
      if (allTuts.length) this.tutorials.set([...allTuts].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)));
      if (allChgs.length) this.changelogs.set([...allChgs].sort((a, b) => b.version.localeCompare(a.version)));
    } else {
      this.stopSuperAdminRealtimeSync();
      const [myReqs, myTickets] = await Promise.all([
        this.fb.listDocs<SubscriptionRequest>('subscriptionRequests', where('requesterUid', '==', uid)),
        this.fb.listDocs<SupportTicket>('supportTickets', where('authorUid', '==', uid)),
      ]);
      this.subscriptionRequests.set(myReqs);
      this.supportTickets.set(myTickets);
      this.superAdminNotifications.set([]);
    }
    } finally {
      this.userContextReady.set(true);
    }
  }

  private toTimestampMs(raw: unknown): number {
    if (!raw) return 0;
    if (typeof raw === 'string') {
      const parsed = Date.parse(raw);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    if (typeof raw === 'number') return raw;
    if (typeof raw === 'object' && raw !== null) {
      const maybeTs = raw as { toMillis?: () => number; seconds?: number };
      if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
      if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
    }
    return 0;
  }

  private recomputeMergedSuperAdminNotifications(): void {
    const merged = new Map<string, SuperAdminNotification>();
    for (const n of this.firestoreSuperAdminAlertsCache) {
      merged.set(n.id, { ...n, storageSource: 'FIRESTORE' });
    }
    for (const n of this.serverSuperAdminAlertsCache) {
      if (!merged.has(n.id)) {
        merged.set(n.id, { ...n, storageSource: 'SERVER' });
      }
    }
    const sorted = Array.from(merged.values()).sort(
      (a, b) => this.toTimestampMs(b.createdAt) - this.toTimestampMs(a.createdAt),
    );
    this.superAdminNotifications.set(sorted);
  }

  private stopSuperAdminRealtimeSync(): void {
    this.unsubSuperAdminNotifs?.();
    this.unsubSuperAdminNotifs = null;
    if (this.serverAdminSyncTimer) {
      clearInterval(this.serverAdminSyncTimer);
      this.serverAdminSyncTimer = null;
    }
  }

  private startSuperAdminRealtimeSync(): void {
    if (!isPlatformBrowser(this.platformId) || !this.fb.isSuperAdmin()) return;
    if (!this.unsubSuperAdminNotifs && this.fb.isFirebaseNativeAuth()) {
      this.unsubSuperAdminNotifs = this.fb.subscribeCollection<SuperAdminNotification>(
        'superAdminNotifications',
        [],
        (items) => {
          this.firestoreSuperAdminAlertsCache = items.map((n) => ({ ...n, storageSource: 'FIRESTORE' }));
          this.recomputeMergedSuperAdminNotifications();
        },
        () => {
          // Ignore transient listener disconnect
        },
      );
    }
    if (!this.serverAdminSyncTimer) {
      this.serverAdminSyncTimer = setInterval(() => {
        if (this.fb.isSuperAdmin()) {
          void this.refreshServerSuperAdminNotifications();
        }
      }, 20000);
    }
  }

  async refreshServerSuperAdminNotifications(): Promise<void> {
    if (!this.fb.isSuperAdmin()) return;
    try {
      const idToken = await this.fb.getFirebaseIdToken(false);
      if (!idToken) return;
      const resp = await fetch('/api/v1/super-admin/notifications', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!resp.ok) return;
      const payload = (await resp.json()) as { notifications?: SuperAdminNotification[] };
      this.serverSuperAdminAlertsCache = (payload.notifications ?? []).map((n) => ({
        ...n,
        storageSource: 'SERVER' as const,
      }));
      this.recomputeMergedSuperAdminNotifications();
    } catch {
      // Non-blocking poll
    }
  }

  async emitSuperAdminAlert(params: {
    type: SuperAdminNotificationType;
    title: string;
    body: string;
    tenantId: string;
    tenantName: string;
    targetTab: SuperAdminTargetTab;
  }): Promise<void> {
    const user = this.fb.currentUser();
    if (!user || !user.emailVerified || !this.fb.isFirebaseNativeAuth()) return;
    const id = `san_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await this.fb.setDocData(
        'superAdminNotifications',
        id,
        {
          id,
          type: params.type,
          title: params.title.trim().slice(0, 140),
          body: params.body.trim().slice(0, 320),
          tenantId: params.tenantId.trim().slice(0, 128),
          tenantName: params.tenantName.trim().slice(0, 100),
          actorUid: user.uid,
          targetTab: params.targetTab,
          isRead: false,
          createdAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    } catch {
      // Best-effort platform alert must never block merchant flows
    }
  }

  async markSuperAdminNotificationRead(n: SuperAdminNotification): Promise<void> {
    if (n.isRead) return;
    this.superAdminNotifications.update((list) =>
      list.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)),
    );
    this.firestoreSuperAdminAlertsCache = this.firestoreSuperAdminAlertsCache.map((item) =>
      item.id === n.id ? { ...item, isRead: true } : item,
    );
    this.serverSuperAdminAlertsCache = this.serverSuperAdminAlertsCache.map((item) =>
      item.id === n.id ? { ...item, isRead: true } : item,
    );

    if (n.storageSource === 'SERVER') {
      const token = await this.fb.getFirebaseIdToken(false);
      if (token) {
        void fetch(`/api/v1/super-admin/notifications/${encodeURIComponent(n.id)}/read`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => undefined);
      }
      return;
    }
    await this.fb.updateDocData('superAdminNotifications', n.id, { isRead: true }).catch(() => undefined);
  }

  async markSuperAdminNotificationsRead(items: SuperAdminNotification[]): Promise<void> {
    const unread = items.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    const idSet = new Set(unread.map((n) => n.id));
    this.superAdminNotifications.update((list) =>
      list.map((item) => (idSet.has(item.id) ? { ...item, isRead: true } : item)),
    );
    this.firestoreSuperAdminAlertsCache = this.firestoreSuperAdminAlertsCache.map((item) =>
      idSet.has(item.id) ? { ...item, isRead: true } : item,
    );
    this.serverSuperAdminAlertsCache = this.serverSuperAdminAlertsCache.map((item) =>
      idSet.has(item.id) ? { ...item, isRead: true } : item,
    );

    const serverIds = unread.filter((n) => n.storageSource === 'SERVER').map((n) => n.id);
    const firestoreItems = unread.filter((n) => n.storageSource !== 'SERVER');

    if (serverIds.length > 0) {
      const token = await this.fb.getFirebaseIdToken(false);
      if (token) {
        void fetch('/api/v1/super-admin/notifications/bulk-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'mark_read', ids: serverIds }),
        }).catch(() => undefined);
      }
    }
    if (firestoreItems.length > 0) {
      await Promise.all(
        firestoreItems.map((n) =>
          this.fb.updateDocData('superAdminNotifications', n.id, { isRead: true }).catch(() => undefined),
        ),
      );
    }
  }

  async markAllSuperAdminNotificationsRead(): Promise<void> {
    await this.markSuperAdminNotificationsRead(this.superAdminNotifications());
  }

  async deleteSuperAdminNotification(n: SuperAdminNotification): Promise<void> {
    await this.deleteSuperAdminNotifications([n]);
  }

  async deleteSuperAdminNotifications(items: SuperAdminNotification[]): Promise<void> {
    if (items.length === 0) return;
    const idSet = new Set(items.map((n) => n.id));
    this.superAdminNotifications.update((list) => list.filter((item) => !idSet.has(item.id)));
    this.firestoreSuperAdminAlertsCache = this.firestoreSuperAdminAlertsCache.filter((item) => !idSet.has(item.id));
    this.serverSuperAdminAlertsCache = this.serverSuperAdminAlertsCache.filter((item) => !idSet.has(item.id));

    const serverIds = items.filter((n) => n.storageSource === 'SERVER').map((n) => n.id);
    const firestoreItems = items.filter((n) => n.storageSource !== 'SERVER');

    if (serverIds.length > 0) {
      const token = await this.fb.getFirebaseIdToken(false);
      if (token) {
        void fetch('/api/v1/super-admin/notifications/bulk-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'delete', ids: serverIds }),
        }).catch(() => undefined);
      }
    }
    if (firestoreItems.length > 0) {
      await Promise.all(
        firestoreItems.map((n) =>
          this.fb.deleteDocData('superAdminNotifications', n.id).catch(() => undefined),
        ),
      );
    }
  }

  selectActiveTenant(tenant: Tenant): void {
    this.activeTenant.set(tenant);
  }

  hasFeature(featureKey: string): boolean {
    return this.effectiveFeatureKeys().has(featureKey);
  }

  async createStore(params: {
    storeName: string;
    slugInput: string;
    packageId: string;
    ownerPhone: string;
    seedSampleCatalog: boolean;
    isFreeTrial?: boolean;
    billingCycleMonths?: BillingCycleMonths;
    payment?: {
      paymentMethod: 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER';
      senderPhone: string;
      trxId: string;
    };
  }): Promise<Tenant> {
    const user = this.fb.currentUser();
    if (!user || !user.emailVerified || !user.email) {
      throw new Error('Please verify your email address first before creating a store.');
    }

    const slug = sanitizeId(params.slugInput || params.storeName);
    if (slug.length < 2) {
      throw new Error('Store URL slug must be at least 2 alphanumeric characters.');
    }

    const wantsTrial =
      params.isFreeTrial !== undefined
        ? params.isFreeTrial && this.freeTrialEnabled()
        : this.isPackageTrialEligible(params.packageId);

    const effectivePkgId = wantsTrial ? this.trialPackageId() : params.packageId;
    const pkg = this.packages().find((p) => p.id === effectivePkgId) ?? this.packages()[0];
    const resolvedPackageId = pkg?.id ?? effectivePkgId ?? 'starter';
    const eligibleForFreeTrial = wantsTrial && this.isPackageTrialEligible(resolvedPackageId);
    const cycleMonths: BillingCycleMonths = params.billingCycleMonths ?? 1;
    const cyclePricing = computeCyclePricing(pkg, cycleMonths);

    if (!eligibleForFreeTrial) {
      const trx = params.payment?.trxId?.trim() ?? '';
      if (trx.length < 4) {
        throw new Error(
          `Subscription fee (৳${cyclePricing.totalBdt}) is required for ${pkg?.name ?? resolvedPackageId}. Please enter your payment Transaction ID.`,
        );
      }
    }

    const nativeAuth = this.fb.isFirebaseNativeAuth();
    // Ensure unique slug using direct doc get (never unfiltered `tenants` list query)
    const baseSlug = slug.slice(0, 58);
    let uniqueSlug = slug;
    let tenantId = `store_${uniqueSlug}`;

    if (nativeAuth) {
      let candidateTaken = await this.fb.getDocDataFromServer<Tenant>('tenants', tenantId);
      for (let attempt = 0; attempt < 3 && candidateTaken; attempt++) {
        const suffix = `${Date.now().toString().slice(-4)}${attempt > 0 ? attempt : ''}`;
        uniqueSlug = `${baseSlug}-${suffix}`;
        tenantId = `store_${uniqueSlug}`;
        candidateTaken = await this.fb.getDocDataFromServer<Tenant>('tenants', tenantId);
      }
      if (candidateTaken) {
        throw new Error('This Store URL slug is already taken. Please try another slug.');
      }

      const pkgDoc = await this.fb.getDocDataFromServer<SubscriptionPackage>('packages', resolvedPackageId);
      if (!pkgDoc) {
        if (this.fb.isSuperAdmin()) {
          await this.bootstrapPlatformCatalog();
        } else {
          throw new Error(
            `Platform package catalog (${resolvedPackageId}) is not initialized in Firestore yet. Sign in once with the Super Admin account and click "Sync Default Catalog", then retry.`,
          );
        }
      }
    } else if (this.myTenants().some((t) => t.slug === slug)) {
      uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
      tenantId = `store_${uniqueSlug}`;
    }

    const trialDuration = this.trialDays();
    const trialExpiresAtIso = new Date(Date.now() + trialDuration * 86_400_000).toISOString();
    const tenantPayload: Record<string, unknown> = {
      id: tenantId,
      name: params.storeName.trim().slice(0, 80),
      slug: uniqueSlug,
      customDomain: '',
      domainVerified: false,
      ownerUid: user.uid,
      staffUids: [user.uid],
      packageId: resolvedPackageId,
      packageName: pkg?.name ?? 'Starter',
      subscriptionStatus: eligibleForFreeTrial ? 'TRIAL' : 'EXPIRED',
      subscriptionDaysLeft: eligibleForFreeTrial ? trialDuration : 0,
      ...(eligibleForFreeTrial ? { subscriptionExpiresAt: trialExpiresAtIso } : {}),
      billingCycleMonths: eligibleForFreeTrial ? 1 : cycleMonths,
      grantedFeatures: [],
      revokedFeatures: [],
      unlockedThemeIds: [],
      unlockedBlockIds: [],
      themeConfig: {
        ...DEFAULT_THEME_CONFIG,
        heroTitle: `${params.storeName.trim()} — Curated Bangladesh Commerce`,
      },
      storeFontEn: 'Plus Jakarta Sans',
      storeFontBn: 'Hind Siliguri',
      currencySymbol: '৳',
      deliveryConfig: {
        insideDhakaCharge: 60,
        outsideDhakaCharge: 120,
        freeDeliveryAbove: 2500,
        estimatedDaysInside: '24–48 Hours',
        estimatedDaysOutside: '2–4 Days',
      },
      paymentMethodsPublic: {
        codEnabled: true,
        bkashEnabled: true,
        nagadEnabled: true,
        sslcommerzEnabled: false,
        advanceDeliveryOnlyOnHighRisk: true,
      },
      orderSettings: {
        autoConfirm: false,
        duplicateGuardMinutes: 15,
        preOrderEnabled: true,
      },
      productSettings: {
        defaultLowStockThreshold: 5,
        allowOutOfStockOrder: false,
      },
      invoiceSettings: {
        prefix: uniqueSlug.toUpperCase().slice(0, 4),
        footerNote: 'Thank you for shopping with us. 7-day easy exchange policy.',
      },
      chatWidgetConfig: {
        whatsappNumber: params.ownerPhone || '01700000000',
        messengerPageId: '',
        externalDeskUrl: 'https://desk.ecomsentrix.com/widget',
      },
      pixelPublicConfig: {
        pixelId: '',
        isolateModeEnabled: true,
        delayCapiUntil: 'order_confirm',
      },
      fraudPublicConfig: {
        enabled: true,
        autoCheckOnCheckout: true,
        minSafeSuccessRate: 65,
        blockHighRiskCod: false,
        autoHoldBelowRate: 45,
        duplicateCooldownMinutes: 15,
        blockedHashes: [],
      },
      marketingConfig: {
        tiktokPixelId: '',
        tiktokTestMode: false,
        gtmContainerId: '',
        gtmManageMetaPixel: false,
        facebookCatalogEnabled: true,
        googleSiteVerification: '',
        socialLoginGoogleEnabled: true,
        socialLoginFacebookAppId: '',
      },
      active: eligibleForFreeTrial,
      createdAt: nativeAuth ? this.fb.serverTime() : new Date().toISOString(),
      updatedAt: nativeAuth ? this.fb.serverTime() : new Date().toISOString(),
    };

    if (!nativeAuth) {
      const token = this.fb.authBearerToken();
      if (!token) {
        throw new Error('Session expired. Please sign in again.');
      }
      const resp = await fetch('/api/v1/merchant/stores', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenant: tenantPayload,
          subscriptionMode: eligibleForFreeTrial ? 'TRIAL' : 'PAID_PENDING',
        }),
      });
      const data = (await resp.json()) as { store?: Tenant; error?: string };
      if (!resp.ok || !data.store) {
        throw new Error(data.error || 'Unable to provision store.');
      }
      const createdStore: Tenant = { ...data.store, storageSource: 'SERVER' };
      this.myTenants.update((list) => [createdStore, ...list.filter((t) => t.id !== createdStore.id)]);
      this.activeTenant.set(createdStore);

      if (!eligibleForFreeTrial && params.payment) {
        await this.submitSubscriptionRequest({
          tenant: createdStore,
          requestType: 'PACKAGE_UPGRADE',
          targetKey: resolvedPackageId,
          targetLabel: `${pkg?.name ?? resolvedPackageId} (${cycleMonths}m)`,
          amountBdt: cyclePricing.totalBdt,
          paymentMethod: params.payment.paymentMethod,
          trxId: params.payment.trxId,
          senderPhone: params.payment.senderPhone,
          billingCycleMonths: cycleMonths,
        });
      }
      return createdStore;
    }

    await this.fb.setDocData('tenants', tenantId, tenantPayload, OperationType.CREATE);

    // Owner member record
    await this.fb.setDocData(
      `tenants/${tenantId}/members`,
      user.uid,
      {
        uid: user.uid,
        tenantId,
        ownerUid: user.uid,
        displayName: (user.displayName || params.storeName || 'Store Owner').trim().slice(0, 80) || 'Store Owner',
        email: user.email,
        role: 'OWNER',
        status: 'ACTIVE',
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    // Isolated secrets sub-doc
    await this.fb.setDocData(
      `tenants/${tenantId}/private`,
      'secrets',
      {
        tenantId,
        ownerUid: user.uid,
        ownerEmail: user.email,
        ownerPhone: params.ownerPhone || '',
        fraudApiKey: '',
        steadfastApiKey: '',
        steadfastSecretKey: '',
        pathaoClientId: '',
        pathaoClientSecret: '',
        bkashAppKey: '',
        bkashAppSecret: '',
        nagadMerchantId: '',
        sslcommerzStoreId: '',
        smsApiKey: '',
        smsSenderId: '',
        metaCapiAccessToken: '',
        metaTestEventCode: '',
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );

    if (params.seedSampleCatalog) {
      await this.seedInitialStoreCatalog(tenantId, user.uid, eligibleForFreeTrial);
    }

    if (!eligibleForFreeTrial && params.payment) {
      const subId = `sub_${Date.now()}`;
      await this.fb.setDocData(
        'subscriptionRequests',
        subId,
        {
          id: subId,
          tenantId,
          tenantName: params.storeName.trim().slice(0, 80),
          requesterUid: user.uid,
          requestType: 'PACKAGE_UPGRADE',
          targetKey: resolvedPackageId,
          targetLabel: `${pkg?.name ?? resolvedPackageId} (${cycleMonths}m)`,
          amountBdt: cyclePricing.totalBdt,
          paymentMethod: params.payment.paymentMethod,
          trxId: params.payment.trxId.trim(),
          senderPhone: params.payment.senderPhone.trim(),
          billingCycleMonths: cycleMonths,
          status: 'PENDING_REVIEW',
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }

    await this.emitSuperAdminAlert({
      type: 'NEW_STORE',
      title: `New Store Registered: ${params.storeName.trim()}`,
      body: `/${uniqueSlug} registered (${eligibleForFreeTrial ? `${trialDuration}-Day Free Trial` : `Paid Pending Review · ${pkg?.name ?? resolvedPackageId}`}) by ${user.email}.`,
      tenantId,
      tenantName: params.storeName.trim().slice(0, 80),
      targetTab: 'tenants',
    });

    if (!eligibleForFreeTrial && params.payment) {
      await this.emitSuperAdminAlert({
        type: 'BILLING_REQUEST',
        title: `Billing Request: ${params.storeName.trim()} (৳${cyclePricing.totalBdt})`,
        body: `${pkg?.name ?? resolvedPackageId} (${cycleMonths}m) via ${params.payment.paymentMethod} · TrxID: ${params.payment.trxId.trim()}`,
        tenantId,
        tenantName: params.storeName.trim().slice(0, 80),
        targetTab: 'billing',
      });
    }

    await this.refreshUserContext(user.uid, this.fb.isSuperAdmin());
    const created = this.myTenants().find((t) => t.id === tenantId);
    if (created) {
      this.activeTenant.set(created);
      return created;
    }
    throw new Error('Store provisioned, reload to inspect.');
  }

  async submitSubscriptionRequest(params: {
    tenant: Tenant;
    requestType: 'PACKAGE_UPGRADE' | 'FEATURE_UNLOCK' | 'THEME_UNLOCK' | 'BLOCK_UNLOCK';
    targetKey: string;
    targetLabel: string;
    amountBdt: number;
    paymentMethod: 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY';
    trxId: string;
    senderPhone: string;
    billingCycleMonths?: number;
  }): Promise<void> {
    const user = this.fb.currentUser();
    if (!user || !user.emailVerified) {
      throw new Error('Please verify your email first.');
    }

    const safeCycleMonths =
      typeof params.billingCycleMonths === 'number' && params.billingCycleMonths >= 1 && params.billingCycleMonths <= 36
        ? Math.floor(params.billingCycleMonths)
        : undefined;

    if (!this.fb.isFirebaseNativeAuth() || params.tenant.storageSource === 'SERVER') {
      const token = this.fb.authBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const resp = await fetch('/api/v1/merchant/subscription-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId: params.tenant.id,
          requestType: params.requestType,
          targetKey: params.targetKey,
          targetLabel: params.targetLabel,
          amountBdt: params.amountBdt,
          paymentMethod: params.paymentMethod,
          trxId: params.trxId.trim(),
          senderPhone: params.senderPhone.trim(),
          ...(safeCycleMonths ? { billingCycleMonths: safeCycleMonths } : {}),
        }),
      });
      const data = (await resp.json()) as { request?: SubscriptionRequest; error?: string };
      if (!resp.ok || !data.request) {
        throw new Error(data.error || 'Unable to submit subscription payment.');
      }
      this.subscriptionRequests.update((list) => [data.request!, ...list]);
      return;
    }

    const subId = `sub_${Date.now()}`;
    await this.fb.setDocData(
      'subscriptionRequests',
      subId,
      {
        id: subId,
        tenantId: params.tenant.id,
        tenantName: params.tenant.name,
        requesterUid: user.uid,
        requestType: params.requestType,
        targetKey: params.targetKey,
        targetLabel: params.targetLabel,
        amountBdt: params.amountBdt,
        paymentMethod: params.paymentMethod,
        trxId: params.trxId.trim(),
        senderPhone: params.senderPhone.trim(),
        ...(safeCycleMonths ? { billingCycleMonths: safeCycleMonths } : {}),
        status: 'PENDING_REVIEW',
        createdAt: this.fb.serverTime(),
        updatedAt: this.fb.serverTime(),
      },
      OperationType.CREATE,
    );
    await this.emitSuperAdminAlert({
      type: 'BILLING_REQUEST',
      title: `Billing Request: ${params.tenant.name} (৳${params.amountBdt})`,
      body: `${params.targetLabel || params.targetKey} via ${params.paymentMethod} · TrxID: ${params.trxId.trim()}`,
      tenantId: params.tenant.id,
      tenantName: params.tenant.name,
      targetTab: 'billing',
    });
    await this.refreshUserContext(user.uid, this.fb.isSuperAdmin());
  }

  async seedInitialStoreCatalog(tenantId: string, ownerUid: string, includeSampleOrders = true): Promise<void> {
    const categories: Omit<StoreCategory, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'cat_menswear',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Artisan Menswear',
        slug: 'artisan-menswear',
        imageUrl: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        priority: 1,
        active: true,
      },
      {
        id: 'cat_watches',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Timepieces',
        slug: 'timepieces',
        imageUrl: '/src/assets/images/product_watch_chronograph_1795042506793.jpg',
        priority: 2,
        active: true,
      },
      {
        id: 'cat_leather',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Leather Goods',
        slug: 'leather-goods',
        imageUrl: '/src/assets/images/product_leather_bag_1795042507765.jpg',
        priority: 3,
        active: true,
      },
    ];

    for (const cat of categories) {
      await this.fb.setDocData(
        `tenants/${tenantId}/categories`,
        cat.id,
        { ...cat, createdAt: this.fb.serverTime(), updatedAt: this.fb.serverTime() },
        OperationType.CREATE,
      );
    }

    const products: Omit<StoreProduct, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'prod_panjabi_navy',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Dhakai Combed Cotton Panjabi — Midnight Navy',
        slug: 'dhakai-cotton-panjabi-navy',
        categoryId: 'cat_menswear',
        categoryName: 'Artisan Menswear',
        sku: 'PNJ-NVY-01',
        regularPrice: 2650,
        salePrice: 2150,
        purchaseCost: 1180,
        stockQty: 42,
        openingStock: 42,
        lowStockThreshold: 6,
        desktopImage: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        description: '100% long-staple Egyptian cotton Panjabi with subtle tonal collar embroidery and horn buttons.',
        tags: ['Eid Collection', 'Cotton'],
        variants: [
          { sku: 'PNJ-NVY-M', size: 'M (40)', color: 'Navy', price: 2150, stock: 16 },
          { sku: 'PNJ-NVY-L', size: 'L (42)', color: 'Navy', price: 2150, stock: 18 },
          { sku: 'PNJ-NVY-XL', size: 'XL (44)', color: 'Navy', price: 2150, stock: 8 },
        ],
        status: 'ACTIVE',
      },
      {
        id: 'prod_watch_steel',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Kotha Minimalist Brushed-Steel Watch',
        slug: 'kotha-brushed-steel-watch',
        categoryId: 'cat_watches',
        categoryName: 'Timepieces',
        sku: 'WTC-STL-04',
        regularPrice: 4200,
        salePrice: 3490,
        purchaseCost: 2050,
        stockQty: 18,
        openingStock: 18,
        lowStockThreshold: 4,
        desktopImage: '/src/assets/images/product_watch_chronograph_1795042506793.jpg',
        description: '316L brushed stainless steel 40mm case with sapphire mineral crystal and calfskin leather strap.',
        tags: ['Bestseller', 'Gift'],
        variants: [
          { sku: 'WTC-STL-BRN', size: '40mm', color: 'Espresso Strap', price: 3490, stock: 18 },
        ],
        status: 'ACTIVE',
      },
      {
        id: 'prod_leather_bag',
        tenantId,
        ownerUid,
        staffUids: [ownerUid],
        name: 'Savar Full-Grain Crossbody Messenger',
        slug: 'savar-leather-crossbody',
        categoryId: 'cat_leather',
        categoryName: 'Leather Goods',
        sku: 'LTH-MSG-09',
        regularPrice: 3800,
        salePrice: 3250,
        purchaseCost: 1750,
        stockQty: 14,
        openingStock: 14,
        lowStockThreshold: 5,
        desktopImage: '/src/assets/images/product_leather_bag_1795042507765.jpg',
        description: 'Vegetable-tanned Bangladeshi full-grain leather crossbody messenger fitted with solid brass buckles.',
        tags: ['Handcrafted', 'Leather'],
        variants: [
          { sku: 'LTH-MSG-ESP', size: '11-inch', color: 'Espresso', price: 3250, stock: 14 },
        ],
        status: 'ACTIVE',
      },
    ];

    for (const prod of products) {
      await this.fb.setDocData(
        `tenants/${tenantId}/products`,
        prod.id,
        { ...prod, createdAt: this.fb.serverTime(), updatedAt: this.fb.serverTime() },
        OperationType.CREATE,
      );
    }

    if (!includeSampleOrders) {
      return;
    }

    // Create 2 realistic sample orders (one normal, one suspicious repeat) so Dashboard & Orders work immediately
    const order1: Omit<StoreOrder, 'createdAt' | 'updatedAt'> = {
      id: 'ord_1001',
      tenantId,
      ownerUid,
      staffUids: [ownerUid],
      orderNumber: 'ORD-1001',
      customerName: 'Tanvir Ahmed',
      customerPhone: '01711223344',
      customerAddress: 'House 14, Road 6, Dhanmondi, Dhaka',
      deliveryZone: 'INSIDE_DHAKA',
      isRepeatCustomer: false,
      previousOrderCount: 0,
      fraudSuccessRate: 94,
      fraudRiskLevel: 'LOW',
      items: [
        {
          productId: 'prod_panjabi_navy',
          name: 'Dhakai Combed Cotton Panjabi — Midnight Navy',
          sku: 'PNJ-NVY-L',
          variantLabel: 'L (42) / Navy',
          qty: 1,
          unitCostSnapshot: 1180,
          unitSaleSnapshot: 2150,
          imageUrl: '/src/assets/images/product_panjabi_navy_1795042507249.jpg',
        },
      ],
      subtotalCostSnapshot: 1180,
      subtotalSaleSnapshot: 2150,
      deliveryCharge: 60,
      discount: 0,
      grandTotal: 2210,
      paymentMethod: 'COD',
      paymentStatus: 'UNPAID',
      orderStatus: 'PENDING',
      isRead: false,
      isPreOrder: false,
      note: 'Call before delivery after 3 PM.',
    };

    const order2: Omit<StoreOrder, 'createdAt' | 'updatedAt'> = {
      id: 'ord_1002',
      tenantId,
      ownerUid,
      staffUids: [ownerUid],
      orderNumber: 'ORD-1002',
      customerName: 'Nusrat Jahan',
      customerPhone: '01819556679',
      customerAddress: 'Agrabad Access Road, Chattogram',
      deliveryZone: 'OUTSIDE_DHAKA',
      isRepeatCustomer: true,
      previousOrderCount: 3,
      fraudSuccessRate: 52,
      fraudRiskLevel: 'HIGH',
      items: [
        {
          productId: 'prod_watch_steel',
          name: 'Kotha Minimalist Brushed-Steel Watch',
          sku: 'WTC-STL-BRN',
          variantLabel: '40mm / Espresso',
          qty: 1,
          unitCostSnapshot: 2050,
          unitSaleSnapshot: 3490,
          imageUrl: '/src/assets/images/product_watch_chronograph_1795042506793.jpg',
        },
      ],
      subtotalCostSnapshot: 2050,
      subtotalSaleSnapshot: 3490,
      deliveryCharge: 120,
      discount: 0,
      grandTotal: 3610,
      paymentMethod: 'BKASH',
      paymentStatus: 'PARTIAL_ADVANCE',
      orderStatus: 'PENDING',
      isRead: false,
      isPreOrder: false,
      note: 'Advance ৳120 collected due to high cancel ratio.',
    };

    for (const ord of [order1, order2]) {
      const eventTimeIso = new Date().toISOString();
      await this.fb.setDocData(
        `tenants/${tenantId}/orders`,
        ord.id,
        { ...ord, createdAt: this.fb.serverTime(), updatedAt: this.fb.serverTime() },
        OperationType.CREATE,
      );
      await this.fb.setDocData(
        `tenants/${tenantId}/pixelIsolateEvents`,
        `px_${ord.id}`,
        {
          id: `px_${ord.id}`,
          tenantId,
          ownerUid,
          staffUids: [ownerUid],
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          pixelId: '',
          eventName: 'Purchase',
          eventId: `meta_purchase:${tenantId}:${ord.id}`,
          eventValue: ord.grandTotal,
          currency: 'BDT',
          status: 'held',
          isolationEnabled: true,
          delayCapiUntil: 'order_confirm',
          customerName: ord.customerName,
          customerPhone: ord.customerPhone,
          eventTime: eventTimeIso,
          retryCount: 0,
          dispatchAttempts: [],
          lastResponse: 'Held by Meta Pixel Isolate until Order Confirmed milestone.',
          createdAt: this.fb.serverTime(),
          updatedAt: this.fb.serverTime(),
        },
        OperationType.CREATE,
      );
    }
  }

  /**
   * Super Admin action: bootstraps initial Packages, 22 Features, 2 Themes, 16 Plug & Play Blocks,
   * Global CMS & Fonts in Firestore.
   */
  async bootstrapPlatformCatalog(): Promise<void> {
    if (!this.fb.isSuperAdmin()) {
      throw new Error('Only Super Admin can bootstrap platform catalog.');
    }
    this.seeding.set(true);
    try {
      const defaultSettings = {
        id: 'global',
        brandName: 'Ecomsentrix',
        tagline: 'Bangladesh Multi-Tenant E-Commerce & Store Admin SaaS',
        heroTitle: 'Launch, Protect & Scale Your Bangladesh E-Commerce Brand',
        heroSubtitle:
          'Stop losing money to fake COD orders and wasted ad spend. Get a 62-module Store Admin PWA, Live Courier Fraud Checker, Meta Pixel Isolate, and Plug & Play storefront themes in one platform.',
        heroCtaText: 'Create Your Store Free',
        adminVersion: 'v1.1.0',
        lastUpdatedLabel: '20 Nov 2026',
        platformEnFontId: 'en_plus_jakarta',
        platformBnFontId: 'bn_anek_bangla',
        platformEnFontFamily: 'Plus Jakarta Sans',
        platformBnFontFamily: 'Anek Bangla',
        platformEnFontUrl:
          'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
        platformBnFontUrl:
          'https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400;500;600;700&display=swap',
        primaryColor: '#032679',
        accentColor: '#f37700',
        menuActiveColor: '#032679',
        menuBorderRadiusPx: 11,
        buttonEffectEnabled: true,
        buttonEffectStyle: 'RISING_BUBBLES' as const,
        manualBkashNumber: '01700-000111',
        manualNagadNumber: '01800-000222',
        supportWhatsapp: '01700000111',
        freeTrialEnabled: true,
        trialPackageId: 'starter',
        trialDays: 14,
        gracePeriodEnabled: true,
        gracePeriodDays: 2,
      };

      const existingSettings = await this.fb.getDocDataFromServer<PlatformSettings>('platformSettings', 'global');
      await this.fb.setDocData('platformSettings', 'global', {
        id: 'global',
        brandName: (existingSettings?.brandName?.trim() || defaultSettings.brandName).slice(0, 80),
        tagline: (existingSettings?.tagline?.trim() || defaultSettings.tagline).slice(0, 180),
        heroTitle: (existingSettings?.heroTitle?.trim() || defaultSettings.heroTitle).slice(0, 160),
        heroSubtitle: (existingSettings?.heroSubtitle?.trim() || defaultSettings.heroSubtitle).slice(0, 360),
        heroCtaText: (existingSettings?.heroCtaText?.trim() || defaultSettings.heroCtaText).slice(0, 48),
        adminVersion: (existingSettings?.adminVersion?.trim() || defaultSettings.adminVersion).slice(0, 24),
        lastUpdatedLabel: (existingSettings?.lastUpdatedLabel?.trim() || defaultSettings.lastUpdatedLabel).slice(0, 32),
        platformEnFontId: (existingSettings?.platformEnFontId || defaultSettings.platformEnFontId).slice(0, 64),
        platformBnFontId: (existingSettings?.platformBnFontId || defaultSettings.platformBnFontId).slice(0, 64),
        platformEnFontFamily: (existingSettings?.platformEnFontFamily || defaultSettings.platformEnFontFamily).slice(0, 120),
        platformBnFontFamily: (existingSettings?.platformBnFontFamily || defaultSettings.platformBnFontFamily).slice(0, 120),
        platformEnFontUrl: (existingSettings?.platformEnFontUrl ?? defaultSettings.platformEnFontUrl).slice(0, 320),
        platformBnFontUrl: (existingSettings?.platformBnFontUrl ?? defaultSettings.platformBnFontUrl).slice(0, 320),
        primaryColor: (existingSettings?.primaryColor?.trim() || defaultSettings.primaryColor).slice(0, 24),
        accentColor: (existingSettings?.accentColor?.trim() || defaultSettings.accentColor).slice(0, 24),
        menuActiveColor: (
          existingSettings?.menuActiveColor?.trim() ||
          existingSettings?.primaryColor?.trim() ||
          defaultSettings.menuActiveColor
        ).slice(0, 24),
        menuBorderRadiusPx:
          typeof existingSettings?.menuBorderRadiusPx === 'number' &&
          Number.isFinite(existingSettings.menuBorderRadiusPx) &&
          existingSettings.menuBorderRadiusPx >= 0 &&
          existingSettings.menuBorderRadiusPx <= 999
            ? existingSettings.menuBorderRadiusPx
            : defaultSettings.menuBorderRadiusPx,
        buttonEffectEnabled:
          typeof existingSettings?.buttonEffectEnabled === 'boolean'
            ? existingSettings.buttonEffectEnabled
            : defaultSettings.buttonEffectEnabled,
        buttonEffectStyle: existingSettings?.buttonEffectStyle || defaultSettings.buttonEffectStyle,
        manualBkashNumber: (existingSettings?.manualBkashNumber ?? defaultSettings.manualBkashNumber).slice(0, 32),
        manualNagadNumber: (existingSettings?.manualNagadNumber ?? defaultSettings.manualNagadNumber).slice(0, 32),
        supportWhatsapp: (existingSettings?.supportWhatsapp ?? defaultSettings.supportWhatsapp).slice(0, 32),
        freeTrialEnabled:
          typeof existingSettings?.freeTrialEnabled === 'boolean'
            ? existingSettings.freeTrialEnabled
            : defaultSettings.freeTrialEnabled,
        trialPackageId: (existingSettings?.trialPackageId?.trim() || defaultSettings.trialPackageId).slice(0, 64),
        trialDays:
          typeof existingSettings?.trialDays === 'number' &&
          existingSettings.trialDays >= 1 &&
          existingSettings.trialDays <= 90
            ? existingSettings.trialDays
            : defaultSettings.trialDays,
        gracePeriodEnabled:
          typeof existingSettings?.gracePeriodEnabled === 'boolean'
            ? existingSettings.gracePeriodEnabled
            : defaultSettings.gracePeriodEnabled,
        gracePeriodDays:
          typeof existingSettings?.gracePeriodDays === 'number' &&
          existingSettings.gracePeriodDays >= 0 &&
          existingSettings.gracePeriodDays <= 30
            ? existingSettings.gracePeriodDays
            : defaultSettings.gracePeriodDays,
        updatedAt: this.fb.serverTime(),
      });

      const packages: Omit<SubscriptionPackage, 'createdAt' | 'updatedAt'>[] = [
        {
          id: 'starter',
          name: 'Starter Store',
          nameBn: 'নবযাত্রা প্যাক',
          icon: 'rocket_launch',
          audience: 'For early-stage F-commerce & boutique sellers',
          monthlyPriceBdt: 499,
          yearlyPriceBdt: 4990,
          productLimit: 100,
          monthlyOrderLimit: 500,
          staffLimit: 2,
          featureKeys: [
            'delivery_charge',
            'order_settings',
            'product_settings',
            'currency_country',
            'invoice_customizer',
            'chat_manage',
          ],
          isPopular: false,
          sortOrder: 1,
          buttonColorMode: 'GRADIENT',
          buttonColorStart: '#032679',
          buttonColorEnd: '#f37700',
          buttonBorderColor: '#fb923c',
          buttonBorderRadiusPx: 14,
          buttonEffectEnabled: true,
          buttonEffectStyle: 'RISING_BUBBLES',
          active: true,
        },
        {
          id: 'growth',
          name: 'Growth Commerce',
          nameBn: 'সমৃদ্ধি প্যাক',
          icon: 'workspace_premium',
          audience: 'For scaling D2C brands running Meta Ads & Courier',
          monthlyPriceBdt: 1299,
          yearlyPriceBdt: 12990,
          productLimit: 1500,
          monthlyOrderLimit: 5000,
          staffLimit: 6,
          featureKeys: [
            'delivery_charge',
            'order_settings',
            'product_settings',
            'currency_country',
            'invoice_customizer',
            'chat_manage',
            'live_fraud_checker',
            'fraud_ip_blocker',
            'courier_sync',
            'payment_gateways',
            'advance_payment',
            'sms_gateway',
            'meta_pixel_isolate',
            'facebook_catalog',
            'manage_offers',
            'product_reviews',
            'landing_page_builder',
            'custom_fonts',
          ],
          isPopular: true,
          sortOrder: 2,
          buttonColorMode: 'GRADIENT',
          buttonColorStart: '#5b21b6',
          buttonColorEnd: '#d946ef',
          buttonBorderColor: '#c084fc',
          buttonBorderRadiusPx: 14,
          buttonEffectEnabled: true,
          buttonEffectStyle: 'RISING_BUBBLES',
          active: true,
        },
        {
          id: 'enterprise',
          name: 'Enterprise OS',
          nameBn: 'দিগন্ত প্যাক',
          icon: 'diamond',
          audience: 'For high-volume brands with custom domains & ERP',
          monthlyPriceBdt: 2999,
          yearlyPriceBdt: 29990,
          productLimit: 25000,
          monthlyOrderLimit: 100000,
          staffLimit: 10,
          buttonColorMode: 'GRADIENT',
          buttonColorStart: '#0c4a6e',
          buttonColorEnd: '#0d9488',
          buttonBorderColor: '#38bdf8',
          buttonBorderRadiusPx: 14,
          buttonEffectEnabled: true,
          buttonEffectStyle: 'RISING_BUBBLES',
          featureKeys: [
            'delivery_charge',
            'order_settings',
            'product_settings',
            'currency_country',
            'invoice_customizer',
            'chat_manage',
            'live_fraud_checker',
            'fraud_ip_blocker',
            'courier_sync',
            'payment_gateways',
            'advance_payment',
            'sms_gateway',
            'meta_pixel_isolate',
            'facebook_catalog',
            'manage_offers',
            'product_reviews',
            'landing_page_builder',
            'custom_fonts',
            'custom_domain',
            'plug_play_themes',
            'tiktok_pixel',
            'gtm_datalayer',
            'social_login',
            'google_console',
            'accounts_erp_v2',
            'staff_management_office',
          ],
          isPopular: false,
          sortOrder: 3,
          active: true,
        },
      ];

      for (const pkg of packages) {
        const existingPkg = await this.fb.getDocDataFromServer<SubscriptionPackage>('packages', pkg.id);
        if (existingPkg) {
          // Non-destructive sync: preserve all Super Admin customized pricing, names, features,
          // and per-package button colors / corner roundness / animation styles.
          const mergedPkg: Record<string, unknown> = {
            name: existingPkg.name || pkg.name,
            nameBn: existingPkg.nameBn || pkg.nameBn,
            icon: existingPkg.icon || pkg.icon,
            audience: existingPkg.audience || pkg.audience,
            monthlyPriceBdt:
              typeof existingPkg.monthlyPriceBdt === 'number' ? existingPkg.monthlyPriceBdt : pkg.monthlyPriceBdt,
            yearlyPriceBdt:
              typeof existingPkg.yearlyPriceBdt === 'number' ? existingPkg.yearlyPriceBdt : pkg.yearlyPriceBdt,
            productLimit:
              typeof existingPkg.productLimit === 'number' ? existingPkg.productLimit : pkg.productLimit,
            monthlyOrderLimit:
              typeof existingPkg.monthlyOrderLimit === 'number'
                ? existingPkg.monthlyOrderLimit
                : pkg.monthlyOrderLimit,
            staffLimit: typeof existingPkg.staffLimit === 'number' ? existingPkg.staffLimit : pkg.staffLimit,
            featureKeys:
              Array.isArray(existingPkg.featureKeys) && existingPkg.featureKeys.length > 0
                ? existingPkg.featureKeys
                : pkg.featureKeys,
            isPopular: typeof existingPkg.isPopular === 'boolean' ? existingPkg.isPopular : pkg.isPopular,
            sortOrder: typeof existingPkg.sortOrder === 'number' ? existingPkg.sortOrder : pkg.sortOrder,
            buttonColorMode: existingPkg.buttonColorMode || pkg.buttonColorMode,
            buttonColorStart: existingPkg.buttonColorStart || pkg.buttonColorStart,
            buttonColorEnd: existingPkg.buttonColorEnd || pkg.buttonColorEnd,
            buttonBorderColor: existingPkg.buttonBorderColor || pkg.buttonBorderColor,
            buttonBorderRadiusPx:
              typeof existingPkg.buttonBorderRadiusPx === 'number' && Number.isFinite(existingPkg.buttonBorderRadiusPx)
                ? existingPkg.buttonBorderRadiusPx
                : pkg.buttonBorderRadiusPx,
            buttonEffectEnabled:
              typeof existingPkg.buttonEffectEnabled === 'boolean'
                ? existingPkg.buttonEffectEnabled
                : pkg.buttonEffectEnabled,
            buttonEffectStyle: existingPkg.buttonEffectStyle || pkg.buttonEffectStyle,
            active: typeof existingPkg.active === 'boolean' ? existingPkg.active : pkg.active,
            updatedAt: this.fb.serverTime(),
          };
          await this.fb.updateDocData('packages', pkg.id, mergedPkg);
        } else {
          await this.fb.setDocData(
            'packages',
            pkg.id,
            {
              ...pkg,
              createdAt: this.fb.serverTime(),
              updatedAt: this.fb.serverTime(),
            },
            OperationType.CREATE,
          );
        }
      }

      const features: Omit<PlatformFeature, 'updatedAt'>[] = [
        {
          key: 'delivery_charge',
          name: 'Delivery Charge',
          category: 'LOGISTICS',
          description: 'Inside/Outside Dhaka zones, free shipping threshold & zone rules.',
          icon: 'local_shipping',
          routePath: '/admin/settings/delivery-charge',
          addonPriceBdt: 0,
          billingCycle: 'MONTHLY',
          previewSummary: 'Configure flat or conditional inside/outside Dhaka shipping tariffs.',
          sortOrder: 1,
          active: true,
        },
        {
          key: 'advance_payment',
          name: 'Advance Payment',
          category: 'PAYMENTS',
          description: 'Require partial bKash/Nagad delivery advance on high-risk orders.',
          icon: 'payments',
          routePath: '/admin/settings/advance-payment',
          addonPriceBdt: 250,
          billingCycle: 'MONTHLY',
          previewSummary: 'Eliminate fake COD cancellations by auto-requiring delivery fee upfront for risky numbers.',
          sortOrder: 2,
          active: true,
        },
        {
          key: 'sms_gateway',
          name: 'SMS Gateway',
          category: 'MARKETING_PIXEL',
          description: 'Order confirmation & courier tracking SMS via Greenweb / ElitBuzz.',
          icon: 'sms',
          routePath: '/admin/settings/sms',
          addonPriceBdt: 199,
          billingCycle: 'MONTHLY',
          previewSummary: 'Send branded Bangla/English order SMS notifications automatically.',
          sortOrder: 3,
          active: true,
        },
        {
          key: 'courier_sync',
          name: 'Courier Integration',
          category: 'LOGISTICS',
          description: '1-click Steadfast, Pathao & RedX parcel booking and live status sync.',
          icon: 'inventory_2',
          routePath: '/admin/settings/courier',
          addonPriceBdt: 350,
          billingCycle: 'MONTHLY',
          previewSummary: 'Book consignments directly from Order List and sync Delivered/Return statuses.',
          sortOrder: 4,
          active: true,
        },
        {
          key: 'live_fraud_checker',
          name: 'Live Fraud Check API',
          category: 'FRAUD_SECURITY',
          description: 'Instant BD courier parcel success rate check on 11-digit checkout & Orders.',
          icon: 'verified_user',
          routePath: '/admin/settings/fraud-check',
          addonPriceBdt: 399,
          billingCycle: 'MONTHLY',
          previewSummary: 'Inspect Steadfast/Pathao/RedX delivery vs cancellation history before calling customers.',
          sortOrder: 5,
          active: true,
        },
        {
          key: 'payment_gateways',
          name: 'Payment Methods',
          category: 'PAYMENTS',
          description: 'bKash Merchant, Nagad, SSLCommerz & Cash on Delivery checkout rules.',
          icon: 'account_balance_wallet',
          routePath: '/admin/settings/payment-methods',
          addonPriceBdt: 299,
          billingCycle: 'MONTHLY',
          previewSummary: 'Accept digital payments securely alongside Cash on Delivery.',
          sortOrder: 6,
          active: true,
        },
        {
          key: 'meta_pixel_isolate',
          name: 'Meta Pixel Isolate & CAPI',
          category: 'MARKETING_PIXEL',
          description: 'Hold Purchase events in queue and fire CAPI only on Delivered orders.',
          icon: 'track_changes',
          routePath: '/admin/settings/facebook-pixel',
          addonPriceBdt: 499,
          billingCycle: 'MONTHLY',
          previewSummary: 'Train Meta Ads solely on real delivered buyers instead of cancelled COD leads.',
          sortOrder: 7,
          active: true,
        },
        {
          key: 'custom_domain',
          name: 'Custom Domain',
          category: 'CORE_OPERATIONS',
          description: 'Connect yourbrand.com with CNAME verification & automated SSL.',
          icon: 'language',
          routePath: '/admin/settings/add-custom-domain',
          addonPriceBdt: 299,
          billingCycle: 'MONTHLY',
          previewSummary: 'Serve your storefront on your own root or www domain.',
          sortOrder: 8,
          active: true,
        },
        {
          key: 'plug_play_themes',
          name: 'Plug & Play Theme Studio',
          category: 'DESIGN_BRANDING',
          description: 'WoodMart-style Header, Slider, Category, Card & Footer block composer.',
          icon: 'dashboard_customize',
          routePath: '/admin/customization/theme-view',
          addonPriceBdt: 450,
          billingCycle: 'MONTHLY',
          previewSummary: 'Mix and match storefront section blocks with live preview before unlocking.',
          sortOrder: 9,
          active: true,
        },
        {
          key: 'custom_fonts',
          name: 'Custom Bangla & EN Fonts',
          category: 'DESIGN_BRANDING',
          description: 'Use Li Ador Noirrit, Anek Bangla, Hind Siliguri or custom .woff2 fonts.',
          icon: 'font_download',
          routePath: '/admin/customization/theme-view',
          addonPriceBdt: 199,
          billingCycle: 'MONTHLY',
          previewSummary: 'Render authentic Bengali typography across your storefront and checkout.',
          sortOrder: 10,
          active: true,
        },
        {
          key: 'chat_manage',
          name: 'Live Chat & External Desk',
          category: 'CORE_OPERATIONS',
          description: 'WhatsApp widget, Messenger & external chat portal integration.',
          icon: 'support_agent',
          routePath: '/admin/settings/chat-manage',
          addonPriceBdt: 0,
          billingCycle: 'MONTHLY',
          previewSummary: 'Connect WhatsApp floating support and your standalone Chat Desk app.',
          sortOrder: 11,
          active: true,
        },
        {
          key: 'currency_country',
          name: 'Shop Currency & Country',
          category: 'CORE_OPERATIONS',
          description: 'BDT (৳) formatting, country defaults & bilingual checkout switcher.',
          icon: 'paid',
          routePath: '/admin/settings/currency',
          addonPriceBdt: 0,
          billingCycle: 'MONTHLY',
          previewSummary: 'Configure currency symbol placement and default regional settings.',
          sortOrder: 12,
          active: true,
        },
        {
          key: 'order_settings',
          name: 'Order & Duplicate Guard',
          category: 'CORE_OPERATIONS',
          description: 'Auto-confirm rules, Pre-Order toggle & duplicate phone cooldown.',
          icon: 'receipt_long',
          routePath: '/admin/settings/order-setting',
          addonPriceBdt: 0,
          billingCycle: 'MONTHLY',
          previewSummary: 'Prevent duplicate taps within 15 minutes and manage pre-orders.',
          sortOrder: 13,
          active: true,
        },
        {
          key: 'product_settings',
          name: 'Product & Stock Rules',
          category: 'CORE_OPERATIONS',
          description: 'Low-stock thresholds, SKU patterns & out-of-stock order behavior.',
          icon: 'tune',
          routePath: '/admin/settings/product-setting',
          addonPriceBdt: 0,
          billingCycle: 'MONTHLY',
          previewSummary: 'Standardize stock alert thresholds across your entire catalog.',
          sortOrder: 14,
          active: true,
        },
        {
          key: 'invoice_customizer',
          name: 'Invoice & Label Studio',
          category: 'CORE_OPERATIONS',
          description: 'Custom invoice prefix, thermal print footer & courier sticker layout.',
          icon: 'print',
          routePath: '/admin/settings/invoice-setting',
          addonPriceBdt: 0,
          billingCycle: 'MONTHLY',
          previewSummary: 'Customize A4/POS thermal invoices and courier labels.',
          sortOrder: 15,
          active: true,
        },
        {
          key: 'facebook_catalog',
          name: 'Facebook Catalog Feed',
          category: 'MARKETING_PIXEL',
          description: 'Dynamic product XML/CSV feed for Meta Advantage+ Shopping campaigns.',
          icon: 'rss_feed',
          routePath: '/admin/settings/facebook-catalog',
          addonPriceBdt: 199,
          billingCycle: 'MONTHLY',
          previewSummary: 'Auto-sync product pricing & stock directly with Meta Commerce Manager.',
          sortOrder: 16,
          active: true,
        },
        {
          key: 'tiktok_pixel',
          name: 'TikTok Pixel & Events',
          category: 'MARKETING_PIXEL',
          description: 'TikTok Pixel ID & ViewContent/Purchase event tracking.',
          icon: 'movie',
          routePath: '/admin/settings/tiktok-pixel',
          addonPriceBdt: 199,
          billingCycle: 'MONTHLY',
          previewSummary: 'Track TikTok ad conversions directly from your storefront checkout.',
          sortOrder: 17,
          active: true,
        },
        {
          key: 'gtm_datalayer',
          name: 'GTM & GA4 Data Layer',
          category: 'MARKETING_PIXEL',
          description: 'Server-friendly Google Tag Manager container & GA4 e-commerce events.',
          icon: 'analytics',
          routePath: '/admin/settings/google-tag-manager',
          addonPriceBdt: 149,
          billingCycle: 'MONTHLY',
          previewSummary: 'Push clean purchase, add_to_cart, and begin_checkout events to GTM.',
          sortOrder: 18,
          active: true,
        },
        {
          key: 'manage_offers',
          name: 'Coupons & Flash Offers',
          category: 'MARKETING_PIXEL',
          description: 'Storewide promo codes, bundle discounts & countdown campaigns.',
          icon: 'local_offer',
          routePath: '/admin/settings/manage-offer',
          addonPriceBdt: 149,
          billingCycle: 'MONTHLY',
          previewSummary: 'Run Eid/Pohela Boishakh promo codes and cart thresholds.',
          sortOrder: 19,
          active: true,
        },
        {
          key: 'social_login',
          name: 'Customer Social Login',
          category: 'CORE_OPERATIONS',
          description: '1-tap Google & Facebook buyer login for repeat storefront checkouts.',
          icon: 'login',
          routePath: '/admin/settings/social-login',
          addonPriceBdt: 149,
          billingCycle: 'MONTHLY',
          previewSummary: 'Speed up repeat purchases with OAuth sign-in on your storefront.',
          sortOrder: 20,
          active: true,
        },
        {
          key: 'google_console',
          name: 'Google Search Console',
          category: 'MARKETING_PIXEL',
          description: 'Instant meta verification tag & XML sitemap indexing.',
          icon: 'travel_explore',
          routePath: '/admin/settings/google-console',
          addonPriceBdt: 0,
          billingCycle: 'MONTHLY',
          previewSummary: 'Verify domain ownership with Google Search Console in seconds.',
          sortOrder: 21,
          active: true,
        },
        {
          key: 'accounts_erp_v2',
          name: 'Accounts, Suppliers & Inventory ERP',
          category: 'ACCOUNTS_ERP',
          description: 'Cash/Bank/bKash wallets, suppliers due, direct purchase, stock adjustment, damage & P&L ledger.',
          icon: 'account_balance',
          routePath: '/admin/accounts/ledger',
          addonPriceBdt: 599,
          billingCycle: 'MONTHLY',
          previewSummary: 'Full double-sided accounts ledger, supplier payables, direct purchase & asset valuation.',
          sortOrder: 22,
          active: true,
        },
        {
          key: 'staff_management_office',
          name: 'Agent Attendance & Office Management',
          category: 'CORE_OPERATIONS',
          description: 'Separate Agent App for daily check-in/out hours, live multi-store stock lookup & 5-day follow-up reminders.',
          icon: 'badge',
          routePath: '/admin/staff/office-management',
          addonPriceBdt: 499,
          billingCycle: 'MONTHLY',
          previewSummary: 'Track telesales agent office hours, call logs, live stock queries & future order reminders.',
          sortOrder: 23,
          active: true,
        },
        {
          key: 'landing_page_builder',
          name: 'Landing Page Builder',
          category: 'MARKETING_PIXEL',
          description: 'Single-product campaign landing pages with YouTube video, benefits & direct 1-page COD checkout.',
          icon: 'web',
          routePath: '/admin/landing-pages',
          addonPriceBdt: 399,
          billingCycle: 'MONTHLY',
          previewSummary: 'Launch high-converting Bangla/English offer landing pages per product slug.',
          sortOrder: 24,
          active: true,
        },
        {
          key: 'product_reviews',
          name: 'Customer Reviews & Ratings',
          category: 'MARKETING_PIXEL',
          description: 'Storefront star ratings, customer review submission & Store Admin moderation queue with replies.',
          icon: 'reviews',
          routePath: '/admin/content/reviews',
          addonPriceBdt: 199,
          billingCycle: 'MONTHLY',
          previewSummary: 'Showcase verified customer star ratings & moderate merchant replies.',
          sortOrder: 25,
          active: true,
        },
        {
          key: 'fraud_ip_blocker',
          name: 'Fraud IP, Device & Order Shield',
          category: 'FRAUD_SECURITY',
          description: 'Block abusive phone numbers, IP hashes & browser devices with automated COD risk hold rules.',
          icon: 'gpp_bad',
          routePath: '/admin/fraud-shield',
          addonPriceBdt: 299,
          billingCycle: 'MONTHLY',
          previewSummary: 'Stop repeat fake buyers via deterministic IP/device hashing and automated shield rules.',
          sortOrder: 26,
          active: true,
        },
      ];

      for (const f of features) {
        await this.fb.setDocData('features', f.key, {
          ...f,
          updatedAt: this.fb.serverTime(),
        });
      }

      // 16 Plug & Play Storefront Blocks (3-4 variants per slot)
      const blocks: Omit<ThemeBlock, 'updatedAt'>[] = [
        // Headers (3)
        { id: 'header_minimal', slot: 'HEADER', variantKey: 'minimal', name: 'Clean 3-Zone Header', description: 'Wordmark + category nav + cart trigger', tier: 'FREE', unlockPriceBdt: 0, active: true },
        { id: 'header_centered', slot: 'HEADER', variantKey: 'centered', name: 'Centered Luxury Header', description: 'Top announcement bar + centered brand mark', tier: 'PACKAGE', unlockPriceBdt: 300, active: true },
        { id: 'header_search_bar', slot: 'HEADER', variantKey: 'search_bar', name: 'Marketplace Search Header', description: 'Prominent live search input + category bar', tier: 'PREMIUM', unlockPriceBdt: 499, active: true },
        // Sliders (3)
        { id: 'slider_split', slot: 'SLIDER', variantKey: 'split', name: 'Editorial Split Banner', description: 'Balanced 2-column headline + studio photography', tier: 'FREE', unlockPriceBdt: 0, active: true },
        { id: 'slider_full_bleed', slot: 'SLIDER', variantKey: 'full_bleed', name: 'Full-Width Lookbook Hero', description: 'Full-width photographic hero with contrast scrim', tier: 'PACKAGE', unlockPriceBdt: 350, active: true },
        { id: 'slider_compact_promo', slot: 'SLIDER', variantKey: 'compact_promo', name: 'Catalog Strip + Promo Hero', description: 'High-velocity promo banner tailored for Eid sales', tier: 'PREMIUM', unlockPriceBdt: 450, active: true },
        // Categories (3)
        { id: 'cat_grid_4', slot: 'CATEGORY', variantKey: 'grid_4', name: '4-Column Editorial Grid', description: 'Clean square category tiles with item counts', tier: 'FREE', unlockPriceBdt: 0, active: true },
        { id: 'cat_horizontal_strip', slot: 'CATEGORY', variantKey: 'strip', name: 'Thumb-Scroll Category Strip', description: 'Mobile-first horizontal category strip', tier: 'PACKAGE', unlockPriceBdt: 250, active: true },
        { id: 'cat_bento_featured', slot: 'CATEGORY', variantKey: 'bento', name: 'Asymmetric Bento Showcase', description: 'Highlight flagship collection alongside secondary categories', tier: 'PREMIUM', unlockPriceBdt: 450, active: true },
        // Product Cards (4)
        { id: 'card_studio', slot: 'PRODUCT_CARD', variantKey: 'studio', name: 'Minimal Studio Card', description: '1:1 studio image + title + ৳ price + Quick Order', tier: 'FREE', unlockPriceBdt: 0, active: true },
        { id: 'card_quick_cod', slot: 'PRODUCT_CARD', variantKey: 'quick_cod', name: 'Fast COD Dual-Action Card', description: 'Add to Cart + Direct 1-Tap Order Now CTA', tier: 'PACKAGE', unlockPriceBdt: 350, active: true },
        { id: 'card_swatches', slot: 'PRODUCT_CARD', variantKey: 'swatches', name: 'Variant Swatch Card', description: 'Inline size/color selector on catalog grid', tier: 'PREMIUM', unlockPriceBdt: 499, active: true },
        { id: 'card_compact_dense', slot: 'PRODUCT_CARD', variantKey: 'compact', name: 'High-Density Grid Card', description: 'Fits 4-across desktop & 2-across mobile with discount %', tier: 'FREE', unlockPriceBdt: 0, active: true },
        // Footers (3)
        { id: 'footer_clean', slot: 'FOOTER', variantKey: 'clean', name: 'Minimalist Store Footer', description: 'Store policies, hotline & clean copyright', tier: 'FREE', unlockPriceBdt: 0, active: true },
        { id: 'footer_4col', slot: 'FOOTER', variantKey: 'columns_4', name: '4-Column Merchant Footer', description: 'Collections, Courier Partners, Support & Address', tier: 'PACKAGE', unlockPriceBdt: 250, active: true },
        { id: 'footer_newsletter', slot: 'FOOTER', variantKey: 'trust_bar', name: 'Trust-Badge & Desk Footer', description: 'bKash/Nagad/Steadfast verification strip + WhatsApp desk', tier: 'PREMIUM', unlockPriceBdt: 399, active: true },
      ];

      for (const b of blocks) {
        await this.fb.setDocData('themeBlocks', b.id, {
          ...b,
          updatedAt: this.fb.serverTime(),
        });
      }

      // 2 Ready-Made Themes
      const themes: Omit<ThemeTemplate, 'updatedAt'>[] = [
        {
          id: 'theme_dhaka_minimal',
          name: 'Dhaka Minimal Editorial',
          description: 'Crisp travertine & zinc aesthetic built for fashion, Panjabi, and leather brands.',
          tier: 'FREE',
          unlockPriceBdt: 0,
          headerBlockId: 'header_minimal',
          sliderBlockId: 'slider_split',
          categoryBlockId: 'cat_grid_4',
          productCardBlockId: 'card_studio',
          footerBlockId: 'footer_clean',
          accentColor: '#18181b',
          active: true,
        },
        {
          id: 'theme_boutique_luxe',
          name: 'Boutique Express COD',
          description: 'High-conversion BD F-commerce layout with Direct 1-Tap Order cards & trust footer.',
          tier: 'PREMIUM',
          unlockPriceBdt: 999,
          headerBlockId: 'header_search_bar',
          sliderBlockId: 'slider_full_bleed',
          categoryBlockId: 'cat_bento_featured',
          productCardBlockId: 'card_quick_cod',
          footerBlockId: 'footer_newsletter',
          accentColor: '#059669',
          active: true,
        },
      ];

      for (const t of themes) {
        await this.fb.setDocData('themeTemplates', t.id, {
          ...t,
          updatedAt: this.fb.serverTime(),
        });
      }

      for (const font of PRESET_FONTS) {
        const existingFont = await this.fb.getDocData<CustomFont>('customFonts', font.id);
        if (existingFont) {
          await this.fb.updateDocData('customFonts', font.id, {
            ...font,
          });
        } else {
          await this.fb.setDocData(
            'customFonts',
            font.id,
            {
              ...font,
              createdAt: this.fb.serverTime(),
            },
            OperationType.CREATE,
          );
        }
      }

      for (const tut of DEFAULT_PLATFORM_TUTORIALS) {
        await this.fb.setDocData('tutorials', tut.id, {
          ...tut,
          updatedAt: this.fb.serverTime(),
        });
      }

      for (const chg of DEFAULT_PLATFORM_CHANGELOGS) {
        await this.fb.setDocData('changelogs', chg.id, {
          ...chg,
          updatedAt: this.fb.serverTime(),
        });
      }

      await this.refreshPublicCatalog();
      const u = this.fb.currentUser();
      if (u) {
        await this.refreshUserContext(u.uid, true);
      }
    } finally {
      this.seeding.set(false);
    }
  }
}
