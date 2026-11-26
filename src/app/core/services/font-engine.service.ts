import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { CustomFont } from '../models/saas.models';

export const PRESET_FONTS: Omit<CustomFont, 'createdAt'>[] = [
  {
    id: 'en_plus_jakarta',
    scope: 'PLATFORM',
    language: 'EN',
    familyName: 'Plus Jakarta Sans',
    sourceType: 'GOOGLE',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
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

  applyPlatformFonts(enFamily?: string, enUrl?: string, bnFamily?: string, bnUrl?: string): void {
    const resolvedEn = enFamily || 'Plus Jakarta Sans';
    const resolvedBn = bnFamily || 'Anek Bangla';
    this.activePlatformEn.set(resolvedEn);
    this.activePlatformBn.set(resolvedBn);

    if (enUrl) {
      this.injectFontStylesheet('platform-en', resolvedEn, enUrl);
    }
    if (bnUrl) {
      this.injectFontStylesheet('platform-bn', resolvedBn, bnUrl);
    }

    if (this.isBrowser) {
      const root = this.doc.documentElement;
      root.style.setProperty('--app-font-en', `"${resolvedEn}", "DM Sans", sans-serif`);
      root.style.setProperty('--app-font-bn', `"${resolvedBn}", "Noto Sans Bengali", sans-serif`);
      root.style.setProperty(
        '--font-sans',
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
    if (this.doc.getElementById(elementId)) return;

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
