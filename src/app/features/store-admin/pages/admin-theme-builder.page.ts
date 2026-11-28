import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { FirebaseService, OperationType } from '../../../core/firebase/firebase.service';
import {
  BlockSlot,
  StoreThemeConfig,
  ThemeBlock,
  ThemeTemplate,
  sanitizeId,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { FontEngineService, PRESET_FONTS } from '../../../core/services/font-engine.service';
import { DEFAULT_THEME_CONFIG, SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';

@Component({
  selector: 'app-admin-theme-builder-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Top Studio Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-5">
        <h1 class="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">{{ i18n.bi('Theme Studio', 'থিম স্টুডিও') }}</h1>

        <div class="flex flex-wrap items-center gap-2">
          @if (saas.activeTenant(); as tenant) {
            <a
              [routerLink]="['/store', tenant.slug]"
              [queryParams]="previewQueryParams()"
              class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 whitespace-nowrap"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">visibility</mat-icon>
              <span>{{ i18n.bi('Preview Live Draft', 'লাইভ ড্রাফট প্রিভিউ') }}</span>
            </a>

            @if (hasLockedSelection()) {
              <button
                type="button"
                (click)="openUnlockFirstLocked()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700 whitespace-nowrap"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">lock_open</mat-icon>
                <span>{{ i18n.bi('Unlock Selected Pro Blocks', 'নির্বাচিত প্রো ব্লক আনলক') }}</span>
              </button>
            } @else {
              <button
                type="button"
                (click)="savePublishedLayout()"
                [disabled]="saving()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">publish</mat-icon>
                <span>{{ saving() ? i18n.bi('Publishing...', 'পাবলিশ হচ্ছে...') : i18n.bi('Publish Layout & Fonts', 'লেআউট ও ফন্ট পাবলিশ করুন') }}</span>
              </button>
            }
          }
        </div>
      </div>

      <!-- Ready-Made Theme Presets -->
      <div class="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Ready-Made Themes', 'রেডি-মেড থিমসমূহ') }}</h2>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          @for (theme of saas.themes(); track theme.id) {
            @let themeUnlocked = isThemeUnlocked(theme);
            <div
              class="rounded-xl border p-4 transition-colors hover:border-zinc-300"
              [class]="draft().activeThemeId === theme.id ? 'border-zinc-950 bg-zinc-50' : 'border-zinc-200'"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span
                      class="inline-block h-3 w-3 rounded-sm border border-black/15 shrink-0"
                      [style.background-color]="theme.accentColor || '#18181b'"
                    ></span>
                    <h3 class="text-sm font-semibold text-zinc-950">{{ theme.name }}</h3>
                  </div>
                  <p class="mt-1 text-xs text-zinc-600">{{ theme.description }}</p>
                  <p class="mt-2 font-mono text-[10px] text-zinc-400">
                    {{ theme.headerBlockId }} · {{ theme.sliderBlockId }} · {{ theme.productCardBlockId }}
                  </p>
                </div>
                @if (themeUnlocked) {
                  <span class="text-[11px] font-semibold text-emerald-700 shrink-0">{{ i18n.bi('Unlocked', 'আনলকড') }}</span>
                } @else {
                  <span class="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 tabular-nums shrink-0">
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                    <span>৳{{ theme.unlockPriceBdt | number }}</span>
                  </span>
                }
              </div>

              <div class="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  (click)="applyThemePreset(theme)"
                  class="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-800 hover:bg-zinc-100"
                >
                  {{ i18n.bi('Load Into Draft Preview', 'ড্রাফট প্রিভিউতে লোড করুন') }}
                </button>
                @if (!themeUnlocked) {
                  <button
                    type="button"
                    (click)="openThemeUnlockModal(theme)"
                    class="rounded-lg bg-zinc-950 px-3 py-1.5 font-medium text-white hover:bg-zinc-800"
                  >
                    {{ i18n.bi('Unlock Theme', 'থিম আনলক করুন') }}
                  </button>
                }
              </div>
            </div>
          }
        </div>
      </div>

      <!-- 5-Slot Plug & Play Section Composer -->
      <div class="rounded-xl border border-zinc-200 bg-white p-5 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Plug & Play Slot Blocks', 'প্লাগ অ্যান্ড প্লে স্লট ব্লকসমূহ') }}</h2>
            <p class="text-xs text-zinc-500">{{ i18n.bi('Pick any variant per slot. Locked Pro blocks can still be tested in Live Draft Preview.', 'প্রতিটি স্লটের জন্য পছন্দমতো ব্লক বেছে নিন।') }}</p>
          </div>
          <div class="flex flex-wrap gap-1.5">
            @for (slot of slots; track slot.key) {
              <button
                type="button"
                (click)="activeSlot.set(slot.key)"
                class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
                [class]="
                  activeSlot() === slot.key
                    ? 'border-zinc-950 bg-zinc-950 text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                "
              >
                {{ i18n.bi(slot.label, slot.labelBn) }}
              </button>
            }
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          @for (block of slotBlocks(); track block.id) {
            @let unlocked = isBlockUnlocked(block);
            @let selected = isBlockSelected(block);
            <div
              class="flex flex-col justify-between rounded-xl border p-4 text-xs transition-colors hover:border-zinc-300"
              [class]="selected ? 'border-zinc-950 bg-zinc-50' : 'border-zinc-200 bg-white'"
            >
              <div>
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-[10px] text-zinc-500">{{ block.variantKey }}</span>
                  @if (unlocked) {
                    <span class="text-[11px] font-semibold text-emerald-700">{{ i18n.bi('Available', 'চালু') }}</span>
                  } @else {
                    <span class="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-amber-700 tabular-nums">
                      <mat-icon class="!text-[13px] !w-3.5 !h-3.5">lock</mat-icon>
                      <span>৳{{ block.unlockPriceBdt | number }}</span>
                    </span>
                  }
                </div>
                <h3 class="mt-2 font-semibold text-zinc-950">{{ block.name }}</h3>
                <p class="mt-1 text-zinc-600">{{ block.description }}</p>
              </div>

              <div class="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  (click)="selectBlock(block)"
                  class="flex-1 rounded-lg border border-zinc-200 bg-white py-1.5 font-medium text-zinc-900 hover:bg-zinc-100"
                >
                  {{ selected ? i18n.bi('Selected', 'নির্বাচিত') : i18n.bi('Select', 'সিলেক্ট') }}
                </button>
                @if (!unlocked) {
                  <button
                    type="button"
                    (click)="openBlockUnlockModal(block)"
                    class="rounded-lg bg-zinc-950 px-2.5 py-1.5 font-medium text-white hover:bg-zinc-800"
                  >
                    {{ i18n.bi('Unlock', 'আনলক') }}
                  </button>
                }
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Brand Copy, Hero & Storefront EN/BN Font Engine -->
      <div class="grid gap-6 lg:grid-cols-2">
        <!-- Hero & Checkout Copy -->
        <form [formGroup]="copyForm" class="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 text-xs">
          <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Storefront Hero & Checkout Copy', 'স্টোরফ্রন্ট হিরো ও চেকআউট টেক্সট') }}</h2>

          <div class="grid gap-3 sm:grid-cols-2">
            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Accent Brand Color', 'ব্র্যান্ডের মূল রঙ') }}</span>
              <input formControlName="accentColor" type="color" class="mt-1 h-9 w-full rounded-lg border border-zinc-200 p-1" />
            </label>
            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Default Checkout Language', 'ডিফল্ট চেকআউট ভাষা') }}</span>
              <select formControlName="checkoutLanguage" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2">
                <option value="EN">English Checkout</option>
                <option value="BN">বাংলা চেকআউট (Bangla)</option>
              </select>
            </label>
          </div>

          <label class="block font-medium text-zinc-700">
            <span>{{ i18n.bi('Announcement Strip', 'উপরের ঘোষণা বার্তা') }}</span>
            <input formControlName="announcementText" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
          </label>

          <label class="block font-medium text-zinc-700">
            <span>{{ i18n.bi('Hero Headline', 'হিরো শিরোনাম') }}</span>
            <input formControlName="heroTitle" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
          </label>

          <label class="block font-medium text-zinc-700">
            <span>{{ i18n.bi('Hero Subtitle', 'হিরো সাব-টাইটেল') }}</span>
            <textarea formControlName="heroSubtitle" rows="2" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2"></textarea>
          </label>

          <div class="grid gap-3 sm:grid-cols-2">
            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('CTA Button Text', 'বাটন লেখা') }}</span>
              <input formControlName="heroCtaText" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>
            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Hero Banner Image URL', 'হিরো ব্যানার ছবির URL') }}</span>
              <input formControlName="heroImageUrl" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>
          </div>
        </form>

        <!-- Custom Storefront EN/BN Fonts (Includes Li Ador Noirrit & .woff2 Upload URL) -->
        <div class="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 text-xs">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Storefront English & Bangla Font Engine', 'স্টোরফ্রন্ট ইংরেজি ও বাংলা ফন্ট ইঞ্জিন') }}</h2>
              <p class="text-zinc-500">{{ i18n.bi('Applies exclusively to your customer storefront', 'শুধুমাত্র আপনার কাস্টমার স্টোরফ্রন্টে কার্যকর হয়') }} (/store/{{ saas.activeTenant()?.slug }}).</p>
            </div>
            @if (!saas.hasFeature('custom_fonts')) {
              <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 shrink-0">
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
                <span>{{ i18n.bi('Preview Only', 'শুধু প্রিভিউ') }}</span>
              </span>
            }
          </div>

          <form [formGroup]="fontForm" class="grid gap-3 sm:grid-cols-2">
            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Storefront English Font', 'ইংরেজি ফন্ট') }}</span>
              <select formControlName="storeFontEn" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2">
                @for (f of enFonts(); track f.id) {
                  <option [value]="f.familyName">{{ f.familyName }}</option>
                }
              </select>
            </label>
            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Storefront Bangla Font', 'বাংলা ফন্ট') }}</span>
              <select formControlName="storeFontBn" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2">
                @for (f of bnFonts(); track f.id) {
                  <option [value]="f.familyName">{{ f.familyName }}</option>
                }
              </select>
            </label>
          </form>

          <div class="border-t border-zinc-100 pt-4">
            <h3 class="font-semibold text-zinc-900">{{ i18n.bi('Register Custom Bangla/EN Font (.woff2 / Google CSS)', 'কাস্টম বাংলা/ইংরেজি ফন্ট যুক্ত করুন (.woff2 / Google CSS)') }}</h3>
            <form [formGroup]="customFontForm" (ngSubmit)="addStoreCustomFont()" class="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              <input formControlName="familyName" placeholder="Font Family (e.g. Li Ador Noirrit)" class="rounded-lg border border-zinc-200 px-3 py-2" />
              <select formControlName="language" class="rounded-lg border border-zinc-200 bg-white px-3 py-2">
                <option value="BN">Bangla (BN)</option>
                <option value="EN">English (EN)</option>
              </select>
              <select formControlName="sourceType" class="rounded-lg border border-zinc-200 bg-white px-3 py-2">
                <option value="WOFF2_URL">Custom .woff2 CDN URL</option>
                <option value="GOOGLE">Google Fonts Stylesheet</option>
              </select>
              <input formControlName="fontUrl" placeholder="https://.../font.woff2" class="rounded-lg border border-zinc-200 px-3 py-2" />
              <button
                type="submit"
                [disabled]="customFontForm.invalid"
                class="sm:col-span-2 rounded-lg border border-zinc-200 bg-zinc-50 py-2 font-medium text-zinc-900 hover:bg-zinc-100"
              >
                {{ i18n.bi('Add Custom Font to Store Library', 'স্টোর লাইব্রেরিতে কাস্টম ফন্ট যোগ করুন') }}
              </button>
            </form>
          </div>
        </div>
      </div>

      <!-- HYBRID UNLOCK MODAL FOR THEME / BLOCK -->
      @if (unlockTarget(); as ut) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="unlockTarget.set(null)" class="fixed inset-0 bg-black/50"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl text-xs">
            <h3 class="text-sm font-semibold text-zinc-950">{{ i18n.bi('Unlock', 'আনলক করুন') }} {{ ut.label }} (৳{{ ut.amount | number }})</h3>
            <p class="mt-1 text-zinc-500">
              {{ i18n.bi('Send Money to bKash', 'বিকাশ') }} {{ saas.platformSettings()?.manualBkashNumber || '01700-000111' }} {{ i18n.bi('or Nagad', 'অথবা নগদ') }} {{ saas.platformSettings()?.manualNagadNumber || '01800-000222' }}
            </p>
            <form [formGroup]="unlockForm" (ngSubmit)="submitUnlock()" class="mt-4 space-y-3">
              <select formControlName="paymentMethod" class="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2">
                <option value="BKASH_MANUAL">bKash Manual</option>
                <option value="NAGAD_MANUAL">Nagad Manual</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="AUTO_GATEWAY">Auto Payment</option>
              </select>
              <input formControlName="senderPhone" placeholder="Sender Phone (017XXXXXXXX)" class="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              <input formControlName="trxId" placeholder="TrxID (e.g. TX9021B)" class="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              <button type="submit" [disabled]="unlockForm.invalid" class="w-full rounded-lg bg-zinc-950 py-2.5 font-medium text-white">
                {{ i18n.bi('Submit Unlock Request', 'আনলক অনুরোধ পাঠান') }}
              </button>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminThemeBuilderPage {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly fbService = inject(FirebaseService);
  private readonly fonts = inject(FontEngineService);
  private readonly toast = inject(ToastService);
  private readonly formBuilder = inject(FormBuilder);

  readonly activeSlot = signal<BlockSlot>('HEADER');
  readonly draft = signal<StoreThemeConfig>({ ...DEFAULT_THEME_CONFIG });
  readonly saving = signal(false);
  readonly unlockTarget = signal<{
    requestType: 'THEME_UNLOCK' | 'BLOCK_UNLOCK';
    key: string;
    label: string;
    amount: number;
  } | null>(null);

  readonly slots: { key: BlockSlot; label: string; labelBn: string }[] = [
    { key: 'HEADER', label: '1. Header', labelBn: '১. হেডার' },
    { key: 'SLIDER', label: '2. Hero Slider', labelBn: '২. হিরো স্লাইডার' },
    { key: 'CATEGORY', label: '3. Categories', labelBn: '৩. ক্যাটাগরি' },
    { key: 'PRODUCT_CARD', label: '4. Product Cards', labelBn: '৪. প্রোডাক্ট কার্ড' },
    { key: 'FOOTER', label: '5. Footer', labelBn: '৫. ফুটার' },
  ];

  readonly copyForm = this.formBuilder.nonNullable.group({
    accentColor: ['#18181b'],
    checkoutLanguage: ['EN' as 'EN' | 'BN'],
    announcementText: [''],
    heroTitle: [''],
    heroSubtitle: [''],
    heroCtaText: [''],
    heroImageUrl: [''],
  });

  readonly fontForm = this.formBuilder.nonNullable.group({
    storeFontEn: ['Plus Jakarta Sans'],
    storeFontBn: ['Hind Siliguri'],
  });

  readonly customFontForm = this.formBuilder.nonNullable.group({
    familyName: ['', Validators.required],
    language: ['BN' as 'BN' | 'EN'],
    sourceType: ['WOFF2_URL' as 'WOFF2_URL' | 'GOOGLE'],
    fontUrl: ['', Validators.required],
  });

  readonly unlockForm = this.fbService.isSignedIn()
    ? this.formBuilder.nonNullable.group({
        paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY'],
        senderPhone: ['', Validators.required],
        trxId: ['', Validators.required],
      })
    : this.formBuilder.nonNullable.group({
        paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER' | 'AUTO_GATEWAY'],
        senderPhone: ['', Validators.required],
        trxId: ['', Validators.required],
      });

  readonly allFonts = computed(() => {
    const map = new Map<string, { id: string; familyName: string; language: 'EN' | 'BN' }>();
    for (const f of [...PRESET_FONTS, ...this.saas.customFonts()]) {
      map.set(`${f.language}_${f.familyName}`, f);
    }
    return Array.from(map.values());
  });

  readonly enFonts = computed(() => this.allFonts().filter((f) => f.language === 'EN'));
  readonly bnFonts = computed(() => this.allFonts().filter((f) => f.language === 'BN'));

  readonly slotBlocks = computed(() =>
    this.saas.blocks().filter((b) => b.slot === this.activeSlot()),
  );

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      if (!t) return;
      const cfg = t.themeConfig ?? DEFAULT_THEME_CONFIG;
      this.draft.set({ ...cfg });
      this.copyForm.patchValue({
        accentColor: cfg.accentColor,
        checkoutLanguage: cfg.checkoutLanguage,
        announcementText: cfg.announcementText,
        heroTitle: cfg.heroTitle,
        heroSubtitle: cfg.heroSubtitle,
        heroCtaText: cfg.heroCtaText,
        heroImageUrl: cfg.heroImageUrl,
      });
      this.fontForm.patchValue({
        storeFontEn: t.storeFontEn || 'Plus Jakarta Sans',
        storeFontBn: t.storeFontBn || 'Hind Siliguri',
      });
    });
  }

  isThemeUnlocked(theme: ThemeTemplate): boolean {
    const t = this.saas.activeTenant();
    if (!t) return false;
    if (theme.tier === 'FREE') return true;
    if (this.saas.hasFeature('plug_play_themes')) return true;
    return (t.unlockedThemeIds ?? []).includes(theme.id);
  }

  isBlockUnlocked(block: ThemeBlock): boolean {
    const t = this.saas.activeTenant();
    if (!t) return false;
    if (block.tier === 'FREE') return true;
    if (this.saas.hasFeature('plug_play_themes')) return true;
    return (t.unlockedBlockIds ?? []).includes(block.id);
  }

  isBlockSelected(block: ThemeBlock): boolean {
    const d = this.draft();
    if (block.slot === 'HEADER') return d.headerBlockId === block.id;
    if (block.slot === 'SLIDER') return d.sliderBlockId === block.id;
    if (block.slot === 'CATEGORY') return d.categoryBlockId === block.id;
    if (block.slot === 'PRODUCT_CARD') return d.productCardBlockId === block.id;
    return d.footerBlockId === block.id;
  }

  hasLockedSelection(): boolean {
    const d = this.draft();
    const ids = [d.headerBlockId, d.sliderBlockId, d.categoryBlockId, d.productCardBlockId, d.footerBlockId];
    return ids.some((id) => {
      const blk = this.saas.blocks().find((b) => b.id === id);
      return blk ? !this.isBlockUnlocked(blk) : false;
    });
  }

  previewQueryParams(): Record<string, string> {
    const d = this.draft();
    const f = this.fontForm.getRawValue();
    const c = this.copyForm.getRawValue();
    return {
      pHeader: d.headerBlockId,
      pSlider: d.sliderBlockId,
      pCategory: d.categoryBlockId,
      pCard: d.productCardBlockId,
      pFooter: d.footerBlockId,
      pAccent: c.accentColor || d.accentColor,
      pEn: f.storeFontEn,
      pBn: f.storeFontBn,
    };
  }

  applyThemePreset(theme: ThemeTemplate): void {
    this.draft.update((d) => ({
      ...d,
      activeThemeId: theme.id,
      headerBlockId: theme.headerBlockId,
      sliderBlockId: theme.sliderBlockId,
      categoryBlockId: theme.categoryBlockId,
      productCardBlockId: theme.productCardBlockId,
      footerBlockId: theme.footerBlockId,
      accentColor: theme.accentColor || d.accentColor,
    }));
    this.copyForm.patchValue({ accentColor: theme.accentColor || '#18181b' });
    this.toast.show('Loaded into Draft Preview', `${theme.name} ready to preview.`, 'default');
  }

  selectBlock(block: ThemeBlock): void {
    this.draft.update((d) => {
      if (block.slot === 'HEADER') return { ...d, headerBlockId: block.id };
      if (block.slot === 'SLIDER') return { ...d, sliderBlockId: block.id };
      if (block.slot === 'CATEGORY') return { ...d, categoryBlockId: block.id };
      if (block.slot === 'PRODUCT_CARD') return { ...d, productCardBlockId: block.id };
      return { ...d, footerBlockId: block.id };
    });
  }

  openUnlockFirstLocked(): void {
    const d = this.draft();
    const ids = [d.headerBlockId, d.sliderBlockId, d.categoryBlockId, d.productCardBlockId, d.footerBlockId];
    for (const id of ids) {
      const blk = this.saas.blocks().find((b) => b.id === id);
      if (blk && !this.isBlockUnlocked(blk)) {
        this.openBlockUnlockModal(blk);
        return;
      }
    }
  }

  openThemeUnlockModal(theme: ThemeTemplate): void {
    this.unlockTarget.set({
      requestType: 'THEME_UNLOCK',
      key: theme.id,
      label: theme.name,
      amount: theme.unlockPriceBdt,
    });
  }

  openBlockUnlockModal(block: ThemeBlock): void {
    this.unlockTarget.set({
      requestType: 'BLOCK_UNLOCK',
      key: block.id,
      label: block.name,
      amount: block.unlockPriceBdt,
    });
  }

  async submitUnlock(): Promise<void> {
    const ut = this.unlockTarget();
    if (!ut || this.unlockForm.invalid) return;
    const v = this.unlockForm.getRawValue();
    await this.tenantAdmin.submitUnlockRequest({
      requestType: ut.requestType,
      targetKey: ut.key,
      targetLabel: ut.label,
      amountBdt: ut.amount,
      paymentMethod: v.paymentMethod,
      trxId: v.trxId,
      senderPhone: v.senderPhone,
    });
    this.unlockTarget.set(null);
    this.toast.show('Unlock Request Submitted', 'Super Admin approval activates this block instantly.', 'success');
  }

  async savePublishedLayout(): Promise<void> {
    if (this.hasLockedSelection()) {
      this.toast.show('Locked blocks selected', 'Please unlock selected Pro blocks before publishing.', 'warning');
      return;
    }
    this.saving.set(true);
    try {
      const copy = this.copyForm.getRawValue();
      const f = this.fontForm.getRawValue();
      const nextCfg: StoreThemeConfig = {
        ...this.draft(),
        ...copy,
      };
      await this.tenantAdmin.updateTenantThemeConfig(nextCfg, f.storeFontEn, f.storeFontBn);
      this.fonts.applyStoreFonts(f.storeFontEn, f.storeFontBn, this.saas.customFonts());
      this.toast.show(
        this.i18n.bi('Storefront Published', 'স্টোরফ্রন্ট পাবলিশ হয়েছে'),
        this.i18n.bi(
          'Theme layout and typography are now live on your storefront.',
          'আপনার থিম লেআউট ও ফন্ট স্টোরফ্রন্টে লাইভ হয়ে গেছে।',
        ),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Publish Failed', 'পাবলিশ করা যায়নি'),
        err instanceof Error ? err.message : 'Unable to save storefront changes.',
        'danger',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async addStoreCustomFont(): Promise<void> {
    const tenant = this.saas.activeTenant();
    const user = this.fbService.currentUser();
    if (!tenant || !user || this.customFontForm.invalid) return;
    const v = this.customFontForm.getRawValue();
    const id = `font_${sanitizeId(v.familyName)}_${Date.now().toString().slice(-4)}`;

    if (!this.fbService.isFirebaseNativeAuth()) {
      this.saas.customFonts.update((list) => [
        ...list,
        {
          id,
          scope: 'STORE',
          tenantId: tenant.id,
          ownerUid: user.uid,
          language: v.language,
          familyName: v.familyName.trim(),
          sourceType: v.sourceType,
          fontUrl: v.fontUrl.trim(),
          active: true,
        },
      ]);
      this.customFontForm.reset({ familyName: '', language: 'BN', sourceType: 'WOFF2_URL', fontUrl: '' });
      this.toast.show('Custom font added', `${v.familyName} is now selectable for your storefront.`, 'success');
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
        language: v.language,
        familyName: v.familyName.trim(),
        sourceType: v.sourceType,
        fontUrl: v.fontUrl.trim(),
        active: true,
        createdAt: this.fbService.serverTime(),
      },
      OperationType.CREATE,
    );
    await this.saas.refreshPublicCatalog();
    this.customFontForm.reset({ familyName: '', language: 'BN', sourceType: 'WOFF2_URL', fontUrl: '' });
    this.toast.show('Custom font added', `${v.familyName} is now selectable for your storefront.`, 'success');
  }
}
