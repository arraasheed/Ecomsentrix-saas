import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../../core/services/saas-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BtnBubbles } from '../../../../shared/ui/btn-bubbles';
import { TenantAdminService } from '../../services/tenant-admin.service';

type SmsProvider = 'BULKSMSBD' | 'SSL_WIRELESS' | 'GREENWEB' | 'MIM_SMS' | 'CUSTOM';
type ChatProvider = 'WHATSAPP' | 'MESSENGER' | 'TAWK' | 'CRISP' | 'CUSTOM';

@Component({
  selector: 'app-manage-shop-policies-tab',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeModals()',
  },
  template: `
    <div class="space-y-6 text-xs">
      <!-- Top Row: Shop Policy (Left) + Social Links (Right) -->
      <div class="grid gap-6 lg:grid-cols-12 items-start">
        <!-- CARD 1: Shop Policy -->
        <form
          [formGroup]="policyForm"
          (ngSubmit)="savePolicies()"
          class="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-2.5">
              <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">gavel</mat-icon>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Shop Policy', 'শপ পলিসি') }}
                </h2>
                <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Set your store return, shipping, and privacy policies displayed on your storefront.', 'স্টোরফ্রন্টে প্রদর্শিত রিটার্ন, শিপিং ও প্রাইভেসি পলিসি নির্ধারণ করুন।') }}
                </p>
              </div>
            </div>
            <a
              routerLink="/admin/content/pages"
              class="inline-flex items-center gap-1 text-[11px] font-semibold text-[#032679] dark:text-orange-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>{{ i18n.bi('Terms & About', 'শর্তাবলী ও অ্যাবাউট') }}</span>
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">north_east</mat-icon>
            </a>
          </div>

          <label class="block font-semibold text-slate-700 dark:text-neutral-200">
            <span>{{ i18n.bi('Return Policy', 'রিটার্ন পলিসি') }}</span>
            <textarea
              formControlName="returnPolicy"
              rows="4"
              maxlength="4000"
              [placeholder]="i18n.bi('Explain your 7-day return & exchange rules, damaged item replacement, and refund timeline...', '৭ দিনের রিটার্ন ও এক্সচেঞ্জ নিয়ম, ড্যামেজ পণ্য পরিবর্তন এবং রিফান্ডের সময়সীমা লিখুন...')"
              class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
            ></textarea>
          </label>

          <label class="block font-semibold text-slate-700 dark:text-neutral-200">
            <span>{{ i18n.bi('Shipping Policy', 'শিপিং পলিসি') }}</span>
            <textarea
              formControlName="shippingPolicy"
              rows="4"
              maxlength="4000"
              [placeholder]="i18n.bi('Describe Inside Dhaka / Outside Dhaka delivery timeframe, courier partners, and parcel inspection...', 'ঢাকার ভিতরে ও বাইরে ডেলিভারি সময়, কুরিয়ার পার্টনার এবং পার্সেল চেক করার নিয়ম লিখুন...')"
              class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
            ></textarea>
          </label>

          <label class="block font-semibold text-slate-700 dark:text-neutral-200">
            <span>{{ i18n.bi('Privacy Policy', 'প্রাইভেসি পলিসি') }}</span>
            <textarea
              formControlName="privacyPolicy"
              rows="4"
              maxlength="4000"
              [placeholder]="i18n.bi('How customer phone numbers, addresses, and order records are protected...', 'কাস্টমারের ফোন নম্বর, ঠিকানা ও অর্ডার তথ্য কীভাবে সুরক্ষিত রাখা হয়...')"
              class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
            ></textarea>
          </label>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-white/10 pt-3">
            <span class="text-[11px] text-slate-500 dark:text-neutral-400">
              {{ policyForm.dirty ? i18n.bi('Unsaved changes', 'অসংরক্ষিত পরিবর্তন রয়েছে') : i18n.bi('All changes saved', 'সব পরিবর্তন সংরক্ষিত') }}
            </span>
            <button
              type="submit"
              [disabled]="savingPolicies()"
              class="custom-curved-btn gradient-brand min-h-[38px] px-5 text-xs disabled:opacity-55 whitespace-nowrap"
            >
              <app-btn-bubbles />
              <span class="btn-content">
                <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
                <span>{{ savingPolicies() ? i18n.bi('Updating...', 'আপডেট হচ্ছে...') : i18n.bi('Update Policies', 'পলিসি আপডেট করুন') }}</span>
              </span>
            </button>
          </div>
        </form>

        <!-- CARD 2: Social Links -->
        <form
          [formGroup]="socialForm"
          (ngSubmit)="saveSocialLinks()"
          class="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-4"
        >
          <div class="flex items-start gap-2.5">
            <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">share</mat-icon>
            <div>
              <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Social Links', 'সোশ্যাল মিডিয়া লিংক') }}
              </h2>
              <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Displayed in your storefront footer and floating social contact widget.', 'আপনার স্টোরফ্রন্ট ফুটার এবং ফ্লোটিং সোশ্যাল উইজেটে প্রদর্শিত হবে।') }}
              </p>
            </div>
          </div>

          <div class="space-y-3">
            <label class="block font-semibold text-slate-700 dark:text-neutral-200">
              <span>Facebook</span>
              <input
                formControlName="facebook"
                type="url"
                maxlength="240"
                placeholder="https://facebook.com/yourpage"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
            </label>

            <label class="block font-semibold text-slate-700 dark:text-neutral-200">
              <span>Instagram</span>
              <input
                formControlName="instagram"
                type="url"
                maxlength="240"
                placeholder="https://instagram.com/yourhandle"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
            </label>

            <label class="block font-semibold text-slate-700 dark:text-neutral-200">
              <span>Twitter / X</span>
              <input
                formControlName="twitter"
                type="url"
                maxlength="240"
                placeholder="https://x.com/yourhandle"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
            </label>

            <label class="block font-semibold text-slate-700 dark:text-neutral-200">
              <span>YouTube</span>
              <input
                formControlName="youtube"
                type="url"
                maxlength="240"
                placeholder="https://youtube.com/@yourchannel"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
            </label>

            <label class="block font-semibold text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('WhatsApp Number', 'হোয়াটসঅ্যাপ নম্বর') }}</span>
              <input
                formControlName="whatsapp"
                type="tel"
                maxlength="24"
                placeholder="+880 1712-345678"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2 font-mono text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
            </label>

            <label class="block font-semibold text-slate-700 dark:text-neutral-200">
              <span>LinkedIn</span>
              <input
                formControlName="linkedin"
                type="url"
                maxlength="240"
                placeholder="https://linkedin.com/company/yourstore"
                class="mt-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs text-slate-950 dark:text-white focus:border-[#032679] dark:focus:border-orange-400 focus:outline-none"
              />
            </label>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-white/10 pt-3">
            <span class="text-[11px] text-slate-500 dark:text-neutral-400">
              {{ socialForm.dirty ? i18n.bi('Unsaved changes', 'অসংরক্ষিত পরিবর্তন') : i18n.bi('Synced with storefront', 'স্টোরফ্রন্টের সাথে সিঙ্ক') }}
            </span>
            <button
              type="submit"
              [disabled]="savingSocial()"
              class="rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
            >
              {{ savingSocial() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Social Links', 'সোশ্যাল লিংক সেভ করুন') }}
            </button>
          </div>
        </form>
      </div>

      <!-- Bottom Row: SMS Support (Left) + Chat Support (Right) -->
      <div class="grid gap-6 lg:grid-cols-12 items-start">
        <!-- CARD 3: SMS Support -->
        <section class="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-2.5">
              <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">sms</mat-icon>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('SMS Support', 'এসএমএস সাপোর্ট') }}
                </h2>
                <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Order confirmation SMS, courier dispatch alerts, and checkout OTP.', 'অর্ডার কনফার্মেশন SMS, কুরিয়ার অ্যালার্ট ও চেকআউট OTP পাঠান।') }}
                </p>
              </div>
            </div>
            <span
              class="text-[11px] font-semibold whitespace-nowrap shrink-0"
              [class]="smsConfigured() ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500'"
            >
              {{ smsConfigured() ? i18n.bi('Configured', 'কনফিগারড') : i18n.bi('Not configured', 'কনফিগার করা হয়নি') }}
            </span>
          </div>

          @if (!hasFeature('sms_gateway')) {
            <div class="rounded-xl border border-amber-200 dark:border-amber-400/25 bg-amber-50/80 dark:bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2.5">
              <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                <mat-icon class="!text-[15px] !w-4 !h-4">lock</mat-icon>
                <span>{{ i18n.bi('SMS Gateway is locked on your current plan.', 'আপনার বর্তমান প্যাকেজে SMS গেটওয়ে লক করা আছে।') }}</span>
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

          <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-3">
            <div>
              <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('SMS Notifications', 'SMS নোটিফিকেশন') }}</p>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Automatically notify customers on order confirmation.', 'অর্ডার কনফার্ম হলে কাস্টমারকে অটো SMS পাঠাবে।') }}</p>
            </div>
            <button
              type="button"
              role="switch"
              [attr.aria-checked]="smsEnabled()"
              [disabled]="!hasFeature('sms_gateway') || savingSupport()"
              (click)="toggleSmsEnabled()"
              [class]="toggleTrackClass(smsEnabled(), !hasFeature('sms_gateway'))"
            >
              <span [class]="toggleKnobClass(smsEnabled())"></span>
            </button>
          </div>

          <div class="flex flex-wrap items-end justify-between gap-3">
            <label class="flex-1 min-w-[180px] block font-semibold text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('SMS Provider', 'SMS প্রোভাইডার') }}</span>
              <select
                [value]="smsProvider()"
                [disabled]="!hasFeature('sms_gateway') || savingSupport()"
                (change)="onSmsProviderChange($any($event.target).value)"
                class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#161a24] px-3 py-2 text-xs text-slate-950 dark:text-white disabled:opacity-50 focus:outline-none"
              >
                <option value="BULKSMSBD">BulkSMSBD</option>
                <option value="SSL_WIRELESS">SSL Wireless</option>
                <option value="GREENWEB">GreenWeb BD</option>
                <option value="MIM_SMS">MiM SMS</option>
                <option value="CUSTOM">{{ i18n.bi('Custom HTTP Gateway', 'কাস্টম HTTP গেটওয়ে') }}</option>
              </select>
            </label>

            <button
              type="button"
              [disabled]="!hasFeature('sms_gateway')"
              (click)="openSmsModal()"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/15 disabled:opacity-45 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">settings</mat-icon>
              <span>{{ i18n.bi('Configure SMS', 'SMS কনফিগার করুন') }}</span>
            </button>
          </div>
        </section>

        <!-- CARD 4: Chat Support -->
        <section class="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] p-5 sm:p-6 space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-2.5">
              <mat-icon class="!text-[20px] !w-5 !h-5 text-slate-700 dark:text-neutral-200 mt-0.5 shrink-0">support_agent</mat-icon>
              <div>
                <h2 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Chat Support', 'লাইভ চ্যাট সাপোর্ট') }}
                </h2>
                <p class="mt-0.5 text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Connect WhatsApp, Messenger, or live chat desk widget to your storefront.', 'হোয়াটসঅ্যাপ, মেসেঞ্জার বা লাইভ চ্যাট উইজেট আপনার স্টোরফ্রন্টে যুক্ত করুন।') }}
                </p>
              </div>
            </div>
            <span
              class="text-[11px] font-semibold whitespace-nowrap shrink-0"
              [class]="chatConfigured() ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500'"
            >
              {{ chatConfigured() ? i18n.bi('Active', 'সক্রিয়') : i18n.bi('Not configured', 'কনফিগার করা হয়নি') }}
            </span>
          </div>

          @if (!hasFeature('chat_manage')) {
            <div class="rounded-xl border border-amber-200 dark:border-amber-400/25 bg-amber-50/80 dark:bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2.5">
              <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                <mat-icon class="!text-[15px] !w-4 !h-4">lock</mat-icon>
                <span>{{ i18n.bi('Live Chat Widget is locked on your current plan.', 'আপনার বর্তমান প্যাকেজে লাইভ চ্যাট উইজেট লক করা আছে।') }}</span>
              </span>
              <a
                [routerLink]="['/admin/feature-hub']"
                [queryParams]="{ unlock: 'chat_manage' }"
                class="text-[11px] font-bold text-[#032679] dark:text-orange-400 hover:underline whitespace-nowrap"
              >
                {{ i18n.bi('Unlock ->', 'আনলক করুন ->') }}
              </a>
            </div>
          }

          <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-3">
            <div>
              <p class="font-semibold text-slate-900 dark:text-white">{{ i18n.bi('Live Chat', 'লাইভ চ্যাট চালু করুন') }}</p>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">{{ i18n.bi('Display floating chat launcher on your store pages.', 'স্টোরের পেজগুলোতে ফ্লোটিং চ্যাট বাটন দেখাবে।') }}</p>
            </div>
            <button
              type="button"
              role="switch"
              [attr.aria-checked]="chatEnabled()"
              [disabled]="!hasFeature('chat_manage') || savingSupport()"
              (click)="toggleChatEnabled()"
              [class]="toggleTrackClass(chatEnabled(), !hasFeature('chat_manage'))"
            >
              <span [class]="toggleKnobClass(chatEnabled())"></span>
            </button>
          </div>

          <div class="flex flex-wrap items-end justify-between gap-3">
            <label class="flex-1 min-w-[180px] block font-semibold text-slate-700 dark:text-neutral-200">
              <span>{{ i18n.bi('Chat Provider', 'চ্যাট প্রোভাইডার') }}</span>
              <select
                [value]="chatProvider()"
                [disabled]="!hasFeature('chat_manage') || savingSupport()"
                (change)="onChatProviderChange($any($event.target).value)"
                class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#161a24] px-3 py-2 text-xs text-slate-950 dark:text-white disabled:opacity-50 focus:outline-none"
              >
                <option value="WHATSAPP">WhatsApp</option>
                <option value="MESSENGER">Facebook Messenger</option>
                <option value="TAWK">Tawk.to</option>
                <option value="CRISP">Crisp Chat</option>
                <option value="CUSTOM">{{ i18n.bi('Custom Chat Desk', 'কাস্টম চ্যাট ডেস্ক') }}</option>
              </select>
            </label>

            <button
              type="button"
              [disabled]="!hasFeature('chat_manage')"
              (click)="openChatModal()"
              class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.08] px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/15 disabled:opacity-45 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">chat</mat-icon>
              <span>{{ i18n.bi('Configure Chat', 'চ্যাট কনফিগার করুন') }}</span>
            </button>
          </div>
        </section>
      </div>

      <!-- ================================================================ -->
      <!-- MODAL: CONFIGURE SMS GATEWAY                                     -->
      <!-- ================================================================ -->
      @if (smsModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="smsModalOpen.set(false)" class="fixed inset-0 bg-black/60 backdrop-blur-xs"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] shadow-2xl overflow-hidden">
            <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
              <div>
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.bi('Configure SMS Gateway', 'SMS গেটওয়ে কনফিগার করুন') }}</h3>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Saved securely in your private vault for OTP & order alerts.', 'OTP ও অর্ডার SMS-এর জন্য আপনার প্রাইভেট ভল্টে সুরক্ষিত থাকবে।') }}
                </p>
              </div>
              <button type="button" (click)="smsModalOpen.set(false)" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <form [formGroup]="smsForm" (ngSubmit)="saveSmsConfig()" class="p-5 space-y-4">
              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>API Key / Token</span>
                <input
                  formControlName="smsApiKey"
                  type="password"
                  maxlength="256"
                  placeholder="Enter SMS Gateway API Key"
                  class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                />
              </label>
              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('Sender ID / Masking Name', 'সেন্ডার আইডি / মাস্কিং নাম') }}</span>
                <input
                  formControlName="smsSenderId"
                  maxlength="64"
                  placeholder="e.g. 8809617612345 or BRANDNAME"
                  class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                />
              </label>
              <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                <button type="button" (click)="smsModalOpen.set(false)" class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                  {{ i18n.bi('Cancel', 'বাতিল') }}
                </button>
                <button type="submit" [disabled]="savingSupport()" class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
                  {{ savingSupport() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save SMS Config', 'SMS কনফিগ সেভ করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- ================================================================ -->
      <!-- MODAL: CONFIGURE LIVE CHAT SUPPORT                               -->
      <!-- ================================================================ -->
      @if (chatModalOpen()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close modal" (click)="chatModalOpen.set(false)" class="fixed inset-0 bg-black/60 backdrop-blur-xs"></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11131a] shadow-2xl overflow-hidden">
            <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-5 py-4">
              <div>
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">{{ i18n.bi('Configure Live Chat', 'লাইভ চ্যাট কনফিগার করুন') }}</h3>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ i18n.bi('Connect your WhatsApp, Messenger Page ID, or external support desk URL.', 'হোয়াটসঅ্যাপ, মেসেঞ্জার পেজ আইডি অথবা চ্যাট ডেস্ক লিংক দিন।') }}
                </p>
              </div>
              <button type="button" (click)="chatModalOpen.set(false)" class="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <form [formGroup]="chatForm" (ngSubmit)="saveChatConfig()" class="p-5 space-y-4">
              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('WhatsApp Number', 'হোয়াটসঅ্যাপ নম্বর') }}</span>
                <input
                  formControlName="whatsappNumber"
                  type="tel"
                  maxlength="24"
                  placeholder="+880 1712-345678"
                  class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                />
              </label>
              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('Facebook Messenger Page ID / Username', 'ফেসবুক মেসেঞ্জার পেজ আইডি') }}</span>
                <input
                  formControlName="messengerPageId"
                  maxlength="120"
                  placeholder="yourstorepage"
                  class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 font-mono text-xs text-slate-950 dark:text-white focus:outline-none"
                />
              </label>
              <label class="block font-semibold text-slate-700 dark:text-neutral-200">
                <span>{{ i18n.bi('Tawk.to / Crisp / External Desk URL (Optional)', 'Tawk.to / Crisp / কাস্টম ডেস্ক লিংক') }}</span>
                <input
                  formControlName="externalDeskUrl"
                  type="url"
                  maxlength="240"
                  placeholder="https://tawk.to/chat/..."
                  class="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-xs text-slate-950 dark:text-white focus:outline-none"
                />
              </label>
              <div class="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10 pt-4">
                <button type="button" (click)="chatModalOpen.set(false)" class="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                  {{ i18n.bi('Cancel', 'বাতিল') }}
                </button>
                <button type="submit" [disabled]="savingSupport()" class="rounded-xl bg-[#032679] dark:bg-[#f37700] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
                  {{ savingSupport() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Chat Config', 'চ্যাট কনফিগ সেভ করুন') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class ManageShopPoliciesTab {
  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);
  private readonly tenantAdmin = inject(TenantAdminService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly savingPolicies = signal(false);
  readonly savingSocial = signal(false);
  readonly savingSupport = signal(false);

  readonly smsEnabled = signal(false);
  readonly smsProvider = signal<SmsProvider>('BULKSMSBD');
  readonly chatEnabled = signal(true);
  readonly chatProvider = signal<ChatProvider>('WHATSAPP');

  readonly smsModalOpen = signal(false);
  readonly chatModalOpen = signal(false);

  readonly policyForm = this.fb.nonNullable.group({
    returnPolicy: ['', [Validators.maxLength(4000)]],
    shippingPolicy: ['', [Validators.maxLength(4000)]],
    privacyPolicy: ['', [Validators.maxLength(4000)]],
  });

  readonly socialForm = this.fb.nonNullable.group({
    facebook: ['', [Validators.maxLength(240)]],
    instagram: ['', [Validators.maxLength(240)]],
    twitter: ['', [Validators.maxLength(240)]],
    youtube: ['', [Validators.maxLength(240)]],
    whatsapp: ['', [Validators.maxLength(24)]],
    linkedin: ['', [Validators.maxLength(240)]],
  });

  readonly smsForm = this.fb.nonNullable.group({
    smsApiKey: ['', [Validators.maxLength(256)]],
    smsSenderId: ['', [Validators.maxLength(64)]],
  });

  readonly chatForm = this.fb.nonNullable.group({
    whatsappNumber: ['', [Validators.maxLength(24)]],
    messengerPageId: ['', [Validators.maxLength(120)]],
    externalDeskUrl: ['', [Validators.maxLength(240)]],
  });

  readonly smsConfigured = computed(() => Boolean(this.tenantAdmin.secrets()?.smsApiKey?.trim()));
  readonly chatConfigured = computed(() => {
    const cw = this.saas.activeTenant()?.chatWidgetConfig;
    return Boolean(cw?.whatsappNumber?.trim() || cw?.messengerPageId?.trim() || cw?.externalDeskUrl?.trim());
  });

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      if (!t) return;
      const p = t.policyPages;
      const sl = p?.socialLinks;
      const cw = t.chatWidgetConfig;

      this.policyForm.patchValue(
        {
          returnPolicy: p?.returnPolicy ?? '',
          shippingPolicy: p?.shippingPolicy ?? '',
          privacyPolicy: p?.privacyPolicy ?? '',
        },
        { emitEvent: false },
      );
      this.policyForm.markAsPristine();

      this.socialForm.patchValue(
        {
          facebook: sl?.facebook ?? '',
          instagram: sl?.instagram ?? '',
          twitter: sl?.twitter ?? '',
          youtube: sl?.youtube ?? '',
          whatsapp: sl?.whatsapp || cw?.whatsappNumber || '',
          linkedin: sl?.linkedin ?? '',
        },
        { emitEvent: false },
      );
      this.socialForm.markAsPristine();

      this.smsEnabled.set(Boolean(cw?.smsEnabled));
      this.smsProvider.set(cw?.smsProvider || 'BULKSMSBD');
      this.chatEnabled.set(cw?.enabled !== false);
      this.chatProvider.set(cw?.provider || 'WHATSAPP');
    });
  }

  hasFeature(key: string): boolean {
    return this.saas.effectiveFeatureKeys().has(key);
  }

  closeModals(): void {
    this.smsModalOpen.set(false);
    this.chatModalOpen.set(false);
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

  private mergedChatWidgetConfig(overrides: Record<string, unknown>) {
    const cw = this.saas.activeTenant()?.chatWidgetConfig;
    return {
      whatsappNumber: cw?.whatsappNumber ?? '',
      messengerPageId: cw?.messengerPageId ?? '',
      externalDeskUrl: cw?.externalDeskUrl ?? '',
      enabled: cw?.enabled ?? true,
      provider: cw?.provider ?? 'WHATSAPP',
      smsEnabled: cw?.smsEnabled ?? false,
      smsProvider: cw?.smsProvider ?? 'BULKSMSBD',
      ...cw,
      ...overrides,
    };
  }

  async savePolicies(): Promise<void> {
    if (this.savingPolicies()) return;
    const v = this.policyForm.getRawValue();
    const cur = this.saas.activeTenant()?.policyPages;
    this.savingPolicies.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        policyPages: {
          ...cur,
          returnPolicy: v.returnPolicy.trim(),
          shippingPolicy: v.shippingPolicy.trim(),
          privacyPolicy: v.privacyPolicy.trim(),
        },
      });
      this.policyForm.markAsPristine();
      this.toast.show(this.i18n.bi('Shop policies updated', 'শপ পলিসি আপডেট হয়েছে'), undefined, 'success');
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingPolicies.set(false);
    }
  }

  async saveSocialLinks(): Promise<void> {
    if (this.savingSocial()) return;
    const v = this.socialForm.getRawValue();
    const cur = this.saas.activeTenant()?.policyPages;
    const wa = v.whatsapp.trim();
    this.savingSocial.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        policyPages: {
          ...cur,
          socialLinks: {
            facebook: v.facebook.trim(),
            instagram: v.instagram.trim(),
            twitter: v.twitter.trim(),
            youtube: v.youtube.trim(),
            whatsapp: wa,
            linkedin: v.linkedin.trim(),
          },
        },
        ...(wa ? { chatWidgetConfig: this.mergedChatWidgetConfig({ whatsappNumber: wa }) } : {}),
      });
      this.socialForm.markAsPristine();
      this.toast.show(this.i18n.bi('Social links saved', 'সোশ্যাল লিংক সংরক্ষিত হয়েছে'), undefined, 'success');
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingSocial.set(false);
    }
  }

  async toggleSmsEnabled(): Promise<void> {
    if (!this.hasFeature('sms_gateway') || this.savingSupport()) return;
    const next = !this.smsEnabled();
    this.smsEnabled.set(next);
    this.savingSupport.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        chatWidgetConfig: this.mergedChatWidgetConfig({ smsEnabled: next }),
      });
      this.toast.show(
        next ? this.i18n.bi('SMS notifications enabled', 'SMS নোটিফিকেশন চালু হয়েছে') : this.i18n.bi('SMS notifications paused', 'SMS নোটিফিকেশন বন্ধ হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.smsEnabled.set(!next);
      this.toast.show(this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingSupport.set(false);
    }
  }

  async onSmsProviderChange(provider: string): Promise<void> {
    if (!this.hasFeature('sms_gateway') || this.savingSupport()) return;
    const valid = provider as SmsProvider;
    this.smsProvider.set(valid);
    this.savingSupport.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        chatWidgetConfig: this.mergedChatWidgetConfig({ smsProvider: valid }),
      });
      this.toast.show(this.i18n.bi('SMS provider updated', 'SMS প্রোভাইডার আপডেট হয়েছে'), undefined, 'success');
    } catch (err) {
      this.toast.show(this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingSupport.set(false);
    }
  }

  openSmsModal(): void {
    const s = this.tenantAdmin.secrets();
    this.smsForm.reset({
      smsApiKey: s?.smsApiKey || '',
      smsSenderId: s?.smsSenderId || '',
    });
    this.smsModalOpen.set(true);
  }

  async saveSmsConfig(): Promise<void> {
    if (this.savingSupport()) return;
    const v = this.smsForm.getRawValue();
    this.savingSupport.set(true);
    try {
      await this.tenantAdmin.updateTenantSecrets({
        smsApiKey: v.smsApiKey.trim(),
        smsSenderId: v.smsSenderId.trim(),
      });
      this.smsModalOpen.set(false);
      this.toast.show(this.i18n.bi('SMS credentials saved', 'SMS ক্রেডেনশিয়াল সংরক্ষিত হয়েছে'), undefined, 'success');
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingSupport.set(false);
    }
  }

  async toggleChatEnabled(): Promise<void> {
    if (!this.hasFeature('chat_manage') || this.savingSupport()) return;
    const next = !this.chatEnabled();
    this.chatEnabled.set(next);
    this.savingSupport.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        chatWidgetConfig: this.mergedChatWidgetConfig({ enabled: next }),
      });
      this.toast.show(
        next ? this.i18n.bi('Live chat widget enabled', 'লাইভ চ্যাট চালু হয়েছে') : this.i18n.bi('Live chat widget hidden', 'লাইভ চ্যাট বন্ধ হয়েছে'),
        undefined,
        'success',
      );
    } catch (err) {
      this.chatEnabled.set(!next);
      this.toast.show(this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingSupport.set(false);
    }
  }

  async onChatProviderChange(provider: string): Promise<void> {
    if (!this.hasFeature('chat_manage') || this.savingSupport()) return;
    const valid = provider as ChatProvider;
    this.chatProvider.set(valid);
    this.savingSupport.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        chatWidgetConfig: this.mergedChatWidgetConfig({ provider: valid }),
      });
      this.toast.show(this.i18n.bi('Chat provider updated', 'চ্যাট প্রোভাইডার আপডেট হয়েছে'), undefined, 'success');
    } catch (err) {
      this.toast.show(this.i18n.bi('Update failed', 'আপডেট ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingSupport.set(false);
    }
  }

  openChatModal(): void {
    const cw = this.saas.activeTenant()?.chatWidgetConfig;
    this.chatForm.reset({
      whatsappNumber: cw?.whatsappNumber || '',
      messengerPageId: cw?.messengerPageId || '',
      externalDeskUrl: cw?.externalDeskUrl || '',
    });
    this.chatModalOpen.set(true);
  }

  async saveChatConfig(): Promise<void> {
    if (this.savingSupport()) return;
    const v = this.chatForm.getRawValue();
    this.savingSupport.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        chatWidgetConfig: this.mergedChatWidgetConfig({
          whatsappNumber: v.whatsappNumber.trim(),
          messengerPageId: v.messengerPageId.trim(),
          externalDeskUrl: v.externalDeskUrl.trim(),
        }),
      });
      this.chatModalOpen.set(false);
      this.toast.show(this.i18n.bi('Chat support settings saved', 'চ্যাট সাপোর্ট সেটিংস সংরক্ষিত হয়েছে'), undefined, 'success');
    } catch (err) {
      this.toast.show(this.i18n.bi('Save failed', 'সংরক্ষণ ব্যর্থ'), err instanceof Error ? err.message : 'Please try again.', 'danger');
    } finally {
      this.savingSupport.set(false);
    }
  }
}
