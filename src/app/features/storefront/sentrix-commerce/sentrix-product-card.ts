import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StoreProduct } from '../../../core/models/saas.models';

@Component({
  selector: 'app-sentrix-product-card',
  imports: [MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (layout() === 'list') {
      <!-- Horizontal List Card (Category Page List View) -->
      <article
        class="group relative flex flex-col sm:flex-row gap-4 rounded-2xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5"
        [class]="
          darkMode()
            ? 'border-white/10 bg-[#151821] hover:border-white/20 hover:shadow-lg hover:shadow-black/30'
            : 'border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-md'
        "
      >
        <button
          type="button"
          (click)="viewProduct.emit(product())"
          class="relative w-full sm:w-48 aspect-[4/3] shrink-0 overflow-hidden rounded-xl flex items-center justify-center"
          [class]="darkMode() ? 'bg-white/[0.04]' : 'bg-slate-100/80'"
        >
          @if (discountPercent() > 0) {
            <span
              class="absolute top-2 left-2 z-10 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white tabular-nums shadow-xs"
              [style.background-color]="primaryColor()"
            >
              {{ discountPercent() }}% OFF
            </span>
          }
          @if (product().desktopImage && !imgBroken()) {
            <img
              [src]="product().desktopImage"
              [alt]="product().name"
              loading="lazy"
              decoding="async"
              (error)="imgBroken.set(true)"
              class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              referrerpolicy="no-referrer"
            />
          } @else {
            <div class="flex flex-col items-center justify-center gap-1 text-slate-400">
              <mat-icon class="!text-[34px] !w-9 !h-9 opacity-50">inventory_2</mat-icon>
              <span class="text-[10px] font-medium truncate max-w-[120px]">{{ product().categoryName || 'Item' }}</span>
            </div>
          }
        </button>

        <div class="flex flex-1 flex-col justify-between min-w-0 py-0.5">
          <div>
            <div class="flex items-start justify-between gap-2">
              <button
                type="button"
                (click)="viewProduct.emit(product())"
                class="text-left text-sm sm:text-base font-bold transition-colors hover:underline line-clamp-2"
                [class]="darkMode() ? 'text-white' : 'text-slate-900'"
              >
                {{ product().name }}
              </button>
              <button
                type="button"
                (click)="toggleWishlist.emit(product().id)"
                [attr.aria-label]="isBn() ? 'উইশলিস্ট' : 'Toggle wishlist'"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors"
                [class]="
                  wishlisted()
                    ? 'border-transparent text-white'
                    : darkMode()
                      ? 'border-white/10 text-slate-300 hover:bg-white/10'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                "
                [style.background-color]="wishlisted() ? primaryColor() : ''"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">{{ wishlisted() ? 'favorite' : 'favorite_border' }}</mat-icon>
              </button>
            </div>

            <div class="mt-1.5 flex items-center gap-1.5 text-xs tabular-nums">
              <span class="inline-flex items-center gap-0.5 font-bold text-amber-500">
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">star</mat-icon>
                <span>{{ ratingAvg() }}</span>
              </span>
              <span [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
                ({{ soldCount() }} {{ isBn() ? 'বিক্রিত' : 'Sold' }})
              </span>
            </div>

            @if (product().description) {
              <p
                class="mt-2 text-xs leading-relaxed line-clamp-2"
                [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'"
              >
                {{ product().description }}
              </p>
            }
          </div>

          <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-baseline gap-2 tabular-nums">
              <span class="text-base sm:text-lg font-extrabold" [style.color]="primaryColor()">
                {{ currency() }}{{ effectivePrice() | number }}
              </span>
              @if (hasStrikePrice()) {
                <span class="text-xs line-through" [class]="darkMode() ? 'text-slate-500' : 'text-slate-400'">
                  {{ currency() }}{{ product().regularPrice | number }}
                </span>
              }
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="addToCart.emit(product())"
                [attr.aria-label]="isBn() ? 'কার্টে যোগ করুন' : 'Add to cart'"
                class="inline-flex h-9 w-10 items-center justify-center rounded-xl border transition-all hover:scale-[1.03]"
                [class]="
                  darkMode()
                    ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/12 hover:text-white'
                    : 'border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200 hover:text-slate-950'
                "
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">shopping_cart</mat-icon>
              </button>
              @if (showBuyNow()) {
                <button
                  type="button"
                  (click)="buyNow.emit(product())"
                  class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-5 text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                  [style.background-color]="primaryColor()"
                >
                  <span>{{ isBn() ? 'এখনই কিনুন' : 'Buy Now' }}</span>
                  <mat-icon class="!text-[15px] !w-4 !h-4">arrow_forward</mat-icon>
                </button>
              }
            </div>
          </div>
        </div>
      </article>
    } @else {
      <!-- Refined E-Commerce Vertical Card (Matches Desktop & Mobile Reference Design) -->
      <article
        class="group relative flex h-full flex-col justify-between rounded-2xl border transition-all duration-200 hover:-translate-y-0.5"
        [class]="
          (variant() === 'flash' ? 'p-3' : 'p-2.5') +
          ' ' +
          (darkMode()
            ? 'border-white/10 bg-[#151821] hover:border-white/20 hover:shadow-lg hover:shadow-black/30'
            : 'border-slate-200/80 bg-white shadow-2xs hover:border-slate-300 hover:shadow-md')
        "
      >
        <div>
          <!-- Image Container (4:3 Clean Full-Bleed Rounded Frame) -->
          <div
            class="relative aspect-[4/3] w-full overflow-hidden rounded-xl flex items-center justify-center"
            [class]="darkMode() ? 'bg-white/[0.04]' : 'bg-slate-100/80'"
          >
            @if (discountPercent() > 0) {
              <span
                class="absolute top-2 left-2 z-10 rounded-full px-2 py-0.5 text-[10px] font-bold text-white tabular-nums shadow-xs"
                [style.background-color]="primaryColor()"
              >
                {{ discountPercent() }}% OFF
              </span>
            }

            <button
              type="button"
              (click)="toggleWishlist.emit(product().id)"
              [attr.aria-label]="isBn() ? 'উইশলিস্ট' : 'Toggle wishlist'"
              class="absolute top-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border shadow-2xs transition-all"
              [class]="
                wishlisted()
                  ? 'border-transparent text-white'
                  : darkMode()
                    ? 'border-white/15 bg-black/55 text-slate-200 hover:bg-black/75'
                    : 'border-slate-200/80 bg-white/95 text-slate-600 hover:text-slate-900'
              "
              [style.background-color]="wishlisted() ? primaryColor() : ''"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">
                {{ wishlisted() ? 'favorite' : 'favorite_border' }}
              </mat-icon>
            </button>

            <button
              type="button"
              (click)="viewProduct.emit(product())"
              class="flex h-full w-full items-center justify-center focus:outline-none"
            >
              @if (product().desktopImage && !imgBroken()) {
                <img
                  [src]="product().desktopImage"
                  [alt]="product().name"
                  loading="lazy"
                  decoding="async"
                  (error)="imgBroken.set(true)"
                  class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  referrerpolicy="no-referrer"
                />
              } @else {
                <div class="flex flex-col items-center justify-center gap-1 text-slate-400">
                  <mat-icon class="!text-[34px] !w-9 !h-9 opacity-45">inventory_2</mat-icon>
                  <span class="text-[10px] font-medium truncate max-w-[90px]">{{ product().categoryName || 'Product' }}</span>
                </div>
              }
            </button>
          </div>

          <!-- Title (Clean 2-Line Aligned) -->
          <button
            type="button"
            (click)="viewProduct.emit(product())"
            class="mt-2.5 block w-full text-left font-bold leading-snug line-clamp-2 transition-colors hover:underline"
            [class]="
              (variant() === 'flash' ? 'text-[13px] min-h-[2.45em]' : 'text-[12px] sm:text-[12.5px] min-h-[2.45em]') +
              ' ' +
              (darkMode() ? 'text-slate-100' : 'text-slate-900')
            "
            [title]="product().name"
          >
            {{ product().name }}
          </button>

          <!-- Star Rating + Sold Count -->
          <div class="mt-1.5 flex items-center gap-1 text-[11px] tabular-nums">
            <span class="inline-flex items-center gap-0.5 font-bold text-amber-500">
              <mat-icon class="!text-[13px] !w-3.5 !h-3.5">star</mat-icon>
              <span>{{ ratingAvg() }}</span>
            </span>
            <span [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
              ({{ soldCount() }} {{ isBn() ? 'বিক্রিত' : 'Sold' }})
            </span>
          </div>

          <!-- Price Line -->
          <div class="mt-1 flex items-baseline gap-1.5 tabular-nums">
            <span
              class="font-extrabold"
              [class]="variant() === 'flash' ? 'text-[15px]' : 'text-[14px]'"
              [style.color]="primaryColor()"
            >
              {{ currency() }}{{ effectivePrice() | number }}
            </span>
            @if (hasStrikePrice()) {
              <span class="text-[11px] line-through" [class]="darkMode() ? 'text-slate-500' : 'text-slate-400'">
                {{ currency() }}{{ product().regularPrice | number }}
              </span>
            }
          </div>
        </div>

        <!-- Unified Bottom Action Row (Cart Icon + Buy Now →) -->
        <div class="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            (click)="addToCart.emit(product())"
            [attr.aria-label]="isBn() ? 'কার্টে যোগ করুন' : 'Add to cart'"
            class="flex shrink-0 items-center justify-center rounded-lg border transition-all hover:scale-[1.04]"
            [class]="
              (variant() === 'flash' ? 'h-9 w-10' : 'h-8 w-9') +
              ' ' +
              (darkMode()
                ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/12 hover:text-white'
                : 'border-slate-200/90 bg-slate-100/90 text-slate-700 hover:bg-slate-200 hover:text-slate-950')
            "
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">shopping_cart</mat-icon>
          </button>

          @if (showBuyNow()) {
            <button
              type="button"
              (click)="buyNow.emit(product())"
              class="flex flex-1 items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
              [class]="variant() === 'flash' ? 'h-9' : 'h-8'"
              [style.background-color]="primaryColor()"
            >
              <span>{{ isBn() ? 'এখনই কিনুন' : 'Buy Now' }}</span>
              @if (variant() === 'flash' || showArrowOnBuy()) {
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">arrow_forward</mat-icon>
              }
            </button>
          } @else {
            <button
              type="button"
              (click)="addToCart.emit(product())"
              class="flex flex-1 items-center justify-center rounded-lg px-2 text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
              [class]="variant() === 'flash' ? 'h-9' : 'h-8'"
              [style.background-color]="primaryColor()"
            >
              {{ isBn() ? 'কার্টে যোগ' : 'Add to Cart' }}
            </button>
          }
        </div>
      </article>
    }
  `,
})
export class SentrixProductCard {
  readonly product = input.required<StoreProduct>();
  readonly overridePrice = input<number | null>(null);
  readonly currency = input<string>('৳');
  readonly primaryColor = input<string>('#EE2B55');
  readonly darkMode = input<boolean>(false);
  readonly isBn = input<boolean>(false);
  readonly showBuyNow = input<boolean>(true);
  readonly showArrowOnBuy = input<boolean>(false);
  readonly variant = input<'standard' | 'flash'>('standard');
  readonly layout = input<'grid' | 'list'>('grid');
  readonly ratingAvg = input<number>(4.8);
  readonly ratingCount = input<number>(3);
  readonly soldCount = input<number>(152);
  readonly wishlisted = input<boolean>(false);

  readonly viewProduct = output<StoreProduct>();
  readonly addToCart = output<StoreProduct>();
  readonly buyNow = output<StoreProduct>();
  readonly toggleWishlist = output<string>();

  readonly imgBroken = signal(false);

  readonly effectivePrice = computed(() => {
    const ov = this.overridePrice();
    if (ov !== null && ov > 0) return ov;
    const p = this.product();
    return p.salePrice > 0 ? p.salePrice : p.regularPrice;
  });

  readonly hasStrikePrice = computed(() => {
    const p = this.product();
    return p.regularPrice > this.effectivePrice();
  });

  readonly discountPercent = computed(() => {
    const p = this.product();
    const eff = this.effectivePrice();
    if (p.regularPrice <= eff || p.regularPrice <= 0) return 0;
    return Math.round(((p.regularPrice - eff) / p.regularPrice) * 100);
  });
}
