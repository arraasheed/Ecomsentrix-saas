import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/landing/landing.page').then((m) => m.LandingPage),
  },
  {
    path: 'signup',
    data: { mode: 'signup' },
    loadComponent: () =>
      import('./features/auth/signup.page').then((m) => m.SignupPage),
  },
  {
    path: 'signin',
    data: { mode: 'signin' },
    loadComponent: () =>
      import('./features/auth/signup.page').then((m) => m.SignupPage),
  },
  {
    path: 'login',
    data: { mode: 'signin' },
    loadComponent: () =>
      import('./features/auth/signup.page').then((m) => m.SignupPage),
  },
  {
    path: 'super-admin',
    loadComponent: () =>
      import('./features/super-admin/super-admin.page').then((m) => m.SuperAdminPage),
  },
  {
    path: 'store/:slug',
    loadComponent: () =>
      import('./features/storefront/storefront.page').then((m) => m.StorefrontPage),
  },
  {
    path: 'store/:slug/lp/:lpSlug',
    loadComponent: () =>
      import('./features/storefront/landing-funnel.page').then((m) => m.LandingFunnelPage),
  },
  {
    path: 'store/:slug/about',
    data: { infoMode: 'about' },
    loadComponent: () =>
      import('./features/storefront/storefront-info.page').then((m) => m.StorefrontInfoPage),
  },
  {
    path: 'store/:slug/return-policy',
    data: { infoMode: 'return-policy' },
    loadComponent: () =>
      import('./features/storefront/storefront-info.page').then((m) => m.StorefrontInfoPage),
  },
  {
    path: 'store/:slug/terms',
    data: { infoMode: 'terms' },
    loadComponent: () =>
      import('./features/storefront/storefront-info.page').then((m) => m.StorefrontInfoPage),
  },
  {
    path: 'store/:slug/privacy-policy',
    data: { infoMode: 'privacy-policy' },
    loadComponent: () =>
      import('./features/storefront/storefront-info.page').then((m) => m.StorefrontInfoPage),
  },
  {
    path: 'store/:slug/blog',
    data: { infoMode: 'blog' },
    loadComponent: () =>
      import('./features/storefront/storefront-info.page').then((m) => m.StorefrontInfoPage),
  },
  {
    path: 'store/:slug/blog/:blogSlug',
    data: { infoMode: 'blog' },
    loadComponent: () =>
      import('./features/storefront/storefront-info.page').then((m) => m.StorefrontInfoPage),
  },
  {
    path: 'admin',
    loadComponent: () =>
      import('./features/store-admin/store-admin-shell').then((m) => m.StoreAdminShell),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-dashboard.page').then(
            (m) => m.AdminDashboardPage,
          ),
      },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-analytics.page').then(
            (m) => m.AdminAnalyticsPage,
          ),
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-orders.page').then(
            (m) => m.AdminOrdersPage,
          ),
      },
      {
        path: 'orders/incomplete',
        data: { incomplete: true },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-orders.page').then(
            (m) => m.AdminOrdersPage,
          ),
      },
      {
        path: 'fraud-shield',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-fraud-shield.page').then(
            (m) => m.AdminFraudShieldPage,
          ),
      },
      {
        path: 'fraud-checker-api',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-fraud-checker-api.page').then(
            (m) => m.AdminFraudCheckerApiPage,
          ),
      },
      {
        path: 'pixel-isolate',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-pixel-isolate.page').then(
            (m) => m.AdminPixelIsolatePage,
          ),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-products.page').then(
            (m) => m.AdminProductsPage,
          ),
      },
      {
        path: 'catalog',
        data: { categories: true },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-products.page').then(
            (m) => m.AdminProductsPage,
          ),
      },
      {
        path: 'customization/theme-view',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-theme-builder.page').then(
            (m) => m.AdminThemeBuilderPage,
          ),
      },
      {
        path: 'content/blogs',
        data: { tab: 'blogs' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-content.page').then(
            (m) => m.AdminContentPage,
          ),
      },
      {
        path: 'content/media',
        data: { tab: 'media' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-content.page').then(
            (m) => m.AdminContentPage,
          ),
      },
      {
        path: 'content/pages',
        data: { tab: 'pages' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-content.page').then(
            (m) => m.AdminContentPage,
          ),
      },
      {
        path: 'content/reviews',
        data: { tab: 'reviews' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-content.page').then(
            (m) => m.AdminContentPage,
          ),
      },
      {
        path: 'landing-pages',
        data: { tab: 'landing-pages' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-landing-pages.page').then(
            (m) => m.AdminLandingPagesPage,
          ),
      },
      {
        path: 'marketing/offers',
        data: { tab: 'offers' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-landing-pages.page').then(
            (m) => m.AdminLandingPagesPage,
          ),
      },
      {
        path: 'campaigns',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-campaigns.page').then(
            (m) => m.AdminCampaignsPage,
          ),
      },
      {
        path: 'campaigns/new',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-campaign-builder.page').then(
            (m) => m.AdminCampaignBuilderPage,
          ),
      },
      {
        path: 'campaigns/:id/edit',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-campaign-builder.page').then(
            (m) => m.AdminCampaignBuilderPage,
          ),
      },
      {
        path: 'feature-hub',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-settings-hub.page').then(
            (m) => m.AdminSettingsHubPage,
          ),
      },
      {
        path: 'settings/all-settings',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-general-settings.page').then(
            (m) => m.AdminGeneralSettingsPage,
          ),
      },
      {
        path: 'settings/payment-methods',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-payment-gateways.page').then(
            (m) => m.AdminPaymentGatewaysPage,
          ),
      },
      {
        path: 'settings/:settingKey',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-setting-detail.page').then(
            (m) => m.AdminSettingDetailPage,
          ),
      },
      {
        path: 'finance/payment-gateways',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-payment-gateways.page').then(
            (m) => m.AdminPaymentGatewaysPage,
          ),
      },
      {
        path: 'accounts/ledger',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-accounts.page').then(
            (m) => m.AdminAccountsPage,
          ),
      },
      {
        path: 'reports/accounts-preview',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-accounts.page').then(
            (m) => m.AdminAccountsPage,
          ),
      },
      {
        path: 'suppliers',
        data: { tab: 'suppliers' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-suppliers.page').then(
            (m) => m.AdminSuppliersPage,
          ),
      },
      {
        path: 'suppliers/direct-purchase',
        data: { tab: 'direct-purchase' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-suppliers.page').then(
            (m) => m.AdminSuppliersPage,
          ),
      },
      {
        path: 'suppliers/purchase-history',
        data: { tab: 'history' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-suppliers.page').then(
            (m) => m.AdminSuppliersPage,
          ),
      },
      {
        path: 'requisitions',
        data: { tab: 'requisitions' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-suppliers.page').then(
            (m) => m.AdminSuppliersPage,
          ),
      },
      {
        path: 'stock-adjustment',
        data: { tab: 'adjustments' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-inventory-erp.page').then(
            (m) => m.AdminInventoryErpPage,
          ),
      },
      {
        path: 'damage',
        data: { tab: 'damage' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-inventory-erp.page').then(
            (m) => m.AdminInventoryErpPage,
          ),
      },
      {
        path: 'reports/asset-valuation',
        data: { tab: 'valuation' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-inventory-erp.page').then(
            (m) => m.AdminInventoryErpPage,
          ),
      },
      {
        path: 'customers',
        data: { section: 'customers' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-setting-detail.page').then(
            (m) => m.AdminSettingDetailPage,
          ),
      },
      {
        path: 'billing',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-billing.page').then(
            (m) => m.AdminBillingPage,
          ),
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/store-admin/pages/admin-notifications.page').then(
            (m) => m.AdminNotificationsPage,
          ),
      },
      {
        path: 'support',
        data: { section: 'support' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-setting-detail.page').then(
            (m) => m.AdminSettingDetailPage,
          ),
      },
      {
        path: 'staff',
        data: { section: 'staff' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-setting-detail.page').then(
            (m) => m.AdminSettingDetailPage,
          ),
      },
      {
        path: 'staff/office-management',
        data: { section: 'staff-office' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-setting-detail.page').then(
            (m) => m.AdminSettingDetailPage,
          ),
      },
      {
        path: 'profile',
        data: { section: 'profile' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-setting-detail.page').then(
            (m) => m.AdminSettingDetailPage,
          ),
      },
      {
        path: 'tutorials',
        data: { mode: 'tutorials' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-learning.page').then(
            (m) => m.AdminLearningPage,
          ),
      },
      {
        path: 'changelog',
        data: { mode: 'changelog' },
        loadComponent: () =>
          import('./features/store-admin/pages/admin-learning.page').then(
            (m) => m.AdminLearningPage,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
