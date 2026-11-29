import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/http-error';

/**
 * Asks for a password reset link. Reached only from "Forgot password?" on the login page. The page says the
 * same thing whether or not the e-mail has an account, so it cannot be used to find out who is registered.
 */
@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './forgot-password.html',
})
export class ForgotPassword {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
  });

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The e-mail the link was asked for; set once the request went through. */
  protected readonly sentTo = signal<string | null>(null);

  protected showError(name: string): boolean {
    const control = this.form.get(name);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const email = this.form.getRawValue().email.trim();
    this.auth.forgotPassword(email).subscribe({
      next: () => {
        this.sentTo.set(email);
        this.submitting.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.submitting.set(false);
      },
    });
  }

  /** "Use another email": back to the form. */
  protected again(): void {
    this.sentTo.set(null);
    this.form.reset();
  }
}
