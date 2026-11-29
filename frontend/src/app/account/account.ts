import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { startWith } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/http-error';
import { TrustedHostsService } from '../core/trusted-hosts.service';

/**
 * The signed-in user's account page. A normal user can edit their name and e-mail, change their password, manage the sites trusted to
 * open without a prompt, and delete the account. An admin sees their profile read-only (the server refuses to
 * change it) and can only manage trusted sites.
 */
@Component({
  selector: 'app-account',
  imports: [ReactiveFormsModule],
  templateUrl: './account.html',
})
export class Account {
  protected readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly trusted = inject(TrustedHostsService);

  protected readonly isAdmin = this.auth.isAdmin;

  protected readonly profileForm = this.fb.group({
    name: [this.auth.user()?.name ?? '', [Validators.required, Validators.maxLength(100)]],
    email: [this.auth.user()?.email ?? '', [Validators.required, Validators.email, Validators.maxLength(150)]],
    currentPassword: [''],
  });
  private readonly nameValue = toSignal(this.profileForm.controls.name.valueChanges.pipe(startWith(this.profileForm.controls.name.value)), {
    initialValue: this.profileForm.controls.name.value,
  });
  private readonly emailValue = toSignal(this.profileForm.controls.email.valueChanges.pipe(startWith(this.profileForm.controls.email.value)), {
    initialValue: this.profileForm.controls.email.value,
  });
  /** The e-mail is what they sign in with, so changing it asks for the current password. */
  protected readonly emailChanged = computed(() => this.emailValue().trim().toLowerCase() !== (this.auth.user()?.email ?? ''));
  protected readonly profileChanged = computed(
    () => this.emailChanged() || this.nameValue().trim().replace(/\s+/g, ' ') !== (this.auth.user()?.name ?? ''),
  );
  protected readonly profileSaving = signal(false);
  protected readonly profileSaved = signal(false);
  protected readonly profileError = signal<string | null>(null);

  protected readonly passwordForm = this.fb.group({
    currentPassword: ['', [Validators.required, Validators.maxLength(100)]],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
    confirm: ['', [Validators.required]],
  });
  protected readonly passwordSaving = signal(false);
  protected readonly passwordSaved = signal(false);
  protected readonly passwordError = signal<string | null>(null);

  protected readonly trustedHosts = this.trusted.hosts;
  protected readonly trustedError = signal<string | null>(null);
  protected readonly trustedBusy = signal(false);

  protected readonly form = this.fb.group({
    password: ['', [Validators.required]],
  });

  protected readonly confirming = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected saveProfile(): void {
    if (this.profileForm.controls.name.invalid || this.profileForm.controls.email.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    const { name, email, currentPassword } = this.profileForm.getRawValue();
    if (this.emailChanged() && !currentPassword) {
      this.profileForm.controls.currentPassword.markAsTouched();
      this.profileError.set('Enter your current password to change your email.');
      return;
    }
    this.profileSaving.set(true);
    this.profileError.set(null);
    this.profileSaved.set(false);
    this.auth.updateProfile(name, email, this.emailChanged() ? currentPassword : null).subscribe({
      next: (user) => {
        this.profileForm.reset({ name: user.name, email: user.email, currentPassword: '' });
        this.profileSaving.set(false);
        this.profileSaved.set(true);
      },
      error: (err) => {
        this.profileError.set(errorMessage(err));
        this.profileSaving.set(false);
      },
    });
  }

  protected resetProfile(): void {
    const user = this.auth.user();
    this.profileForm.reset({ name: user?.name ?? '', email: user?.email ?? '', currentPassword: '' });
    this.profileError.set(null);
    this.profileSaved.set(false);
  }

  protected showPasswordError(name: 'currentPassword' | 'newPassword'): boolean {
    const control = this.passwordForm.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  protected passwordMismatch(): boolean {
    const { newPassword, confirm } = this.passwordForm.getRawValue();
    return this.passwordForm.controls.confirm.dirty && confirm !== '' && newPassword !== confirm;
  }

  protected changePassword(): void {
    const { currentPassword, newPassword, confirm } = this.passwordForm.getRawValue();
    if (this.passwordForm.invalid || newPassword !== confirm) {
      this.passwordForm.markAllAsTouched();
      this.passwordForm.controls.confirm.markAsDirty();
      return;
    }
    this.passwordSaving.set(true);
    this.passwordError.set(null);
    this.passwordSaved.set(false);
    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.passwordForm.reset();
        this.passwordSaving.set(false);
        this.passwordSaved.set(true);
      },
      error: (err) => {
        this.passwordError.set(errorMessage(err));
        this.passwordSaving.set(false);
      },
    });
  }

  protected revokeHost(host: string): void {
    this.changeTrusted(this.trusted.revoke(host));
  }

  protected revokeAllHosts(): void {
    this.changeTrusted(this.trusted.revokeAll());
  }

  private changeTrusted(request: ReturnType<TrustedHostsService['revokeAll']>): void {
    this.trustedBusy.set(true);
    this.trustedError.set(null);
    request.subscribe({
      next: () => this.trustedBusy.set(false),
      error: (err) => {
        this.trustedError.set(errorMessage(err));
        this.trustedBusy.set(false);
      },
    });
  }

  protected askDelete(): void {
    this.confirming.set(true);
  }

  protected cancel(): void {
    this.confirming.set(false);
    this.error.set(null);
    this.form.reset();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    // On success AuthService clears the session and goes to the login page.
    this.auth.deleteAccount(this.form.getRawValue().password).subscribe({
      error: (err) => {
        this.error.set(errorMessage(err));
        this.submitting.set(false);
      },
    });
  }
}
