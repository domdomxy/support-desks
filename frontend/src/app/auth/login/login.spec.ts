import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Login } from './login';

async function setup() {
  await TestBed.configureTestingModule({
    imports: [Login],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();
  const fixture = TestBed.createComponent(Login);
  fixture.detectChanges();
  return { fixture, auth: TestBed.inject(AuthService), root: fixture.nativeElement as HTMLElement };
}

describe('Login', () => {
  it('has a "Forgot password?" link to the page that asks for a reset link', async () => {
    const { root } = await setup();
    const link = Array.from(root.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Forgot password?');
    expect(link?.getAttribute('href')).toBe('/forgot-password');
  });

  it('confirms a password change after a reset', async () => {
    const { fixture, auth, root } = await setup();
    expect(root.textContent).not.toContain('Your password has been changed');

    auth.passwordWasReset.set(true);
    fixture.detectChanges();
    expect(root.querySelector('.alert.success')?.textContent).toContain('Your password has been changed');
  });
});
