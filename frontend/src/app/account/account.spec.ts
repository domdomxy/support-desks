import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { API_URL } from '../core/config';
import { Account } from './account';

async function setup() {
  localStorage.setItem(
    'supportdesk.session',
    JSON.stringify({ token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER' } }),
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

function typePassword(root: HTMLElement, value: string): void {
  const input = root.querySelector('input[type="password"]') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Account', () => {
  afterEach(() => localStorage.clear());

  it('asks for the password only after the user chooses to delete', async () => {
    const { fixture, root } = await setup();
    expect(root.querySelector('input[type="password"]')).toBeNull();

    buttonWithText(root, 'Delete my account').click();
    fixture.detectChanges();

    expect(root.querySelector('input[type="password"]')).not.toBeNull();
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
});
