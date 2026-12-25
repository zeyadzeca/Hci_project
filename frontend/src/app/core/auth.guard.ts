
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { catchError, map, of } from 'rxjs';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isLoggedIn) {
    return router.parseUrl('/login');
  }

  if (auth.user) {
    return true;
  }

  return auth.me().pipe(
    map(() => true),
    catchError(() => {
      auth.logout();
      return of(router.parseUrl('/login'));
    })
  );
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn ? router.parseUrl('/dashboard') : true;
};
