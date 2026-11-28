import { HttpErrorResponse } from '@angular/common/http';

/** Turns an API error into a message a user can act on. */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Cannot reach the API. Check that the Java backend is running on port 8080.';
    if (err.status === 401) return 'The API rejected the request: missing or invalid API key.';
    if (err.status === 429) return 'Too many tickets created in a short time. Wait a minute and try again.';
    return err.error?.message ?? `Unexpected error (${err.status}).`;
  }
  return 'Unexpected error.';
}
