import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/http-error';
import { Icon } from '../shared/icon';
import { AuthService } from './auth.service';
import { safeReturnUrl } from './return-url';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './auth-pages.scss',
  template: `
    <div class="auth">
      <div class="card panel">
        <span class="logo"><app-icon name="cap" [size]="26" /></span>
        <h1>Welcome back</h1>
        <p class="sub">Sign in to continue your courses.</p>

        @if (error(); as message) {
          <div class="alert" role="alert"><app-icon name="alert" [size]="18" /> <span>{{ message }}</span></div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field">
            <label for="email">Email</label>
            <input id="email" type="email" formControlName="email" autocomplete="email" [class.invalid]="invalid('email')" />
            @if (invalid('email')) {
              <span class="hint">Enter a valid email address.</span>
            }
          </div>
          <div class="field">
            <label for="password">Password</label>
            <input id="password" type="password" formControlName="password" autocomplete="current-password" [class.invalid]="invalid('password')" />
            @if (invalid('password')) {
              <span class="hint">Enter your password.</span>
            }
          </div>

          <button type="submit" class="btn btn-primary btn-lg" [disabled]="busy()">
            @if (busy()) {
              <span class="spinner small"></span>
            }
            Sign in
          </button>
        </form>

        <button type="button" class="btn btn-ghost demo" (click)="useDemo()">Use the demo account</button>
        <p class="switch">New here? <a routerLink="/register" [queryParams]="returnUrl() ? { returnUrl: returnUrl() } : null">Create an account</a></p>
      </div>
    </div>
  `,
})
export class LoginPage {
  /** Bound from the `?returnUrl=` query parameter. */
  readonly returnUrl = input<string | undefined>();

  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected invalid(name: 'email' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  protected useDemo(): void {
    this.form.setValue({ email: 'demo@example.com', password: 'demo1234' });
    this.submit();
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(errorMessage(err, 'Sign-in failed. Please try again.'));
      },
    });
  }
}
