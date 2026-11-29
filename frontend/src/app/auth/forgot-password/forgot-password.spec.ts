import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { ForgotPassword } from './forgot-password';

async function setup() {
  await TestBed.configureTestingModule({
    imports: [ForgotPassword],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();
  const fixture = TestBed.createComponent(ForgotPassword);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController), root: fixture.nativeElement as HTMLElement };
}

function typeEmail(root: HTMLElement, value: string): void {
  const input = root.querySelector('input[formControlName="email"]') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('ForgotPassword', () => {
  it('does not ask the server for an email that is not an email', async () => {
    const { fixture, http, root } = await setup();
    typeEmail(root, 'not-an-email');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    http.expectNone(`${API_URL}/auth/forgot-password`);
    expect(root.querySelector('.field-error')?.textContent).toContain('valid email');
  });

  it('asks for a link and then says to check the email, without saying whether the account exists', async () => {
    const { fixture, http, root } = await setup();
    typeEmail(root, '  amira@example.com ');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();

    const req = http.expectOne(`${API_URL}/auth/forgot-password`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'amira@example.com' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(root.querySelector('h1')?.textContent).toContain('Check your email');
    expect(root.textContent).toContain('If an account exists for amira@example.com');
    expect(root.querySelector('form')).toBeNull();
  });

  it('lets the person go back and try another email', async () => {
    const { fixture, http, root } = await setup();
    typeEmail(root, 'amira@example.com');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    http.expectOne(`${API_URL}/auth/forgot-password`).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    (root.querySelector('.link-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('form')).not.toBeNull();
  });

  it('shows the error when the server says too many requests', async () => {
    const { fixture, http, root } = await setup();
    typeEmail(root, 'amira@example.com');
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    http
      .expectOne(`${API_URL}/auth/forgot-password`)
      .flush({ message: 'Too many requests. Try again later' }, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();

    expect(root.querySelector('.alert.error')?.textContent).toContain('Too many requests');
    expect(root.querySelector('form')).not.toBeNull();
  });
});
