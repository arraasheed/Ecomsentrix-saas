import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { DeviceVisibility } from '../../../core/models/theme-builder.models';

export type CanvasSectionQuickAction = 'move_up' | 'move_down' | 'hide';

@Component({
  selector: 'app-sentrix-canvas-section-bar',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="toolbar"
      [attr.aria-label]="label() + ' quick actions'"
      class="absolute z-30 flex items-center gap-0.5 rounded-lg bg-[#F37700] p-0.5 pl-2 text-[10px] font-bold text-white shadow-md select-none"
      [class]="offsetTop() ? '-top-3 left-0' : 'top-1.5 left-1.5'"
    >
      <mat-icon class="!text-[12px] !w-3 !h-3 mr-0.5">edit</mat-icon>
      <span class="pr-1 whitespace-nowrap">{{ label() }}</span>

      @if (deviceScope() === 'desktop_only') {
        <span class="mr-0.5 inline-flex items-center gap-0.5 rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-extrabold tracking-tight">
          <mat-icon class="!text-[11px] !w-2.5 !h-2.5">desktop_windows</mat-icon>
          <span>Desktop</span>
        </span>
      } @else if (deviceScope() === 'mobile_only') {
        <span class="mr-0.5 inline-flex items-center gap-0.5 rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-extrabold tracking-tight">
          <mat-icon class="!text-[11px] !w-2.5 !h-2.5">smartphone</mat-icon>
          <span>Mobile</span>
        </span>
      }

      @if (reorderable()) {
        <button
          type="button"
          (click)="onAction($event, 'move_up')"
          title="Move section up"
          aria-label="Move section up"
          class="flex h-5 w-5 items-center justify-center rounded bg-white/15 hover:bg-white/30 transition-colors"
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">keyboard_arrow_up</mat-icon>
        </button>
        <button
          type="button"
          (click)="onAction($event, 'move_down')"
          title="Move section down"
          aria-label="Move section down"
          class="flex h-5 w-5 items-center justify-center rounded bg-white/15 hover:bg-white/30 transition-colors"
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5">keyboard_arrow_down</mat-icon>
        </button>
      }

      @if (canHide()) {
        <button
          type="button"
          (click)="onAction($event, 'hide')"
          title="Hide section"
          aria-label="Hide section"
          class="flex h-5 w-5 items-center justify-center rounded bg-white/15 hover:bg-black/25 transition-colors"
        >
          <mat-icon class="!text-[13px] !w-3.5 !h-3.5">visibility_off</mat-icon>
        </button>
      }
    </div>
  `,
})
export class SentrixCanvasSectionBar {
  readonly label = input.required<string>();
  readonly reorderable = input<boolean>(false);
  readonly canHide = input<boolean>(true);
  readonly offsetTop = input<boolean>(false);
  readonly deviceScope = input<DeviceVisibility>('both');

  readonly action = output<CanvasSectionQuickAction>();

  onAction(event: Event, kind: CanvasSectionQuickAction): void {
    event.stopPropagation();
    this.action.emit(kind);
  }
}
