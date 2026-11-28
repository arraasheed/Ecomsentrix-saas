import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { ButtonEffectStyle, CustomFont } from '../models/saas.models';

export const DEFAULT_BRAND_PRIMARY = '#032679';
export const DEFAULT_BRAND_ACCENT = '#f37700';
export const DEFAULT_MENU_ACTIVE_COLOR = '#032679';
export const DEFAULT_MENU_BORDER_RADIUS_PX = 11;
export const DEFAULT_BUTTON_EFFECT_ENABLED = true;
export const DEFAULT_BUTTON_EFFECT_STYLE: ButtonEffectStyle = 'RISING_BUBBLES';

const BRAND_THEME_STORAGE_KEY = 'ecomsentrix_brand_theme';

export interface BrandColorPreset {
  id: string;
  label: string;
  primaryColor: string;
  accentColor: string;
  menuActiveColor: string;
}

export interface ButtonEffectOption {
  id: ButtonEffectStyle;
  label: string;
  labelBn: string;
  description: string;
}

export const BUTTON_EFFECT_STYLES: ButtonEffectOption[] = [
  {
    id: 'RISING_BUBBLES',
    label: 'Soft Rising Bubbles',
    labelBn: 'সফট রাইজিং বাবল',
    description: 'Sheer, low-opacity bubbles floating gently upward',
  },
  {
    id: 'SOFT_SPARKLE',
    label: 'Subtle Twinkle',
    labelBn: 'হালকা টুইঙ্কল গ্লো',
    description: 'Delicate translucent starlight pulses across the button',
  },
  {
    id: 'SHIMMER_SWEEP',
    label: 'Glass Shimmer Sweep',
    labelBn: 'গ্লাস শিমার সুইপ',
    description: 'Smooth translucent light beam gliding across the surface',
  },
  {
    id: 'GENTLE_DRIFT',
    label: 'Floating Micro-Orbs',
    labelBn: 'ফ্লোটিং সফট অর্বস',
    description: 'Airy diffused micro-orbs drifting slowly in the background',
  },
];

export const BRAND_COLOR_PRESETS: BrandColorPreset[] = [
  {
    id: 'ecomsentrix_official',
    label: 'Ecomsentrix Royal & Tangerine',
    primaryColor: '#032679',
    accentColor: '#f37700',
    menuActiveColor: '#032679',
  },
  {
    id: 'lokzon_amber',
    label: 'Lokzon Slate & Amber',
    primaryColor: '#0f172a',
    accentColor: '#f37700',
    menuActiveColor: '#1e293b',
  },
  {
    id: 'dropx_indigo',
    label: 'DropX Cobalt & Violet',
    primaryColor: '#3730a3',
    accentColor: '#6366f1',
    menuActiveColor: '#312e81',
  },
  {
    id: 'dhaka_emerald',
    label: 'Dhaka Emerald & Gold',
    primaryColor: '#064e3b',
    accentColor: '#f59e0b',
    menuActiveColor: '#065f46',
  },
];

export const PRESET_FONTS: Omit<CustomFont, 'createdAt'>[] = [
  {
    id: 'en_plus_jakarta',
    scope: 'PLATFORM',
    language: 'EN',
    familyName: 'Plus Jakarta Sans',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
    active: true,
  },
  {
    id: 'en_geist',
    scope: 'PLATFORM',
    language: 'EN',
    familyName: 'Geist',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap',
    active: true,
  },
  {
    id: 'en_manrope',
    scope: 'PLATFORM',
    language: 'EN',
    familyName: 'Manrope',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&display=swap',
    active: true,
  },
  {
    id: 'en_dm_sans',
    scope: 'PLATFORM',
    language: 'EN',
    familyName: 'DM Sans',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400..700&display=swap',
    active: true,
  },
  {
    id: 'en_outfit',
    scope: 'PLATFORM',
    language: 'EN',
    familyName: 'Outfit',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap',
    active: true,
  },
  {
    id: 'bn_anek_bangla',
    scope: 'PLATFORM',
    language: 'BN',
    familyName: 'Anek Bangla',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400;500;600;700&display=swap',
    active: true,
  },
  {
    id: 'bn_hind_siliguri',
    scope: 'PLATFORM',
    language: 'BN',
    familyName: 'Hind Siliguri',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap',
    active: true,
  },
  {
    id: 'bn_noto_sans_bengali',
    scope: 'PLATFORM',
    language: 'BN',
    familyName: 'Noto Sans Bengali',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap',
    active: true,
  },
  {
    id: 'bn_li_ador_noirrit',
    scope: 'PLATFORM',
    language: 'BN',
    familyName: 'Li Ador Noirrit',
    sourceType: 'WOFF2_URL',
    fontUrl: 'https://cdn.jsdelivr.net/gh/aspect-build/bangla-webfonts@main/LiAdorNoirrit-Regular.woff2',
    active: true,
  },
];

const VALID_EFFECT_STYLES: readonly ButtonEffectStyle[] = [
  'RISING_BUBBLES',
  'SOFT_SPARKLE',
  'SHIMMER_SWEEP',
  'GENTLE_DRIFT',
];

@Injectable({
  providedIn: 'root',
})
export class FontEngineService {
  private readonly doc = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly activePlatformEn = signal<string>('Plus Jakarta Sans');
  readonly activePlatformBn = signal<string>('Anek Bangla');
  readonly activeStoreEn = signal<string>('Plus Jakarta Sans');
  readonly activeStoreBn = signal<string>('Hind Siliguri');
  readonly activePrimaryColor = signal<string>(DEFAULT_BRAND_PRIMARY);
  readonly activeAccentColor = signal<string>(DEFAULT_BRAND_ACCENT);
  readonly activeMenuActiveColor = signal<string>(DEFAULT_MENU_ACTIVE_COLOR);
  readonly activeMenuBorderRadiusPx = signal<number>(DEFAULT_MENU_BORDER_RADIUS_PX);
  readonly activeButtonEffectEnabled = signal<boolean>(DEFAULT_BUTTON_EFFECT_ENABLED);
  readonly activeButtonEffectStyle = signal<ButtonEffectStyle>(DEFAULT_BUTTON_EFFECT_STYLE);

  constructor() {
    if (this.isBrowser) {
      try {
        const raw = localStorage.getItem(BRAND_THEME_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            primary?: string;
            accent?: string;
            menuActive?: string;
            menuBorderRadiusPx?: number;
            effectEnabled?: boolean;
            effectStyle?: ButtonEffectStyle;
          };
          this.applyBrandColors(parsed.primary, parsed.accent, parsed.menuActive);
          this.applyMenuBorderRadius(parsed.menuBorderRadiusPx);
          this.applyButtonEffect(parsed.effectEnabled, parsed.effectStyle);
          return;
        }
      } catch {
        // Ignore invalid local storage state
      }
      this.applyBrandColors(DEFAULT_BRAND_PRIMARY, DEFAULT_BRAND_ACCENT, DEFAULT_MENU_ACTIVE_COLOR);
      this.applyMenuBorderRadius(DEFAULT_MENU_BORDER_RADIUS_PX);
      this.applyButtonEffect(DEFAULT_BUTTON_EFFECT_ENABLED, DEFAULT_BUTTON_EFFECT_STYLE);
    }
  }

  applyBrandColors(primaryHex?: string, accentHex?: string, menuActiveHex?: string): void {
    const primary = /^#[0-9a-fA-F]{6}$/.test(primaryHex || '') ? (primaryHex as string) : DEFAULT_BRAND_PRIMARY;
    const accent = /^#[0-9a-fA-F]{6}$/.test(accentHex || '') ? (accentHex as string) : DEFAULT_BRAND_ACCENT;
    const menuActive = /^#[0-9a-fA-F]{6}$/.test(menuActiveHex || '')
      ? (menuActiveHex as string)
      : primary;

    this.activePrimaryColor.set(primary);
    this.activeAccentColor.set(accent);
    this.activeMenuActiveColor.set(menuActive);

    if (this.isBrowser) {
      const root = this.doc.documentElement;
      root.style.setProperty('--brand-primary', primary);
      root.style.setProperty('--brand-accent', accent);
      root.style.setProperty('--brand-menu-active', menuActive);
      root.style.setProperty('--brand-gradient', `linear-gradient(90deg, ${primary} 0%, ${accent} 100%)`);
      root.style.setProperty(
        '--brand-gradient-diag',
        `linear-gradient(135deg, ${primary} 0%, #0d3b9e 58%, ${accent} 100%)`,
      );
      root.style.setProperty('--color-primary', primary);
      root.style.setProperty('--color-ring', primary);
      this.persistBrandState();
    }
  }

  applyMenuBorderRadius(radiusPx?: number): void {
    const raw = Number(radiusPx);
    const clamped =
      Number.isFinite(raw) && raw >= 0 ? Math.min(999, Math.round(raw)) : DEFAULT_MENU_BORDER_RADIUS_PX;
    this.activeMenuBorderRadiusPx.set(clamped);

    if (this.isBrowser) {
      const css = clamped >= 999 ? '9999px' : `${clamped}px`;
      this.doc.documentElement.style.setProperty('--menu-btn-radius', css);
      this.persistBrandState();
    }
  }

  applyButtonEffect(enabled?: boolean, style?: ButtonEffectStyle): void {
    const resolvedEnabled = typeof enabled === 'boolean' ? enabled : DEFAULT_BUTTON_EFFECT_ENABLED;
    const resolvedStyle: ButtonEffectStyle =
      style && VALID_EFFECT_STYLES.includes(style) ? style : DEFAULT_BUTTON_EFFECT_STYLE;

    this.activeButtonEffectEnabled.set(resolvedEnabled);
    this.activeButtonEffectStyle.set(resolvedStyle);

    if (this.isBrowser) {
      this.doc.documentElement.setAttribute(
        'data-btn-effect',
        resolvedEnabled ? resolvedStyle : 'OFF',
      );
      this.persistBrandState();
    }
  }

  private persistBrandState(): void {
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(
        BRAND_THEME_STORAGE_KEY,
        JSON.stringify({
          primary: this.activePrimaryColor(),
          accent: this.activeAccentColor(),
          menuActive: this.activeMenuActiveColor(),
          menuBorderRadiusPx: this.activeMenuBorderRadiusPx(),
          effectEnabled: this.activeButtonEffectEnabled(),
          effectStyle: this.activeButtonEffectStyle(),
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  applyPlatformFonts(enFamily?: string, enUrl?: string, bnFamily?: string, bnUrl?: string): void {
    const resolvedEn = enFamily || 'Plus Jakarta Sans';
    const resolvedBn = bnFamily || 'Anek Bangla';
    this.activePlatformEn.set(resolvedEn);
    this.activePlatformBn.set(resolvedBn);

    const enMatch = enUrl ? null : PRESET_FONTS.find((f) => f.familyName === resolvedEn);
    const bnMatch = bnUrl ? null : PRESET_FONTS.find((f) => f.familyName === resolvedBn);
    const finalEnUrl = enUrl || enMatch?.fontUrl;
    const finalBnUrl = bnUrl || bnMatch?.fontUrl;

    if (finalEnUrl) {
      this.injectFontStylesheet('platform-en', resolvedEn, finalEnUrl, enMatch?.sourceType);
    }
    if (finalBnUrl) {
      this.injectFontStylesheet('platform-bn', resolvedBn, finalBnUrl, bnMatch?.sourceType);
    }

    if (this.isBrowser) {
      const root = this.doc.documentElement;
      root.style.setProperty('--app-font-en', `"${resolvedEn}", "Plus Jakarta Sans", sans-serif`);
      root.style.setProperty('--app-font-bn', `"${resolvedBn}", "Anek Bangla", "Noto Sans Bengali", sans-serif`);
      root.style.setProperty(
        '--font-sans',
        `"${resolvedEn}", "${resolvedBn}", -apple-system, BlinkMacSystemFont, sans-serif`,
      );
      root.style.setProperty(
        '--font-display',
        `"${resolvedEn}", "${resolvedBn}", -apple-system, BlinkMacSystemFont, sans-serif`,
      );
    }
  }

  applyStoreFonts(enFamily?: string, bnFamily?: string, customFontList: CustomFont[] = []): void {
    const resolvedEn = enFamily || 'Plus Jakarta Sans';
    const resolvedBn = bnFamily || 'Hind Siliguri';
    this.activeStoreEn.set(resolvedEn);
    this.activeStoreBn.set(resolvedBn);

    const enMatch =
      customFontList.find((f) => f.familyName === resolvedEn) ??
      PRESET_FONTS.find((f) => f.familyName === resolvedEn);
    const bnMatch =
      customFontList.find((f) => f.familyName === resolvedBn) ??
      PRESET_FONTS.find((f) => f.familyName === resolvedBn);

    if (enMatch) {
      this.injectFontStylesheet(`store-en-${enMatch.id}`, enMatch.familyName, enMatch.fontUrl, enMatch.sourceType);
    }
    if (bnMatch) {
      this.injectFontStylesheet(`store-bn-${bnMatch.id}`, bnMatch.familyName, bnMatch.fontUrl, bnMatch.sourceType);
    }

    if (this.isBrowser) {
      const root = this.doc.documentElement;
      root.style.setProperty('--store-font-en', `"${resolvedEn}", sans-serif`);
      root.style.setProperty('--store-font-bn', `"${resolvedBn}", "Noto Sans Bengali", sans-serif`);
    }
  }

  private injectFontStylesheet(
    key: string,
    familyName: string,
    fontUrl: string,
    sourceType?: 'GOOGLE' | 'WOFF2_URL',
  ): void {
    if (!this.isBrowser || !fontUrl) return;
    const isWoff =
      sourceType === 'WOFF2_URL' || fontUrl.endsWith('.woff2') || fontUrl.endsWith('.woff') || fontUrl.endsWith('.ttf');
    const elementId = `dynamic-font-${key}`;
    const existing = this.doc.getElementById(elementId);
    if (existing) existing.remove();

    if (isWoff) {
      const style = this.doc.createElement('style');
      style.id = elementId;
      style.textContent = `
        @font-face {
          font-family: "${familyName}";
          src: url("${fontUrl}") format("woff2");
          font-weight: 400 700;
          font-style: normal;
          font-display: swap;
        }
      `;
      this.doc.head.appendChild(style);
    } else {
      const link = this.doc.createElement('link');
      link.id = elementId;
      link.rel = 'stylesheet';
      link.href = fontUrl;
      this.doc.head.appendChild(link);
    }
  }
}
