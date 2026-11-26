import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pointer-events-none fixed right-4 bottom-20 z-50 flex w-full max-w-sm flex-col gap-2 md:bottom-4">
      @for (item of toast.messages(); track item.id) {
        <div
          class="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border bg-white p-3.5 shadow-lg transition-all"
          [class]="
            item.tone === 'success'
              ? 'border-emerald-200 text-zinc-950'
              : item.tone === 'danger'
                ? 'border-red-200 text-zinc-950'
                : item.tone === 'warning'
                  ? 'border-amber-200 text-zinc-950'
                  : 'border-zinc-200 text-zinc-950'
          "
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <mat-icon
              class="!text-[18px] !w-[18px] !h-[18px] mt-0.5 shrink-0"
              [class]="
                item.tone === 'success'
                  ? 'text-emerald-600'
                  : item.tone === 'danger'
                    ? 'text-red-600'
                    : item.tone === 'warning'
                      ? 'text-amber-600'
                      : 'text-zinc-600'
              "
            >
              {{
                item.tone === 'success'
                  ? 'check_circle'
                  : item.tone === 'danger'
                    ? 'error'
                    : item.tone === 'warning'
                      ? 'warning'
                      : 'info'
              }}
            </mat-icon>
            <div class="min-w-0">
              <p class="text-xs font-semibold text-zinc-950">{{ item.title }}</p>
              @if (item.description) {
                <p class="mt-0.5 text-xs text-zinc-600 break-words">{{ item.description }}</p>
              }
            </div>
          </div>
          <button
            type="button"
            (click)="toast.dismiss(item.id)"
            class="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 shrink-0"
            aria-label="Dismiss notification"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">close</mat-icon>
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainer {
  readonly toast = inject(ToastService);
}
