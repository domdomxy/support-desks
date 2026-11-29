import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/http-error';

/**
 * Where the link in the e-mail lands (/reset-password?token=...). The token is read once and then taken out of
 * the address bar, so it does not stay in the browser history or travel in a Referer header.
 */
@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './reset-password.html',
})
export class ResetPassword implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly token = signal<string | null>(this.route.snapshot.queryParamMap.get('token')?.trim() || null);

  protected readonly form = this.fb.group({
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
    confirm: ['', [Validators.required]],
  });

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    if (this.token()) {
      void this.router.navigate([], { relativeTo: this.route, replaceUrl: true });
    }
  }

  protected showError(name: string): boolean {
    const control = this.form.get(name);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected mismatch(): boolean {
    const { password, confirm } = this.form.getRawValue();
    return this.form.controls.confirm.dirty && confirm !== '' && password !== confirm;
  }

  protected submit(): void {
    const token = this.token();
    const { password, confirm } = this.form.getRawValue();
    if (!token || this.form.invalid || password !== confirm) {
      this.form.markAllAsTouched();
      this.form.controls.confirm.markAsDirty();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    this.auth.resetPassword(token, password).subscribe({
      next: () => void this.router.navigate(['/login']),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.submitting.set(false);
      },
    });
  }
}
