import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import { StoreThemeConfig, sanitizeId } from '../../../core/models/saas.models';
import {
  StorefrontPageView,
  TEMPLATE_CATALOG_CARDS,
  TemplateCatalogCard,
  ThemeBuilderConfig,
  mergeBuilderConfig,
} from '../../../core/models/theme-builder.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { FontEngineService, PRESET_FONTS } from '../../../core/services/font-engine.service';
import { DEFAULT_THEME_CONFIG, SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { SentrixCommerceStorefront } from '../../storefront/sentrix-commerce/sentrix-commerce-storefront';
import { TenantAdminService } from '../services/tenant-admin.service';
import {
  PREVIEW_FALLBACK_CATEGORIES,
  PREVIEW_FALLBACK_PRODUCTS,
  ThemeCustomizerShell,
} from './theme-builder/theme-customizer-shell';

type CardPreviewView = 'home' | 'category' | 'product';

@Component({
  selector: 'app-admin-theme-builder-page',
  imports: [MatIconModule, ThemeCustomizerShell, SentrixCommerceStorefront],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4">
      <!-- ==================== 8 READY-MADE TEMPLATES GRID (2-COL MOBILE · 4-COL DESKTOP) ==================== -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        @for (tpl of templates; track tpl.id) {
          @let isActive = tpl.available && builderDraft().templateId === tpl.id;
          @let accent = isActive ? activePrimaryColor() : tpl.primaryPreviewColor;
          <article
            class="group flex flex-col overflow-hidden rounded-2xl border bg-white dark:bg-[#11141C] transition-all hover:shadow-md"
            [class]="
              isActive
                ? 'border-[#F37700] ring-2 ring-[#F37700]/20'
                : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
            "
          >
            <!-- ==================== TALL AUTHENTIC MINIATURE STOREFRONT PREVIEW ==================== -->
            <div
              class="relative aspect-[4/4.35] w-full overflow-hidden flex flex-col select-none"
              [style.background-color]="tpl.surfacePreviewColor"
            >
              <!-- Top Browser Chrome Strip -->
              <div class="flex items-center justify-between gap-1 bg-white/95 dark:bg-[#151923] px-2 py-1.5 border-b border-slate-200/80 dark:border-white/10 shrink-0">
                <div class="flex items-center gap-1">
                  <span class="h-1.5 w-1.5 rounded-full bg-rose-400"></span>
                  <span class="h-1.5 w-1.5 rounded-full bg-amber-400"></span>
                  <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                </div>

                @if (tpl.available) {
                  <!-- Interactive 3-View Switcher on Sentrix Commerce (Home | Category | Product) -->
                  <div class="flex items-center rounded-md bg-slate-100 dark:bg-white/[0.08] p-0.5 text-[8.5px] sm:text-[9px] font-bold">
                    <button
                      type="button"
                      (click)="sentrixPreviewTab.set('home')"
                      class="rounded px-1.5 py-0.5 transition-colors"
                      [class]="sentrixPreviewTab() === 'home' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs' : 'text-slate-500 dark:text-slate-300'"
                    >
                      Home
                    </button>
                    <button
                      type="button"
                      (click)="sentrixPreviewTab.set('category')"
                      class="rounded px-1.5 py-0.5 transition-colors"
                      [class]="sentrixPreviewTab() === 'category' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs' : 'text-slate-500 dark:text-slate-300'"
                    >
                      Shop
                    </button>
                    <button
                      type="button"
                      (click)="sentrixPreviewTab.set('product')"
                      class="rounded px-1.5 py-0.5 transition-colors"
                      [class]="sentrixPreviewTab() === 'product' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs' : 'text-slate-500 dark:text-slate-300'"
                    >
                      Item
                    </button>
                  </div>
                } @else {
                  <span class="inline-flex items-center gap-0.5 rounded bg-slate-100 dark:bg-white/[0.08] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                    {{ i18n.bi('Soon', 'শীঘ্রই') }}
                  </span>
                }
              </div>

              <!-- Miniature Storefront Viewport Body -->
              @if (tpl.available) {
                <!-- ===== SENTRIX COMMERCE: REAL FULL-PAGE SCALED LIVE PREVIEW (HOME | SHOP | ITEM) ===== -->
                <div
                  #sentrixMiniViewport
                  class="relative flex-1 w-full overflow-hidden bg-white dark:bg-[#0B0D13] pointer-events-none select-none"
                >
                  <div
                    class="absolute top-0 left-0 origin-top-left"
                    [style.width.px]="1280"
                    [style.transform]="'scale(' + miniPreviewScale() + ')'"
                  >
                    <app-sentrix-commerce-storefront
                      [tenant]="saas.activeTenant()"
                      [storeSlug]="saas.activeTenant()?.slug || 'sentrix-commerce'"
                      [builderConfig]="builderDraft()"
                      [previewMode]="false"
                      [miniaturePreview]="true"
                      [previewViewport]="'desktop'"
                      [externalPage]="sentrixPreviewPage()"
                      [categories]="previewCategories()"
                      [products]="previewProducts()"
                      [offers]="[]"
                      [reviews]="[]"
                      [cart]="[]"
                      [cartCount]="0"
                      [cartSubtotal]="0"
                      [deliveryCharge]="60"
                      [discountAmount]="0"
                      [grandTotal]="0"
                      [checkoutForm]="previewCheckoutForm"
                      [isBn]="builderDraft().themeSettings.storeSettings.defaultLanguage === 'BN'"
                    />
                  </div>
                </div>
              } @else {
                <!-- ===== COMING SOON NICHE MINIATURE STOREFRONT PREVIEW ===== -->
                <div class="relative flex-1 flex flex-col bg-white dark:bg-[#0E1118] p-2 gap-1.5 overflow-hidden">
                  <!-- Mini Niche Header -->
                  <div class="flex items-center justify-between gap-1">
                    <div class="flex items-center gap-1 min-w-0">
                      <span
                        class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-white"
                        [style.background-color]="accent"
                      >
                        <mat-icon class="!text-[9px] !w-2.5 !h-2.5">{{ tpl.categoryIcon }}</mat-icon>
                      </span>
                      <span class="text-[8px] font-extrabold text-slate-800 dark:text-slate-200 truncate">
                        {{ tpl.name }}
                      </span>
                    </div>
                    <div class="flex items-center gap-0.5">
                      <span class="h-2 w-2 rounded-full" [style.background-color]="accent"></span>
                      <span class="h-2 w-2 rounded-full" [style.background-color]="tpl.secondaryPreviewColor"></span>
                    </div>
                  </div>

                  <!-- Mini Framed Hero Card -->
                  <div class="relative flex-1 min-h-0 overflow-hidden rounded-lg bg-slate-900">
                    <img
                      [src]="tpl.thumbnailImage"
                      [alt]="tpl.name"
                      class="h-full w-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-105"
                      referrerpolicy="no-referrer"
                    />
                    <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent p-2 flex flex-col justify-end">
                      <span
                        class="w-fit rounded px-1.5 py-0.5 text-[6.5px] font-bold uppercase tracking-wider text-white"
                        [style.background-color]="accent"
                      >
                        {{ i18n.bi(tpl.categoryLabel, tpl.categoryLabelBn) }}
                      </span>
                      <p class="mt-0.5 text-[8.5px] font-extrabold leading-tight text-white line-clamp-1">
                        {{ tpl.heroHeadline }}
                      </p>
                    </div>
                  </div>

                  <!-- Mini 3-Card Product Row Skeleton -->
                  <div class="grid grid-cols-3 gap-1">
                    <div class="rounded-md p-1 border border-slate-100 dark:border-white/10" [style.background-color]="tpl.surfacePreviewColor">
                      <div class="h-4 rounded bg-black/10"></div>
                      <div class="mt-1 h-1 w-3/4 rounded bg-black/20"></div>
                    </div>
                    <div class="rounded-md p-1 border border-slate-100 dark:border-white/10" [style.background-color]="tpl.surfacePreviewColor">
                      <div class="h-4 rounded bg-black/10"></div>
                      <div class="mt-1 h-1 w-2/3 rounded bg-black/20"></div>
                    </div>
                    <div class="rounded-md p-1 border border-slate-100 dark:border-white/10" [style.background-color]="tpl.surfacePreviewColor">
                      <div class="h-4 rounded bg-black/10"></div>
                      <div class="mt-1 h-1 w-4/5 rounded bg-black/20"></div>
                    </div>
                  </div>
                </div>
              }
            </div>

            <!-- ==================== COMPACT CLEAN CARD FOOTER ==================== -->
            <div class="flex flex-1 flex-col justify-between p-2.5 sm:p-3 gap-2.5">
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-1.5">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <h2 class="text-xs sm:text-[13px] font-extrabold tracking-tight text-slate-950 dark:text-white truncate">
                      {{ i18n.bi(tpl.name, tpl.nameBn) }}
                    </h2>
                    @if (isActive) {
                      <span class="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/25">
                        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                        <span>{{ i18n.bi('Active', 'চালু') }}</span>
                      </span>
                    }
                  </div>
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-slate-100 dark:ring-white/10"
                    [style.background-color]="accent"
                  ></span>
                </div>
                <p class="text-[10.5px] sm:text-[11px] leading-snug text-slate-500 dark:text-slate-400 line-clamp-1">
                  {{ i18n.bi(tpl.categoryLabel, tpl.categoryLabelBn) }}
                </p>
              </div>

              <!-- Compact Actions -->
              <div class="flex items-center gap-1.5">
                @if (tpl.available) {
                  @if (saas.activeTenant(); as tenant) {
                    <a
                      [href]="'/store/' + tenant.slug"
                      target="_blank"
                      rel="noopener noreferrer"
                      [attr.aria-label]="i18n.bi('Live Preview', 'লাইভ প্রিভিউ')"
                      class="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">visibility</mat-icon>
                      <span class="hidden sm:inline">{{ i18n.bi('Preview', 'প্রিভিউ') }}</span>
                    </a>
                  }
                  <button
                    type="button"
                    (click)="openCustomizer()"
                    class="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-[#F37700] px-2.5 text-[11px] font-bold text-white shadow-xs hover:bg-[#dc6b00]"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">tune</mat-icon>
                    <span class="truncate">{{ i18n.bi('Customize', 'কাস্টমাইজ') }}</span>
                  </button>
                } @else {
                  <button
                    type="button"
                    disabled
                    class="inline-flex h-8 w-full items-center justify-center gap-1 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-[10.5px] font-semibold text-slate-400 cursor-not-allowed"
                  >
                    <mat-icon class="!text-[13px] !w-3.5 !h-3.5">schedule</mat-icon>
                    <span>{{ i18n.bi('Coming Soon', 'শীঘ্রই আসছে') }}</span>
                  </button>
                }
              </div>
            </div>
          </article>
        }
      </div>

      <!-- ==================== FULL-SCREEN LIVE THEME CUSTOMIZER (WITH BUILT-IN FONT ENGINE) ==================== -->
      @if (customizerOpen()) {
        <app-theme-customizer-shell
          [tenant]="saas.activeTenant()"
          [config]="builderDraft()"
          [categories]="tenantAdmin.categories()"
          [products]="tenantAdmin.products()"
          [saveStatus]="draftSaveStatus()"
          [publishing]="publishing()"
          [storeFontEn]="storeFontEn()"
          [storeFontBn]="storeFontBn()"
          [enFonts]="enFonts()"
          [bnFonts]="bnFonts()"
          [savingFonts]="savingFonts()"
          (configChange)="onDraftConfigChange($event)"
          (fontsChange)="onCustomizerFontsChange($event)"
          (saveFontsRequested)="saveFontsOnly()"
          (addCustomFontRequested)="addCustomFontFromCustomizer($event)"
          (publishRequested)="publishBuilderConfig()"
          (discardRequested)="discardBuilderDraft()"
          (closeRequested)="closeCustomizer()"
        />
      }
    </div>
  `,
})
export class AdminThemeBuilderPage implements AfterViewInit, OnDestroy {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  readonly tenantAdmin = inject(TenantAdminService);
  private readonly fbService = inject(FirebaseService);
  private readonly fonts = inject(FontEngineService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly formBuilder = inject(FormBuilder);

  readonly sentrixMiniViewport = viewChild<ElementRef<HTMLElement>>('sentrixMiniViewport');

  readonly templates: TemplateCatalogCard[] = TEMPLATE_CATALOG_CARDS;
  readonly sentrixPreviewTab = signal<CardPreviewView>('home');
  readonly miniPreviewScale = signal<number>(0.22);
  readonly customizerOpen = signal<boolean>(false);
  readonly builderDraft = signal<ThemeBuilderConfig>(mergeBuilderConfig(undefined));
  readonly draftSaveStatus = signal<'idle' | 'saving' | 'saved'>('saved');
  readonly publishing = signal<boolean>(false);
  readonly savingFonts = signal<boolean>(false);

  readonly storeFontEn = signal<string>('Plus Jakarta Sans');
  readonly storeFontBn = signal<string>('Hind Siliguri');

  readonly previewCheckoutForm = this.formBuilder.group({
    customerName: [''],
    customerPhone: [''],
    customerAddress: [''],
    deliveryZone: ['INSIDE_DHAKA'],
    paymentMethod: ['COD'],
    note: [''],
  });

  readonly sentrixPreviewPage = computed<StorefrontPageView>(() => {
    const t = this.sentrixPreviewTab();
    return t === 'category' ? 'catalog' : t;
  });

  readonly previewCategories = computed(() => {
    const live = this.tenantAdmin.categories();
    return live.length > 0 ? live : PREVIEW_FALLBACK_CATEGORIES;
  });

  readonly previewProducts = computed(() => {
    const live = this.tenantAdmin.products();
    return live.length > 0 ? live : PREVIEW_FALLBACK_PRODUCTS;
  });

  private autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private initializedForTenantId = '';

  readonly allFonts = computed(() => {
    const map = new Map<string, { id: string; familyName: string; language: 'EN' | 'BN' }>();
    for (const f of [...PRESET_FONTS, ...this.saas.customFonts()]) {
      map.set(`${f.language}_${f.familyName}`, f);
    }
    return Array.from(map.values());
  });

  readonly enFonts = computed(() => this.allFonts().filter((f) => f.language === 'EN'));
  readonly bnFonts = computed(() => this.allFonts().filter((f) => f.language === 'BN'));

  readonly activePrimaryColor = computed(
    () => this.builderDraft().themeSettings.colours.primary || '#EE2B55',
  );

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      if (!t || this.initializedForTenantId === t.id) return;
      this.initializedForTenantId = t.id;
      const cfg = t.themeConfig ?? DEFAULT_THEME_CONFIG;
      const merged = mergeBuilderConfig(cfg.builderDraft ?? cfg.builder, {
        storeName: t.name || 'Sentrix Commerce',
        hotline: t.chatWidgetConfig?.whatsappNumber || '+880 1700-000000',
        checkoutLanguage: cfg.checkoutLanguage,
      });
      this.builderDraft.set(merged);
      const en = t.storeFontEn || 'Plus Jakarta Sans';
      const bn = t.storeFontBn || 'Hind Siliguri';
      this.storeFontEn.set(en);
      this.storeFontBn.set(bn);
      this.fonts.applyStoreFonts(en, bn, this.saas.customFonts());
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const host = this.sentrixMiniViewport()?.nativeElement;
    if (!host) return;

    const updateScale = (width: number) => {
      if (width > 20) {
        this.miniPreviewScale.set(Math.min(0.45, Math.max(0.11, width / 1280)));
      }
    };
    updateScale(host.clientWidth);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width;
        if (w) updateScale(w);
      });
      this.resizeObserver.observe(host);
    }
  }

  ngOnDestroy(): void {
    if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.tenantAdmin.fullscreenCustomizerOpen.set(false);
  }

  openCustomizer(): void {
    this.fonts.applyStoreFonts(this.storeFontEn(), this.storeFontBn(), this.saas.customFonts());
    this.customizerOpen.set(true);
    this.tenantAdmin.fullscreenCustomizerOpen.set(true);
  }

  closeCustomizer(): void {
    this.customizerOpen.set(false);
    this.tenantAdmin.fullscreenCustomizerOpen.set(false);
  }

  onDraftConfigChange(next: ThemeBuilderConfig): void {
    this.builderDraft.set(next);
    this.draftSaveStatus.set('saving');
    if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = setTimeout(() => {
      void this.persistDraftOnly(next);
    }, 900);
  }

  onCustomizerFontsChange(pair: { en: string; bn: string }): void {
    this.storeFontEn.set(pair.en);
    this.storeFontBn.set(pair.bn);
    this.fonts.applyStoreFonts(pair.en, pair.bn, this.saas.customFonts());
    this.draftSaveStatus.set('saving');
    if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
    this.autoSaveTimer = setTimeout(() => {
      void this.persistDraftOnly(this.builderDraft());
    }, 700);
  }

  private async persistDraftOnly(draftCfg: ThemeBuilderConfig): Promise<void> {
    const t = this.saas.activeTenant();
    if (!t) return;
    try {
      const current = t.themeConfig ?? DEFAULT_THEME_CONFIG;
      const nextStoreCfg: StoreThemeConfig = {
        ...current,
        builderDraft: draftCfg,
      };
      await this.tenantAdmin.updateTenantThemeConfig(nextStoreCfg, this.storeFontEn(), this.storeFontBn());
      this.draftSaveStatus.set('saved');
    } catch {
      this.draftSaveStatus.set('idle');
    }
  }

  async publishBuilderConfig(): Promise<void> {
    const t = this.saas.activeTenant();
    if (!t) return;
    if (this.autoSaveTimer) {
      clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }
    this.publishing.set(true);
    try {
      const draft = this.builderDraft();
      const current = t.themeConfig ?? DEFAULT_THEME_CONFIG;
      const en = this.storeFontEn();
      const bn = this.storeFontBn();
      const nextStoreCfg: StoreThemeConfig = {
        ...current,
        accentColor: draft.themeSettings.colours.primary || current.accentColor,
        checkoutLanguage: draft.themeSettings.storeSettings.defaultLanguage || current.checkoutLanguage,
        announcementText: draft.sections.announcementBar.content.message || current.announcementText,
        heroTitle: draft.sections.hero.content.title || current.heroTitle,
        heroSubtitle: draft.sections.hero.content.subtitle || current.heroSubtitle,
        heroCtaText: draft.sections.hero.content.buttonText || current.heroCtaText,
        heroImageUrl: draft.sections.hero.content.bgImage || current.heroImageUrl,
        builder: draft,
        builderDraft: draft,
      };
      await this.tenantAdmin.updateTenantThemeConfig(nextStoreCfg, en, bn);
      this.fonts.applyStoreFonts(en, bn, this.saas.customFonts());
      this.draftSaveStatus.set('saved');
      this.toast.show(
        this.i18n.bi('Template Published Live', 'টেম্পলেট লাইভ পাবলিশ হয়েছে'),
        this.i18n.bi(
          'Your Sentrix Commerce storefront changes are now live for customers.',
          'আপনার সেন্ট্রিক্স কমার্স স্টোরের সব পরিবর্তন এখন লাইভ হয়েছে।',
        ),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Publish Failed', 'পাবলিশ ব্যর্থ হয়েছে'),
        err instanceof Error ? err.message : 'Unable to publish template.',
        'danger',
      );
    } finally {
      this.publishing.set(false);
    }
  }

  async discardBuilderDraft(): Promise<void> {
    const t = this.saas.activeTenant();
    if (!t) return;
    if (this.autoSaveTimer) {
      clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }
    const published = mergeBuilderConfig(t.themeConfig?.builder, {
      storeName: t.name || 'Sentrix Commerce',
      hotline: t.chatWidgetConfig?.whatsappNumber || '+880 1700-000000',
    });
    this.builderDraft.set(published);
    await this.persistDraftOnly(published);
    this.toast.show(
      this.i18n.bi('Draft Discarded', 'ড্রাফট বাতিল হয়েছে'),
      this.i18n.bi('Reverted to last published template version.', 'সর্বশেষ পাবলিশ করা ভার্সনে ফিরিয়ে আনা হয়েছে।'),
      'default',
    );
  }

  async saveFontsOnly(): Promise<void> {
    const t = this.saas.activeTenant();
    if (!t) return;
    this.savingFonts.set(true);
    try {
      const en = this.storeFontEn();
      const bn = this.storeFontBn();
      const current = t.themeConfig ?? DEFAULT_THEME_CONFIG;
      await this.tenantAdmin.updateTenantThemeConfig(current, en, bn);
      this.fonts.applyStoreFonts(en, bn, this.saas.customFonts());
      this.toast.show(
        this.i18n.bi('Fonts Updated', 'ফন্ট আপডেট হয়েছে'),
        `${en} + ${bn}`,
        'success',
      );
    } finally {
      this.savingFonts.set(false);
    }
  }

  async addCustomFontFromCustomizer(payload: {
    familyName: string;
    language: 'EN' | 'BN';
    fontUrl: string;
  }): Promise<void> {
    const tenant = this.saas.activeTenant();
    const user = this.fbService.currentUser();
    const familyName = payload.familyName.trim();
    const fontUrl = payload.fontUrl.trim();
    if (!tenant || !user || !familyName || !fontUrl) return;
    const id = `font_${sanitizeId(familyName)}_${Date.now().toString().slice(-4)}`;

    if (!this.fbService.isFirebaseNativeAuth()) {
      this.saas.customFonts.update((list) => [
        ...list,
        {
          id,
          scope: 'STORE',
          tenantId: tenant.id,
          ownerUid: user.uid,
          language: payload.language,
          familyName,
          sourceType: 'WOFF2_URL',
          fontUrl,
          active: true,
        },
      ]);
      if (payload.language === 'EN') {
        this.storeFontEn.set(familyName);
      } else {
        this.storeFontBn.set(familyName);
      }
      this.fonts.applyStoreFonts(this.storeFontEn(), this.storeFontBn(), this.saas.customFonts());
      this.toast.show(
        this.i18n.bi('Custom font added', 'কাস্টম ফন্ট যোগ হয়েছে'),
        `${familyName}`,
        'success',
      );
      return;
    }

    await this.fbService.setDocData(
      'customFonts',
      id,
      {
        id,
        scope: 'STORE',
        tenantId: tenant.id,
        ownerUid: user.uid,
        language: payload.language,
        familyName,
        sourceType: 'WOFF2_URL',
        fontUrl,
        active: true,
        createdAt: this.fbService.serverTime(),
      },
      OperationType.CREATE,
    );
    await this.saas.refreshPublicCatalog();
    if (payload.language === 'EN') {
      this.storeFontEn.set(familyName);
    } else {
      this.storeFontBn.set(familyName);
    }
    this.fonts.applyStoreFonts(this.storeFontEn(), this.storeFontBn(), this.saas.customFonts());
    this.toast.show(
      this.i18n.bi('Custom font added', 'কাস্টম ফন্ট যোগ হয়েছে'),
      `${familyName}`,
      'success',
    );
  }
}
