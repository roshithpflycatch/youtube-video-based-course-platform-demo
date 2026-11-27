/** Only follow same-app paths from `?returnUrl=` (blocks open redirects like `//evil.example`). */
export function safeReturnUrl(url: string | null | undefined, fallback = '/courses'): string {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) {
    return fallback;
  }
  return url;
}
