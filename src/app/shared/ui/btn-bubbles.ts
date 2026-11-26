import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-btn-bubbles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'points_wrapper',
    'aria-hidden': 'true',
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
export class BtnBubbles {}
