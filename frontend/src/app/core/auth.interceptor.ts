import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { ApplicationRef, inject } from '@angular/core';
import { catchError, finalize, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const appRef = inject(ApplicationRef);
  const token = auth.token;
  const authed = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(authed).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !req.url.includes('/auth/login') && !req.url.includes('/auth/register')) {
        auth.expire();
      }
      return throwError(() => err);
    }),
    // The app intentionally uses zoneless change detection. Most page state is
    // updated in HttpClient subscribe callbacks; tick after the callback has
    // completed so every page refreshes without requiring a user click.
    finalize(() => {
      if (!appRef.destroyed) appRef.tick();
    })
  );
};
