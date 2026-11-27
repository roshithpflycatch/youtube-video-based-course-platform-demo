import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { YOUTUBE_PLAYER_CONFIG } from '@angular/youtube-player';
import { authInterceptor } from './auth/auth.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      // Route params / query params arrive as component inputs.
      withComponentInputBinding(),
      // Child routes (the lesson) also receive the parent's :courseId.
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
    ),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    // Load the YouTube IFrame API straight away (no click-to-load placeholder image).
    { provide: YOUTUBE_PLAYER_CONFIG, useValue: { loadApi: true, disablePlaceholder: true } },
  ],
};
