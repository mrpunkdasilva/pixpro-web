import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { type AuthUser, SessionService } from '../auth';

export const roleGuard: CanActivateFn = (route, state) => {
  const session = inject(SessionService);
  const router = inject(Router);

  if (!session.isAuthenticated()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }

  const roles = route.data?.['roles'] as Array<AuthUser['role']> | undefined;
  if (!roles || roles.length === 0 || session.hasRole(...roles)) {
    return true;
  }
  return router.createUrlTree(['/access-denied']);
};
