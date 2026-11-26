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
  manualBkashNumber?: string;
  manualNagadNumber?: string;
  supportWhatsapp?: string;
  updatedAt?: unknown;
}

export interface SubscriptionPackage {
  id: string;
  name: string;
  audience?: string;
  monthlyPriceBdt: number;
  yearlyPriceBdt: number;
  productLimit: number;
  monthlyOrderLimit: number;
  staffLimit: number;
  featureKeys: string[];
  isPopular?: boolean;
  sortOrder?: number;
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
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  reviewNote?: string;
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

export interface FraudCheckResult {
  phone: string;
  successRate: number;
  totalParcels: number;
  delivered: number;
  cancelled: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
  source: 'LIVE_API' | 'BD_CARRIER_HEURISTIC';
  couriers: {
    name: string;
    total: number;
    delivered: number;
    cancelled: number;
    successRate: number;
  }[];
  checkedAt: string;
}

/**
 * Computes effective feature access per tenant:
 * Effective = (Package Features ∪ Tenant Custom Grants) - Tenant Custom Revokes
 */
export function resolveEffectiveFeatureKeys(
  tenant: Pick<Tenant, 'packageId' | 'grantedFeatures' | 'revokedFeatures' | 'subscriptionStatus'>,
  pkg: Pick<SubscriptionPackage, 'featureKeys'> | undefined,
): Set<string> {
  if (tenant.subscriptionStatus === 'SUSPENDED' || tenant.subscriptionStatus === 'EXPIRED') {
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

export function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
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
