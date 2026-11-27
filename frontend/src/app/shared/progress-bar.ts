import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Slim linear progress indicator (0–100). */
@Component({
  selector: 'app-progress-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div
    class="track"
    role="progressbar"
    aria-valuemin="0"
    aria-valuemax="100"
    [attr.aria-valuenow]="rounded()"
    [attr.aria-label]="label()"
  >
    <div class="fill" [class.done]="rounded() >= 100" [style.width.%]="clamped()"></div>
  </div>`,
  styles: `
    .track {
      height: var(--bar-height, 6px);
      border-radius: 999px;
      background: var(--bar-track, var(--c-surface-2));
      overflow: hidden;
    }
    .fill {
      height: 100%;
      border-radius: inherit;
      background: var(--c-primary);
      transition: width 0.4s ease;
    }
    .fill.done {
      background: var(--c-success);
    }
  `,
})
export class ProgressBar {
  readonly value = input(0);
  readonly label = input('Progress');

  protected readonly clamped = computed(() => Math.min(100, Math.max(0, this.value())));
  protected readonly rounded = computed(() => Math.round(this.clamped()));
}
