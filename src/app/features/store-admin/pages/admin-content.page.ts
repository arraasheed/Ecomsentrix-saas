import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ProductReview, StoreBlogPost, StoreMediaAsset, sanitizeId } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantContentService } from '../services/tenant-content.service';

const STARTER_ASSETS: { title: string; url: string; folder: StoreMediaAsset['folder'] }[] = [
  { title: 'Dhaka Editorial Lookbook Hero', url: '/src/assets/images/hero_ecommerce_bd_1795042505868.jpg', folder: 'BANNERS' },
  { title: 'Midnight Navy Cotton Panjabi', url: '/src/assets/images/product_panjabi_navy_1795042507249.jpg', folder: 'PRODUCTS' },
  { title: 'Full-Grain Crossbody Messenger', url: '/src/assets/images/product_leather_bag_1795042507765.jpg', folder: 'PRODUCTS' },
  { title: 'Brushed Steel Chronograph Watch', url: '/src/assets/images/product_watch_chronograph_1795042506793.jpg', folder: 'PRODUCTS' },
];

@Component({
  selector: 'app-admin-content-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header & Tab Bar -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-zinc-950">
            {{ i18n.bi('Content, Blogs, Media & Policy Pages', 'ব্লগ, মিডিয়া গ্যালারি ও পলিসি পেজ') }}
          </h1>
          <p class="text-xs text-zinc-500">
            {{ i18n.bi('Publish store articles, manage reusable media assets, and customize About / Return / Terms pages.', 'স্টোরের ব্লগ, ছবির গ্যালারি এবং অ্যাবাউট, রিটার্ন ও শর্তাবলী পেজ ম্যানেজ করুন।') }}
          </p>
        </div>

        <div class="inline-flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1">
          <a
            routerLink="/admin/content/blogs"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="activeTab() === 'blogs' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Blogs', 'ব্লগ') }} ({{ content.blogs().length }})
          </a>
          <a
            routerLink="/admin/content/media"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="activeTab() === 'media' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Media Gallery', 'মিডিয়া গ্যালারি') }} ({{ content.mediaAssets().length }})
          </a>
          <a
            routerLink="/admin/content/pages"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="activeTab() === 'pages' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Policy Pages', 'পলিসি পেজ') }}
          </a>
          <a
            routerLink="/admin/content/reviews"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="activeTab() === 'reviews' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Reviews', 'রিভিউ') }} ({{ content.reviews().length }})
          </a>
        </div>
      </div>

      <!-- TAB 1: BLOGS & ARTICLES -->
      @if (activeTab() === 'blogs') {
        <div class="grid gap-6 lg:grid-cols-12">
          <!-- Blog Form -->
          <form [formGroup]="blogForm" (ngSubmit)="submitBlog()" class="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-5 space-y-3.5 text-xs">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-zinc-950">
                {{ editingBlogId() ? i18n.bi('Edit Blog Post', 'ব্লগ আপডেট করুন') : i18n.bi('Write New Article', 'নতুন ব্লগ লিখুন') }}
              </h2>
              @if (editingBlogId()) {
                <button type="button" (click)="resetBlogForm()" class="text-xs font-medium text-zinc-600 hover:text-zinc-950 underline">
                  {{ i18n.bi('Cancel Edit', 'বাতিল') }}
                </button>
              }
            </div>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Article Title', 'ব্লগের শিরোনাম') }}</span>
              <input
                formControlName="title"
                (input)="syncBlogSlugIfNew()"
                [placeholder]="i18n.bi('e.g. How to Care for Pure Cotton Panjabi', 'যেমন: সুতি পাঞ্জাবির যত্ন নেওয়ার সহজ উপায়')"
                class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2"
              />
            </label>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('URL Slug', 'লিংক স্লাগ') }}</span>
                <input formControlName="slug" placeholder="cotton-panjabi-care" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Category', 'ক্যাটাগরি') }}</span>
                <input formControlName="category" placeholder="Style Guide" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
            </div>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Cover Image URL', 'কভার ছবির লিংক') }}</span>
              <input formControlName="coverImageUrl" placeholder="/src/assets/images/..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>

            @if (content.mediaAssets().length > 0) {
              <div class="space-y-1">
                <span class="text-[11px] text-zinc-500">{{ i18n.bi('Pick from Media Gallery:', 'গ্যালারি থেকে বাছুন:') }}</span>
                <div class="flex flex-wrap gap-1.5">
                  @for (m of content.mediaAssets().slice(0, 5); track m.id) {
                    <button
                      type="button"
                      (click)="blogForm.patchValue({ coverImageUrl: m.url })"
                      class="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-700 hover:bg-zinc-100"
                    >
                      {{ m.title }}
                    </button>
                  }
                </div>
              </div>
            }

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Short Excerpt', 'সংক্ষিপ্ত সারমর্ম') }}</span>
              <input formControlName="excerpt" [placeholder]="i18n.bi('1-2 sentence summary shown on blog cards...', 'কার্ডে প্রদর্শনের জন্য সংক্ষিপ্ত বিবরণ...')" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>

            <label class="block font-medium text-zinc-700">
              <span>{{ i18n.bi('Full Article Content', 'বিস্তারিত লেখা') }}</span>
              <textarea formControlName="content" rows="6" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 leading-relaxed"></textarea>
            </label>

            <div class="flex items-center justify-between gap-3 pt-1">
              <label class="inline-flex items-center gap-2 font-medium text-zinc-700">
                <span>{{ i18n.bi('Status', 'স্ট্যাটাস') }}</span>
                <select formControlName="status" class="rounded-lg border border-zinc-200 px-2.5 py-1.5">
                  <option value="PUBLISHED">{{ i18n.bi('Published', 'প্রকাশিত') }}</option>
                  <option value="DRAFT">{{ i18n.bi('Draft', 'ড্রাফট') }}</option>
                </select>
              </label>

              <button
                type="submit"
                [disabled]="saving()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">publish</mat-icon>
                <span>{{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Article', 'ব্লগ সেভ করুন') }}</span>
              </button>
            </div>
          </form>

          <!-- Blog List -->
          <div class="lg:col-span-7 space-y-3">
            @if (content.blogs().length === 0) {
              <div class="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-xs text-zinc-500">
                <mat-icon class="!text-[32px] text-zinc-300">article</mat-icon>
                <p class="mt-2 font-medium text-zinc-800">{{ i18n.bi('No blog articles yet', 'এখনও কোনো ব্লগ পোস্ট নেই') }}</p>
                <p class="mt-1">{{ i18n.bi('Publish helpful buying guides or brand stories to boost organic SEO traffic.', 'ক্রেতাদের জন্য গাইড বা ব্র্যান্ড স্টোরি লিখে প্রকাশ করুন।') }}</p>
              </div>
            } @else {
              @for (post of content.blogs(); track post.id) {
                <div class="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div class="flex items-start gap-3 min-w-0">
                    <img
                      [src]="post.coverImageUrl || '/src/assets/images/hero_ecommerce_bd_1795042505868.jpg'"
                      [alt]="post.title"
                      referrerpolicy="no-referrer"
                      class="h-14 w-20 rounded-lg border border-zinc-200 object-cover shrink-0"
                    />
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                        <span [class]="post.status === 'PUBLISHED' ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'">
                          {{ post.status }}
                        </span>
                        <span>·</span>
                        <span>{{ post.category || 'Journal' }}</span>
                        <span>·</span>
                        <span class="font-mono">/blog/{{ post.slug }}</span>
                      </div>
                      <h3 class="mt-1 text-sm font-semibold text-zinc-950 truncate">{{ post.title }}</h3>
                      <p class="mt-0.5 text-zinc-500 line-clamp-1">{{ post.excerpt || post.content }}</p>
                    </div>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    @if (saas.activeTenant(); as t) {
                      <a
                        [routerLink]="['/store', t.slug, 'blog', post.slug]"
                        class="rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {{ i18n.bi('View', 'দেখুন') }}
                      </a>
                    }
                    <button
                      type="button"
                      (click)="editBlog(post)"
                      class="rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-800 hover:bg-zinc-100"
                    >
                      {{ i18n.bi('Edit', 'এডিট') }}
                    </button>
                    <button
                      type="button"
                      (click)="content.toggleBlogStatus(post)"
                      class="rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-100"
                    >
                      {{ post.status === 'PUBLISHED' ? i18n.bi('Unpublish', 'ড্রাফট করুন') : i18n.bi('Publish', 'প্রকাশ করুন') }}
                    </button>
                    <button
                      type="button"
                      (click)="content.deleteBlog(post)"
                      class="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      [attr.aria-label]="i18n.bi('Delete blog', 'মুছুন')"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">delete_outline</mat-icon>
                    </button>
                  </div>
                </div>
              }
            }
          </div>
        </div>
      }

      <!-- TAB 2: MEDIA GALLERY -->
      @if (activeTab() === 'media') {
        <div class="space-y-5">
          <div class="grid gap-6 lg:grid-cols-12">
            <!-- Add Media Asset Form -->
            <form [formGroup]="mediaForm" (ngSubmit)="submitMedia()" class="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-5 space-y-3.5 text-xs">
              <h2 class="text-sm font-bold text-zinc-950">{{ i18n.bi('Add Image to Store Gallery', 'গ্যালারিতে ছবি যোগ করুন') }}</h2>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Asset Title', 'ছবির নাম') }}</span>
                <input formControlName="title" placeholder="Eid Collection Banner" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Image URL (HTTPS or /src/assets/...)', 'ছবির URL') }}</span>
                <input formControlName="url" placeholder="https://... or /src/assets/images/..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>

              <label class="block font-medium text-zinc-700">
                <span>{{ i18n.bi('Folder', 'ফোল্ডার') }}</span>
                <select formControlName="folder" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="PRODUCTS">Products</option>
                  <option value="BANNERS">Banners & Heroes</option>
                  <option value="BLOG">Blog Covers</option>
                  <option value="GENERAL">General</option>
                </select>
              </label>

              <div class="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  [disabled]="saving()"
                  class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">add_photo_alternate</mat-icon>
                  <span>{{ i18n.bi('Save to Gallery', 'গ্যালারিতে সংরক্ষণ') }}</span>
                </button>
                <button
                  type="button"
                  (click)="seedStarterMedia()"
                  [disabled]="saving()"
                  class="rounded-lg border border-zinc-200 bg-white px-3 py-2 font-medium text-zinc-800 hover:bg-zinc-100"
                >
                  {{ i18n.bi('Import Studio Presets', 'স্টুডিও ছবি যোগ করুন') }}
                </button>
              </div>
            </form>

            <!-- Gallery Grid -->
            <div class="lg:col-span-7 space-y-4">
              <div class="flex flex-wrap items-center gap-1.5">
                @for (f of mediaFolders; track f) {
                  <button
                    type="button"
                    (click)="selectedFolder.set(f)"
                    class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                    [class]="selectedFolder() === f ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'"
                  >
                    {{ f }}
                  </button>
                }
              </div>

              @if (filteredMedia().length === 0) {
                <div class="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-xs text-zinc-500">
                  <mat-icon class="!text-[32px] text-zinc-300">perm_media</mat-icon>
                  <p class="mt-2 font-medium text-zinc-800">{{ i18n.bi('No media assets in this folder', 'এই ফোল্ডারে কোনো ছবি নেই') }}</p>
                  <p class="mt-1">{{ i18n.bi('Add an image URL or import studio presets to reuse across products and blogs.', 'পণ্য ও ব্লগে ব্যবহারের জন্য ছবি যোগ করুন।') }}</p>
                </div>
              } @else {
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  @for (asset of filteredMedia(); track asset.id) {
                    <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden flex flex-col justify-between text-xs">
                      <div class="aspect-4/3 bg-zinc-100 overflow-hidden">
                        <img
                          [src]="asset.url"
                          [alt]="asset.title"
                          referrerpolicy="no-referrer"
                          class="h-full w-full object-cover"
                        />
                      </div>
                      <div class="p-3 space-y-2">
                        <div>
                          <p class="font-semibold text-zinc-950 truncate">{{ asset.title }}</p>
                          <p class="text-[11px] text-zinc-500">{{ asset.folder }}</p>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            (click)="copyMediaUrl(asset.url)"
                            class="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                            <span>{{ i18n.bi('Copy URL', 'লিংক কপি') }}</span>
                          </button>
                          <button
                            type="button"
                            (click)="content.deleteMediaAsset(asset)"
                            class="rounded-md p-1 text-red-600 hover:bg-red-50"
                            [attr.aria-label]="i18n.bi('Delete asset', 'মুছুন')"
                          >
                            <mat-icon class="!text-[16px] !w-4 !h-4">delete_outline</mat-icon>
                          </button>
                        </div>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- TAB 3: POLICY PAGES (/about, /return-policy, /terms, /privacy-policy) -->
      @if (activeTab() === 'pages') {
        <form [formGroup]="policyForm" (ngSubmit)="savePolicies()" class="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 space-y-5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
            <div>
              <h2 class="text-sm font-bold text-zinc-950">{{ i18n.bi('Storefront Trust & Policy Pages', 'স্টোরফ্রন্ট অ্যাবাউট ও পলিসি পেজ') }}</h2>
              <p class="text-[11px] text-zinc-500">
                {{ i18n.bi('Linked automatically in your storefront footer (/about, /return-policy, /terms, /privacy-policy).', 'আপনার স্টোরফ্রন্ট ফুটারে স্বয়ংক্রিয়ভাবে এই পেজগুলোর লিংক যুক্ত থাকবে।') }}
              </p>
            </div>
            <button
              type="button"
              (click)="fillStarterPolicies()"
              class="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-medium text-zinc-800 hover:bg-zinc-100"
            >
              {{ i18n.bi('Load BD Commerce Templates', 'স্টার্টার পলিসি লোড করুন') }}
            </button>
          </div>

          <div class="grid gap-5 lg:grid-cols-2">
            <label class="block font-medium text-zinc-700 space-y-1.5">
              <div class="flex items-center justify-between">
                <span>{{ i18n.bi('About Us (/about)', 'আমাদের সম্পর্কে (/about)') }}</span>
                @if (saas.activeTenant(); as t) {
                  <a [routerLink]="['/store', t.slug, 'about']" class="text-[11px] text-zinc-500 underline hover:text-zinc-900">
                    {{ i18n.bi('Preview →', 'প্রিভিউ →') }}
                  </a>
                }
              </div>
              <textarea formControlName="aboutUs" rows="6" class="w-full rounded-lg border border-zinc-200 px-3 py-2 leading-relaxed"></textarea>
            </label>

            <label class="block font-medium text-zinc-700 space-y-1.5">
              <div class="flex items-center justify-between">
                <span>{{ i18n.bi('Return & Refund Policy (/return-policy)', 'রিটার্ন ও রিফান্ড পলিসি (/return-policy)') }}</span>
                @if (saas.activeTenant(); as t) {
                  <a [routerLink]="['/store', t.slug, 'return-policy']" class="text-[11px] text-zinc-500 underline hover:text-zinc-900">
                    {{ i18n.bi('Preview →', 'প্রিভিউ →') }}
                  </a>
                }
              </div>
              <textarea formControlName="returnPolicy" rows="6" class="w-full rounded-lg border border-zinc-200 px-3 py-2 leading-relaxed"></textarea>
            </label>

            <label class="block font-medium text-zinc-700 space-y-1.5">
              <div class="flex items-center justify-between">
                <span>{{ i18n.bi('Terms & Conditions (/terms)', 'শর্তাবলী (/terms)') }}</span>
                @if (saas.activeTenant(); as t) {
                  <a [routerLink]="['/store', t.slug, 'terms']" class="text-[11px] text-zinc-500 underline hover:text-zinc-900">
                    {{ i18n.bi('Preview →', 'প্রিভিউ →') }}
                  </a>
                }
              </div>
              <textarea formControlName="termsConditions" rows="6" class="w-full rounded-lg border border-zinc-200 px-3 py-2 leading-relaxed"></textarea>
            </label>

            <label class="block font-medium text-zinc-700 space-y-1.5">
              <div class="flex items-center justify-between">
                <span>{{ i18n.bi('Privacy Policy (/privacy-policy)', 'প্রাইভেসি পলিসি (/privacy-policy)') }}</span>
                @if (saas.activeTenant(); as t) {
                  <a [routerLink]="['/store', t.slug, 'privacy-policy']" class="text-[11px] text-zinc-500 underline hover:text-zinc-900">
                    {{ i18n.bi('Preview →', 'প্রিভিউ →') }}
                  </a>
                }
              </div>
              <textarea formControlName="privacyPolicy" rows="6" class="w-full rounded-lg border border-zinc-200 px-3 py-2 leading-relaxed"></textarea>
            </label>
          </div>

          <div class="flex justify-end">
            <button
              type="submit"
              [disabled]="saving()"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-5 py-2.5 font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
              <span>{{ saving() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save All Policy Pages', 'সকল পলিসি পেজ সেভ করুন') }}</span>
            </button>
          </div>
        </form>
      }

      <!-- TAB 4: CUSTOMER PRODUCT REVIEWS & RATINGS MODERATION -->
      @if (activeTab() === 'reviews') {
        <div class="space-y-5 text-xs">
          <!-- Review Moderation KPIs -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div class="rounded-xl border border-zinc-200 bg-white p-4">
              <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Pending Queue', 'অপেক্ষমাণ রিভিউ') }}</p>
              <p class="mt-1 font-mono text-2xl font-bold text-amber-600 tabular-nums">{{ pendingReviewsCount() }}</p>
            </div>
            <div class="rounded-xl border border-zinc-200 bg-white p-4">
              <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Approved Live', 'অনুমোদিত রিভিউ') }}</p>
              <p class="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{{ approvedReviewsCount() }}</p>
            </div>
            <div class="rounded-xl border border-zinc-200 bg-white p-4">
              <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Rejected', 'বাতিলকৃত') }}</p>
              <p class="mt-1 font-mono text-2xl font-bold text-zinc-700 tabular-nums">{{ rejectedReviewsCount() }}</p>
            </div>
            <div class="rounded-xl border border-zinc-200 bg-white p-4">
              <p class="text-[11px] font-medium text-zinc-500">{{ i18n.bi('Store Avg Rating', 'গড় রেটিং') }}</p>
              <p class="mt-1 font-mono text-2xl font-bold text-zinc-950 tabular-nums">{{ avgStoreRating() }} / 5</p>
            </div>
          </div>

          <!-- Status Filter Bar -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-1.5">
              @for (st of reviewFilters; track st) {
                <button
                  type="button"
                  (click)="reviewFilter.set(st)"
                  class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                  [class]="reviewFilter() === st ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'"
                >
                  {{ st }}
                </button>
              }
            </div>
            <p class="text-[11px] text-zinc-500">
              {{ i18n.bi('Approved reviews appear live on storefront product cards & quick-view modals without customer PII.', 'অনুমোদিত রিভিউগুলো স্টোরফ্রন্ট প্রোডাক্ট কার্ড ও কুইক-ভিউতে স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।') }}
            </p>
          </div>

          <!-- Reviews Queue List -->
          @if (filteredReviews().length === 0) {
            <div class="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-zinc-500">
              <mat-icon class="!text-[32px] text-zinc-300">reviews</mat-icon>
              <p class="mt-2 font-medium text-zinc-800">{{ i18n.bi('No customer reviews in this filter', 'এই ফিল্টারে কোনো রিভিউ নেই') }}</p>
              <p class="mt-1">{{ i18n.bi('Shoppers can submit star ratings & feedback from any product quick-view modal on your storefront.', 'ক্রেতারা স্টোরফ্রন্টের যেকোনো পণ্যের কুইক-ভিউ থেকে রিভিউ জমা দিতে পারবেন।') }}</p>
            </div>
          } @else {
            <div class="space-y-3">
              @for (rev of filteredReviews(); track rev.id) {
                <div class="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-3">
                  <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="space-y-1 min-w-0">
                      <div class="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          class="font-mono font-semibold"
                          [class]="rev.status === 'APPROVED' ? 'text-emerald-700' : rev.status === 'REJECTED' ? 'text-red-600' : 'text-amber-700'"
                        >
                          {{ rev.status }}
                        </span>
                        <span class="text-zinc-300">·</span>
                        <span class="font-semibold text-zinc-950">{{ rev.productName || rev.productId }}</span>
                        <span class="text-zinc-300">·</span>
                        <span class="font-mono font-semibold text-amber-600 tabular-nums">{{ formatStars(rev.rating) }} ({{ rev.rating }}/5)</span>
                      </div>
                      <p class="text-sm font-semibold text-zinc-950">
                        {{ rev.reviewerName }}
                        @if (rev.reviewerCity) {
                          <span class="text-xs font-normal text-zinc-500">· {{ rev.reviewerCity }}</span>
                        }
                      </p>
                      <p class="text-xs text-zinc-700 leading-relaxed">{{ rev.comment }}</p>
                    </div>

                    <div class="flex items-center gap-2 shrink-0">
                      @if (rev.status !== 'APPROVED') {
                        <button
                          type="button"
                          (click)="applyReviewModeration(rev, 'APPROVED')"
                          class="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                        >
                          {{ i18n.bi('Approve', 'অনুমোদন') }}
                        </button>
                      }
                      @if (rev.status !== 'REJECTED') {
                        <button
                          type="button"
                          (click)="applyReviewModeration(rev, 'REJECTED')"
                          class="rounded-lg border border-zinc-200 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap"
                        >
                          {{ i18n.bi('Reject', 'বাতিল') }}
                        </button>
                      }
                      <button
                        type="button"
                        (click)="content.deleteReview(rev)"
                        class="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        [attr.aria-label]="i18n.bi('Delete review', 'মুছুন')"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">delete_outline</mat-icon>
                      </button>
                    </div>
                  </div>

                  <!-- Merchant Reply Box -->
                  <div class="flex flex-col sm:flex-row gap-2 border-t border-zinc-100 pt-3">
                    <input
                      type="text"
                      [value]="replyDraft(rev)"
                      (input)="setReplyDraft(rev.id, $any($event.target).value)"
                      [placeholder]="i18n.bi('Write an optional store reply shown publicly below this review...', 'ক্রেতার রিভিউর নিচে আপনার উত্তর লিখুন (ঐচ্ছিক)...')"
                      class="flex-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900"
                    />
                    <button
                      type="button"
                      (click)="applyReviewModeration(rev, rev.status)"
                      class="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap"
                    >
                      {{ i18n.bi('Save Reply', 'উত্তর সেভ করুন') }}
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class AdminContentPage {
  private readonly fbBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly saas = inject(SaasStoreService);
  readonly content = inject(TenantContentService);
  readonly i18n = inject(AdminI18nService);

  private readonly routeTab = toSignal(
    this.route.data.pipe(map((d) => (d['tab'] as 'blogs' | 'media' | 'pages' | 'reviews') || 'blogs')),
    { initialValue: 'blogs' as 'blogs' | 'media' | 'pages' | 'reviews' },
  );

  readonly activeTab = computed(() => this.routeTab());
  readonly saving = signal(false);
  readonly editingBlogId = signal<string | null>(null);
  readonly selectedFolder = signal<'ALL' | StoreMediaAsset['folder']>('ALL');
  readonly mediaFolders: ('ALL' | StoreMediaAsset['folder'])[] = ['ALL', 'PRODUCTS', 'BANNERS', 'BLOG', 'GENERAL'];
  readonly reviewFilter = signal<'ALL' | ProductReview['status']>('ALL');
  readonly reviewFilters: ('ALL' | ProductReview['status'])[] = ['ALL', 'PENDING', 'APPROVED', 'REJECTED'];
  readonly replyDrafts = signal<Record<string, string>>({});

  readonly pendingReviewsCount = computed(() => this.content.reviews().filter((r) => r.status === 'PENDING').length);
  readonly approvedReviewsCount = computed(() => this.content.reviews().filter((r) => r.status === 'APPROVED').length);
  readonly rejectedReviewsCount = computed(() => this.content.reviews().filter((r) => r.status === 'REJECTED').length);
  readonly avgStoreRating = computed(() => {
    const approved = this.content.reviews().filter((r) => r.status === 'APPROVED');
    if (approved.length === 0) return '—';
    const avg = approved.reduce((sum, r) => sum + Number(r.rating || 5), 0) / approved.length;
    return avg.toFixed(1);
  });
  readonly filteredReviews = computed(() => {
    const f = this.reviewFilter();
    const list = this.content.reviews();
    return f === 'ALL' ? list : list.filter((r) => r.status === f);
  });

  readonly filteredMedia = computed(() => {
    const f = this.selectedFolder();
    const list = this.content.mediaAssets();
    return f === 'ALL' ? list : list.filter((m) => m.folder === f);
  });

  readonly blogForm = this.fbBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    slug: ['', [Validators.required, Validators.minLength(2)]],
    category: ['Style & Guide'],
    coverImageUrl: ['/src/assets/images/hero_ecommerce_bd_1795042505868.jpg'],
    excerpt: [''],
    content: ['', [Validators.required, Validators.minLength(5)]],
    status: ['PUBLISHED' as 'PUBLISHED' | 'DRAFT'],
  });

  readonly mediaForm = this.fbBuilder.nonNullable.group({
    title: ['', [Validators.required]],
    url: ['', [Validators.required]],
    folder: ['PRODUCTS' as StoreMediaAsset['folder']],
  });

  readonly policyForm = this.fbBuilder.nonNullable.group({
    aboutUs: [''],
    returnPolicy: [''],
    termsConditions: [''],
    privacyPolicy: [''],
  });

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      if (!t) return;
      const p = t.policyPages;
      this.policyForm.patchValue({
        aboutUs: p?.aboutUs || '',
        returnPolicy: p?.returnPolicy || '',
        termsConditions: p?.termsConditions || '',
        privacyPolicy: p?.privacyPolicy || '',
      }, { emitEvent: false });
    });
  }

  syncBlogSlugIfNew(): void {
    if (this.editingBlogId()) return;
    const title = this.blogForm.getRawValue().title;
    this.blogForm.patchValue({ slug: sanitizeId(title) }, { emitEvent: false });
  }

  editBlog(post: StoreBlogPost): void {
    this.editingBlogId.set(post.id);
    this.blogForm.patchValue({
      title: post.title,
      slug: post.slug,
      category: post.category || 'Journal',
      coverImageUrl: post.coverImageUrl || '',
      excerpt: post.excerpt || '',
      content: post.content,
      status: post.status,
    });
  }

  resetBlogForm(): void {
    this.editingBlogId.set(null);
    this.blogForm.reset({
      title: '',
      slug: '',
      category: 'Style & Guide',
      coverImageUrl: '/src/assets/images/hero_ecommerce_bd_1795042505868.jpg',
      excerpt: '',
      content: '',
      status: 'PUBLISHED',
    });
  }

  async submitBlog(): Promise<void> {
    if (this.blogForm.invalid) {
      this.blogForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    try {
      const raw = this.blogForm.getRawValue();
      await this.content.saveBlog({
        id: this.editingBlogId() ?? undefined,
        ...raw,
      });
      this.toast.show('Blog saved', raw.title, 'success');
      this.resetBlogForm();
    } catch (err) {
      this.toast.show('Save failed', err instanceof Error ? err.message : 'Unable to save blog.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async submitMedia(): Promise<void> {
    if (this.mediaForm.invalid) {
      this.mediaForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    try {
      const raw = this.mediaForm.getRawValue();
      await this.content.addMediaAsset(raw);
      this.toast.show('Media added', raw.title, 'success');
      this.mediaForm.reset({ title: '', url: '', folder: 'PRODUCTS' });
    } catch (err) {
      this.toast.show('Upload failed', err instanceof Error ? err.message : 'Unable to save media.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  async seedStarterMedia(): Promise<void> {
    this.saving.set(true);
    try {
      const existingUrls = new Set(this.content.mediaAssets().map((m) => m.url));
      let added = 0;
      for (const s of STARTER_ASSETS) {
        if (!existingUrls.has(s.url)) {
          await this.content.addMediaAsset(s);
          added++;
        }
      }
      this.toast.show('Studio assets imported', `${added} preset asset(s) added.`, 'success');
    } finally {
      this.saving.set(false);
    }
  }

  async copyMediaUrl(url: string): Promise<void> {
    if (isPlatformBrowser(this.platformId) && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      this.toast.show('Copied URL', url, 'success');
    }
  }

  fillStarterPolicies(): void {
    const storeName = this.saas.activeTenant()?.name || 'Our Store';
    this.policyForm.patchValue({
      aboutUs: `${storeName} brings curated, quality-checked products directly to customers across all 64 districts of Bangladesh.\n\nEvery order is carefully inspected before dispatch via Steadfast and Pathao Courier with transparent Cash on Delivery pricing.`,
      returnPolicy: `1. Instant Unboxing Check: Customers may inspect the parcel in front of the delivery rider before paying or immediately upon receipt.\n2. 7-Day Easy Exchange: Defective, damaged, or wrong-size items can be exchanged or refunded within 7 days of delivery.\n3. Refund Timeline: Approved bKash/Nagad refunds are processed within 48 hours of return inspection.`,
      termsConditions: `By placing an order on ${storeName}, you confirm your delivery address and active 11-digit Bangladesh mobile number. Confirmed orders dispatch within 24 hours inside Dhaka and 48–72 hours nationwide.`,
      privacyPolicy: `${storeName} collects only your name, phone number, and delivery address strictly for parcel delivery, courier tracking, and fraud protection. Customer phone numbers are never sold or shared with third-party marketers.`,
    });
  }

  async savePolicies(): Promise<void> {
    this.saving.set(true);
    try {
      await this.content.savePolicyPages(this.policyForm.getRawValue());
      this.toast.show('Policy pages saved', 'About, Return Policy, Terms & Privacy updated.', 'success');
    } catch (err) {
      this.toast.show('Save failed', err instanceof Error ? err.message : 'Unable to save policies.', 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  formatStars(rating: number): string {
    const clamped = Math.max(1, Math.min(5, Math.round(rating || 5)));
    return '★'.repeat(clamped) + '☆'.repeat(5 - clamped);
  }

  replyDraft(rev: ProductReview): string {
    return this.replyDrafts()[rev.id] ?? rev.merchantReply ?? '';
  }

  setReplyDraft(id: string, val: string): void {
    this.replyDrafts.update((m) => ({ ...m, [id]: val }));
  }

  async applyReviewModeration(rev: ProductReview, status: ProductReview['status']): Promise<void> {
    try {
      await this.content.moderateReview(rev, status, this.replyDraft(rev));
      this.toast.show(`Review ${status.toLowerCase()}`, rev.productName || rev.reviewerName, 'success');
    } catch (err) {
      this.toast.show('Moderation failed', err instanceof Error ? err.message : 'Unable to update review.', 'danger');
    }
  }
}
