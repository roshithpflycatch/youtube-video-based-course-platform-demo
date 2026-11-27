import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/http-error';
import { Icon } from '../shared/icon';
import { AuthService } from './auth.service';
import { safeReturnUrl } from './return-url';

@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './auth-pages.scss',
  template: `
    <div class="auth">
      <div class="card panel">
        <span class="logo"><app-icon name="cap" [size]="26" /></span>
        <h1>Create your account</h1>
        <p class="sub">Your progress is saved to your account, so you can switch devices any time.</p>

        @if (error(); as message) {
          <div class="alert" role="alert"><app-icon name="alert" [size]="18" /> <span>{{ message }}</span></div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field">
            <label for="name">Name</label>
            <input id="name" type="text" formControlName="displayName" autocomplete="name" [class.invalid]="invalid('displayName')" />
            @if (invalid('displayName')) {
              <span class="hint">Tell us what to call you (up to 60 characters).</span>
            }
          </div>
          <div class="field">
            <label for="email">Email</label>
            <input id="email" type="email" formControlName="email" autocomplete="email" [class.invalid]="invalid('email')" />
            @if (invalid('email')) {
              <span class="hint">Enter a valid email address.</span>
            }
          </div>
          <div class="field">
            <label for="password">Password</label>
            <input id="password" type="password" formControlName="password" autocomplete="new-password" [class.invalid]="invalid('password')" />
            @if (invalid('password')) {
              <span class="hint">Use at least 8 characters.</span>
            }
          </div>

          <button type="submit" class="btn btn-primary btn-lg" [disabled]="busy()">
            @if (busy()) {
              <span class="spinner small"></span>
            }
            Create account
          </button>
        </form>

        <p class="switch">Already registered? <a routerLink="/login" [queryParams]="returnUrl() ? { returnUrl: returnUrl() } : null">Sign in</a></p>
      </div>
    </div>
  `,
})
export class RegisterPage {
  readonly returnUrl = input<string | undefined>();

  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(60)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected invalid(name: 'displayName' | 'email' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(errorMessage(err, 'Registration failed. Please try again.'));
      },
    });
  }
}
