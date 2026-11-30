import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CustomDeliveryZone } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { BtnBubbles } from '../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../services/tenant-admin.service';
import { BD_DISTRICTS, MAINTENANCE_PRESETS } from './manage-shop/bd-districts';
import { ManageShopDomainTab } from './manage-shop/manage-shop-domain-tab';
import { ManageShopIntegrationsTab } from './manage-shop/manage-shop-integrations-tab';
import { ManageShopPoliciesTab } from './manage-shop/manage-shop-policies-tab';

type ManageShopTab = 'settings' | 'domain' | 'integrations' | 'policies';

@Component({
  selector: 'app-admin-general-settings-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatIconModule,
    DecimalPipe,
    BtnBubbles,
    ManageShopDomainTab,
    ManageShopIntegrationsTab,
    ManageShopPoliciesTab,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeModals()',
  },
  template: `
    <div class="space-y-6">
      <!-- Page Header -->
      @if (saas.activeTenant(); as tenant) {
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div class="min-w-0">
            <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {{ i18n.bi('Manage Shop', 'ম্যানেজ শপ') }}
            </h1>
            <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-neutral-400">
              <span>{{ i18n.bi('Manage your store profile, delivery zones, domain, integrations, and policies.', 'আপনার স্টোরের প্রোফাইল, ডেলিভারি জোন, ডোমেইন, ইন্টিগ্রেশন ও পলিসি পরিচালনা করুন।') }}</span>
              <span aria-hidden="true">·</span>
              <span class="font-semibold text-slate-800 dark:text-neutral-200">{{ tenant.packageName || tenant.packageId }}</span>
              <span aria-hidden="true">·</span>
              <span class="font-mono tabular-nums">
                @if (saas.activeSubscriptionLifecycle().isLocked) {
                  {{ i18n.bi('Expired', 'মেয়াদ শেষ') }}
                } @else if (saas.activeSubscriptionLifecycle().inGracePeriod) {
                  {{ i18n.bi('Grace', 'গ্রেস') }} {{ saas.activeSubscriptionLifecycle().graceDaysLeft }}d
                } @else {
                  {{ saas.activeSubscriptionLifecycle().daysLeft }} {{ i18n.t('hub.days_left') }}
                }
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <a
              [routerLink]="['/store', tenant.slug]"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">storefront</mat-icon>
              <span>{{ i18n.bi('Visit Store', 'স্টোর দেখুন') }}</span>
            </a>
            <a
              routerLink="/admin/billing"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">workspace_premium</mat-icon>
              <span>{{ i18n.bi('Plan & Features', 'প্যাকেজ ও ফিচার') }}</span>
            </a>
          </div>
        </div>
      }

      <!-- 4-Tab Horizontal Navigation Bar -->
      <div
        role="tablist"
        aria-label="Manage Shop sections"
        class="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-1.5"
      >
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'settings'"
          (click)="selectTab('settings')"
          [class]="tabBtnClass('settings')"
        >
          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] shrink-0">tune</mat-icon>
          <span>{{ i18n.bi('Settings', 'সেটিংস') }}</span>
        </button>

        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'domain'"
          (click)="selectTab('domain')"
          [class]="tabBtnClass('domain')"
        >
          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] shrink-0">language</mat-icon>
          <span>{{ i18n.bi('Domain', 'ডোমেইন') }}</span>
          @if (!hasFeature('custom_domain')) {
            <mat-icon class="!text-[13px] !w-3.5 !h-3.5 text-amber-500 shrink-0">lock</mat-icon>
          }
        </button>

        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'integrations'"
          (click)="selectTab('integrations')"
          [class]="tabBtnClass('integrations')"
        >
          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] shrink-0">hub</mat-icon>
          <span>{{ i18n.bi('Integrations', 'ইন্টিগ্রেশন') }}</span>
        </button>

        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'policies'"
          (click)="selectTab('policies')"
          [class]="tabBtnClass('policies')"
        >
          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] shrink-0">description</mat-icon>
          <span>{{ i18n.bi('Policies', 'পলিসি') }}</span>
        </button>
      </div>

      <!-- TAB CONTENT ROUTER -->
      @switch (activeTab()) {
        <!-- ================================================================ -->
        <!-- TAB 1: SETTINGS (2x2 Modular Workspace + Operations Defaults)    -->
        <!-- ================================================================ -->
        @case ('settings') {
          <div class="space-y-6">
            <!-- Top Row: Store Profile (Left) + Checkout & Tax (Right) -->
            <div class="grid gap-6 lg:grid-cols-12 items-start">
              <!-- CARD 1: Store Profile -->
              <form
                [formGroup]="profileForm"
                (ngSubmit)="saveProfile()"
                class="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-5 text-xs"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-2.5">
                    <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">storefront</mat-icon>
                    <div>
                      <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Store profile', 'স্টোর প্রোফাইল') }}
                      </h2>
                      <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('The name, logo and contact details your customers see.', 'কাস্টমাররা যে নাম, লোগো এবং যোগাযোগের তথ্য দেখবে।') }}
                      </p>
                    </div>
                  </div>
                  <span class="text-[11px] font-semibold text-slate-600 dark:text-neutral-300 whitespace-nowrap shrink-0">
                    {{ profileForm.controls.name.value.trim() ? i18n.bi('Named', 'নাম যুক্ত') : i18n.bi('Incomplete', 'অসম্পূর্ণ') }}
                  </span>
                </div>

                <!-- Logo & Hybrid Favicon Upload Row -->
                <div class="grid gap-3 sm:grid-cols-12">
                  <!-- Store Logo -->
                  <div class="sm:col-span-7 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/70 dark:bg-white/[0.03] p-4 flex items-center gap-3.5">
                    <div class="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06]">
                      @if (logoDataUrl()) {
                        <img
                          [src]="logoDataUrl()"
                          [alt]="profileForm.controls.name.value || 'Store logo'"
                          referrerpolicy="no-referrer"
                          class="h-full w-full object-cover"
                        />
                      } @else {
                        <mat-icon class="!text-[26px] !w-6.5 !h-6.5 text-slate-400 dark:text-neutral-500">image</mat-icon>
                      }
                    </div>

                    <div class="flex-1 min-w-0 space-y-1.5">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <label class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-3 py-1.5 text-[11.5px] font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/15 transition-colors whitespace-nowrap">
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">upload</mat-icon>
                          <span>{{ logoDataUrl() ? i18n.bi('Change logo', 'লোগো বদলান') : i18n.bi('Upload logo', 'লোগো আপলোড') }}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            (change)="onLogoSelected($event)"
                            class="sr-only"
                          />
                        </label>
                        @if (logoDataUrl()) {
                          <button
                            type="button"
                            (click)="removeLogo()"
                            class="inline-flex items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_outline</mat-icon>
                            <span>{{ i18n.bi('Remove', 'মুছুন') }}</span>
                          </button>
                        }
                      </div>
                      <p class="text-[10.5px] text-slate-500 dark:text-neutral-400 leading-snug">
                        {{ i18n.bi('Square logo (512×512px). Shown in header, checkout & receipts.', 'বর্গাকার লোগো (৫১২×৫১২px)। হেডার, চেকআউট ও রসিদে দেখা যাবে।') }}
                      </p>
                    </div>
                  </div>

                  <!-- Browser Tab Favicon (Hybrid Fallback to Logo) -->
                  <div class="sm:col-span-5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/70 dark:bg-white/[0.03] p-4 flex items-center gap-3">
                    <div class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06]">
                      @if (effectiveFaviconPreview()) {
                        <img
                          [src]="effectiveFaviconPreview()"
                          alt="Store favicon preview"
                          referrerpolicy="no-referrer"
                          class="h-8 w-8 rounded object-cover"
                        />
                      } @else {
                        <mat-icon class="!text-[22px] !w-5.5 !h-5.5 text-slate-400 dark:text-neutral-500">public</mat-icon>
                      }
                    </div>

                    <div class="flex-1 min-w-0 space-y-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <label class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/15 transition-colors whitespace-nowrap">
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">tab</mat-icon>
                          <span>{{ faviconDataUrl() ? i18n.bi('Change favicon', 'ফেভিকন বদলান') : i18n.bi('Favicon', 'ফেভিকন') }}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/x-icon,image/svg+xml"
                            (change)="onFaviconSelected($event)"
                            class="sr-only"
                          />
                        </label>
                        @if (faviconDataUrl()) {
                          <button
                            type="button"
                            (click)="removeFavicon()"
                            class="inline-flex items-center rounded-lg px-1.5 py-1 text-[10.5px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                            [title]="i18n.bi('Reset to store logo', 'লোগোতে ফিরিয়ে আনুন')"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">close</mat-icon>
                          </button>
                        }
                      </div>
                      <p class="text-[10.5px] text-slate-500 dark:text-neutral-400 leading-snug">
                        @if (faviconDataUrl()) {
                          {{ i18n.bi('Custom 64×64px browser tab icon active.', 'কাস্টম ৬৪×৬৪px ব্রাউজার ট্যাব আইকন চালু আছে।') }}
                        } @else if (logoDataUrl()) {
                          {{ i18n.bi('Auto-using store logo as browser tab icon.', 'স্টোরের লোগো স্বয়ংক্রিয়ভাবে ফেভিকন হিসেবে ব্যবহৃত হচ্ছে।') }}
                        } @else {
                          {{ i18n.bi('64×64px tab icon (auto-uses logo if empty).', '৬৪×৬৪px ট্যাব আইকন (খালি থাকলে লোগো ব্যবহার হবে)।') }}
                        }
                      </p>
                    </div>
                  </div>
                </div>

                <!-- Form Grid -->
                <div class="grid gap-4 sm:grid-cols-2">
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Shop name', 'শপের নাম') }}</span>
                    <input
                      formControlName="name"
                      maxlength="80"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                    />
                  </label>

                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Contact email', 'কন্টাক্ট ইমেইল') }}</span>
                    <input
                      formControlName="contactEmail"
                      type="email"
                      maxlength="120"
                      placeholder="support@yourstore.com"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                    />
                    <span class="mt-1 block text-[11px] font-normal text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Shown to customers for support. Defaults to owner email if empty.', 'সাপোর্টের জন্য কাস্টমারদের দেখানো হয়। খালি থাকলে ওনার ইমেইল ব্যবহৃত হবে।') }}
                    </span>
                  </label>

                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span class="flex items-center justify-between">
                      <span>{{ i18n.bi('Shop description', 'শপের বিবরণ') }}</span>
                      <span class="font-mono text-[10.5px] font-normal tabular-nums text-slate-400 dark:text-neutral-500">
                        {{ profileForm.controls.description.value.length }}/200
                      </span>
                    </span>
                    <textarea
                      formControlName="description"
                      rows="3"
                      maxlength="200"
                      [placeholder]="i18n.bi('Short description of your store and products...', 'আপনার স্টোর ও পণ্যের সংক্ষিপ্ত বিবরণ...')"
                      class="mt-1.5 w-full resize-none rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                    ></textarea>
                  </label>

                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Phone number', 'ফোন নম্বর') }}</span>
                    <input
                      formControlName="phoneNumber"
                      type="tel"
                      maxlength="24"
                      placeholder="+880 1712-345678"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                    />
                    <span class="mt-1 block text-[11px] font-normal text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Customer hotline for order inquiries and support.', 'অর্ডার ও সাপোর্টের জন্য কাস্টমার হটলাইন।') }}
                    </span>
                  </label>
                </div>

                <!-- Card Footer -->
                <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-white/10">
                  <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ profileDirty() ? i18n.bi('Unsaved changes', 'অসংরক্ষিত পরিবর্তন রয়েছে') : i18n.bi('All changes saved', 'সব পরিবর্তন সংরক্ষিত') }}
                  </span>
                  <button
                    type="submit"
                    [disabled]="savingProfile() || profileForm.invalid"
                    class="custom-curved-btn gradient-brand min-h-[38px] px-5 text-xs disabled:opacity-55 whitespace-nowrap"
                  >
                    <app-btn-bubbles />
                    <span class="btn-content">
                      <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                      <span>{{ savingProfile() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save profile', 'প্রোফাইল সেভ করুন') }}</span>
                    </span>
                  </button>
                </div>
              </form>

              <!-- CARD 2: Checkout & Tax -->
              <form
                [formGroup]="taxForm"
                (ngSubmit)="saveTaxRate()"
                class="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-5 text-xs"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-2.5">
                    <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">verified_user</mat-icon>
                    <div>
                      <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Checkout & tax', 'চেকআউট ও ভ্যাট/ট্যাক্স') }}
                      </h2>
                      <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('What a guest has to confirm, and what is added to their total.', 'অর্ডারের আগে কাস্টমার যা কনফার্ম করবে এবং অর্ডারে যোগ হওয়া ট্যাক্স।') }}
                      </p>
                    </div>
                  </div>
                  <span class="font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-neutral-300 whitespace-nowrap shrink-0">
                    {{ currentTaxRate() > 0 ? ('VAT ' + currentTaxRate() + '%') : i18n.bi('No tax', 'ট্যাক্স নেই') }}
                  </span>
                </div>

                <!-- Phone Verification Section -->
                <div class="space-y-3 border-b border-slate-100 dark:border-white/10 pb-5">
                  <div class="flex items-center justify-between gap-2">
                    <p class="font-bold text-slate-900 dark:text-white">
                      {{ i18n.bi('Phone verification', 'ফোন ভেরিফিকেশন (OTP)') }}
                    </p>
                    <span class="text-[11px] text-slate-400 dark:text-neutral-500">
                      {{ i18n.bi('Saves instantly', 'তাৎক্ষণিক সেভ হয়') }}
                    </span>
                  </div>
                  <p class="text-[11.5px] text-slate-500 dark:text-neutral-400">
                    {{ i18n.bi('Ask guests to confirm their phone number via SMS OTP before placing an order.', 'গেস্ট অর্ডারের আগে এসএমএস ওটিপি দিয়ে মোবাইল নম্বর যাচাই বাধ্যতামূলক করুন।') }}
                  </p>

                  @if (!hasFeature('sms_gateway')) {
                    <div class="rounded-xl border border-amber-200 dark:border-amber-400/25 bg-amber-50/80 dark:bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2.5">
                      <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                        <mat-icon class="!text-[15px] !w-4 !h-4">lock</mat-icon>
                        <span>{{ i18n.bi('Requires SMS Gateway feature in package', 'SMS Gateway ফিচার আনলক প্রয়োজন') }}</span>
                      </span>
                      <a
                        [routerLink]="['/admin/feature-hub']"
                        [queryParams]="{ unlock: 'sms_gateway' }"
                        class="text-[11px] font-bold text-[#032679] dark:text-orange-400 hover:underline whitespace-nowrap"
                      >
                        {{ i18n.bi('Unlock ->', 'আনলক করুন ->') }}
                      </a>
                    </div>
                  }

                  <div class="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <p class="font-semibold text-slate-900 dark:text-white">
                        {{ i18n.bi('Require phone verification', 'ফোন ভেরিফিকেশন চালু করুন') }}
                      </p>
                      <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('A 6-digit code is sent by SMS before an order can be placed.', 'অর্ডার সাবমিটের আগে ৬ সংখ্যার SMS কোড পাঠানো হয়।') }}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      [attr.aria-checked]="phoneVerificationRequired()"
                      [disabled]="!hasFeature('sms_gateway') || savingInstant()"
                      (click)="togglePhoneVerification()"
                      [class]="toggleTrackClass(phoneVerificationRequired(), !hasFeature('sms_gateway'))"
                    >
                      <span [class]="toggleKnobClass(phoneVerificationRequired())"></span>
                    </button>
                  </div>

                  <div>
                    <button
                      type="button"
                      (click)="showOtpHelp.set(!showOtpHelp())"
                      class="inline-flex items-center gap-1 text-[11.5px] font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#032679] dark:hover:text-orange-400 transition-colors"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4">{{ showOtpHelp() ? 'expand_less' : 'expand_more' }}</mat-icon>
                      <span>{{ i18n.bi('How phone verification works', 'ফোন ভেরিফিকেশন যেভাবে কাজ করে') }}</span>
                    </button>
                    @if (showOtpHelp()) {
                      <p class="mt-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3 text-[11px] leading-relaxed text-slate-600 dark:text-neutral-300">
                        {{ i18n.bi(
                          'When enabled, shoppers checking out on your store receive a 6-digit verification code via your configured Bangladesh SMS Gateway before their COD order is accepted. This eliminates fake numbers and reduces courier return loss.',
                          'এটি চালু থাকলে কাস্টমার অর্ডার কনফার্ম করার আগে আপনার সেট করা SMS গেটওয়ে থেকে ৬ সংখ্যার কোড পাবে। এতে ভুয়া নম্বর দিয়ে ফেক COD অর্ডার ও কুরিয়ার রিটার্ন লস কমে আসে।'
                        ) }}
                      </p>
                    }
                  </div>
                </div>

                <!-- Tax / VAT Rate Section -->
                <div class="space-y-3">
                  <div>
                    <p class="font-bold text-slate-900 dark:text-white">
                      {{ i18n.bi('Tax / VAT rate', 'ট্যাক্স / ভ্যাট রেট') }}
                    </p>
                    <p class="mt-0.5 text-[11.5px] text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('The store-wide rate added to the order total at checkout.', 'চেকআউটে অর্ডারের মোট মূল্যের সাথে যোগ হওয়া স্টোর-ওয়াইড ভ্যাট হার।') }}
                    </p>
                  </div>

                  <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3.5 flex items-center justify-between gap-3">
                    <p class="text-[11px] leading-relaxed text-slate-600 dark:text-neutral-300">
                      {{ i18n.bi('Leave 0 for no tax. Individual products can override this rate when needed.', 'কোনো ট্যাক্স না চাইলে ০ রাখুন। প্রয়োজনে নির্দিষ্ট পণ্যে আলাদা রেট দেওয়া যাবে।') }}
                    </p>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <input
                        formControlName="taxRatePercent"
                        type="number"
                        min="0"
                        max="50"
                        step="0.5"
                        class="w-20 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-right font-mono text-xs font-semibold tabular-nums text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                      />
                      <span class="font-mono text-xs font-bold text-slate-500 dark:text-neutral-400">%</span>
                    </div>
                  </div>

                  <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                    @if (taxForm.controls.taxRatePercent.value > 0) {
                      {{ i18n.bi(
                        taxForm.controls.taxRatePercent.value + '% VAT/Tax will be calculated at checkout.',
                        'চেকআউটে ' + taxForm.controls.taxRatePercent.value + '% ভ্যাট/ট্যাক্স যোগ হবে।'
                      ) }}
                    } @else {
                      {{ i18n.bi('No tax is being added to the order total.', 'অর্ডারের সাথে কোনো ট্যাক্স যোগ করা হচ্ছে না।') }}
                    }
                  </p>
                </div>

                <!-- Card Footer -->
                <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-white/10">
                  <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ taxForm.dirty ? i18n.bi('Unsaved changes', 'অসংরক্ষিত পরিবর্তন') : i18n.bi('All changes saved', 'সব পরিবর্তন সংরক্ষিত') }}
                  </span>
                  <button
                    type="submit"
                    [disabled]="savingTax() || taxForm.invalid"
                    class="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
                  >
                    {{ savingTax() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save tax rate', 'ট্যাক্স রেট সেভ করুন') }}
                  </button>
                </div>
              </form>
            </div>

            <!-- Bottom Row: Delivery & Zones (Left) + Store Maintenance (Right) -->
            <div class="grid gap-6 lg:grid-cols-12 items-start">
              <!-- CARD 3: Delivery & Zones -->
              <form
                id="delivery-zones"
                [formGroup]="deliveryForm"
                (ngSubmit)="saveDeliverySettings()"
                class="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-5 text-xs"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-2.5">
                    <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">local_shipping</mat-icon>
                    <div>
                      <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Delivery & zones', 'ডেলিভারি ও জোন') }}
                      </h2>
                      <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('Shipping charges by district, synced with your Cash on Delivery rules.', 'জেলা অনুযায়ী ডেলিভারি চার্জ, যা আপনার COD রুলসের সাথে সিঙ্ক থাকবে।') }}
                      </p>
                    </div>
                  </div>
                  <span
                    class="text-[11px] font-semibold whitespace-nowrap shrink-0"
                    [class]="deliveryForm.controls.enabled.value ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-neutral-400'"
                  >
                    {{ deliveryForm.controls.enabled.value ? i18n.bi('Delivery on', 'ডেলিভারি চালু') : i18n.bi('Free delivery', 'ফ্রি ডেলিভারি') }}
                  </span>
                </div>

                @if (!hasFeature('delivery_charge')) {
                  <div class="rounded-xl border border-amber-200 dark:border-amber-400/25 bg-amber-50/80 dark:bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <span class="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-900 dark:text-amber-200">
                      <mat-icon class="!text-[16px] !w-4 !h-4">lock</mat-icon>
                      <span>{{ i18n.bi('Delivery Zone Tariff is locked on your current plan.', 'আপনার বর্তমান প্যাকেজে ডেলিভারি জোন কনফিগারেশন লক করা আছে।') }}</span>
                    </span>
                    <a
                      [routerLink]="['/admin/feature-hub']"
                      [queryParams]="{ unlock: 'delivery_charge' }"
                      class="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
                    >
                      {{ i18n.bi('Unlock Module', 'আনলক করুন') }}
                    </a>
                  </div>
                }

                <!-- Delivery Fee Header + Manage COD Link -->
                <div class="space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p class="font-bold text-slate-900 dark:text-white">{{ i18n.bi('Delivery charge', 'ডেলিভারি চার্জ') }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('The shipping fee added to each order — not how customers pay. Turn off for free delivery.', 'প্রতি অর্ডারে যোগ হওয়া শিপিং ফি। ফ্রি ডেলিভারি দিতে এটি বন্ধ রাখুন।') }}
                      </p>
                    </div>
                    <a
                      routerLink="/admin/finance/payment-gateways"
                      class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-[#032679] dark:text-orange-400 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{{ i18n.bi('Manage COD', 'COD নিয়ন্ত্রণ') }}</span>
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">north_east</mat-icon>
                    </a>
                  </div>

                  <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-3">
                    <div>
                      <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Charge a delivery fee', 'ডেলিভারি চার্জ প্রযোজ্য করুন') }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('The fee is added to the order total as Shipping.', 'অর্ডারের মোট মূল্যের সাথে শিপিং চার্জ যুক্ত হবে।') }}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      [attr.aria-checked]="deliveryForm.controls.enabled.value"
                      [disabled]="!hasFeature('delivery_charge')"
                      (click)="toggleDeliveryEnabled()"
                      [class]="toggleTrackClass(deliveryForm.controls.enabled.value, !hasFeature('delivery_charge'))"
                    >
                      <span [class]="toggleKnobClass(deliveryForm.controls.enabled.value)"></span>
                    </button>
                  </div>
                </div>

                <!-- 3-Box Base / Inside / Outside Rates -->
                <div
                  class="grid gap-3 sm:grid-cols-3 transition-opacity"
                  [class.opacity-50]="!deliveryForm.controls.enabled.value || !hasFeature('delivery_charge')"
                >
                  <label class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] p-3.5 block">
                    <span class="font-bold text-slate-900 dark:text-white block">{{ i18n.bi('Base delivery zone', 'মূল ডেলিভারি জেলা') }}</span>
                    <select
                      formControlName="baseDistrict"
                      class="mt-2 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#141720] px-3 py-2 text-xs font-medium text-slate-950 dark:text-white focus:outline-none"
                    >
                      @for (d of districts; track d) {
                        <option [value]="d">{{ d }}</option>
                      }
                    </select>
                    <span class="mt-2 block text-[10.5px] leading-snug text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Orders within ' + deliveryForm.controls.baseDistrict.value + ' use the inside rate.', deliveryForm.controls.baseDistrict.value + ' জেলার অর্ডারে ইনসাইড রেট বসবে।') }}
                    </span>
                  </label>

                  <label class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] p-3.5 block">
                    <span class="font-bold text-slate-900 dark:text-white block">
                      {{ i18n.bi('Inside ' + deliveryForm.controls.baseDistrict.value, deliveryForm.controls.baseDistrict.value + ' এর ভিতরে') }}
                    </span>
                    <div class="mt-2 flex items-center gap-1.5">
                      <span class="font-mono text-sm font-bold text-slate-500 dark:text-neutral-400">৳</span>
                      <input
                        formControlName="insideDhakaCharge"
                        type="number"
                        min="0"
                        max="5000"
                        class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-mono text-xs font-semibold tabular-nums text-slate-950 dark:text-white focus:outline-none"
                      />
                    </div>
                    <span class="mt-2 block text-[10.5px] leading-snug text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Billed to your base district.', 'আপনার মূল জেলার ডেলিভারি ফি।') }}
                    </span>
                  </label>

                  <label class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] p-3.5 block">
                    <span class="font-bold text-slate-900 dark:text-white block">
                      {{ i18n.bi('Outside ' + deliveryForm.controls.baseDistrict.value, deliveryForm.controls.baseDistrict.value + ' এর বাইরে') }}
                    </span>
                    <div class="mt-2 flex items-center gap-1.5">
                      <span class="font-mono text-sm font-bold text-slate-500 dark:text-neutral-400">৳</span>
                      <input
                        formControlName="outsideDhakaCharge"
                        type="number"
                        min="0"
                        max="5000"
                        class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 font-mono text-xs font-semibold tabular-nums text-slate-950 dark:text-white focus:outline-none"
                      />
                    </div>
                    <span class="mt-2 block text-[10.5px] leading-snug text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Everywhere else outside custom zones.', 'কাস্টম জোনের বাইরের সকল জেলা।') }}
                    </span>
                  </label>
                </div>

                <!-- Free Delivery Threshold + ETA Row -->
                <div class="grid gap-3 sm:grid-cols-3">
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Free delivery above (৳)', 'ফ্রি ডেলিভারি লিমিট (৳)') }}</span>
                    <input
                      formControlName="freeDeliveryAbove"
                      type="number"
                      min="0"
                      placeholder="0 = disabled"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 font-mono text-xs tabular-nums text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Inside ETA', 'ভিতরে ডেলিভারি সময়') }}</span>
                    <input
                      formControlName="estimatedDaysInside"
                      placeholder="1-2 days"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span>{{ i18n.bi('Outside ETA', 'বাইরে ডেলিভারি সময়') }}</span>
                    <input
                      formControlName="estimatedDaysOutside"
                      placeholder="2-4 days"
                      class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-950 dark:text-white focus:outline-none"
                    />
                  </label>
                </div>

                <!-- Custom Zones Manager -->
                <div class="space-y-3 pt-1">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div class="flex items-center gap-2">
                        <p class="font-bold text-slate-900 dark:text-white">{{ i18n.bi('Custom zones', 'কাস্টম জোন') }}</p>
                        <span class="font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-neutral-400">
                          · {{ customZones().length }} {{ i18n.bi(customZones().length === 1 ? 'zone' : 'zones', 'টি জোন') }}
                        </span>
                      </div>
                      <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('Extra pricing tiers for specific districts (e.g. Dhaka Sub-urban, Chattogram Metro). One zone per district.', 'নির্দিষ্ট জেলার জন্য আলাদা চার্জ (যেমন ঢাকা সাব-আরবান, চট্টগ্রাম মেট্রো)। প্রতি জেলা একটি জোনেই থাকবে।') }}
                      </p>
                    </div>
                    <button
                      type="button"
                      [disabled]="!hasFeature('delivery_charge')"
                      (click)="openAddZoneModal()"
                      class="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-white/25 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white hover:border-[#032679] dark:hover:border-orange-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4">add</mat-icon>
                      <span>{{ i18n.bi('Add zone', 'জোন যোগ করুন') }}</span>
                    </button>
                  </div>

                  @if (customZones().length === 0) {
                    <div class="rounded-xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50/60 dark:bg-white/[0.02] px-4 py-6 text-center space-y-1">
                      <p class="font-semibold text-slate-800 dark:text-neutral-200">
                        {{ i18n.bi('No custom zones yet', 'এখনো কোনো কাস্টম জোন নেই') }}
                      </p>
                      <p class="text-[11px] text-slate-500 dark:text-neutral-400 max-w-md mx-auto">
                        {{ i18n.bi('Add one to charge a different rate for specific districts. Every other district falls back to the outside rate above.', 'নির্দিষ্ট জেলার জন্য ভিন্ন চার্জ রাখতে জোন যোগ করুন। বাকি সব জেলায় উপরের আউটসাইড রেট প্রযোজ্য হবে।') }}
                      </p>
                    </div>
                  } @else {
                    <div class="divide-y divide-slate-200/80 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/40 dark:bg-white/[0.02]">
                      @for (zone of customZones(); track zone.id) {
                        <div class="flex flex-wrap items-center justify-between gap-3 p-3.5">
                          <div class="min-w-0 flex-1 space-y-1">
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="font-bold text-slate-950 dark:text-white">{{ zone.name }}</span>
                              <span class="font-mono text-xs font-bold tabular-nums text-[#032679] dark:text-orange-400">৳{{ zone.charge | number }}</span>
                              @if (zone.estimatedDays) {
                                <span class="text-[11px] text-slate-500 dark:text-neutral-400">· {{ zone.estimatedDays }}</span>
                              }
                            </div>
                            <p class="text-[11px] text-slate-600 dark:text-neutral-400 truncate">
                              {{ zone.districts.join(' · ') }}
                            </p>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              (click)="openEditZoneModal(zone)"
                              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-neutral-300 hover:text-[#032679] dark:hover:text-white"
                              [title]="i18n.bi('Edit zone', 'এডিট করুন')"
                            >
                              <mat-icon class="!text-[16px] !w-4 !h-4">edit</mat-icon>
                            </button>
                            <button
                              type="button"
                              (click)="deleteZone(zone.id)"
                              class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/20"
                              [title]="i18n.bi('Delete zone', 'মুছুন')"
                            >
                              <mat-icon class="!text-[16px] !w-4 !h-4">delete_outline</mat-icon>
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  }

                  <div>
                    <button
                      type="button"
                      (click)="showZoneHelp.set(!showZoneHelp())"
                      class="inline-flex items-center gap-1 text-[11.5px] font-semibold text-slate-600 dark:text-neutral-300 hover:text-[#032679] dark:hover:text-orange-400 transition-colors"
                    >
                      <mat-icon class="!text-[15px] !w-4 !h-4">{{ showZoneHelp() ? 'expand_less' : 'expand_more' }}</mat-icon>
                      <span>{{ i18n.bi('How delivery zones work', 'ডেলিভারি জোন যেভাবে কাজ করে') }}</span>
                    </button>
                    @if (showZoneHelp()) {
                      <p class="mt-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3 text-[11px] leading-relaxed text-slate-600 dark:text-neutral-300">
                        {{ i18n.bi(
                          '1. Base district always uses the Inside rate. 2. Custom zones override the Outside rate for specific districts (for example: Savar, Gazipur & Narayanganj at ৳100). 3. All remaining districts automatically fall back to the Outside rate. These zones also appear inside Payment Gateways -> COD Rules.',
                          '১. মূল জেলায় সবসময় ইনসাইড রেট প্রযোজ্য হয়। ২. কাস্টম জোন নির্দিষ্ট জেলাগুলোর জন্য আলাদা চার্জ সেট করে (যেমন সাভার, গাজীপুর, নারায়ণগঞ্জ ৳১০০)। ৩. বাকি সব জেলায় স্বয়ংক্রিয়ভাবে আউটসাইড রেট বসবে। এই জোনগুলো Payment Gateways-এর COD Rules-এও দেখা যাবে।'
                        ) }}
                      </p>
                    }
                  </div>
                </div>

                <!-- Card Footer -->
                <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-white/10">
                  <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ deliveryDirty() ? i18n.bi('Unsaved delivery changes', 'অসংরক্ষিত পরিবর্তন রয়েছে') : i18n.bi('All changes saved', 'সব পরিবর্তন সংরক্ষিত') }}
                  </span>
                  <button
                    type="submit"
                    [disabled]="savingDelivery() || !hasFeature('delivery_charge')"
                    class="custom-curved-btn gradient-brand min-h-[38px] px-5 text-xs disabled:opacity-50 whitespace-nowrap"
                  >
                    <app-btn-bubbles />
                    <span class="btn-content">
                      <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                      <span>{{ savingDelivery() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save delivery settings', 'ডেলিভারি সেটিংস সেভ করুন') }}</span>
                    </span>
                  </button>
                </div>
              </form>

              <!-- CARD 4: Store Maintenance -->
              <form
                [formGroup]="maintenanceForm"
                (ngSubmit)="saveMaintenanceMessage()"
                class="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-5 text-xs"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-2.5">
                    <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">build</mat-icon>
                    <div>
                      <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                        {{ i18n.bi('Store maintenance', 'স্টোর মেইনটেন্যান্স') }}
                      </h2>
                      <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('Take your storefront offline for a redesign, restock, or migration.', 'রিডিজাইন বা রিস্টকের জন্য স্টোরফ্রন্ট সাময়িকভাবে অফলাইনে রাখুন।') }}
                      </p>
                    </div>
                  </div>
                  <span
                    class="text-[11px] font-semibold whitespace-nowrap shrink-0"
                    [class]="maintenanceEnabled() ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-neutral-400'"
                  >
                    {{ maintenanceEnabled() ? i18n.bi('Maintenance On', 'চালু আছে') : i18n.bi('Off', 'বন্ধ') }}
                  </span>
                </div>

                <!-- Instant Maintenance Mode Toggle -->
                <div class="space-y-3 border-b border-slate-100 dark:border-white/10 pb-4">
                  <div class="flex items-center justify-between gap-2">
                    <p class="font-bold text-slate-900 dark:text-white">{{ i18n.bi('Maintenance mode', 'মেইনটেন্যান্স মোড') }}</p>
                    <span class="text-[11px] text-slate-400 dark:text-neutral-500">{{ i18n.bi('Saves instantly', 'তাৎক্ষণিক সেভ হয়') }}</span>
                  </div>
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Enable maintenance mode', 'মেইনটেন্যান্স মোড চালু করুন') }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                        {{ i18n.bi('Visitors see your announcement instead of the storefront. Your admin panel keeps working.', 'ভিজিটররা স্টোরের বদলে মেইনটেন্যান্স বার্তা দেখবে। অ্যাডমিন প্যানেল স্বাভাবিকভাবে চলবে।') }}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      [attr.aria-checked]="maintenanceEnabled()"
                      [disabled]="savingInstant()"
                      (click)="toggleMaintenanceMode()"
                      [class]="toggleTrackClass(maintenanceEnabled(), false)"
                    >
                      <span [class]="toggleKnobClass(maintenanceEnabled())"></span>
                    </button>
                  </div>
                </div>

                <!-- Visitor Announcement -->
                <div class="space-y-3">
                  <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                    <span class="flex items-center justify-between">
                      <span>{{ i18n.bi('Visitor announcement', 'ভিজিটরদের জন্য বার্তা') }}</span>
                      <span class="font-mono text-[10.5px] font-normal tabular-nums text-slate-400 dark:text-neutral-500">
                        {{ maintenanceForm.controls.message.value.length }}/500
                      </span>
                    </span>
                    <textarea
                      formControlName="message"
                      rows="3"
                      maxlength="500"
                      [placeholder]="i18n.bi('e.g. We are updating our seasonal collection. Our online store will reopen soon!', 'যেমন: আমরা আমাদের নতুন কালেকশন আপডেট করছি। খুব শীঘ্রই স্টোর আবার চালু হবে!')"
                      class="mt-1.5 w-full resize-none rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
                    ></textarea>
                    <span class="mt-1 block text-[11px] font-normal text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Shown on the maintenance page. Leave empty to show the default message.', 'মেইনটেন্যান্স পেজে দেখা যাবে। খালি রাখলে ডিফল্ট বার্তা দেখাবে।') }}
                    </span>
                  </label>

                  <button
                    type="button"
                    (click)="maintenancePreviewOpen.set(true)"
                    class="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 text-[#f37700]">visibility</mat-icon>
                    <span>{{ i18n.bi('Live preview', 'লাইভ প্রিভিউ দেখুন') }}</span>
                  </button>

                  <!-- 4 Quick Presets -->
                  <div class="space-y-2 pt-1">
                    <p class="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Quick presets:', 'কুইক প্রিসেট:') }}
                    </p>
                    <div class="space-y-1.5">
                      @for (preset of maintenancePresets; track preset.id) {
                        <button
                          type="button"
                          (click)="applyMaintenancePreset(i18n.lang() === 'BN' ? preset.bn : preset.en)"
                          class="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3 py-2 text-left text-[11.5px] font-medium text-slate-700 dark:text-neutral-300 hover:border-[#032679]/40 dark:hover:border-orange-400/40 hover:bg-white dark:hover:bg-white/[0.07] transition-colors"
                        >
                          {{ i18n.lang() === 'BN' ? preset.bn : preset.en }}
                        </button>
                      }
                    </div>
                  </div>
                </div>

                <!-- Card Footer -->
                <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-white/10">
                  <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                    {{ maintenanceForm.dirty ? i18n.bi('Unsaved message', 'বার্তা সেভ হয়নি') : i18n.bi('All changes saved', 'সব পরিবর্তন সংরক্ষিত') }}
                  </span>
                  <button
                    type="submit"
                    [disabled]="savingMaintenance()"
                    class="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
                  >
                    {{ savingMaintenance() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save announcement', 'বার্তা সেভ করুন') }}
                  </button>
                </div>
              </form>
            </div>

            <!-- Collapsible Advanced Operations & Invoice Defaults (Preserves All Legacy Fields) -->
            <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] overflow-hidden">
              <button
                type="button"
                (click)="advancedOpen.set(!advancedOpen())"
                [attr.aria-expanded]="advancedOpen()"
                class="flex w-full items-center justify-between gap-3 p-5 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors"
              >
                <div class="flex items-center gap-2.5">
                  <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200">receipt_long</mat-icon>
                  <div>
                    <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                      {{ i18n.bi('Order, Inventory & Invoice Defaults', 'অর্ডার, ইনভেন্টরি ও ইনভয়েস ডিফল্টস') }}
                    </h2>
                    <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                      {{ i18n.bi('Currency symbol, invoice prefix/footer, duplicate order guard, low-stock threshold, pre-orders.', 'কারেন্সি চিহ্ন, ইনভয়েস প্রিফিক্স/ফুটার, ডুপ্লিকেট অর্ডার গার্ড, লো-স্টক অ্যালার্ট ও প্রি-অর্ডার।') }}
                    </p>
                  </div>
                </div>
                <mat-icon class="text-slate-400 dark:text-neutral-400 shrink-0">
                  {{ advancedOpen() ? 'expand_less' : 'expand_more' }}
                </mat-icon>
              </button>

              @if (advancedOpen()) {
                <form
                  [formGroup]="operationsForm"
                  (ngSubmit)="saveOperationsDefaults()"
                  class="border-t border-slate-100 dark:border-white/10 p-5 sm:p-6 space-y-5 text-xs"
                >
                  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>{{ i18n.bi('Currency Symbol', 'কারেন্সি চিহ্ন') }}</span>
                      <input
                        formControlName="currencySymbol"
                        maxlength="8"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>

                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>{{ i18n.bi('Invoice Number Prefix', 'ইনভয়েস নম্বর প্রিফিক্স') }}</span>
                      <input
                        formControlName="invoicePrefix"
                        maxlength="16"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>

                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>{{ i18n.bi('Duplicate Order Guard (Minutes)', 'ডুপ্লিকেট অর্ডার গার্ড (মিনিট)') }}</span>
                      <input
                        formControlName="duplicateGuardMinutes"
                        type="number"
                        min="0"
                        max="1440"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2.5 font-mono text-xs tabular-nums text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>

                    <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>{{ i18n.bi('Low Stock Alert Threshold', 'লো স্টক অ্যালার্ট লিমিট') }}</span>
                      <input
                        formControlName="defaultLowStockThreshold"
                        type="number"
                        min="0"
                        max="1000"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2.5 font-mono text-xs tabular-nums text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>

                    <label class="sm:col-span-2 block font-semibold text-slate-700 dark:text-neutral-200">
                      <span>{{ i18n.bi('Invoice Footer Note', 'ইনভয়েস ফুটার নোট') }}</span>
                      <input
                        formControlName="invoiceFooterNote"
                        maxlength="200"
                        placeholder="Thank you for shopping with us!"
                        class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2.5 text-xs text-slate-950 dark:text-white focus:outline-none"
                      />
                    </label>
                  </div>

                  <div class="grid gap-3 sm:grid-cols-2">
                    <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-3 cursor-pointer">
                      <input type="checkbox" formControlName="preOrderEnabled" class="h-4 w-4 accent-[#032679]" />
                      <div>
                        <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Allow Pre-Orders', 'প্রি-অর্ডার চালু রাখুন') }}</p>
                        <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Accept pre-orders for upcoming products.', 'আপকামিং পণ্যের জন্য প্রি-অর্ডার গ্রহণ করুন।') }}</p>
                      </div>
                    </label>

                    <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-3 cursor-pointer">
                      <input type="checkbox" formControlName="allowOutOfStockOrder" class="h-4 w-4 accent-[#032679]" />
                      <div>
                        <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Out-of-Stock Checkout', 'আউট-অফ-স্টক অর্ডার') }}</p>
                        <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Allow checkout even when stock reaches zero.', 'স্টক শূন্য হলেও অর্ডার নেওয়ার অনুমতি দিন।') }}</p>
                      </div>
                    </label>
                  </div>

                  <div class="flex items-center justify-end pt-2 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="submit"
                      [disabled]="savingOperations()"
                      class="rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
                    >
                      {{ savingOperations() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save Operational Defaults', 'অপারেশনাল ডিফল্ট সেভ করুন') }}
                    </button>
                  </div>
                </form>
              }
            </div>
          </div>
        }

        <!-- ================================================================ -->
        <!-- TAB 2: DOMAIN (Subdomain + Package-Locked Custom Domain & DNS)   -->
        <!-- ================================================================ -->
        @case ('domain') {
          <app-manage-shop-domain-tab />
        }

        <!-- ================================================================ -->
        <!-- TAB 3: INTEGRATIONS (Delivery, Marketing, Analytics, Email)      -->
        <!-- ================================================================ -->
        @case ('integrations') {
          <app-manage-shop-integrations-tab />
        }

        <!-- ================================================================ -->
        <!-- TAB 4: POLICIES (Policies, Social Links, SMS & Live Chat)        -->
        <!-- ================================================================ -->
        @case ('policies') {
          <app-manage-shop-policies-tab />
        }
      }

      <!-- ================================================================ -->
      <!-- MODAL 1: ADD / EDIT CUSTOM DELIVERY ZONE                         -->
      <!-- ================================================================ -->
      @if (zoneModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            (click)="zoneModalOpen.set(false)"
            class="fixed inset-0 bg-black/55 backdrop-blur-xs"
          ></button>
          <div
            role="dialog"
            aria-modal="true"
            class="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] shadow-2xl text-xs"
          >
            <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
              <div>
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ editingZoneId() ? i18n.bi('Edit Custom Delivery Zone', 'কাস্টম জোন এডিট করুন') : i18n.bi('Add Custom Delivery Zone', 'নতুন কাস্টম জোন যোগ করুন') }}
                </h3>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Assign one or more Bangladesh districts to a custom shipping fee.', 'এক বা একাধিক জেলা নির্বাচন করে আলাদা ডেলিভারি ফি নির্ধারণ করুন।') }}
                </p>
              </div>
              <button type="button" (click)="zoneModalOpen.set(false)" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <form [formGroup]="zoneForm" (ngSubmit)="saveZoneModal()" class="flex-1 overflow-y-auto p-5 space-y-4">
              <div class="grid gap-3 sm:grid-cols-3">
                <label class="sm:col-span-2 block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>{{ i18n.bi('Zone Name', 'জোনের নাম') }}</span>
                  <input
                    formControlName="name"
                    maxlength="48"
                    placeholder="e.g. Dhaka Sub-urban"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>

                <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                  <span>{{ i18n.bi('Delivery Fee (৳)', 'ডেলিভারি ফি (৳)') }}</span>
                  <input
                    formControlName="charge"
                    type="number"
                    min="0"
                    max="5000"
                    class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 font-mono text-xs tabular-nums text-slate-950 dark:text-white focus:outline-none"
                  />
                </label>
              </div>

              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('Estimated Delivery Time (Optional)', 'সম্ভাব্য ডেলিভারি সময় (ঐচ্ছিক)') }}</span>
                <input
                  formControlName="estimatedDays"
                  maxlength="32"
                  placeholder="e.g. 1-3 days"
                  class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-950 dark:text-white focus:outline-none"
                />
              </label>

              <!-- District Picker -->
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-slate-700 dark:text-neutral-200">
                    {{ i18n.bi('Select Districts', 'জেলা নির্বাচন করুন') }} ({{ selectedZoneDistricts().length }})
                  </span>
                  <input
                    type="search"
                    [value]="districtSearch()"
                    (input)="districtSearch.set($any($event.target).value)"
                    [placeholder]="i18n.bi('Search district...', 'জেলা খুঁজুন...')"
                    class="w-44 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div class="grid max-h-52 grid-cols-2 sm:grid-cols-3 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5">
                  @for (d of filteredDistricts(); track d) {
                    <button
                      type="button"
                      [disabled]="isDistrictLocked(d)"
                      (click)="toggleZoneDistrict(d)"
                      [class]="
                        'flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ' +
                        (isDistrictLocked(d)
                          ? 'border-slate-200/60 dark:border-white/5 bg-slate-100 dark:bg-white/[0.02] text-slate-400 dark:text-neutral-600 cursor-not-allowed'
                          : isDistrictSelected(d)
                            ? 'border-[#032679] dark:border-orange-400 bg-[#032679]/10 dark:bg-orange-500/20 text-[#032679] dark:text-orange-200 font-semibold'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-neutral-300 hover:border-slate-300')
                      "
                    >
                      <span class="truncate">{{ d }}</span>
                      @if (isDistrictSelected(d)) {
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5 shrink-0">check</mat-icon>
                      }
                    </button>
                  }
                </div>
                <p class="text-[10.5px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Greyed-out districts are already assigned to your Base zone or another custom zone.', 'হালকা রঙের জেলাগুলো ইতিমধ্যে আপনার মূল জোন বা অন্য কাস্টম জোনে যুক্ত আছে।') }}
                </p>
              </div>

              <div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  (click)="zoneModalOpen.set(false)"
                  class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10"
                >
                  {{ i18n.bi('Cancel', 'বাতিল') }}
                </button>
                <button
                  type="submit"
                  [disabled]="zoneForm.invalid || selectedZoneDistricts().length === 0"
                  class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
                >
                  {{ editingZoneId() ? i18n.bi('Update Zone', 'জোন আপডেট করুন') : i18n.bi('Add Zone', 'জোন যোগ করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- ================================================================ -->
      <!-- MODAL 2: LIVE MAINTENANCE PAGE PREVIEW                           -->
      <!-- ================================================================ -->
      @if (maintenancePreviewOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close preview"
            (click)="maintenancePreviewOpen.set(false)"
            class="fixed inset-0 bg-black/60 backdrop-blur-xs"
          ></button>
          <div
            role="dialog"
            aria-modal="true"
            class="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] shadow-2xl"
          >
            <div class="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-5 py-3 text-xs">
              <span class="font-semibold text-slate-600 dark:text-neutral-300">
                {{ i18n.bi('Live Storefront Maintenance Preview', 'স্টোরফ্রন্ট মেইনটেন্যান্স লাইভ প্রিভিউ') }}
              </span>
              <button type="button" (click)="maintenancePreviewOpen.set(false)" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="px-8 py-12 text-center space-y-5 bg-gradient-to-b from-slate-50 to-white dark:from-neutral-900 dark:to-neutral-950">
              <div class="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/10 shadow-sm">
                @if (logoDataUrl()) {
                  <img [src]="logoDataUrl()" alt="Store logo" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
                } @else {
                  <mat-icon class="!text-[30px] !w-8 !h-8 text-[#f37700]">construction</mat-icon>
                }
              </div>

              <div class="space-y-2">
                <p class="text-xs font-semibold uppercase tracking-wider text-[#f37700]">
                  {{ profileForm.controls.name.value || saas.activeTenant()?.name }}
                </p>
                <h3 class="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                  {{ i18n.bi("We'll be back shortly", 'আমরা খুব শীঘ্রই ফিরে আসছি') }}
                </h3>
                <p class="mx-auto max-w-sm text-xs leading-relaxed text-slate-600 dark:text-neutral-300">
                  {{ maintenanceForm.controls.message.value.trim() || i18n.bi("We're performing scheduled updates to improve your shopping experience. Please check back soon.", 'আপনার শপিং অভিজ্ঞতা আরও উন্নত করতে আমরা স্টোর আপডেট করছি। কিছুক্ষণ পর আবার ভিজিট করুন।') }}
                </p>
              </div>

              @if (profileForm.controls.phoneNumber.value || profileForm.controls.contactEmail.value) {
                <div class="flex flex-wrap items-center justify-center gap-3 pt-2 text-[11.5px] text-slate-600 dark:text-neutral-300">
                  @if (profileForm.controls.phoneNumber.value) {
                    <span class="inline-flex items-center gap-1.5 font-mono">
                      <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-400">call</mat-icon>
                      {{ profileForm.controls.phoneNumber.value }}
                    </span>
                  }
                  @if (profileForm.controls.contactEmail.value) {
                    <span class="inline-flex items-center gap-1.5">
                      <mat-icon class="!text-[15px] !w-4 !h-4 text-slate-400">mail</mat-icon>
                      {{ profileForm.controls.contactEmail.value }}
                    </span>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminGeneralSettingsPage {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly districts = BD_DISTRICTS;
  readonly maintenancePresets = MAINTENANCE_PRESETS;

  readonly activeTab = signal<ManageShopTab>('settings');
  readonly logoDataUrl = signal<string>('');
  readonly faviconDataUrl = signal<string>('');
  readonly logoDirty = signal(false);

  readonly effectiveFaviconPreview = computed(() => this.faviconDataUrl() || this.logoDataUrl());

  readonly phoneVerificationRequired = signal(false);
  readonly maintenanceEnabled = signal(false);
  readonly customZones = signal<CustomDeliveryZone[]>([]);
  readonly zonesDirty = signal(false);

  readonly showOtpHelp = signal(false);
  readonly showZoneHelp = signal(false);
  readonly advancedOpen = signal(false);
  readonly maintenancePreviewOpen = signal(false);

  readonly savingProfile = signal(false);
  readonly savingTax = signal(false);
  readonly savingDelivery = signal(false);
  readonly savingMaintenance = signal(false);
  readonly savingOperations = signal(false);
  readonly savingInstant = signal(false);

  // Custom Zone Modal state
  readonly zoneModalOpen = signal(false);
  readonly editingZoneId = signal<string | null>(null);
  readonly selectedZoneDistricts = signal<string[]>([]);
  readonly districtSearch = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    contactEmail: ['', [Validators.maxLength(120)]],
    description: ['', [Validators.maxLength(200)]],
    phoneNumber: ['', [Validators.maxLength(24)]],
  });

  readonly taxForm = this.fb.nonNullable.group({
    taxRatePercent: [0, [Validators.min(0), Validators.max(50)]],
  });

  readonly deliveryForm = this.fb.nonNullable.group({
    enabled: [true],
    baseDistrict: ['Dhaka'],
    insideDhakaCharge: [70, [Validators.min(0), Validators.max(5000)]],
    outsideDhakaCharge: [130, [Validators.min(0), Validators.max(5000)]],
    freeDeliveryAbove: [0, [Validators.min(0)]],
    estimatedDaysInside: ['1-2 days'],
    estimatedDaysOutside: ['2-4 days'],
  });

  readonly maintenanceForm = this.fb.nonNullable.group({
    message: ['', [Validators.maxLength(500)]],
  });

  readonly operationsForm = this.fb.nonNullable.group({
    currencySymbol: ['৳'],
    invoicePrefix: ['INV'],
    invoiceFooterNote: [''],
    duplicateGuardMinutes: [15],
    defaultLowStockThreshold: [5],
    preOrderEnabled: [true],
    allowOutOfStockOrder: [false],
  });

  readonly zoneForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(48)]],
    charge: [100, [Validators.required, Validators.min(0), Validators.max(5000)]],
    estimatedDays: ['1-3 days', [Validators.maxLength(32)]],
  });

  readonly currentTaxRate = computed(() => Number(this.saas.activeTenant()?.orderSettings?.taxRatePercent ?? 0));

  readonly filteredDistricts = computed(() => {
    const q = this.districtSearch().trim().toLowerCase();
    if (!q) return this.districts;
    return this.districts.filter((d) => d.toLowerCase().includes(q));
  });

  private readonly lockedDistrictsSet = computed(() => {
    const locked = new Set<string>();
    const base = this.deliveryForm.controls.baseDistrict.value;
    if (base) locked.add(base);
    const editId = this.editingZoneId();
    for (const z of this.customZones()) {
      if (editId && z.id === editId) continue;
      for (const d of z.districts) {
        locked.add(d);
      }
    }
    return locked;
  });

  constructor() {
    // Sync ?tab= query param
    this.route.queryParamMap.subscribe((params) => {
      const tab = params.get('tab');
      if (tab === 'settings' || tab === 'domain' || tab === 'integrations' || tab === 'policies') {
        this.activeTab.set(tab);
      }
    });

    effect(() => {
      const t = this.saas.activeTenant();
      if (!t) return;
      const profile = t.orderSettings?.shopProfile;
      this.profileForm.patchValue(
        {
          name: t.name,
          contactEmail: profile?.contactEmail ?? '',
          description: profile?.description ?? '',
          phoneNumber: profile?.phoneNumber ?? '',
        },
        { emitEvent: false },
      );
      this.profileForm.markAsPristine();
      this.logoDataUrl.set(profile?.logoUrl ?? '');
      this.faviconDataUrl.set(profile?.faviconUrl ?? '');
      this.logoDirty.set(false);

      this.phoneVerificationRequired.set(Boolean(t.orderSettings?.phoneVerificationRequired));
      this.taxForm.patchValue(
        { taxRatePercent: Number(t.orderSettings?.taxRatePercent ?? 0) },
        { emitEvent: false },
      );
      this.taxForm.markAsPristine();

      this.deliveryForm.patchValue(
        {
          enabled: t.deliveryConfig?.enabled !== false,
          baseDistrict: t.deliveryConfig?.baseDistrict || 'Dhaka',
          insideDhakaCharge: t.deliveryConfig?.insideDhakaCharge ?? 70,
          outsideDhakaCharge: t.deliveryConfig?.outsideDhakaCharge ?? 130,
          freeDeliveryAbove: t.deliveryConfig?.freeDeliveryAbove ?? 0,
          estimatedDaysInside: t.deliveryConfig?.estimatedDaysInside || '1-2 days',
          estimatedDaysOutside: t.deliveryConfig?.estimatedDaysOutside || '2-4 days',
        },
        { emitEvent: false },
      );
      this.deliveryForm.markAsPristine();
      this.customZones.set([...(t.deliveryConfig?.customZones ?? [])]);
      this.zonesDirty.set(false);

      this.maintenanceEnabled.set(Boolean(t.orderSettings?.maintenanceEnabled));
      this.maintenanceForm.patchValue(
        { message: t.orderSettings?.maintenanceMessage ?? '' },
        { emitEvent: false },
      );
      this.maintenanceForm.markAsPristine();

      this.operationsForm.patchValue(
        {
          currencySymbol: t.currencySymbol ?? '৳',
          invoicePrefix: t.invoiceSettings?.prefix ?? 'INV',
          invoiceFooterNote: t.invoiceSettings?.footerNote ?? '',
          duplicateGuardMinutes: t.orderSettings?.duplicateGuardMinutes ?? 15,
          defaultLowStockThreshold: t.productSettings?.defaultLowStockThreshold ?? 5,
          preOrderEnabled: t.orderSettings?.preOrderEnabled ?? true,
          allowOutOfStockOrder: t.productSettings?.allowOutOfStockOrder ?? false,
        },
        { emitEvent: false },
      );
      this.operationsForm.markAsPristine();
    });
  }

  hasFeature(featureKey: string): boolean {
    return this.saas.effectiveFeatureKeys().has(featureKey);
  }

  profileDirty(): boolean {
    return this.profileForm.dirty || this.logoDirty();
  }

  deliveryDirty(): boolean {
    return this.deliveryForm.dirty || this.zonesDirty();
  }

  selectTab(tab: ManageShopTab): void {
    this.activeTab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  tabBtnClass(tab: ManageShopTab): string {
    const active = this.activeTab() === tab;
    return (
      'flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ' +
      (active
        ? 'bg-[#032679] dark:bg-[#f37700] text-white shadow-xs'
        : 'text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-950 dark:hover:text-white')
    );
  }

  toggleTrackClass(on: boolean, disabled: boolean): string {
    return (
      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none ' +
      (disabled ? 'opacity-45 cursor-not-allowed ' : 'cursor-pointer ') +
      (on ? 'bg-[#032679] dark:bg-[#f37700]' : 'bg-slate-300 dark:bg-white/20')
    );
  }

  toggleKnobClass(on: boolean): string {
    return (
      'inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ' +
      (on ? 'translate-x-5.5' : 'translate-x-1')
    );
  }

  closeModals(): void {
    this.zoneModalOpen.set(false);
    this.maintenancePreviewOpen.set(false);
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file || !isPlatformBrowser(this.platformId)) return;
    if (!file.type.startsWith('image/')) {
      this.toast.show(this.i18n.bi('Invalid image file', 'সঠিক ইমেজ ফাইল দিন'), undefined, 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = this.doc.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const compressed = canvas.toDataURL('image/webp', 0.82);
        this.logoDataUrl.set(compressed);
        this.logoDirty.set(true);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  removeLogo(): void {
    this.logoDataUrl.set('');
    this.logoDirty.set(true);
  }

  onFaviconSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file || !isPlatformBrowser(this.platformId)) return;
    if (!file.type.startsWith('image/')) {
      this.toast.show(this.i18n.bi('Invalid favicon image', 'সঠিক ফেভিকন ফাইল দিন'), undefined, 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const size = 64;
        const canvas = this.doc.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const compressed = canvas.toDataURL('image/png');
        this.faviconDataUrl.set(compressed);
        this.logoDirty.set(true);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  removeFavicon(): void {
    this.faviconDataUrl.set('');
    this.logoDirty.set(true);
  }

  private mergedOrderSettings(overrides: Record<string, unknown>) {
    const cur = this.saas.activeTenant()?.orderSettings;
    return {
      autoConfirm: cur?.autoConfirm ?? false,
      duplicateGuardMinutes: cur?.duplicateGuardMinutes ?? 15,
      preOrderEnabled: cur?.preOrderEnabled ?? true,
      ...cur,
      ...overrides,
    };
  }

  async saveProfile(): Promise<void> {
    if (this.savingProfile() || this.profileForm.invalid) return;
    const v = this.profileForm.getRawValue();
    this.savingProfile.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        name: v.name.trim(),
        orderSettings: this.mergedOrderSettings({
          shopProfile: {
            logoUrl: this.logoDataUrl(),
            faviconUrl: this.faviconDataUrl(),
            contactEmail: v.contactEmail.trim().slice(0, 120),
            description: v.description.trim().slice(0, 200),
            phoneNumber: v.phoneNumber.trim().slice(0, 24),
          },
        }),
      });
      this.profileForm.markAsPristine();
      this.logoDirty.set(false);
      this.toast.show(
        this.i18n.bi('Store profile saved', 'স্টোর প্রোফাইল সংরক্ষিত হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingProfile.set(false);
    }
  }

  async togglePhoneVerification(): Promise<void> {
    if (!this.hasFeature('sms_gateway') || this.savingInstant()) return;
    const next = !this.phoneVerificationRequired();
    this.phoneVerificationRequired.set(next);
    this.savingInstant.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        orderSettings: this.mergedOrderSettings({ phoneVerificationRequired: next }),
      });
      this.toast.show(
        next
          ? this.i18n.bi('Phone OTP verification enabled', 'ফোন OTP ভেরিফিকেশন চালু হয়েছে')
          : this.i18n.bi('Phone OTP verification turned off', 'ফোন OTP ভেরিফিকেশন বন্ধ হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.phoneVerificationRequired.set(!next);
      this.toast.show(
        this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingInstant.set(false);
    }
  }

  async saveTaxRate(): Promise<void> {
    if (this.savingTax() || this.taxForm.invalid) return;
    const rate = Math.max(0, Math.min(50, Number(this.taxForm.controls.taxRatePercent.value) || 0));
    this.savingTax.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        orderSettings: this.mergedOrderSettings({ taxRatePercent: rate }),
      });
      this.taxForm.patchValue({ taxRatePercent: rate });
      this.taxForm.markAsPristine();
      this.toast.show(
        this.i18n.bi('Tax rate saved', 'ট্যাক্স রেট সংরক্ষিত হয়েছে'),
        rate > 0 ? `${rate}%` : this.i18n.bi('No tax', 'ট্যাক্স নেই'),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingTax.set(false);
    }
  }

  toggleDeliveryEnabled(): void {
    if (!this.hasFeature('delivery_charge')) return;
    const next = !this.deliveryForm.controls.enabled.value;
    this.deliveryForm.controls.enabled.setValue(next);
    this.deliveryForm.markAsDirty();
  }

  openAddZoneModal(): void {
    this.editingZoneId.set(null);
    this.zoneForm.reset({ name: '', charge: 100, estimatedDays: '1-3 days' });
    this.selectedZoneDistricts.set([]);
    this.districtSearch.set('');
    this.zoneModalOpen.set(true);
  }

  openEditZoneModal(zone: CustomDeliveryZone): void {
    this.editingZoneId.set(zone.id);
    this.zoneForm.reset({
      name: zone.name,
      charge: zone.charge,
      estimatedDays: zone.estimatedDays || '1-3 days',
    });
    this.selectedZoneDistricts.set([...zone.districts]);
    this.districtSearch.set('');
    this.zoneModalOpen.set(true);
  }

  isDistrictLocked(district: string): boolean {
    return this.lockedDistrictsSet().has(district);
  }

  isDistrictSelected(district: string): boolean {
    return this.selectedZoneDistricts().includes(district);
  }

  toggleZoneDistrict(district: string): void {
    if (this.isDistrictLocked(district)) return;
    this.selectedZoneDistricts.update((list) =>
      list.includes(district) ? list.filter((d) => d !== district) : [...list, district],
    );
  }

  saveZoneModal(): void {
    if (this.zoneForm.invalid || this.selectedZoneDistricts().length === 0) return;
    const v = this.zoneForm.getRawValue();
    const editId = this.editingZoneId();
    const record: CustomDeliveryZone = {
      id: editId ?? `zone_${Date.now()}`,
      name: v.name.trim(),
      charge: Math.max(0, Number(v.charge) || 0),
      estimatedDays: v.estimatedDays.trim() || '1-3 days',
      districts: [...this.selectedZoneDistricts()],
    };
    if (editId) {
      this.customZones.update((list) => list.map((z) => (z.id === editId ? record : z)));
    } else {
      this.customZones.update((list) => [...list, record]);
    }
    this.zonesDirty.set(true);
    this.zoneModalOpen.set(false);
  }

  deleteZone(zoneId: string): void {
    this.customZones.update((list) => list.filter((z) => z.id !== zoneId));
    this.zonesDirty.set(true);
  }

  async saveDeliverySettings(): Promise<void> {
    if (this.savingDelivery() || !this.hasFeature('delivery_charge')) return;
    const v = this.deliveryForm.getRawValue();
    this.savingDelivery.set(true);
    try {
      // Remove baseDistrict from any custom zone if user changed baseDistrict
      const cleanedZones = this.customZones()
        .map((z) => ({
          ...z,
          districts: z.districts.filter((d) => d !== v.baseDistrict),
        }))
        .filter((z) => z.districts.length > 0);

      await this.tenantAdmin.updateTenantSettings({
        deliveryConfig: {
          enabled: v.enabled,
          baseDistrict: v.baseDistrict || 'Dhaka',
          insideDhakaCharge: Math.max(0, Number(v.insideDhakaCharge) || 0),
          outsideDhakaCharge: Math.max(0, Number(v.outsideDhakaCharge) || 0),
          freeDeliveryAbove: Math.max(0, Number(v.freeDeliveryAbove) || 0),
          estimatedDaysInside: v.estimatedDaysInside.trim() || '1-2 days',
          estimatedDaysOutside: v.estimatedDaysOutside.trim() || '2-4 days',
          customZones: cleanedZones,
        },
      });
      this.customZones.set(cleanedZones);
      this.deliveryForm.markAsPristine();
      this.zonesDirty.set(false);
      this.toast.show(
        this.i18n.bi('Delivery settings saved', 'ডেলিভারি সেটিংস সংরক্ষিত হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingDelivery.set(false);
    }
  }

  async toggleMaintenanceMode(): Promise<void> {
    if (this.savingInstant()) return;
    const next = !this.maintenanceEnabled();
    this.maintenanceEnabled.set(next);
    this.savingInstant.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        orderSettings: this.mergedOrderSettings({
          maintenanceEnabled: next,
          maintenanceMessage: this.maintenanceForm.controls.message.value.trim().slice(0, 500),
        }),
      });
      this.toast.show(
        next
          ? this.i18n.bi('Maintenance mode enabled — Storefront is now offline', 'মেইনটেন্যান্স মোড চালু — স্টোরফ্রন্ট এখন অফলাইন')
          : this.i18n.bi('Maintenance mode off — Storefront is live', 'মেইনটেন্যান্স মোড বন্ধ — স্টোরফ্রন্ট এখন লাইভ'),
        undefined,
        next ? 'warning' : 'success',
      );
    } catch (err) {
      this.maintenanceEnabled.set(!next);
      this.toast.show(
        this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingInstant.set(false);
    }
  }

  applyMaintenancePreset(text: string): void {
    this.maintenanceForm.controls.message.setValue(text);
    this.maintenanceForm.markAsDirty();
  }

  async saveMaintenanceMessage(): Promise<void> {
    if (this.savingMaintenance()) return;
    const msg = this.maintenanceForm.controls.message.value.trim().slice(0, 500);
    this.savingMaintenance.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        orderSettings: this.mergedOrderSettings({
          maintenanceEnabled: this.maintenanceEnabled(),
          maintenanceMessage: msg,
        }),
      });
      this.maintenanceForm.markAsPristine();
      this.toast.show(
        this.i18n.bi('Maintenance announcement saved', 'মেইনটেন্যান্স বার্তা সংরক্ষিত হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingMaintenance.set(false);
    }
  }

  async saveOperationsDefaults(): Promise<void> {
    if (this.savingOperations()) return;
    const v = this.operationsForm.getRawValue();
    this.savingOperations.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        currencySymbol: v.currencySymbol.trim() || '৳',
        invoiceSettings: {
          prefix: v.invoicePrefix.trim() || 'INV',
          footerNote: v.invoiceFooterNote.trim(),
        },
        orderSettings: this.mergedOrderSettings({
          duplicateGuardMinutes: Number(v.duplicateGuardMinutes) || 15,
          preOrderEnabled: v.preOrderEnabled,
        }),
        productSettings: {
          defaultLowStockThreshold: Number(v.defaultLowStockThreshold) || 5,
          allowOutOfStockOrder: v.allowOutOfStockOrder,
        },
      });
      this.operationsForm.markAsPristine();
      this.toast.show(
        this.i18n.bi('Operational defaults saved', 'অপারেশনাল ডিফল্ট সংরক্ষিত হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingOperations.set(false);
    }
  }
}
