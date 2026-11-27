import { InjectionToken } from '@angular/core';

/**
 * Base URL of the REST API. Relative by default so the dev-server proxy
 * (proxy.conf.json) or a reverse proxy in production keeps everything same-origin.
 * Override in app.config.ts to point at another host (then enable CORS on the API).
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => '/api',
});
