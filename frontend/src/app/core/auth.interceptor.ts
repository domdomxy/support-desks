import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { API_URL } from './config';

/**
 * Frontend side of the middleware: adds the Bearer token to every API call and signs the
 * user out when the API answers 401 (expired or invalid token).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_URL)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const token = auth.token();
  const request = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(request).pipe(
    catchError((err: unknown) => {
      const isAuthCall = req.url.startsWith(`${API_URL}/auth/login`) || req.url.startsWith(`${API_URL}/auth/register`);
      if (err instanceof HttpErrorResponse && err.status === 401 && token && !isAuthCall) {
        auth.expire();
      }
      return throwError(() => err);
    }),
  );
};
