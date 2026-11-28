import { HttpInterceptorFn } from '@angular/common/http';
import { API_KEY, API_URL } from './config';

/** Frontend side of the middleware: adds the X-API-Key header to every API call. */
export const apiKeyInterceptor: HttpInterceptorFn = (req, next) =>
  req.url.startsWith(API_URL) ? next(req.clone({ setHeaders: { 'X-API-Key': API_KEY } })) : next(req);
