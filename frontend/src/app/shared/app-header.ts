import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { Icon } from './icon';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <div class="bar container">
        <a class="brand" routerLink="/courses" aria-label="Ascend – all courses">
          <span class="logo"><app-icon name="cap" [size]="20" /></span>
          <span class="name">Ascend</span>
        </a>

        <nav aria-label="Main">
          @if (auth.isAuthenticated()) {
            <a routerLink="/courses" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: false }">
              Courses
            </a>
          }
        </nav>

        <div class="spacer"></div>

        @if (auth.user(); as user) {
          <span class="user" [title]="user.email">
            <span class="avatar" aria-hidden="true">{{ initial(user.displayName) }}</span>
            <span class="who">{{ user.displayName }}</span>
          </span>
          <button type="button" class="btn btn-ghost out" (click)="auth.logout()">
            <app-icon name="log-out" [size]="18" />
            <span class="label">Sign out</span>
          </button>
        }
      </div>
    </header>
  `,
  styles: `
    header {
      position: sticky;
      top: 0;
      z-index: 50;
      background: color-mix(in srgb, var(--c-surface) 88%, transparent);
      backdrop-filter: saturate(160%) blur(10px);
      border-bottom: 1px solid var(--c-border);
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 20px;
      height: var(--header-h);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--c-text);
      font-weight: 800;
      font-size: 18px;
      letter-spacing: -0.02em;
    }
    .brand:hover {
      text-decoration: none;
    }
    .logo {
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--c-primary);
      color: var(--c-on-primary);
    }
    nav a {
      padding: 8px 12px;
      border-radius: 999px;
      color: var(--c-muted);
      font-weight: 600;
    }
    nav a:hover {
      text-decoration: none;
      color: var(--c-text);
    }
    nav a.active {
      color: var(--c-primary);
      background: var(--c-primary-soft);
    }
    .spacer {
      flex: 1;
    }
    .user {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
    }
    .avatar {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--c-primary-soft);
      color: var(--c-primary);
      font-weight: 700;
    }
    .out {
      min-height: 36px;
      padding: 0 12px;
    }
    @media (max-width: 640px) {
      .who,
      .label {
        display: none;
      }
      .bar {
        gap: 10px;
      }
    }
  `,
})
export class AppHeader {
  protected readonly auth = inject(AuthService);

  protected initial(name: string): string {
    return (name.trim()[0] ?? '?').toUpperCase();
  }
}
