import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { where } from 'firebase/firestore';
import { combineLatest, map } from 'rxjs';
import { FirebaseService } from '../../core/firebase/firebase.service';
import { StoreBlogPost, Tenant } from '../../core/models/saas.models';
import { FontEngineService } from '../../core/services/font-engine.service';
import { SaasStoreService } from '../../core/services/saas-store.service';

type InfoPageMode = 'about' | 'return-policy' | 'terms' | 'privacy-policy' | 'blog';

@Component({
  selector: 'app-storefront-info-page',
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="min-h-screen bg-[#fafaf9] text-zinc-950 flex flex-col"
      [style.font-family]="storeFontStack()"
      [style.--brand-primary]="tenant()?.themeConfig?.accentColor || '#18181b'"
      [style.--brand-accent]="tenant()?.themeConfig?.accentColor || '#18181b'"
      [style.--color-primary]="tenant()?.themeConfig?.accentColor || '#18181b'"
      [style.--color-ring]="tenant()?.themeConfig?.accentColor || '#18181b'"
    >
      @if (loading()) {
        <div class="mx-auto w-full max-w-4xl px-4 py-12 space-y-4">
          <div class="h-10 w-48 animate-pulse rounded-lg bg-zinc-200"></div>
          <div class="h-64 animate-pulse rounded-2xl bg-zinc-200"></div>
        </div>
      } @else if (!tenant()) {
        <div class="mx-auto max-w-md px-6 py-24 text-center space-y-4">
          <mat-icon class="!text-[40px] text-zinc-400">store_mall_directory</mat-icon>
          <h1 class="text-xl font-bold">Store not found</h1>
          <a routerLink="/" class="inline-block rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white">Back Home</a>
        </div>
      } @else {
        <!-- Clean 3-Zone Header -->
        <header class="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
          <div class="mx-auto flex max-w-5xl items-center justify-between gap-4 sm:gap-8 px-4 py-3 sm:px-6">
            <a [routerLink]="['/store', storeSlug()]" class="text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0">
              {{ tenant()?.name }}
            </a>

            <nav class="hidden md:flex items-center gap-5 text-xs font-medium text-zinc-600">
              <a [routerLink]="['/store', storeSlug(), 'about']" class="whitespace-nowrap shrink-0 hover:text-zinc-950" [class.text-zinc-950]="pageMode() === 'about'" [class.font-semibold]="pageMode() === 'about'">
                {{ isBn() ? 'আমাদের সম্পর্কে' : 'About' }}
              </a>
              <a [routerLink]="['/store', storeSlug(), 'return-policy']" class="whitespace-nowrap shrink-0 hover:text-zinc-950" [class.text-zinc-950]="pageMode() === 'return-policy'" [class.font-semibold]="pageMode() === 'return-policy'">
                {{ isBn() ? 'রিটার্ন পলিসি' : 'Returns' }}
              </a>
              <a [routerLink]="['/store', storeSlug(), 'terms']" class="whitespace-nowrap shrink-0 hover:text-zinc-950" [class.text-zinc-950]="pageMode() === 'terms'" [class.font-semibold]="pageMode() === 'terms'">
                {{ isBn() ? 'শর্তাবলী' : 'Terms' }}
              </a>
              <a [routerLink]="['/store', storeSlug(), 'blog']" class="whitespace-nowrap shrink-0 hover:text-zinc-950" [class.text-zinc-950]="pageMode() === 'blog'" [class.font-semibold]="pageMode() === 'blog'">
                {{ isBn() ? 'ব্লগ' : 'Journal' }}
              </a>
            </nav>

            <a
              [routerLink]="['/store', storeSlug()]"
              class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">storefront</mat-icon>
              <span>{{ isBn() ? 'শপ দেখুন' : 'Shop Store' }}</span>
            </a>
          </div>
        </header>

        <main class="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
          @if (pageMode() === 'blog') {
            @if (selectedArticle(); as art) {
              <!-- Single Blog Post View -->
              <article class="space-y-6">
                <a [routerLink]="['/store', storeSlug(), 'blog']" class="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950">
                  <mat-icon class="!text-[16px] !w-4 !h-4">arrow_back</mat-icon>
                  <span>{{ isBn() ? 'সব ব্লগে ফিরুন' : 'All Articles' }}</span>
                </a>

                <div class="space-y-2">
                  <p class="text-xs font-medium text-zinc-500">{{ art.category || 'Journal' }}</p>
                  <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 [text-wrap:balance]">{{ art.title }}</h1>
                </div>

                @if (art.coverImageUrl) {
                  <div class="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100 aspect-video">
                    <img
                      [src]="art.coverImageUrl"
                      [alt]="art.title"
                      referrerpolicy="no-referrer"
                      class="h-full w-full object-cover"
                    />
                  </div>
                }

                <div class="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 text-sm leading-relaxed text-zinc-700 whitespace-pre-line">
                  {{ art.content }}
                </div>
              </article>
            } @else {
              <!-- Blog Index -->
              <div class="space-y-6">
                <div>
                  <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
                    {{ tenant()?.name }} · {{ isBn() ? 'স্টোর ব্লগ ও গাইড' : 'Journal & Guides' }}
                  </h1>
                  <p class="mt-1 text-sm text-zinc-600">
                    {{ isBn() ? 'পণ্যের যত্ন, সাইজ গাইড এবং ব্র্যান্ড স্টোরি পড়ুন।' : 'Product care tips, sizing guides, and stories from our workshop.' }}
                  </p>
                </div>

                @if (blogs().length === 0) {
                  <div class="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
                    {{ isBn() ? 'এই মুহূর্তে কোনো প্রকাশিত ব্লগ নেই।' : 'No published articles yet. Check back soon.' }}
                  </div>
                } @else {
                  <div class="grid gap-6 sm:grid-cols-2">
                    @for (post of blogs(); track post.id) {
                      <a
                        [routerLink]="['/store', storeSlug(), 'blog', post.slug]"
                        class="group overflow-hidden rounded-2xl border border-zinc-200 bg-white transition-colors hover:border-zinc-400 flex flex-col"
                      >
                        <div class="aspect-16/10 bg-zinc-100 overflow-hidden">
                          <img
                            [src]="post.coverImageUrl || '/src/assets/images/hero_ecommerce_bd_1795042505868.jpg'"
                            [alt]="post.title"
                            referrerpolicy="no-referrer"
                            class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                        <div class="p-5 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            <p class="text-[11px] font-medium text-zinc-500">{{ post.category || 'Journal' }}</p>
                            <h2 class="mt-1 text-base font-bold text-zinc-950 group-hover:underline underline-offset-4">{{ post.title }}</h2>
                            <p class="mt-1.5 text-xs text-zinc-600 line-clamp-2">{{ post.excerpt || post.content }}</p>
                          </div>
                          <span class="pt-2 text-xs font-semibold text-zinc-900">{{ isBn() ? 'পড়ুন →' : 'Read Article →' }}</span>
                        </div>
                      </a>
                    }
                  </div>
                }
              </div>
            }
          } @else {
            <!-- Policy Page View (/about, /return-policy, /terms, /privacy-policy) -->
            <div class="space-y-6">
              <div>
                <p class="text-xs font-medium text-zinc-500">{{ tenant()?.name }}</p>
                <h1 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">{{ policyContent().title }}</h1>
              </div>

              <div class="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 text-sm leading-relaxed text-zinc-700 whitespace-pre-line">
                {{ policyContent().body }}
              </div>

              <div class="flex flex-wrap gap-3 text-xs">
                <a [routerLink]="['/store', storeSlug(), 'about']" class="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 font-medium text-zinc-700 hover:bg-zinc-100">
                  {{ isBn() ? 'আমাদের সম্পর্কে' : 'About Us' }}
                </a>
                <a [routerLink]="['/store', storeSlug(), 'return-policy']" class="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 font-medium text-zinc-700 hover:bg-zinc-100">
                  {{ isBn() ? 'রিটার্ন পলিসি' : 'Return Policy' }}
                </a>
                <a [routerLink]="['/store', storeSlug(), 'terms']" class="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 font-medium text-zinc-700 hover:bg-zinc-100">
                  {{ isBn() ? 'শর্তাবলী' : 'Terms & Conditions' }}
                </a>
                <a [routerLink]="['/store', storeSlug(), 'privacy-policy']" class="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 font-medium text-zinc-700 hover:bg-zinc-100">
                  {{ isBn() ? 'প্রাইভেসি পলিসি' : 'Privacy Policy' }}
                </a>
              </div>
            </div>
          }
        </main>

        <footer class="border-t border-zinc-200 bg-white py-6 text-center text-xs text-zinc-500">
          © {{ tenant()?.name }} · {{ isBn() ? 'নিরাপদ ক্যাশ অন ডেলিভারি ও ৭ দিনের সহজ এক্সচেঞ্জ সুবিধা' : 'Verified Cash on Delivery Across Bangladesh' }}
        </footer>
      }
    </div>
  `,
})
export class StorefrontInfoPage {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FirebaseService);
  private readonly fonts = inject(FontEngineService);
  private readonly saas = inject(SaasStoreService);

  private readonly routeState = toSignal(
    combineLatest([this.route.paramMap, this.route.data]).pipe(
      map(([params, data]) => ({
        slug: params.get('slug') || '',
        blogSlug: params.get('blogSlug') || '',
        mode: (data['infoMode'] as InfoPageMode) || 'about',
      })),
    ),
    { initialValue: { slug: '', blogSlug: '', mode: 'about' as InfoPageMode } },
  );

  readonly storeSlug = computed(() => this.routeState().slug);
  readonly pageMode = computed(() => this.routeState().mode);
  readonly blogSlug = computed(() => this.routeState().blogSlug);

  readonly tenant = signal<Tenant | null>(null);
  readonly blogs = signal<StoreBlogPost[]>([]);
  readonly loading = signal(true);

  readonly isBn = computed(() => this.tenant()?.themeConfig?.checkoutLanguage === 'BN');

  readonly storeFontStack = computed(() => {
    const t = this.tenant();
    const en = t?.storeFontEn || 'Plus Jakarta Sans';
    const bn = t?.storeFontBn || 'Hind Siliguri';
    return `'${en}', '${bn}', system-ui, sans-serif`;
  });

  readonly selectedArticle = computed(() => {
    const slug = this.blogSlug();
    if (!slug) return null;
    return this.blogs().find((b) => b.slug === slug) ?? null;
  });

  readonly policyContent = computed(() => {
    const t = this.tenant();
    const p = t?.policyPages;
    const name = t?.name || 'Our Store';
    const mode = this.pageMode();
    const bn = this.isBn();

    if (mode === 'return-policy') {
      return {
        title: bn ? 'রিটার্ন ও এক্সচেঞ্জ পলিসি' : 'Return & Refund Policy',
        body:
          p?.returnPolicy?.trim() ||
          `${name} offers a hassle-free 7-day exchange and return window across Bangladesh.\n\n• You may check parcel condition upon delivery.\n• Wrong size or manufacturing defects are replaced at zero extra courier cost.\n• Refunds for advance payments are issued within 48 hours via bKash or Nagad.`,
      };
    }
    if (mode === 'terms') {
      return {
        title: bn ? 'শর্তাবলী ও নীতিমালা' : 'Terms & Conditions',
        body:
          p?.termsConditions?.trim() ||
          `Welcome to ${name}. Orders placed with valid Bangladesh phone numbers and delivery details are verified and dispatched via Steadfast, Pathao, or RedX within 24–72 hours depending on your zone.`,
      };
    }
    if (mode === 'privacy-policy') {
      return {
        title: bn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy',
        body:
          p?.privacyPolicy?.trim() ||
          `${name} respects your privacy. Your name, phone number, and delivery address are used strictly for order confirmation, courier fulfillment, and customer service support.`,
      };
    }
    return {
      title: bn ? 'আমাদের সম্পর্কে' : `About ${name}`,
      body:
        p?.aboutUs?.trim() ||
        `${name} is a quality-first Bangladeshi online store committed to authentic products, fast Dhaka & nationwide courier delivery, and dependable Cash on Delivery service.`,
    };
  });

  constructor() {
    effect(() => {
      const slug = this.storeSlug();
      if (this.fb.authReady() && slug) {
        void this.loadStoreAndContent(slug);
      }
    });
  }

  private async loadStoreAndContent(slug: string): Promise<void> {
    this.loading.set(true);
    try {
      try {
        const matched = await this.fb.listDocs<Tenant>('tenants', where('slug', '==', slug));
        const store = matched.find((t) => t.active) ?? matched[0] ?? null;
        if (store) {
          this.tenant.set(store);
          this.fonts.applyStoreFonts(
            store.storeFontEn || 'Plus Jakarta Sans',
            store.storeFontBn || 'Hind Siliguri',
            this.saas.customFonts(),
          );
          const postList = await this.fb.listDocs<StoreBlogPost>(
            `tenants/${store.id}/blogs`,
            where('status', '==', 'PUBLISHED'),
          );
          this.blogs.set(postList);
          return;
        }
      } catch {
        // Fall back to server storefront endpoint when Firestore permissions are unavailable
      }

      const resp = await fetch(`/api/v1/storefront/stores/${encodeURIComponent(slug)}`);
      if (!resp.ok) {
        this.tenant.set(null);
        return;
      }
      const data = (await resp.json()) as { store?: Tenant; blogs?: StoreBlogPost[] };
      if (!data.store) {
        this.tenant.set(null);
        return;
      }
      this.tenant.set(data.store);
      this.fonts.applyStoreFonts(
        data.store.storeFontEn || 'Plus Jakarta Sans',
        data.store.storeFontBn || 'Hind Siliguri',
        this.saas.customFonts(),
      );
      this.blogs.set(data.blogs ?? []);
    } finally {
      this.loading.set(false);
    }
  }
}
