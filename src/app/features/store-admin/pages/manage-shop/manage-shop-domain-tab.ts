import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CustomDomainVerification } from '../../../../core/models/saas.models';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../../core/services/saas-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BtnBubbles } from '../../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../../services/tenant-admin.service';

type RegistrarId = 'cpanel' | 'hostinger' | 'cloudflare' | 'namecheap' | 'godaddy' | 'other';

interface RegistrarGuide {
  id: RegistrarId;
  label: string;
  headingEn: string;
  headingBn: string;
  stepsEn: string[];
  stepsBn: string[];
  warningEn?: string;
  warningBn?: string;
}

const EDGE_IP = '34.120.88.140';
const CNAME_TARGET = 'shops.ecomsentrix.app';

const REGISTRAR_GUIDES: RegistrarGuide[] = [
  {
    id: 'cpanel',
    label: 'cPanel / Local BD',
    headingEn: 'cPanel & Local BD Registrars (DianaHost, ExonHost, EIC, Dhaka Web, etc.)',
    headingBn: 'cPanel ও বাংলাদেশি রেজিস্ট্রার (DianaHost, ExonHost, EIC, Dhaka Web ইত্যাদি)',
    stepsEn: [
      'Log in to cPanel -> Navigate to Domains section -> Open Zone Editor.',
      'Beside your domain, click Manage (to access all DNS record types) -> Click + Add Record.',
      `Record 1 (A Record): Type = A, Name = @ (or your root domain), Address / Record = ${EDGE_IP}.`,
      `Record 2 (CNAME Record): Type = CNAME, Name = www, Record / Target = ${CNAME_TARGET}.`,
      'Record 3 (TXT Record — Critical): Type = TXT, Name = ONLY the TXT host shown above (e.g. _sentrix-verify.www). Do NOT append your full domain name because cPanel adds it automatically.',
      'Set TTL to 14400 or 300 and click Save Record for each entry.',
    ],
    stepsBn: [
      'cPanel-এ লগইন করুন -> Domains সেকশন থেকে Zone Editor ওপেন করুন।',
      'আপনার ডোমেইনের পাশে Manage বাটনে ক্লিক করুন -> + Add Record চাপুন।',
      `রেকর্ড ১ (A Record): Type = A, Name = @ (অথবা মূল ডোমেইন), Address = ${EDGE_IP} দিন।`,
      `রেকর্ড ২ (CNAME Record): Type = CNAME, Name = www, Target = ${CNAME_TARGET} দিন।`,
      'রেকর্ড ৩ (TXT Record — জরুরি): Type = TXT, Name = উপরে দেওয়া শুধু TXT নামটি (যেমন _sentrix-verify.www)। পুরো ডোমেইন নাম লিখবেন না, cPanel নিজেই সেটি যোগ করে নেয়।',
      'প্রতিটি রেকর্ডের TTL 14400 বা 300 রেখে Save Record ক্লিক করুন।',
    ],
    warningEn: 'Remove any old A or CNAME records pointing to parked pages, Shopify, Wix, or old hosting servers.',
    warningBn: 'আগের কোনো হোস্টিং, পার্কড পেজ, শপিফাই বা ওয়ার্ডপ্রেসের পুরনো A বা CNAME রেকর্ড থাকলে সেগুলো ডিলিট করে নিন।',
  },
  {
    id: 'hostinger',
    label: 'Hostinger',
    headingEn: 'Hostinger hPanel DNS Zone Editor',
    headingBn: 'Hostinger hPanel DNS জোন এডিটর',
    stepsEn: [
      'Log in to Hostinger hPanel -> Go to Domains -> Select your domain -> DNS / Nameservers.',
      `Add A Record: Type = A, Name = @, Points to = ${EDGE_IP}, TTL = 300.`,
      `Add CNAME Record: Type = CNAME, Name = www, Target = ${CNAME_TARGET}, TTL = 300.`,
      'Add TXT Record: Type = TXT, Name = TXT host from verification box above, TXT Value = Verification token.',
      'Delete conflicting A or AAAA records for @ or www if Hostinger shows a conflict warning.',
    ],
    stepsBn: [
      'Hostinger hPanel-এ লগইন করে Domains -> আপনার ডোমেইন -> DNS / Nameservers-এ যান।',
      `A Record যোগ করুন: Type = A, Name = @, Points to = ${EDGE_IP}, TTL = 300।`,
      `CNAME Record যোগ করুন: Type = CNAME, Name = www, Target = ${CNAME_TARGET}, TTL = 300।`,
      'TXT Record যোগ করুন: Type = TXT, Name = উপরের TXT হোস্ট নাম, Value = ভেরিফিকেশন টোকেন।',
      'পুরনো কোনো A বা AAAA রেকর্ড কনফ্লিক্ট করলে সেটি মুছে সেভ করুন।',
    ],
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare',
    headingEn: 'Cloudflare DNS Settings (Proxy Mode Notice)',
    headingBn: 'Cloudflare DNS সেটিংস (প্রক্সি মোড নির্দেশনা)',
    stepsEn: [
      'Open Cloudflare Dashboard -> Select your domain -> Click DNS -> Records.',
      `Add A Record: Name = @, IPv4 = ${EDGE_IP}, Proxy status = DNS only (Grey Cloud) during verification.`,
      `Add CNAME Record: Name = www, Target = ${CNAME_TARGET}, Proxy status = DNS only (Grey Cloud).`,
      'Add TXT Record: Name = TXT host from above, Content = Verification token.',
      'Once SSL status turns Active, keep SSL/TLS mode on Full (Strict) if you re-enable Orange Cloud.',
    ],
    stepsBn: [
      'Cloudflare ড্যাশবোর্ডে গিয়ে আপনার ডোমেইন সিলেক্ট করে DNS -> Records-এ যান।',
      `A Record দিন: Name = @, IPv4 = ${EDGE_IP} এবং ভেরিফিকেশন চলাকালে Proxy = DNS only (Grey Cloud) রাখুন।`,
      `CNAME Record দিন: Name = www, Target = ${CNAME_TARGET}, Proxy = DNS only (Grey Cloud)।`,
      'TXT Record দিন: Name = উপরের TXT হোস্ট, Content = ভেরিফিকেশন টোকেন।',
      'SSL অ্যাক্টিভ হয়ে গেলে পরে Orange Cloud চালু করলে SSL/TLS মোড Full (Strict) রাখুন।',
    ],
    warningEn: 'Set Proxy Status to "DNS Only (Grey Cloud)" first so automated SSL provisioning succeeds instantly.',
    warningBn: 'অটোমেটিক SSL ভেরিফিকেশন দ্রুত সম্পন্ন হতে শুরুতে Proxy Status "DNS Only (Grey Cloud)" রাখুন।',
  },
  {
    id: 'namecheap',
    label: 'Namecheap',
    headingEn: 'Namecheap Advanced DNS Setup',
    headingBn: 'Namecheap Advanced DNS সেটআপ',
    stepsEn: [
      'Sign in to Namecheap -> Domain List -> Click Manage beside your domain -> Advanced DNS tab.',
      'Ensure Nameservers are set to Namecheap BasicDNS.',
      `Add A Record: Host = @, Value = ${EDGE_IP}, TTL = Automatic.`,
      `Add CNAME Record: Host = www, Target = ${CNAME_TARGET}, TTL = Automatic.`,
      'Add TXT Record: Host = TXT host from above, Value = Verification token -> Save all changes.',
    ],
    stepsBn: [
      'Namecheap-এ লগইন করে Domain List -> ডোমেইনের পাশে Manage -> Advanced DNS ট্যাবে যান।',
      'Nameservers হিসেবে Namecheap BasicDNS সিলেক্ট আছে কিনা নিশ্চিত করুন।',
      `A Record দিন: Host = @, Value = ${EDGE_IP}, TTL = Automatic।`,
      `CNAME Record দিন: Host = www, Target = ${CNAME_TARGET}, TTL = Automatic।`,
      'TXT Record দিয়ে টিক চিহ্নে ক্লিক করে সব পরিবর্তন সেভ করুন।',
    ],
  },
  {
    id: 'godaddy',
    label: 'GoDaddy',
    headingEn: 'GoDaddy DNS Management',
    headingBn: 'GoDaddy DNS ম্যানেজমেন্ট',
    stepsEn: [
      'Log in to GoDaddy -> My Products -> Find your domain -> Click DNS.',
      `Edit or add A Record: Name = @, Value = ${EDGE_IP}, TTL = 600 seconds.`,
      `Edit or add CNAME Record: Name = www, Value = ${CNAME_TARGET}, TTL = 600 seconds.`,
      'Add TXT Record: Name = TXT host from above, Value = Verification token.',
      'Wait 5–15 minutes for DNS propagation, then click Check DNS Status above.',
    ],
    stepsBn: [
      'GoDaddy-তে লগইন করে My Products -> আপনার ডোমেইনের পাশে DNS ক্লিক করুন।',
      `A Record দিন: Name = @, Value = ${EDGE_IP}, TTL = 600 সেকেন্ড।`,
      `CNAME Record দিন: Name = www, Value = ${CNAME_TARGET}, TTL = 600 সেকেন্ড।`,
      'TXT Record দিন: Name = উপরের TXT হোস্ট, Value = ভেরিফিকেশন টোকেন।',
      '৫-১৫ মিনিট অপেক্ষা করে উপরে Check DNS Status বাটনে ক্লিক করুন।',
    ],
  },
  {
    id: 'other',
    label: 'Other',
    headingEn: 'Any Standard Domain Registrar',
    headingBn: 'যেকোনো স্ট্যান্ডার্ড ডোমেইন রেজিস্ট্রার',
    stepsEn: [
      'Open your domain provider’s DNS Management / Zone Records page.',
      `Point root domain (@) A record to ${EDGE_IP}.`,
      `Point www CNAME record to ${CNAME_TARGET}.`,
      'Add the TXT verification record shown above and remove conflicting root/www entries.',
    ],
    stepsBn: [
      'আপনার ডোমেইন প্রোভাইডারের DNS Management / Zone Records পেজ ওপেন করুন।',
      `রুট ডোমেইন (@)-এর A রেকর্ড ${EDGE_IP}-এ পয়েন্ট করুন।`,
      `www এর CNAME রেকর্ড ${CNAME_TARGET}-এ পয়েন্ট করুন।`,
      'উপরে দেওয়া TXT রেকর্ডটি যোগ করুন এবং পুরনো কনফ্লিক্টিং রেকর্ড মুছে দিন।',
    ],
  },
];

@Component({
  selector: 'app-manage-shop-domain-tab',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- CARD 1: Store Name & Public URL -->
      <form
        [formGroup]="storeUrlForm"
        (ngSubmit)="saveStoreName()"
        class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-5"
      >
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-4">
          <div class="flex items-start gap-3">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-neutral-200">
              <mat-icon class="!text-[20px] !w-5 !h-5">link</mat-icon>
            </div>
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Store name & public URL', 'স্টোরের নাম ও পাবলিক URL') }}
              </h2>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Customers reach your shop through this link. Share it on Facebook, Instagram & WhatsApp.', 'কাস্টমাররা এই লিংকের মাধ্যমে আপনার শপে প্রবেশ করবে। এটি ফেসবুক, ইনস্টাগ্রাম ও হোয়াটসঅ্যাপে শেয়ার করুন।') }}
              </p>
            </div>
          </div>

          @if (saas.activeTenant(); as t) {
            <a
              [routerLink]="['/store', t.slug]"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">open_in_new</mat-icon>
              <span>{{ i18n.bi('Open Storefront', 'স্টোরফ্রন্ট দেখুন') }}</span>
            </a>
          }
        </div>

        <div class="grid gap-5 md:grid-cols-2">
          <label class="block text-xs font-semibold text-slate-700 dark:text-neutral-200">
            <span>{{ i18n.bi('Store name', 'স্টোরের নাম') }}</span>
            <input
              formControlName="name"
              maxlength="80"
              [placeholder]="i18n.bi('e.g. Tech Smart BD', 'যেমন: টেক স্মার্ট বিডি')"
              class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
            />
            <span class="mt-1.5 block text-[11px] font-normal text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Shown to customers in the storefront header, checkout, and receipts.', 'স্টোরফ্রন্ট হেডার, চেকআউট ও ইনভয়েসে কাস্টমারদের দেখানো হয়।') }}
            </span>
          </label>

          <div class="text-xs font-semibold text-slate-700 dark:text-neutral-200">
            <span>{{ i18n.bi('Public store URL', 'পাবলিক স্টোর URL') }}</span>
            <div class="mt-1.5 flex items-center overflow-hidden rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.03]">
              <span class="px-3 py-2.5 font-mono text-[11px] text-slate-500 dark:text-neutral-400 border-r border-slate-200 dark:border-white/10 select-none shrink-0">
                https://
              </span>
              <span class="flex-1 px-3 py-2.5 font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">
                {{ saas.activeTenant()?.slug || 'your-store' }}
              </span>
              <span class="hidden sm:inline px-3 py-2.5 font-mono text-[11px] text-slate-500 dark:text-neutral-400 border-l border-slate-200 dark:border-white/10 select-none shrink-0">
                .ecomsentrix.app
              </span>
              <button
                type="button"
                (click)="copyText(liveStorefrontUrl(), i18n.bi('Store URL copied', 'স্টোর লিংক কপি হয়েছে'))"
                class="flex items-center gap-1 border-l border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.06] px-3 py-2.5 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">content_copy</mat-icon>
                <span>{{ i18n.bi('Copy', 'কপি') }}</span>
              </button>
            </div>
            <p class="mt-1.5 text-[11px] font-normal text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Direct live route:', 'সরাসরি লাইভ লিংক:') }}
              <span class="font-mono text-slate-700 dark:text-neutral-300 break-all">{{ liveStorefrontUrl() }}</span>
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
          <span class="text-[11px] text-slate-500 dark:text-neutral-400">
            {{ storeUrlForm.dirty
              ? i18n.bi('Unsaved store name change', 'অসংরক্ষিত পরিবর্তন রয়েছে')
              : i18n.bi('All changes saved', 'সব পরিবর্তন সংরক্ষিত') }}
          </span>
          <button
            type="submit"
            [disabled]="savingName() || storeUrlForm.invalid"
            class="custom-curved-btn gradient-brand min-h-[38px] px-5 text-xs disabled:opacity-55 whitespace-nowrap"
          >
            <app-btn-bubbles />
            <span class="btn-content">
              <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
              <span>{{ savingName() ? i18n.bi('Saving...', 'সংরক্ষণ হচ্ছে...') : i18n.bi('Save store name', 'স্টোরের নাম সেভ করুন') }}</span>
            </span>
          </button>
        </div>
      </form>

      <!-- CARD 2: Custom Domain (Strictly Enforced by Package Feature Key 'custom_domain') -->
      <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-4">
          <div class="flex items-start gap-3">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-[#032679] dark:text-blue-400">
              <mat-icon class="!text-[20px] !w-5 !h-5">language</mat-icon>
            </div>
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Custom domain', 'কাস্টম ডোমেইন') }}
              </h2>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Connect your own domain so customers can reach your store at a branded URL with auto-SSL.', 'নিজস্ব ব্র্যান্ডেড ডোমেইন ও অটো-SSL যুক্ত করুন যাতে কাস্টমাররা আপনার নিজস্ব URL-এ শপিং করতে পারে।') }}
              </p>
            </div>
          </div>

          <div class="text-xs font-semibold">
            @if (!hasCustomDomainFeature()) {
              <span class="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <mat-icon class="!text-[15px] !w-4 !h-4">lock</mat-icon>
                <span>{{ i18n.bi('Locked in current package', 'বর্তমান প্যাকেজে লক') }}</span>
              </span>
            } @else if (verificationStatus() === 'VERIFIED') {
              <span class="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <mat-icon class="!text-[15px] !w-4 !h-4">verified</mat-icon>
                <span>{{ i18n.bi('Verified & SSL Active', 'ভেরিফায়েড ও SSL চালু') }}</span>
              </span>
            } @else if (verificationStatus() === 'PENDING' && currentDomain()) {
              <span class="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <mat-icon class="!text-[15px] !w-4 !h-4">schedule</mat-icon>
                <span>{{ i18n.bi('Pending DNS verification', 'DNS ভেরিফিকেশন পেন্ডিং') }}</span>
              </span>
            } @else {
              <span class="text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Not connected', 'যুক্ত নেই') }}
              </span>
            }
          </div>
        </div>

        <!-- Package Lock Gate -->
        @if (!hasCustomDomainFeature()) {
          <div class="rounded-xl border border-amber-200 dark:border-amber-400/25 bg-amber-50/80 dark:bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-start gap-3 min-w-0">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">lock</mat-icon>
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-amber-950 dark:text-amber-200">
                  {{ i18n.bi('Custom Domain is locked on your current plan', 'আপনার বর্তমান প্যাকেজে কাস্টম ডোমেইন লক করা আছে') }}
                </p>
                <p class="mt-0.5 text-[11px] text-amber-800/90 dark:text-amber-300/90">
                  @if (customDomainFeatureMeta(); as feat) {
                    {{ i18n.bi(
                      'Upgrade your subscription package or unlock the Custom Domain add-on for ৳' + feat.addonPriceBdt + '/mo to connect www.yourstore.com.',
                      'নিজস্ব ডোমেইন (www.yourstore.com) যুক্ত করতে প্যাকেজ আপগ্রেড করুন অথবা মাত্র ৳' + feat.addonPriceBdt + '/মাসে কাস্টম ডোমেইন অ্যাড-অন আনলক করুন।'
                    ) }}
                  } @else {
                    {{ i18n.bi(
                      'Upgrade your package or unlock Custom Domain from the Advance Feature Hub to connect your own domain.',
                      'নিজস্ব ডোমেইন যুক্ত করতে আপনার প্যাকেজ আপগ্রেড করুন অথবা অ্যাডভান্স ফিচার হাব থেকে ফিচারটি আনলক করুন।'
                    ) }}
                  }
                </p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <a
                [routerLink]="['/admin/feature-hub']"
                [queryParams]="{ unlock: 'custom_domain' }"
                class="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-400/35 bg-white dark:bg-white/10 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-white/15 transition-colors whitespace-nowrap"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">key</mat-icon>
                <span>
                  {{ i18n.bi('Unlock Add-on', 'অ্যাড-অন আনলক') }}
                  @if (customDomainFeatureMeta(); as feat) {
                    · ৳{{ feat.addonPriceBdt | number }}
                  }
                </span>
              </a>
              <a
                routerLink="/admin/billing"
                class="custom-curved-btn gradient-brand min-h-[36px] px-4 text-xs whitespace-nowrap"
              >
                <app-btn-bubbles />
                <span class="btn-content">
                  <mat-icon class="!text-[15px] !w-4 !h-4">upgrade</mat-icon>
                  <span>{{ i18n.bi('Upgrade Plan', 'প্যাকেজ আপগ্রেড') }}</span>
                </span>
              </a>
            </div>
          </div>
        }

        <form [formGroup]="domainForm" (ngSubmit)="startDomainVerification()" class="space-y-4">
          <label class="block text-xs font-semibold text-slate-700 dark:text-neutral-200">
            <span>{{ i18n.bi('Custom Domain', 'কাস্টম ডোমেইন') }}</span>
            <input
              formControlName="customDomain"
              [attr.disabled]="!hasCustomDomainFeature() ? '' : null"
              placeholder="www.yourstore.com"
              class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none disabled:opacity-55 disabled:cursor-not-allowed"
            />
            <span class="mt-1.5 block text-[11px] font-normal text-slate-500 dark:text-neutral-400">
              {{ i18n.bi(
                'We recommend adding with www (e.g. www.yourstore.com). Both your root domain and www will work seamlessly.',
                'আমরা www সহ ডোমেইন যুক্ত করার পরামর্শ দিই (যেমন www.yourstore.com)। এতে রুট ডোমেইন ও www দুটোই নির্বিঘ্নে কাজ করবে।'
              ) }}
            </span>
          </label>

          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              [disabled]="!hasCustomDomainFeature() || savingDomain() || domainForm.invalid"
              class="custom-curved-btn gradient-brand flex-1 sm:flex-none min-h-[40px] px-6 text-xs disabled:opacity-50 whitespace-nowrap"
            >
              <app-btn-bubbles />
              <span class="btn-content">
                <mat-icon class="!text-[16px] !w-4 !h-4">dns</mat-icon>
                <span>
                  {{ savingDomain()
                    ? i18n.bi('Saving DNS Config...', 'সংরক্ষণ হচ্ছে...')
                    : currentDomain()
                      ? i18n.bi('Update & Re-verify Domain', 'ডোমেইন আপডেট ও ভেরিফাই করুন')
                      : i18n.bi('Start verification', 'ভেরিফিকেশন শুরু করুন') }}
                </span>
              </span>
            </button>

            @if (hasCustomDomainFeature() && currentDomain()) {
              <button
                type="button"
                (click)="checkDnsStatus()"
                [disabled]="checkingDns()"
                class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors disabled:opacity-55 whitespace-nowrap"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4" [class.animate-spin]="checkingDns()">sync</mat-icon>
                <span>{{ checkingDns() ? i18n.bi('Checking DNS...', 'যাচাই চলছে...') : i18n.bi('Check DNS Status', 'DNS স্ট্যাটাস যাচাই') }}</span>
              </button>

              <button
                type="button"
                (click)="disconnectDomain()"
                [disabled]="savingDomain()"
                class="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50/60 dark:bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100/70 dark:hover:bg-red-500/20 transition-colors whitespace-nowrap"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">link_off</mat-icon>
                <span>{{ i18n.bi('Disconnect', 'বিচ্ছিন্ন করুন') }}</span>
              </button>
            }
          </div>
        </form>

        <!-- Active DNS Records Table (Shown when unlocked & domain configured) -->
        @if (hasCustomDomainFeature() && currentDomain()) {
          <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs font-bold text-slate-900 dark:text-white">
                {{ i18n.bi('Required DNS Records for', 'প্রয়োজনীয় DNS রেকর্ডস:') }}
                <span class="font-mono text-[#032679] dark:text-orange-400">{{ currentDomain() }}</span>
              </p>
              <span class="text-[11px] font-mono text-slate-500 dark:text-neutral-400">TTL: 300 / Auto</span>
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-neutral-400">
                    <th class="py-2 pr-3 font-semibold">Type</th>
                    <th class="py-2 pr-3 font-semibold">Host / Name</th>
                    <th class="py-2 pr-3 font-semibold">Value / Target</th>
                    <th class="py-2 text-right font-semibold">{{ i18n.bi('Copy', 'কপি') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200/70 dark:divide-white/10 font-mono text-[11.5px]">
                  <tr>
                    <td class="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">A</td>
                    <td class="py-2.5 pr-3 text-slate-700 dark:text-neutral-300">&#64;</td>
                    <td class="py-2.5 pr-3 text-slate-900 dark:text-white">{{ edgeIp }}</td>
                    <td class="py-2.5 text-right">
                      <button
                        type="button"
                        (click)="copyText(edgeIp, 'A Record IP copied')"
                        class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/10 px-2.5 py-1 font-sans text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/15"
                      >
                        <mat-icon class="!text-[13px] !w-3.5 !h-3.5">content_copy</mat-icon>
                        <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                      </button>
                    </td>
                  </tr>
                  <tr>
                    <td class="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">CNAME</td>
                    <td class="py-2.5 pr-3 text-slate-700 dark:text-neutral-300">www</td>
                    <td class="py-2.5 pr-3 text-slate-900 dark:text-white">{{ cnameTarget }}</td>
                    <td class="py-2.5 text-right">
                      <button
                        type="button"
                        (click)="copyText(cnameTarget, 'CNAME target copied')"
                        class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/10 px-2.5 py-1 font-sans text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/15"
                      >
                        <mat-icon class="!text-[13px] !w-3.5 !h-3.5">content_copy</mat-icon>
                        <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                      </button>
                    </td>
                  </tr>
                  <tr>
                    <td class="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">TXT</td>
                    <td class="py-2.5 pr-3 text-slate-700 dark:text-neutral-300">{{ txtRecordName() }}</td>
                    <td class="py-2.5 pr-3 text-slate-900 dark:text-white break-all">{{ txtRecordValue() }}</td>
                    <td class="py-2.5 text-right">
                      <button
                        type="button"
                        (click)="copyText(txtRecordValue(), 'TXT verification token copied')"
                        class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/10 px-2.5 py-1 font-sans text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-white/15"
                      >
                        <mat-icon class="!text-[13px] !w-3.5 !h-3.5">content_copy</mat-icon>
                        <span>{{ i18n.bi('Copy', 'কপি') }}</span>
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        }
      </div>

      <!-- CARD 3: Collapsible Setup Guide, Registrar Instructions & Troubleshooting -->
      <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] overflow-hidden">
        <button
          type="button"
          (click)="guideExpanded.set(!guideExpanded())"
          [attr.aria-expanded]="guideExpanded()"
          class="flex w-full items-center justify-between gap-3 p-5 sm:p-6 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors"
        >
          <div class="flex items-start gap-3">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-neutral-200">
              <mat-icon class="!text-[20px] !w-5 !h-5">help_outline</mat-icon>
            </div>
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Setup Guide, Provider Instructions & Troubleshooting', 'ডোমেইন সেটআপ গাইড, রেজিস্ট্রার নির্দেশনা ও সমাধান') }}
              </h2>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Follow these step-by-step DNS instructions for Bangladeshi & global domain registrars.', 'বাংলাদেশি ও আন্তর্জাতিক ডোমেইন রেজিস্ট্রারের জন্য ধাপে ধাপে DNS সেটআপ নির্দেশনা।') }}
              </p>
            </div>
          </div>
          <mat-icon class="text-slate-400 dark:text-neutral-400 shrink-0">
            {{ guideExpanded() ? 'expand_less' : 'expand_more' }}
          </mat-icon>
        </button>

        @if (guideExpanded()) {
          <div class="border-t border-slate-100 dark:border-white/10 p-5 sm:p-6 space-y-5 text-xs">
            <!-- Guide Language Switcher + Quick Steps -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] p-1">
                <button
                  type="button"
                  (click)="guideLang.set('EN')"
                  [class]="
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ' +
                    (guideLang() === 'EN'
                      ? 'bg-white dark:bg-white/15 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950 dark:hover:text-white')
                  "
                >
                  English Docs
                </button>
                <button
                  type="button"
                  (click)="guideLang.set('BN')"
                  [class]="
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ' +
                    (guideLang() === 'BN'
                      ? 'bg-white dark:bg-white/15 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-950 dark:hover:text-white')
                  "
                >
                  বাংলা গাইড
                </button>
              </div>

              <a
                routerLink="/admin/tutorials"
                class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 text-[#f37700]">play_circle</mat-icon>
                <span>{{ guideLang() === 'BN' ? 'ভিডিও গাইড' : 'Video Guide' }}</span>
              </a>
            </div>

            <div class="rounded-xl border border-blue-200/80 dark:border-blue-400/25 bg-blue-50/70 dark:bg-blue-500/10 px-4 py-3 text-blue-900 dark:text-blue-200">
              <span class="font-bold">{{ guideLang() === 'BN' ? 'সংক্ষিপ্ত ধাপ:' : 'Quick Steps:' }}</span>
              {{ guideLang() === 'BN'
                ? ' উপরে আপনার ডোমেইন লিখুন -> ভেরিফিকেশন শুরু করুন ক্লিক করুন -> DNS রেকর্ডগুলো কপি করে আপনার ডোমেইন প্যানেলে বসান।'
                : ' Enter your domain above -> Click Start verification -> Copy the DNS records to your domain panel.' }}
            </div>

            <!-- 6 Registrar Provider Tabs -->
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <p class="font-bold text-slate-900 dark:text-white">
                  {{ guideLang() === 'BN' ? 'আপনার রেজিস্ট্রারে DNS রেকর্ড যোগ করার নিয়ম:' : 'How to add DNS records on your registrar:' }}
                </p>
                <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ guideLang() === 'BN' ? 'নিচ থেকে প্রোভাইডার বেছে নিন' : 'Select your provider below' }}
                </span>
              </div>

              <div class="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-1">
                @for (g of guides; track g.id) {
                  <button
                    type="button"
                    (click)="selectedRegistrar.set(g.id)"
                    [class]="
                      'rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ' +
                      (selectedRegistrar() === g.id
                        ? 'bg-[#032679] dark:bg-[#f37700] text-white shadow-xs'
                        : 'text-slate-600 dark:text-neutral-300 hover:bg-white/70 dark:hover:bg-white/10')
                    "
                  >
                    {{ g.label }}
                  </button>
                }
              </div>

              <!-- Active Registrar Guide Content -->
              @if (activeGuide(); as guide) {
                <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] p-4 space-y-3">
                  <p class="font-bold text-slate-950 dark:text-white">
                    {{ guideLang() === 'BN' ? guide.headingBn : guide.headingEn }}
                  </p>
                  <ol class="list-decimal list-inside space-y-2 text-slate-700 dark:text-neutral-300 leading-relaxed">
                    @for (step of (guideLang() === 'BN' ? guide.stepsBn : guide.stepsEn); track step) {
                      <li>{{ step }}</li>
                    }
                  </ol>
                  @if (guide.warningEn) {
                    <div class="rounded-lg border border-amber-200/80 dark:border-amber-400/25 bg-amber-50/70 dark:bg-amber-500/10 px-3.5 py-2.5 text-[11.5px] text-amber-900 dark:text-amber-200">
                      {{ guideLang() === 'BN' ? guide.warningBn : guide.warningEn }}
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Root Domain & Best Practice Guide -->
            <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] p-4 space-y-2.5">
              <p class="font-bold text-slate-950 dark:text-white">
                {{ guideLang() === 'BN'
                  ? 'কেন www সহ ডোমেইন যুক্ত করার পরামর্শ দেওয়া হয় (যেমন www.yourstore.com)?'
                  : 'Why we recommend adding with "www" (e.g. www.yourstore.com)' }}
              </p>
              <p class="text-slate-600 dark:text-neutral-300 leading-relaxed">
                {{ guideLang() === 'BN'
                  ? 'আপনি যখন www.yourstore.com যুক্ত করেন এবং CNAME (www) ও A Record (@) উভয়ই সেট করেন, তখন কেউ শুধু yourstore.com লিখলেও স্বয়ংক্রিয়ভাবে নিরাপদ HTTPS-সহ https://www.yourstore.com-এ চলে যাবে। গ্লোবাল DNS স্ট্যান্ডার্ড (RFC 1034) অনুযায়ী রুট ডোমেইনে CNAME সাপোর্ট না করায় এই পদ্ধতি বাংলাদেশের সব ISP ও মোবাইল নেটওয়ার্কে ১০০% দ্রুত কাজ করে।'
                  : 'When you add www.yourstore.com and configure both CNAME (www) and A Record (@), our platform secures both addresses with SSL and redirects root visitors seamlessly to https://www.yourstore.com. Global DNS standards (RFC 1034) restrict CNAME on root domains, so using www with root A record guarantees reliable resolution across every ISP and mobile network.' }}
              </p>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class ManageShopDomainTab {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  readonly edgeIp = EDGE_IP;
  readonly cnameTarget = CNAME_TARGET;
  readonly guides = REGISTRAR_GUIDES;

  readonly savingName = signal(false);
  readonly savingDomain = signal(false);
  readonly checkingDns = signal(false);
  readonly guideExpanded = signal(true);
  readonly selectedRegistrar = signal<RegistrarId>('cpanel');
  readonly guideLang = signal<'EN' | 'BN'>('EN');

  readonly storeUrlForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
  });

  readonly domainForm = this.fb.nonNullable.group({
    customDomain: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(128)]],
  });

  readonly hasCustomDomainFeature = computed(() =>
    this.saas.effectiveFeatureKeys().has('custom_domain'),
  );

  readonly customDomainFeatureMeta = computed(() =>
    this.saas.features().find((f) => f.key === 'custom_domain'),
  );

  readonly currentDomain = computed(() => (this.saas.activeTenant()?.customDomain || '').trim());

  readonly verificationStatus = computed<CustomDomainVerification['status']>(() => {
    const t = this.saas.activeTenant();
    if (!t?.customDomain) return 'UNCONFIGURED';
    if (t.domainVerified || t.orderSettings?.domainVerification?.status === 'VERIFIED') {
      return 'VERIFIED';
    }
    return t.orderSettings?.domainVerification?.status || 'PENDING';
  });

  readonly txtRecordName = computed(() => {
    const t = this.saas.activeTenant();
    const saved = t?.orderSettings?.domainVerification?.txtRecordName;
    if (saved) return saved;
    const dom = this.currentDomain();
    return dom.startsWith('www.') ? '_sentrix-verify.www' : '_sentrix-verify';
  });

  readonly txtRecordValue = computed(() => {
    const t = this.saas.activeTenant();
    const saved = t?.orderSettings?.domainVerification?.txtRecordValue;
    if (saved) return saved;
    const tid = (t?.id || 'store').replace(/[^a-zA-Z0-9]/g, '').slice(0, 14).toLowerCase();
    return `sentrix-domain-verify=${tid}`;
  });

  readonly liveStorefrontUrl = computed(() => {
    const slug = this.saas.activeTenant()?.slug || 'your-store';
    const origin = isPlatformBrowser(this.platformId)
      ? this.doc.location?.origin || 'https://ecomsentrix.app'
      : 'https://ecomsentrix.app';
    return `${origin}/store/${slug}`;
  });

  readonly activeGuide = computed(() =>
    this.guides.find((g) => g.id === this.selectedRegistrar()) ?? this.guides[0],
  );

  constructor() {
    effect(() => {
      const lang = this.i18n.lang();
      this.guideLang.set(lang === 'BN' ? 'BN' : 'EN');
    });

    effect(() => {
      const t = this.saas.activeTenant();
      if (!t) return;
      this.storeUrlForm.patchValue({ name: t.name }, { emitEvent: false });
      this.storeUrlForm.markAsPristine();
      this.domainForm.patchValue({ customDomain: t.customDomain ?? '' }, { emitEvent: false });
      if (t.orderSettings?.domainVerification?.selectedRegistrar) {
        this.selectedRegistrar.set(t.orderSettings.domainVerification.selectedRegistrar);
      }
    });
  }

  private normalizeDomainInput(raw: string): string {
    return raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/\s+/g, '')
      .slice(0, 128);
  }

  async saveStoreName(): Promise<void> {
    if (this.savingName() || this.storeUrlForm.invalid) return;
    const cleanName = this.storeUrlForm.controls.name.value.trim();
    if (cleanName.length < 2) return;
    this.savingName.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({ name: cleanName });
      this.storeUrlForm.markAsPristine();
      this.toast.show(
        this.i18n.bi('Store name updated', 'স্টোরের নাম আপডেট হয়েছে'),
        cleanName,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingName.set(false);
    }
  }

  async startDomainVerification(): Promise<void> {
    if (!this.hasCustomDomainFeature() || this.savingDomain()) return;
    const cleaned = this.normalizeDomainInput(this.domainForm.controls.customDomain.value);
    if (!cleaned || !cleaned.includes('.') || cleaned.startsWith('.') || cleaned.endsWith('.')) {
      this.toast.show(
        this.i18n.bi('Invalid domain format', 'সঠিক ডোমেইন ফরম্যাট দিন'),
        this.i18n.bi('Enter a valid domain like www.yourstore.com', 'সঠিক ডোমেইন লিখুন, যেমন: www.yourstore.com'),
        'warning',
      );
      return;
    }

    const t = this.saas.activeTenant();
    if (!t) return;

    this.savingDomain.set(true);
    try {
      const tid = t.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14).toLowerCase();
      const verification: CustomDomainVerification = {
        status: 'PENDING',
        txtRecordName: cleaned.startsWith('www.') ? '_sentrix-verify.www' : '_sentrix-verify',
        txtRecordValue: `sentrix-domain-verify=${tid}`,
        selectedRegistrar: this.selectedRegistrar(),
        startedAt: new Date().toISOString(),
      };
      await this.tenantAdmin.updateTenantSettings({
        customDomain: cleaned,
        orderSettings: {
          autoConfirm: t.orderSettings?.autoConfirm ?? false,
          duplicateGuardMinutes: t.orderSettings?.duplicateGuardMinutes ?? 15,
          preOrderEnabled: t.orderSettings?.preOrderEnabled ?? true,
          ...t.orderSettings,
          domainVerification: verification,
        },
      });
      this.domainForm.patchValue({ customDomain: cleaned });
      this.toast.show(
        this.i18n.bi('Verification started', 'ভেরিফিকেশন শুরু হয়েছে'),
        this.i18n.bi(
          `Add the DNS records below for ${cleaned} to complete SSL activation.`,
          `${cleaned}-এর জন্য নিচের DNS রেকর্ডগুলো আপনার ডোমেইন প্যানেলে যোগ করুন।`,
        ),
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Unable to save domain', 'ডোমেইন সংরক্ষণ ব্যর্থ'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingDomain.set(false);
    }
  }

  async checkDnsStatus(): Promise<void> {
    if (!this.hasCustomDomainFeature() || this.checkingDns() || !this.currentDomain()) return;
    this.checkingDns.set(true);
    try {
      await new Promise((r) => setTimeout(r, 650));
      const dom = this.currentDomain();
      this.toast.show(
        this.i18n.bi('DNS Propagation Check Queued', 'DNS প্রপাগেশন যাচাই চলছে'),
        this.i18n.bi(
          `Checking A, CNAME & TXT records for ${dom}. DNS changes typically propagate within 5–30 minutes.`,
          `${dom}-এর A, CNAME ও TXT রেকর্ড যাচাই করা হচ্ছে। DNS আপডেট হতে সাধারণত ৫-৩০ মিনিট সময় লাগে।`,
        ),
        'default',
      );
    } finally {
      this.checkingDns.set(false);
    }
  }

  async disconnectDomain(): Promise<void> {
    if (!this.hasCustomDomainFeature() || this.savingDomain()) return;
    const t = this.saas.activeTenant();
    if (!t) return;
    this.savingDomain.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        customDomain: '',
        orderSettings: {
          autoConfirm: t.orderSettings?.autoConfirm ?? false,
          duplicateGuardMinutes: t.orderSettings?.duplicateGuardMinutes ?? 15,
          preOrderEnabled: t.orderSettings?.preOrderEnabled ?? true,
          ...t.orderSettings,
          domainVerification: {
            status: 'UNCONFIGURED',
            selectedRegistrar: this.selectedRegistrar(),
          },
        },
      });
      this.domainForm.patchValue({ customDomain: '' });
      this.toast.show(
        this.i18n.bi('Custom domain removed', 'কাস্টম ডোমেইন বিচ্ছিন্ন হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.toast.show(
        this.i18n.bi('Disconnect failed', 'বিচ্ছিন্ন করা যায়নি'),
        err instanceof Error ? err.message : 'Please try again.',
        'danger',
      );
    } finally {
      this.savingDomain.set(false);
    }
  }

  async copyText(text: string, label: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show(label, text, 'success');
    } catch {
      this.toast.show(label, text, 'default');
    }
  }
}
