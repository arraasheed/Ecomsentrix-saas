import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  CampaignBannerShape,
  CampaignButtonStyle,
  CampaignFormat,
  CampaignShowAgain,
  CampaignShowTrigger,
  CampaignStatus,
  CampaignTextAlign,
  CampaignWherePages,
  CampaignWhoAudience,
  VisitorCampaign,
} from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantMarketingService } from '../services/tenant-marketing.service';

type PreviewDevice = 'desktop' | 'tablet' | 'mobile';

@Component({
  selector: 'app-admin-campaign-builder-page',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Top Action Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
        <div class="flex items-center gap-3 min-w-0">
          <a
            routerLink="/admin/campaigns"
            aria-label="Back to campaigns"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <mat-icon class="!text-[18px] !w-4.5 !h-4.5">arrow_back</mat-icon>
          </a>
          <div class="min-w-0">
            <h1 class="truncate text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {{ name().trim() || i18n.bi('Untitled campaign', 'নামহীন ক্যাম্পেইন') }}
            </h1>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400">
              <span>{{ isDirty() ? i18n.bi('Unsaved changes', 'অসংরক্ষিত পরিবর্তন') : i18n.bi('All changes saved', 'সংরক্ষিত') }}</span>
              <span aria-hidden="true"> · </span>
              <span>{{ currentStatusLabel() }}</span>
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            [disabled]="saving()"
            (click)="saveWithStatus('draft')"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4">save</mat-icon>
            <span>{{ i18n.bi('Save draft', 'খসড়া সেভ') }}</span>
          </button>

          <div class="relative inline-flex">
            <button
              type="button"
              [disabled]="saving()"
              (click)="saveWithStatus('active')"
              class="inline-flex items-center gap-1.5 rounded-l-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">send</mat-icon>
              <span>{{ editingId() ? i18n.bi('Save & publish', 'আপডেট ও প্রকাশ') : i18n.bi('Create campaign', 'ক্যাম্পেইন প্রকাশ') }}</span>
            </button>
            <button
              type="button"
              (click)="createMenuOpen.set(!createMenuOpen())"
              aria-label="More create options"
              class="flex items-center justify-center rounded-r-lg border-l border-white/20 bg-slate-900 px-2 text-white hover:bg-slate-800 dark:border-slate-950/20 dark:bg-amber-500 dark:text-slate-950"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">expand_more</mat-icon>
            </button>

            @if (createMenuOpen()) {
              <div class="absolute right-0 top-10 z-30 w-52 rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
                <button
                  type="button"
                  (click)="createMenuOpen.set(false); saveWithStatus('paused')"
                  class="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4 text-amber-500">pause_circle</mat-icon>
                  <span>{{ i18n.bi('Create, but keep it paused', 'তৈরি করুন (বিরত অবস্থায়)') }}</span>
                </button>
                <button
                  type="button"
                  (click)="createMenuOpen.set(false); saveWithStatus('scheduled')"
                  class="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4 text-sky-500">schedule</mat-icon>
                  <span>{{ i18n.bi('Save as scheduled', 'শিডিউল হিসেবে সেভ') }}</span>
                </button>
              </div>
            }
          </div>
        </div>
      </div>

      <!-- 2-Column Builder Workspace -->
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <!-- LEFT COLUMN: 4 Configuration Cards -->
        <div class="lg:col-span-7 space-y-5">
          <!-- Step 1: Campaign Name -->
          <section class="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
            <div>
              <h2 class="text-sm font-bold text-slate-900 dark:text-white">
                1. {{ i18n.bi('Campaign name', 'ক্যাম্পেইনের নাম') }}
              </h2>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Only you see this. It is how you will find the campaign in your list.', 'এটি শুধু আপনি দেখতে পাবেন। তালিকা থেকে ক্যাম্পেইন চেনার জন্য ব্যবহার হবে।') }}
              </p>
            </div>
            <label class="block space-y-1">
              <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">
                Name <span class="text-rose-500">*</span>
              </span>
              <input
                type="text"
                maxlength="120"
                [value]="name()"
                (input)="name.set($any($event.target).value); markDirty()"
                placeholder="e.g. Eid Sale Announcement"
                class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-amber-500"
              />
              <span class="block text-[11px] text-slate-400 dark:text-neutral-500">
                {{ i18n.bi('An internal label — shoppers never see it.', 'এটি অভ্যন্তরীণ নাম — ক্রেতারা দেখতে পাবেন না।') }}
              </span>
            </label>
          </section>

          <!-- Step 2: Format -->
          <section class="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
            <div>
              <h2 class="text-sm font-bold text-slate-900 dark:text-white">
                2. {{ i18n.bi('Format', 'ফরম্যাট') }}
              </h2>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('What kind of message this is. Everything below follows from it.', 'কোন ধরনের পপআপ প্রদর্শিত হবে তা নির্বাচন করুন।') }}
              </p>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                (click)="setFormat('centred_dialog')"
                class="rounded-xl border p-4 text-left transition-colors"
                [class]="format() === 'centred_dialog'
                  ? 'border-amber-500 bg-amber-50/50 dark:border-amber-500 dark:bg-amber-500/10'
                  : 'border-slate-200 hover:border-slate-300 dark:border-neutral-700 dark:hover:border-neutral-600'"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-900 dark:text-white">Centred dialog</span>
                  <mat-icon
                    class="!text-[16px] !w-4 !h-4"
                    [class]="format() === 'centred_dialog' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-300 dark:text-neutral-600'"
                  >
                    {{ format() === 'centred_dialog' ? 'radio_button_checked' : 'radio_button_unchecked' }}
                  </mat-icon>
                </div>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                  Takes over the screen. Best for offers you want read.
                </p>
              </button>

              <button
                type="button"
                (click)="setFormat('corner_toast')"
                class="rounded-xl border p-4 text-left transition-colors"
                [class]="format() === 'corner_toast'
                  ? 'border-amber-500 bg-amber-50/50 dark:border-amber-500 dark:bg-amber-500/10'
                  : 'border-slate-200 hover:border-slate-300 dark:border-neutral-700 dark:hover:border-neutral-600'"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-900 dark:text-white">Corner toast</span>
                  <mat-icon
                    class="!text-[16px] !w-4 !h-4"
                    [class]="format() === 'corner_toast' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-300 dark:text-neutral-600'"
                  >
                    {{ format() === 'corner_toast' ? 'radio_button_checked' : 'radio_button_unchecked' }}
                  </mat-icon>
                </div>
                <p class="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                  Sits in a corner. Best for news that can be ignored.
                </p>
              </button>
            </div>
          </section>

          <!-- Step 3: Content -->
          <section class="rounded-xl border border-slate-200 bg-white p-5 space-y-5 dark:border-neutral-800 dark:bg-neutral-900">
            <h2 class="text-sm font-bold text-slate-900 dark:text-white">
              3. {{ i18n.bi('Content', 'কনটেন্ট') }}
            </h2>

            <!-- Banner Shape -->
            <div class="space-y-2">
              <p class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Banner shape</p>
              <div class="flex flex-wrap gap-1.5">
                @for (shape of bannerShapes; track shape.value) {
                  <button
                    type="button"
                    (click)="bannerShape.set(shape.value); markDirty()"
                    class="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap"
                    [class]="bannerShape() === shape.value
                      ? 'border-amber-500 bg-amber-50 text-amber-700 dark:border-amber-500 dark:bg-amber-500/15 dark:text-amber-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'"
                  >
                    {{ shape.label }}
                  </button>
                }
              </div>
              <p class="text-[11px] text-slate-400 dark:text-neutral-500">
                Sets the crop the image is fitted to. Wider shapes leave more room for your text.
              </p>
            </div>

            <!-- Image Upload -->
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">
                  Image <span class="font-normal text-slate-400">(optional)</span>
                </span>
                @if (imageUrl()) {
                  <button
                    type="button"
                    (click)="imageUrl.set(''); markDirty()"
                    class="text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Remove image
                  </button>
                }
              </div>

              <div class="flex flex-col sm:flex-row items-stretch gap-3">
                <div
                  class="w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center dark:border-neutral-700 dark:bg-neutral-800"
                  [style.aspect-ratio]="aspectRatioCss(bannerShape())"
                >
                  @if (imageUrl()) {
                    <img
                      [src]="imageUrl()"
                      alt="Campaign banner preview"
                      referrerpolicy="no-referrer"
                      class="h-full w-full object-cover"
                    />
                  } @else {
                    <mat-icon class="!text-[22px] !w-6 !h-6 text-slate-400">image</mat-icon>
                  }
                </div>

                <label class="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center hover:border-amber-500 dark:border-neutral-700 dark:bg-neutral-800/50">
                  <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-500 dark:text-neutral-400">upload</mat-icon>
                  <span class="mt-1 text-xs font-semibold text-slate-700 dark:text-neutral-200">Upload image</span>
                  <span class="text-[11px] text-slate-400 dark:text-neutral-500">PNG, JPG or WEBP · auto-cropped & optimized</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" (change)="onImageUpload($event)" />
                </label>
              </div>
            </div>

            <!-- Headline -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="cmp-headline" class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Headline</label>
                <div class="flex items-center gap-2">
                  <div class="inline-flex rounded-md border border-slate-200 p-0.5 dark:border-neutral-700">
                    @for (al of alignOptions; track al.value) {
                      <button
                        type="button"
                        (click)="headlineAlign.set(al.value); markDirty()"
                        [attr.aria-label]="'Headline align ' + al.value"
                        class="flex h-6 w-6 items-center justify-center rounded transition-colors"
                        [class]="headlineAlign() === al.value
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-500 hover:text-slate-900 dark:text-neutral-400'"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ al.icon }}</mat-icon>
                      </button>
                    }
                  </div>
                  <span class="font-mono text-[11px] text-slate-400 tabular-nums">{{ headline().length }} / 80</span>
                </div>
              </div>
              <input
                id="cmp-headline"
                type="text"
                maxlength="80"
                [value]="headline()"
                (input)="headline.set($any($event.target).value); markDirty()"
                placeholder="Eid Offer is Live!"
                class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-amber-500"
              />
            </div>

            <!-- Message -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="cmp-message" class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Message</label>
                <div class="flex items-center gap-2">
                  <div class="inline-flex rounded-md border border-slate-200 p-0.5 dark:border-neutral-700">
                    @for (al of alignOptions; track al.value) {
                      <button
                        type="button"
                        (click)="messageAlign.set(al.value); markDirty()"
                        [attr.aria-label]="'Message align ' + al.value"
                        class="flex h-6 w-6 items-center justify-center rounded transition-colors"
                        [class]="messageAlign() === al.value
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-500 hover:text-slate-900 dark:text-neutral-400'"
                      >
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ al.icon }}</mat-icon>
                      </button>
                    }
                  </div>
                  <span class="font-mono text-[11px] text-slate-400 tabular-nums">{{ message().length }} / 200</span>
                </div>
              </div>
              <textarea
                id="cmp-message"
                rows="3"
                maxlength="200"
                [value]="message()"
                (input)="message.set($any($event.target).value); markDirty()"
                placeholder="Celebrate Eid with up to 30% OFF on all products."
                class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-amber-500"
              ></textarea>
            </div>

            <!-- Format-specific Alignment (for Centred Dialog) -->
            @if (format() === 'centred_dialog') {
              <div class="rounded-xl border border-slate-200 p-4 space-y-2.5 dark:border-neutral-800">
                <p class="text-xs font-bold text-slate-900 dark:text-white">Text placement</p>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs text-slate-600 dark:text-neutral-300">Align text</span>
                  <div class="inline-flex rounded-md border border-slate-200 p-0.5 dark:border-neutral-700">
                    @for (al of alignOptions; track al.value) {
                      <button
                        type="button"
                        (click)="applyGlobalTextAlign(al.value)"
                        [attr.aria-label]="'Align all ' + al.value"
                        class="flex h-7 w-7 items-center justify-center rounded transition-colors"
                        [class]="textAlign() === al.value
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-500 hover:text-slate-900 dark:text-neutral-400'"
                      >
                        <mat-icon class="!text-[15px] !w-4 !h-4">{{ al.icon }}</mat-icon>
                      </button>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- Width Slider -->
            <div class="rounded-xl border border-slate-200 p-4 space-y-2 dark:border-neutral-800">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-slate-900 dark:text-white">
                  {{ format() === 'centred_dialog' ? 'Popup width' : 'Toast width' }}
                </span>
                <span class="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-neutral-200">{{ widthPx() }}px</span>
              </div>
              <input
                type="range"
                [min]="format() === 'centred_dialog' ? 320 : 280"
                [max]="format() === 'centred_dialog' ? 640 : 460"
                step="10"
                [value]="widthPx()"
                (input)="widthPx.set(+$any($event.target).value); markDirty()"
                class="w-full accent-amber-500"
              />
              <p class="text-[11px] text-slate-400 dark:text-neutral-500">
                Narrower screens shrink it to fit, so even wide layouts stay safely inside mobile screens.
              </p>
            </div>

            <!-- Show Coupon Code -->
            <div class="rounded-xl border border-slate-200 p-4 space-y-3 dark:border-neutral-800">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <p class="text-xs font-bold text-slate-900 dark:text-white">Show a coupon code</p>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">Reveals a code the shopper can copy with one click.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="showCoupon()"
                  (click)="showCoupon.set(!showCoupon()); markDirty()"
                  class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                  [class]="showCoupon() ? 'bg-amber-500' : 'bg-slate-200 dark:bg-neutral-700'"
                >
                  <span
                    class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
                    [class.translate-x-4]="showCoupon()"
                    [class.translate-x-1]="!showCoupon()"
                  ></span>
                </button>
              </div>

              @if (showCoupon()) {
                <div class="space-y-2 border-t border-slate-100 pt-3 dark:border-neutral-800">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Coupon code</span>
                    <div class="inline-flex rounded-md border border-slate-200 p-0.5 dark:border-neutral-700">
                      @for (al of alignOptions; track al.value) {
                        <button
                          type="button"
                          (click)="couponAlign.set(al.value); markDirty()"
                          [attr.aria-label]="'Coupon align ' + al.value"
                          class="flex h-6 w-6 items-center justify-center rounded transition-colors"
                          [class]="couponAlign() === al.value
                            ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'text-slate-500 dark:text-neutral-400'"
                        >
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ al.icon }}</mat-icon>
                        </button>
                      }
                    </div>
                  </div>
                  <input
                    type="text"
                    maxlength="32"
                    [value]="couponCode()"
                    (input)="couponCode.set($any($event.target).value.toUpperCase()); markDirty()"
                    placeholder="SAVE10"
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs uppercase text-slate-900 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                  @if (mkt.offers().length > 0) {
                    <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span class="text-slate-400">Active store offers:</span>
                      @for (off of mkt.offers().slice(0, 4); track off.id) {
                        <button
                          type="button"
                          (click)="couponCode.set(off.code); markDirty()"
                          class="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono font-semibold text-slate-700 hover:border-amber-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                        >
                          {{ off.code }}
                        </button>
                      }
                    </div>
                  }
                  <p class="text-[11px] text-slate-400 dark:text-neutral-500">
                    Must match a code created in Offers & Coupons for automatic checkout discount.
                  </p>
                </div>
              }
            </div>

            <!-- Add a Button -->
            <div class="rounded-xl border border-slate-200 p-4 space-y-3 dark:border-neutral-800">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <p class="text-xs font-bold text-slate-900 dark:text-white">Add a button</p>
                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">Give shoppers something to click — homepage, product, category, or URL.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="showButton()"
                  (click)="showButton.set(!showButton()); markDirty()"
                  class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                  [class]="showButton() ? 'bg-amber-500' : 'bg-slate-200 dark:bg-neutral-700'"
                >
                  <span
                    class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
                    [class.translate-x-4]="showButton()"
                    [class.translate-x-1]="!showButton()"
                  ></span>
                </button>
              </div>

              @if (showButton()) {
                <div class="space-y-3 border-t border-slate-100 pt-3 dark:border-neutral-800">
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between">
                        <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Button text</span>
                        <div class="inline-flex rounded-md border border-slate-200 p-0.5 dark:border-neutral-700">
                          @for (al of alignOptions; track al.value) {
                            <button
                              type="button"
                              (click)="buttonAlign.set(al.value); markDirty()"
                              [attr.aria-label]="'Button align ' + al.value"
                              class="flex h-6 w-6 items-center justify-center rounded transition-colors"
                              [class]="buttonAlign() === al.value
                                ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                                : 'text-slate-500 dark:text-neutral-400'"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ al.icon }}</mat-icon>
                            </button>
                          }
                        </div>
                      </div>
                      <input
                        type="text"
                        maxlength="48"
                        [value]="buttonText()"
                        (input)="buttonText.set($any($event.target).value); markDirty()"
                        placeholder="Shop Now"
                        class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                      />
                    </div>

                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-slate-700 dark:text-neutral-200">Button goes to</span>
                      <select
                        aria-label="Button destination"
                        [value]="buttonTarget().startsWith('http') ? 'custom_url' : buttonTarget()"
                        (change)="buttonTarget.set($any($event.target).value); markDirty()"
                        class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                      >
                        <option value="home">Homepage (/)</option>
                        <option value="catalog">All Products Catalog</option>
                        <option value="deals">Flash Deals / On Sale</option>
                        <option value="checkout">Express Checkout</option>
                        @for (p of admin.products().slice(0, 20); track p.id) {
                          <option [value]="'product:' + p.id">Product: {{ p.name }}</option>
                        }
                        @for (cat of admin.categories().slice(0, 12); track cat.id) {
                          <option [value]="'category:' + cat.id">Category: {{ cat.name }}</option>
                        }
                        @for (lp of mkt.landingPages().slice(0, 10); track lp.id) {
                          <option [value]="'lp:' + lp.slug">Landing Funnel: {{ lp.title }}</option>
                        }
                        <option value="custom_url">Custom URL (https://...)</option>
                      </select>
                    </div>
                  </div>

                  @if (buttonTarget() === 'custom_url' || buttonTarget().startsWith('http')) {
                    <label class="block space-y-1">
                      <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Custom destination URL</span>
                      <input
                        type="url"
                        maxlength="240"
                        [value]="buttonTarget() === 'custom_url' ? '' : buttonTarget()"
                        (input)="buttonTarget.set($any($event.target).value || 'custom_url'); markDirty()"
                        placeholder="https://yourstore.com/promo"
                        class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                      />
                    </label>
                  }

                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-slate-700 dark:text-neutral-200">Button colour</span>
                      <div class="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Button color picker"
                          [value]="effectiveButtonColor()"
                          (input)="buttonColor.set($any($event.target).value); markDirty()"
                          class="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-transparent p-0.5 dark:border-neutral-700"
                        />
                        <input
                          type="text"
                          maxlength="24"
                          [value]="buttonColor()"
                          (input)="buttonColor.set($any($event.target).value); markDirty()"
                          [placeholder]="storeAccentColor()"
                          class="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                        />
                      </div>
                      <p class="text-[11px] text-slate-400">Blank follows your store theme ({{ storeAccentColor() }}).</p>
                    </div>

                    <div class="space-y-1.5">
                      <span class="block text-xs font-semibold text-slate-700 dark:text-neutral-200">Button style</span>
                      <div class="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 text-xs dark:bg-neutral-800">
                        @for (st of ['solid', 'outline', 'text']; track st) {
                          <button
                            type="button"
                            (click)="setButtonStyle(st)"
                            class="rounded-md py-1.5 font-semibold capitalize transition-colors"
                            [class]="buttonStyle() === st
                              ? 'bg-white text-slate-900 shadow-sm dark:bg-neutral-900 dark:text-white'
                              : 'text-slate-600 dark:text-neutral-400'"
                          >
                            {{ st }}
                          </button>
                        }
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>
          </section>

          <!-- Step 4: When and who sees it -->
          <section class="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
            <h2 class="text-sm font-bold text-slate-900 dark:text-white">
              4. {{ i18n.bi('When and who sees it', 'কখন এবং কারা দেখবে') }}
            </h2>

            <div class="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-neutral-800 dark:border-neutral-800">
              <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div class="flex items-center gap-2.5 font-semibold text-slate-800 dark:text-neutral-200">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-amber-500">schedule</mat-icon>
                  <span>Show</span>
                </div>
                <select
                  aria-label="When to show campaign"
                  [value]="showTrigger()"
                  (change)="showTrigger.set($any($event.target).value); markDirty()"
                  class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                >
                  <option value="after_seconds">After a few seconds</option>
                  <option value="immediately">Immediately</option>
                  <option value="exit_intent">On exit intent</option>
                  <option value="scroll">On scroll (40%)</option>
                </select>
              </div>

              <div class="px-4 py-3 text-xs space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 font-semibold text-slate-800 dark:text-neutral-200">
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-emerald-500">public</mat-icon>
                    <span>Where</span>
                  </div>
                  <select
                    aria-label="Which pages show campaign"
                    [value]="wherePages()"
                    (change)="wherePages.set($any($event.target).value); markDirty()"
                    class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  >
                    <option value="all">All pages</option>
                    <option value="home">Homepage only</option>
                    <option value="products">Product pages</option>
                    <option value="custom">Specific URLs</option>
                  </select>
                </div>
                @if (wherePages() === 'custom') {
                  <input
                    type="text"
                    maxlength="120"
                    [value]="customPagePattern()"
                    (input)="customPagePattern.set($any($event.target).value); markDirty()"
                    placeholder="e.g. /catalog or panjabi"
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                }
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div class="flex items-center gap-2.5 font-semibold text-slate-800 dark:text-neutral-200">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-sky-500">group</mat-icon>
                  <span>Who sees it</span>
                </div>
                <select
                  aria-label="Who sees campaign"
                  [value]="whoAudience()"
                  (change)="whoAudience.set($any($event.target).value); markDirty()"
                  class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                >
                  <option value="everyone">Everyone</option>
                  <option value="new_visitors">New visitors</option>
                  <option value="returning">Returning visitors</option>
                  <option value="logged_in">Logged-in customers</option>
                </select>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div class="flex items-center gap-2.5 font-semibold text-slate-800 dark:text-neutral-200">
                  <mat-icon class="!text-[16px] !w-4 !h-4 text-rose-500">repeat</mat-icon>
                  <span>Show again</span>
                </div>
                <select
                  aria-label="Frequency cap"
                  [value]="showAgain()"
                  (change)="showAgain.set($any($event.target).value); markDirty()"
                  class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                >
                  <option value="once_ever">Once, ever</option>
                  <option value="once_per_session">Once per session</option>
                  <option value="once_per_day">Once per day</option>
                  <option value="every_visit">Every visit</option>
                </select>
              </div>
            </div>
          </section>
        </div>

        <!-- RIGHT COLUMN: Sticky Live Preview + More Options -->
        <div class="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
          <!-- Live Preview Card -->
          <section class="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-500">visibility</mat-icon>
                <span>Live preview</span>
              </div>

              <div class="flex items-center gap-2">
                <div class="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-1.5 py-1 text-[11px] dark:border-neutral-700">
                  <button
                    type="button"
                    (click)="adjustZoom(-10)"
                    aria-label="Zoom out"
                    class="px-1 text-slate-500 hover:text-slate-900 dark:text-neutral-400"
                  >
                    −
                  </button>
                  <span class="w-9 text-center font-mono font-semibold tabular-nums text-slate-700 dark:text-neutral-200">
                    {{ previewZoom() }}%
                  </span>
                  <button
                    type="button"
                    (click)="adjustZoom(10)"
                    aria-label="Zoom in"
                    class="px-1 text-slate-500 hover:text-slate-900 dark:text-neutral-400"
                  >
                    +
                  </button>
                </div>

                <div class="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-neutral-700">
                  <button
                    type="button"
                    (click)="previewDevice.set('desktop')"
                    aria-label="Desktop preview"
                    class="flex h-7 w-7 items-center justify-center rounded-md transition-colors"
                    [class]="previewDevice() === 'desktop' ? 'bg-amber-500 text-slate-950' : 'text-slate-500 dark:text-neutral-400'"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">laptop_mac</mat-icon>
                  </button>
                  <button
                    type="button"
                    (click)="previewDevice.set('tablet')"
                    aria-label="Tablet preview"
                    class="flex h-7 w-7 items-center justify-center rounded-md transition-colors"
                    [class]="previewDevice() === 'tablet' ? 'bg-amber-500 text-slate-950' : 'text-slate-500 dark:text-neutral-400'"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">tablet_mac</mat-icon>
                  </button>
                  <button
                    type="button"
                    (click)="previewDevice.set('mobile')"
                    aria-label="Mobile preview"
                    class="flex h-7 w-7 items-center justify-center rounded-md transition-colors"
                    [class]="previewDevice() === 'mobile' ? 'bg-amber-500 text-slate-950' : 'text-slate-500 dark:text-neutral-400'"
                  >
                    <mat-icon class="!text-[15px] !w-4 !h-4">smartphone</mat-icon>
                  </button>
                </div>
              </div>
            </div>

            <!-- Device Frame Bezel -->
            <div class="flex items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50 p-4 min-h-[340px] dark:border-neutral-800 dark:bg-neutral-950/60">
              <div
                class="relative overflow-hidden border-[6px] border-slate-900 bg-white shadow-md transition-all dark:border-neutral-700"
                [class]="deviceFrameClass()"
                [style.transform]="'scale(' + (previewZoom() / 100) + ')'"
              >
                <!-- Simulated Storefront Page Canvas -->
                <div class="flex h-full w-full flex-col justify-between p-3 text-slate-300 select-none bg-white">
                  <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span class="text-[10px] font-bold tracking-tight text-slate-700">{{ storeName() }}</span>
                    <div class="flex gap-2">
                      <span class="h-2 w-8 rounded bg-slate-100"></span>
                      <span class="h-2 w-8 rounded bg-slate-100"></span>
                    </div>
                  </div>
                  <div class="my-auto text-center space-y-1.5">
                    <p class="text-[9px] font-medium text-slate-400">your storefront</p>
                    <div class="mx-auto grid max-w-[180px] grid-cols-3 gap-1.5 opacity-60">
                      <div class="h-8 rounded bg-slate-100"></div>
                      <div class="h-8 rounded bg-slate-100"></div>
                      <div class="h-8 rounded bg-slate-100"></div>
                    </div>
                  </div>
                  <div class="h-2 w-full rounded bg-slate-50"></div>
                </div>

                <!-- Overlay Backdrop when Centred Dialog -->
                @if (format() === 'centred_dialog') {
                  <div class="absolute inset-0 bg-slate-950/55 flex items-center justify-center p-3">
                    <div
                      class="relative w-full overflow-hidden rounded-xl bg-white text-slate-900 shadow-lg"
                      [style.max-width.px]="scaledPreviewPopupWidth()"
                    >
                      <button
                        type="button"
                        aria-label="Preview close button"
                        class="absolute right-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/45 text-white"
                      >
                        <mat-icon class="!text-[12px] !w-3 !h-3">close</mat-icon>
                      </button>

                      @if (imageUrl()) {
                        <div class="w-full overflow-hidden bg-slate-100" [style.aspect-ratio]="aspectRatioCss(bannerShape())">
                          <img [src]="imageUrl()" alt="Preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
                        </div>
                      }

                      <div class="p-3.5 space-y-2">
                        @if (headline().trim()) {
                          <p class="text-xs font-extrabold leading-snug text-slate-950" [style.text-align]="headlineAlign()">
                            {{ headline() }}
                          </p>
                        }
                        @if (message().trim()) {
                          <p class="text-[10.5px] leading-relaxed text-slate-600" [style.text-align]="messageAlign()">
                            {{ message() }}
                          </p>
                        }
                        @if (showCoupon() && couponCode().trim()) {
                          <div class="flex" [class]="justifyClass(couponAlign())">
                            <span class="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-900">
                              <span>{{ couponCode() }}</span>
                              <mat-icon class="!text-[11px] !w-3 !h-3 text-slate-400">content_copy</mat-icon>
                            </span>
                          </div>
                        }
                        @if (showButton()) {
                          <div class="flex pt-0.5" [class]="justifyClass(buttonAlign())">
                            <span
                              class="inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-[10.5px] font-bold"
                              [style.background-color]="buttonStyle() === 'solid' ? effectiveButtonColor() : 'transparent'"
                              [style.color]="buttonStyle() === 'solid' ? '#ffffff' : effectiveButtonColor()"
                              [style.border]="buttonStyle() === 'outline' ? '1.5px solid ' + effectiveButtonColor() : 'none'"
                            >
                              {{ buttonText().trim() || 'Shop Now' }}
                            </span>
                          </div>
                        }
                      </div>
                    </div>
                  </div>
                } @else {
                  <!-- Corner Toast Preview -->
                  <div class="absolute bottom-2.5 right-2.5 left-2.5 flex justify-end pointer-events-none">
                    <div
                      class="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg"
                      [style.max-width.px]="scaledPreviewToastWidth()"
                    >
                      <button
                        type="button"
                        aria-label="Preview close button"
                        class="absolute right-1.5 top-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-black/40 text-white"
                      >
                        <mat-icon class="!text-[10px] !w-2.5 !h-2.5">close</mat-icon>
                      </button>

                      @if (imageUrl()) {
                        <div class="w-full overflow-hidden bg-slate-100" [style.aspect-ratio]="aspectRatioCss(bannerShape())">
                          <img [src]="imageUrl()" alt="Preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
                        </div>
                      }

                      <div class="p-2.5 space-y-1.5">
                        @if (headline().trim()) {
                          <p class="text-[11px] font-extrabold leading-tight text-slate-950 pr-4" [style.text-align]="headlineAlign()">
                            {{ headline() }}
                          </p>
                        }
                        @if (message().trim()) {
                          <p class="text-[9.5px] leading-snug text-slate-600" [style.text-align]="messageAlign()">
                            {{ message() }}
                          </p>
                        }
                        @if (showCoupon() && couponCode().trim()) {
                          <div class="flex" [class]="justifyClass(couponAlign())">
                            <span class="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-900">
                              <span>{{ couponCode() }}</span>
                              <mat-icon class="!text-[10px] !w-2.5 !h-2.5 text-slate-400">content_copy</mat-icon>
                            </span>
                          </div>
                        }
                        @if (showButton()) {
                          <div class="flex pt-0.5" [class]="justifyClass(buttonAlign())">
                            <span
                              class="inline-flex items-center justify-center rounded-md px-2.5 py-1 text-[9.5px] font-bold"
                              [style.background-color]="buttonStyle() === 'solid' ? effectiveButtonColor() : 'transparent'"
                              [style.color]="buttonStyle() === 'solid' ? '#ffffff' : effectiveButtonColor()"
                              [style.border]="buttonStyle() === 'outline' ? '1.5px solid ' + effectiveButtonColor() : 'none'"
                            >
                              {{ buttonText().trim() || 'Shop Now' }}
                            </span>
                          </div>
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          </section>

          <!-- More Options Accordion -->
          <section class="rounded-xl border border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
            <button
              type="button"
              (click)="moreOptionsOpen.set(!moreOptionsOpen())"
              class="flex w-full items-center justify-between px-4 py-3 text-xs font-bold text-amber-600 dark:text-amber-400"
            >
              <span>{{ moreOptionsOpen() ? i18n.bi('Fewer options', 'কম অপশন') : i18n.bi('More options', 'আরও অপশন') }}</span>
              <mat-icon class="!text-[18px] !w-4.5 !h-4.5 transition-transform" [class.rotate-180]="moreOptionsOpen()">
                expand_more
              </mat-icon>
            </button>

            @if (moreOptionsOpen()) {
              <div class="grid grid-cols-1 gap-3 border-t border-slate-100 p-4 sm:grid-cols-2 dark:border-neutral-800">
                <label class="block space-y-1">
                  <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Wait (seconds)</span>
                  <input
                    type="number"
                    min="0"
                    max="300"
                    [value]="waitSeconds()"
                    (input)="waitSeconds.set(+$any($event.target).value || 0); markDirty()"
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                </label>

                <label class="block space-y-1">
                  <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Stay away after a close (days)</span>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    [value]="stayAwayAfterCloseDays()"
                    (input)="stayAwayAfterCloseDays.set(+$any($event.target).value || 0); markDirty()"
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                  <span class="block text-[10.5px] text-slate-400">Closing it is an answer. 0 keeps the rule above in charge.</span>
                </label>

                <label class="block space-y-1">
                  <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Starts</span>
                  <input
                    type="datetime-local"
                    [value]="startsAt()"
                    (input)="startsAt.set($any($event.target).value); markDirty()"
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                </label>

                <label class="block space-y-1">
                  <span class="text-xs font-semibold text-slate-700 dark:text-neutral-200">Ends</span>
                  <input
                    type="datetime-local"
                    [value]="endsAt()"
                    (input)="endsAt.set($any($event.target).value); markDirty()"
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                </label>
              </div>
            }
          </section>
        </div>
      </div>
    </div>
  `,
})
export class AdminCampaignBuilderPage {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly saas = inject(SaasStoreService);
  readonly admin = inject(TenantAdminService);
  readonly mkt = inject(TenantMarketingService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);

  private readonly routeId = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('campaignId'))),
    { initialValue: null },
  );

  readonly editingId = computed(() => {
    const id = this.routeId();
    return id && id !== 'new' ? id : null;
  });

  readonly bannerShapes: { value: CampaignBannerShape; label: string }[] = [
    { value: '16:9', label: 'Wide 16:9' },
    { value: '2:1', label: 'Banner 2:1' },
    { value: '3:2', label: 'Photo 3:2' },
    { value: '4:3', label: 'Standard 4:3' },
    { value: '1:1', label: 'Square 1:1' },
    { value: '4:5', label: 'Portrait 4:5' },
  ];

  readonly alignOptions: { value: CampaignTextAlign; icon: string }[] = [
    { value: 'left', icon: 'format_align_left' },
    { value: 'center', icon: 'format_align_center' },
    { value: 'right', icon: 'format_align_right' },
  ];

  // Form Signals
  readonly name = signal('');
  readonly status = signal<CampaignStatus>('draft');
  readonly format = signal<CampaignFormat>('corner_toast');
  readonly bannerShape = signal<CampaignBannerShape>('3:2');
  readonly imageUrl = signal('');
  readonly headline = signal('Eid Offer is Live!');
  readonly headlineAlign = signal<CampaignTextAlign>('left');
  readonly message = signal('Celebrate Eid with up to 30% OFF on all products.');
  readonly messageAlign = signal<CampaignTextAlign>('left');
  readonly textAlign = signal<CampaignTextAlign>('left');
  readonly widthPx = signal(360);
  readonly showCoupon = signal(false);
  readonly couponCode = signal('SAVE10');
  readonly couponAlign = signal<CampaignTextAlign>('left');
  readonly showButton = signal(true);
  readonly buttonText = signal('Shop Now');
  readonly buttonTarget = signal('home');
  readonly buttonColor = signal('');
  readonly buttonStyle = signal<CampaignButtonStyle>('solid');
  readonly buttonAlign = signal<CampaignTextAlign>('left');

  readonly showTrigger = signal<CampaignShowTrigger>('after_seconds');
  readonly waitSeconds = signal(2);
  readonly wherePages = signal<CampaignWherePages>('all');
  readonly customPagePattern = signal('');
  readonly whoAudience = signal<CampaignWhoAudience>('everyone');
  readonly showAgain = signal<CampaignShowAgain>('once_ever');
  readonly stayAwayAfterCloseDays = signal(0);
  readonly startsAt = signal('');
  readonly endsAt = signal('');

  // Builder UI State
  readonly isDirty = signal(false);
  readonly saving = signal(false);
  readonly createMenuOpen = signal(false);
  readonly moreOptionsOpen = signal(false);
  readonly previewDevice = signal<PreviewDevice>('desktop');
  readonly previewZoom = signal(100);
  private hydratedId: string | null = null;

  readonly storeName = computed(() => this.saas.activeTenant()?.name || 'Your Store');
  readonly storeAccentColor = computed(() => this.saas.activeTenant()?.themeConfig?.accentColor || '#2A6DFF');
  readonly effectiveButtonColor = computed(() => this.buttonColor().trim() || this.storeAccentColor());
  readonly currentStatusLabel = computed(() => this.status());

  readonly deviceFrameClass = computed(() => {
    switch (this.previewDevice()) {
      case 'mobile':
        return 'h-[310px] w-[170px] rounded-[24px]';
      case 'tablet':
        return 'h-[300px] w-[230px] rounded-[18px]';
      default:
        return 'h-[260px] w-full max-w-[400px] rounded-xl';
    }
  });

  readonly scaledPreviewPopupWidth = computed(() => {
    const raw = this.widthPx();
    const ratio = this.previewDevice() === 'mobile' ? 0.42 : this.previewDevice() === 'tablet' ? 0.48 : 0.56;
    return Math.round(raw * ratio);
  });

  readonly scaledPreviewToastWidth = computed(() => {
    const raw = this.widthPx();
    const ratio = this.previewDevice() === 'mobile' ? 0.42 : this.previewDevice() === 'tablet' ? 0.48 : 0.54;
    return Math.round(raw * ratio);
  });

  constructor() {
    effect(() => {
      const id = this.editingId();
      const list = this.mkt.campaigns();
      if (!id || this.hydratedId === id) return;
      const found = list.find((c) => c.id === id);
      if (found) {
        this.hydrateFromCampaign(found);
        this.hydratedId = id;
      }
    });
  }

  private hydrateFromCampaign(c: VisitorCampaign): void {
    this.name.set(c.name);
    this.status.set(c.status);
    this.format.set(c.format);
    this.bannerShape.set(c.content.bannerShape);
    this.imageUrl.set(c.content.imageUrl ?? '');
    this.headline.set(c.content.headline);
    this.headlineAlign.set(c.content.headlineAlign);
    this.message.set(c.content.message);
    this.messageAlign.set(c.content.messageAlign);
    this.textAlign.set(c.content.textAlign);
    this.widthPx.set(c.content.widthPx);
    this.showCoupon.set(c.content.showCoupon);
    this.couponCode.set(c.content.couponCode ?? '');
    this.couponAlign.set(c.content.couponAlign);
    this.showButton.set(c.content.showButton);
    this.buttonText.set(c.content.buttonText ?? 'Shop Now');
    this.buttonTarget.set(c.content.buttonTarget ?? 'home');
    this.buttonColor.set(c.content.buttonColor ?? '');
    this.buttonStyle.set(c.content.buttonStyle);
    this.buttonAlign.set(c.content.buttonAlign);

    this.showTrigger.set(c.targeting.showTrigger);
    this.waitSeconds.set(c.targeting.waitSeconds);
    this.wherePages.set(c.targeting.wherePages);
    this.customPagePattern.set(c.targeting.customPagePattern ?? '');
    this.whoAudience.set(c.targeting.whoAudience);
    this.showAgain.set(c.targeting.showAgain);
    this.stayAwayAfterCloseDays.set(c.targeting.stayAwayAfterCloseDays);
    this.startsAt.set(c.targeting.startsAt ?? '');
    this.endsAt.set(c.targeting.endsAt ?? '');
    this.isDirty.set(false);
  }

  markDirty(): void {
    this.isDirty.set(true);
  }

  setFormat(next: CampaignFormat): void {
    this.format.set(next);
    if (next === 'centred_dialog' && this.widthPx() === 360) {
      this.widthPx.set(440);
    } else if (next === 'corner_toast' && this.widthPx() > 460) {
      this.widthPx.set(360);
    }
    this.markDirty();
  }

  applyGlobalTextAlign(al: CampaignTextAlign): void {
    this.textAlign.set(al);
    this.headlineAlign.set(al);
    this.messageAlign.set(al);
    this.couponAlign.set(al);
    this.buttonAlign.set(al);
    this.markDirty();
  }

  setButtonStyle(raw: string): void {
    if (raw === 'solid' || raw === 'outline' || raw === 'text') {
      this.buttonStyle.set(raw);
      this.markDirty();
    }
  }

  adjustZoom(delta: number): void {
    this.previewZoom.update((z) => Math.min(120, Math.max(70, z + delta)));
  }

  aspectRatioCss(shape: CampaignBannerShape): string {
    return shape.replace(':', ' / ');
  }

  justifyClass(al: CampaignTextAlign): string {
    if (al === 'center') return 'justify-center';
    if (al === 'right') return 'justify-end';
    return 'justify-start';
  }

  onImageUpload(event: Event): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 840;
        const scale = Math.min(maxW / img.width, 1);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/webp', 0.8);
        if (compressed.length > 190000) {
          this.toast.show('Image too large', 'Please pick a smaller image under 150KB.', 'warning');
          return;
        }
        this.imageUrl.set(compressed);
        this.markDirty();
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  async saveWithStatus(targetStatus: CampaignStatus): Promise<void> {
    if (this.saving()) return;
    if (!this.name().trim()) {
      this.toast.show('Campaign name required', 'Please enter an internal campaign name first.', 'warning');
      return;
    }

    this.saving.set(true);
    try {
      const saved = await this.mkt.saveCampaign({
        id: this.editingId() ?? undefined,
        name: this.name(),
        status: targetStatus,
        format: this.format(),
        content: {
          bannerShape: this.bannerShape(),
          imageUrl: this.imageUrl(),
          headline: this.headline(),
          headlineAlign: this.headlineAlign(),
          message: this.message(),
          messageAlign: this.messageAlign(),
          textAlign: this.textAlign(),
          widthPx: this.widthPx(),
          showCoupon: this.showCoupon(),
          couponCode: this.couponCode(),
          couponAlign: this.couponAlign(),
          showButton: this.showButton(),
          buttonText: this.buttonText(),
          buttonTarget: this.buttonTarget() === 'custom_url' ? 'home' : this.buttonTarget(),
          buttonColor: this.buttonColor(),
          buttonStyle: this.buttonStyle(),
          buttonAlign: this.buttonAlign(),
        },
        targeting: {
          showTrigger: this.showTrigger(),
          waitSeconds: this.waitSeconds(),
          wherePages: this.wherePages(),
          customPagePattern: this.customPagePattern(),
          whoAudience: this.whoAudience(),
          showAgain: this.showAgain(),
          stayAwayAfterCloseDays: this.stayAwayAfterCloseDays(),
          startsAt: this.startsAt(),
          endsAt: this.endsAt(),
        },
      });
      this.status.set(saved.status);
      this.isDirty.set(false);
      this.toast.show(
        targetStatus === 'draft' ? 'Draft saved' : 'Campaign saved',
        saved.name,
        'success',
      );
      await this.router.navigateByUrl('/admin/campaigns');
    } catch (err) {
      this.toast.show('Save failed', err instanceof Error ? err.message : 'Unable to save campaign', 'warning');
    } finally {
      this.saving.set(false);
    }
  }
}
