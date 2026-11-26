import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

export type DxGradientVariant =
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'purple'
  | 'pink'
  | 'ocean'
  | 'sunset'
  | 'slate';

@Component({
  selector: 'app-dx-gradient-card',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (route()) {
      <a [routerLink]="route()" [class]="cardClass()">
        <div class="pointer-events-none absolute -right-3 -top-3 h-20 w-20 rounded-full bg-white/10"></div>
        <div class="pointer-events-none absolute -bottom-4 -right-4 h-24 w-24 rounded-full bg-white/5"></div>

        <div class="relative flex flex-col justify-between h-full">
          <div class="flex items-start justify-between gap-2">
            <p class="text-xs font-medium text-white/85 leading-snug">{{ title() }}</p>
            @if (icon()) {
              <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white transition-transform duration-200 group-hover:scale-105">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ icon() }}</mat-icon>
              </div>
            }
          </div>

          <p class="mt-2 font-mono text-xl sm:text-2xl font-bold tracking-tight text-white tabular-nums truncate">
            {{ value() }}
          </p>

          @if (subtitle()) {
            <p class="mt-1.5 text-[11px] font-medium text-white/80 tabular-nums truncate">
              {{ subtitle() }}
            </p>
          }
        </div>
      </a>
    } @else {
      <div [class]="cardClass()">
        <div class="pointer-events-none absolute -right-3 -top-3 h-20 w-20 rounded-full bg-white/10"></div>
        <div class="pointer-events-none absolute -bottom-4 -right-4 h-24 w-24 rounded-full bg-white/5"></div>

        <div class="relative flex flex-col justify-between h-full">
          <div class="flex items-start justify-between gap-2">
            <p class="text-xs font-medium text-white/85 leading-snug">{{ title() }}</p>
            @if (icon()) {
              <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ icon() }}</mat-icon>
              </div>
            }
          </div>

          <p class="mt-2 font-mono text-xl sm:text-2xl font-bold tracking-tight text-white tabular-nums truncate">
            {{ value() }}
          </p>

          @if (subtitle()) {
            <p class="mt-1.5 text-[11px] font-medium text-white/80 tabular-nums truncate">
              {{ subtitle() }}
            </p>
          }
        </div>
      </div>
    }
  `,
})
export class DxGradientCard {
  readonly title = input.required<string>();
  readonly value = input.required<string | number>();
  readonly subtitle = input<string>('');
  readonly icon = input<string>('');
  readonly variant = input<DxGradientVariant>('primary');
  readonly route = input<string>('');

  readonly cardClass = computed(
    () =>
      `gradient-${this.variant()} group relative block overflow-hidden rounded-xl p-4 sm:p-5 text-white shadow-sm transition-transform duration-200 hover:-translate-y-0.5`,
  );
}
