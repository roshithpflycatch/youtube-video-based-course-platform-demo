import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { API_BASE_URL } from '../core/api-base-url';
import { AuthService } from './auth.service';

/** Adds the bearer token to API calls and signs the user out when the API says 401. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const base = inject(API_BASE_URL);

  const isApiCall = req.url.startsWith(base);
  const token = auth.token();
  const outgoing =
    isApiCall && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      const isCredentialCall = /\/auth\/(login|register)$/.test(req.url);
      if (error instanceof HttpErrorResponse && error.status === 401 && isApiCall && !isCredentialCall) {
        auth.expire();
      }
      return throwError(() => error);
    }),
  );
};
