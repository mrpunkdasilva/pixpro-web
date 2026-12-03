import { type Routes } from '@angular/router';

import { authGuard, guestGuard, roleGuard } from '@core/guards';
import { SettingsService } from '@features/settings/data';
import { AccessDeniedComponent } from '@features/shared/pages/access-denied';
import { NotFoundComponent } from '@features/shared/pages/not-found';
import { LandingComponent } from '@features/public/landing';

export const routes: Routes = [
  {
    path: '',
    component: LandingComponent,
    canActivate: [guestGuard],
    data: {
      title: 'landing.seo.title',
      description: 'landing.seo.description',
    },
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    data: { title: 'auth.seo.login', description: 'auth.seo.loginDescription' },
    loadComponent: () => import('@features/auth/pages/login').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    data: { title: 'auth.seo.register', description: 'auth.seo.registerDescription' },
    loadComponent: () => import('@features/auth/pages/register').then((m) => m.RegisterComponent),
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    data: { title: 'auth.seo.forgot', description: 'auth.seo.forgotDescription' },
    loadComponent: () => import('@features/auth/pages/forgot-password').then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password',
    data: { title: 'auth.seo.reset', description: 'auth.seo.resetDescription' },
    loadComponent: () => import('@features/auth/pages/reset-password').then((m) => m.ResetPasswordComponent),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    data: { title: 'app.dashboard.seoTitle', description: 'app.dashboard.seoDescription' },
    loadComponent: () => import('@features/dashboard').then((m) => m.DashboardComponent),
  },
  {
    path: 'admin',
    loadComponent: () => import('@features/projects/ui/app-shell').then((m) => m.AppShellComponent),
    canActivate: [authGuard, roleGuard],
    data: {
      roles: ['admin'],
      title: 'app.admin.dashboard.seoTitle',
      description: 'app.admin.dashboard.seoDescription',
    },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('@features/admin/pages/admin-dashboard').then((m) => m.AdminDashboardComponent),
        data: { title: 'app.admin.dashboard.seoTitle', description: 'app.admin.dashboard.seoDescription' },
      },
      {
        path: 'users',
        loadComponent: () => import('@features/admin/pages/admin-users').then((m) => m.AdminUsersComponent),
        data: { title: 'app.admin.users.title', description: 'app.admin.users.subtitle' },
      },
      {
        path: 'metrics',
        loadComponent: () => import('@features/admin/pages/admin-metrics').then((m) => m.AdminMetricsComponent),
        data: { title: 'app.admin.metrics.title', description: 'app.admin.metrics.subtitle' },
      },
      {
        path: 'audit',
        loadComponent: () => import('@features/admin/pages/admin-audit').then((m) => m.AdminAuditComponent),
        data: { title: 'app.admin.audit.title', description: 'app.admin.audit.subtitle' },
      },
    ],
  },
  {
    path: 'images',
    loadComponent: () => import('@features/projects/ui/app-shell').then((m) => m.AppShellComponent),
    data: { title: 'app.images.list.title', description: 'app.images.list.subtitle' },
    children: [
      {
        path: '',
        loadComponent: () => import('@features/images/pages/images-list').then((m) => m.ImagesListComponent),
        data: { title: 'app.images.list.title', description: 'app.images.list.subtitle' },
      },
      {
        path: 'upload',
        loadComponent: () => import('@features/images/pages/image-upload').then((m) => m.ImageUploadComponent),
        data: { title: 'app.images.upload.title', description: 'app.images.upload.subtitle' },
      },
      {
        path: ':id/result',
        loadComponent: () => import('@features/results/result').then((m) => m.ResultComponent),
        data: { title: 'app.results.title', description: 'app.results.subtitle' },
      },
      {
        path: ':id',
        loadComponent: () => import('@features/images/pages/image-detail').then((m) => m.ImageDetailComponent),
        data: { title: 'app.images.detail.title', description: 'app.images.detail.subtitle' },
      },
    ],
  },
  {
    path: 'processing',
    loadComponent: () => import('@features/projects/ui/app-shell').then((m) => m.AppShellComponent),
    data: { title: 'app.processing.list.title', description: 'app.processing.list.subtitle' },
    children: [
      {
        path: '',
        loadComponent: () => import('@features/processing/pages/jobs-list').then((m) => m.JobsListComponent),
        data: { title: 'app.processing.list.title', description: 'app.processing.list.subtitle' },
      },
      {
        path: ':jobId',
        loadComponent: () => import('@features/processing/pages/job-detail').then((m) => m.JobDetailComponent),
        data: { title: 'app.processing.detail.title', description: 'app.processing.detail.subtitle' },
      },
    ],
  },
  {
    path: 'notifications',
    loadComponent: () => import('@features/projects/ui/app-shell').then((m) => m.AppShellComponent),
    data: { title: 'app.notifications.list.title', description: 'app.notifications.list.subtitle' },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('@features/notifications/pages/notifications-list').then((m) => m.NotificationsListComponent),
        data: { title: 'app.notifications.list.title', description: 'app.notifications.list.subtitle' },
      },
    ],
  },
  {
    path: 'settings',
    loadComponent: () => import('@features/projects/ui/app-shell').then((m) => m.AppShellComponent),
    canActivate: [authGuard],
    providers: [SettingsService],
    data: { title: 'app.settings.profile.title', description: 'app.settings.profile.subtitle' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'profile' },
      {
        path: 'profile',
        loadComponent: () => import('@features/settings/pages/profile').then((m) => m.ProfileComponent),
        data: { title: 'app.settings.profile.title', description: 'app.settings.profile.subtitle' },
      },
      {
        path: 'preferences',
        loadComponent: () => import('@features/settings/pages/preferences').then((m) => m.PreferencesComponent),
        data: { title: 'app.settings.preferences.title', description: 'app.settings.preferences.subtitle' },
      },
    ],
  },
  {
    path: 'access-denied',
    component: AccessDeniedComponent,
    data: { title: 'common.accessDenied.title', description: 'common.accessDenied.message' },
  },
  {
    path: 'projects',
    loadComponent: () => import('@features/projects/ui/app-shell').then((m) => m.AppShellComponent),
    data: { title: 'app.projects.seoTitle', description: 'app.projects.seoDescription' },
    children: [
      {
        path: '',
        loadComponent: () => import('@features/projects/pages/projects-list').then((m) => m.ProjectsListComponent),
        data: { title: 'app.projects.seoTitle', description: 'app.projects.seoDescription' },
      },
      {
        path: ':id',
        loadComponent: () => import('@features/projects/pages/project-detail').then((m) => m.ProjectDetailComponent),
        data: { title: 'app.projects.seoTitle', description: 'app.projects.seoDescription' },
      },
    ],
  },
  {
    path: '**',
    component: NotFoundComponent,
    data: { title: 'common.notFound.title', description: 'common.notFound.message' },
  },
];
