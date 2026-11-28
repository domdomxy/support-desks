import { HttpErrorResponse } from '@angular/common/http';

/** Turns an API error into a message a user can act on. */
export function errorMessage(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) return 'Unexpected error.';

  if (err.status === 0) return 'Cannot reach the API. Check that the Java backend is running on port 8080.';

  const fields = err.error?.fieldErrors;
  if (fields && typeof fields === 'object') {
    return `Please check the form: ${Object.values(fields as Record<string, string>).join(', ')}`;
  }

  const apiMessage = err.error?.message;
  if (typeof apiMessage === 'string' && apiMessage) return apiMessage;

  if (err.status === 401) return 'Please sign in again.';
  if (err.status === 403) return 'You do not have permission to do this.';
  return `Unexpected error (${err.status}).`;
}
