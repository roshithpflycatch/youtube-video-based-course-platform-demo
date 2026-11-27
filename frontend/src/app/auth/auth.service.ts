import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { API_BASE_URL } from '../core/api-base-url';
import { AuthResponse, User } from '../core/models';
import { readJson, removeKey, writeJson } from '../core/safe-storage';

const STORAGE_KEY = 'ascend.auth.v1';

export interface Credentials {
  email: string;
  password: string;
}

export interface Registration extends Credentials {
  displayName: string;
}

/** Holds the JWT session. Persisted in localStorage so a refresh keeps you signed in. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly router = inject(Router);

  private readonly session = signal<AuthResponse | null>(this.restore());

  readonly user = computed<User | null>(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);

  login(credentials: Credentials) {
    return this.http
      .post<AuthResponse>(`${this.base}/auth/login`, credentials)
      .pipe(tap((res) => this.start(res)));
  }

  register(registration: Registration) {
    return this.http
      .post<AuthResponse>(`${this.base}/auth/register`, registration)
      .pipe(tap((res) => this.start(res)));
  }

  logout(): void {
    this.clear();
    void this.router.navigate(['/login']);
  }

  /** Called by the HTTP interceptor on a 401: drop the session and go sign in again. */
  expire(): void {
    if (!this.session()) {
      return;
    }
    const returnUrl = this.router.url;
    this.clear();
    void this.router.navigate(['/login'], {
      queryParams: returnUrl && returnUrl !== '/login' ? { returnUrl } : {},
    });
  }

  private start(res: AuthResponse): void {
    this.session.set(res);
    writeJson(STORAGE_KEY, res);
  }

  private clear(): void {
    this.session.set(null);
    removeKey(STORAGE_KEY);
  }

  private restore(): AuthResponse | null {
    const stored = readJson<AuthResponse>(STORAGE_KEY);
    if (!stored?.token || !stored.user) {
      return null;
    }
    if (stored.expiresAt && Date.parse(stored.expiresAt) <= Date.now()) {
      removeKey(STORAGE_KEY);
      return null;
    }
    return stored;
  }
}
