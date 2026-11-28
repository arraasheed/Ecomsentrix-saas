export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  NAME_MAX: 80,
  PRODUCT_NAME_MAX: 140,
  DESCRIPTION_MAX: 4000,
  SHORT_DESC_MAX: 240,
  NOTE_MAX: 400,
  PHONE_MAX: 20,
  ADDRESS_MAX: 300,
  SLUG_PATTERN: /^[a-z0-9-]+$/,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  BD_PHONE_PATTERN: /^(\+?88)?01[3-9]\d{8}$/,
} as const;

export type FeatureCategory =
  | 'CORE_OPERATIONS'
  | 'LOGISTICS'
  | 'PAYMENTS'
  | 'MARKETING_PIXEL'
  | 'FRAUD_SECURITY'
  | 'DESIGN_BRANDING'
  | 'ACCOUNTS_ERP';

export type SubscriptionStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'EXPIRED';
export type TenantRole = 'OWNER' | 'MANAGER' | 'ORDER_HANDLER' | 'ACCOUNTANT';
export type BlockSlot = 'HEADER' | 'SLIDER' | 'CATEGORY' | 'PRODUCT_CARD' | 'FOOTER';
export type TierLevel = 'FREE' | 'PACKAGE' | 'PREMIUM';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'SENT_TO_COURIER'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'HOLD'
  | 'RETURN';

export type PaymentMethod = 'COD' | 'BKASH' | 'NAGAD' | 'SSLCOMMERZ';
export type PaymentStatus = 'UNPAID' | 'PARTIAL_ADVANCE' | 'PAID';
export type PixelEventStatus = 'HELD' | 'PENDING_SEND' | 'SENT' | 'FAILED';

export type ButtonEffectStyle = 'RISING_BUBBLES' | 'SOFT_SPARKLE' | 'SHIMMER_SWEEP' | 'GENTLE_DRIFT';

export interface PlatformSettings {
  id: string;
  brandName: string;
  tagline?: string;
  heroTitle: string;
  heroSubtitle?: string;
  heroCtaText?: string;
  adminVersion: string;
  lastUpdatedLabel?: string;
  platformEnFontId?: string;
  platformBnFontId?: string;
  platformEnFontFamily?: string;
  platformBnFontFamily?: string;
  platformEnFontUrl?: string;
  platformBnFontUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  menuActiveColor?: string;
  menuBorderRadiusPx?: number;
  buttonEffectEnabled?: boolean;
  buttonEffectStyle?: ButtonEffectStyle;
  manualBkashNumber?: string;
  manualNagadNumber?: string;
  supportWhatsapp?: string;
  freeTrialEnabled?: boolean;
  trialPackageId?: string;
  trialDays?: number;
  gracePeriodEnabled?: boolean;
  gracePeriodDays?: number;
  updatedAt?: unknown;
}

export type PackageButtonColorMode = 'SOLID' | 'GRADIENT';

export interface SubscriptionPackage {
  id: string;
  name: string;
  nameBn?: string;
  icon?: string;
  audience?: string;
  monthlyPriceBdt: number;
  yearlyPriceBdt: number;
  productLimit: number;
  monthlyOrderLimit: number;
  staffLimit: number;
  featureKeys: string[];
  isPopular?: boolean;
  sortOrder?: number;
  buttonColorMode?: PackageButtonColorMode;
  buttonColorStart?: string;
  buttonColorEnd?: string;
  buttonBorderColor?: string;
  buttonBorderRadiusPx?: number;
  buttonEffectEnabled?: boolean;
  buttonEffectStyle?: ButtonEffectStyle;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformFeature {
  key: string;
  name: string;
  category: FeatureCategory;
  description: string;
  icon: string;
  routePath: string;
  addonPriceBdt: number;
  billingCycle: 'MONTHLY' | 'ONE_TIME';
  previewSummary?: string;
  sortOrder?: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface CustomFont {
  id: string;
  scope: 'PLATFORM' | 'STORE';
  tenantId?: string;
  ownerUid?: string;
  language: 'EN' | 'BN';
  familyName: string;
  sourceType: 'GOOGLE' | 'WOFF2_URL';
  fontUrl: string;
  active: boolean;
  createdAt?: unknown;
}

export interface ThemeTemplate {
  id: string;
  name: string;
  description?: string;
  tier: TierLevel;
  unlockPriceBdt: number;
  headerBlockId: string;
  sliderBlockId: string;
  categoryBlockId: string;
  productCardBlockId: string;
  footerBlockId: string;
  accentColor?: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface ThemeBlock {
  id: string;
  slot: BlockSlot;
  variantKey: string;
  name: string;
  description?: string;
  tier: TierLevel;
  unlockPriceBdt: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface StoreThemeConfig {
  activeThemeId: string;
  headerBlockId: string;
  sliderBlockId: string;
  categoryBlockId: string;
  productCardBlockId: string;
  footerBlockId: string;
  accentColor: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroImageUrl: string;
  announcementText: string;
  checkoutLanguage: 'EN' | 'BN';
  searchHint: string;
}

export interface TenantDeliveryConfig {
  insideDhakaCharge: number;
  outsideDhakaCharge: number;
  freeDeliveryAbove: number;
  estimatedDaysInside: string;
  estimatedDaysOutside: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  customDomain?: string;
  domainVerified?: boolean;
  ownerUid: string;
  staffUids: string[];
  packageId: string;
  packageName?: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionDaysLeft?: number;
  subscriptionExpiresAt?: string;
  billingCycleMonths?: number;
  grantedFeatures: string[];
  revokedFeatures: string[];
  unlockedThemeIds?: string[];
  unlockedBlockIds?: string[];
  themeConfig?: StoreThemeConfig;
  storeFontEn?: string;
  storeFontBn?: string;
  currencySymbol?: string;
  deliveryConfig?: TenantDeliveryConfig;
  paymentMethodsPublic?: {
    codEnabled: boolean;
    bkashEnabled: boolean;
    nagadEnabled: boolean;
    sslcommerzEnabled: boolean;
    advanceDeliveryOnlyOnHighRisk: boolean;
  };
  orderSettings?: {
    autoConfirm: boolean;
    duplicateGuardMinutes: number;
    preOrderEnabled: boolean;
  };
  productSettings?: {
    defaultLowStockThreshold: number;
    allowOutOfStockOrder: boolean;
  };
  invoiceSettings?: {
    prefix: string;
    footerNote: string;
  };
  chatWidgetConfig?: {
    whatsappNumber: string;
    messengerPageId: string;
    externalDeskUrl: string;
  };
  pixelPublicConfig?: {
    pixelId: string;
    isolateModeEnabled: boolean;
  };
  fraudPublicConfig?: {
    enabled: boolean;
    autoCheckOnCheckout: boolean;
    minSafeSuccessRate: number;
    blockHighRiskCod?: boolean;
    autoHoldBelowRate?: number;
    duplicateCooldownMinutes?: number;
    blockedHashes?: string[];
  };
  marketingConfig?: {
    tiktokPixelId: string;
    tiktokTestMode: boolean;
    gtmContainerId: string;
    gtmManageMetaPixel: boolean;
    facebookCatalogEnabled: boolean;
    googleSiteVerification: string;
    socialLoginGoogleEnabled: boolean;
    socialLoginFacebookAppId: string;
  };
  policyPages?: TenantPolicyPages;
  storageSource?: 'FIRESTORE' | 'SERVER';
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TenantPolicyPages {
  aboutUs?: string;
  returnPolicy?: string;
  termsConditions?: string;
  privacyPolicy?: string;
}

export interface TenantSecrets {
  tenantId: string;
  ownerUid: string;
  ownerEmail: string;
  ownerPhone?: string;
  fraudApiKey?: string;
  steadfastApiKey?: string;
  steadfastSecretKey?: string;
  pathaoClientId?: string;
  pathaoClientSecret?: string;
  bkashAppKey?: string;
  bkashAppSecret?: string;
  nagadMerchantId?: string;
  sslcommerzStoreId?: string;
  smsApiKey?: string;
  smsSenderId?: string;
  metaCapiAccessToken?: string;
  metaTestEventCode?: string;
  tiktokAccessToken?: string;
  updatedAt?: unknown;
}

export interface TenantMember {
  uid: string;
  tenantId: string;
  ownerUid: string;
  displayName: string;
  email: string;
  role: TenantRole;
  status: 'ACTIVE' | 'INVITED' | 'DISABLED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreCategory {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  name: string;
  slug: string;
  imageUrl?: string;
  priority: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductVariant {
  sku: string;
  size: string;
  color: string;
  price: number;
  stock: number;
}

export interface StoreProduct {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  name: string;
  slug: string;
  categoryId?: string;
  categoryName?: string;
  sku?: string;
  regularPrice: number;
  salePrice: number;
  purchaseCost: number;
  stockQty: number;
  openingStock?: number;
  lowStockThreshold?: number;
  desktopImage?: string;
  description?: string;
  tags?: string[];
  variants?: ProductVariant[];
  status: 'ACTIVE' | 'DRAFT' | 'INACTIVE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreCustomer {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  name: string;
  phone: string;
  address?: string;
  totalOrders: number;
  deliveredOrders?: number;
  cancelledOrders?: number;
  totalSpentBdt: number;
  fraudSuccessRate?: number;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku?: string;
  variantLabel?: string;
  qty: number;
  unitCostSnapshot: number;
  unitSaleSnapshot: number;
  imageUrl?: string;
}

export interface StoreOrder {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryZone?: 'INSIDE_DHAKA' | 'OUTSIDE_DHAKA';
  isRepeatCustomer?: boolean;
  previousOrderCount?: number;
  fraudSuccessRate?: number;
  fraudRiskLevel?: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
  items: OrderItem[];
  subtotalCostSnapshot: number;
  subtotalSaleSnapshot: number;
  deliveryCharge: number;
  discount?: number;
  grandTotal: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  courierName?: string;
  trackingCode?: string;
  isRead: boolean;
  isPreOrder?: boolean;
  note?: string;
  fbp?: string;
  fbc?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IncompleteOrder {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  customerName?: string;
  customerPhone: string;
  customerAddress?: string;
  cartSummary?: string;
  estimatedTotal: number;
  note?: string;
  status: 'ABANDONED' | 'CONTACTED' | 'RECOVERED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PixelIsolateEvent {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  orderId: string;
  orderNumber?: string;
  pixelId?: string;
  eventName: 'Purchase';
  eventValue: number;
  currency?: string;
  status: PixelEventStatus;
  fbp?: string;
  fbc?: string;
  lastResponse?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  productId: string;
  productName?: string;
  movementType:
    | 'SALE'
    | 'CANCEL_RESTORE'
    | 'RETURN_RESTORE'
    | 'MANUAL_ADJUST'
    | 'PURCHASE_IN'
    | 'PURCHASE_RETURN'
    | 'DAMAGE_OUT'
    | 'STOCK_IN'
    | 'STOCK_OUT';
  qtyDelta: number;
  unitCostSnapshot: number;
  orderId?: string;
  actorUid?: string;
  note?: string;
  createdAt?: unknown;
}

export interface Supplier {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  name: string;
  company?: string;
  phone: string;
  email?: string;
  address?: string;
  openingBalanceBdt?: number;
  totalPurchasedBdt: number;
  totalPaidBdt: number;
  dueBdt: number;
  status: 'ACTIVE' | 'INACTIVE';
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseRecord {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  purchaseNumber: string;
  supplierId: string;
  supplierName?: string;
  productId: string;
  productName?: string;
  sku?: string;
  qty: number;
  returnedQty: number;
  unitCost: number;
  totalCostBdt: number;
  paidBdt: number;
  dueBdt: number;
  walletId?: string;
  walletName?: string;
  status: 'COMPLETED' | 'PARTIAL_RETURN' | 'RETURNED';
  note?: string;
  createdByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RequisitionRecord {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  requisitionNumber: string;
  productId: string;
  productName?: string;
  supplierId?: string;
  supplierName?: string;
  requestedQty: number;
  estimatedUnitCost: number;
  priority: 'LOW' | 'NORMAL' | 'URGENT';
  status: 'PENDING' | 'APPROVED' | 'FULFILLED' | 'CANCELLED';
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DamageReason =
  | 'TRANSIT_DAMAGE'
  | 'WAREHOUSE_DEFECT'
  | 'EXPIRED'
  | 'CUSTOMER_RETURN_DAMAGED'
  | 'OTHER';

export interface DamageRecord {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  productId: string;
  productName?: string;
  sku?: string;
  qty: number;
  unitCostSnapshot: number;
  totalLossBdt: number;
  reason: DamageReason;
  note?: string;
  reportedByUid?: string;
  createdAt?: unknown;
}

export type WalletType = 'CASH' | 'BANK' | 'BKASH' | 'NAGAD' | 'OTHER';

export interface AccountWallet {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  name: string;
  walletType: WalletType;
  accountNumber?: string;
  balanceBdt: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LedgerEntryType =
  | 'INCOME'
  | 'EXPENSE'
  | 'SUPPLIER_PAYMENT'
  | 'PURCHASE'
  | 'PURCHASE_RETURN'
  | 'COD_SETTLEMENT'
  | 'DAMAGE_LOSS'
  | 'WALLET_ADJUST';

export interface LedgerEntry {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  entryType: LedgerEntryType;
  category: string;
  amountBdt: number;
  direction: 'IN' | 'OUT';
  walletId?: string;
  walletName?: string;
  referenceId?: string;
  referenceLabel?: string;
  note?: string;
  actorUid?: string;
  createdAt?: unknown;
}

export interface LandingPageRecord {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  title: string;
  slug: string;
  headline: string;
  subheadline?: string;
  heroImageUrl?: string;
  productId: string;
  productName?: string;
  offerPriceBdt: number;
  regularPriceBdt: number;
  badgeText?: string;
  benefits: string[];
  youtubeUrl?: string;
  checkoutHeadline?: string;
  ctaText?: string;
  templateStyle: 'SPOTLIGHT' | 'SPLIT_ORDER' | 'LONG_FORM';
  status: 'PUBLISHED' | 'DRAFT';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreOffer {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  title: string;
  code: string;
  discountType: 'PERCENT' | 'FLAT';
  discountValue: number;
  minOrderBdt: number;
  maxDiscountBdt?: number;
  bannerText?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TenantNotification {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  type: 'NEW_ORDER' | 'LOW_STOCK' | 'BILLING_APPROVED' | 'PIXEL_SENT' | 'SYSTEM';
  title: string;
  body: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface SubscriptionRequest {
  id: string;
  tenantId: string;
  tenantName?: string;
  requesterUid: string;
  requestType: 'PACKAGE_UPGRADE' | 'FEATURE_UNLOCK' | 'THEME_UNLOCK' | 'BLOCK_UNLOCK';
  targetKey: string;
  targetLabel?: string;
  amountBdt: number;
  paymentMethod: 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY';
  trxId: string;
  senderPhone?: string;
  billingCycleMonths?: number;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  reviewNote?: string;
  storageSource?: 'FIRESTORE' | 'SERVER';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  tenantId: string;
  tenantName?: string;
  authorUid: string;
  subject: string;
  message: string;
  priority: 'LOW' | 'NORMAL' | 'URGENT';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  adminReply?: string;
  storageSource?: 'FIRESTORE' | 'SERVER';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreBlogPost {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  title: string;
  slug: string;
  excerpt?: string;
  content: string;
  coverImageUrl?: string;
  category?: string;
  status: 'PUBLISHED' | 'DRAFT';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreMediaAsset {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  title: string;
  url: string;
  folder: 'PRODUCTS' | 'BANNERS' | 'BLOG' | 'GENERAL';
  createdAt?: unknown;
}

export interface ProductReview {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  productId: string;
  productName?: string;
  reviewerName: string;
  reviewerCity?: string;
  rating: number;
  comment: string;
  merchantReply?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FraudBlockType = 'PHONE' | 'IP' | 'DEVICE';

export interface FraudBlockRule {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  blockType: FraudBlockType;
  value: string;
  valueHash: string;
  reason: string;
  hitCount: number;
  active: boolean;
  createdByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OfficeShiftStatus = 'ON_SHIFT' | 'COMPLETED';

export interface OfficeAttendanceShift {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  agentUid: string;
  agentName: string;
  agentEmail?: string;
  agentRole?: TenantRole | 'STAFF';
  shiftDate: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  punchInAtIso: string;
  punchOutAtIso?: string;
  workedMinutes: number;
  hourlyRateBdt: number;
  calculatedPayBdt: number;
  status: OfficeShiftStatus;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CustomerFollowUpStatus = 'PENDING' | 'COMPLETED' | 'CONVERTED' | 'CANCELLED';

export interface CustomerFollowUp {
  id: string;
  tenantId: string;
  ownerUid: string;
  staffUids?: string[];
  customerName: string;
  customerPhone: string;
  productId?: string;
  productName?: string;
  variantLabel?: string;
  estimatedValueBdt?: number;
  callNote: string;
  followUpDate: string; // YYYY-MM-DD
  followUpDays: number;
  status: CustomerFollowUpStatus;
  assignedAgentUid?: string;
  assignedAgentName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TutorialCategory =
  | 'GETTING_STARTED'
  | 'ORDERS_COURIER'
  | 'MARKETING_PIXEL'
  | 'ACCOUNTS_ERP'
  | 'THEME_BUILDER';

export interface PlatformTutorial {
  id: string;
  title: string;
  titleBn?: string;
  category: TutorialCategory;
  youtubeUrl: string;
  durationLabel: string;
  summary: string;
  summaryBn?: string;
  sortOrder?: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface PlatformChangelog {
  id: string;
  version: string;
  releaseDate: string;
  title: string;
  titleBn?: string;
  highlights: string[];
  category: 'FEATURE' | 'IMPROVEMENT' | 'SECURITY';
  active: boolean;
  updatedAt?: unknown;
}

export type FraudDecisionType = 'allow' | 'review' | 'block';
export type FraudDataStatusType = 'verified' | 'cached' | 'unverified' | 'degraded';

export interface FraudCheckResult {
  phone: string;
  successRate: number;
  totalParcels: number;
  delivered: number;
  cancelled: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
  source: 'LIVE_API' | 'BD_CARRIER_HEURISTIC' | 'CENTRAL_CACHE' | 'MULTI_SOURCE' | 'UNVERIFIED';
  riskScore?: number;
  confidence?: number;
  decision?: FraudDecisionType;
  dataStatus?: FraudDataStatusType;
  categories?: string[];
  reasons?: string[];
  verificationRequired?: boolean;
  availableChannels?: ('sms' | 'whatsapp' | 'email')[];
  latencyMs?: number;
  providerStatuses?: Record<string, { status: string; latencyMs: number; message?: string }>;
  couriers: {
    name: string;
    total: number;
    delivered: number;
    cancelled: number;
    successRate: number;
  }[];
  checkedAt: string;
}

export type BillingCycleMonths = 1 | 3 | 6 | 12;
export type PackageThemeKey = 'starter' | 'growth' | 'enterprise';

export interface PackageVisualMeta {
  icon: string;
  nameBn: string;
  themeKey: PackageThemeKey;
}

export interface CyclePricingSummary {
  months: BillingCycleMonths;
  days: number;
  effectiveMonthlyBdt: number;
  totalBdt: number;
  discountPct: number;
  savingsBdt: number;
}

export interface SubscriptionLifecycle {
  phase: 'ACTIVE' | 'TRIAL' | 'GRACE' | 'EXPIRED_LOCKED' | 'SUSPENDED';
  daysLeft: number;
  graceDaysLeft: number;
  expiresAtIso: string | null;
  graceEndsAtIso: string | null;
  isLocked: boolean;
  inGracePeriod: boolean;
  totalCycleDays: number;
  progressPct: number;
}

export function billingCycleDays(months?: number): number {
  if (months === 12) return 365;
  if (months === 6) return 180;
  if (months === 3) return 90;
  return 30;
}

export function resolvePackageVisual(
  pkgOrId: Pick<SubscriptionPackage, 'id' | 'name' | 'nameBn' | 'icon'> | string | null | undefined,
): PackageVisualMeta {
  const id = typeof pkgOrId === 'string' ? pkgOrId : pkgOrId?.id || '';
  const name = typeof pkgOrId === 'string' ? '' : pkgOrId?.name || '';
  const explicitBn = typeof pkgOrId === 'string' ? '' : (pkgOrId?.nameBn || '').trim();
  const explicitIcon = typeof pkgOrId === 'string' ? '' : (pkgOrId?.icon || '').trim();
  const key = `${id} ${name}`.toLowerCase();

  if (key.includes('enterprise') || key.includes('scale') || key.includes('unlimited') || key.includes('vip') || key.includes('diganta')) {
    return {
      icon: explicitIcon || 'diamond',
      nameBn: explicitBn || 'দিগন্ত প্যাক',
      themeKey: 'enterprise',
    };
  }
  if (key.includes('growth') || key.includes('pro') || key.includes('business') || key.includes('somriddhi')) {
    return {
      icon: explicitIcon || 'workspace_premium',
      nameBn: explicitBn || 'সমৃদ্ধি প্যাক',
      themeKey: 'growth',
    };
  }
  return {
    icon: explicitIcon || 'rocket_launch',
    nameBn: explicitBn || 'নবযাত্রা প্যাক',
    themeKey: 'starter',
  };
}

export interface PackageButtonStyle {
  mode: PackageButtonColorMode;
  colorStart: string;
  colorEnd: string;
  borderColor: string;
  borderRadiusPx: number;
  borderRadiusCss: string;
  effectEnabled: boolean;
  effectStyle: ButtonEffectStyle;
  localEffectAttr: ButtonEffectStyle | 'OFF';
  backgroundCss: string;
  borderCss: string;
}

const VALID_PKG_BUTTON_EFFECTS: readonly ButtonEffectStyle[] = [
  'RISING_BUBBLES',
  'SOFT_SPARKLE',
  'SHIMMER_SWEEP',
  'GENTLE_DRIFT',
];

const DEFAULT_PACKAGE_BUTTON_THEMES: Record<
  PackageThemeKey,
  {
    mode: PackageButtonColorMode;
    colorStart: string;
    colorEnd: string;
    borderColor: string;
    borderRadiusPx: number;
    effectEnabled: boolean;
    effectStyle: ButtonEffectStyle;
  }
> = {
  starter: {
    mode: 'GRADIENT',
    colorStart: '#032679',
    colorEnd: '#f37700',
    borderColor: '#fb923c',
    borderRadiusPx: 14,
    effectEnabled: true,
    effectStyle: 'RISING_BUBBLES',
  },
  growth: {
    mode: 'GRADIENT',
    colorStart: '#5b21b6',
    colorEnd: '#d946ef',
    borderColor: '#c084fc',
    borderRadiusPx: 14,
    effectEnabled: true,
    effectStyle: 'RISING_BUBBLES',
  },
  enterprise: {
    mode: 'GRADIENT',
    colorStart: '#0c4a6e',
    colorEnd: '#0d9488',
    borderColor: '#38bdf8',
    borderRadiusPx: 14,
    effectEnabled: true,
    effectStyle: 'RISING_BUBBLES',
  },
};

export function resolvePackageButtonStyle(
  pkgOrId:
    | Partial<
        Pick<
          SubscriptionPackage,
          | 'id'
          | 'name'
          | 'nameBn'
          | 'icon'
          | 'buttonColorMode'
          | 'buttonColorStart'
          | 'buttonColorEnd'
          | 'buttonBorderColor'
          | 'buttonBorderRadiusPx'
          | 'buttonEffectEnabled'
          | 'buttonEffectStyle'
        >
      >
    | string
    | null
    | undefined,
): PackageButtonStyle {
  const visual = resolvePackageVisual(
    typeof pkgOrId === 'string'
      ? pkgOrId
      : pkgOrId
        ? { id: pkgOrId.id || '', name: pkgOrId.name || '', nameBn: pkgOrId.nameBn, icon: pkgOrId.icon }
        : null,
  );
  const fallback = DEFAULT_PACKAGE_BUTTON_THEMES[visual.themeKey];
  const pkg = typeof pkgOrId === 'string' ? null : pkgOrId;

  const mode: PackageButtonColorMode =
    pkg?.buttonColorMode === 'SOLID' || pkg?.buttonColorMode === 'GRADIENT' ? pkg.buttonColorMode : fallback.mode;
  const colorStart = (pkg?.buttonColorStart || '').trim() || fallback.colorStart;
  const colorEnd = (pkg?.buttonColorEnd || '').trim() || fallback.colorEnd;
  const borderColor = (pkg?.buttonBorderColor || '').trim() || fallback.borderColor;
  const rawRadius = Number(pkg?.buttonBorderRadiusPx);
  const borderRadiusPx =
    Number.isFinite(rawRadius) && rawRadius >= 0
      ? Math.min(999, Math.round(rawRadius))
      : fallback.borderRadiusPx;
  const borderRadiusCss = borderRadiusPx >= 999 ? '9999px' : `${borderRadiusPx}px`;
  const effectEnabled =
    typeof pkg?.buttonEffectEnabled === 'boolean' ? pkg.buttonEffectEnabled : fallback.effectEnabled;
  const effectStyle: ButtonEffectStyle =
    pkg?.buttonEffectStyle && VALID_PKG_BUTTON_EFFECTS.includes(pkg.buttonEffectStyle)
      ? pkg.buttonEffectStyle
      : fallback.effectStyle;
  const localEffectAttr: ButtonEffectStyle | 'OFF' = effectEnabled ? effectStyle : 'OFF';
  const backgroundCss =
    mode === 'SOLID' ? colorStart : `linear-gradient(95deg, ${colorStart} 0%, ${colorEnd} 100%)`;

  return {
    mode,
    colorStart,
    colorEnd,
    borderColor,
    borderRadiusPx,
    borderRadiusCss,
    effectEnabled,
    effectStyle,
    localEffectAttr,
    backgroundCss,
    borderCss: `1.5px solid ${borderColor}`,
  };
}

export function computeCyclePricing(
  pkg: Pick<SubscriptionPackage, 'monthlyPriceBdt' | 'yearlyPriceBdt'> | null | undefined,
  months: BillingCycleMonths,
): CyclePricingSummary {
  const monthly = Math.max(0, Number(pkg?.monthlyPriceBdt ?? 0));
  const yearly = Math.max(0, Number(pkg?.yearlyPriceBdt ?? monthly * 10));
  const days = billingCycleDays(months);
  const fullTotal = monthly * months;

  if (months === 12) {
    const totalBdt = yearly > 0 ? Math.round(yearly) : Math.round(fullTotal * 0.84);
    const effectiveMonthlyBdt = Math.round(totalBdt / 12);
    const savingsBdt = Math.max(0, fullTotal - totalBdt);
    const discountPct = fullTotal > 0 ? Math.round((savingsBdt / fullTotal) * 100) : 0;
    return { months, days, effectiveMonthlyBdt, totalBdt, discountPct, savingsBdt };
  }

  const discountPct = months === 6 ? 10 : months === 3 ? 5 : 0;
  const totalBdt = Math.round(fullTotal * (1 - discountPct / 100));
  const effectiveMonthlyBdt = Math.round(totalBdt / months);
  const savingsBdt = Math.max(0, fullTotal - totalBdt);
  return { months, days, effectiveMonthlyBdt, totalBdt, discountPct, savingsBdt };
}

function parseUnknownTimestampMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return null;
}

export function computeSubscriptionLifecycle(
  tenant: Pick<
    Tenant,
    'subscriptionStatus' | 'subscriptionDaysLeft' | 'subscriptionExpiresAt' | 'billingCycleMonths' | 'active' | 'createdAt' | 'updatedAt'
  > | null | undefined,
  settings?: Pick<PlatformSettings, 'gracePeriodEnabled' | 'gracePeriodDays' | 'trialDays'> | null,
  nowMs = Date.now(),
): SubscriptionLifecycle {
  const DAY_MS = 86_400_000;
  const graceEnabled = settings?.gracePeriodEnabled !== false;
  const rawGraceDays = Number(settings?.gracePeriodDays ?? 2);
  const graceDays = graceEnabled && Number.isFinite(rawGraceDays) && rawGraceDays > 0
    ? Math.min(30, Math.floor(rawGraceDays))
    : 0;

  if (!tenant) {
    return {
      phase: 'EXPIRED_LOCKED',
      daysLeft: 0,
      graceDaysLeft: 0,
      expiresAtIso: null,
      graceEndsAtIso: null,
      isLocked: true,
      inGracePeriod: false,
      totalCycleDays: 30,
      progressPct: 0,
    };
  }

  const totalCycleDays =
    tenant.subscriptionStatus === 'TRIAL'
      ? Math.max(1, Number(settings?.trialDays ?? tenant.subscriptionDaysLeft ?? 14))
      : billingCycleDays(tenant.billingCycleMonths);

  if (tenant.subscriptionStatus === 'SUSPENDED') {
    return {
      phase: 'SUSPENDED',
      daysLeft: 0,
      graceDaysLeft: 0,
      expiresAtIso: tenant.subscriptionExpiresAt ?? null,
      graceEndsAtIso: null,
      isLocked: true,
      inGracePeriod: false,
      totalCycleDays,
      progressPct: 0,
    };
  }

  // Explicitly EXPIRED or inactive (e.g., pending initial paid signup before approval)
  if (tenant.subscriptionStatus === 'EXPIRED' || tenant.active === false) {
    const expMs = parseUnknownTimestampMs(tenant.subscriptionExpiresAt);
    if (expMs !== null && graceDays > 0) {
      const graceEndsMs = expMs + graceDays * DAY_MS;
      if (nowMs >= expMs && nowMs < graceEndsMs && tenant.active !== false) {
        const graceDaysLeft = Math.max(1, Math.ceil((graceEndsMs - nowMs) / DAY_MS));
        return {
          phase: 'GRACE',
          daysLeft: 0,
          graceDaysLeft,
          expiresAtIso: new Date(expMs).toISOString(),
          graceEndsAtIso: new Date(graceEndsMs).toISOString(),
          isLocked: false,
          inGracePeriod: true,
          totalCycleDays,
          progressPct: 4,
        };
      }
    }
    return {
      phase: 'EXPIRED_LOCKED',
      daysLeft: 0,
      graceDaysLeft: 0,
      expiresAtIso: expMs ? new Date(expMs).toISOString() : null,
      graceEndsAtIso: expMs && graceDays > 0 ? new Date(expMs + graceDays * DAY_MS).toISOString() : null,
      isLocked: true,
      inGracePeriod: false,
      totalCycleDays,
      progressPct: 0,
    };
  }

  // Derive expiration timestamp: explicit subscriptionExpiresAt first, else fallback to updatedAt/createdAt + subscriptionDaysLeft
  let expiresMs = parseUnknownTimestampMs(tenant.subscriptionExpiresAt);
  if (expiresMs === null) {
    const storedDays = Number(tenant.subscriptionDaysLeft ?? (tenant.subscriptionStatus === 'TRIAL' ? 14 : 30));
    const anchorMs = parseUnknownTimestampMs(tenant.updatedAt) ?? parseUnknownTimestampMs(tenant.createdAt);
    if (anchorMs !== null && Number.isFinite(storedDays)) {
      expiresMs = anchorMs + Math.max(0, storedDays) * DAY_MS;
    } else if (Number.isFinite(storedDays) && storedDays > 0) {
      expiresMs = nowMs + storedDays * DAY_MS;
    } else {
      expiresMs = nowMs - 1000;
    }
  }

  const graceEndsMs = expiresMs + graceDays * DAY_MS;
  const expiresAtIso = new Date(expiresMs).toISOString();
  const graceEndsAtIso = graceDays > 0 ? new Date(graceEndsMs).toISOString() : expiresAtIso;

  if (nowMs < expiresMs) {
    const daysLeft = Math.max(1, Math.ceil((expiresMs - nowMs) / DAY_MS));
    const progressPct = Math.max(6, Math.min(100, Math.round((daysLeft / Math.max(totalCycleDays, daysLeft)) * 100)));
    return {
      phase: tenant.subscriptionStatus === 'TRIAL' ? 'TRIAL' : 'ACTIVE',
      daysLeft,
      graceDaysLeft: graceDays,
      expiresAtIso,
      graceEndsAtIso,
      isLocked: false,
      inGracePeriod: false,
      totalCycleDays,
      progressPct,
    };
  }

  if (graceDays > 0 && nowMs < graceEndsMs) {
    const graceDaysLeft = Math.max(1, Math.ceil((graceEndsMs - nowMs) / DAY_MS));
    return {
      phase: 'GRACE',
      daysLeft: 0,
      graceDaysLeft,
      expiresAtIso,
      graceEndsAtIso,
      isLocked: false,
      inGracePeriod: true,
      totalCycleDays,
      progressPct: 4,
    };
  }

  return {
    phase: 'EXPIRED_LOCKED',
    daysLeft: 0,
    graceDaysLeft: 0,
    expiresAtIso,
    graceEndsAtIso,
    isLocked: true,
    inGracePeriod: false,
    totalCycleDays,
    progressPct: 0,
  };
}

/**
 * Computes effective feature access per tenant:
 * Effective = (Package Features ∪ Tenant Custom Grants) - Tenant Custom Revokes
 */
export function resolveEffectiveFeatureKeys(
  tenant: Pick<Tenant, 'packageId' | 'grantedFeatures' | 'revokedFeatures' | 'subscriptionStatus'>,
  pkg: Pick<SubscriptionPackage, 'featureKeys'> | undefined,
  lifecycleLocked = false,
): Set<string> {
  if (lifecycleLocked || tenant.subscriptionStatus === 'SUSPENDED' || tenant.subscriptionStatus === 'EXPIRED') {
    return new Set<string>();
  }
  const effective = new Set<string>(pkg?.featureKeys ?? []);
  for (const key of tenant.grantedFeatures ?? []) {
    effective.add(key);
  }
  for (const key of tenant.revokedFeatures ?? []) {
    effective.delete(key);
  }
  return effective;
}

const BENGALI_TO_ASCII_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function normalizeBdPhone(raw: string): string {
  const mapped = String(raw ?? '').replace(/[০-৯]/g, (ch) => BENGALI_TO_ASCII_DIGITS[ch] ?? ch);
  const digits = mapped.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith('008801') && digits.length === 15) {
    return digits.slice(4);
  }
  return digits;
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function normalizeFraudBlockValue(blockType: FraudBlockType, raw: string): string {
  const trimmed = raw.trim();
  if (blockType === 'PHONE') {
    return normalizeBdPhone(trimmed);
  }
  return trimmed.toLowerCase().slice(0, 160);
}

function fnv1a64(input: string, seedOffset: number): string {
  let h1 = (0x811c9dc5 ^ seedOffset) >>> 0;
  let h2 = (0x9e3779b9 ^ (seedOffset * 17)) >>> 0;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function computeFraudTokenHash(blockType: FraudBlockType, raw: string): string {
  const norm = normalizeFraudBlockValue(blockType, raw);
  const canonical = `${blockType}::${norm}`;
  return `sh_${fnv1a64(canonical, 0x13)}_${fnv1a64(canonical, 0x7f)}`;
}
