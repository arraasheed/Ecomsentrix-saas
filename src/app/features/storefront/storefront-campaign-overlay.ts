import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  CampaignBannerShape,
  CampaignTextAlign,
  Tenant,
  VisitorCampaign,
  sanitizeCampaignButtonTarget,
} from '../../core/models/saas.models';

@Component({
  selector: 'app-storefront-campaign-overlay',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (activeCampaign(); as c) {
      @if (c.format === 'centred_dialog') {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div
            role="dialog"
            aria-modal="true"
            [attr.aria-label]="c.content.headline || c.name"
            class="relative w-full overflow-hidden rounded-2xl bg-white text-slate-900 shadow-xl"
            [style.max-width.px]="c.content.widthPx || 440"
          >
            <button
              type="button"
              (click)="dismissCampaign(c)"
              aria-label="Close promotion"
              class="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70"
            >
              <mat-icon class="!text-[18px] !w-4.5 !h-4.5">close</mat-icon>
            </button>

            @if (c.content.imageUrl) {
              <div class="w-full overflow-hidden bg-slate-100" [style.aspect-ratio]="aspectRatioCss(c.content.bannerShape)">
                <img
                  [src]="c.content.imageUrl"
                  [alt]="c.content.headline || c.name"
                  referrerpolicy="no-referrer"
                  class="h-full w-full object-cover"
                />
              </div>
            }

            <div class="p-5 sm:p-6 space-y-3">
              @if (c.content.headline) {
                <h2 class="text-lg font-extrabold leading-snug text-slate-950" [style.text-align]="c.content.headlineAlign">
                  {{ c.content.headline }}
                </h2>
              }
              @if (c.content.message) {
                <p class="text-xs sm:text-sm leading-relaxed text-slate-600" [style.text-align]="c.content.messageAlign">
                  {{ c.content.message }}
                </p>
              }
              @if (c.content.showCoupon && c.content.couponCode) {
                <div class="flex pt-1" [class]="justifyClass(c.content.couponAlign)">
                  <button
                    type="button"
                    (click)="copyCoupon(c.content.couponCode!)"
                    class="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold text-slate-900 hover:border-slate-500"
                  >
                    <span>{{ c.content.couponCode }}</span>
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-slate-500">
                      {{ copiedCode() === c.content.couponCode ? 'check' : 'content_copy' }}
                    </mat-icon>
                    @if (copiedCode() === c.content.couponCode) {
                      <span class="text-[10px] font-sans font-semibold text-emerald-600">
                        {{ isBn() ? 'কপি ও প্রয়োগ হয়েছে' : 'Copied & Applied' }}
                      </span>
                    }
                  </button>
                </div>
              }
              @if (c.content.showButton) {
                <div class="flex pt-1" [class]="justifyClass(c.content.buttonAlign)">
                  <button
                    type="button"
                    (click)="triggerCta(c)"
                    class="inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-xs font-bold transition-opacity hover:opacity-90"
                    [style.background-color]="c.content.buttonStyle === 'solid' ? resolvedBtnColor(c) : 'transparent'"
                    [style.color]="c.content.buttonStyle === 'solid' ? '#ffffff' : resolvedBtnColor(c)"
                    [style.border]="c.content.buttonStyle === 'outline' ? '1.5px solid ' + resolvedBtnColor(c) : 'none'"
                  >
                    {{ c.content.buttonText || (isBn() ? 'এখনই কিনুন' : 'Shop Now') }}
                  </button>
                </div>
              }
            </div>
          </div>
        </div>
      } @else {
        <!-- Corner Toast -->
        <div class="fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex justify-end pointer-events-none">
          <div
            role="region"
            [attr.aria-label]="c.content.headline || c.name"
            class="pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl"
            [style.max-width.px]="c.content.widthPx || 360"
          >
            <button
              type="button"
              (click)="dismissCampaign(c)"
              aria-label="Dismiss announcement"
              class="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/70"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">close</mat-icon>
            </button>

            @if (c.content.imageUrl) {
              <div class="w-full overflow-hidden bg-slate-100" [style.aspect-ratio]="aspectRatioCss(c.content.bannerShape)">
                <img
                  [src]="c.content.imageUrl"
                  [alt]="c.content.headline || c.name"
                  referrerpolicy="no-referrer"
                  class="h-full w-full object-cover"
                />
              </div>
            }

            <div class="p-4 space-y-2">
              @if (c.content.headline) {
                <h2 class="text-sm font-extrabold leading-snug text-slate-950 pr-6" [style.text-align]="c.content.headlineAlign">
                  {{ c.content.headline }}
                </h2>
              }
              @if (c.content.message) {
                <p class="text-xs leading-relaxed text-slate-600" [style.text-align]="c.content.messageAlign">
                  {{ c.content.message }}
                </p>
              }
              @if (c.content.showCoupon && c.content.couponCode) {
                <div class="flex pt-0.5" [class]="justifyClass(c.content.couponAlign)">
                  <button
                    type="button"
                    (click)="copyCoupon(c.content.couponCode!)"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-900"
                  >
                    <span>{{ c.content.couponCode }}</span>
                    <mat-icon class="!text-[13px] !w-3.5 !h-3.5 text-slate-500">
                      {{ copiedCode() === c.content.couponCode ? 'check' : 'content_copy' }}
                    </mat-icon>
                  </button>
                </div>
              }
              @if (c.content.showButton) {
                <div class="flex pt-0.5" [class]="justifyClass(c.content.buttonAlign)">
                  <button
                    type="button"
                    (click)="triggerCta(c)"
                    class="inline-flex items-center justify-center rounded-lg px-4 py-2 text-xs font-bold transition-opacity hover:opacity-90"
                    [style.background-color]="c.content.buttonStyle === 'solid' ? resolvedBtnColor(c) : 'transparent'"
                    [style.color]="c.content.buttonStyle === 'solid' ? '#ffffff' : resolvedBtnColor(c)"
                    [style.border]="c.content.buttonStyle === 'outline' ? '1.5px solid ' + resolvedBtnColor(c) : 'none'"
                  >
                    {{ c.content.buttonText || (isBn() ? 'এখনই দেখুন' : 'Shop Now') }}
                  </button>
                </div>
              }
            </div>
          </div>
        </div>
      }
    }
  `,
})
export class StorefrontCampaignOverlay implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);

  readonly campaigns = input<VisitorCampaign[]>([]);
  readonly tenant = input<Tenant | null>(null);
  readonly currentPage = input<string>('home');
  readonly currentPath = input<string>('');
  readonly isLoggedIn = input<boolean>(false);
  readonly isBn = input<boolean>(false);
  readonly previewDisabled = input<boolean>(false);

  readonly campaignShown = output<VisitorCampaign>();
  readonly campaignClicked = output<VisitorCampaign>();
  readonly applyCouponCode = output<string>();
  readonly navigateAction = output<string>();

  readonly activeCampaign = signal<VisitorCampaign | null>(null);
  readonly copiedCode = signal<string | null>(null);

  private readonly shownInMount = new Set<string>();
  private delayTimer: ReturnType<typeof setTimeout> | null = null;
  private boundExitHandler: ((ev: MouseEvent) => void) | null = null;
  private boundScrollHandler: (() => void) | null = null;
  private scheduledCandidateId: string | null = null;

  readonly accentFallback = computed(
    () => this.tenant()?.themeConfig?.accentColor || '#2A6DFF',
  );

  constructor() {
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      if (this.previewDisabled()) {
        this.clearTriggers();
        this.activeCampaign.set(null);
        return;
      }
      const list = this.campaigns();
      const page = this.currentPage();
      const path = this.currentPath();
      const loggedIn = this.isLoggedIn();
      const slug = this.tenant()?.slug || 'store';

      if (this.activeCampaign()) return;

      const candidate = list.find((c) => this.isEligible(c, page, path, loggedIn, slug));
      if (!candidate) {
        this.clearTriggers();
        return;
      }
      if (this.scheduledCandidateId === candidate.id) return;
      this.armTrigger(candidate, slug);
    });
  }

  ngOnDestroy(): void {
    this.clearTriggers();
  }

  private clearTriggers(): void {
    if (this.delayTimer) {
      clearTimeout(this.delayTimer);
      this.delayTimer = null;
    }
    if (this.boundExitHandler && isPlatformBrowser(this.platformId)) {
      document.removeEventListener('mouseleave', this.boundExitHandler);
      this.boundExitHandler = null;
    }
    if (this.boundScrollHandler && isPlatformBrowser(this.platformId)) {
      window.removeEventListener('scroll', this.boundScrollHandler);
      this.boundScrollHandler = null;
    }
    this.scheduledCandidateId = null;
  }

  private isEligible(
    c: VisitorCampaign,
    page: string,
    path: string,
    loggedIn: boolean,
    slug: string,
  ): boolean {
    if (c.status !== 'active' && c.status !== 'scheduled') return false;
    const now = Date.now();
    if (c.targeting.startsAt) {
      const sMs = Date.parse(c.targeting.startsAt);
      if (!Number.isNaN(sMs) && now < sMs) return false;
    }
    if (c.targeting.endsAt) {
      const eMs = Date.parse(c.targeting.endsAt);
      if (!Number.isNaN(eMs) && now > eMs) return false;
    }

    if (c.targeting.wherePages === 'home' && page !== 'home') return false;
    if (c.targeting.wherePages === 'products' && page !== 'product' && page !== 'catalog') return false;
    if (c.targeting.wherePages === 'custom' && c.targeting.customPagePattern) {
      const pat = c.targeting.customPagePattern.toLowerCase();
      if (!path.toLowerCase().includes(pat) && !page.toLowerCase().includes(pat)) return false;
    }

    const visitCountKey = `ecomsentrix_visits_${slug}`;
    const visits = Number(localStorage.getItem(visitCountKey) || '0');
    if (visits === 0) {
      localStorage.setItem(visitCountKey, '1');
    }
    if (c.targeting.whoAudience === 'new_visitors' && visits > 1) return false;
    if (c.targeting.whoAudience === 'returning' && visits <= 1) return false;
    if (c.targeting.whoAudience === 'logged_in' && !loggedIn) return false;

    const closedUntilKey = `ecomsentrix_cmp_closed_${slug}_${c.id}`;
    const closedUntil = Number(localStorage.getItem(closedUntilKey) || '0');
    if (closedUntil > now) return false;

    const seenKey = `ecomsentrix_cmp_seen_${slug}_${c.id}`;
    if (c.targeting.showAgain === 'once_ever' && localStorage.getItem(seenKey)) return false;
    if (c.targeting.showAgain === 'once_per_session' && sessionStorage.getItem(seenKey)) return false;
    if (c.targeting.showAgain === 'once_per_day') {
      const lastMs = Number(localStorage.getItem(seenKey) || '0');
      if (now - lastMs < 86400000) return false;
    }
    if (c.targeting.showAgain === 'every_visit' && this.shownInMount.has(c.id)) return false;

    return true;
  }

  private armTrigger(c: VisitorCampaign, slug: string): void {
    this.clearTriggers();
    this.scheduledCandidateId = c.id;

    if (c.targeting.showTrigger === 'immediately') {
      this.displayCampaign(c, slug);
      return;
    }

    if (c.targeting.showTrigger === 'exit_intent') {
      this.boundExitHandler = (ev: MouseEvent) => {
        if (ev.clientY <= 12) {
          this.displayCampaign(c, slug);
        }
      };
      document.addEventListener('mouseleave', this.boundExitHandler);
      return;
    }

    if (c.targeting.showTrigger === 'scroll') {
      this.boundScrollHandler = () => {
        const docEl = document.documentElement;
        const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
        if (window.scrollY / maxScroll >= 0.4) {
          this.displayCampaign(c, slug);
        }
      };
      window.addEventListener('scroll', this.boundScrollHandler, { passive: true });
      return;
    }

    const waitMs = Math.max(0, Number(c.targeting.waitSeconds ?? 2)) * 1000;
    this.delayTimer = setTimeout(() => {
      this.displayCampaign(c, slug);
    }, waitMs);
  }

  private displayCampaign(c: VisitorCampaign, slug: string): void {
    this.clearTriggers();
    this.shownInMount.add(c.id);
    const seenKey = `ecomsentrix_cmp_seen_${slug}_${c.id}`;
    const nowStr = String(Date.now());
    localStorage.setItem(seenKey, nowStr);
    sessionStorage.setItem(seenKey, nowStr);
    this.activeCampaign.set(c);
    this.campaignShown.emit(c);
  }

  dismissCampaign(c: VisitorCampaign): void {
    if (isPlatformBrowser(this.platformId) && c.targeting.stayAwayAfterCloseDays > 0) {
      const slug = this.tenant()?.slug || 'store';
      const closedUntilKey = `ecomsentrix_cmp_closed_${slug}_${c.id}`;
      const untilMs = Date.now() + c.targeting.stayAwayAfterCloseDays * 86400000;
      localStorage.setItem(closedUntilKey, String(untilMs));
    }
    this.activeCampaign.set(null);
  }

  copyCoupon(code: string): void {
    if (isPlatformBrowser(this.platformId) && navigator.clipboard) {
      void navigator.clipboard.writeText(code).catch(() => undefined);
    }
    this.copiedCode.set(code);
    this.applyCouponCode.emit(code);
    setTimeout(() => {
      if (this.copiedCode() === code) this.copiedCode.set(null);
    }, 2500);
  }

  triggerCta(c: VisitorCampaign): void {
    this.campaignClicked.emit(c);
    if (c.content.showCoupon && c.content.couponCode) {
      this.applyCouponCode.emit(c.content.couponCode);
    }
    const safeTarget = sanitizeCampaignButtonTarget(c.content.buttonTarget);
    this.activeCampaign.set(null);
    this.navigateAction.emit(safeTarget);
  }

  resolvedBtnColor(c: VisitorCampaign): string {
    return c.content.buttonColor?.trim() || this.accentFallback();
  }

  aspectRatioCss(shape: CampaignBannerShape): string {
    return shape.replace(':', ' / ');
  }

  justifyClass(al: CampaignTextAlign): string {
    if (al === 'center') return 'justify-center';
    if (al === 'right') return 'justify-end';
    return 'justify-start';
  }
}
