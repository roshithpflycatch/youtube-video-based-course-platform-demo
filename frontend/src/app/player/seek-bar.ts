import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ClockPipe, formatClock } from '../core/format-time';

/**
 * Custom progress bar: played + buffered fill, hover time preview, drag-to-seek
 * (mouse, touch, pen via pointer events) and slider semantics for assistive tech.
 * Keyboard stepping is handled by the player's shortcut layer (←/→, Home/End, 0–9).
 */
@Component({
  selector: 'app-seek-bar',
  imports: [ClockPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #track
      class="seek"
      role="slider"
      tabindex="0"
      aria-label="Seek"
      [attr.aria-valuemin]="0"
      [attr.aria-valuemax]="duration()"
      [attr.aria-valuenow]="shownTime()"
      [attr.aria-valuetext]="valueText()"
      [attr.aria-disabled]="disabled()"
      [class.dragging]="dragging()"
      [class.disabled]="disabled()"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerCancel($event)"
      (pointerleave)="hoverRatio.set(null)"
    >
      <div class="rail">
        <div class="buffered" [style.width.%]="bufferedPercent()"></div>
        <div class="played" [style.width.%]="playedPercent()"></div>
      </div>
      <div class="thumb" [style.left.%]="playedPercent()"></div>

      @if (hoverRatio() !== null && !disabled()) {
        <div class="tip" [style.left.%]="(hoverRatio() ?? 0) * 100">
          {{ (hoverRatio() ?? 0) * duration() | clock }}
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .seek {
      position: relative;
      height: 22px;
      display: flex;
      align-items: center;
      cursor: pointer;
      touch-action: none;
      border-radius: 6px;
    }
    .seek.disabled {
      cursor: default;
      opacity: 0.6;
    }
    .seek:focus-visible {
      outline: 2px solid var(--c-primary);
      outline-offset: 2px;
    }
    .rail {
      position: relative;
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: var(--player-track);
      overflow: hidden;
      transition: height 0.12s;
    }
    .seek:hover .rail,
    .seek.dragging .rail,
    .seek:focus-visible .rail {
      height: 6px;
    }
    .buffered,
    .played {
      position: absolute;
      inset: 0 auto 0 0;
      border-radius: inherit;
    }
    .buffered {
      background: rgb(255 255 255 / 32%);
    }
    .played {
      background: var(--c-primary);
    }
    .thumb {
      position: absolute;
      top: 50%;
      width: 14px;
      height: 14px;
      margin: -7px 0 0 -7px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--c-primary) 60%, transparent);
      transform: scale(0);
      transition: transform 0.12s;
      pointer-events: none;
    }
    .seek:hover .thumb,
    .seek.dragging .thumb,
    .seek:focus-visible .thumb {
      transform: scale(1);
    }
    .tip {
      position: absolute;
      bottom: 26px;
      padding: 3px 8px;
      border-radius: 6px;
      background: #000;
      color: #fff;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      transform: translateX(-50%);
      pointer-events: none;
      white-space: nowrap;
    }
  `,
})
export class SeekBar {
  /** Current position in seconds. */
  readonly current = input(0);
  readonly duration = input(0);
  /** Fraction (0–1) of the video that is buffered. */
  readonly buffered = input(0);
  readonly disabled = input(false);

  /** Emitted when the learner commits a position (click / drag release). */
  readonly seek = output<number>();
  /** Live preview while dragging; `null` when the drag ends. */
  readonly scrub = output<number | null>();

  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');

  protected readonly dragging = signal(false);
  private readonly dragRatio = signal(0);
  protected readonly hoverRatio = signal<number | null>(null);

  protected readonly shownTime = computed(() =>
    this.dragging() ? this.dragRatio() * this.duration() : this.current(),
  );
  protected readonly playedPercent = computed(() => {
    const d = this.duration();
    return d > 0 ? Math.min(100, Math.max(0, (this.shownTime() / d) * 100)) : 0;
  });
  protected readonly bufferedPercent = computed(() => Math.min(100, Math.max(0, this.buffered() * 100)));
  protected readonly valueText = computed(
    () => `${formatClock(this.shownTime())} of ${formatClock(this.duration())}`,
  );

  protected onPointerDown(event: PointerEvent): void {
    if (this.disabled() || this.duration() <= 0 || event.button > 0) {
      return;
    }
    this.track().nativeElement.setPointerCapture?.(event.pointerId);
    this.dragging.set(true);
    this.updateDrag(event);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.disabled()) {
      return;
    }
    const ratio = this.ratioAt(event);
    this.hoverRatio.set(ratio);
    if (this.dragging()) {
      this.updateDrag(event);
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    if (!this.dragging()) {
      return;
    }
    this.updateDrag(event);
    const target = this.dragRatio() * this.duration();
    this.dragging.set(false);
    this.scrub.emit(null);
    this.seek.emit(target);
  }

  protected onPointerCancel(event: PointerEvent): void {
    void event;
    if (this.dragging()) {
      this.dragging.set(false);
      this.scrub.emit(null);
    }
  }

  private updateDrag(event: PointerEvent): void {
    const ratio = this.ratioAt(event);
    this.dragRatio.set(ratio);
    this.hoverRatio.set(ratio);
    this.scrub.emit(ratio * this.duration());
  }

  private ratioAt(event: PointerEvent): number {
    const rect = this.track().nativeElement.getBoundingClientRect();
    if (rect.width === 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  }
}
