import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { API_URL } from '../core/config';
import { Account } from './account';

async function setup(role: 'USER' | 'ADMIN' = 'USER') {
  localStorage.setItem(
    'supportdesk.session',
    JSON.stringify({ token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role, trustedHosts: [] } }),
  );
  await TestBed.configureTestingModule({
    imports: [Account],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();

  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(Account);
  fixture.detectChanges();
  return {
    fixture,
    navigate,
    auth: TestBed.inject(AuthService),
    http: TestBed.inject(HttpTestingController),
    root: fixture.nativeElement as HTMLElement,
  };
}

function buttonWithText(root: HTMLElement, text: string): HTMLButtonElement {
  return Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
}

function field(root: HTMLElement, name: string): HTMLInputElement {
  return root.querySelector(`.acct-profile input[formControlName="${name}"]`) as HTMLInputElement;
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function typePassword(root: HTMLElement, value: string): void {
  const input = root.querySelector('.acct-danger input[type="password"]') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Account', () => {
  afterEach(() => localStorage.clear());

  it('asks for the password only after the user chooses to delete', async () => {
    const { fixture, root } = await setup();
    expect(root.querySelector('.acct-danger input[type="password"]')).toBeNull();

    buttonWithText(root, 'Delete my account').click();
    fixture.detectChanges();

    expect(root.querySelector('.acct-danger input[type="password"]')).not.toBeNull();
    expect(root.textContent).toContain('all of your tickets');
  });

  it('does not call the API without a password', async () => {
    const { fixture, http, root } = await setup();
    buttonWithText(root, 'Delete my account').click();
    fixture.detectChanges();

    buttonWithText(root, 'Yes, delete everything').click();
    fixture.detectChanges();

    http.expectNone(`${API_URL}/auth/me`);
    expect(root.textContent).toContain('Enter your password.');
  });

  it('deletes the account, ends the session and goes to the login page', async () => {
    const { fixture, http, auth, navigate, root } = await setup();
    buttonWithText(root, 'Delete my account').click();
    fixture.detectChanges();
    typePassword(root, 'Secret12345!');

    buttonWithText(root, 'Yes, delete everything').click();

    const req = http.expectOne(`${API_URL}/auth/me`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ password: 'Secret12345!' });
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(auth.isLoggedIn()).toBe(false);
    expect(auth.accountDeleted()).toBe(true);
    expect(localStorage.getItem('supportdesk.session')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('keeps the account and the session when the password is wrong', async () => {
    const { fixture, http, auth, navigate, root } = await setup();
    buttonWithText(root, 'Delete my account').click();
    fixture.detectChanges();
    typePassword(root, 'nope');

    buttonWithText(root, 'Yes, delete everything').click();
    http
      .expectOne(`${API_URL}/auth/me`)
      .flush({ status: 403, message: 'Incorrect password' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(root.querySelector('.alert.error')?.textContent).toContain('Incorrect password');
    expect(auth.isLoggedIn()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(buttonWithText(root, 'Yes, delete everything').disabled).toBe(false);
  });

  describe('profile', () => {
    it('shows the current name and email, with nothing to save yet', async () => {
      const { root } = await setup();
      expect(field(root, 'name').value).toBe('Amira');
      expect(field(root, 'email').value).toBe('amira@example.com');
      expect(buttonWithText(root, 'Save changes').disabled).toBe(true);
    });

    it('saves a new name without asking for the password, and keeps the session up to date', async () => {
      const { fixture, http, auth, root } = await setup();
      type(field(root, 'name'), 'Amira Ben Salah');
      fixture.detectChanges();
      expect(root.querySelector('.acct-profile input[formControlName="currentPassword"]')).toBeNull();

      buttonWithText(root, 'Save changes').click();
      const req = http.expectOne(`${API_URL}/auth/me`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'Amira Ben Salah', email: 'amira@example.com', currentPassword: null });
      req.flush({ id: 5, name: 'Amira Ben Salah', email: 'amira@example.com', role: 'USER', trustedHosts: [] });
      fixture.detectChanges();

      expect(auth.user()?.name).toBe('Amira Ben Salah');
      expect(root.textContent).toContain('Profile updated.');
      expect(buttonWithText(root, 'Save changes').disabled).toBe(true);
      expect(JSON.parse(localStorage.getItem('supportdesk.session') ?? '{}').user.name).toBe('Amira Ben Salah');
    });

    it('asks for the current password when the email changes, and does not call the API without it', async () => {
      const { fixture, http, root } = await setup();
      type(field(root, 'email'), 'new@example.com');
      fixture.detectChanges();
      expect(root.querySelector('.acct-profile input[formControlName="currentPassword"]')).not.toBeNull();

      buttonWithText(root, 'Save changes').click();
      fixture.detectChanges();
      http.expectNone(`${API_URL}/auth/me`);
      expect(root.querySelector('.alert.error')?.textContent).toContain('current password');

      type(field(root, 'currentPassword'), 'Secret12345!');
      buttonWithText(root, 'Save changes').click();
      const req = http.expectOne(`${API_URL}/auth/me`);
      expect(req.request.body).toEqual({ name: 'Amira', email: 'new@example.com', currentPassword: 'Secret12345!' });
    });

    it('shows the server error and keeps what was typed', async () => {
      const { fixture, http, root } = await setup();
      type(field(root, 'email'), 'taken@example.com');
      fixture.detectChanges();
      type(field(root, 'currentPassword'), 'Secret12345!');

      buttonWithText(root, 'Save changes').click();
      http
        .expectOne(`${API_URL}/auth/me`)
        .flush({ status: 409, message: 'An account with this email already exists' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();

      expect(root.querySelector('.alert.error')?.textContent).toContain('already exists');
      expect(field(root, 'email').value).toBe('taken@example.com');
    });

    it('does not call the API for an invalid email', async () => {
      const { fixture, http, root } = await setup();
      type(field(root, 'email'), 'not-an-email');
      fixture.detectChanges();
      type(field(root, 'currentPassword'), 'x');

      buttonWithText(root, 'Save changes').click();
      fixture.detectChanges();

      http.expectNone(`${API_URL}/auth/me`);
      expect(root.textContent).toContain('Enter a valid email address.');
    });
  });

  describe('as an admin', () => {
    it('shows the profile read-only, without the edit form or the delete card', async () => {
      const { root } = await setup('ADMIN');
      expect(root.querySelector('input[formControlName="name"]')).toBeNull();
      expect(root.textContent).toContain('can’t be edited');
      expect(root.textContent).toContain('amira@example.com');
      expect(buttonWithText(root, 'Delete my account')).toBeUndefined();
    });

    it('can still manage trusted sites', async () => {
      localStorage.setItem(
        'supportdesk.session',
        JSON.stringify({ token: 'x', user: { id: 1, name: 'Admin', email: 'a@example.com', role: 'ADMIN', trustedHosts: ['example.com'] } }),
      );
      await TestBed.configureTestingModule({
        imports: [Account],
        providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
      }).compileComponents();
      const fixture = TestBed.createComponent(Account);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('.trusted-host')?.textContent).toBe('example.com');
      buttonWithText(root, 'Remove').click();
      const req = TestBed.inject(HttpTestingController).expectOne(`${API_URL}/trusted-hosts/example.com`);
      expect(req.request.method).toBe('DELETE');
    });
  });

  describe('password', () => {
    function fillPassword(root: HTMLElement, current: string, next: string, confirm: string): void {
      for (const [name, value] of [
        ['currentPassword', current],
        ['newPassword', next],
        ['confirm', confirm],
      ]) {
        const input = root.querySelector(`.acct-password input[formControlName="${name}"]`) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
    }

    it('is not offered to an admin', async () => {
      const { root } = await setup('ADMIN');
      expect(root.querySelector('.acct-password')).toBeNull();
    });

    it('changes the password with the current one and keeps the session', async () => {
      const { fixture, http, auth, root } = await setup();
      fillPassword(root, 'Secret12345!', 'Brand-new-67890!', 'Brand-new-67890!');
      (root.querySelector('.acct-password button[type="submit"]') as HTMLButtonElement).click();

      const req = http.expectOne(`${API_URL}/auth/me/password`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ currentPassword: 'Secret12345!', newPassword: 'Brand-new-67890!' });
      req.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();

      expect(root.querySelector('.acct-password .alert.success')?.textContent).toContain('Password changed');
      expect(auth.isLoggedIn()).toBe(true);
      expect((root.querySelector('.acct-password input[formControlName="currentPassword"]') as HTMLInputElement).value).toBe('');
    });

    it('does not send two new passwords that differ', async () => {
      const { fixture, http, root } = await setup();
      fillPassword(root, 'Secret12345!', 'Brand-new-67890!', 'Something-else-1!');
      (root.querySelector('.acct-password button[type="submit"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      http.expectNone(`${API_URL}/auth/me/password`);
      expect(root.querySelector('.acct-password')?.textContent).toContain('do not match');
    });

    it('shows "Incorrect password" and stays signed in when the current password is wrong', async () => {
      const { fixture, http, auth, root } = await setup();
      fillPassword(root, 'wrong-password', 'Brand-new-67890!', 'Brand-new-67890!');
      (root.querySelector('.acct-password button[type="submit"]') as HTMLButtonElement).click();
      http
        .expectOne(`${API_URL}/auth/me/password`)
        .flush({ message: 'Incorrect password' }, { status: 403, statusText: 'Forbidden' });
      fixture.detectChanges();

      expect(root.querySelector('.acct-password .alert.error')?.textContent).toContain('Incorrect password');
      expect(auth.isLoggedIn()).toBe(true);
    });
  });
});
