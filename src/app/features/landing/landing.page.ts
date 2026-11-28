import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { FirebaseService } from '../../core/firebase/firebase.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { PwaInstallButton } from '../../shared/pwa/pwa-install-button';
import { BtnBubbles } from '../../shared/ui/btn-bubbles';

@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, MatIconModule, DecimalPipe, PwaInstallButton, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-zinc-50 text-zinc-950">
      <!-- Strict 3-Zone Top Bar Contract -->
      <header class="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
        <div class="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a routerLink="/" class="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0">
            <span class="gradient-brand flex h-8 w-8 items-center justify-center rounded-lg text-xs font-extrabold text-white shadow-xs">
              E
            </span>
            <span>{{ settings()?.brandName || 'Ecomsentrix' }}</span>
          </a>

          <nav class="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600">
            <a href="#capabilities" class="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">Capabilities</a>
            <a href="#fraud-shield" class="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">Fraud Shield</a>
            <a href="#pixel-isolate" class="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">Pixel Isolate</a>
            <a href="#pricing" class="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">Pricing</a>
            <a routerLink="/store/demo" class="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">Demo Store</a>
          </nav>

          <div class="flex items-center gap-3 shrink-0">
            @if (fb.isSuperAdmin()) {
              <a
                routerLink="/super-admin"
                class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">admin_panel_settings</mat-icon>
                <span>Super Admin</span>
              </a>
            } @else if (store.myTenants().length > 0) {
              <a
                routerLink="/admin/dashboard"
                class="custom-curved-btn gradient-brand min-h-[36px] px-4 py-2 text-xs whitespace-nowrap shrink-0"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">space_dashboard</mat-icon>
                  <span>Store Admin</span>
                </span>
              </a>
            } @else {
              <a
                routerLink="/signup"
                class="custom-curved-btn gradient-brand min-h-[36px] px-4 py-2 text-xs whitespace-nowrap shrink-0"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[16px] !w-4 !h-4">rocket_launch</mat-icon>
                  <span>{{ settings()?.heroCtaText || 'Create Your Store' }}</span>
                </span>
              </a>
            }
          </div>
        </div>
      </header>

      <!-- Editorial Split Hero -->
      <section class="mx-auto max-w-7xl px-4 pt-12 pb-10 sm:px-6 lg:px-8 lg:pt-16">
        <div class="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div class="flex flex-col justify-between lg:col-span-6">
            <div>
              <p class="text-xs font-medium text-zinc-500">
                Multi-Tenant Bangladesh Commerce Platform · Store Admin PWA {{ settings()?.adminVersion || 'v1.0.47' }}
              </p>
              <h1 class="mt-4 text-3xl font-bold tracking-tight text-zinc-950 sm:text-5xl leading-[1.12] [text-wrap:balance]">
                {{ settings()?.heroTitle || 'Launch, Protect & Scale Your Bangladesh E-Commerce Brand' }}
              </h1>
              <p class="mt-5 max-w-xl text-base leading-relaxed text-zinc-600">
                {{
                  settings()?.heroSubtitle ||
                    'Built for high-velocity COD & bKash brands. Verify courier success rates before calling, isolate Meta Pixel Purchase events until parcel delivery, and compose storefronts with Plug & Play blocks.'
                }}
              </p>

              <div class="mt-8 flex flex-wrap items-center gap-3">
                <a
                  routerLink="/signup"
                  class="custom-curved-btn gradient-brand text-sm whitespace-nowrap shrink-0"
                >
                  <app-btn-bubbles />
                  <span class="btn-content">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">storefront</mat-icon>
                    <span>Start 14-Day Free Trial</span>
                  </span>
                </a>
                <a
                  routerLink="/admin/dashboard"
                  class="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-5 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">dashboard</mat-icon>
                  <span>Open Store Admin</span>
                </a>
                <app-pwa-install-button />
              </div>

              @if (!fb.isSignedIn()) {
                <div class="mt-6 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                  <a
                    routerLink="/signin"
                    class="inline-flex items-center gap-1.5 font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-4 hover:decoration-zinc-900"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                    <span>Sign in to your account</span>
                  </a>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    (click)="quickSignIn()"
                    class="font-medium text-zinc-600 hover:text-zinc-950 transition-colors"
                  >
                    Quick Google Sign-In
                  </button>
                </div>
              } @else {
                <div class="mt-6 flex flex-wrap items-center gap-4 text-xs text-zinc-600">
                  <span>Signed in as <strong class="text-zinc-950">{{ fb.currentUser()?.email }}</strong></span>
                  <span aria-hidden="true">·</span>
                  @if (fb.isSuperAdmin()) {
                    <a routerLink="/super-admin" class="font-medium text-emerald-700 hover:underline">Go to Super Admin Control Plane</a>
                  }
                  <button type="button" (click)="fb.signOut()" class="font-medium text-zinc-500 hover:text-zinc-900">Sign out</button>
                </div>
              }
            </div>
          </div>

          <div class="lg:col-span-6">
            <div class="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100">
              <img
                src="/src/assets/images/hero_ecommerce_bd_1795042505868.jpg"
                alt="Bangladesh Boutique E-Commerce Fulfillment Studio"
                referrerpolicy="no-referrer"
                class="h-full w-full object-cover"
              />
              <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6 text-white">
                <p class="text-xs font-medium text-zinc-200">Built for Bangladesh Courier & Ad Economics</p>
                <p class="mt-1 text-base font-semibold">Steadfast · Pathao · RedX · bKash · Nagad · Meta CAPI Isolate</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Full-Width 4-Column Proof Strip -->
        <div class="mt-10 grid grid-cols-2 gap-4 border-y border-zinc-200 bg-white px-6 py-5 rounded-xl lg:grid-cols-4">
          <div>
            <p class="text-xs text-zinc-500">Core Store Modules</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">22+</p>
            <p class="mt-0.5 text-xs text-zinc-600">Orders, Inventory, Settings & ERP hooks</p>
          </div>
          <div>
            <p class="text-xs text-zinc-500">Fraud Protection</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">11-Digit</p>
            <p class="mt-0.5 text-xs text-zinc-600">Pre-checkout courier success ratio check</p>
          </div>
          <div>
            <p class="text-xs text-zinc-500">Meta CAPI Signal Purity</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">100%</p>
            <p class="mt-0.5 text-xs text-zinc-600">Fires Purchase only on Delivered status</p>
          </div>
          <div>
            <p class="text-xs text-zinc-500">Bangla & EN Typography</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">Li Ador</p>
            <p class="mt-0.5 text-xs text-zinc-600">Custom .woff2 & Google Fonts per store</p>
          </div>
        </div>
      </section>

      <!-- Core Capabilities -->
      <section id="capabilities" class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div class="max-w-2xl">
          <p class="text-xs font-medium text-zinc-500">Complete Operating System</p>
          <h2 class="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Every workflow your team runs daily, unified in one PWA
          </h2>
        </div>

        <div class="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div id="fraud-shield" class="rounded-xl border border-zinc-200 bg-white p-6">
            <mat-icon class="!text-[24px] text-zinc-900">verified_user</mat-icon>
            <h3 class="mt-4 text-base font-semibold text-zinc-950">Live BD Fraud Check & Repeat Tag</h3>
            <p class="mt-2 text-sm leading-relaxed text-zinc-600">
              As soon as a buyer enters an 11-digit BD mobile number at checkout, courier history is evaluated. Repeat buyers show <span class="font-mono text-xs font-medium text-zinc-900">OLD ORDERS · N</span> directly in Order List.
            </p>
          </div>

          <div id="pixel-isolate" class="rounded-xl border border-zinc-200 bg-white p-6">
            <mat-icon class="!text-[24px] text-zinc-900">track_changes</mat-icon>
            <h3 class="mt-4 text-base font-semibold text-zinc-950">Meta Pixel Isolate (CAPI Outbox)</h3>
            <p class="mt-2 text-sm leading-relaxed text-zinc-600">
              Purchase events are held in an isolate outbox on checkout and dispatched server-to-server to Meta Conversions API only once a parcel reaches <span class="font-mono text-xs font-medium text-zinc-900">Delivered</span>.
            </p>
          </div>

          <div class="rounded-xl border border-zinc-200 bg-white p-6">
            <mat-icon class="!text-[24px] text-zinc-900">dashboard_customize</mat-icon>
            <h3 class="mt-4 text-base font-semibold text-zinc-950">Plug & Play Theme Composer</h3>
            <p class="mt-2 text-sm leading-relaxed text-zinc-600">
              Mix and match Headers, Sliders, Categories, Product Cards, and Footers across one DRY storefront engine. Preview locked blocks live before unlocking via package or bKash/Nagad.
            </p>
          </div>
        </div>
      </section>

      <!-- Live Pricing Synced With Super Admin Packages -->
      <section id="pricing" class="border-t border-zinc-200 bg-white py-16">
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p class="text-xs font-medium text-zinc-500">Transparent Subscription Tiers</p>
              <h2 class="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                Pricing synced live from Super Admin
              </h2>
            </div>

            <div class="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 self-start">
              <button
                type="button"
                (click)="billingCycle.set('MONTHLY')"
                class="rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                [class]="billingCycle() === 'MONTHLY' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-950'"
              >
                Monthly
              </button>
              <button
                type="button"
                (click)="billingCycle.set('YEARLY')"
                class="rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                [class]="billingCycle() === 'YEARLY' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-950'"
              >
                Annual (2 Months Free)
              </button>
            </div>
          </div>

          @if (store.catalogLoading()) {
            <div class="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              @for (s of [1, 2, 3]; track s) {
                <div class="h-72 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100"></div>
              }
            </div>
          } @else if (store.packages().length === 0) {
            <div class="mt-10 rounded-xl border border-zinc-200 bg-zinc-50 p-8 text-center">
              <p class="text-sm font-medium text-zinc-900">Platform packages have not been initialized yet.</p>
              <p class="mt-1 text-xs text-zinc-500">
                Sign in with Super Admin Google account to bootstrap the initial Packages, 22 Features, and Plug & Play Theme Blocks.
              </p>
              <div class="mt-4 flex justify-center gap-3">
                @if (fb.isSuperAdmin()) {
                  <button
                    type="button"
                    (click)="bootstrapNow()"
                    [disabled]="store.seeding()"
                    class="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">auto_fix_high</mat-icon>
                    <span>{{ store.seeding() ? 'Initializing...' : 'Initialize Platform Catalog' }}</span>
                  </button>
                } @else {
                  <button
                    type="button"
                    (click)="quickSignIn()"
                    class="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                    <span>Sign In as Super Admin</span>
                  </button>
                }
              </div>
            </div>
          } @else {
            <div class="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              @for (pkg of store.packages(); track pkg.id) {
                <div
                  class="flex flex-col justify-between rounded-xl border p-6 transition-colors"
                  [class]="pkg.isPopular ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-950'"
                >
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <h3 class="text-lg font-semibold">{{ pkg.name }}</h3>
                      @if (pkg.isPopular) {
                        <span class="text-xs font-medium text-emerald-400">Most Popular</span>
                      }
                    </div>
                    <p class="mt-1 text-xs" [class]="pkg.isPopular ? 'text-zinc-300' : 'text-zinc-500'">
                      {{ pkg.audience || 'Tailored Bangladesh commerce stack' }}
                    </p>

                    <div class="mt-6 flex items-baseline gap-1">
                      <span class="font-mono text-3xl font-bold tabular-nums">
                        ৳{{ (billingCycle() === 'MONTHLY' ? pkg.monthlyPriceBdt : pkg.yearlyPriceBdt) | number }}
                      </span>
                      <span class="text-xs" [class]="pkg.isPopular ? 'text-zinc-300' : 'text-zinc-500'">
                        / {{ billingCycle() === 'MONTHLY' ? 'month' : 'year' }}
                      </span>
                    </div>

                    <div class="mt-6 space-y-2.5 border-t pt-5 text-xs" [class]="pkg.isPopular ? 'border-zinc-800 text-zinc-200' : 'border-zinc-100 text-zinc-700'">
                      <div class="flex justify-between">
                        <span>Products Limit</span>
                        <span class="font-mono font-medium tabular-nums">{{ pkg.productLimit | number }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span>Monthly Orders</span>
                        <span class="font-mono font-medium tabular-nums">{{ pkg.monthlyOrderLimit | number }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span>Staff Accounts</span>
                        <span class="font-mono font-medium tabular-nums">{{ pkg.staffLimit }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span>Included Features</span>
                        <span class="font-mono font-medium tabular-nums">{{ pkg.featureKeys.length }} Modules</span>
                      </div>
                    </div>
                  </div>

                  <a
                    [routerLink]="['/signup']"
                    [queryParams]="{ package: pkg.id }"
                    class="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium transition-colors"
                    [class]="
                      pkg.isPopular
                        ? 'bg-white text-zinc-950 hover:bg-zinc-200'
                        : 'bg-zinc-950 text-white hover:bg-zinc-800'
                    "
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">arrow_forward</mat-icon>
                    <span>Launch with {{ pkg.name }}</span>
                  </a>
                </div>
              }
            </div>
          }
        </div>
      </section>

      <!-- Clean Footer -->
      <footer class="border-t border-zinc-200 bg-zinc-50 py-8">
        <div class="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>{{ settings()?.brandName || 'Ecomsentrix' }} · Multi-Tenant SaaS Platform</p>
          <div class="flex flex-wrap items-center gap-4">
            <a routerLink="/signup" class="hover:text-zinc-950">Create Store</a>
            <span aria-hidden="true">·</span>
            <a routerLink="/admin/dashboard" class="hover:text-zinc-950">Store Admin</a>
            <span aria-hidden="true">·</span>
            <a routerLink="/super-admin" class="hover:text-zinc-950">Super Admin</a>
          </div>
        </div>
      </footer>
    </div>
  `,
})
export class LandingPage {
  readonly fb = inject(FirebaseService);
  readonly store = inject(SaasStoreService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly billingCycle = signal<'MONTHLY' | 'YEARLY'>('MONTHLY');
  readonly settings = computed(() => this.store.platformSettings());

  async quickSignIn(): Promise<void> {
    try {
      const user = await this.fb.signInWithGoogle();
      if (user) {
        this.toast.show('Signed in', `Welcome ${user.email}`, 'success');
        if (this.fb.isSuperAdmin()) {
          await this.router.navigateByUrl('/super-admin');
        }
      }
    } catch (err) {
      this.toast.show('Sign-in failed', this.fb.formatAuthError(err), 'danger');
    }
  }

  async bootstrapNow(): Promise<void> {
    try {
      await this.store.bootstrapPlatformCatalog();
      this.toast.show('Platform catalog ready', 'Packages, 22 features, themes & fonts initialized.', 'success');
    } catch (err) {
      this.toast.show('Initialization failed', err instanceof Error ? err.message : 'Check permissions.', 'danger');
    }
  }
}
