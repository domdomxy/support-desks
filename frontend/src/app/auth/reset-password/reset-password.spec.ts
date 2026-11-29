import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { API_URL } from '../../core/config';
import { ResetPassword } from './reset-password';

async function setup(token: string | null) {
  await TestBed.configureTestingModule({
    imports: [ResetPassword],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } },
      },
    ],
  }).compileComponents();
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(ResetPassword);
  fixture.detectChanges();
  return {
    fixture,
    navigate,
    auth: TestBed.inject(AuthService),
    http: TestBed.inject(HttpTestingController),
    root: fixture.nativeElement as HTMLElement,
  };
}

function fill(root: HTMLElement, password: string, confirm: string): void {
  for (const [name, value] of [
    ['password', password],
    ['confirm', confirm],
  ]) {
    const input = root.querySelector(`input[formControlName="${name}"]`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
}

describe('ResetPassword', () => {
  it('takes the token out of the address bar', async () => {
    const { navigate } = await setup('abc123');
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ replaceUrl: true }));
  });

  it('explains a link without a token and offers a new one', async () => {
    const { root } = await setup(null);
    expect(root.querySelector('h1')?.textContent).toContain('not valid');
    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector('a[href="/forgot-password"]')).not.toBeNull();
  });

  it('does not send two passwords that differ, or one that is too short', async () => {
    const { fixture, http, root } = await setup('abc123');
    fill(root, 'Brand-new-67890!', 'Something-else-1!');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.textContent).toContain('do not match');

    fill(root, 'short', 'short');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectNone(`${API_URL}/auth/reset-password`);
  });

  it('sends the token and the new password, then goes to the login page', async () => {
    const { http, navigate, auth, root } = await setup('abc123');
    fill(root, 'Brand-new-67890!', 'Brand-new-67890!');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();

    const req = http.expectOne(`${API_URL}/auth/reset-password`);
    expect(req.request.body).toEqual({ token: 'abc123', password: 'Brand-new-67890!' });
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(auth.passwordWasReset()).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('shows why it failed when the link has expired, and keeps the form', async () => {
    const { fixture, http, root } = await setup('abc123');
    fill(root, 'Brand-new-67890!', 'Brand-new-67890!');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    http
      .expectOne(`${API_URL}/auth/reset-password`)
      .flush({ message: 'This reset link is invalid or has expired' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(root.querySelector('.alert.error')?.textContent).toContain('invalid or has expired');
    expect(root.querySelector('a[href="/forgot-password"]')).not.toBeNull();
  });
});
