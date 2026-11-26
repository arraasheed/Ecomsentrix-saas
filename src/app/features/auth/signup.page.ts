import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FirebaseService } from '../../core/firebase/firebase.service';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-signup-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6">
      <div class="mx-auto max-w-xl">
        <div class="flex items-center justify-between">
          <a routerLink="/" class="text-base font-bold tracking-tight text-zinc-950">
            {{ store.platformSettings()?.brandName || 'Ecomsentrix' }}
          </a>
          <a routerLink="/" class="text-xs font-medium text-zinc-600 hover:text-zinc-950">Back to home</a>
        </div>

        <div class="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
          <p class="text-xs font-medium text-zinc-500">Merchant Store Provisioning</p>
          <h1 class="mt-1.5 text-2xl font-bold tracking-tight text-zinc-950">Launch your store workspace</h1>
          <p class="mt-1 text-sm text-zinc-600">
            Create an isolated tenant with Store Admin PWA, Checkout, Live Fraud Checker & Plug & Play storefront.
          </p>

          @if (!fb.isSignedIn()) {
            <div class="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-5">
              <p class="text-sm font-medium text-zinc-900">Step 1 · Authenticate Owner Account</p>
              <p class="mt-1 text-xs text-zinc-600">
                Sign in with Google so your store ownership and multi-staff permissions are cryptographically bound.
              </p>
              <button
                type="button"
                (click)="signIn()"
                class="mt-4 inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4">login</mat-icon>
                <span>Continue with Google</span>
              </button>
            </div>
          } @else {
            <div class="mt-5 flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs">
              <span>Owner: <strong class="text-zinc-950">{{ fb.currentUser()?.email }}</strong></span>
              <button type="button" (click)="fb.signOut()" class="font-medium text-zinc-500 hover:text-zinc-950">Switch account</button>
            </div>

            @if (store.myTenants().length > 0) {
              <div class="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <p class="text-xs font-semibold text-emerald-900">You already have {{ store.myTenants().length }} store(s)</p>
                <div class="mt-2 flex flex-wrap gap-2">
                  @for (t of store.myTenants(); track t.id) {
                    <button
                      type="button"
                      (click)="openExistingStore(t.id)"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-emerald-50"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4 text-emerald-700">store</mat-icon>
                      <span>Open {{ t.name }}</span>
                    </button>
                  }
                </div>
              </div>
            }

            <form [formGroup]="form" (ngSubmit)="submit()" class="mt-6 space-y-4">
              <label class="block text-xs font-medium text-zinc-700">
                <span>Store / Brand Name</span>
                <input
                  type="text"
                  formControlName="storeName"
                  (input)="syncSlug()"
                  placeholder="e.g. Dhaka Loom Studio"
                  class="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </label>

              <label class="block text-xs font-medium text-zinc-700">
                <span>Store URL Slug</span>
                <div class="mt-1.5 flex items-center rounded-lg border border-zinc-200 bg-zinc-50 px-3">
                  <span class="text-xs text-zinc-500 shrink-0">/store/</span>
                  <input
                    type="text"
                    formControlName="slug"
                    placeholder="dhaka-loom"
                    class="w-full bg-transparent py-2.5 pl-1 text-sm font-mono text-zinc-950 focus:outline-none"
                  />
                </div>
              </label>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label class="block text-xs font-medium text-zinc-700">
                  <span>Owner Mobile (BD 11-Digit)</span>
                  <input
                    type="tel"
                    formControlName="ownerPhone"
                    placeholder="017XXXXXXXX"
                    class="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm font-mono text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  />
                </label>

                <label class="block text-xs font-medium text-zinc-700">
                  <span>Subscription Package</span>
                  <select
                    formControlName="packageId"
                    class="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  >
                    @for (pkg of store.packages(); track pkg.id) {
                      <option [value]="pkg.id">
                        {{ pkg.name }} (৳{{ pkg.monthlyPriceBdt | number }}/mo)
                      </option>
                    }
                    @if (store.packages().length === 0) {
                      <option value="starter">Starter Store</option>
                    }
                  </select>
                </label>
              </div>

              <label class="flex items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700 cursor-pointer">
                <input type="checkbox" formControlName="seedSampleCatalog" class="mt-0.5 rounded border-zinc-300" />
                <span>
                  <strong class="block text-zinc-950">Pre-populate starter products & sample orders</strong>
                  Includes 3 studio-photographed products (Panjabi, Watch, Leather Bag) & 2 test orders so you can test Fraud Check & Storefront immediately.
                </span>
              </label>

              @if (errorMsg()) {
                <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{{ errorMsg() }}</p>
              }

              <button
                type="submit"
                [disabled]="submitting() || form.invalid"
                class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">rocket_launch</mat-icon>
                <span>{{ submitting() ? 'Provisioning Store...' : 'Create Store & Open Admin' }}</span>
              </button>
            </form>
          }
        </div>
      </div>
    </div>
  `,
})
export class SignupPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly fb = inject(FirebaseService);
  readonly store = inject(SaasStoreService);
  readonly submitting = signal(false);
  readonly errorMsg = signal<string | null>(null);

  readonly form = this.formBuilder.nonNullable.group({
    storeName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    slug: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(64)]],
    ownerPhone: ['01711000000', [Validators.required]],
    packageId: ['growth', [Validators.required]],
    seedSampleCatalog: [true],
  });

  ngOnInit(): void {
    const pkgParam = this.route.snapshot.queryParamMap.get('package');
    if (pkgParam) {
      this.form.patchValue({ packageId: pkgParam });
    }
  }

  syncSlug(): void {
    const name = this.form.controls.storeName.value;
    const clean = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    this.form.controls.slug.setValue(clean);
  }

  async signIn(): Promise<void> {
    try {
      await this.fb.signInWithGoogle();
    } catch {
      this.errorMsg.set('Google sign-in popup was cancelled or blocked.');
    }
  }

  async openExistingStore(tenantId: string): Promise<void> {
    const found = this.store.myTenants().find((t) => t.id === tenantId);
    if (found) {
      this.store.selectActiveTenant(found);
      await this.router.navigateByUrl('/admin/dashboard');
    }
  }

  async submit(): Promise<void> {
    if (this.form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.errorMsg.set(null);
    try {
      const v = this.form.getRawValue();
      if (this.store.packages().length === 0 && this.fb.isSuperAdmin()) {
        await this.store.bootstrapPlatformCatalog();
      }
      const tenant = await this.store.createStore({
        storeName: v.storeName,
        slugInput: v.slug,
        packageId: v.packageId,
        ownerPhone: v.ownerPhone,
        seedSampleCatalog: v.seedSampleCatalog,
      });
      this.toast.show('Store launched!', `${tenant.name} is live at /store/${tenant.slug}`, 'success');
      await this.router.navigateByUrl('/admin/dashboard');
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Unable to create store.');
    } finally {
      this.submitting.set(false);
    }
  }
}
