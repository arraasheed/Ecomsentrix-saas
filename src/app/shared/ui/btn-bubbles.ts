import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ButtonEffectStyle } from '../../core/models/saas.models';

@Component({
  selector: 'app-btn-bubbles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'points_wrapper',
    'aria-hidden': 'true',
    '[attr.data-local-effect]': 'effect()',
  },
  template: `
    <span class="point"></span>
    <span class="point"></span>
    <span class="point"></span>
    <span class="point"></span>
    <span class="point"></span>
    <span class="point"></span>
    <span class="point"></span>
  `,
})
export class BtnBubbles {
  readonly effect = input<ButtonEffectStyle | 'OFF' | null>(null);
}
