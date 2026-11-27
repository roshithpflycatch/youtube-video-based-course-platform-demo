import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Icon } from '../shared/icon';

/** Playback-speed popover: a custom menu (radio semantics, arrow-key navigation, Esc to close). */
@Component({
  selector: 'app-speed-menu',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'onOutsidePointer($event)',
  },
  template: `
    <button
      #trigger
      type="button"
      class="trigger"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="'Playback speed, currently ' + label(rate())"
      (click)="toggle()"
    >
      {{ label(rate()) }}
    </button>

    @if (open()) {
      <div class="menu" role="menu" aria-label="Playback speed" (keydown)="onMenuKey($event)">
        @for (r of rates(); track r) {
          <button
            type="button"
            role="menuitemradio"
            class="item"
            [class.active]="r === rate()"
            [attr.aria-checked]="r === rate()"
            (click)="choose(r)"
          >
            <span class="tick">
              @if (r === rate()) {
                <app-icon name="check" [size]="16" />
              }
            </span>
            {{ r === 1 ? 'Normal' : label(r) }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }
    .trigger {
      min-width: 52px;
      height: 36px;
      padding: 0 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--player-fg);
      font-weight: 700;
      font-size: 14px;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .trigger:hover,
    .trigger[aria-expanded='true'] {
      background: rgb(255 255 255 / 14%);
    }
    .trigger:focus-visible,
    .item:focus-visible {
      outline: 2px solid var(--c-primary);
      outline-offset: -2px;
    }
    .menu {
      position: absolute;
      right: 0;
      bottom: calc(100% + 10px);
      z-index: 5;
      min-width: 150px;
      padding: 6px;
      border: 1px solid rgb(255 255 255 / 14%);
      border-radius: 12px;
      background: #171a24;
      box-shadow: 0 12px 32px rgb(0 0 0 / 55%);
      animation: rise 0.12s ease-out;
    }
    .item {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--player-fg);
      font-size: 14px;
      text-align: left;
      cursor: pointer;
    }
    .item:hover {
      background: rgb(255 255 255 / 10%);
    }
    .item.active {
      color: var(--c-primary);
      font-weight: 700;
    }
    .tick {
      width: 16px;
      display: inline-flex;
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(4px);
      }
    }
  `,
})
export class SpeedMenu {
  readonly rate = input(1);
  readonly rates = input<readonly number[]>([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  readonly rateChange = output<number>();

  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected label(rate: number): string {
    return `${rate}x`;
  }

  protected toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) {
      // Focus the active item once the menu has rendered.
      queueMicrotask(() => this.items()[Math.max(0, this.rates().indexOf(this.rate()))]?.focus());
    }
  }

  protected choose(rate: number): void {
    this.rateChange.emit(rate);
    this.close(true);
  }

  protected onMenuKey(event: KeyboardEvent): void {
    const items = this.items();
    const index = items.indexOf(document.activeElement as HTMLElement);
    switch (event.key) {
      case 'ArrowDown':
        items[(index + 1) % items.length]?.focus();
        break;
      case 'ArrowUp':
        items[(index - 1 + items.length) % items.length]?.focus();
        break;
      case 'Home':
        items[0]?.focus();
        break;
      case 'End':
        items[items.length - 1]?.focus();
        break;
      case 'Escape':
      case 'Tab':
        this.close(event.key === 'Escape');
        break;
      default:
        return; // let other keys (e.g. Enter/Space) behave normally
    }
    if (event.key !== 'Tab') {
      event.preventDefault();
    }
    event.stopPropagation(); // keep the player's own shortcuts out of the menu
  }

  protected onOutsidePointer(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close(false);
    }
  }

  private close(restoreFocus: boolean): void {
    this.open.set(false);
    if (restoreFocus) {
      this.trigger().nativeElement.focus();
    }
  }

  private items(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));
  }
}
