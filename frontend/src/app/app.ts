import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './auth/auth.service';
import { AppHeader } from './shared/app-header';
import { ToastHost } from './shared/toast-host';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppHeader, ToastHost],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip" href="#content">Skip to content</a>
    <app-header />
    <div id="content" tabindex="-1"><router-outlet /></div>
    <app-toast-host />
  `,
  styles: `
    .skip {
      position: absolute;
      left: 12px;
      top: -48px;
      z-index: 100;
      padding: 8px 14px;
      border-radius: 8px;
      background: var(--c-primary);
      color: var(--c-on-primary);
      font-weight: 700;
    }
    .skip:focus {
      top: 12px;
    }
    #content {
      outline: none;
    }
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
}
