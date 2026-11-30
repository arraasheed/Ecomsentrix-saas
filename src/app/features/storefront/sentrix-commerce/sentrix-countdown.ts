import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

@Component({
  selector: 'app-sentrix-countdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'mobile_banner') {
      <div class="flex items-center gap-1.5 shrink-0 tabular-nums">
        <div class="rounded-lg bg-white px-2 py-1.5 text-center min-w-[40px] shadow-xs">
          <span class="block text-xs font-extrabold leading-none" [style.color]="primaryColor()">{{ parts().hours }}</span>
          <span class="block text-[8px] font-semibold text-slate-500 mt-0.5">{{ isBn() ? 'ঘণ্টা' : 'Hours' }}</span>
        </div>
        <div class="rounded-lg bg-white px-2 py-1.5 text-center min-w-[40px] shadow-xs">
          <span class="block text-xs font-extrabold leading-none" [style.color]="primaryColor()">{{ parts().minutes }}</span>
          <span class="block text-[8px] font-semibold text-slate-500 mt-0.5">{{ isBn() ? 'মিনিট' : 'Mins' }}</span>
        </div>
        <div class="rounded-lg bg-white px-2 py-1.5 text-center min-w-[40px] shadow-xs">
          <span class="block text-xs font-extrabold leading-none" [style.color]="primaryColor()">{{ parts().seconds }}</span>
          <span class="block text-[8px] font-semibold text-slate-500 mt-0.5">{{ isBn() ? 'সে.' : 'Secs' }}</span>
        </div>
      </div>
    } @else if (variant() === 'desktop_card') {
      <div class="flex items-center justify-between gap-1.5 tabular-nums">
        <span class="flex-1 rounded-lg bg-white py-1.5 text-center text-slate-900">
          <span class="block text-sm font-black leading-none" [style.color]="primaryColor()">{{ parts().hours }}</span>
          <span class="block text-[8.5px] font-semibold text-slate-500 mt-0.5">{{ isBn() ? 'ঘণ্টা' : 'Hours' }}</span>
        </span>
        <span class="font-bold text-white/75">:</span>
        <span class="flex-1 rounded-lg bg-white py-1.5 text-center text-slate-900">
          <span class="block text-sm font-black leading-none" [style.color]="primaryColor()">{{ parts().minutes }}</span>
          <span class="block text-[8.5px] font-semibold text-slate-500 mt-0.5">{{ isBn() ? 'মিনিট' : 'Mins' }}</span>
        </span>
        <span class="font-bold text-white/75">:</span>
        <span class="flex-1 rounded-lg bg-white/15 border border-white/25 py-1.5 text-center text-white">
          <span class="block text-sm font-black leading-none">{{ parts().seconds }}</span>
          <span class="block text-[8.5px] text-white/75 mt-0.5">{{ isBn() ? 'সে.' : 'Secs' }}</span>
        </span>
      </div>
    } @else {
      <div class="flex items-center justify-center gap-2.5 sm:gap-3 pt-2 tabular-nums">
        <div class="flex flex-col items-center justify-center rounded-xl bg-white px-4 py-2 min-w-[66px] text-slate-900 shadow-sm">
          <span class="text-xl font-black leading-none" [style.color]="primaryColor()">{{ parts().hours }}</span>
          <span class="mt-1 text-[10px] font-semibold text-slate-500">{{ isBn() ? 'ঘণ্টা' : 'Hours' }}</span>
        </div>
        <span class="text-xl font-black text-white/80">:</span>
        <div class="flex flex-col items-center justify-center rounded-xl bg-white px-4 py-2 min-w-[66px] text-slate-900 shadow-sm">
          <span class="text-xl font-black leading-none" [style.color]="primaryColor()">{{ parts().minutes }}</span>
          <span class="mt-1 text-[10px] font-semibold text-slate-500">{{ isBn() ? 'মিনিট' : 'Minutes' }}</span>
        </div>
        <span class="text-xl font-black text-white/80">:</span>
        <div class="flex flex-col items-center justify-center rounded-xl bg-white px-4 py-2 min-w-[66px] text-slate-900 shadow-sm">
          <span class="text-xl font-black leading-none" [style.color]="primaryColor()">{{ parts().seconds }}</span>
          <span class="mt-1 text-[10px] font-semibold text-slate-500">{{ isBn() ? 'সেকেন্ড' : 'Seconds' }}</span>
        </div>
      </div>
    }
  `,
})
export class SentrixCountdown implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);

  readonly endTime = input<string>('');
  readonly primaryColor = input<string>('#EE2B55');
  readonly isBn = input<boolean>(false);
  readonly variant = input<'desktop_banner' | 'desktop_card' | 'mobile_banner'>('desktop_banner');

  private readonly nowTick = signal<number>(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly parts = computed(() => {
    const endRaw = this.endTime();
    const endMs = endRaw ? Date.parse(endRaw) : Date.now() + 12 * 3600 * 1000;
    const diffSec = Math.max(0, Math.floor((endMs - this.nowTick()) / 1000));
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return { hours: pad(hrs), minutes: pad(mins), seconds: pad(secs) };
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.timer = setInterval(() => this.nowTick.set(Date.now()), 1000);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
