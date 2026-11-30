import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { StorefrontPageView, mixHexColors } from '../../../core/models/theme-builder.models';
import { SentrixBrandLogo } from './sentrix-brand-logo';

@Component({
  selector: 'app-sentrix-mobile-drawer',
  imports: [MatIconModule, RouterLink, SentrixBrandLogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .drawer-wave-header {
        position: relative;
      }
      .drawer-wave-backdrop {
        position: absolute;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
      }
      .drawer-wave-backdrop::before,
      .drawer-wave-backdrop::after {
        content: '';
        position: absolute;
        left: -14%;
        right: -14%;
        height: 82px;
        bottom: -44px;
        border-radius: 50%;
        pointer-events: none;
      }
      .drawer-wave-backdrop::before {
        background: rgba(255, 255, 255, 0.13);
        transform: rotate(-3deg);
      }
      .drawer-wave-backdrop::after {
        background: rgba(255, 255, 255, 0.24);
        transform: translateY(11px) rotate(2deg);
      }
    `,
  ],
  template: `
    <div class="fixed inset-0 z-50 flex">
      <!-- Translucent Backdrop -->
      <button
        type="button"
        aria-label="Close navigation drawer"
        (click)="closed.emit()"
        class="fixed inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity"
      ></button>

      <!-- Left Slide-In Mobile Drawer Panel (Compact so options fit cleanly without excessive scrolling!) -->
      <aside
        class="relative z-10 flex h-full w-[84%] max-w-[306px] flex-col overflow-hidden rounded-r-[24px] shadow-2xl"
        [class]="darkMode() ? 'bg-[#11141C] text-slate-100' : 'bg-white text-slate-900'"
      >
        <!-- Multi-Layered Glossy Wave Gradient Header (Seamless blend into body, ZERO hairline seam!) -->
        <div
          class="drawer-wave-header shrink-0 px-4 pt-4 pb-6 text-white"
          [style.background]="'linear-gradient(135deg, ' + primaryColor() + ' 0%, ' + deepHeaderColor() + ' 100%)'"
        >
          <div class="drawer-wave-backdrop" aria-hidden="true"></div>

          <div class="relative z-10 flex items-start justify-between gap-2">
            <app-sentrix-brand-logo
              [brandName]="brandName()"
              [logoUrl]="logoUrl()"
              [brandDisplay]="'logo_and_name'"
              [logoHeight]="32"
              [primaryColor]="primaryColor()"
              [inlineName]="true"
              [forceWhite]="true"
              [tagline]="isBn() ? 'আপনার বিশ্বস্ত অনলাইন শপ' : 'Your Trusted Online Store'"
            />
            <button
              type="button"
              (click)="closed.emit()"
              aria-label="Close menu"
              class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <!-- Seamless Curved Bottom Wave Transition (Extends below header so no subpixel stroke line can ever show) -->
          <svg
            viewBox="0 0 320 28"
            preserveAspectRatio="none"
            class="pointer-events-none absolute -bottom-1 left-0 right-0 z-20 h-5 w-full block"
            aria-hidden="true"
          >
            <path
              d="M0,10 C90,23 210,-1 320,13 L320,28 L0,28 Z"
              [attr.fill]="darkMode() ? '#11141C' : '#FFFFFF'"
            />
          </svg>
        </div>

        <!-- Compact Drawer Body (Overlaps wave base by 2px so zero border line is possible) -->
        <div
          class="relative z-20 -mt-0.5 flex-1 overflow-y-auto px-3 pb-3.5 pt-1.5 space-y-2"
          [class]="darkMode() ? 'bg-[#11141C]' : 'bg-white'"
        >
          <!-- Account Greeting Row (NO border above!) -->
          <button
            type="button"
            (click)="navigateAction.emit('account')"
            class="flex w-full items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors"
            [class]="darkMode() ? 'hover:bg-white/[0.05]' : 'hover:bg-slate-50'"
          >
            <span class="flex items-center gap-2.5 min-w-0">
              @if (customerName()) {
                <span
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                  [style.background-color]="primaryColor()"
                >
                  {{ customerInitials() }}
                </span>
              } @else {
                <span
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                  [class]="darkMode() ? 'bg-white/[0.08] text-slate-200' : 'bg-slate-100 text-slate-700'"
                >
                  <mat-icon class="!text-[19px] !w-5 !h-5">person_outline</mat-icon>
                </span>
              }
              <span class="min-w-0">
                <span class="block text-[13px] font-extrabold truncate" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                  {{ customerName() ? customerName() : (isBn() ? 'স্বাগতম, সাইন ইন করুন' : 'Hello, Sign in') }}
                </span>
                <span class="block text-[10.5px] truncate" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                  {{ customerName() ? (isBn() ? 'ড্যাশবোর্ড ও অর্ডার দেখুন' : 'View dashboard & orders') : (isBn() ? 'অ্যাকাউন্ট ও অর্ডার ট্র্যাক করুন' : 'Access your account & orders') }}
                </span>
              </span>
            </span>
            <mat-icon class="!text-[17px] !w-4 !h-4 opacity-50 shrink-0">chevron_right</mat-icon>
          </button>

          <!-- Compact Language + Theme Switcher Bar -->
          <div class="grid grid-cols-2 gap-1.5 px-1">
            <button
              type="button"
              (click)="toggleLanguage.emit()"
              class="flex items-center justify-center gap-1 rounded-xl border py-1 text-[10.5px] font-bold transition-colors"
              [class]="darkMode() ? 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'"
            >
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5" [style.color]="primaryColor()">translate</mat-icon>
              <span>{{ isBn() ? 'বাংলা / EN' : 'English / বাং' }}</span>
            </button>
            <button
              type="button"
              (click)="toggleDarkMode.emit()"
              class="flex items-center justify-center gap-1 rounded-xl border py-1 text-[10.5px] font-bold transition-colors"
              [class]="darkMode() ? 'border-white/10 bg-white/[0.04] text-amber-300 hover:bg-white/10' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'"
            >
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ darkMode() ? 'light_mode' : 'dark_mode' }}</mat-icon>
              <span>{{ darkMode() ? (isBn() ? 'লাইট' : 'Light') : (isBn() ? 'ডার্ক' : 'Dark') }}</span>
            </button>
          </div>

          <!-- Primary Store Navigation Links (Tight Vertical Rhythm) -->
          <nav class="space-y-0.5">
            <button
              type="button"
              (click)="navigateAction.emit('home')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-bold transition-colors"
              [style.background-color]="activePage() === 'home' ? primarySoft() : ''"
              [style.color]="activePage() === 'home' ? primaryColor() : ''"
              [class]="activePage() === 'home' ? '' : (darkMode() ? 'text-slate-200 hover:bg-white/[0.05]' : 'text-slate-800 hover:bg-slate-50')"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[17px] !w-[18px] !h-[18px]">home</mat-icon>
                <span>{{ isBn() ? 'হোম' : 'Home' }}</span>
              </span>
            </button>

            <button
              type="button"
              (click)="navigateAction.emit('categories')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors"
              [class]="darkMode() ? 'text-slate-200 hover:bg-white/[0.05]' : 'text-slate-800 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[17px] !w-[18px] !h-[18px] opacity-80">grid_view</mat-icon>
                <span>{{ isBn() ? 'সব ক্যাটাগরি' : 'All Categories' }}</span>
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-45">chevron_right</mat-icon>
            </button>

            <button
              type="button"
              (click)="navigateAction.emit('flash-sale')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors"
              [class]="darkMode() ? 'text-slate-200 hover:bg-white/[0.05]' : 'text-slate-800 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[17px] !w-[18px] !h-[18px]" [style.color]="primaryColor()">local_fire_department</mat-icon>
                <span>{{ isBn() ? 'ফ্ল্যাশ সেল' : 'Flash Sale' }}</span>
                <span
                  class="rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white"
                  [style.background-color]="primaryColor()"
                >
                  {{ isBn() ? '৭০%' : 'Up to 70%' }}
                </span>
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-45">chevron_right</mat-icon>
            </button>

            <button
              type="button"
              (click)="navigateAction.emit('best-deals')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors"
              [class]="darkMode() ? 'text-slate-200 hover:bg-white/[0.05]' : 'text-slate-800 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[17px] !w-[18px] !h-[18px] opacity-80">star_border</mat-icon>
                <span>{{ isBn() ? 'সেরা ডিল' : 'Best Deals' }}</span>
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-45">chevron_right</mat-icon>
            </button>

            <button
              type="button"
              (click)="navigateAction.emit('collections')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors"
              [class]="darkMode() ? 'text-slate-200 hover:bg-white/[0.05]' : 'text-slate-800 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[17px] !w-[18px] !h-[18px] opacity-80">layers</mat-icon>
                <span>{{ isBn() ? 'ফিচার্ড কালেকশন' : 'Featured Collections' }}</span>
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-45">chevron_right</mat-icon>
            </button>

            <button
              type="button"
              (click)="navigateAction.emit('popular')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors"
              [class]="darkMode() ? 'text-slate-200 hover:bg-white/[0.05]' : 'text-slate-800 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[17px] !w-[18px] !h-[18px] opacity-80">bookmark_border</mat-icon>
                <span>{{ isBn() ? 'জনপ্রিয় পণ্য' : 'Popular Products' }}</span>
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-45">chevron_right</mat-icon>
            </button>
          </nav>

          <!-- Compact My Account Group -->
          <div class="border-t pt-2 space-y-0.5" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
            <p class="px-2.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider" [class]="darkMode() ? 'text-slate-400' : 'text-slate-400'">
              {{ isBn() ? 'আমার অ্যাকাউন্ট' : 'My Account' }}
            </p>
            <button
              type="button"
              (click)="navigateAction.emit('orders')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12px] font-medium transition-colors"
              [class]="darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-700 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[16px] !w-4 !h-4 opacity-75">inventory_2</mat-icon>
                <span>{{ isBn() ? 'আমার অর্ডার' : 'My Orders' }}</span>
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-40">chevron_right</mat-icon>
            </button>
            <button
              type="button"
              (click)="navigateAction.emit('wishlist')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12px] font-medium transition-colors"
              [class]="darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-700 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[16px] !w-4 !h-4 opacity-75">favorite_border</mat-icon>
                <span>{{ isBn() ? 'আমার উইশলিস্ট' : 'My Wishlist' }}</span>
                @if (wishlistCount() > 0) {
                  <span class="rounded-full px-1.5 py-0.5 text-[9.5px] font-bold text-white tabular-nums" [style.background-color]="primaryColor()">
                    {{ wishlistCount() }}
                  </span>
                }
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-40">chevron_right</mat-icon>
            </button>
            <button
              type="button"
              (click)="navigateAction.emit('account')"
              class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12px] font-medium transition-colors"
              [class]="darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-700 hover:bg-slate-50'"
            >
              <span class="flex items-center gap-2.5">
                <mat-icon class="!text-[16px] !w-4 !h-4 opacity-75">person_outline</mat-icon>
                <span>{{ isBn() ? 'প্রোফাইল ও ঠিকানা' : 'Profile & Addresses' }}</span>
              </span>
              <mat-icon class="!text-[15px] !w-4 !h-4 opacity-40">chevron_right</mat-icon>
            </button>
          </div>

          <!-- Compact Support & Policies Row (2-Col Mini Links so zero scroll clutter!) -->
          <div class="border-t pt-2 space-y-1" [class]="darkMode() ? 'border-white/10' : 'border-slate-100'">
            <p class="px-2.5 text-[10px] font-bold uppercase tracking-wider" [class]="darkMode() ? 'text-slate-400' : 'text-slate-400'">
              {{ isBn() ? 'সাপোর্ট ও তথ্য' : 'Support & Policies' }}
            </p>
            <div class="grid grid-cols-2 gap-1 px-1 text-[11px] font-medium">
              <button
                type="button"
                (click)="navigateAction.emit('support')"
                class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left transition-colors"
                [class]="darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-600 hover:bg-slate-50'"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 opacity-75">headset_mic</mat-icon>
                <span class="truncate">{{ isBn() ? 'হেল্প সেন্টার' : 'Help Center' }}</span>
              </button>
              <a
                [routerLink]="['/store', storeSlug(), 'return-policy']"
                (click)="closed.emit()"
                class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors"
                [class]="darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-600 hover:bg-slate-50'"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 opacity-75">verified_user</mat-icon>
                <span class="truncate">{{ isBn() ? 'রিটার্ন পলিসি' : 'Returns' }}</span>
              </a>
              <a
                [routerLink]="['/store', storeSlug(), 'terms']"
                (click)="closed.emit()"
                class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors"
                [class]="darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-600 hover:bg-slate-50'"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 opacity-75">description</mat-icon>
                <span class="truncate">{{ isBn() ? 'শর্তাবলী' : 'Terms' }}</span>
              </a>
              <a
                [routerLink]="['/store', storeSlug(), 'privacy-policy']"
                (click)="closed.emit()"
                class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors"
                [class]="darkMode() ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-600 hover:bg-slate-50'"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 opacity-75">lock_outline</mat-icon>
                <span class="truncate">{{ isBn() ? 'প্রাইভেসি' : 'Privacy' }}</span>
              </a>
            </div>
          </div>

          <!-- Compact Bottom Exclusive Offers Card -->
          <div
            class="rounded-2xl p-2.5 border"
            [style.background-color]="primarySoft()"
            [class]="darkMode() ? 'border-white/10' : 'border-black/[0.04]'"
          >
            <div class="flex items-center gap-2.5">
              <span
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                [style.background]="'linear-gradient(135deg, ' + primaryColor() + ' 0%, ' + deepHeaderColor() + ' 100%)'"
              >
                <mat-icon class="!text-[21px] !w-5 !h-5">card_giftcard</mat-icon>
              </span>
              <div class="min-w-0 flex-1">
                <p class="text-[12px] font-extrabold leading-tight" [class]="darkMode() ? 'text-white' : 'text-slate-900'">
                  {{ isBn() ? 'এক্সক্লুসিভ অফার পান!' : 'Get Exclusive Offers!' }}
                </p>
                <button
                  type="button"
                  (click)="navigateAction.emit('flash-sale')"
                  class="mt-1 inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[10.5px] font-bold text-white shadow-xs transition-opacity hover:opacity-90"
                  [style.background-color]="primaryColor()"
                >
                  <span>{{ isBn() ? 'অফার দেখুন' : 'Explore Offers' }}</span>
                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5">arrow_forward</mat-icon>
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  `,
})
export class SentrixMobileDrawer {
  readonly brandName = input<string>('Sentrix Commerce');
  readonly logoUrl = input<string>('');
  readonly storeSlug = input<string>('');
  readonly primaryColor = input<string>('#EE2B55');
  readonly primarySoft = input<string>('#FFF1F3');
  readonly darkMode = input<boolean>(false);
  readonly isBn = input<boolean>(false);
  readonly activePage = input<StorefrontPageView>('home');
  readonly wishlistCount = input<number>(0);
  readonly customerName = input<string>('');
  readonly customerInitials = input<string>('');

  readonly closed = output<void>();
  readonly toggleLanguage = output<void>();
  readonly toggleDarkMode = output<void>();
  readonly navigateAction = output<
    'home' | 'categories' | 'flash-sale' | 'best-deals' | 'collections' | 'new-arrivals' | 'popular' | 'account' | 'orders' | 'wishlist' | 'support'
  >();

  readonly deepHeaderColor = computed(() => mixHexColors(this.primaryColor(), '#0B0F19', 0.45));
}
