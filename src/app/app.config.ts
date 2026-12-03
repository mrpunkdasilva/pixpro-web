import { type ApplicationConfig } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { routes } from './app.routes';
import { apiInterceptor } from './core/interceptors/api.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withComponentInputBinding(), withRouterConfig({ onSameUrlNavigation: 'reload' })),
    provideHttpClient(withInterceptors([apiInterceptor])),
    provideTranslateService({
      fallbackLang: 'pt-BR',
      loader: provideTranslateHttpLoader({
        resources: [
          { prefix: '/assets/i18n/', suffix: '.json' },
          { prefix: '/assets/i18n/auth/', suffix: '.json' },
          { prefix: '/assets/i18n/landing/', suffix: '.json' },
          { prefix: '/assets/i18n/app/', suffix: '.json' },
        ],
      }),
    }),
  ],
};
