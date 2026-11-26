import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { PlatformTutorial, TutorialCategory } from '../../../core/models/saas.models';
import { AdminI18nService } from '../../../core/services/admin-i18n.service';
import { SaasStoreService } from '../../../core/services/saas-store.service';

@Component({
  selector: 'app-admin-learning-page',
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 text-xs">
      <!-- Page Header + Mode Switch -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-zinc-950">
            {{
              mode() === 'tutorials'
                ? i18n.bi('Merchant Video Tutorials & Onboarding', 'মার্চেন্ট ভিডিও টিউটোরিয়াল ও গাইড')
                : i18n.bi('Platform Release Notes & Changelog', 'প্ল্যাটফর্ম আপডেট ও রিলিজ চেঞ্জলগ')
            }}
          </h1>
          <p class="mt-0.5 text-xs text-zinc-500">
            {{
              mode() === 'tutorials'
                ? i18n.bi('Short Bengali & English walkthroughs for Fraud Shield, Meta Pixel Isolate, Courier Booking & Accounts ERP.', 'ফ্রড শিল্ড, Meta পিক্সেল আইসোলেট, কুরিয়ার ও Accounts ERP শেখার সহজ ভিডিও গাইড।')
                : i18n.bi('Transparent version history of Ecomsentrix Store Admin modules and security upgrades.', 'ইকোসেন্ট্রিক্স স্টোর অ্যাডমিন প্যানেলের প্রতিটি ভার্সনের নতুন ফিচার ও নিরাপত্তা আপডেটের তালিকা।')
            }}
          </p>
        </div>

        <div class="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1">
          <a
            routerLink="/admin/tutorials"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="mode() === 'tutorials' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Video Tutorials', 'ভিডিও টিউটোরিয়াল') }} ({{ saas.tutorials().length }})
          </a>
          <a
            routerLink="/admin/changelog"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            [class]="mode() === 'changelog' ? 'bg-white text-zinc-950 shadow-xs font-semibold' : 'text-zinc-600 hover:text-zinc-950'"
          >
            {{ i18n.bi('Release Changelog', 'রিলিজ চেঞ্জলগ') }} ({{ saas.changelogs().length }})
          </a>
        </div>
      </div>

      <!-- VIDEO TUTORIALS LIBRARY -->
      @if (mode() === 'tutorials') {
        <div class="flex flex-wrap items-center gap-1.5">
          @for (cat of categories; track cat.key) {
            <button
              type="button"
              (click)="selectedCategory.set(cat.key)"
              class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
              [class]="selectedCategory() === cat.key ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'"
            >
              {{ i18n.bi(cat.en, cat.bn) }}
            </button>
          }
        </div>

        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (tut of filteredTutorials(); track tut.id) {
            <article class="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col justify-between gap-4">
              <div class="space-y-2.5">
                <div class="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                  <span>{{ tut.category }}</span>
                  <span class="tabular-nums">{{ tut.durationLabel }}</span>
                </div>
                <h2 class="text-sm font-bold text-zinc-950 leading-snug">
                  {{ i18n.lang() === 'BN' && tut.titleBn ? tut.titleBn : tut.title }}
                </h2>
                <p class="text-xs text-zinc-600 leading-relaxed">
                  {{ i18n.lang() === 'BN' && tut.summaryBn ? tut.summaryBn : tut.summary }}
                </p>
              </div>

              <button
                type="button"
                (click)="activeVideo.set(tut)"
                class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-4 py-2 font-semibold text-white hover:bg-zinc-800"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4">play_circle</mat-icon>
                <span>{{ i18n.bi('Watch Tutorial', 'ভিডিও দেখুন') }}</span>
              </button>
            </article>
          }
        </div>
      } @else {
        <!-- RELEASE CHANGELOG TIMELINE -->
        <div class="space-y-4">
          @for (chg of saas.changelogs(); track chg.id) {
            <article class="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                <div class="flex items-center gap-2.5">
                  <span class="rounded-md bg-zinc-950 px-2.5 py-1 font-mono text-xs font-bold text-white">{{ chg.version }}</span>
                  <span class="font-mono text-[11px] text-zinc-500">{{ chg.releaseDate }}</span>
                </div>
                <span class="font-mono text-[11px] font-semibold text-emerald-700">{{ chg.category }}</span>
              </div>

              <h2 class="text-base font-bold text-zinc-950">
                {{ i18n.lang() === 'BN' && chg.titleBn ? chg.titleBn : chg.title }}
              </h2>

              <ul class="space-y-1.5 text-zinc-700">
                @for (item of chg.highlights; track $index) {
                  <li class="flex items-start gap-2">
                    <mat-icon class="!text-[15px] !w-4 !h-4 text-emerald-600 shrink-0 mt-0.5">check_circle</mat-icon>
                    <span class="leading-relaxed">{{ item }}</span>
                  </li>
                }
              </ul>
            </article>
          }
        </div>
      }

      <!-- SAFE YOUTUBE EMBED MODAL -->
      @if (activeVideo(); as vid) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close tutorial modal"
            (click)="activeVideo.set(null)"
            class="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
          ></button>
          <div role="dialog" aria-modal="true" class="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
            <div class="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
              <div class="min-w-0">
                <p class="font-mono text-[10px] text-zinc-500">{{ vid.category }} · {{ vid.durationLabel }}</p>
                <h2 class="text-sm font-bold text-zinc-950 truncate">
                  {{ i18n.lang() === 'BN' && vid.titleBn ? vid.titleBn : vid.title }}
                </h2>
              </div>
              <button
                type="button"
                (click)="activeVideo.set(null)"
                class="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
                [attr.aria-label]="i18n.bi('Close', 'বন্ধ করুন')"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
              </button>
            </div>

            <div class="aspect-video w-full bg-black">
              @if (safeEmbedUrl(); as safeUrl) {
                <iframe
                  [src]="safeUrl"
                  title="Merchant video tutorial"
                  class="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowfullscreen
                ></iframe>
              } @else {
                <div class="h-full w-full flex items-center justify-center text-zinc-400">
                  {{ i18n.bi('Invalid YouTube URL', 'সঠিক YouTube লিংক পাওয়া যায়নি') }}
                </div>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminLearningPage {
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);

  readonly saas = inject(SaasStoreService);
  readonly i18n = inject(AdminI18nService);

  private readonly routeMode = toSignal(
    this.route.data.pipe(map((d) => (d['mode'] as 'tutorials' | 'changelog') || 'tutorials')),
    { initialValue: 'tutorials' as 'tutorials' | 'changelog' },
  );

  readonly mode = computed(() => this.routeMode());
  readonly selectedCategory = signal<'ALL' | TutorialCategory>('ALL');
  readonly activeVideo = signal<PlatformTutorial | null>(null);

  readonly categories: { key: 'ALL' | TutorialCategory; en: string; bn: string }[] = [
    { key: 'ALL', en: 'All Guides', bn: 'সব গাইড' },
    { key: 'GETTING_STARTED', en: 'Getting Started', bn: 'শুরুর গাইড' },
    { key: 'ORDERS_COURIER', en: 'Orders & Fraud Shield', bn: 'অর্ডার ও ফ্রড শিল্ড' },
    { key: 'MARKETING_PIXEL', en: 'Meta Pixel & Ads', bn: 'পিক্সেল ও মার্কেটিং' },
    { key: 'ACCOUNTS_ERP', en: 'Accounts & ERP', bn: 'অ্যাকাউন্টস ও স্টক' },
    { key: 'THEME_BUILDER', en: 'Theme & Funnels', bn: 'থিম ও ল্যান্ডিং পেজ' },
  ];

  readonly filteredTutorials = computed(() => {
    const cat = this.selectedCategory();
    const list = this.saas.tutorials();
    return cat === 'ALL' ? list : list.filter((t) => t.category === cat);
  });

  readonly safeEmbedUrl = computed<SafeResourceUrl | null>(() => {
    const raw = this.activeVideo()?.youtubeUrl?.trim();
    if (!raw) return null;
    const match = raw.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
    if (!match) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube.com/embed/${match[1]}`);
  });
}
