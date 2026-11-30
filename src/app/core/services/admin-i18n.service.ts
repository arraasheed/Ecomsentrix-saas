import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export type AdminLang = 'EN' | 'BN';

const STORAGE_KEY = 'ecomsentrix_admin_lang';

const DICT: Record<string, { en: string; bn: string }> = {
  // Shell Navigation
  'nav.dashboard': { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
  'nav.analytics': { en: 'Analytics', bn: 'অ্যানালিটিক্স' },
  'nav.orders': { en: 'Orders', bn: 'অর্ডার' },
  'nav.orders_all': { en: 'All Orders', bn: 'সকল অর্ডার' },
  'nav.orders_incomplete': { en: 'Incomplete Orders', bn: 'অসম্পূর্ণ অর্ডার' },
  'nav.fraud_shield': { en: 'Fraud Shield & Blocker', bn: 'ফ্রড শিল্ড ও ব্লকার' },
  'nav.fraud_checker_api': { en: 'Fraud Checker API', bn: 'ফ্রড চেকার এপিআই' },
  'nav.pixel_isolate': { en: 'Pixel Isolate', bn: 'পিক্সেল আইসোলেট' },
  'nav.products_catalog': { en: 'Products & Catalog', bn: 'পণ্য ও ক্যাটালগ' },
  'nav.products_all': { en: 'All Products', bn: 'সকল পণ্য' },
  'nav.categories': { en: 'Categories', bn: 'ক্যাটাগরি' },
  'nav.landing_offers': { en: 'Landing & Offers', bn: 'ল্যান্ডিং ও অফার' },
  'nav.landing_pages': { en: 'Landing Pages', bn: 'ল্যান্ডিং পেজ' },
  'nav.offers_coupons': { en: 'Offers & Coupons', bn: 'অফার ও কুপন' },
  'nav.campaigns': { en: 'Campaigns', bn: 'ক্যাম্পেইন' },
  'nav.theme_studio': { en: 'Templates', bn: 'টেম্পলেটস' },
  'nav.content_cms': { en: 'Content & Pages', bn: 'কনটেন্ট ও পেজ' },
  'nav.blogs': { en: 'Blogs & Articles', bn: 'ব্লগ ও আর্টিকেল' },
  'nav.media_gallery': { en: 'Media Gallery', bn: 'মিডিয়া গ্যালারি' },
  'nav.policy_pages': { en: 'Policy Pages', bn: 'পলিসি পেজ' },
  'nav.reviews': { en: 'Product Reviews', bn: 'পণ্যের রিভিউ' },
  'nav.settings_hub': { en: 'Settings & Features Hub', bn: 'সেটিংস ও ফিচার হাব' },
  'nav.customers': { en: 'Customers CRM', bn: 'কাস্টমার সিআরএম' },
  'nav.payment_gateways': { en: 'Payment Gateways', bn: 'পেমেন্ট গেটওয়ে' },
  'nav.accounts_finance': { en: 'Accounts & Finance', bn: 'অ্যাকাউন্টস ও ফিন্যান্স' },
  'nav.wallets_ledger': { en: 'Wallets & Ledger', bn: 'ওয়ালেট ও লেজার' },
  'nav.asset_valuation': { en: 'Asset Valuation', bn: 'অ্যাসেট ভ্যালুয়েশন' },
  'nav.suppliers_erp': { en: 'Suppliers & Stock ERP', bn: 'সাপ্লায়ার ও স্টক ERP' },
  'nav.suppliers_all': { en: 'All Suppliers', bn: 'সকল সাপ্লায়ার' },
  'nav.direct_purchase': { en: 'Direct Purchase', bn: 'সরাসরি ক্রয়' },
  'nav.purchase_history': { en: 'Purchase History', bn: 'ক্রয় ইতিহাস' },
  'nav.requisitions': { en: 'Requisitions', bn: 'রিকুইজিশন' },
  'nav.stock_adjustment': { en: 'Stock Adjustment', bn: 'স্টক অ্যাডজাস্টমেন্ট' },
  'nav.damage_inventory': { en: 'Damage Inventory', bn: 'ড্যামেজ ইনভেন্টরি' },
  'nav.billing': { en: 'Billing', bn: 'বিলিং' },
  'nav.notifications': { en: 'Notifications', bn: 'নোটিফিকেশন' },
  'nav.support_staff': { en: 'Support & Staff', bn: 'সাপোর্ট ও স্টাফ' },
  'nav.support_tickets': { en: 'Support Tickets', bn: 'সাপোর্ট টিকিট' },
  'nav.staff_rbac': { en: 'Staff & RBAC', bn: 'স্টাফ ও রোল' },
  'nav.staff_office': { en: 'Agent Office App (Optional)', bn: 'এজেন্ট অফিস অ্যাপ (অপশনাল)' },
  'nav.tutorials': { en: 'Video Tutorials', bn: 'ভিডিও টিউটোরিয়াল' },
  'nav.changelog': { en: 'Release Changelog', bn: 'রিলিজ চেঞ্জলগ' },
  'nav.store_profile': { en: 'Store Profile', bn: 'স্টোর প্রোফাইল' },

  // Mobile Footer Bar
  'mob.dashboard': { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
  'mob.product': { en: 'Product', bn: 'পণ্য' },
  'mob.orders': { en: 'Orders', bn: 'অর্ডার' },
  'mob.alerts': { en: 'Alerts', bn: 'অ্যালার্ট' },
  'mob.shield': { en: 'Shield', bn: 'শিল্ড' },
  'mob.menu': { en: 'Menu', bn: 'মেনু' },

  // Top Header & Shell Actions
  'shell.store_admin': { en: 'Store Admin', bn: 'স্টোর অ্যাডমিন' },
  'shell.no_store': { en: 'No Store Selected', bn: 'কোনো স্টোর সিলেক্ট নেই' },
  'shell.view_store': { en: 'View Store', bn: 'স্টোর দেখুন' },
  'shell.visit_store': { en: 'Visit Live Storefront', bn: 'লাইভ স্টোরফ্রন্ট দেখুন' },
  'shell.super': { en: 'Super', bn: 'সুপার' },
  'shell.sign_out': { en: 'Sign Out', bn: 'লগ আউট' },
  'shell.admin_panel': { en: 'Admin panel', bn: 'অ্যাডমিন প্যানেল' },
  'shell.panel_current_ver': { en: 'Current version', bn: 'বর্তমান ভার্সন' },
  'shell.up_to_date': { en: 'Panel up to date', bn: 'প্যানেল আপ টু ডেট' },
  'shell.new_update_available': { en: 'New update available', bn: 'নতুন আপডেট পাওয়া গেছে' },
  'shell.update_ready': { en: 'Update ready', bn: 'নতুন আপডেট প্রস্তুত' },
  'shell.check_ota': { en: 'Check OTA', bn: 'OTA চেক' },
  'shell.install': { en: 'Install', bn: 'ইনস্টল' },
  'shell.update_available': { en: 'Update available', bn: 'নতুন আপডেট পাওয়া গেছে' },
  'shell.update_subtitle': { en: 'A new version is ready to install.', bn: 'নতুন ভার্সন ইনস্টল করার জন্য প্রস্তুত।' },
  'shell.current_ver': { en: 'CURRENT VERSION', bn: 'বর্তমান ভার্সন' },
  'shell.latest_ver': { en: 'APP LATEST VERSION', bn: 'নতুন ভার্সন' },
  'shell.update_now': { en: 'Update Now', bn: 'এখনই আপডেট করুন' },
  'shell.updating': { en: 'Updating...', bn: 'আপডেট হচ্ছে...' },
  'shell.not_now': { en: 'Not now', bn: 'পরে করব' },

  // Dashboard Page
  'dash.title': { en: 'Overview', bn: 'ওভারভিউ' },
  'dash.subtitle': {
    en: 'Real-time order velocity, courier mix, and profit snapshot for',
    bn: 'রিয়েল-টাইম অর্ডার, কুরিয়ার অবস্থা ও লাভের সারসংক্ষেপ —',
  },
  'dash.all_time': { en: 'All Time', bn: 'সব সময়' },
  'dash.today': { en: 'Today', bn: 'আজকে' },
  'dash.last_7d': { en: 'Last 7 Days', bn: 'গত ৭ দিন' },
  'dash.this_month': { en: 'This Month', bn: 'এই মাস' },
  'dash.see_more': { en: 'See More', bn: 'বিস্তারিত দেখুন' },
  'dash.hide_fin': { en: 'Hide Financials', bn: 'হিসাব লুকান' },
  'dash.kpi_total': { en: 'Total Orders', bn: 'মোট অর্ডার' },
  'dash.kpi_total_sub': { en: 'All active orders', bn: 'সকল সক্রিয় অর্ডার' },
  'dash.kpi_courier': { en: 'Sent to Courier', bn: 'কুরিয়ারে প্রেরিত' },
  'dash.kpi_courier_sub': { en: 'In transit parcels', bn: 'ডেলিভারির পথে পার্সেল' },
  'dash.kpi_confirmed': { en: 'Confirmed', bn: 'কনফার্মড' },
  'dash.kpi_confirmed_sub': { en: 'Ready for dispatch', bn: 'পাঠানোর জন্য প্রস্তুত' },
  'dash.kpi_pending': { en: 'Pending', bn: 'পেন্ডিং' },
  'dash.kpi_pending_sub': { en: 'Awaiting call verify', bn: 'কল কনফার্মের অপেক্ষায়' },
  'dash.kpi_cancelled': { en: 'Cancelled', bn: 'বাতিল' },
  'dash.kpi_cancelled_sub': { en: 'Cancel ratio', bn: 'বাতিলের হার' },
  'dash.kpi_hold': { en: 'On Hold', bn: 'হোল্ড' },
  'dash.kpi_hold_sub': { en: 'Requires follow-up', bn: 'ফলো-আপ প্রয়োজন' },
  'dash.kpi_delivered': { en: 'Delivered', bn: 'ডেলিভার্ড' },
  'dash.kpi_delivered_sub': { en: 'Completed COD/Paid', bn: 'সম্পন্ন COD/পেইড' },
  'dash.kpi_unread': { en: 'Unread Orders', bn: 'নতুন অর্ডার' },
  'dash.kpi_unread_sub': { en: 'New unreviewed', bn: 'এখনও দেখা হয়নি' },
  'dash.fin_revenue': { en: 'Total Revenue', bn: 'মোট বিক্রয়' },
  'dash.fin_cogs': { en: 'Estimated COGS', bn: 'পণ্য ক্রয় খরচ' },
  'dash.fin_profit': { en: 'Est. Gross Profit', bn: 'আনুমানিক মোট লাভ' },
  'dash.fin_margin': { en: 'Gross Margin', bn: 'লাভের হার' },
  'dash.fin_low_stock': { en: 'Low Stock SKUs', bn: 'লো-স্টক পণ্য' },
  'dash.fin_pixel': { en: 'Pixel Isolate Held', bn: 'পিক্সেল হোল্ড ইভেন্ট' },
  'dash.vol_title': { en: 'Order Volume & Revenue Mix', bn: 'অর্ডার ধাপ ও বিক্রয় বিবরণ' },
  'dash.vol_sub': { en: 'Breakdown across order lifecycle stages', bn: 'অর্ডার স্ট্যাটাস অনুযায়ী বিভাজন' },
  'dash.view_orders': { en: 'View Orders →', bn: 'অর্ডার দেখুন →' },
  'dash.top_items': { en: 'Top Catalog Items', bn: 'শীর্ষ ক্যাটালগ পণ্য' },
  'dash.manage': { en: 'Manage →', bn: 'ম্যানেজ →' },
  'dash.recent_orders': { en: 'Recent Orders', bn: 'সাম্প্রতিক অর্ডারসমূহ' },
  'dash.manage_all': { en: 'Manage All →', bn: 'সব দেখুন →' },

  // Settings & Features Hub
  'hub.active_plan': { en: 'Active Plan', bn: 'সক্রিয় প্যাকেজ' },
  'hub.days_left': { en: 'days remaining', bn: 'দিন বাকি' },
  'hub.title_suffix': { en: 'Settings & Features Hub', bn: 'সেটিংস ও ফিচার হাব' },
  'hub.subtitle': {
    en: 'Unlocked modules open immediately. Locked pro modules include live preview & instant bKash/Nagad or auto-gateway upgrade.',
    bn: 'আনলক করা মডিউলগুলো সরাসরি ব্যবহার করুন। লকড প্রো মডিউল প্রিভিউ দেখে bKash/Nagad-এ তাৎক্ষণিক আনলক করুন।',
  },
  'hub.upgrade_pkg': { en: 'Upgrade Package', bn: 'প্যাকেজ আপগ্রেড' },
  'hub.search_placeholder': { en: 'Search 24+ store modules...', bn: '২৪+ মডিউল খুঁজুন...' },
  'hub.active': { en: 'Active', bn: 'সক্রিয়' },
  'hub.configure': { en: 'Configure Module', bn: 'সেটিংস খুলুন' },
  'hub.preview': { en: 'Preview', bn: 'প্রিভিউ' },
  'hub.unlock': { en: 'Unlock', bn: 'আনলক' },
  'hub.requests_title': { en: 'My Upgrade & Unlock Requests', bn: 'আমার আপগ্রেড ও আনলক অনুরোধ' },
  'hub.requests_empty': {
    en: 'No unlock or package upgrade transactions submitted yet.',
    bn: 'এখনও কোনো প্যাকেজ বা ফিচার আনলক অনুরোধ পাঠানো হয়নি।',
  },

  // Super Admin & Sidebar Sections
  'sec.overview': { en: 'OVERVIEW', bn: 'ওভারভিউ' },
  'sec.store': { en: 'STORE', bn: 'স্টোর' },
  'sec.growth': { en: 'SHIELD & PIXEL', bn: 'শিল্ড ও পিক্সেল' },
  'sec.design': { en: 'DESIGN', bn: 'ডিজাইন' },
  'sec.finance': { en: 'FINANCE & ERP', bn: 'ফিন্যান্স ও ERP' },
  'sec.admin': { en: 'ADMIN', bn: 'অ্যাডমিন' },
  'sa.title': { en: 'Ecomsentrix', bn: 'ইকোসেন্ট্রিক্স' },
  'sa.sync_catalog': { en: 'Sync Default Catalog', bn: 'ডিফল্ট ক্যাটালগ সিঙ্ক' },
  'sa.syncing': { en: 'Syncing...', bn: 'সিঙ্ক হচ্ছে...' },
  'sa.open_store_admin': { en: 'Open Store Admin', bn: 'স্টোর অ্যাডমিন খুলুন' },
  'sa.public_landing': { en: 'Public Landing Page', bn: 'পাবলিক ল্যান্ডিং পেজ' },
  'sa.mob_overview': { en: 'Overview', bn: 'ওভারভিউ' },
  'sa.mob_stores': { en: 'Stores', bn: 'স্টোরসমূহ' },
  'sa.mob_packages': { en: 'Packages', bn: 'প্যাকেজ' },
  'sa.mob_billing': { en: 'Billing', bn: 'বিলিং' },
  'sa.mob_menu': { en: 'Menu', bn: 'মেনু' },
};

@Injectable({
  providedIn: 'root',
})
export class AdminI18nService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly lang = signal<AdminLang>('EN');

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'BN' || saved === 'EN') {
        this.lang.set(saved);
        this.doc.documentElement.lang = saved === 'BN' ? 'bn' : 'en';
      }
    }
  }

  toggleLang(): void {
    const next: AdminLang = this.lang() === 'EN' ? 'BN' : 'EN';
    this.setLang(next);
  }

  setLang(lang: AdminLang): void {
    this.lang.set(lang);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(STORAGE_KEY, lang);
      this.doc.documentElement.lang = lang === 'BN' ? 'bn' : 'en';
    }
  }

  t(key: string): string {
    const entry = DICT[key];
    if (!entry) return key;
    return this.lang() === 'BN' ? entry.bn : entry.en;
  }

  bi(en: string, bn: string): string {
    return this.lang() === 'BN' ? bn : en;
  }
}
