import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type DxBadgeVariant =
  | 'default'
  | 'secondary'
  | 'success'
  | 'destructive'
  | 'warning'
  | 'info'
  | 'outline';

const VARIANT_CLASSES: Record<DxBadgeVariant, string> = {
  default: 'bg-primary/10 text-primary',
  secondary: 'bg-gray-100 text-gray-800',
  success: 'bg-emerald-500/12 text-emerald-700',
  destructive: 'bg-red-500/12 text-red-700',
  warning: 'bg-amber-500/12 text-amber-700',
  info: 'bg-blue-500/12 text-blue-700',
  outline: 'border border-border text-foreground bg-white',
};

@Component({
  selector: 'app-dx-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="badgeClass()">
      <ng-content />
    </span>
  `,
})
export class DxBadge {
  readonly variant = input<DxBadgeVariant>('default');
  readonly badgeClass = computed(
    () =>
      `inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${VARIANT_CLASSES[this.variant()]}`,
  );
}
