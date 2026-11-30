import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StoreCategory, StoreProduct } from '../../../../core/models/saas.models';
import {
  BD_PAYMENT_METHODS,
  BUILDER_SECTIONS_META,
  BuilderSectionId,
  BuilderSectionMeta,
  DeviceVisibility,
  FooterColumnConfig,
  HERO_SAMPLE_IMAGES,
  LinkTarget,
  LinkTargetType,
  THEME_COLOR_PRESETS,
  ThemeBuilderConfig,
  ThemeColorPreset,
  ViewportMode,
  computeContrastRatio,
  createDefaultSentrixBuilderConfig,
  describeContrast,
  getSectionDeviceVisibility,
} from '../../../../core/models/theme-builder.models';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';

const ANNOUNCEMENT_EMOJIS = ['🚚', '🎉', '🔥', '⚡', '💥', '🎁', '🛍️', '✨', '🏷️', '💳', '🌟', '📦'];
const ANNOUNCEMENT_PRESETS = [
  { label: 'Free Delivery', text: 'Free Delivery on orders over ৳1,500 across Bangladesh', emoji: '🚚' },
  { label: 'ফ্রি ডেলিভারি (বাংলা)', text: '৳১,৫০০ এর বেশি অর্ডারে সারাদেশে ফ্রি ডেলিভারি!', emoji: '🚚' },
  { label: 'Flash Sale', text: 'Eid Mega Flash Sale — Up to 40% OFF Today Only!', emoji: '🔥' },
  { label: 'COD Available', text: 'Cash on Delivery + bKash & Nagad Available Nationwide', emoji: '🛍️' },
];
const SUGGESTED_TICKER_MESSAGES = [
  '🚚 Fast nationwide delivery across Bangladesh',
  '💰 Cash on Delivery, bKash & Nagad accepted',
  '⭐ 100% Authentic & Quality Checked Products',
  '🎉 সারাদেশে ৪৮–৭২ ঘণ্টায় দ্রুত হোম ডেলিভারি',
  '🔄 Easy 7-Day Return & Exchange Guarantee',
  '📞 24/7 Friendly Customer Support Hotline',
];
const TRUST_ICONS = [
  { id: 'local_shipping', label: 'Delivery Truck' },
  { id: 'verified_user', label: 'Shield Check' },
  { id: 'support_agent', label: 'Support' },
  { id: 'workspace_premium', label: 'Quality Medal' },
  { id: 'autorenew', label: 'Easy Returns' },
  { id: 'payments', label: 'COD / Payment' },
];

@Component({
  selector: 'app-theme-inspector-panel',
  imports: [MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (meta(); as m) {
      <aside
        class="flex h-full w-full flex-col bg-white dark:bg-[#11141C] text-slate-900 dark:text-slate-100"
        [class.border-l]="!compactMobile()"
        [class.border-slate-200]="!compactMobile()"
        [class.dark:border-white/10]="!compactMobile()"
      >
        <!-- Inspector Header -->
        <div
          class="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-white/10 shrink-0"
          [class]="compactMobile() ? 'px-4 py-2.5' : 'px-4 py-3.5'"
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ m.icon }}</mat-icon>
            </span>
            <div class="min-w-0">
              <h2 class="text-sm font-bold truncate">{{ i18n.bi(m.title, m.titleBn) }}</h2>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {{ i18n.bi(m.subtitle, m.subtitleBn) }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            @if (m.hasVisibilityToggle) {
              <button
                type="button"
                role="switch"
                [attr.aria-checked]="isCurrentSectionVisible()"
                [attr.aria-label]="i18n.bi('Toggle visibility', 'দৃশ্যমানতা পরিবর্তন')"
                (click)="toggleCurrentSectionVisibility()"
                class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                [class]="isCurrentSectionVisible() ? 'bg-[#F37700]' : 'bg-slate-300 dark:bg-white/20'"
              >
                <span
                  class="inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform"
                  [class]="isCurrentSectionVisible() ? 'translate-x-4.5' : 'translate-x-1'"
                ></span>
              </button>
            }
            <button
              type="button"
              (click)="resetCurrentSection()"
              [title]="i18n.bi('Reset section to default', 'ডিফল্ট রিসেট করুন')"
              class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">restart_alt</mat-icon>
            </button>
            <button
              type="button"
              (click)="closed.emit()"
              [title]="i18n.bi('Close inspector', 'বন্ধ করুন')"
              class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">close</mat-icon>
            </button>
          </div>
        </div>

        <!-- Bilingual Free-Form Hint Strip -->
        <div class="border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02] px-4 py-1.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
          <mat-icon class="!text-[13px] !w-3.5 !h-3.5 text-[#F37700]">translate</mat-icon>
          <span>{{ i18n.bi('Type Bangla, English, or mixed text freely in any field.', 'যেকোনো ফিল্ডে বাংলা, ইংলিশ বা মিক্সড টেক্সট ইচ্ছেমতো লিখুন।') }}</span>
        </div>

        <!-- Sub-tabs (Content | Style | Advanced) when applicable -->
        @if (m.hasSubTabs) {
          <div class="px-4 pt-3 pb-1 shrink-0">
            <div class="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-1 text-xs font-semibold">
              <button
                type="button"
                (click)="subTab.set('content')"
                class="rounded-lg py-1.5 transition-all"
                [class]="subTab() === 'content' ? 'bg-[#F37700] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'"
              >
                {{ i18n.bi('Content', 'কনটেন্ট') }}
              </button>
              <button
                type="button"
                (click)="subTab.set('style')"
                class="rounded-lg py-1.5 transition-all"
                [class]="subTab() === 'style' ? 'bg-[#F37700] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'"
              >
                {{ i18n.bi('Style', 'স্টাইল') }}
              </button>
              <button
                type="button"
                (click)="subTab.set('advanced')"
                class="rounded-lg py-1.5 transition-all"
                [class]="subTab() === 'advanced' ? 'bg-[#F37700] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'"
              >
                {{ i18n.bi('Advanced', 'অ্যাডভান্সড') }}
              </button>
            </div>
          </div>
        }

        <!-- Scrollable Inspector Body -->
        <div class="flex-1 overflow-y-auto px-4 py-4 space-y-5 text-xs">
          <!-- Device Visibility Control (All Toggleable Home Page Sections) -->
          @if (m.group === 'HOME_PAGE' && m.hasVisibilityToggle) {
            @let devMode = currentSectionDeviceVisibility();
            <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.025] p-2.5 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-[#F37700]">devices</mat-icon>
                  <span>{{ i18n.bi('Show on Device', 'কোন ডিভাইসে দেখাবে') }}</span>
                </span>
                <span
                  class="rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold"
                  [class]="
                    devMode === 'desktop_only'
                      ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : devMode === 'mobile_only'
                        ? 'bg-violet-500/12 text-violet-700 dark:text-violet-300'
                        : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  "
                >
                  {{
                    devMode === 'desktop_only'
                      ? i18n.bi('Desktop Only', 'শুধু ডেস্কটপ')
                      : devMode === 'mobile_only'
                        ? i18n.bi('Mobile Only', 'শুধু মোবাইল')
                        : i18n.bi('All Devices', 'সব ডিভাইস')
                  }}
                </span>
              </div>

              <div class="grid grid-cols-3 gap-1 rounded-lg bg-white dark:bg-[#11141C] p-0.5 border border-slate-200/80 dark:border-white/10">
                @for (opt of deviceVisibilityOptions; track opt.id) {
                  <button
                    type="button"
                    (click)="setCurrentSectionDeviceVisibility(opt.id)"
                    class="inline-flex items-center justify-center gap-1 rounded-md py-1.5 px-1 text-[10.5px] font-bold transition-all"
                    [class]="
                      devMode === opt.id
                        ? (opt.id === 'desktop_only'
                            ? 'bg-sky-600 text-white shadow-2xs'
                            : opt.id === 'mobile_only'
                              ? 'bg-violet-600 text-white shadow-2xs'
                              : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs')
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                    "
                  >
                    <mat-icon class="!text-[13px] !w-3.5 !h-3.5">{{ opt.icon }}</mat-icon>
                    <span>{{ i18n.bi(opt.label, opt.labelBn) }}</span>
                  </button>
                }
              </div>

              @if ((devMode === 'desktop_only' && activeViewport() === 'mobile') || (devMode === 'mobile_only' && activeViewport() !== 'mobile')) {
                <div class="flex items-center justify-between gap-2 rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-200">
                  <span class="font-medium leading-tight">
                    {{
                      devMode === 'desktop_only'
                        ? i18n.bi('Hidden in Mobile preview', 'মোবাইল প্রিভিউতে লুকানো আছে')
                        : i18n.bi('Hidden in Desktop preview', 'ডেস্কটপ প্রিভিউতে লুকানো আছে')
                    }}
                  </span>
                  <button
                    type="button"
                    (click)="viewportRequested.emit(devMode === 'desktop_only' ? 'desktop' : 'mobile')"
                    class="shrink-0 rounded-md bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-amber-700"
                  >
                    {{ devMode === 'desktop_only' ? i18n.bi('View Desktop', 'ডেস্কটপ দেখুন') : i18n.bi('View Mobile', 'মোবাইল দেখুন') }}
                  </button>
                </div>
              }
            </div>
          }

          @switch (sectionId()) {
            <!-- ==================== 1. ANNOUNCEMENT BAR ==================== -->
            @case ('announcementBar') {
              @let ab = config().sections.announcementBar;
              @if (subTab() === 'content') {
                <div class="space-y-4">
                  <div class="space-y-1.5">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {{ i18n.bi('Quick Presets', 'কুইক প্রিসেট') }}
                    </p>
                    <div class="flex flex-wrap gap-1.5">
                      @for (p of announcementPresets; track p.label) {
                        <button
                          type="button"
                          (click)="applyAnnouncementPreset(p.text, p.emoji)"
                          class="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium hover:border-[#F37700] hover:text-[#F37700]"
                        >
                          {{ p.emoji }} {{ p.label }}
                        </button>
                      }
                    </div>
                  </div>

                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between">
                      <label for="ab_msg" class="font-semibold">{{ i18n.bi('Message', 'ঘোষণা বার্তা') }}</label>
                      <span class="text-[10px] text-slate-400 tabular-nums">{{ ab.content.message.length }}/100</span>
                    </div>
                    <input
                      id="ab_msg"
                      type="text"
                      maxlength="100"
                      [value]="ab.content.message"
                      (input)="patchAnnouncementContent({ message: readVal($event) })"
                      class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 focus:border-[#F37700] focus:outline-none"
                    />
                  </div>

                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between">
                      <span class="font-semibold">{{ i18n.bi('Emoji', 'ইমোজি') }}</span>
                      @if (ab.content.emoji) {
                        <button type="button" (click)="patchAnnouncementContent({ emoji: '' })" class="text-[11px] text-slate-400 hover:text-rose-500">
                          {{ i18n.bi('Clear', 'মুছুন') }}
                        </button>
                      }
                    </div>
                    <div class="grid grid-cols-6 gap-1.5">
                      @for (em of announcementEmojis; track em) {
                        <button
                          type="button"
                          (click)="patchAnnouncementContent({ emoji: em })"
                          class="flex h-8 items-center justify-center rounded-lg border text-base transition-colors"
                          [class]="ab.content.emoji === em ? 'border-[#F37700] bg-[#F37700]/10' : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'"
                        >
                          {{ em }}
                        </button>
                      }
                    </div>
                  </div>

                  <!-- Individual Left Utility Items (Editable / Addable / Removable) -->
                  <div class="space-y-2 border-t border-slate-100 dark:border-white/10 pt-3">
                    <div class="flex items-center justify-between">
                      <span class="font-bold">{{ i18n.bi('Left Bar Items', 'বামপাশের আইটেমসমূহ') }}</span>
                      <button
                        type="button"
                        (click)="addAnnouncementUtilityItem()"
                        class="text-[11px] font-bold text-[#F37700] hover:underline"
                      >
                        + {{ i18n.bi('Add Item', 'আইটেম যোগ') }}
                      </button>
                    </div>
                    <div class="space-y-2">
                      @for (u of ab.content.utilityItems || []; track u.id; let idx = $index) {
                        <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-2 space-y-1.5">
                          <div class="flex items-center gap-1.5">
                            <select
                              [value]="u.icon"
                              (change)="patchAnnouncementUtilityItem(idx, { icon: readVal($event) })"
                              class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171B26] px-1.5 py-1 text-[11px]"
                            >
                              @for (ic of trustIcons; track ic.id) {
                                <option [value]="ic.id">{{ ic.label }}</option>
                              }
                            </select>
                            <input
                              type="text"
                              [value]="u.text"
                              (input)="patchAnnouncementUtilityItem(idx, { text: readVal($event) })"
                              placeholder="Free Delivery / Authentic..."
                              class="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              (click)="removeAnnouncementUtilityItem(idx)"
                              [title]="i18n.bi('Remove item', 'মুছুন')"
                              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_outline</mat-icon>
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>

                  <!-- Individual Right Quick Links (Daily Deals / Help Center etc.) -->
                  <div class="space-y-2 border-t border-slate-100 dark:border-white/10 pt-3">
                    <div class="flex items-center justify-between">
                      <span class="font-bold">{{ i18n.bi('Right Quick Links', 'ডানপাশের কুইক লিংক') }}</span>
                      <button
                        type="button"
                        (click)="addAnnouncementRightLink()"
                        class="text-[11px] font-bold text-[#F37700] hover:underline"
                      >
                        + {{ i18n.bi('Add Link', 'লিংক যোগ') }}
                      </button>
                    </div>
                    <div class="space-y-2">
                      @for (rl of ab.content.rightLinks || []; track rl.id; let idx = $index) {
                        <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-2 space-y-1.5">
                          <div class="flex items-center gap-1.5">
                            <input
                              type="text"
                              [value]="rl.label"
                              (input)="patchAnnouncementRightLink(idx, { label: readVal($event) })"
                              placeholder="Daily Deals / Help Center"
                              class="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1 text-[11px]"
                            />
                            <input
                              type="text"
                              [value]="rl.target"
                              (input)="patchAnnouncementRightLink(idx, { target: readVal($event) })"
                              placeholder="#flash-sale"
                              class="w-24 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1 text-[11px] font-mono"
                            />
                            <button
                              type="button"
                              (click)="removeAnnouncementRightLink(idx)"
                              [title]="i18n.bi('Remove link', 'মুছুন')"
                              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                            >
                              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">delete_outline</mat-icon>
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                </div>
              } @else if (subTab() === 'style') {
                <div class="space-y-4">
                  <div class="grid grid-cols-2 gap-3">
                    <label class="block space-y-1">
                      <span class="font-semibold">{{ i18n.bi('Background Color', 'ব্যাকগ্রাউন্ড') }}</span>
                      <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-2 py-1.5">
                        <input
                          type="color"
                          [value]="ab.style.bgColor"
                          (input)="patchAnnouncementStyle({ bgColor: readVal($event) })"
                          class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <span class="font-mono text-[11px] uppercase">{{ ab.style.bgColor }}</span>
                      </div>
                    </label>
                    <label class="block space-y-1">
                      <span class="font-semibold">{{ i18n.bi('Text Color', 'টেক্সট রঙ') }}</span>
                      <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-2 py-1.5">
                        <input
                          type="color"
                          [value]="ab.style.textColor"
                          (input)="patchAnnouncementStyle({ textColor: readVal($event) })"
                          class="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <span class="font-mono text-[11px] uppercase">{{ ab.style.textColor }}</span>
                      </div>
                    </label>
                  </div>
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between">
                      <span class="font-semibold">{{ i18n.bi('Font Size', 'ফন্ট সাইজ') }}</span>
                      <span class="font-mono text-[11px] tabular-nums">{{ ab.style.fontSize }}px</span>
                    </div>
                    <input
                      type="range"
                      min="11"
                      max="16"
                      [value]="ab.style.fontSize"
                      (input)="patchAnnouncementStyle({ fontSize: readNum($event) })"
                      class="w-full accent-[#F37700]"
                    />
                  </div>
                </div>
              } @else {
                <div class="space-y-3">
                  <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                    <div>
                      <p class="font-semibold">{{ i18n.bi('Hide on Scroll', 'স্ক্রলে লুকান') }}</p>
                      <p class="text-[11px] text-slate-500">{{ i18n.bi('Keep only main header sticky', 'স্ক্রল করলে বারটি লুকিয়ে যাবে') }}</p>
                    </div>
                    <input
                      type="checkbox"
                      [checked]="ab.advanced.hideOnScroll"
                      (change)="patchAnnouncementAdvanced({ hideOnScroll: readChecked($event) })"
                      class="h-4 w-4 accent-[#F37700]"
                    />
                  </label>
                  <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                    <div>
                      <p class="font-semibold">{{ i18n.bi('Show Support Links', 'হেল্প লিংক দেখান') }}</p>
                      <p class="text-[11px] text-slate-500">{{ i18n.bi('Daily Deals · Easy Returns · Help Center', 'ডেইলি ডিল ও হেল্প সেন্টার লিংক') }}</p>
                    </div>
                    <input
                      type="checkbox"
                      [checked]="ab.advanced.showHotline"
                      (change)="patchAnnouncementAdvanced({ showHotline: readChecked($event) })"
                      class="h-4 w-4 accent-[#F37700]"
                    />
                  </label>
                </div>
              }
            }

            <!-- ==================== 2. HEADER & NAVIGATION ==================== -->
            @case ('header') {
              @let hd = config().sections.header;
              <div class="space-y-4">
                <div class="space-y-1.5">
                  <label for="hd_brand_ov" class="font-semibold">{{ i18n.bi('Brand Name Override (EN / বাংলা)', 'স্টোর / ব্র্যান্ড নাম') }}</label>
                  <input
                    id="hd_brand_ov"
                    type="text"
                    [value]="hd.brandNameOverride"
                    (input)="patchHeader({ brandNameOverride: readVal($event) })"
                    placeholder="Sentrix Commerce / সেন্ট্রিক্স কমার্স"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 focus:border-[#F37700] focus:outline-none"
                  />
                </div>

                <!-- Brand Display Mode -->
                <div class="space-y-1.5">
                  <span class="font-semibold">{{ i18n.bi('Brand Display', 'ব্র্যান্ড প্রদর্শন') }}</span>
                  <div class="grid grid-cols-3 gap-1.5">
                    @for (mode of brandDisplayOptions; track mode.id) {
                      <button
                        type="button"
                        (click)="patchHeader({ brandDisplay: mode.id })"
                        class="rounded-xl border px-2 py-2 text-[11px] font-semibold transition-colors"
                        [class]="hd.brandDisplay === mode.id ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'"
                      >
                        {{ mode.label }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Logo Upload -->
                <div class="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 p-3">
                  <div class="flex items-center justify-between">
                    <span class="font-semibold">{{ i18n.bi('Custom Brand Logo', 'কাস্টম লোগো আপলোড') }}</span>
                    @if (hd.logoUrl) {
                      <button type="button" (click)="patchHeader({ logoUrl: '' })" class="text-[11px] text-rose-500 hover:underline">
                        {{ i18n.bi('Use Demo Logo', 'ডেমো লোগো') }}
                      </button>
                    }
                  </div>
                  @if (hd.logoUrl) {
                    <div class="flex items-center justify-center rounded-lg bg-slate-50 dark:bg-white/5 p-2">
                      <img [src]="hd.logoUrl" alt="Logo preview" class="h-10 max-w-full object-contain" referrerpolicy="no-referrer" />
                    </div>
                  }
                  <div class="flex items-center gap-2">
                    <label class="flex-1 cursor-pointer rounded-lg border border-dashed border-slate-300 dark:border-white/20 px-3 py-2 text-center text-[11px] font-semibold hover:border-[#F37700]">
                      <span>{{ i18n.bi('Upload PNG / JPG Logo', 'লোগো আপলোড করুন') }}</span>
                      <input type="file" accept="image/*" class="hidden" (change)="onUploadImage($event, 'header_logo')" />
                    </label>
                  </div>
                  <div class="space-y-1 pt-1">
                    <div class="flex items-center justify-between text-[11px]">
                      <span>{{ i18n.bi('Logo Height', 'লোগো উচ্চতা') }}</span>
                      <span class="font-mono tabular-nums">{{ hd.logoHeight }}px</span>
                    </div>
                    <input
                      type="range"
                      min="24"
                      max="60"
                      [value]="hd.logoHeight"
                      (input)="patchHeader({ logoHeight: readNum($event) })"
                      class="w-full accent-[#F37700]"
                    />
                  </div>
                </div>

                <!-- Categories Dropdown -->
                <div class="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 p-3">
                  <label class="flex items-center justify-between cursor-pointer">
                    <span class="font-semibold">{{ i18n.bi('Show All Categories Button', 'অল ক্যাটাগরি বাটন দেখান') }}</span>
                    <input
                      type="checkbox"
                      [checked]="hd.showCategoriesDropdown"
                      (change)="patchHeader({ showCategoriesDropdown: readChecked($event) })"
                      class="h-4 w-4 accent-[#F37700]"
                    />
                  </label>
                  <input
                    type="text"
                    [value]="hd.dropdownLabel"
                    (input)="patchHeader({ dropdownLabel: readVal($event) })"
                    placeholder="All Categories / সকল ক্যাটাগরি"
                    class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5"
                  />
                  <label class="flex items-center justify-between cursor-pointer pt-1">
                    <span class="text-[11px] text-slate-600 dark:text-slate-300">{{ i18n.bi('Auto-fill Nav from Store Categories', 'স্টোর ক্যাটাগরি থেকে মেনু নিন') }}</span>
                    <input
                      type="checkbox"
                      [checked]="hd.useDbCategories"
                      (change)="patchHeader({ useDbCategories: readChecked($event) })"
                      class="h-4 w-4 accent-[#F37700]"
                    />
                  </label>
                </div>

                <!-- Custom Nav Links -->
                @if (!hd.useDbCategories) {
                  <div class="space-y-2">
                    <div class="flex items-center justify-between">
                      <span class="font-semibold">{{ i18n.bi('Navigation Links', 'মেনু লিংকসমূহ') }}</span>
                      <button
                        type="button"
                        (click)="addHeaderNavLink()"
                        class="text-[11px] font-bold text-[#F37700] hover:underline"
                      >
                        + {{ i18n.bi('Add Link', 'যোগ করুন') }}
                      </button>
                    </div>
                    @for (lnk of hd.navLinks; track $index) {
                      <div class="flex items-center gap-1.5">
                        <input
                          type="text"
                          [value]="lnk.label"
                          (input)="updateHeaderNavLink($index, readVal($event))"
                          class="flex-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5"
                        />
                        <button
                          type="button"
                          (click)="removeHeaderNavLink($index)"
                          class="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                        >
                          <mat-icon class="!text-[15px] !w-4 !h-4">delete_outline</mat-icon>
                        </button>
                      </div>
                    }
                  </div>
                }

                <!-- Hotline -->
                <div class="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 p-3">
                  <label class="flex items-center justify-between cursor-pointer">
                    <span class="font-semibold">{{ i18n.bi('Show Hotline in Nav Bar', 'হটলাইন নম্বর দেখান') }}</span>
                    <input
                      type="checkbox"
                      [checked]="hd.showHotline"
                      (change)="patchHeader({ showHotline: readChecked($event) })"
                      class="h-4 w-4 accent-[#F37700]"
                    />
                  </label>
                  @if (hd.showHotline) {
                    <div class="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        [value]="hd.hotlineLabel"
                        (input)="patchHeader({ hotlineLabel: readVal($event) })"
                        placeholder="Hotline"
                        class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5"
                      />
                      <input
                        type="text"
                        [value]="hd.hotlineNumber"
                        (input)="patchHeader({ hotlineNumber: readVal($event) })"
                        placeholder="+880 1700-000000"
                        class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  }
                </div>
              </div>
            }

            <!-- ==================== 3. HERO BANNER + SIDE BANNERS ==================== -->
            @case ('hero') {
              @let hero = config().sections.hero;
              @if (subTab() === 'content') {
                <div class="space-y-4">
                  <!-- Main Hero Background Image -->
                  <div class="space-y-2">
                    <span class="font-semibold">{{ i18n.bi('Hero Background Image', 'হিরো ব্যাকগ্রাউন্ড ছবি') }}</span>
                    <div class="relative aspect-[16/9] overflow-hidden rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5">
                      <img
                        [src]="hero.content.bgImage"
                        alt="Hero preview"
                        class="h-full w-full object-cover"
                        [style.object-position]="hero.content.focalX + '% ' + hero.content.focalY + '%'"
                        referrerpolicy="no-referrer"
                      />
                      <label class="absolute bottom-2 right-2 cursor-pointer rounded-lg bg-black/75 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-black">
                        {{ i18n.bi('Upload Photo', 'ছবি আপলোড') }}
                        <input type="file" accept="image/*" class="hidden" (change)="onUploadImage($event, 'hero_bg')" />
                      </label>
                    </div>
                    <!-- Focal Point Sliders -->
                    <div class="grid grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <div class="flex justify-between text-[10px] text-slate-500">
                          <span>Focal X</span>
                          <span class="font-mono">{{ hero.content.focalX }}%</span>
                        </div>
                        <input type="range" min="0" max="100" [value]="hero.content.focalX" (input)="patchHeroContent({ focalX: readNum($event) })" class="w-full accent-[#F37700]" />
                      </div>
                      <div>
                        <div class="flex justify-between text-[10px] text-slate-500">
                          <span>Focal Y</span>
                          <span class="font-mono">{{ hero.content.focalY }}%</span>
                        </div>
                        <input type="range" min="0" max="100" [value]="hero.content.focalY" (input)="patchHeroContent({ focalY: readNum($event) })" class="w-full accent-[#F37700]" />
                      </div>
                    </div>

                    <!-- 6 Curated Sample Images -->
                    <p class="text-[11px] font-semibold text-slate-500 pt-1">{{ i18n.bi('Or pick a ready banner:', 'রেডি ব্যানার বেছে নিন:') }}</p>
                    <div class="grid grid-cols-3 gap-1.5">
                      @for (img of heroSamples; track img.id) {
                        <button
                          type="button"
                          (click)="patchHeroContent({ bgImage: img.url })"
                          class="group relative aspect-[16/10] overflow-hidden rounded-lg border transition-all"
                          [class]="hero.content.bgImage === img.url ? 'border-[#F37700] ring-2 ring-[#F37700]/30' : 'border-slate-200 dark:border-white/10'"
                        >
                          <img [src]="img.url" [alt]="img.label" class="h-full w-full object-cover" referrerpolicy="no-referrer" />
                        </button>
                      }
                    </div>
                  </div>

                  <!-- Mobile-Specific Hero Banner Override -->
                  <div
                    class="space-y-2.5 rounded-xl border p-3 transition-colors"
                    [class]="
                      activeViewport() === 'mobile'
                        ? 'border-violet-400/70 bg-violet-50/50 dark:border-violet-400/40 dark:bg-violet-500/[0.08]'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02]'
                    "
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                        <mat-icon class="!text-[15px] !w-4 !h-4 text-violet-600 dark:text-violet-400">smartphone</mat-icon>
                        <span>{{ i18n.bi('Mobile Hero Banner', 'মোবাইল হিরো ব্যানার') }}</span>
                      </span>
                      @if (hero.content.mobileBgImage) {
                        <button
                          type="button"
                          (click)="patchHeroContent({ mobileBgImage: '' })"
                          class="text-[10.5px] font-bold text-rose-500 hover:underline"
                        >
                          {{ i18n.bi('Use Desktop Photo', 'ডেস্কটপ ছবি নিন') }}
                        </button>
                      } @else {
                        <span class="rounded bg-slate-200/80 dark:bg-white/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600 dark:text-slate-300">
                          {{ i18n.bi('Inherits Desktop', 'ডেস্কটপ থেকে নিচ্ছে') }}
                        </span>
                      }
                    </div>

                    <div class="relative aspect-[16/9] overflow-hidden rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5">
                      <img
                        [src]="hero.content.mobileBgImage || hero.content.bgImage"
                        alt="Mobile hero preview"
                        class="h-full w-full object-cover"
                        [style.object-position]="(hero.content.mobileFocalX ?? 55) + '% ' + (hero.content.mobileFocalY ?? 50) + '%'"
                        referrerpolicy="no-referrer"
                      />
                      <label class="absolute bottom-2 right-2 cursor-pointer rounded-lg bg-violet-700/90 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-violet-700">
                        {{ hero.content.mobileBgImage ? i18n.bi('Change Mobile Photo', 'মোবাইল ছবি বদলান') : i18n.bi('Set Mobile Photo', 'আলাদা মোবাইল ছবি') }}
                        <input type="file" accept="image/*" class="hidden" (change)="onUploadImage($event, 'hero_mobile_bg')" />
                      </label>
                    </div>

                    <div class="grid grid-cols-6 gap-1">
                      @for (img of heroSamples; track img.id) {
                        <button
                          type="button"
                          (click)="patchHeroContent({ mobileBgImage: img.url })"
                          [title]="img.label + ' (Mobile)'"
                          class="relative aspect-square overflow-hidden rounded-md border transition-all"
                          [class]="hero.content.mobileBgImage === img.url ? 'border-violet-600 ring-2 ring-violet-500/35' : 'border-slate-200 dark:border-white/10 opacity-85 hover:opacity-100'"
                        >
                          <img [src]="img.url" [alt]="img.label" class="h-full w-full object-cover" referrerpolicy="no-referrer" />
                        </button>
                      }
                    </div>

                    @if (hero.content.mobileBgImage) {
                      <div class="grid grid-cols-2 gap-2.5 pt-0.5">
                        <div>
                          <div class="flex justify-between text-[10px] text-slate-500">
                            <span>Mobile Focal X</span>
                            <span class="font-mono">{{ hero.content.mobileFocalX ?? 55 }}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            aria-label="Mobile Focal X"
                            [value]="hero.content.mobileFocalX ?? 55"
                            (input)="patchHeroContent({ mobileFocalX: readNum($event) })"
                            class="w-full accent-violet-600"
                          />
                        </div>
                        <div>
                          <div class="flex justify-between text-[10px] text-slate-500">
                            <span>Mobile Focal Y</span>
                            <span class="font-mono">{{ hero.content.mobileFocalY ?? 50 }}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            aria-label="Mobile Focal Y"
                            [value]="hero.content.mobileFocalY ?? 50"
                            (input)="patchHeroContent({ mobileFocalY: readNum($event) })"
                            class="w-full accent-violet-600"
                          />
                        </div>
                      </div>
                    }
                  </div>

                  <!-- Headline, Subtitle, CTA, Badge -->
                  <div class="space-y-3 border-t border-slate-100 dark:border-white/10 pt-3">
                    <div class="space-y-1">
                      <div class="flex justify-between">
                        <label for="hero_title" class="font-semibold">{{ i18n.bi('Hero Headline', 'হিরো শিরোনাম') }}</label>
                        <span class="text-[10px] text-slate-400 tabular-nums">{{ hero.content.title.length }}/60</span>
                      </div>
                      <input
                        id="hero_title"
                        type="text"
                        maxlength="60"
                        [value]="hero.content.title"
                        (input)="patchHeroContent({ title: readVal($event) })"
                        class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 focus:border-[#F37700] focus:outline-none"
                      />
                    </div>

                    <div class="space-y-1">
                      <div class="flex justify-between">
                        <label for="hero_sub" class="font-semibold">{{ i18n.bi('Hero Subtitle', 'সাব-টাইটেল') }}</label>
                        <span class="text-[10px] text-slate-400 tabular-nums">{{ hero.content.subtitle.length }}/140</span>
                      </div>
                      <textarea
                        id="hero_sub"
                        rows="2"
                        maxlength="140"
                        [value]="hero.content.subtitle"
                        (input)="patchHeroContent({ subtitle: readVal($event) })"
                        class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 focus:border-[#F37700] focus:outline-none"
                      ></textarea>
                    </div>

                    <div class="grid grid-cols-2 gap-2">
                      <div class="space-y-1">
                        <label for="hero_btn" class="font-semibold">{{ i18n.bi('Button Text', 'বাটন লেখা') }}</label>
                        <input
                          id="hero_btn"
                          type="text"
                          [value]="hero.content.buttonText"
                          (input)="patchHeroContent({ buttonText: readVal($event) })"
                          class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-2"
                        />
                      </div>
                      <div class="space-y-1">
                        <label for="hero_badge" class="font-semibold">{{ i18n.bi('Top Badge Text', 'ব্যাজ টেক্সট') }}</label>
                        <input
                          id="hero_badge"
                          type="text"
                          [value]="hero.content.badgeText"
                          (input)="patchHeroContent({ badgeText: readVal($event) })"
                          class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-2"
                        />
                      </div>
                    </div>

                    <label class="flex items-center justify-between cursor-pointer pt-1">
                      <span class="font-semibold">{{ i18n.bi('Show Right-Side Promo Banners (2 Cards)', 'ডানপাশের ২টি প্রমো ব্যানার দেখান') }}</span>
                      <input
                        type="checkbox"
                        [checked]="hero.content.showSideBanners"
                        (change)="patchHeroContent({ showSideBanners: readChecked($event) })"
                        class="h-4 w-4 accent-[#F37700]"
                      />
                    </label>

                    @if (hero.content.showSideBanners) {
                      <label class="flex items-center justify-between rounded-lg border border-violet-200/80 dark:border-violet-400/20 bg-violet-50/40 dark:bg-violet-500/[0.06] px-2.5 py-2 cursor-pointer">
                        <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-violet-600 dark:text-violet-400">smartphone</mat-icon>
                          <span>{{ i18n.bi('Also Show 2 Promo Cards on Mobile', 'মোবাইলেও ২টি প্রমো কার্ড দেখান') }}</span>
                        </span>
                        <input
                          type="checkbox"
                          [checked]="hero.content.showSideBannersOnMobile !== false"
                          (change)="patchHeroContent({ showSideBannersOnMobile: readChecked($event) })"
                          class="h-4 w-4 accent-violet-600"
                        />
                      </label>

                      <div class="space-y-2.5">
                        @for (sb of hero.content.sideBanners; track sb.id; let idx = $index) {
                          <div class="rounded-xl border border-slate-200 dark:border-white/10 p-2.5 space-y-2 bg-slate-50/70 dark:bg-white/[0.02]">
                            <div class="flex items-center justify-between">
                              <span class="text-[11px] font-bold">{{ i18n.bi('Side Banner', 'সাইড ব্যানার') }} #{{ idx + 1 }}</span>
                              <label class="cursor-pointer text-[10px] font-bold text-[#F37700] hover:underline">
                                {{ i18n.bi('Change Image', 'ছবি বদলান') }}
                                <input type="file" accept="image/*" class="hidden" (change)="onUploadSideBanner($event, idx)" />
                              </label>
                            </div>
                            <input
                              type="text"
                              [value]="sb.title"
                              (input)="patchSideBanner(idx, { title: readVal($event) })"
                              placeholder="Title"
                              class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5"
                            />
                            <div class="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                [value]="sb.discountBadge"
                                (input)="patchSideBanner(idx, { discountBadge: readVal($event) })"
                                placeholder="50% OFF"
                                class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1"
                              />
                              <input
                                type="text"
                                [value]="sb.ctaLabel"
                                (input)="patchSideBanner(idx, { ctaLabel: readVal($event) })"
                                placeholder="Shop Now"
                                class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1"
                              />
                            </div>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              } @else if (subTab() === 'style') {
                <div class="space-y-4">
                  <div class="space-y-1.5">
                    <div class="flex justify-between">
                      <span class="font-semibold">{{ i18n.bi('Overlay Opacity', 'ওভারলে স্বচ্ছতা') }}</span>
                      <span class="font-mono tabular-nums">{{ hero.style.overlayOpacity }}%</span>
                    </div>
                    <input type="range" min="0" max="90" [value]="hero.style.overlayOpacity" (input)="patchHeroStyle({ overlayOpacity: readNum($event) })" class="w-full accent-[#F37700]" />
                  </div>
                  <div class="grid grid-cols-2 gap-3">
                    <label class="block space-y-1">
                      <span class="font-semibold">{{ i18n.bi('Overlay Color', 'ওভারলে রঙ') }}</span>
                      <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-2 py-1.5">
                        <input type="color" [value]="hero.style.overlayColor" (input)="patchHeroStyle({ overlayColor: readVal($event) })" class="h-6 w-7 border-0 bg-transparent" />
                        <span class="font-mono text-[11px]">{{ hero.style.overlayColor }}</span>
                      </div>
                    </label>
                    <label class="block space-y-1">
                      <span class="font-semibold">{{ i18n.bi('Title Color', 'শিরোনাম রঙ') }}</span>
                      <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-2 py-1.5">
                        <input type="color" [value]="hero.style.titleColor" (input)="patchHeroStyle({ titleColor: readVal($event) })" class="h-6 w-7 border-0 bg-transparent" />
                        <span class="font-mono text-[11px]">{{ hero.style.titleColor }}</span>
                      </div>
                    </label>
                  </div>
                  <div class="space-y-1.5">
                    <div class="flex justify-between items-center">
                      <span class="inline-flex items-center gap-1 font-semibold">
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-sky-600">desktop_windows</mat-icon>
                        <span>{{ i18n.bi('Desktop Headline Size', 'ডেস্কটপ শিরোনামের সাইজ') }}</span>
                      </span>
                      <span class="font-mono tabular-nums">{{ hero.style.titleSize }}px</span>
                    </div>
                    <input type="range" min="24" max="56" aria-label="Desktop Headline Size" [value]="hero.style.titleSize" (input)="patchHeroStyle({ titleSize: readNum($event) })" class="w-full accent-[#F37700]" />
                  </div>
                  <div class="space-y-1.5 rounded-xl border border-violet-200/70 dark:border-violet-400/20 bg-violet-50/40 dark:bg-violet-500/[0.06] p-2.5">
                    <div class="flex justify-between items-center">
                      <span class="inline-flex items-center gap-1 font-semibold">
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-violet-600 dark:text-violet-400">smartphone</mat-icon>
                        <span>{{ i18n.bi('Mobile Headline Size', 'মোবাইল শিরোনামের সাইজ') }}</span>
                      </span>
                      <span class="font-mono tabular-nums text-violet-700 dark:text-violet-300">{{ hero.style.mobileTitleSize ?? 23 }}px</span>
                    </div>
                    <input type="range" min="18" max="34" aria-label="Mobile Headline Size" [value]="hero.style.mobileTitleSize ?? 23" (input)="patchHeroStyle({ mobileTitleSize: readNum($event) })" class="w-full accent-violet-600" />
                  </div>
                  <div class="space-y-1.5">
                    <span class="font-semibold">{{ i18n.bi('Content Alignment', 'টেক্সট অ্যালাইনমেন্ট') }}</span>
                    <div class="grid grid-cols-3 gap-1.5">
                      @for (al of alignOptions; track al) {
                        <button
                          type="button"
                          (click)="patchHeroStyle({ contentAlign: al })"
                          class="rounded-xl border py-1.5 capitalize font-semibold"
                          [class]="hero.style.contentAlign === al ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                        >
                          {{ al }}
                        </button>
                      }
                    </div>
                  </div>
                </div>
              } @else {
                <div class="space-y-4">
                  <div class="space-y-1.5">
                    <div class="flex justify-between items-center">
                      <span class="inline-flex items-center gap-1 font-semibold">
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-sky-600">desktop_windows</mat-icon>
                        <span>{{ i18n.bi('Desktop Hero Height', 'ডেস্কটপ হিরো উচ্চতা') }}</span>
                      </span>
                      <span class="font-mono tabular-nums">{{ hero.advanced.sectionHeight }}px</span>
                    </div>
                    <input type="range" min="280" max="560" step="10" aria-label="Desktop Hero Height" [value]="hero.advanced.sectionHeight" (input)="patchHeroAdvanced({ sectionHeight: readNum($event) })" class="w-full accent-[#F37700]" />
                  </div>

                  <div class="space-y-2 rounded-xl border border-violet-200/80 dark:border-violet-400/25 bg-violet-50/45 dark:bg-violet-500/[0.06] p-3">
                    <div class="flex justify-between items-center gap-2">
                      <span class="inline-flex items-center gap-1 font-semibold">
                        <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-violet-600 dark:text-violet-400">smartphone</mat-icon>
                        <span>{{ i18n.bi('Mobile Hero Height', 'মোবাইল হিরো উচ্চতা') }}</span>
                      </span>
                      <span class="font-mono tabular-nums font-bold text-violet-700 dark:text-violet-300">{{ hero.advanced.mobileSectionHeight ?? 215 }}px</span>
                    </div>
                    <input
                      type="range"
                      min="170"
                      max="360"
                      step="5"
                      aria-label="Mobile Hero Height"
                      [value]="hero.advanced.mobileSectionHeight ?? 215"
                      (input)="patchHeroAdvanced({ mobileSectionHeight: readNum($event) })"
                      class="w-full accent-violet-600"
                    />
                    @if (activeViewport() !== 'mobile') {
                      <div class="flex justify-end">
                        <button
                          type="button"
                          (click)="viewportRequested.emit('mobile')"
                          class="inline-flex items-center gap-1 rounded-lg bg-violet-600/12 px-2 py-1 text-[10px] font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-600 hover:text-white transition-colors"
                        >
                          <mat-icon class="!text-[12px] !w-3 !h-3">smartphone</mat-icon>
                          <span>{{ i18n.bi('Preview on Mobile', 'মোবাইলে দেখুন') }}</span>
                        </button>
                      </div>
                    }
                  </div>

                  <div class="space-y-1.5">
                    <span class="font-semibold">{{ i18n.bi('Section Width', 'সেকশন প্রস্থ') }}</span>
                    <div class="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        (click)="patchHeroAdvanced({ sectionWidth: 'contained' })"
                        class="rounded-xl border py-2 font-semibold"
                        [class]="hero.advanced.sectionWidth === 'contained' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                      >
                        Contained
                      </button>
                      <button
                        type="button"
                        (click)="patchHeroAdvanced({ sectionWidth: 'full' })"
                        class="rounded-xl border py-2 font-semibold"
                        [class]="hero.advanced.sectionWidth === 'full' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                      >
                        Full Width
                      </button>
                    </div>
                  </div>
                </div>
              }
            }

            <!-- ==================== 4. NEWS TICKER ==================== -->
            @case ('newsTicker') {
              @let nt = config().sections.newsTicker;
              @if (subTab() === 'content') {
                <div class="space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="font-bold">{{ i18n.bi('Messages', 'বার্তাসমূহ') }}</span>
                    <span class="text-[11px] text-slate-400">{{ nt.content.messages.length }} items</span>
                  </div>
                  <div class="space-y-2">
                    @for (msg of nt.content.messages; track $index; let i = $index) {
                      <div class="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-2 py-1.5">
                        <input
                          type="text"
                          [value]="msg"
                          (input)="updateTickerMsg(i, readVal($event))"
                          class="flex-1 bg-transparent text-xs focus:outline-none min-w-0"
                        />
                        <button type="button" (click)="moveTickerMsg(i, -1)" [disabled]="i === 0" class="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30">
                          <mat-icon class="!text-[15px] !w-4 !h-4">arrow_upward</mat-icon>
                        </button>
                        <button type="button" (click)="moveTickerMsg(i, 1)" [disabled]="i === nt.content.messages.length - 1" class="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30">
                          <mat-icon class="!text-[15px] !w-4 !h-4">arrow_downward</mat-icon>
                        </button>
                        <button type="button" (click)="removeTickerMsg(i)" class="p-0.5 text-rose-500 hover:text-rose-700">
                          <mat-icon class="!text-[15px] !w-4 !h-4">delete_outline</mat-icon>
                        </button>
                      </div>
                    }
                  </div>
                  <div class="flex items-center gap-1.5">
                    <input
                      type="text"
                      [value]="newTickerInput()"
                      (input)="newTickerInput.set(readVal($event))"
                      (keydown.enter)="addNewTickerMsg()"
                      [placeholder]="i18n.bi('Add new message (EN / বাংলা)...', 'নতুন বার্তা লিখুন...')"
                      class="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 focus:border-[#F37700] focus:outline-none"
                    />
                    <button
                      type="button"
                      (click)="addNewTickerMsg()"
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F37700] text-white font-bold hover:opacity-90"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">add</mat-icon>
                    </button>
                  </div>
                  <button
                    type="button"
                    (click)="addSuggestedTickerMsg()"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    + {{ i18n.bi('Add Suggested Message', 'সাজেস্টেড বার্তা যোগ করুন') }}
                  </button>
                </div>
              } @else if (subTab() === 'style') {
                <div class="space-y-4">
                  <div class="grid grid-cols-2 gap-3">
                    <label class="block space-y-1">
                      <span class="font-semibold">{{ i18n.bi('Strip Background', 'ব্যাকগ্রাউন্ড') }}</span>
                      <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-2 py-1.5">
                        <input type="color" [value]="nt.style.bgColor" (input)="patchTickerStyle({ bgColor: readVal($event) })" class="h-6 w-7 border-0 bg-transparent" />
                        <span class="font-mono text-[11px]">{{ nt.style.bgColor }}</span>
                      </div>
                    </label>
                    <label class="block space-y-1">
                      <span class="font-semibold">{{ i18n.bi('Text Color', 'টেক্সট রঙ') }}</span>
                      <div class="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-2 py-1.5">
                        <input type="color" [value]="nt.style.textColor" (input)="patchTickerStyle({ textColor: readVal($event) })" class="h-6 w-7 border-0 bg-transparent" />
                        <span class="font-mono text-[11px]">{{ nt.style.textColor }}</span>
                      </div>
                    </label>
                  </div>
                  <div class="space-y-1">
                    <div class="flex justify-between">
                      <span class="font-semibold">{{ i18n.bi('Scroll Duration (Lower = Faster)', 'স্ক্রল স্পিড') }}</span>
                      <span class="font-mono">{{ nt.style.speedSeconds }}s</span>
                    </div>
                    <input type="range" min="10" max="60" [value]="nt.style.speedSeconds" (input)="patchTickerStyle({ speedSeconds: readNum($event) })" class="w-full accent-[#F37700]" />
                  </div>
                </div>
              } @else {
                <div class="space-y-3">
                  <div class="space-y-1.5">
                    <span class="font-semibold">{{ i18n.bi('Scroll Direction', 'স্ক্রল দিক') }}</span>
                    <div class="grid grid-cols-2 gap-2">
                      <button type="button" (click)="patchTickerAdvanced({ direction: 'left' })" class="rounded-xl border py-2 font-semibold" [class]="nt.advanced.direction === 'left' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'">
                        ← Left
                      </button>
                      <button type="button" (click)="patchTickerAdvanced({ direction: 'right' })" class="rounded-xl border py-2 font-semibold" [class]="nt.advanced.direction === 'right' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'">
                        Right →
                      </button>
                    </div>
                  </div>
                  <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                    <span class="font-semibold">{{ i18n.bi('Pause on Hover', 'মাউস রাখলে থামবে') }}</span>
                    <input type="checkbox" [checked]="nt.advanced.pauseOnHover" (change)="patchTickerAdvanced({ pauseOnHover: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                  </label>
                </div>
              }
            }

            <!-- ==================== 5 & 6. CATEGORIES / SHOP BY CATEGORY ==================== -->
            @case ('categories') {
              <div class="space-y-3">
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Leave all unchecked to display all active store categories automatically.', 'সব আনচেক রাখলে স্টোরের সব অ্যাকটিভ ক্যাটাগরি অটোমেটিক দেখাবে।') }}
                </p>
                @if (categories().length === 0) {
                  <div class="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-4 text-center text-slate-500">
                    {{ i18n.bi('No categories created yet. Add categories in Store → Categories.', 'এখনো কোনো ক্যাটাগরি তৈরি হয়নি।') }}
                  </div>
                } @else {
                  <div class="space-y-1.5">
                    @for (cat of categories(); track cat.id) {
                      <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                        <span class="font-medium truncate">{{ cat.name }}</span>
                        <input
                          type="checkbox"
                          [checked]="config().sections.categories.categoryIds.includes(cat.id)"
                          (change)="toggleCategoryId('categories', cat.id)"
                          class="h-4 w-4 accent-[#F37700]"
                        />
                      </label>
                    }
                  </div>
                }
              </div>
            }

            @case ('shopByCategory') {
              <div class="space-y-3">
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Pick categories to display as horizontal showcase rows on your homepage.', 'হোমপেজে কোন কোন ক্যাটাগরির প্রোডাক্ট সারি দেখাতে চান বেছে নিন।') }}
                </p>
                <div class="space-y-1.5">
                  @for (cat of categories(); track cat.id) {
                    <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                      <span class="font-medium truncate">{{ cat.name }}</span>
                      <input
                        type="checkbox"
                        [checked]="config().sections.shopByCategory.categoryIds.includes(cat.id)"
                        (change)="toggleCategoryId('shopByCategory', cat.id)"
                        class="h-4 w-4 accent-[#F37700]"
                      />
                    </label>
                  }
                </div>
              </div>
            }

            <!-- ==================== 7, 9, 10. PRODUCT PICKERS ==================== -->
            @case ('featuredProducts') {
              <div class="space-y-3">
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Handpick featured products for your homepage row. Leave empty for automatic selection.', 'হোমপেজের পপুলার/ফিচার্ড প্রোডাক্ট বেছে নিন (খালি রাখলে অটো দেখাবে)।') }}
                </p>
                <div class="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
                  @for (p of products(); track p.id) {
                    <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 p-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                      <input
                        type="checkbox"
                        [checked]="config().sections.featuredProducts.productIds.includes(p.id)"
                        (change)="toggleProductId('featuredProducts', p.id)"
                        class="h-4 w-4 accent-[#F37700] shrink-0"
                      />
                      <span class="flex-1 truncate font-medium">{{ p.name }}</span>
                      <span class="font-mono text-[11px] text-slate-500 tabular-nums">৳{{ p.salePrice | number }}</span>
                    </label>
                  }
                </div>
              </div>
            }

            @case ('newArrivals') {
              <div class="space-y-3">
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Select products for the New Arrivals / Just For You section.', 'নতুন আগমন সেকশনের পণ্য নির্বাচন করুন।') }}
                </p>
                <div class="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
                  @for (p of products(); track p.id) {
                    <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 p-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                      <input
                        type="checkbox"
                        [checked]="config().sections.newArrivals.productIds.includes(p.id)"
                        (change)="toggleProductId('newArrivals', p.id)"
                        class="h-4 w-4 accent-[#F37700] shrink-0"
                      />
                      <span class="flex-1 truncate font-medium">{{ p.name }}</span>
                      <span class="font-mono text-[11px] text-slate-500 tabular-nums">৳{{ p.salePrice | number }}</span>
                    </label>
                  }
                </div>
              </div>
            }

            @case ('sale') {
              <div class="space-y-3">
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Choose discounted items for your Best Deal / Sale row. Leave empty to auto-pick discounted items.', 'সেরা ডিল/সেল সারির পণ্য বেছে নিন।') }}
                </p>
                <div class="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
                  @for (p of products(); track p.id) {
                    <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 p-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                      <input
                        type="checkbox"
                        [checked]="config().sections.sale.productIds.includes(p.id)"
                        (change)="toggleProductId('sale', p.id)"
                        class="h-4 w-4 accent-[#F37700] shrink-0"
                      />
                      <span class="flex-1 truncate font-medium">{{ p.name }}</span>
                      <span class="font-mono text-[11px] text-slate-500 tabular-nums">৳{{ p.salePrice | number }}</span>
                    </label>
                  }
                </div>
              </div>
            }

            <!-- ==================== 8. SECTION HEADINGS ==================== -->
            @case ('sectionHeadings') {
              @let sh = config().sections.sectionHeadings;
              <div class="space-y-4">
                @for (item of headingGroups; track item.key) {
                  <div class="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2 bg-slate-50/60 dark:bg-white/[0.02]">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">{{ item.label }}</p>
                    <input
                      type="text"
                      [value]="sh[item.key].heading"
                      (input)="patchHeading(item.key, { heading: readVal($event) })"
                      placeholder="Heading (EN / বাংলা)"
                      class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5 font-semibold"
                    />
                    <div class="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        [value]="sh[item.key].subtitle"
                        (input)="patchHeading(item.key, { subtitle: readVal($event) })"
                        placeholder="Subtitle"
                        class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1"
                      />
                      <input
                        type="text"
                        [value]="sh[item.key].linkLabel"
                        (input)="patchHeading(item.key, { linkLabel: readVal($event) })"
                        placeholder="View All"
                        class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1"
                      />
                    </div>
                  </div>
                }
              </div>
            }

            <!-- ==================== 11. FLASH SALE ==================== -->
            @case ('flashSale') {
              @let fs = config().sections.flashSale;
              <div class="space-y-3.5">
                <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                  <span class="font-semibold">{{ i18n.bi('Show Top Countdown Banner', 'উপরের কাউন্টডাউন ব্যানার দেখান') }}</span>
                  <input type="checkbox" [checked]="fs.showTopBanner" (change)="patchFlashSale({ showTopBanner: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                </label>

                <div class="space-y-1">
                  <label for="fs_title" class="font-semibold">{{ i18n.bi('Banner Title', 'ব্যানার শিরোনাম') }}</label>
                  <input id="fs_title" type="text" [value]="fs.bannerTitle" (input)="patchFlashSale({ bannerTitle: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>

                <div class="space-y-1">
                  <label for="fs_sub" class="font-semibold">{{ i18n.bi('Banner Subtitle', 'সাব-টাইটেল') }}</label>
                  <input id="fs_sub" type="text" [value]="fs.bannerSubtitle" (input)="patchFlashSale({ bannerSubtitle: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <div class="space-y-1">
                    <label for="fs_card_title" class="font-semibold">{{ i18n.bi('Card Title', 'কার্ড শিরোনাম') }}</label>
                    <input id="fs_card_title" type="text" [value]="fs.cardTitle" (input)="patchFlashSale({ cardTitle: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5" />
                  </div>
                  <div class="space-y-1">
                    <label for="fs_cta" class="font-semibold">{{ i18n.bi('CTA Label', 'বাটন লেখা') }}</label>
                    <input id="fs_cta" type="text" [value]="fs.cardCtaLabel" (input)="patchFlashSale({ cardCtaLabel: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5" />
                  </div>
                </div>

                <div class="space-y-1">
                  <label for="fs_end" class="font-semibold">{{ i18n.bi('Countdown End Time', 'কাউন্টডাউন শেষ সময়') }}</label>
                  <input
                    id="fs_end"
                    type="datetime-local"
                    [value]="toDateTimeLocal(fs.endTime)"
                    (input)="patchFlashSale({ endTime: fromDateTimeLocal(readVal($event)) })"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 font-mono text-[11px]"
                  />
                </div>
              </div>
            }

            <!-- ==================== 12. DEAL OF THE DAY ==================== -->
            @case ('dealOfTheDay') {
              @let dod = config().sections.dealOfTheDay;
              <div class="space-y-3.5">
                <div class="space-y-1">
                  <label for="dod_prod" class="font-semibold">{{ i18n.bi('Spotlight Product', 'স্পটলাইট পণ্য') }}</label>
                  <select
                    id="dod_prod"
                    [value]="dod.productId"
                    (change)="patchDealOfDay({ productId: readVal($event) })"
                    class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171B26] px-3 py-2"
                  >
                    <option value="">{{ i18n.bi('Auto-select top discounted item', 'অটো সেরা ডিসকাউন্ট পণ্য') }}</option>
                    @for (p of products(); track p.id) {
                      <option [value]="p.id">{{ p.name }} (৳{{ p.salePrice }})</option>
                    }
                  </select>
                </div>
                <div class="space-y-1">
                  <label for="dod_title" class="font-semibold">{{ i18n.bi('Section Title', 'শিরোনাম') }}</label>
                  <input id="dod_title" type="text" [value]="dod.title" (input)="patchDealOfDay({ title: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>
                <div class="space-y-1">
                  <label for="dod_badge" class="font-semibold">{{ i18n.bi('Badge Text', 'ব্যাজ টেক্সট') }}</label>
                  <input id="dod_badge" type="text" [value]="dod.badgeText" (input)="patchDealOfDay({ badgeText: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>
                <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                  <span class="font-semibold">{{ i18n.bi('Show Countdown Timer', 'কাউন্টডাউন দেখান') }}</span>
                  <input type="checkbox" [checked]="dod.showCountdown" (change)="patchDealOfDay({ showCountdown: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                </label>
              </div>
            }

            <!-- ==================== 13. TRUST BADGES ==================== -->
            @case ('trustBadges') {
              @let tb = config().sections.trustBadges;
              <div class="space-y-3">
                @for (b of tb.badges; track b.id; let i = $index) {
                  <div class="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2 bg-slate-50/60 dark:bg-white/[0.02]">
                    <div class="flex items-center justify-between gap-2">
                      <select
                        [value]="b.icon"
                        (change)="patchTrustBadge(i, { icon: readVal($event) })"
                        class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171B26] px-2 py-1 text-[11px]"
                      >
                        @for (ic of trustIcons; track ic.id) {
                          <option [value]="ic.id">{{ ic.label }}</option>
                        }
                      </select>
                      <button type="button" (click)="removeTrustBadge(i)" class="text-rose-500 hover:text-rose-700">
                        <mat-icon class="!text-[16px] !w-4 !h-4">delete_outline</mat-icon>
                      </button>
                    </div>
                    <input type="text" [value]="b.title" (input)="patchTrustBadge(i, { title: readVal($event) })" placeholder="Title" class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5 font-semibold" />
                    <input type="text" [value]="b.subtitle" (input)="patchTrustBadge(i, { subtitle: readVal($event) })" placeholder="Subtitle" class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5" />
                  </div>
                }
                <button type="button" (click)="addTrustBadge()" class="w-full rounded-xl border border-dashed border-slate-300 dark:border-white/20 py-2 font-semibold hover:border-[#F37700] hover:text-[#F37700]">
                  + {{ i18n.bi('Add Trust Badge', 'নতুন ব্যাজ যোগ করুন') }}
                </button>
              </div>
            }

            <!-- ==================== 14. PROMO BANNER ==================== -->
            @case ('promoBanner') {
              @let pb = config().sections.promoBanner;
              <div class="space-y-3">
                <div class="space-y-1">
                  <label for="pb_tag" class="font-semibold">{{ i18n.bi('Tagline', 'ট্যাগলাইন') }}</label>
                  <input id="pb_tag" type="text" [value]="pb.tagline" (input)="patchPromoBanner({ tagline: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>
                <div class="space-y-1">
                  <label for="pb_title" class="font-semibold">{{ i18n.bi('Banner Headline', 'ব্যানার শিরোনাম') }}</label>
                  <input id="pb_title" type="text" [value]="pb.title" (input)="patchPromoBanner({ title: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>
                <div class="space-y-1">
                  <label for="pb_desc" class="font-semibold">{{ i18n.bi('Description', 'বর্ণনা') }}</label>
                  <textarea id="pb_desc" rows="2" [value]="pb.description" (input)="patchPromoBanner({ description: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2"></textarea>
                </div>
                <div class="space-y-1">
                  <label for="pb_btn" class="font-semibold">{{ i18n.bi('CTA Button Text', 'বাটন লেখা') }}</label>
                  <input id="pb_btn" type="text" [value]="pb.buttonLabel" (input)="patchPromoBanner({ buttonLabel: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>
                <div class="space-y-2 border-t border-slate-100 dark:border-white/10 pt-3">
                  <p class="font-semibold">{{ i18n.bi('Highlight Cards (4)', 'হাইলাইট কার্ডসমূহ') }}</p>
                  @for (hl of pb.highlights; track hl.id; let i = $index) {
                    <div class="grid grid-cols-2 gap-1.5">
                      <input type="text" [value]="hl.title" (input)="patchPromoHighlight(i, { title: readVal($event) })" class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1.5 font-semibold" />
                      <input type="text" [value]="hl.subtitle" (input)="patchPromoHighlight(i, { subtitle: readVal($event) })" class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2 py-1.5" />
                    </div>
                  }
                </div>
              </div>
            }

            <!-- ==================== 15. FOOTER ==================== -->
            @case ('footer') {
              @let ft = config().sections.footer;
              <div class="space-y-4">
                <!-- Footer Template Style Presets -->
                <div class="space-y-2">
                  <p class="font-bold">{{ i18n.bi('Footer Template Style', 'ফুটার টেম্পলেট স্টাইল') }}</p>
                  <div class="grid grid-cols-2 gap-2">
                    @for (fp of footerStylePresets; track fp.id) {
                      <button
                        type="button"
                        (click)="applyFooterStylePreset(fp)"
                        class="flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all"
                        [class]="
                          ft.bgColor.toLowerCase() === fp.bgColor.toLowerCase()
                            ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]'
                            : 'border-slate-200 dark:border-white/10 hover:border-slate-300'
                        "
                      >
                        <span
                          class="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                          [style.background-color]="fp.swatch"
                        ></span>
                        <span class="text-[11px] font-semibold truncate">{{ fp.label }}</span>
                      </button>
                    }
                  </div>
                </div>

                <!-- Company Info -->
                <div class="space-y-2.5 border-t border-slate-100 dark:border-white/10 pt-3">
                  <label for="ft_tagline" class="font-semibold">{{ i18n.bi('Company Tagline', 'কোম্পানি ট্যাগলাইন') }}</label>
                  <textarea id="ft_tagline" rows="2" [value]="ft.tagline" (input)="patchFooter({ tagline: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2"></textarea>
                  <div class="grid grid-cols-2 gap-2">
                    <input type="text" [value]="ft.contactPhone" (input)="patchFooter({ contactPhone: readVal($event) })" placeholder="Phone" class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5 font-mono" />
                    <input type="text" [value]="ft.contactEmail" (input)="patchFooter({ contactEmail: readVal($event) })" placeholder="Email" class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1.5" />
                  </div>
                </div>

                <!-- Footer Columns Titles -->
                <div class="space-y-2 border-t border-slate-100 dark:border-white/10 pt-3">
                  <p class="font-semibold">{{ i18n.bi('Footer Link Columns', 'ফুটার কলামসমূহ') }}</p>
                  @for (col of ft.columns; track col.id; let ci = $index) {
                    <div class="rounded-xl border border-slate-200 dark:border-white/10 p-2.5 space-y-1.5">
                      <input
                        type="text"
                        [value]="col.title"
                        (input)="patchFooterColTitle(ci, readVal($event))"
                        class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-2.5 py-1 font-bold"
                      />
                    </div>
                  }
                </div>

                <!-- Accepted BD Payment Methods -->
                <div class="space-y-2 border-t border-slate-100 dark:border-white/10 pt-3">
                  <label class="flex items-center justify-between cursor-pointer">
                    <span class="font-semibold">{{ i18n.bi('Accepted Payment Badges', 'পেমেন্ট মেথড ব্যাজ') }}</span>
                    <input type="checkbox" [checked]="ft.showPaymentMethods" (change)="patchFooter({ showPaymentMethods: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                  </label>
                  @if (ft.showPaymentMethods) {
                    <div class="flex flex-wrap gap-1.5">
                      @for (pm of bdPaymentMethods; track pm.id) {
                        @let active = ft.paymentMethods.includes(pm.id);
                        <button
                          type="button"
                          (click)="toggleFooterPaymentMethod(pm.id)"
                          class="rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors"
                          [class]="active ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10 text-slate-500'"
                        >
                          {{ pm.short }}
                        </button>
                      }
                    </div>
                  }
                </div>

                <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                  <span class="font-semibold">{{ i18n.bi('Show App Store / Google Play Badges', 'অ্যাপ ডাউনলোড ব্যাজ দেখান') }}</span>
                  <input type="checkbox" [checked]="ft.showAppLinks" (change)="patchFooter({ showAppLinks: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                </label>

                <div class="space-y-1">
                  <label for="ft_copy" class="font-semibold">{{ i18n.bi('Copyright Notice', 'কপিরাইট টেক্সট') }}</label>
                  <input id="ft_copy" type="text" [value]="ft.copyrightText" (input)="patchFooter({ copyrightText: readVal($event) })" class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2" />
                </div>
              </div>
            }

            <!-- ==================== 16. SOCIAL WIDGET ==================== -->
            @case ('socialWidget') {
              @let sw = config().themeSettings.socialWidget;
              <div class="space-y-4">
                <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                  <div>
                    <p class="font-semibold">{{ i18n.bi('Enable Floating Chat Button', 'ফ্লোটিং চ্যাট বাটন চালু করুন') }}</p>
                    <p class="text-[11px] text-slate-500">{{ i18n.bi('Connects to WhatsApp / Hotline on storefront', 'হোয়াটসঅ্যাপ / সাপোর্ট বাটন') }}</p>
                  </div>
                  <input type="checkbox" [checked]="sw.enabled" (change)="patchSocialWidget({ enabled: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                </label>

                <div class="space-y-1.5">
                  <span class="font-semibold">{{ i18n.bi('Screen Position', 'অবস্থান') }}</span>
                  <div class="grid grid-cols-2 gap-2">
                    <button type="button" (click)="patchSocialWidget({ position: 'bottom-right' })" class="rounded-xl border py-2 font-semibold" [class]="sw.position === 'bottom-right' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'">
                      Bottom Right
                    </button>
                    <button type="button" (click)="patchSocialWidget({ position: 'bottom-left' })" class="rounded-xl border py-2 font-semibold" [class]="sw.position === 'bottom-left' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'">
                      Bottom Left
                    </button>
                  </div>
                </div>
              </div>
            }

            <!-- ==================== 17. COLOURS (1-CLICK BRAND KIT + WCAG CONTRAST) ==================== -->
            @case ('colours') {
              @let cols = config().themeSettings.colours;
              <div class="space-y-4">
                <!-- 1-Click Brand Kit Presets -->
                <div class="space-y-2">
                  <div class="flex items-center justify-between">
                    <div>
                      <p class="font-extrabold text-slate-900 dark:text-white">{{ i18n.bi('1-Click Brand Kit', '১-ক্লিক ব্র্যান্ড কিট') }}</p>
                      <p class="text-[10.5px] text-slate-500 dark:text-slate-400">
                        {{ i18n.bi('Instant coordinated palette for buttons, badges & footer', 'এক ক্লিকেই বাটন, ব্যাজ ও ফুটারের রঙ মানানসই করুন') }}
                      </p>
                    </div>
                    <span class="rounded-md bg-[#F37700]/12 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#F37700]">
                      {{ colorPresets.length }} Kits
                    </span>
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    @for (preset of colorPresets; track preset.id) {
                      @let isPresetActive = cols.preset === preset.id;
                      <button
                        type="button"
                        (click)="applyColorPreset(preset)"
                        class="group relative flex flex-col gap-1.5 rounded-xl border p-2.5 text-left transition-all"
                        [class]="
                          isPresetActive
                            ? 'border-[#F37700] bg-[#F37700]/[0.06] ring-1 ring-[#F37700]'
                            : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                        "
                      >
                        <!-- Mini Coordinated Palette Strip -->
                        <div class="flex h-4 w-full overflow-hidden rounded-md border border-black/10">
                          <span class="flex-[2]" [style.background-color]="preset.primary"></span>
                          <span class="flex-1" [style.background-color]="preset.secondary"></span>
                          <span class="flex-1" [style.background-color]="preset.accent"></span>
                          <span class="flex-1" [style.background-color]="preset.footerTintLight"></span>
                        </div>

                        <div class="flex items-center justify-between gap-1">
                          <span class="text-[11px] font-bold truncate">{{ preset.label }}</span>
                          @if (isPresetActive) {
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 text-[#F37700] shrink-0">check_circle</mat-icon>
                          }
                        </div>
                      </button>
                    }
                  </div>
                </div>

                <!-- 5 Fine-Grained Color Pickers -->
                <div class="space-y-2.5 border-t border-slate-100 dark:border-white/10 pt-3">
                  <div class="flex items-center justify-between gap-2">
                    <p class="font-bold">{{ i18n.bi('Custom Brand Colours', 'কাস্টম কালার পিকার') }}</p>
                    <button
                      type="button"
                      (click)="syncFooterTintWithPrimary()"
                      class="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2 py-1 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-[#F37700] hover:text-[#F37700]"
                    >
                      <mat-icon class="!text-[12px] !w-3 !h-3">auto_fix_high</mat-icon>
                      <span>{{ i18n.bi('Sync Footer Tint', 'ফুটার সিঙ্ক') }}</span>
                    </button>
                  </div>

                  @for (field of colorFields; track field.key) {
                    <div class="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2">
                      <div class="min-w-0">
                        <p class="font-semibold">{{ i18n.bi(field.label, field.labelBn) }}</p>
                        <p class="text-[10px] text-slate-400 truncate">{{ field.hint }}</p>
                      </div>
                      <div class="flex items-center gap-2 shrink-0">
                        <input
                          type="color"
                          [value]="cols[field.key]"
                          [attr.aria-label]="field.label"
                          (input)="patchColoursField(field.key, readVal($event))"
                          class="h-7 w-8 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <input
                          type="text"
                          [value]="cols[field.key]"
                          [attr.aria-label]="field.label + ' hex code'"
                          (change)="patchColoursField(field.key, readVal($event))"
                          class="w-20 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-2 py-1 font-mono text-[11px] uppercase"
                        />
                      </div>
                    </div>
                  }
                </div>

                <!-- Live WCAG Contrast Checker -->
                <div class="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3 space-y-2">
                  <p class="text-[11px] font-bold">{{ i18n.bi('Live WCAG Contrast Check', 'কনট্রাস্ট যাচাই (WCAG)') }}</p>
                  <div class="flex items-center justify-between text-[11px]">
                    <span>Primary CTA Button (White on Primary)</span>
                    <span class="rounded px-1.5 py-0.5 font-mono font-bold text-white" [class]="primaryContrast().pass ? 'bg-emerald-600' : 'bg-amber-600'">
                      {{ primaryContrast().ratio }}:1 · {{ primaryContrast().grade }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between text-[11px]">
                    <span>Body Text (Foreground on Background)</span>
                    <span class="rounded px-1.5 py-0.5 font-mono font-bold text-white" [class]="bodyContrast().pass ? 'bg-emerald-600' : 'bg-rose-600'">
                      {{ bodyContrast().ratio }}:1 · {{ bodyContrast().grade }}
                    </span>
                  </div>
                </div>
              </div>
            }

            <!-- ==================== 18. LAYOUT ==================== -->
            @case ('layout') {
              @let lay = config().themeSettings.layout;
              <div class="space-y-3">
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  {{ i18n.bi('Choose how wide your storefront sections stretch on large monitors.', 'বড় স্ক্রিনে আপনার স্টোরের কন্টেইনার প্রস্থ নির্ধারণ করুন।') }}
                </p>
                <div class="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    (click)="patchLayout('contained')"
                    class="rounded-2xl border p-3.5 text-left space-y-2 transition-all"
                    [class]="lay.mode === 'contained' ? 'border-[#F37700] bg-[#F37700]/5 ring-1 ring-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                  >
                    <div class="h-10 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 px-3 py-1.5 flex items-center">
                      <div class="h-full w-full rounded bg-slate-300 dark:bg-white/25"></div>
                    </div>
                    <p class="font-bold">Contained</p>
                    <p class="text-[10px] text-slate-500">1360px centered layout</p>
                  </button>
                  <button
                    type="button"
                    (click)="patchLayout('full_width')"
                    class="rounded-2xl border p-3.5 text-left space-y-2 transition-all"
                    [class]="lay.mode === 'full_width' ? 'border-[#F37700] bg-[#F37700]/5 ring-1 ring-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                  >
                    <div class="h-10 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 p-1 flex items-center">
                      <div class="h-full w-full rounded bg-slate-300 dark:bg-white/25"></div>
                    </div>
                    <p class="font-bold">Full Width</p>
                    <p class="text-[10px] text-slate-500">Edge-to-edge canvas</p>
                  </button>
                </div>
              </div>
            }

            <!-- ==================== 19. STORE SETTINGS ==================== -->
            @case ('storeSettings') {
              @let ss = config().themeSettings.storeSettings;
              <div class="space-y-4">
                <div class="space-y-1.5">
                  <span class="font-bold">{{ i18n.bi('Default Storefront Theme Mode', 'ডিফল্ট থিম মোড (লাইট / ডার্ক)') }}</span>
                  <div class="grid grid-cols-3 gap-1.5">
                    @for (tm of themeModeOptions; track tm.id) {
                      <button
                        type="button"
                        (click)="patchStoreSettings({ defaultThemeMode: tm.id })"
                        class="flex flex-col items-center gap-1 rounded-xl border py-2.5 font-semibold transition-all"
                        [class]="ss.defaultThemeMode === tm.id ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ tm.icon }}</mat-icon>
                        <span>{{ tm.label }}</span>
                      </button>
                    }
                  </div>
                </div>

                <div class="space-y-1.5">
                  <span class="font-bold">{{ i18n.bi('Default Storefront Language', 'স্টোরফ্রন্ট ডিফল্ট ভাষা') }}</span>
                  <div class="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      (click)="patchStoreSettings({ defaultLanguage: 'EN' })"
                      class="rounded-xl border py-2 font-semibold"
                      [class]="ss.defaultLanguage === 'EN' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                    >
                      English (EN)
                    </button>
                    <button
                      type="button"
                      (click)="patchStoreSettings({ defaultLanguage: 'BN' })"
                      class="rounded-xl border py-2 font-semibold"
                      [class]="ss.defaultLanguage === 'BN' ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]' : 'border-slate-200 dark:border-white/10'"
                    >
                      বাংলা (BN)
                    </button>
                  </div>
                  <p class="text-[10px] text-slate-400">
                    {{ i18n.bi('Shoppers can always switch between EN / বাংলা anytime in the top bar.', 'ক্রেতারা স্টোরের উপরে থাকা সুইচার দিয়ে যেকোনো সময় ভাষা পরিবর্তন করতে পারবেন।') }}
                  </p>
                </div>

                <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                  <div>
                    <p class="font-semibold">{{ i18n.bi('Show Buy Now Button on Cards', 'কার্ডে Buy Now বাটন দেখান') }}</p>
                    <p class="text-[11px] text-slate-500">{{ i18n.bi('One-click jump directly to Checkout', 'এক ক্লিকেই চেকআউট পেজে চলে যাবে') }}</p>
                  </div>
                  <input type="checkbox" [checked]="ss.showBuyNowButton" (change)="patchStoreSettings({ showBuyNowButton: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                </label>

                <label class="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                  <div>
                    <p class="font-semibold">{{ i18n.bi('Show Right-Edge Floating Cart Pill', 'ডানপাশে ফ্লোটিং কার্ট পিল দেখান') }}</p>
                    <p class="text-[11px] text-slate-500">{{ i18n.bi('Live item count & subtotal indicator', 'লাইভ আইটেম সংখ্যা ও মোট মূল্য দেখাবে') }}</p>
                  </div>
                  <input type="checkbox" [checked]="ss.showFloatingCart" (change)="patchStoreSettings({ showFloatingCart: readChecked($event) })" class="h-4 w-4 accent-[#F37700]" />
                </label>

                <!-- ==================== STOREFRONT EN / BANGLA FONT ENGINE ==================== -->
                <div class="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.025] p-3.5 space-y-3.5">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F37700]/12 text-[#F37700]">
                        <mat-icon class="!text-[16px] !w-4 !h-4">font_download</mat-icon>
                      </span>
                      <div class="min-w-0">
                        <p class="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {{ i18n.bi('Storefront Typography (EN / বাংলা)', 'স্টোরফ্রন্ট ফন্ট ইঞ্জিন (EN / বাংলা)') }}
                        </p>
                        <p class="text-[10px] text-slate-500 dark:text-slate-400">
                          {{ i18n.bi('Live preview updates as you pick fonts', 'ফন্ট নির্বাচন করলেই প্রিভিউয়ে লাইভ আপডেট হবে') }}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      [disabled]="savingFonts()"
                      (click)="saveFontsRequested.emit()"
                      class="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 dark:bg-[#F37700] px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <mat-icon class="!text-[13px] !w-3.5 !h-3.5">save</mat-icon>
                      <span>{{ savingFonts() ? i18n.bi('Saving...', 'সেভ...') : i18n.bi('Save', 'সেভ') }}</span>
                    </button>
                  </div>

                  <!-- 1-Click Curated EN + বাংলা Font Pairings -->
                  <div class="space-y-1.5">
                    <span class="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      {{ i18n.bi('1-Click Curated Pairings', '১-ক্লিক সেরা ফন্ট পেয়ারিং') }}
                    </span>
                    <div class="grid grid-cols-2 gap-1.5">
                      @for (pair of curatedFontPairings; track pair.id) {
                        @let isPairActive = storeFontEn() === pair.en && storeFontBn() === pair.bn;
                        <button
                          type="button"
                          (click)="applyFontPairing(pair)"
                          class="rounded-xl border px-2.5 py-2 text-left transition-all"
                          [class]="
                            isPairActive
                              ? 'border-[#F37700] bg-[#F37700]/10 text-[#F37700]'
                              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#11141C] hover:border-slate-300'
                          "
                        >
                          <p class="text-[11px] font-extrabold truncate">{{ pair.label }}</p>
                          <p class="mt-0.5 text-[9.5px] opacity-70 truncate">{{ pair.en }} + {{ pair.bn }}</p>
                        </button>
                      }
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div class="space-y-1">
                      <label for="sc-inspector-font-en" class="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {{ i18n.bi('English Font', 'ইংরেজি ফন্ট') }}
                      </label>
                      <select
                        id="sc-inspector-font-en"
                        [value]="storeFontEn()"
                        (change)="onEnFontChange($event)"
                        class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171B26] px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#F37700] focus:outline-none"
                      >
                        @for (f of enFonts(); track f.id) {
                          <option [value]="f.familyName">{{ f.familyName }}</option>
                        }
                      </select>
                    </div>

                    <div class="space-y-1">
                      <label for="sc-inspector-font-bn" class="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {{ i18n.bi('Bangla Font', 'বাংলা ফন্ট') }}
                      </label>
                      <select
                        id="sc-inspector-font-bn"
                        [value]="storeFontBn()"
                        (change)="onBnFontChange($event)"
                        class="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171B26] px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#F37700] focus:outline-none"
                      >
                        @for (f of bnFonts(); track f.id) {
                          <option [value]="f.familyName">{{ f.familyName }}</option>
                        }
                      </select>
                    </div>
                  </div>

                  <!-- Live Bilingual Specimen Card (EN / বাংলা / Mixed Toggle) -->
                  <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#11141C] p-3 space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {{ i18n.bi('Live Specimen', 'লাইভ প্রিভিউ') }}
                      </span>
                      <div class="flex items-center rounded-lg bg-slate-100 dark:bg-white/[0.06] p-0.5 text-[9.5px] font-bold">
                        <button
                          type="button"
                          (click)="specimenMode.set('mixed')"
                          class="rounded-md px-1.5 py-0.5 transition-colors"
                          [class]="specimenMode() === 'mixed' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-500'"
                        >
                          Mixed
                        </button>
                        <button
                          type="button"
                          (click)="specimenMode.set('en')"
                          class="rounded-md px-1.5 py-0.5 transition-colors"
                          [class]="specimenMode() === 'en' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-500'"
                        >
                          EN
                        </button>
                        <button
                          type="button"
                          (click)="specimenMode.set('bn')"
                          class="rounded-md px-1.5 py-0.5 transition-colors"
                          [class]="specimenMode() === 'bn' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-500'"
                        >
                          বাংলা
                        </button>
                      </div>
                    </div>

                    <div [style.font-family]="livePreviewFontFamily()" class="space-y-0.5">
                      @if (specimenMode() === 'en') {
                        <p class="text-[13px] font-extrabold text-slate-900 dark:text-white leading-snug">
                          Modern Watch Super Sale — ৳2,850
                        </p>
                        <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          Fast nationwide Cash on Delivery with 7-day easy returns.
                        </p>
                      } @else if (specimenMode() === 'bn') {
                        <p class="text-[13px] font-extrabold text-slate-900 dark:text-white leading-snug">
                          প্রিমিয়াম ঘড়ি সুপার সেল — ৳২,৮৫০
                        </p>
                        <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          সারাদেশে দ্রুত ক্যাশ অন ডেলিভারি এবং ৭ দিনের সহজ রিটার্ন সুবিধা।
                        </p>
                      } @else {
                        <p class="text-[13px] font-extrabold text-slate-900 dark:text-white leading-snug">
                          Flash Sale — ৳2,850 · ফ্রি ডেলিভারি
                        </p>
                        <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          100% Authentic Products · ক্যাশ অন ডেলিভারি, bKash ও নগদ।
                        </p>
                      }
                    </div>
                  </div>

                  <!-- Collapsible Custom .woff2 Font Uploader -->
                  <div class="pt-0.5">
                    <button
                      type="button"
                      (click)="customFontDrawerOpen.set(!customFontDrawerOpen())"
                      class="inline-flex items-center gap-1 text-[11px] font-bold text-[#F37700] hover:underline"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ customFontDrawerOpen() ? 'expand_less' : 'add_circle_outline' }}</mat-icon>
                      <span>{{ i18n.bi('Attach custom .woff2 font URL', 'কাস্টম .woff2 ফন্ট লিংক যোগ করুন') }}</span>
                    </button>

                    @if (customFontDrawerOpen()) {
                      <div class="mt-2.5 space-y-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#11141C] p-2.5">
                        <div class="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            [value]="customFontFamily()"
                            (input)="customFontFamily.set(readVal($event))"
                            [placeholder]="i18n.bi('Font name (e.g. Li Ador)', 'ফন্টের নাম')"
                            aria-label="Custom font family name"
                            class="col-span-2 rounded-lg border border-slate-200 dark:border-white/15 bg-transparent px-2.5 py-1.5 text-[11px]"
                          />
                          <select
                            [value]="customFontLang()"
                            (change)="onCustomFontLangChange($event)"
                            aria-label="Custom font language"
                            class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#171B26] px-2 py-1.5 text-[11px]"
                          >
                            <option value="BN">বাংলা</option>
                            <option value="EN">EN</option>
                          </select>
                        </div>
                        <input
                          type="url"
                          [value]="customFontUrl()"
                          (input)="customFontUrl.set(readVal($event))"
                          placeholder="https://.../font.woff2"
                          aria-label="Custom font URL"
                          class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-transparent px-2.5 py-1.5 text-[11px]"
                        />
                        <button
                          type="button"
                          [disabled]="!customFontFamily().trim() || !customFontUrl().trim()"
                          (click)="submitCustomFont()"
                          class="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-900 dark:bg-white py-1.5 text-[11px] font-bold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40"
                        >
                          + {{ i18n.bi('Add Custom Font', 'কাস্টম ফন্ট যোগ করুন') }}
                        </button>
                      </div>
                    }
                  </div>
                </div>
              </div>
            }
          }
        </div>
      </aside>
    }
  `,
})
export class ThemeInspectorPanel {
  readonly i18n = inject(AdminI18nService);

  readonly sectionId = input.required<BuilderSectionId>();
  readonly config = input.required<ThemeBuilderConfig>();
  readonly storeName = input<string>('Sentrix Commerce');
  readonly storePhone = input<string>('+880 1700-000000');
  readonly categories = input<StoreCategory[]>([]);
  readonly products = input<StoreProduct[]>([]);
  readonly compactMobile = input<boolean>(false);
  readonly activeViewport = input<ViewportMode>('desktop');

  readonly storeFontEn = input<string>('Plus Jakarta Sans');
  readonly storeFontBn = input<string>('Hind Siliguri');
  readonly enFonts = input<{ id: string; familyName: string; language: 'EN' | 'BN' }[]>([]);
  readonly bnFonts = input<{ id: string; familyName: string; language: 'EN' | 'BN' }[]>([]);
  readonly savingFonts = input<boolean>(false);

  readonly configChange = output<ThemeBuilderConfig>();
  readonly closed = output<void>();
  readonly viewportRequested = output<ViewportMode>();
  readonly fontsChange = output<{ en: string; bn: string }>();
  readonly saveFontsRequested = output<void>();
  readonly addCustomFontRequested = output<{ familyName: string; language: 'EN' | 'BN'; fontUrl: string }>();

  readonly deviceVisibilityOptions: { id: DeviceVisibility; label: string; labelBn: string; icon: string }[] = [
    { id: 'both', label: 'Both', labelBn: 'উভয়', icon: 'devices' },
    { id: 'desktop_only', label: 'Desktop', labelBn: 'ডেস্কটপ', icon: 'desktop_windows' },
    { id: 'mobile_only', label: 'Mobile', labelBn: 'মোবাইল', icon: 'smartphone' },
  ];

  readonly subTab = signal<'content' | 'style' | 'advanced'>('content');
  readonly newTickerInput = signal('');
  readonly customFontDrawerOpen = signal(false);
  readonly customFontFamily = signal('');
  readonly customFontLang = signal<'EN' | 'BN'>('BN');
  readonly customFontUrl = signal('');
  readonly specimenMode = signal<'mixed' | 'en' | 'bn'>('mixed');

  readonly curatedFontPairings: { id: string; label: string; en: string; bn: string }[] = [
    { id: 'bd_commerce', label: 'BD Commerce', en: 'Plus Jakarta Sans', bn: 'Hind Siliguri' },
    { id: 'editorial', label: 'Editorial Boutique', en: 'Outfit', bn: 'Anek Bangla' },
    { id: 'clean_tech', label: 'Clean Tech', en: 'Geist', bn: 'Noto Sans Bengali' },
    { id: 'classic_bn', label: 'Classic Bangla', en: 'Manrope', bn: 'Li Ador Noirrit' },
  ];

  readonly livePreviewFontFamily = computed(
    () => `"${this.storeFontEn()}", "${this.storeFontBn()}", "Noto Sans Bengali", sans-serif`,
  );

  applyFontPairing(pair: { en: string; bn: string }): void {
    this.fontsChange.emit({ en: pair.en, bn: pair.bn });
  }

  syncFooterTintWithPrimary(): void {
    const next = structuredClone(this.config());
    next.sections.footer.bgColor = '';
    next.sections.footer.darkBgColor = '';
    this.configChange.emit(next);
  }

  onEnFontChange(ev: Event): void {
    const en = (ev.target as HTMLSelectElement)?.value || this.storeFontEn();
    this.fontsChange.emit({ en, bn: this.storeFontBn() });
  }

  onBnFontChange(ev: Event): void {
    const bn = (ev.target as HTMLSelectElement)?.value || this.storeFontBn();
    this.fontsChange.emit({ en: this.storeFontEn(), bn });
  }

  onCustomFontLangChange(ev: Event): void {
    const val = (ev.target as HTMLSelectElement)?.value === 'EN' ? 'EN' : 'BN';
    this.customFontLang.set(val);
  }

  submitCustomFont(): void {
    const familyName = this.customFontFamily().trim();
    const fontUrl = this.customFontUrl().trim();
    if (!familyName || !fontUrl) return;
    this.addCustomFontRequested.emit({
      familyName,
      language: this.customFontLang(),
      fontUrl,
    });
    this.customFontFamily.set('');
    this.customFontUrl.set('');
    this.customFontDrawerOpen.set(false);
  }

  readonly announcementEmojis = ANNOUNCEMENT_EMOJIS;
  readonly announcementPresets = ANNOUNCEMENT_PRESETS;
  readonly heroSamples = HERO_SAMPLE_IMAGES;
  readonly bdPaymentMethods = BD_PAYMENT_METHODS;
  readonly colorPresets = THEME_COLOR_PRESETS;
  readonly trustIcons = TRUST_ICONS;

  readonly footerStylePresets: {
    id: string;
    label: string;
    swatch: string;
    bgColor: string;
    darkBgColor: string;
    textColor: string;
    headingColor: string;
  }[] = [
    {
      id: 'blush',
      label: 'Blush Rose',
      swatch: '#FFF1F3',
      bgColor: '#FFF1F3',
      darkBgColor: '#160D11',
      textColor: '#475569',
      headingColor: '#0F172A',
    },
    {
      id: 'minimal_white',
      label: 'Clean White',
      swatch: '#F8FAFC',
      bgColor: '#F8FAFC',
      darkBgColor: '#0F1219',
      textColor: '#475569',
      headingColor: '#0F172A',
    },
    {
      id: 'dark_slate',
      label: 'Dark Luxury',
      swatch: '#0F172A',
      bgColor: '#0F172A',
      darkBgColor: '#080B12',
      textColor: '#CBD5E1',
      headingColor: '#F8FAFC',
    },
    {
      id: 'auto_tint',
      label: 'Primary Tint',
      swatch: '#FFE4E6',
      bgColor: '',
      darkBgColor: '',
      textColor: '#475569',
      headingColor: '#0F172A',
    },
  ];

  readonly brandDisplayOptions: { id: 'logo' | 'logo_and_name' | 'name'; label: string }[] = [
    { id: 'logo', label: 'Logo' },
    { id: 'logo_and_name', label: 'Logo + Name' },
    { id: 'name', label: 'Name Only' },
  ];

  readonly alignOptions: ('left' | 'center' | 'right')[] = ['left', 'center', 'right'];

  readonly themeModeOptions: { id: 'light' | 'dark' | 'auto'; label: string; icon: string }[] = [
    { id: 'light', label: 'Light', icon: 'light_mode' },
    { id: 'dark', label: 'Dark', icon: 'dark_mode' },
    { id: 'auto', label: 'Auto', icon: 'contrast' },
  ];

  readonly headingGroups: {
    key: 'categories' | 'featured' | 'bestDeal' | 'newArrivals' | 'justForYou';
    label: string;
  }[] = [
    { key: 'categories', label: 'Categories Row' },
    { key: 'featured', label: 'Popular / Featured Row' },
    { key: 'bestDeal', label: 'Best Deal / Sale Row' },
    { key: 'newArrivals', label: 'New Arrivals Row' },
    { key: 'justForYou', label: 'Just For You Grid' },
  ];

  readonly colorFields: {
    key: 'primary' | 'secondary' | 'accent' | 'background' | 'foreground';
    label: string;
    labelBn: string;
    hint: string;
  }[] = [
    { key: 'primary', label: 'Primary Color', labelBn: 'প্রাইমারি রঙ', hint: 'Buttons, badges, highlights & footer tint' },
    { key: 'secondary', label: 'Secondary Color', labelBn: 'সেকেন্ডারি রঙ', hint: 'Dark contrast accents & secondary buttons' },
    { key: 'accent', label: 'Accent Color', labelBn: 'অ্যাকসেন্ট রঙ', hint: 'Hover states & promo highlights' },
    { key: 'background', label: 'Page Background (Light)', labelBn: 'ব্যাকগ্রাউন্ড (লাইট)', hint: 'Main canvas surface in Light mode' },
    { key: 'foreground', label: 'Body Text (Light)', labelBn: 'টেক্সট রঙ (লাইট)', hint: 'Primary typography in Light mode' },
  ];

  readonly meta = computed<BuilderSectionMeta | undefined>(() =>
    BUILDER_SECTIONS_META.find((m) => m.id === this.sectionId()),
  );

  readonly primaryContrast = computed(() => {
    const ratio = computeContrastRatio('#FFFFFF', this.config().themeSettings.colours.primary || '#EE2B55');
    const desc = describeContrast(ratio);
    return {
      ratio: Number(ratio.toFixed(2)),
      grade: desc.level,
      pass: desc.level !== 'LOW',
    };
  });

  readonly bodyContrast = computed(() => {
    const c = this.config().themeSettings.colours;
    const ratio = computeContrastRatio(c.foreground || '#0F172A', c.background || '#FFFFFF');
    const desc = describeContrast(ratio);
    return {
      ratio: Number(ratio.toFixed(2)),
      grade: desc.level,
      pass: desc.level !== 'LOW',
    };
  });

  readVal(ev: Event): string {
    return (ev.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)?.value ?? '';
  }

  readNum(ev: Event): number {
    return Number((ev.target as HTMLInputElement)?.value ?? 0);
  }

  readChecked(ev: Event): boolean {
    return Boolean((ev.target as HTMLInputElement)?.checked);
  }

  isCurrentSectionVisible(): boolean {
    const id = this.sectionId();
    const s = this.config().sections;
    switch (id) {
      case 'announcementBar': return s.announcementBar.visible;
      case 'header': return s.header.visible;
      case 'hero': return s.hero.visible;
      case 'newsTicker': return s.newsTicker.visible;
      case 'categories': return s.categories.visible;
      case 'shopByCategory': return s.shopByCategory.visible;
      case 'featuredProducts': return s.featuredProducts.visible;
      case 'newArrivals': return s.newArrivals.visible;
      case 'sale': return s.sale.visible;
      case 'flashSale': return s.flashSale.visible;
      case 'dealOfTheDay': return s.dealOfTheDay.visible;
      case 'trustBadges': return s.trustBadges.visible;
      case 'promoBanner': return s.promoBanner.visible;
      case 'footer': return s.footer.visible;
      default: return true;
    }
  }

  toggleCurrentSectionVisibility(): void {
    const id = this.sectionId();
    const next = structuredClone(this.config());
    const s = next.sections;
    switch (id) {
      case 'announcementBar': s.announcementBar.visible = !s.announcementBar.visible; break;
      case 'header': s.header.visible = !s.header.visible; break;
      case 'hero': s.hero.visible = !s.hero.visible; break;
      case 'newsTicker': s.newsTicker.visible = !s.newsTicker.visible; break;
      case 'categories': s.categories.visible = !s.categories.visible; break;
      case 'shopByCategory': s.shopByCategory.visible = !s.shopByCategory.visible; break;
      case 'featuredProducts': s.featuredProducts.visible = !s.featuredProducts.visible; break;
      case 'newArrivals': s.newArrivals.visible = !s.newArrivals.visible; break;
      case 'sale': s.sale.visible = !s.sale.visible; break;
      case 'flashSale': s.flashSale.visible = !s.flashSale.visible; break;
      case 'dealOfTheDay': s.dealOfTheDay.visible = !s.dealOfTheDay.visible; break;
      case 'trustBadges': s.trustBadges.visible = !s.trustBadges.visible; break;
      case 'promoBanner': s.promoBanner.visible = !s.promoBanner.visible; break;
      case 'footer': s.footer.visible = !s.footer.visible; break;
      default: return;
    }
    this.configChange.emit(next);
  }

  currentSectionDeviceVisibility(): DeviceVisibility {
    return getSectionDeviceVisibility(this.config(), this.sectionId());
  }

  setCurrentSectionDeviceVisibility(mode: DeviceVisibility): void {
    const next = structuredClone(this.config());
    next.sectionDeviceVisibility = {
      ...(next.sectionDeviceVisibility ?? {}),
      [this.sectionId()]: mode,
    };
    this.configChange.emit(next);
  }

  resetCurrentSection(): void {
    const def = createDefaultSentrixBuilderConfig({
      storeName: this.storeName(),
      hotline: this.storePhone(),
    });
    const next = structuredClone(this.config());
    const id = this.sectionId();
    if (next.sectionDeviceVisibility && id in next.sectionDeviceVisibility) {
      next.sectionDeviceVisibility = {
        ...next.sectionDeviceVisibility,
        [id]: id === 'announcementBar' ? 'desktop_only' : 'both',
      };
    }
    switch (id) {
      case 'announcementBar': next.sections.announcementBar = def.sections.announcementBar; break;
      case 'header': next.sections.header = def.sections.header; break;
      case 'hero': next.sections.hero = def.sections.hero; break;
      case 'newsTicker': next.sections.newsTicker = def.sections.newsTicker; break;
      case 'categories': next.sections.categories = def.sections.categories; break;
      case 'shopByCategory': next.sections.shopByCategory = def.sections.shopByCategory; break;
      case 'featuredProducts': next.sections.featuredProducts = def.sections.featuredProducts; break;
      case 'sectionHeadings': next.sections.sectionHeadings = def.sections.sectionHeadings; break;
      case 'newArrivals': next.sections.newArrivals = def.sections.newArrivals; break;
      case 'sale': next.sections.sale = def.sections.sale; break;
      case 'flashSale': next.sections.flashSale = def.sections.flashSale; break;
      case 'dealOfTheDay': next.sections.dealOfTheDay = def.sections.dealOfTheDay; break;
      case 'trustBadges': next.sections.trustBadges = def.sections.trustBadges; break;
      case 'promoBanner': next.sections.promoBanner = def.sections.promoBanner; break;
      case 'footer': next.sections.footer = def.sections.footer; break;
      case 'socialWidget': next.themeSettings.socialWidget = def.themeSettings.socialWidget; break;
      case 'colours': next.themeSettings.colours = def.themeSettings.colours; break;
      case 'layout': next.themeSettings.layout = def.themeSettings.layout; break;
      case 'storeSettings': next.themeSettings.storeSettings = def.themeSettings.storeSettings; break;
    }
    this.configChange.emit(next);
  }

  // --- Announcement ---
  applyAnnouncementPreset(text: string, emoji: string): void {
    this.patchAnnouncementContent({ message: text, emoji });
  }

  patchAnnouncementContent(patch: Partial<ThemeBuilderConfig['sections']['announcementBar']['content']>): void {
    const next = structuredClone(this.config());
    next.sections.announcementBar.content = { ...next.sections.announcementBar.content, ...patch };
    this.configChange.emit(next);
  }

  patchAnnouncementLinkType(type: string): void {
    const next = structuredClone(this.config());
    next.sections.announcementBar.content.linkUrl = {
      ...next.sections.announcementBar.content.linkUrl,
      type: type as LinkTargetType,
    };
    this.configChange.emit(next);
  }

  patchAnnouncementLinkValue(value: string): void {
    const next = structuredClone(this.config());
    next.sections.announcementBar.content.linkUrl = {
      ...next.sections.announcementBar.content.linkUrl,
      value,
    };
    this.configChange.emit(next);
  }

  patchAnnouncementStyle(patch: Partial<ThemeBuilderConfig['sections']['announcementBar']['style']>): void {
    const next = structuredClone(this.config());
    next.sections.announcementBar.style = { ...next.sections.announcementBar.style, ...patch };
    this.configChange.emit(next);
  }

  patchAnnouncementAdvanced(patch: Partial<ThemeBuilderConfig['sections']['announcementBar']['advanced']>): void {
    const next = structuredClone(this.config());
    next.sections.announcementBar.advanced = { ...next.sections.announcementBar.advanced, ...patch };
    this.configChange.emit(next);
  }

  addAnnouncementUtilityItem(): void {
    const next = structuredClone(this.config());
    const list = next.sections.announcementBar.content.utilityItems ?? [];
    list.push({
      id: `ab_u_${Date.now().toString(36)}`,
      icon: 'verified_user',
      text: 'Fast Express Shipping',
    });
    next.sections.announcementBar.content.utilityItems = list;
    this.configChange.emit(next);
  }

  patchAnnouncementUtilityItem(idx: number, patch: Partial<{ icon: string; text: string }>): void {
    const next = structuredClone(this.config());
    const list = next.sections.announcementBar.content.utilityItems ?? [];
    if (!list[idx]) return;
    list[idx] = { ...list[idx], ...patch };
    if (idx === 0 && patch.text !== undefined) {
      next.sections.announcementBar.content.message = patch.text;
    }
    next.sections.announcementBar.content.utilityItems = list;
    this.configChange.emit(next);
  }

  removeAnnouncementUtilityItem(idx: number): void {
    const next = structuredClone(this.config());
    const list = next.sections.announcementBar.content.utilityItems ?? [];
    list.splice(idx, 1);
    next.sections.announcementBar.content.utilityItems = list;
    this.configChange.emit(next);
  }

  addAnnouncementRightLink(): void {
    const next = structuredClone(this.config());
    const list = next.sections.announcementBar.content.rightLinks ?? [];
    list.push({
      id: `ab_r_${Date.now().toString(36)}`,
      icon: 'local_offer',
      label: 'Special Offers',
      target: '#best-deal',
    });
    next.sections.announcementBar.content.rightLinks = list;
    this.configChange.emit(next);
  }

  patchAnnouncementRightLink(idx: number, patch: Partial<{ icon: string; label: string; target: string }>): void {
    const next = structuredClone(this.config());
    const list = next.sections.announcementBar.content.rightLinks ?? [];
    if (!list[idx]) return;
    list[idx] = { ...list[idx], ...patch };
    next.sections.announcementBar.content.rightLinks = list;
    this.configChange.emit(next);
  }

  removeAnnouncementRightLink(idx: number): void {
    const next = structuredClone(this.config());
    const list = next.sections.announcementBar.content.rightLinks ?? [];
    list.splice(idx, 1);
    next.sections.announcementBar.content.rightLinks = list;
    this.configChange.emit(next);
  }

  // --- Header ---
  patchHeader(patch: Partial<ThemeBuilderConfig['sections']['header']>): void {
    const next = structuredClone(this.config());
    next.sections.header = { ...next.sections.header, ...patch };
    this.configChange.emit(next);
  }

  addHeaderNavLink(): void {
    const next = structuredClone(this.config());
    const target: LinkTarget = { type: 'page', value: 'catalog' };
    next.sections.header.navLinks.push({ label: 'New Link', target });
    this.configChange.emit(next);
  }

  updateHeaderNavLink(idx: number, label: string): void {
    const next = structuredClone(this.config());
    if (next.sections.header.navLinks[idx]) {
      next.sections.header.navLinks[idx].label = label;
      this.configChange.emit(next);
    }
  }

  removeHeaderNavLink(idx: number): void {
    const next = structuredClone(this.config());
    next.sections.header.navLinks.splice(idx, 1);
    this.configChange.emit(next);
  }

  // --- Hero ---
  patchHeroContent(patch: Partial<ThemeBuilderConfig['sections']['hero']['content']>): void {
    const next = structuredClone(this.config());
    next.sections.hero.content = { ...next.sections.hero.content, ...patch };
    this.configChange.emit(next);
  }

  patchSideBanner(idx: number, patch: Partial<ThemeBuilderConfig['sections']['hero']['content']['sideBanners'][number]>): void {
    const next = structuredClone(this.config());
    const cur = next.sections.hero.content.sideBanners[idx];
    if (!cur) return;
    next.sections.hero.content.sideBanners[idx] = { ...cur, ...patch };
    this.configChange.emit(next);
  }

  patchHeroStyle(patch: Partial<ThemeBuilderConfig['sections']['hero']['style']>): void {
    const next = structuredClone(this.config());
    next.sections.hero.style = { ...next.sections.hero.style, ...patch };
    this.configChange.emit(next);
  }

  patchHeroAdvanced(patch: Partial<ThemeBuilderConfig['sections']['hero']['advanced']>): void {
    const next = structuredClone(this.config());
    next.sections.hero.advanced = { ...next.sections.hero.advanced, ...patch };
    this.configChange.emit(next);
  }

  // --- News Ticker ---
  updateTickerMsg(idx: number, value: string): void {
    const next = structuredClone(this.config());
    next.sections.newsTicker.content.messages[idx] = value;
    this.configChange.emit(next);
  }

  moveTickerMsg(idx: number, dir: -1 | 1): void {
    const next = structuredClone(this.config());
    const arr = next.sections.newsTicker.content.messages;
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    const temp = arr[idx];
    arr[idx] = arr[target];
    arr[target] = temp;
    this.configChange.emit(next);
  }

  removeTickerMsg(idx: number): void {
    const next = structuredClone(this.config());
    next.sections.newsTicker.content.messages.splice(idx, 1);
    this.configChange.emit(next);
  }

  addNewTickerMsg(): void {
    const val = this.newTickerInput().trim();
    if (!val) return;
    const next = structuredClone(this.config());
    next.sections.newsTicker.content.messages.push(val);
    this.newTickerInput.set('');
    this.configChange.emit(next);
  }

  addSuggestedTickerMsg(): void {
    const next = structuredClone(this.config());
    const existing = new Set(next.sections.newsTicker.content.messages);
    const pick =
      SUGGESTED_TICKER_MESSAGES.find((m) => !existing.has(m)) ??
      SUGGESTED_TICKER_MESSAGES[next.sections.newsTicker.content.messages.length % SUGGESTED_TICKER_MESSAGES.length];
    next.sections.newsTicker.content.messages.push(pick);
    this.configChange.emit(next);
  }

  patchTickerStyle(patch: Partial<ThemeBuilderConfig['sections']['newsTicker']['style']>): void {
    const next = structuredClone(this.config());
    next.sections.newsTicker.style = { ...next.sections.newsTicker.style, ...patch };
    this.configChange.emit(next);
  }

  patchTickerAdvanced(patch: Partial<ThemeBuilderConfig['sections']['newsTicker']['advanced']>): void {
    const next = structuredClone(this.config());
    next.sections.newsTicker.advanced = { ...next.sections.newsTicker.advanced, ...patch };
    this.configChange.emit(next);
  }

  // --- Category & Product Pickers ---
  toggleCategoryId(section: 'categories' | 'shopByCategory', id: string): void {
    const next = structuredClone(this.config());
    const list = next.sections[section].categoryIds;
    const idx = list.indexOf(id);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(id);
    this.configChange.emit(next);
  }

  toggleProductId(section: 'featuredProducts' | 'newArrivals' | 'sale', id: string): void {
    const next = structuredClone(this.config());
    const list = next.sections[section].productIds;
    const idx = list.indexOf(id);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(id);
    this.configChange.emit(next);
  }

  // --- Section Headings ---
  patchHeading(
    key: 'categories' | 'featured' | 'bestDeal' | 'newArrivals' | 'justForYou',
    patch: Partial<{ heading: string; subtitle: string; linkLabel: string }>,
  ): void {
    const next = structuredClone(this.config());
    next.sections.sectionHeadings[key] = { ...next.sections.sectionHeadings[key], ...patch };
    this.configChange.emit(next);
  }

  // --- Flash Sale ---
  patchFlashSale(patch: Partial<ThemeBuilderConfig['sections']['flashSale']>): void {
    const next = structuredClone(this.config());
    next.sections.flashSale = { ...next.sections.flashSale, ...patch };
    this.configChange.emit(next);
  }

  toDateTimeLocal(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  fromDateTimeLocal(val: string): string {
    if (!val) return new Date(Date.now() + 72 * 3600_000).toISOString();
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }

  // --- Deal of the Day ---
  patchDealOfDay(patch: Partial<ThemeBuilderConfig['sections']['dealOfTheDay']>): void {
    const next = structuredClone(this.config());
    next.sections.dealOfTheDay = { ...next.sections.dealOfTheDay, ...patch };
    this.configChange.emit(next);
  }

  // --- Trust Badges ---
  patchTrustBadge(idx: number, patch: Partial<{ icon: string; title: string; subtitle: string }>): void {
    const next = structuredClone(this.config());
    const cur = next.sections.trustBadges.badges[idx];
    if (!cur) return;
    next.sections.trustBadges.badges[idx] = { ...cur, ...patch };
    this.configChange.emit(next);
  }

  addTrustBadge(): void {
    const next = structuredClone(this.config());
    next.sections.trustBadges.badges.push({
      id: `tb_${Date.now().toString(36)}`,
      icon: 'verified_user',
      title: 'Quality Checked',
      subtitle: 'Verified before dispatch',
    });
    this.configChange.emit(next);
  }

  removeTrustBadge(idx: number): void {
    const next = structuredClone(this.config());
    next.sections.trustBadges.badges.splice(idx, 1);
    this.configChange.emit(next);
  }

  // --- Promo Banner ---
  patchPromoBanner(patch: Partial<ThemeBuilderConfig['sections']['promoBanner']>): void {
    const next = structuredClone(this.config());
    next.sections.promoBanner = { ...next.sections.promoBanner, ...patch };
    this.configChange.emit(next);
  }

  patchPromoHighlight(idx: number, patch: Partial<{ title: string; subtitle: string }>): void {
    const next = structuredClone(this.config());
    const cur = next.sections.promoBanner.highlights[idx];
    if (!cur) return;
    next.sections.promoBanner.highlights[idx] = { ...cur, ...patch };
    this.configChange.emit(next);
  }

  // --- Footer ---
  applyFooterStylePreset(preset: {
    bgColor: string;
    darkBgColor: string;
    textColor: string;
    headingColor: string;
  }): void {
    this.patchFooter({
      bgColor: preset.bgColor,
      darkBgColor: preset.darkBgColor,
      textColor: preset.textColor,
      headingColor: preset.headingColor,
    });
  }

  patchFooter(patch: Partial<ThemeBuilderConfig['sections']['footer']>): void {
    const next = structuredClone(this.config());
    next.sections.footer = { ...next.sections.footer, ...patch };
    this.configChange.emit(next);
  }

  patchFooterColTitle(idx: number, title: string): void {
    const next = structuredClone(this.config());
    const col: FooterColumnConfig | undefined = next.sections.footer.columns[idx];
    if (!col) return;
    col.title = title;
    this.configChange.emit(next);
  }

  toggleFooterPaymentMethod(id: string): void {
    const next = structuredClone(this.config());
    const arr = next.sections.footer.paymentMethods;
    const idx = arr.indexOf(id);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(id);
    this.configChange.emit(next);
  }

  // --- Theme Settings ---
  patchSocialWidget(patch: Partial<ThemeBuilderConfig['themeSettings']['socialWidget']>): void {
    const next = structuredClone(this.config());
    next.themeSettings.socialWidget = { ...next.themeSettings.socialWidget, ...patch };
    this.configChange.emit(next);
  }

  applyColorPreset(preset: ThemeColorPreset): void {
    const next = structuredClone(this.config());
    next.themeSettings.colours = {
      preset: preset.id,
      primary: preset.primary,
      secondary: preset.secondary,
      accent: preset.accent,
      background: preset.background,
      foreground: preset.foreground,
    };
    next.sections.footer.bgColor = preset.footerTintLight;
    next.sections.footer.darkBgColor = preset.footerTintDark;
    this.configChange.emit(next);
  }

  patchColoursField(
    key: 'primary' | 'secondary' | 'accent' | 'background' | 'foreground',
    value: string,
  ): void {
    const trimmed = value.trim();
    if (!trimmed.startsWith('#') || (trimmed.length !== 7 && trimmed.length !== 4)) return;
    const next = structuredClone(this.config());
    next.themeSettings.colours = {
      ...next.themeSettings.colours,
      preset: 'custom',
      [key]: trimmed,
    };
    if (key === 'primary') {
      // Clear pinned footer overrides so deriveFooterSurface auto-tints to the new Primary color!
      next.sections.footer.bgColor = '';
      next.sections.footer.darkBgColor = '';
    }
    this.configChange.emit(next);
  }

  patchLayout(mode: 'contained' | 'full_width'): void {
    const next = structuredClone(this.config());
    next.themeSettings.layout.mode = mode;
    this.configChange.emit(next);
  }

  patchStoreSettings(patch: Partial<ThemeBuilderConfig['themeSettings']['storeSettings']>): void {
    const next = structuredClone(this.config());
    next.themeSettings.storeSettings = { ...next.themeSettings.storeSettings, ...patch };
    this.configChange.emit(next);
  }

  // --- Canvas-compressed local image uploader (Firestore-safe < 150KB) ---
  onUploadImage(ev: Event, target: 'header_logo' | 'hero_bg' | 'hero_mobile_bg'): void {
    const file = (ev.target as HTMLInputElement)?.files?.[0];
    if (!file) return;
    const maxW = target === 'header_logo' ? 420 : target === 'hero_mobile_bg' ? 780 : 1280;
    const asPng = target === 'header_logo' && file.type === 'image/png';
    this.compressImage(file, maxW, asPng, (dataUrl) => {
      if (target === 'header_logo') {
        this.patchHeader({ logoUrl: dataUrl });
      } else if (target === 'hero_mobile_bg') {
        this.patchHeroContent({ mobileBgImage: dataUrl });
      } else {
        this.patchHeroContent({ bgImage: dataUrl });
      }
    });
  }

  onUploadSideBanner(ev: Event, idx: number): void {
    const file = (ev.target as HTMLInputElement)?.files?.[0];
    if (!file) return;
    this.compressImage(file, 900, false, (dataUrl) => {
      this.patchSideBanner(idx, { imageUrl: dataUrl });
    });
  }

  private compressImage(
    file: File,
    maxWidth: number,
    preservePng: boolean,
    done: (dataUrl: string) => void,
  ): void {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          done(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const out = preservePng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.74);
        done(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }
}
