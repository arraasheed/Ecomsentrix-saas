import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-offline-banner',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!isOnline()) {
      <div
        role="status"
        class="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-md md:bottom-4"
      >
        <mat-icon class="!text-[16px] !w-4 !h-4 text-amber-600">cloud_off</mat-icon>
        <span>Offline Mode — Cached shell active</span>
      </div>
    }
  `,
})
export class OfflineBanner implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly isOnline = signal(true);

  private readonly setOnline = (): void => this.isOnline.set(true);
  private readonly setOffline = (): void => this.isOnline.set(false);

  ngOnInit(): void {
    if (!this.isBrowser) return;
    const win = this.doc.defaultView;
    if (!win) return;
    this.isOnline.set(win.navigator.onLine);
    win.addEventListener('online', this.setOnline);
    win.addEventListener('offline', this.setOffline);
  }

  ngOnDestroy(): void {
    if (!this.isBrowser) return;
    const win = this.doc.defaultView;
    if (!win) return;
    win.removeEventListener('online', this.setOnline);
    win.removeEventListener('offline', this.setOffline);
  }
}
