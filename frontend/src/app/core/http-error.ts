import { HttpErrorResponse } from '@angular/common/http';
import { ProblemDetail } from './models';

export function problemOf(error: unknown): ProblemDetail | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    return error.error as ProblemDetail;
  }
  return null;
}

export function problemCode(error: unknown): string | null {
  return problemOf(error)?.code ?? null;
}

/** True when the request never reached the server (offline, DNS, CORS, server down). */
export function isNetworkError(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 0;
}

/** A user-presentable message for any failed API call. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isNetworkError(error)) {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  const problem = problemOf(error);
  if (problem?.errors) {
    const first = Object.values(problem.errors)[0];
    if (first) {
      return first;
    }
  }
  return problem?.detail || problem?.title || fallback;
}
