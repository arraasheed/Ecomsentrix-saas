import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

@Component({
  selector: 'app-pwa-install-button',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!isInstalled()) {
      @if (isInstallable()) {
        <button
          type="button"
          (click)="install()"
          class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-xs transition-colors hover:bg-zinc-100 whitespace-nowrap shrink-0"
        >
          <mat-icon class="!text-[16px] !w-4 !h-4">install_mobile</mat-icon>
          <span>Install App</span>
        </button>
      } @else if (isIOS()) {
        <button
          type="button"
          (click)="showIOSGuide.set(true)"
          class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 whitespace-nowrap shrink-0"
        >
          <mat-icon class="!text-[16px] !w-4 !h-4">ios_share</mat-icon>
          <span>Install PWA</span>
        </button>
      }
    }

    @if (showIOSGuide()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <button
          type="button"
          aria-label="Close install guide"
          (click)="showIOSGuide.set(false)"
          class="fixed inset-0 bg-black/50"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          class="relative z-10 w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
        >
          <div class="flex items-center justify-between">
            <h3 class="text-base font-semibold text-zinc-950">Install on iPhone / iPad</h3>
            <button
              type="button"
              (click)="showIOSGuide.set(false)"
              class="rounded-md p-1 text-zinc-500 hover:bg-zinc-100"
              aria-label="Close"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>
          <p class="mt-3 text-sm leading-relaxed text-zinc-600">
            1. Tap the <strong class="text-zinc-900">Share</strong> button in Safari.<br />
            2. Scroll down and select <strong class="text-zinc-900">Add to Home Screen</strong>.
          </p>
          <button
            type="button"
            (click)="showIOSGuide.set(false)"
            class="mt-5 w-full rounded-lg bg-zinc-900 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Got it
          </button>
        </div>
      </div>
    }
  `,
})
export class PwaInstallButton implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly isInstalled = signal(false);
  readonly isInstallable = signal(false);
  readonly isIOS = signal(false);
  readonly showIOSGuide = signal(false);

  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private readonly onBeforeInstall = (e: Event): void => {
    e.preventDefault();
    this.deferredPrompt = e as BeforeInstallPromptEvent;
    this.isInstallable.set(true);
  };
  private readonly onAppInstalled = (): void => {
    this.isInstalled.set(true);
    this.isInstallable.set(false);
    this.deferredPrompt = null;
  };

  ngOnInit(): void {
    if (!this.isBrowser) return;
    const win = this.doc.defaultView;
    if (!win) return;

    const standalone =
      win.matchMedia('(display-mode: standalone)').matches ||
      (win.navigator as unknown as { standalone?: boolean }).standalone === true;
    this.isInstalled.set(standalone);

    const ua = win.navigator.userAgent.toLowerCase();
    this.isIOS.set(/iphone|ipad|ipod/.test(ua));

    win.addEventListener('beforeinstallprompt', this.onBeforeInstall);
    win.addEventListener('appinstalled', this.onAppInstalled);
  }

  ngOnDestroy(): void {
    if (!this.isBrowser) return;
    const win = this.doc.defaultView;
    if (!win) return;
    win.removeEventListener('beforeinstallprompt', this.onBeforeInstall);
    win.removeEventListener('appinstalled', this.onAppInstalled);
  }

  async install(): Promise<void> {
    if (!this.deferredPrompt) return;
    await this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      this.isInstalled.set(true);
      this.isInstallable.set(false);
      this.deferredPrompt = null;
    }
  }
}
