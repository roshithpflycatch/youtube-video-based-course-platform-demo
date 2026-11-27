import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { Icon } from './icon';

@Component({
  selector: 'app-toast-host',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" aria-live="polite" role="status">
      @for (toast of toasts.toasts(); track toast.id) {
        <div class="toast" [class]="toast.kind">
          <span>{{ toast.message }}</span>
          <button type="button" class="close" aria-label="Dismiss" (click)="toasts.dismiss(toast.id)">
            <app-icon name="x" [size]="16" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .stack {
      position: fixed;
      z-index: 1000;
      right: 16px;
      bottom: 16px;
      left: 16px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
      pointer-events: none;
    }
    .toast {
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 12px;
      max-width: 420px;
      padding: 12px 14px;
      border-radius: var(--radius-sm);
      background: var(--c-text);
      color: var(--c-bg);
      box-shadow: var(--shadow);
      font-size: 14px;
      animation: pop 0.2s ease-out;
    }
    .toast.success {
      background: var(--c-success);
      color: #fff;
    }
    .toast.error {
      background: var(--c-danger);
      color: #fff;
    }
    .toast.warning {
      background: #b86e00;
      color: #fff;
    }
    .close {
      display: inline-flex;
      padding: 2px;
      border: 0;
      background: none;
      color: inherit;
      opacity: 0.8;
      cursor: pointer;
    }
    .close:hover {
      opacity: 1;
    }
    @keyframes pop {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
  `,
})
export class ToastHost {
  protected readonly toasts = inject(ToastService);
}
