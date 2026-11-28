import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FirebaseService } from '../../core/firebase/firebase.service';
import {
  BillingCycleMonths,
  computeCyclePricing,
  resolvePackageVisual,
} from '../../core/models/saas.models';
import { SaasStoreService } from '../../core/services/saas-store.service';
import { ToastService } from '../../core/services/toast.service';
import { BtnBubbles } from '../../shared/ui/btn-bubbles';

type AuthMode = 'signin' | 'signup';

interface AuthSlide {
  id: number;
  variant: 'overview' | 'desktop' | 'storefront';
  bgClass: string;
  headlineTop: string;
  headlineBrand: string;
  headlineSuffix: string;
  subtitle: string;
  layout: 'headline-top' | 'headline-bottom';
}

function strongPasswordValidator(control: AbstractControl): ValidationErrors | null {
  const val = String(control.value ?? '');
  if (!val) return null;
  const hasMinLen = val.length >= 8;
  const hasUpper = /[A-Z]/.test(val);
  const hasNumber = /[0-9]/.test(val);
  const hasSpecial = /[^A-Za-z0-9]/.test(val);
  if (hasMinLen && hasUpper && hasNumber && hasSpecial) {
    return null;
  }
  return {
    strongPassword: {
      hasMinLen,
      hasUpper,
      hasNumber,
      hasSpecial,
    },
  };
}

function bdMobileValidator(control: AbstractControl): ValidationErrors | null {
  const digits = String(control.value ?? '').replace(/\D/g, '');
  const normalized = digits.startsWith('880')
    ? digits.slice(3)
    : digits.startsWith('0')
      ? digits.slice(1)
      : digits;
  if (/^1[3-9]\d{8}$/.test(normalized)) {
    return null;
  }
  return { bdMobile: true };
}

@Component({
  selector: 'app-signup-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen flex flex-col lg:flex-row bg-white text-slate-950">
      <!-- LEFT PANEL: AUTO-ROTATING DEMO BANNER SLIDER -->
      <aside
        (mouseenter)="sliderPaused.set(true)"
        (mouseleave)="sliderPaused.set(false)"
        class="relative hidden lg:flex lg:w-[46%] xl:w-[48%] shrink-0 flex-col justify-between overflow-hidden select-none transition-all duration-700"
        [class]="currentSlide().bgClass"
      >
        <!-- Subtle ambient light orbs -->
        <div
          class="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-white/35 blur-3xl"
          aria-hidden="true"
        ></div>
        <div
          class="pointer-events-none absolute -bottom-24 -right-16 h-96 w-96 rounded-full bg-indigo-400/20 blur-3xl"
          aria-hidden="true"
        ></div>

        <!-- Slide Stage -->
        <div class="relative z-10 flex-1 flex flex-col justify-center px-8 xl:px-12 py-10">
          <!-- SLIDE 1: Laptop + Mobile + Floating Feature Cards (Matches Mockup 1) -->
          @if (currentSlide().variant === 'overview') {
            <div class="flex flex-col items-center text-center animate-[fadeSlideIn_0.45s_ease-out]">
              <h2 class="text-[28px] xl:text-[32px] font-extrabold leading-[1.25] tracking-tight text-slate-950">
                {{ currentSlide().headlineTop }}
                <span class="block mt-1">
                  এখন
                  <span class="bg-gradient-to-r from-[#032679] via-[#5b3cc4] to-[#e66f0c] bg-clip-text text-transparent">
                    {{ currentSlide().headlineBrand }}
                  </span>{{ currentSlide().headlineSuffix }}
                </span>
              </h2>
              <p class="mt-2.5 max-w-md text-sm font-medium text-slate-700 leading-relaxed">
                {{ currentSlide().subtitle }}
              </p>

              <!-- Showcase Composition: Laptop + Mobile + Floating Capability Cards -->
              <div class="relative mt-9 w-full max-w-[500px] pb-14">
                <!-- Laptop Frame -->
                <div class="mx-auto w-[86%] rounded-t-2xl border-[6px] border-slate-900 bg-slate-900 shadow-2xl overflow-hidden">
                  <div class="bg-[#f8fafc] text-left">
                    <!-- Mini Top Bar -->
                    <div class="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-1.5">
                      <div class="flex items-center gap-1.5">
                        <span class="h-4 w-4 rounded bg-[#032679] text-[8px] font-bold text-white flex items-center justify-center">E</span>
                        <span class="text-[9px] font-bold text-slate-900">Dashboard</span>
                      </div>
                      <div class="flex items-center gap-1.5">
                        <span class="rounded bg-indigo-600 px-1.5 py-0.5 text-[7px] font-semibold text-white">Support</span>
                        <span class="rounded bg-gradient-to-r from-[#032679] to-[#f37700] px-1.5 py-0.5 text-[7px] font-semibold text-white">Starter · 14d</span>
                      </div>
                    </div>

                    <!-- Mini Body -->
                    <div class="grid grid-cols-12 gap-2 p-2.5">
                      <!-- Mini Sidebar -->
                      <div class="col-span-3 space-y-1 border-r border-slate-200/80 pr-2">
                        <div class="rounded bg-[#032679] px-1.5 py-1 text-[7.5px] font-semibold text-white">Overview</div>
                        <div class="px-1.5 py-0.5 text-[7px] text-slate-500">Orders</div>
                        <div class="px-1.5 py-0.5 text-[7px] text-slate-500">Products</div>
                        <div class="px-1.5 py-0.5 text-[7px] text-slate-500">Fraud Shield</div>
                        <div class="px-1.5 py-0.5 text-[7px] text-slate-500">Pixel Isolate</div>
                        <div class="px-1.5 py-0.5 text-[7px] text-slate-500">Accounts</div>
                      </div>

                      <!-- Mini KPI Grid + Charts -->
                      <div class="col-span-9 space-y-2">
                        <div class="grid grid-cols-5 gap-1">
                          <div class="rounded-md bg-gradient-to-br from-[#0284c7] to-[#2563eb] p-1.5 text-white">
                            <p class="text-[6px] opacity-85">All Orders</p>
                            <p class="font-mono text-[9px] font-bold">657</p>
                          </div>
                          <div class="rounded-md bg-gradient-to-br from-[#e11d48] to-[#f43f5e] p-1.5 text-white">
                            <p class="text-[6px] opacity-85">Courier</p>
                            <p class="font-mono text-[9px] font-bold">৳48.2K</p>
                          </div>
                          <div class="rounded-md bg-gradient-to-br from-[#059669] to-[#10b981] p-1.5 text-white">
                            <p class="text-[6px] opacity-85">Confirmed</p>
                            <p class="font-mono text-[9px] font-bold">৳15.6K</p>
                          </div>
                          <div class="rounded-md bg-gradient-to-br from-[#1d4ed8] to-[#4f46e5] p-1.5 text-white">
                            <p class="text-[6px] opacity-85">Pending</p>
                            <p class="font-mono text-[9px] font-bold">৳26.0K</p>
                          </div>
                          <div class="rounded-md bg-gradient-to-br from-[#ea580c] to-[#f97316] p-1.5 text-white">
                            <p class="text-[6px] opacity-85">Hold</p>
                            <p class="font-mono text-[9px] font-bold">234</p>
                          </div>
                        </div>

                        <!-- Mini Charts Row -->
                        <div class="grid grid-cols-12 gap-1.5">
                          <div class="col-span-8 rounded-md border border-slate-200 bg-white p-2">
                            <p class="text-[7px] font-bold text-slate-800">Profit &amp; Sales Revenue</p>
                            <div class="mt-1.5 flex items-end gap-1 h-14 px-1">
                              @for (h of miniBarHeights; track $index) {
                                <div class="flex-1 flex items-end gap-0.5 h-full">
                                  <div class="w-1/2 rounded-t bg-[#032679]" [style.height.%]="h"></div>
                                  <div class="w-1/2 rounded-t bg-[#f37700]/80" [style.height.%]="h * 0.55"></div>
                                </div>
                              }
                            </div>
                          </div>
                          <div class="col-span-4 rounded-md border border-slate-200 bg-white p-2 flex flex-col items-center justify-center">
                            <p class="text-[7px] font-bold text-slate-800 self-start">Categories</p>
                            <div class="mt-1.5 h-12 w-12 rounded-full border-[6px] border-[#032679] border-t-[#f37700] border-r-[#10b981] flex items-center justify-center">
                              <span class="font-mono text-[8px] font-bold text-slate-900">256</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <!-- Laptop Base -->
                <div class="mx-auto h-3 w-[94%] rounded-b-xl bg-gradient-to-b from-slate-300 to-slate-400 shadow-md"></div>

                <!-- Mobile Phone Overlay (Bottom Right) -->
                <div class="absolute right-0 bottom-0 w-[112px] rounded-[18px] border-[4px] border-slate-900 bg-white p-1.5 shadow-2xl text-left">
                  <div class="mx-auto mb-1 h-1 w-8 rounded-full bg-slate-200"></div>
                  <p class="text-[7px] font-bold text-slate-900 px-0.5">Overview</p>
                  <div class="mt-1 grid grid-cols-2 gap-1">
                    <div class="rounded bg-[#0284c7] p-1 text-white">
                      <p class="text-[5.5px] opacity-85">Orders</p>
                      <p class="font-mono text-[7.5px] font-bold">657</p>
                    </div>
                    <div class="rounded bg-[#e11d48] p-1 text-white">
                      <p class="text-[5.5px] opacity-85">Courier</p>
                      <p class="font-mono text-[7.5px] font-bold">৳48K</p>
                    </div>
                    <div class="rounded bg-[#059669] p-1 text-white">
                      <p class="text-[5.5px] opacity-85">Confirm</p>
                      <p class="font-mono text-[7.5px] font-bold">৳15K</p>
                    </div>
                    <div class="rounded bg-[#4f46e5] p-1 text-white">
                      <p class="text-[5.5px] opacity-85">Pending</p>
                      <p class="font-mono text-[7.5px] font-bold">৳26K</p>
                    </div>
                  </div>
                  <div class="mt-1.5 flex items-end gap-1 h-8 px-1 border-t border-slate-100 pt-1">
                    <div class="flex-1 h-[55%] rounded-t bg-[#032679]"></div>
                    <div class="flex-1 h-[85%] rounded-t bg-[#5b3cc4]"></div>
                    <div class="flex-1 h-[65%] rounded-t bg-[#f37700]"></div>
                    <div class="flex-1 h-[95%] rounded-t bg-[#032679]"></div>
                  </div>
                </div>

                <!-- Floating Frosted Feature Cards -->
                <div class="absolute -left-4 top-8 rounded-xl border border-white/80 bg-white/85 backdrop-blur-md px-3 py-2 shadow-lg flex items-center gap-2 text-left">
                  <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#5b3cc4] text-white shrink-0">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">inventory_2</mat-icon>
                  </span>
                  <span class="text-[11px] font-bold leading-tight text-slate-900">Product<br />Management</span>
                </div>

                <div class="absolute -right-3 top-14 rounded-xl border border-white/80 bg-white/85 backdrop-blur-md px-3 py-2 shadow-lg flex items-center gap-2 text-left">
                  <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6366f1] text-white shrink-0">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">receipt_long</mat-icon>
                  </span>
                  <span class="text-[11px] font-bold leading-tight text-slate-900">Order<br />Management</span>
                </div>

                <div class="absolute -left-2 bottom-2 rounded-xl border border-white/80 bg-white/85 backdrop-blur-md px-3 py-2 shadow-lg flex items-center gap-2 text-left">
                  <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#032679] text-white shrink-0">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">insights</mat-icon>
                  </span>
                  <span class="text-[11px] font-bold leading-tight text-slate-900">Profit &amp; Sales<br />Revenue</span>
                </div>

                <div class="absolute left-[44%] -translate-x-1/2 -bottom-2 rounded-xl border border-white/80 bg-white/85 backdrop-blur-md px-3 py-2 shadow-lg flex items-center gap-2 text-left">
                  <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-[#e66f0c] text-white shrink-0">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">verified_user</mat-icon>
                  </span>
                  <span class="text-[11px] font-bold leading-tight text-slate-900">Fraud<br />Checker</span>
                </div>
              </div>
            </div>
          }

          <!-- SLIDE 2: Desktop Monitor + Phone + Bottom Headline (Matches Mockup 2) -->
          @if (currentSlide().variant === 'desktop') {
            <div class="flex flex-col items-center text-center animate-[fadeSlideIn_0.45s_ease-out]">
              <!-- iMac Desktop + Phone Showcase -->
              <div class="relative w-full max-w-[490px] pb-8">
                <div class="mx-auto w-[88%] rounded-2xl border-[7px] border-slate-900 bg-white shadow-2xl overflow-hidden text-left">
                  <!-- Monitor Header -->
                  <div class="flex items-center justify-between border-b border-slate-100 px-3.5 py-2">
                    <div class="flex items-center gap-2">
                      <span class="h-5 w-5 rounded bg-gradient-to-br from-[#032679] to-[#f37700] text-[9px] font-bold text-white flex items-center justify-center">E</span>
                      <span class="text-[10px] font-bold text-slate-900">Fraud Shield &amp; Courier Sync</span>
                    </div>
                    <span class="rounded bg-emerald-50 px-2 py-0.5 text-[8px] font-bold text-emerald-700">LIVE 4-SOURCE ENGINE</span>
                  </div>

                  <!-- Monitor Content -->
                  <div class="p-3.5 space-y-2.5 bg-slate-50/70">
                    <div class="grid grid-cols-3 gap-2">
                      <div class="rounded-lg bg-gradient-to-br from-[#059669] to-[#10b981] p-2.5 text-white">
                        <p class="text-[8px] opacity-90">Delivery Success</p>
                        <p class="mt-0.5 font-mono text-base font-bold">94.8%</p>
                        <p class="text-[7px] opacity-85">Steadfast · Pathao · RedX</p>
                      </div>
                      <div class="rounded-lg bg-gradient-to-br from-[#032679] to-[#2563eb] p-2.5 text-white">
                        <p class="text-[8px] opacity-90">Meta CAPI Purity</p>
                        <p class="mt-0.5 font-mono text-base font-bold">100%</p>
                        <p class="text-[7px] opacity-85">Delivered-Only Events</p>
                      </div>
                      <div class="rounded-lg bg-gradient-to-br from-[#ea580c] to-[#f97316] p-2.5 text-white">
                        <p class="text-[8px] opacity-90">Blocked Fake COD</p>
                        <p class="mt-0.5 font-mono text-base font-bold">142</p>
                        <p class="text-[7px] opacity-85">Saved ৳19,880 Courier</p>
                      </div>
                    </div>

                    <div class="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div class="flex items-center justify-between text-[8.5px] font-bold text-slate-800">
                        <span>Courier Ratio Verification Log</span>
                        <span class="text-emerald-600">Auto-Active</span>
                      </div>
                      <div class="mt-2 space-y-1.5">
                        <div class="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[8px]">
                          <span class="font-mono font-semibold text-slate-800">01712-XXXXXX</span>
                          <span class="text-slate-500">18 Delivered / 0 Return</span>
                          <span class="font-bold text-emerald-600">SAFE 100%</span>
                        </div>
                        <div class="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[8px]">
                          <span class="font-mono font-semibold text-slate-800">01819-XXXXXX</span>
                          <span class="text-slate-500">11 Delivered / 1 Return</span>
                          <span class="font-bold text-emerald-600">SAFE 92%</span>
                        </div>
                        <div class="flex items-center justify-between rounded bg-red-50/70 px-2 py-1 text-[8px]">
                          <span class="font-mono font-semibold text-slate-800">01944-XXXXXX</span>
                          <span class="text-slate-500">1 Delivered / 7 Return</span>
                          <span class="font-bold text-red-600">AUTO HOLD</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <!-- Monitor Stand -->
                <div class="mx-auto h-7 w-16 bg-gradient-to-b from-slate-300 to-slate-200"></div>
                <div class="mx-auto h-2 w-36 rounded-full bg-slate-300 shadow-sm"></div>

                <!-- Floating Tilted Mobile Phone -->
                <div class="absolute right-1 bottom-2 w-[118px] rotate-2 rounded-[20px] border-[4px] border-slate-900 bg-white p-2 shadow-2xl text-left">
                  <div class="mx-auto mb-1.5 h-1 w-8 rounded-full bg-slate-200"></div>
                  <p class="text-[7.5px] font-bold text-[#032679]">1-Click Booking</p>
                  <div class="mt-1.5 space-y-1">
                    <div class="rounded-md bg-emerald-50 border border-emerald-200 p-1.5">
                      <p class="text-[7px] font-bold text-emerald-800">Steadfast Synced</p>
                      <p class="font-mono text-[6.5px] text-emerald-700">CN #SF-849201</p>
                    </div>
                    <div class="rounded-md bg-blue-50 border border-blue-200 p-1.5">
                      <p class="text-[7px] font-bold text-[#032679]">Pathao Ready</p>
                      <p class="font-mono text-[6.5px] text-slate-600">Inside Dhaka ৳60</p>
                    </div>
                  </div>
                </div>
              </div>

              <h2 class="mt-4 text-[26px] xl:text-[30px] font-extrabold leading-[1.25] tracking-tight text-slate-950">
                {{ currentSlide().headlineTop }}
                <span class="block mt-1">
                  এখন
                  <span class="bg-gradient-to-r from-[#032679] via-[#5b3cc4] to-[#e66f0c] bg-clip-text text-transparent">
                    {{ currentSlide().headlineBrand }}
                  </span>{{ currentSlide().headlineSuffix }}
                </span>
              </h2>
              <p class="mt-2.5 max-w-md text-sm font-medium text-slate-700 leading-relaxed">
                {{ currentSlide().subtitle }}
              </p>
            </div>
          }

          <!-- SLIDE 3: Plug & Play Storefront & 1-Page Landing Funnel -->
          @if (currentSlide().variant === 'storefront') {
            <div class="flex flex-col items-center text-center animate-[fadeSlideIn_0.45s_ease-out]">
              <div class="w-full max-w-[460px] rounded-2xl border border-white/80 bg-white/90 backdrop-blur-md p-5 shadow-xl text-left">
                <div class="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <p class="text-xs font-bold text-slate-950">Plug &amp; Play Storefront &amp; Funnels</p>
                    <p class="text-[11px] text-slate-500">Launch your custom brand domain in minutes</p>
                  </div>
                  <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#032679] to-[#f37700] text-white">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">storefront</mat-icon>
                  </span>
                </div>

                <div class="mt-4 grid grid-cols-2 gap-3">
                  <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#032679]/10 text-[#032679]">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">palette</mat-icon>
                    </div>
                    <p class="mt-2 text-xs font-bold text-slate-900">Theme Studio</p>
                    <p class="mt-0.5 text-[11px] text-slate-600">Mix headers, sliders, cards &amp; Bangla fonts effortlessly.</p>
                  </div>
                  <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e66f0c]/10 text-[#e66f0c]">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">bolt</mat-icon>
                    </div>
                    <p class="mt-2 text-xs font-bold text-slate-900">1-Page COD Funnel</p>
                    <p class="mt-0.5 text-[11px] text-slate-600">Single-product landing pages built for high FB Ad ROAS.</p>
                  </div>
                  <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-700">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">account_balance_wallet</mat-icon>
                    </div>
                    <p class="mt-2 text-xs font-bold text-slate-900">Accounts ERP</p>
                    <p class="mt-0.5 text-[11px] text-slate-600">Track bKash, Nagad, Cash, Suppliers &amp; real net profit.</p>
                  </div>
                  <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-700">
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">install_mobile</mat-icon>
                    </div>
                    <p class="mt-2 text-xs font-bold text-slate-900">Installable PWA</p>
                    <p class="mt-0.5 text-[11px] text-slate-600">Manage orders smoothly from Android, iOS &amp; Desktop.</p>
                  </div>
                </div>
              </div>

              <h2 class="mt-7 text-[26px] xl:text-[30px] font-extrabold leading-[1.25] tracking-tight text-slate-950">
                {{ currentSlide().headlineTop }}
                <span class="block mt-1">
                  <span class="bg-gradient-to-r from-[#032679] via-[#5b3cc4] to-[#e66f0c] bg-clip-text text-transparent">
                    {{ currentSlide().headlineBrand }}
                  </span>{{ currentSlide().headlineSuffix }}
                </span>
              </h2>
              <p class="mt-2.5 max-w-md text-sm font-medium text-slate-700 leading-relaxed">
                {{ currentSlide().subtitle }}
              </p>
            </div>
          }
        </div>

        <!-- Bottom Slider Controls (Dots + Prev/Next) -->
        <div class="relative z-10 flex items-center justify-between px-8 xl:px-12 pb-7">
          <div class="flex items-center gap-2" role="tablist" aria-label="Promotional slides">
            @for (slide of slides; track slide.id; let idx = $index) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeSlideIndex() === idx"
                [attr.aria-label]="'Slide ' + (idx + 1)"
                (click)="goToSlide(idx)"
                class="h-2 rounded-full transition-all duration-300"
                [class]="
                  activeSlideIndex() === idx
                    ? 'w-7 bg-[#032679]'
                    : 'w-2 bg-slate-900/20 hover:bg-slate-900/40'
                "
              ></button>
            }
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              (click)="prevSlide()"
              aria-label="Previous slide"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/70 bg-white/75 text-slate-700 hover:bg-white hover:text-[#032679] transition-colors shadow-xs"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">chevron_left</mat-icon>
            </button>
            <button
              type="button"
              (click)="nextSlide()"
              aria-label="Next slide"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/70 bg-white/75 text-slate-700 hover:bg-white hover:text-[#032679] transition-colors shadow-xs"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">chevron_right</mat-icon>
            </button>
          </div>
        </div>
      </aside>

      <!-- RIGHT PANEL: LOGO + SIGN IN / SIGN UP / STORE WORKSPACE PROVISIONING -->
      <main class="relative flex-1 flex flex-col items-center justify-center px-4 py-8 sm:px-8 lg:px-12 bg-white">
        <!-- Subtle Top-Right Back Link -->
        <div class="w-full max-w-[430px] flex items-center justify-end mb-2 lg:absolute lg:top-5 lg:right-7 lg:w-auto lg:mb-0">
          <a
            routerLink="/"
            class="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">arrow_back</mat-icon>
            <span>Back to home</span>
          </a>
        </div>

        <div class="w-full max-w-[430px]">
          <!-- Brand Logo + Heading Directly Above Card (Exact Mockup Match) -->
          <div class="text-center">
            <a routerLink="/" class="inline-block">
              <img
                src="/assets/aistudio/es-logo_94524944.png"
                alt="EcomSentrix — Innovate. Automate. Elevate."
                referrerpolicy="no-referrer"
                class="mx-auto h-20 sm:h-[88px] w-auto object-contain"
              />
            </a>

            @if (!fb.isSignedIn()) {
              @if (authMode() === 'signin') {
                <h1 class="mt-2.5 text-[22px] font-bold tracking-tight text-slate-950">Welcome back</h1>
                <p class="mt-0.5 text-xs sm:text-[13px] text-slate-500">Sign in to your account to continue</p>
              } @else {
                <h1 class="mt-2.5 text-[22px] font-bold tracking-tight text-slate-950">Create your account</h1>
                <p class="mt-0.5 text-xs sm:text-[13px] text-slate-500">Start building your dream store today</p>
              }
            } @else {
              <h1 class="mt-2.5 text-[22px] font-bold tracking-tight text-slate-950">Launch your store workspace</h1>
              <p class="mt-0.5 text-xs sm:text-[13px] text-slate-500">
                Set up your storefront, Store Admin PWA &amp; live courier protection
              </p>
            }
          </div>

          <!-- Warm Amber-Bordered Auth Card -->
          <div class="mt-5 rounded-2xl border border-[#f5c79b]/85 bg-white p-6 sm:p-7 shadow-[0_2px_20px_rgba(230,111,12,0.06)]">
            @if (!fb.isSignedIn()) {
              <!-- =========================================================== -->
              <!-- SIGN IN FORM (Matches Reference Screenshot 1)                -->
              <!-- =========================================================== -->
              @if (authMode() === 'signin') {
                <div>
                  <h2 class="text-base font-bold text-slate-950">Sign in</h2>
                  <p class="mt-0.5 text-xs text-slate-500">
                    Enter your email and password to access your account
                  </p>

                  <form [formGroup]="signInForm" (ngSubmit)="submitSignIn()" class="mt-5 space-y-4">
                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-800">Email</span>
                      <input
                        type="email"
                        formControlName="email"
                        autocomplete="email"
                        placeholder="name@example.com"
                        class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#e66f0c] focus:bg-white focus:outline-none transition-colors"
                      />
                    </label>

                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-800">Password</span>
                      <div class="relative mt-1.5">
                        <input
                          [type]="showSignInPassword() ? 'text' : 'password'"
                          formControlName="password"
                          autocomplete="current-password"
                          placeholder="Enter your password"
                          class="w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] pl-3.5 pr-10 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#e66f0c] focus:bg-white focus:outline-none transition-colors"
                        />
                        <button
                          type="button"
                          (click)="showSignInPassword.set(!showSignInPassword())"
                          [attr.aria-label]="showSignInPassword() ? 'Hide password' : 'Show password'"
                          class="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:text-slate-800"
                        >
                          <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                            {{ showSignInPassword() ? 'visibility_off' : 'visibility' }}
                          </mat-icon>
                        </button>
                      </div>
                    </label>

                    <div class="flex items-center justify-between gap-2 text-xs">
                      <label class="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                        <input
                          type="checkbox"
                          formControlName="rememberMe"
                          class="h-4 w-4 rounded border-slate-300 accent-[#032679]"
                        />
                        <span>Remember me</span>
                      </label>

                      <button
                        type="button"
                        (click)="sendForgotPassword()"
                        [disabled]="authBusy()"
                        class="font-semibold text-[#e66f0c] hover:text-[#c95d05] hover:underline transition-colors"
                      >
                        Forgot password?
                      </button>
                    </div>

                    @if (infoMsg()) {
                      <div class="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                        {{ infoMsg() }}
                      </div>
                    }

                    @if (errorMsg()) {
                      <div class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {{ errorMsg() }}
                      </div>
                    }

                    <button
                      type="submit"
                      [disabled]="authBusy() || signInForm.invalid"
                      class="custom-curved-btn gradient-brand w-full !min-h-[44px] text-sm disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      <app-btn-bubbles />
                      <span class="btn-content">
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">login</mat-icon>
                        <span>{{ authBusy() ? 'Signing in...' : 'Sign in' }}</span>
                      </span>
                    </button>
                  </form>

                  <!-- Divider + Google Quick Sign-In -->
                  <div class="relative my-4 flex items-center justify-center">
                    <div class="w-full border-t border-slate-200/80"></div>
                    <span class="absolute bg-white px-2.5 text-[11px] font-medium text-slate-400">or</span>
                  </div>

                  <button
                    type="button"
                    (click)="signInWithGoogle()"
                    [disabled]="authBusy()"
                    class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
                  >
                    <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <div class="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
                    Don't have an account?
                    <button
                      type="button"
                      (click)="setMode('signup')"
                      class="ml-1 font-semibold text-[#e66f0c] hover:text-[#c95d05] hover:underline"
                    >
                      Sign up
                    </button>
                  </div>
                </div>
              } @else {
                <!-- =========================================================== -->
                <!-- SIGN UP FORM (Matches Reference Screenshot 2)                -->
                <!-- =========================================================== -->
                <div>
                  <h2 class="text-base font-bold text-slate-950">Create your account</h2>
                  <p class="mt-0.5 text-xs text-slate-500">
                    Start building your dream store with {{ store.platformSettings()?.brandName || 'EcomSentrix' }}
                  </p>

                  <form [formGroup]="signUpForm" (ngSubmit)="submitSignUp()" class="mt-5 space-y-3.5">
                    <div class="grid grid-cols-2 gap-3">
                      <label class="block">
                        <span class="block text-xs font-semibold text-slate-800">First name</span>
                        <input
                          type="text"
                          formControlName="firstName"
                          autocomplete="given-name"
                          placeholder="Karim"
                          class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#e66f0c] focus:bg-white focus:outline-none transition-colors"
                        />
                      </label>

                      <label class="block">
                        <span class="block text-xs font-semibold text-slate-800">Last name</span>
                        <input
                          type="text"
                          formControlName="lastName"
                          autocomplete="family-name"
                          placeholder="Ahsan"
                          class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#e66f0c] focus:bg-white focus:outline-none transition-colors"
                        />
                      </label>
                    </div>

                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-800">Email</span>
                      <input
                        type="email"
                        formControlName="email"
                        autocomplete="email"
                        placeholder="name@example.com"
                        class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#e66f0c] focus:bg-white focus:outline-none transition-colors"
                      />
                    </label>

                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-800">Mobile Number</span>
                      <input
                        type="tel"
                        formControlName="mobile"
                        autocomplete="tel"
                        placeholder="1XXX-XXXXXX"
                        class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#e66f0c] focus:bg-white focus:outline-none transition-colors"
                      />
                      <span class="mt-1 block text-[11px] text-slate-500">
                        Start with 1 after +880. Example: 1XXXXXXXXX
                      </span>
                    </label>

                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-800">Password</span>
                      <div class="relative mt-1.5">
                        <input
                          [type]="showSignUpPassword() ? 'text' : 'password'"
                          formControlName="password"
                          autocomplete="new-password"
                          placeholder="Min 8 chars, 1 uppercase, 1 number, 1 special"
                          class="w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] pl-3.5 pr-10 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#e66f0c] focus:bg-white focus:outline-none transition-colors"
                        />
                        <button
                          type="button"
                          (click)="showSignUpPassword.set(!showSignUpPassword())"
                          [attr.aria-label]="showSignUpPassword() ? 'Hide password' : 'Show password'"
                          class="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:text-slate-800"
                        >
                          <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                            {{ showSignUpPassword() ? 'visibility_off' : 'visibility' }}
                          </mat-icon>
                        </button>
                      </div>
                      @if (signUpForm.controls.password.touched && signUpForm.controls.password.invalid) {
                        <span class="mt-1 block text-[11px] text-amber-700">
                          Use at least 8 characters with 1 uppercase, 1 number, and 1 special symbol.
                        </span>
                      }
                    </label>

                    <label class="flex items-start gap-2 pt-0.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        formControlName="agreeTerms"
                        class="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#e66f0c]"
                      />
                      <span class="leading-snug">
                        I agree to the
                        <a routerLink="/store/demo/terms" class="font-semibold text-[#e66f0c] hover:underline">Terms of Service</a>
                        and
                        <a routerLink="/store/demo/privacy-policy" class="font-semibold text-[#e66f0c] hover:underline">Privacy Policy</a>
                      </span>
                    </label>

                    @if (errorMsg()) {
                      <div class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {{ errorMsg() }}
                      </div>
                    }

                    <button
                      type="submit"
                      [disabled]="authBusy() || signUpForm.invalid"
                      class="custom-curved-btn gradient-brand w-full !min-h-[44px] text-sm disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      <app-btn-bubbles />
                      <span class="btn-content">
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">person_add</mat-icon>
                        <span>{{ authBusy() ? 'Creating account...' : 'Create account' }}</span>
                      </span>
                    </button>
                  </form>

                  <!-- Divider + Google Quick Sign-Up -->
                  <div class="relative my-4 flex items-center justify-center">
                    <div class="w-full border-t border-slate-200/80"></div>
                    <span class="absolute bg-white px-2.5 text-[11px] font-medium text-slate-400">or</span>
                  </div>

                  <button
                    type="button"
                    (click)="signInWithGoogle()"
                    [disabled]="authBusy()"
                    class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
                  >
                    <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <div class="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
                    Already have an account?
                    <button
                      type="button"
                      (click)="setMode('signin')"
                      class="ml-1 font-semibold text-[#e66f0c] hover:text-[#c95d05] hover:underline"
                    >
                      Sign in
                    </button>
                  </div>
                </div>
              }
            } @else {
              <!-- =========================================================== -->
              <!-- AUTHENTICATED: VERIFY EMAIL OR PROVISION / OPEN STORE        -->
              <!-- =========================================================== -->
              <div class="space-y-4">
                <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <div class="min-w-0">
                    <p class="font-semibold text-slate-950 truncate">
                      {{ fb.currentUser()?.displayName || 'Merchant Account' }}
                    </p>
                    <p class="text-[11px] text-slate-500 truncate">{{ fb.currentUser()?.email }}</p>
                  </div>
                  <button
                    type="button"
                    (click)="switchAccount()"
                    class="font-semibold text-[#e66f0c] hover:underline whitespace-nowrap shrink-0"
                  >
                    Switch account
                  </button>
                </div>

                @if (!fb.currentUser()?.emailVerified) {
                  <!-- Dual Verification Step: Verify Email (Required) OR Phone (Optional · Disabled) -->
                  <div class="space-y-3.5">
                    <div>
                      <h2 class="text-base font-bold text-slate-950">Verify your account</h2>
                      <p class="mt-0.5 text-xs text-slate-500">
                        Complete either Email or Phone verification to continue (the other is optional).
                      </p>
                    </div>

                    <!-- Option 1: Email Verification (Active & Required) -->
                    <div class="rounded-xl border border-[#032679]/25 bg-blue-50/40 p-4 space-y-3 text-xs">
                      <div class="flex items-start justify-between gap-2">
                        <div class="flex items-start gap-2.5 min-w-0">
                          <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#032679] text-white shrink-0">
                            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">mark_email_read</mat-icon>
                          </span>
                          <div class="min-w-0">
                            <p class="font-bold text-slate-950">Email Verification</p>
                            <p class="text-[11px] text-slate-600 truncate">{{ fb.currentUser()?.email }}</p>
                          </div>
                        </div>
                        <span class="text-[11px] font-semibold text-emerald-700 whitespace-nowrap shrink-0">Active · Required</span>
                      </div>

                      @if (fb.otpDeliveryMode() === 'FIREBASE_LINK') {
                        <p class="text-slate-600 leading-relaxed">
                          Click the verification link sent to <strong>{{ fb.currentUser()?.email }}</strong>, then press continue below.
                        </p>
                      } @else {
                        @if (fb.pendingPreviewOtp(); as demoCode) {
                          <div class="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                            <span>
                              Auto-Generated Verification Code:
                              <strong class="ml-1 font-mono text-xs tracking-widest text-slate-950">{{ demoCode }}</strong>
                            </span>
                            <button
                              type="button"
                              (click)="fillPreviewOtp(demoCode)"
                              class="font-semibold text-[#032679] hover:underline whitespace-nowrap shrink-0"
                            >
                              Fill code
                            </button>
                          </div>
                        } @else {
                          <p class="text-slate-600 leading-relaxed">
                            Enter the 6-digit verification code sent to <strong>{{ fb.currentUser()?.email }}</strong>.
                          </p>
                        }

                        <form [formGroup]="otpForm" (ngSubmit)="submitEmailOtp()" class="space-y-2.5">
                          <label class="block">
                            <span class="sr-only">6-digit verification code</span>
                            <input
                              type="text"
                              inputmode="numeric"
                              maxlength="6"
                              formControlName="code"
                              placeholder="Enter 6-digit code"
                              class="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-center font-mono text-base font-bold tracking-[0.35em] text-slate-950 placeholder:tracking-normal placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:text-slate-400 focus:border-[#032679] focus:outline-none"
                            />
                          </label>

                          @if (infoMsg()) {
                            <p class="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
                              {{ infoMsg() }}
                            </p>
                          }

                          @if (errorMsg()) {
                            <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                              {{ errorMsg() }}
                            </p>
                          }

                          <button
                            type="submit"
                            [disabled]="authBusy() || otpForm.invalid"
                            class="custom-curved-btn gradient-brand w-full !min-h-[42px] text-xs disabled:opacity-55 disabled:cursor-not-allowed"
                          >
                            <app-btn-bubbles />
                            <span class="btn-content">
                              <mat-icon class="!text-[16px] !w-4 !h-4">verified</mat-icon>
                              <span>{{ authBusy() ? 'Verifying...' : 'Verify Email & Continue' }}</span>
                            </span>
                          </button>
                        </form>
                      }

                      @if (fb.otpDeliveryMode() === 'FIREBASE_LINK') {
                        @if (infoMsg()) {
                          <p class="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
                            {{ infoMsg() }}
                          </p>
                        }
                        @if (errorMsg()) {
                          <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                            {{ errorMsg() }}
                          </p>
                        }
                        <button
                          type="button"
                          (click)="checkVerification()"
                          [disabled]="authBusy()"
                          class="custom-curved-btn gradient-brand w-full !min-h-[42px] text-xs disabled:opacity-55"
                        >
                          <app-btn-bubbles />
                          <span class="btn-content">
                            <mat-icon class="!text-[16px] !w-4 !h-4">verified</mat-icon>
                            <span>{{ authBusy() ? 'Checking...' : "I've verified — Continue" }}</span>
                          </span>
                        </button>
                      }

                      <div class="flex items-center justify-end">
                        <button
                          type="button"
                          (click)="resendVerification()"
                          [disabled]="authBusy()"
                          class="text-[11px] font-semibold text-[#032679] hover:text-[#f37700] hover:underline transition-colors"
                        >
                          {{ fb.otpDeliveryMode() === 'FIREBASE_LINK' ? 'Resend verification link' : 'Resend 6-digit code' }}
                        </button>
                      </div>
                    </div>

                    <!-- Option 2: Phone Number Verification (Optional · Temporarily Disabled until Bulk SMS is active) -->
                    <div
                      aria-disabled="true"
                      class="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 opacity-60 select-none text-xs"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-200 text-slate-500 shrink-0">
                            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">sms</mat-icon>
                          </span>
                          <div class="min-w-0">
                            <p class="font-bold text-slate-700">Phone Number Verification</p>
                            <p class="text-[11px] font-mono text-slate-500 truncate">
                              {{ fb.currentUser()?.phoneNumber || storeForm.controls.ownerPhone.value || '01XXXXXXXXX' }}
                            </p>
                          </div>
                        </div>
                        <span class="text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">Optional · Disabled</span>
                      </div>
                      <p class="mt-2 text-[11px] text-slate-500">
                        SMS OTP requires Bulk SMS gateway configuration. Confirm your Email above to complete verification.
                      </p>
                      <button
                        type="button"
                        disabled
                        class="mt-2.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-400 cursor-not-allowed"
                      >
                        Send SMS OTP (Coming Soon)
                      </button>
                    </div>
                  </div>
                } @else {
                  <!-- Existing Stores / Super Admin Quick Links -->
                  @if (fb.isSuperAdmin() || store.myTenants().length > 0) {
                    <div class="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2">
                      <p class="text-xs font-semibold text-emerald-900">
                        {{ store.myTenants().length > 0 ? 'Your existing workspace(s)' : 'Super Admin access detected' }}
                      </p>
                      <div class="flex flex-wrap gap-2">
                        @if (fb.isSuperAdmin()) {
                          <a
                            routerLink="/super-admin"
                            class="inline-flex items-center gap-1.5 rounded-lg bg-[#032679] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4">admin_panel_settings</mat-icon>
                            <span>Super Admin</span>
                          </a>
                        }
                        @for (t of store.myTenants(); track t.id) {
                          <button
                            type="button"
                            (click)="openExistingStore(t.id)"
                            class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-emerald-50"
                          >
                            <mat-icon class="!text-[15px] !w-4 !h-4 text-emerald-700">store</mat-icon>
                            <span>Open {{ t.name }}</span>
                          </button>
                        }
                      </div>
                    </div>
                  }

                  <!-- Store Provisioning Form -->
                  <form [formGroup]="storeForm" (ngSubmit)="submitStore()" class="space-y-3.5">
                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-800">Store / Brand Name</span>
                      <input
                        type="text"
                        formControlName="storeName"
                        (input)="syncSlug()"
                        placeholder="e.g. Dhaka Loom Studio"
                        class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3.5 py-2.5 text-sm text-slate-950 focus:border-[#e66f0c] focus:bg-white focus:outline-none"
                      />
                    </label>

                    <label class="block">
                      <span class="block text-xs font-semibold text-slate-800">Store URL Slug</span>
                      <div class="mt-1.5 flex items-center rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3 focus-within:border-[#e66f0c] focus-within:bg-white">
                        <span class="text-xs text-slate-500 shrink-0">/store/</span>
                        <input
                          type="text"
                          formControlName="slug"
                          placeholder="dhaka-loom"
                          class="w-full bg-transparent py-2.5 pl-1 text-sm font-mono text-slate-950 focus:outline-none"
                        />
                      </div>
                    </label>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label class="block">
                        <span class="block text-xs font-semibold text-slate-800">Owner Mobile</span>
                        <input
                          type="tel"
                          formControlName="ownerPhone"
                          placeholder="017XXXXXXXX"
                          class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3 py-2.5 text-sm font-mono text-slate-950 focus:border-[#e66f0c] focus:bg-white focus:outline-none"
                        />
                      </label>

                      <label class="block">
                        <span class="block text-xs font-semibold text-slate-800">Plan / Package</span>
                        <select
                          formControlName="packageId"
                          (change)="onPackageChanged($any($event.target).value)"
                          class="mt-1.5 w-full rounded-lg border border-slate-200/90 bg-[#f4f5f7] px-3 py-2.5 text-sm text-slate-950 focus:border-[#e66f0c] focus:bg-white focus:outline-none"
                        >
                          @if (store.freeTrialEnabled()) {
                            <option value="__trial__">
                              Free Trial ({{ store.trialDays() }} Days) — ৳0 Today
                            </option>
                          }
                          @for (pkg of store.packages(); track pkg.id) {
                            <option [value]="pkg.id">
                              {{ pkg.name }}{{ pkg.nameBn ? ' (' + pkg.nameBn + ')' : '' }} — ৳{{ pkg.monthlyPriceBdt | number }}/mo
                            </option>
                          }
                          @if (store.packages().length === 0) {
                            <option value="starter">Starter Store — ৳499/mo</option>
                          }
                        </select>
                      </label>
                    </div>

                    <!-- Dynamic Free Trial vs Paid Subscription Package Summary & Payment Panel -->
                    @if (isSelectedPkgFreeTrial()) {
                      <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                          <span class="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                            <mat-icon class="!text-[16px] !w-4 !h-4 text-emerald-600">verified</mat-icon>
                            <span>{{ store.trialDays() }}-Day Free Trial ({{ selectedPkg()?.name || 'Starter' }})</span>
                          </span>
                          <span class="font-mono font-bold text-emerald-800">৳0 Today</span>
                        </div>
                        <p class="text-[11px] text-emerald-800/90 leading-relaxed">
                          Instant activation with no upfront payment. Includes {{ selectedPkg()?.featureKeys?.length || 6 }} starter modules for {{ store.trialDays() }} days; renew or upgrade anytime from Billing.
                        </p>
                      </div>
                    } @else {
                      <div class="rounded-xl border border-amber-300 bg-amber-50/75 p-3.5 text-xs space-y-3">
                        <!-- Styled Paid Package Summary Header -->
                        <div class="flex items-start justify-between gap-2.5 rounded-lg border border-amber-200/90 bg-white p-3">
                          <div class="flex items-center gap-2.5 min-w-0">
                            <span class="gradient-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white shadow-xs">
                              <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">{{ selectedPkgVisual().icon }}</mat-icon>
                            </span>
                            <div class="min-w-0">
                              <p class="font-bold text-slate-950 truncate">
                                {{ selectedPkg()?.name || selectedPackageId() }}
                                <span class="ml-1 text-[11px] font-medium text-slate-500">{{ selectedPkgVisual().nameBn }}</span>
                              </p>
                              <p class="text-[11px] text-slate-500">
                                {{ selectedPkg()?.featureKeys?.length || 0 }} modules · {{ selectedCyclePricing().days }} days validity
                              </p>
                            </div>
                          </div>
                          <div class="text-right shrink-0">
                            <p class="font-mono text-sm font-extrabold text-[#032679] tabular-nums">
                              ৳{{ selectedCyclePricing().totalBdt | number }}
                            </p>
                            @if (selectedCyclePricing().discountPct > 0) {
                              <p class="text-[10px] font-bold text-emerald-700">Save {{ selectedCyclePricing().discountPct }}%</p>
                            } @else {
                              <p class="text-[10px] text-slate-500">1 month</p>
                            }
                          </div>
                        </div>

                        <!-- Billing Cycle Switcher -->
                        <div class="grid grid-cols-4 gap-1.5">
                          @for (cycle of billingCycles; track cycle) {
                            <button
                              type="button"
                              (click)="selectedBillingCycle.set(cycle)"
                              [class]="
                                'rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-all ' +
                                (selectedBillingCycle() === cycle
                                  ? 'border-[#032679] bg-[#032679] text-white shadow-xs'
                                  : 'border-amber-200 bg-white text-slate-700 hover:border-amber-400')
                              "
                            >
                              @if (cycle === 12) {
                                1 Year
                              } @else if (cycle === 6) {
                                6m -10%
                              } @else if (cycle === 3) {
                                3m -5%
                              } @else {
                                1 Month
                              }
                            </button>
                          }
                        </div>

                        <div class="rounded-lg border border-amber-200/90 bg-white px-3 py-2 text-[11px] text-slate-700 space-y-0.5">
                          <p>
                            <strong class="text-slate-900">bKash (Send Money):</strong>
                            <span class="ml-1 font-mono font-semibold text-[#032679]">{{ store.platformSettings()?.manualBkashNumber || '01700-000111' }}</span>
                          </p>
                          <p>
                            <strong class="text-slate-900">Nagad (Send Money):</strong>
                            <span class="ml-1 font-mono font-semibold text-[#032679]">{{ store.platformSettings()?.manualNagadNumber || '01800-000222' }}</span>
                          </p>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label class="block">
                            <span class="block text-[11px] font-semibold text-slate-800">Payment Method</span>
                            <select
                              formControlName="paymentMethod"
                              class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-950 focus:border-[#032679] focus:outline-none"
                            >
                              <option value="BKASH_MANUAL">bKash Manual</option>
                              <option value="NAGAD_MANUAL">Nagad Manual</option>
                              <option value="BANK_TRANSFER">Bank Transfer</option>
                            </select>
                          </label>
                          <label class="block">
                            <span class="block text-[11px] font-semibold text-slate-800">Sender Mobile</span>
                            <input
                              type="tel"
                              formControlName="senderPhone"
                              placeholder="01XXXXXXXXX"
                              class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-950 focus:border-[#032679] focus:outline-none"
                            />
                          </label>
                        </div>

                        <label class="block">
                          <span class="block text-[11px] font-semibold text-slate-800">Transaction ID (TrxID)</span>
                          <input
                            type="text"
                            formControlName="trxId"
                            placeholder="e.g. BKH8923X91"
                            class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono uppercase text-slate-950 focus:border-[#032679] focus:outline-none"
                          />
                        </label>
                      </div>
                    }

                    <label class="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
                      <input type="checkbox" formControlName="seedSampleCatalog" class="mt-0.5 rounded border-slate-300 accent-[#e66f0c]" />
                      <span>
                        <strong class="block text-slate-950">Pre-populate starter products &amp; sample orders</strong>
                        Includes 3 studio products &amp; 2 test orders so you can test Fraud Check &amp; Storefront right away.
                      </span>
                    </label>

                    @if (errorMsg()) {
                      <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{{ errorMsg() }}</p>
                    }

                    <button
                      type="submit"
                      [disabled]="submitting() || storeForm.invalid"
                      class="custom-curved-btn gradient-brand w-full !min-h-[44px] text-sm disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      <app-btn-bubbles />
                      <span class="btn-content">
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ isSelectedPkgFreeTrial() ? 'rocket_launch' : 'payments' }}</mat-icon>
                        <span>
                          @if (submitting()) {
                            Provisioning Store...
                          } @else if (isSelectedPkgFreeTrial()) {
                            Start {{ store.trialDays() }}-Day Free Trial &amp; Open Admin
                          } @else {
                            Submit Subscription Fee (৳{{ selectedCyclePricing().totalBdt | number }}) &amp; Continue
                          }
                        </span>
                      </span>
                    </button>

                    @if (!isSelectedPkgFreeTrial()) {
                      <button
                        type="button"
                        (click)="enterLockedDashboard()"
                        class="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-500">lock_open</mat-icon>
                        <span>Explore Dashboard Overview First (Locked Mode)</span>
                      </button>
                    }
                  </form>
                }
              </div>
            }
          </div>
        </div>
      </main>
    </div>
  `,
})
export class SignupPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  readonly fb = inject(FirebaseService);
  readonly store = inject(SaasStoreService);

  readonly authMode = signal<AuthMode>('signup');
  readonly authBusy = signal(false);
  readonly submitting = signal(false);
  readonly errorMsg = signal<string | null>(null);
  readonly infoMsg = signal<string | null>(null);
  readonly showSignInPassword = signal(false);
  readonly showSignUpPassword = signal(false);

  readonly activeSlideIndex = signal(0);
  readonly sliderPaused = signal(false);
  readonly miniBarHeights = [38, 62, 48, 86, 54, 72, 92, 64];

  readonly slides: AuthSlide[] = [
    {
      id: 0,
      variant: 'overview',
      bgClass: 'bg-gradient-to-br from-[#d7e3ff] via-[#e4e6ff] to-[#f4f6ff]',
      headlineTop: 'আপনার ব্যবসার সহজ সমাধান',
      headlineBrand: 'EcomSentrix',
      headlineSuffix: '-এ',
      subtitle: 'Report, Product, Order ও Stock সবকিছু সহজে Manage করুন Mobile বা Computer থেকে।',
      layout: 'headline-top',
    },
    {
      id: 1,
      variant: 'desktop',
      bgClass: 'bg-gradient-to-br from-[#8b7df6]/55 via-[#c4bcff]/70 to-[#f2f0ff]',
      headlineTop: 'আপনার ব্যবসার সহজ সমাধান',
      headlineBrand: 'EcomSentrix',
      headlineSuffix: '-এ',
      subtitle: 'লাইভ কুরিয়ার ফ্রড চেক, Meta Pixel Isolate এবং ১-ক্লিক কুরিয়ার বুকিং এক প্ল্যাটফর্মেই।',
      layout: 'headline-bottom',
    },
    {
      id: 2,
      variant: 'storefront',
      bgClass: 'bg-gradient-to-br from-[#dbeafe] via-[#e0e7ff] to-[#fef3c7]/55',
      headlineTop: 'কোনো কোডিং ছাড়াই তৈরি করুন',
      headlineBrand: 'EcomSentrix',
      headlineSuffix: ' স্টোর',
      subtitle: 'Plug & Play থিম স্টুডিও, ১-পেজ ল্যান্ডিং ফানেল এবং বাংলা ফন্ট নিয়ে শুরু করুন আজই।',
      layout: 'headline-bottom',
    },
  ];

  readonly currentSlide = computed(() => this.slides[this.activeSlideIndex()] ?? this.slides[0]);

  readonly signInForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    rememberMe: [true],
  });

  readonly signUpForm = this.formBuilder.nonNullable.group({
    firstName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    lastName: ['', [Validators.required, Validators.minLength(1), Validators.maxLength(40)]],
    email: ['', [Validators.required, Validators.email]],
    mobile: ['', [Validators.required, bdMobileValidator]],
    password: ['', [Validators.required, strongPasswordValidator]],
    agreeTerms: [false, [Validators.requiredTrue]],
  });

  readonly otpForm = this.formBuilder.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  readonly billingCycles: BillingCycleMonths[] = [1, 3, 6, 12];
  readonly selectedBillingCycle = signal<BillingCycleMonths>(1);
  readonly selectedPackageId = signal<string>('__trial__');
  readonly isSelectedPkgFreeTrial = computed(
    () => this.store.freeTrialEnabled() && this.selectedPackageId() === '__trial__',
  );
  readonly selectedPkg = computed(() => {
    const id = this.selectedPackageId();
    if (id === '__trial__') {
      return (
        this.store.packages().find((p) => p.id === this.store.trialPackageId()) ??
        this.store.packages()[0]
      );
    }
    return this.store.packages().find((p) => p.id === id) ?? this.store.packages()[0];
  });
  readonly selectedPkgVisual = computed(() => resolvePackageVisual(this.selectedPkg()));
  readonly selectedCyclePricing = computed(() =>
    computeCyclePricing(this.selectedPkg(), this.selectedBillingCycle()),
  );

  readonly storeForm = this.formBuilder.nonNullable.group({
    storeName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    slug: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(64)]],
    ownerPhone: ['01711000000', [Validators.required]],
    packageId: ['__trial__', [Validators.required]],
    seedSampleCatalog: [true],
    paymentMethod: ['BKASH_MANUAL' as 'BKASH_MANUAL' | 'NAGAD_MANUAL' | 'BANK_TRANSFER'],
    senderPhone: [''],
    trxId: [''],
  });

  ngOnInit(): void {
    const routeMode = this.route.snapshot.data['mode'] as AuthMode | undefined;
    const queryMode = this.route.snapshot.queryParamMap.get('mode');
    if (queryMode === 'signin' || routeMode === 'signin') {
      this.authMode.set('signin');
    } else {
      this.authMode.set('signup');
    }

    const pkgParam = this.route.snapshot.queryParamMap.get('package');
    const initialPkg = pkgParam
      ? pkgParam
      : this.store.freeTrialEnabled()
        ? '__trial__'
        : this.store.packages()[0]?.id || 'starter';
    this.storeForm.patchValue({ packageId: initialPkg });
    this.selectedPackageId.set(initialPkg);

    if (isPlatformBrowser(this.platformId)) {
      const timer = window.setInterval(() => {
        if (!this.sliderPaused()) {
          this.activeSlideIndex.update((i) => (i + 1) % this.slides.length);
        }
      }, 5500);
      this.destroyRef.onDestroy(() => window.clearInterval(timer));
    }
  }

  onPackageChanged(pkgId: string): void {
    this.selectedPackageId.set(pkgId);
    this.errorMsg.set(null);
  }

  async enterLockedDashboard(): Promise<void> {
    await this.router.navigateByUrl('/admin/dashboard');
  }

  setMode(mode: AuthMode): void {
    this.authMode.set(mode);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
  }

  goToSlide(idx: number): void {
    this.activeSlideIndex.set(idx);
  }

  prevSlide(): void {
    this.activeSlideIndex.update((i) => (i - 1 + this.slides.length) % this.slides.length);
  }

  nextSlide(): void {
    this.activeSlideIndex.update((i) => (i + 1) % this.slides.length);
  }

  syncSlug(): void {
    const name = this.storeForm.controls.storeName.value;
    const clean = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    this.storeForm.controls.slug.setValue(clean);
  }

  async submitSignIn(): Promise<void> {
    if (this.signInForm.invalid || this.authBusy()) return;
    this.authBusy.set(true);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    try {
      const { email, password, rememberMe } = this.signInForm.getRawValue();
      const user = await this.fb.signInWithEmail(email, password, rememberMe);
      if (user) {
        const demoCode = this.fb.pendingPreviewOtp();
        if (demoCode && !user.emailVerified) {
          this.otpForm.reset({ code: demoCode });
        }
        this.toast.show('Signed in', `Welcome back, ${user.displayName || user.email}`, 'success');
        if (this.fb.isSuperAdmin()) {
          await this.router.navigateByUrl('/super-admin');
        }
      }
    } catch (err) {
      this.errorMsg.set(this.fb.formatAuthError(err));
    } finally {
      this.authBusy.set(false);
    }
  }

  async submitSignUp(): Promise<void> {
    if (this.signUpForm.invalid || this.authBusy()) return;
    this.authBusy.set(true);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    try {
      const { firstName, lastName, email, mobile, password } = this.signUpForm.getRawValue();
      const cleanDigits = mobile.replace(/\D/g, '');
      const bdPhone = cleanDigits.startsWith('880')
        ? '0' + cleanDigits.slice(3)
        : cleanDigits.startsWith('0')
          ? cleanDigits
          : '0' + cleanDigits;
      this.storeForm.patchValue({ ownerPhone: bdPhone });

      await this.fb.signUpWithEmail({
        firstName,
        lastName,
        email,
        mobile: bdPhone,
        password,
      });
      this.otpForm.reset({ code: this.fb.pendingPreviewOtp() ?? '' });
      this.toast.show(
        'Account created',
        'Temporary verification code generated — verify to launch your store.',
        'success',
      );
    } catch (err) {
      this.errorMsg.set(this.fb.formatAuthError(err));
    } finally {
      this.authBusy.set(false);
    }
  }

  fillPreviewOtp(code: string): void {
    this.otpForm.controls.code.setValue(code);
  }

  async submitEmailOtp(): Promise<void> {
    if (this.otpForm.invalid || this.authBusy()) return;
    this.authBusy.set(true);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    try {
      await this.fb.verifyEmailOtp(this.otpForm.controls.code.value);
      this.otpForm.reset({ code: '' });
      this.toast.show('Email verified!', 'Your account is verified. Launch your store now.', 'success');
    } catch (err) {
      this.errorMsg.set(this.fb.formatAuthError(err));
    } finally {
      this.authBusy.set(false);
    }
  }

  async sendForgotPassword(): Promise<void> {
    const email = this.signInForm.controls.email.value.trim();
    if (!email || this.signInForm.controls.email.invalid) {
      this.errorMsg.set('Enter your email address first, then click Forgot password.');
      return;
    }
    this.authBusy.set(true);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    try {
      await this.fb.resetPassword(email);
      this.infoMsg.set(`Password reset link sent to ${email}. Check your inbox.`);
    } catch (err) {
      this.errorMsg.set(this.fb.formatAuthError(err));
    } finally {
      this.authBusy.set(false);
    }
  }

  async signInWithGoogle(): Promise<void> {
    if (this.authBusy()) return;
    this.authBusy.set(true);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    try {
      await this.fb.signInWithGoogle();
    } catch (err) {
      this.errorMsg.set(this.fb.formatAuthError(err));
    } finally {
      this.authBusy.set(false);
    }
  }

  async checkVerification(): Promise<void> {
    this.authBusy.set(true);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    try {
      const user = await this.fb.reloadCurrentUser();
      if (user?.emailVerified) {
        this.toast.show('Email verified!', 'You can now launch your store workspace.', 'success');
      } else {
        this.errorMsg.set('Email is not verified yet. Please click the verification link in your inbox first.');
      }
    } catch (err) {
      this.errorMsg.set(this.fb.formatAuthError(err));
    } finally {
      this.authBusy.set(false);
    }
  }

  async resendVerification(): Promise<void> {
    this.authBusy.set(true);
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    try {
      await this.fb.sendVerificationEmail();
      this.infoMsg.set('Verification email resent! Please check your inbox and spam folder.');
    } catch (err) {
      this.errorMsg.set(this.fb.formatAuthError(err));
    } finally {
      this.authBusy.set(false);
    }
  }

  async switchAccount(): Promise<void> {
    this.errorMsg.set(null);
    this.infoMsg.set(null);
    await this.fb.signOut();
  }

  async openExistingStore(tenantId: string): Promise<void> {
    const found = this.store.myTenants().find((t) => t.id === tenantId);
    if (found) {
      this.store.selectActiveTenant(found);
      await this.router.navigateByUrl('/admin/dashboard');
    }
  }

  async submitStore(): Promise<void> {
    if (this.storeForm.invalid || this.submitting()) return;
    const v = this.storeForm.getRawValue();
    const isTrial = this.store.freeTrialEnabled() && v.packageId === '__trial__';
    const resolvedPackageId = isTrial ? this.store.trialPackageId() : v.packageId;
    const cycleMonths = this.selectedBillingCycle();
    const payable = this.selectedCyclePricing().totalBdt;

    if (!isTrial && v.trxId.trim().length < 4) {
      this.errorMsg.set(
        `Please enter your bKash/Nagad/Bank Transaction ID (min 4 characters) for the ৳${payable.toLocaleString()} subscription fee.`,
      );
      return;
    }

    this.submitting.set(true);
    this.errorMsg.set(null);
    try {
      if (this.store.packages().length === 0 && this.fb.isSuperAdmin()) {
        try {
          await this.store.bootstrapPlatformCatalog();
        } catch {
          // Continue with default packages / server store fallback if Firestore rules are not deployed yet
        }
      }
      const tenant = await this.store.createStore({
        storeName: v.storeName,
        slugInput: v.slug,
        packageId: resolvedPackageId,
        ownerPhone: v.ownerPhone,
        seedSampleCatalog: v.seedSampleCatalog,
        isFreeTrial: isTrial,
        billingCycleMonths: isTrial ? 1 : cycleMonths,
        payment: isTrial
          ? undefined
          : {
              paymentMethod: v.paymentMethod,
              senderPhone: v.senderPhone.trim() || v.ownerPhone.trim(),
              trxId: v.trxId.trim(),
            },
      });
      if (isTrial) {
        this.toast.show('Free Trial Activated!', `${tenant.name} is live at /store/${tenant.slug}`, 'success');
      } else {
        this.toast.show(
          'Subscription Payment Submitted',
          `${tenant.name} is awaiting Super Admin verification. Overview & Billing are open while modules unlock upon approval.`,
          'default',
        );
      }
      await this.router.navigateByUrl('/admin/dashboard');
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Unable to create store.');
    } finally {
      this.submitting.set(false);
    }
  }
}
