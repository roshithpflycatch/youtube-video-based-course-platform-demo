import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './auth/auth.guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'courses' },

  {
    path: 'login',
    title: 'Sign in · Ascend',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    title: 'Create account · Ascend',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/register-page').then((m) => m.RegisterPage),
  },

  {
    path: 'courses',
    title: 'Courses · Ascend',
    canActivate: [authGuard],
    loadComponent: () => import('./catalog/catalog-page').then((m) => m.CatalogPage),
  },
  {
    path: 'courses/:courseId',
    title: 'Course · Ascend',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./course-detail/course-detail-page').then((m) => m.CourseDetailPage),
  },

  {
    path: 'learn/:courseId',
    title: 'Learning · Ascend',
    canActivate: [authGuard],
    loadComponent: () => import('./learning/learn-shell').then((m) => m.LearnShell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./learning/lesson-redirect').then((m) => m.LessonRedirect),
      },
      {
        path: 'lessons/:lessonId',
        loadComponent: () => import('./learning/lesson-view').then((m) => m.LessonView),
      },
    ],
  },

  { path: '**', redirectTo: 'courses' },
];
