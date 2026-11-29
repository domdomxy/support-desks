import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { AccountMenu } from './account-menu';

async function setup(role: 'USER' | 'ADMIN' = 'USER') {
  localStorage.setItem(
    'supportdesk.session',
    JSON.stringify({ token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role } }),
  );
  await TestBed.configureTestingModule({
    imports: [AccountMenu],
    providers: [provideRouter([]), provideHttpClient()],
  }).compileComponents();
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(AccountMenu);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  return { fixture, root, navigate, auth: TestBed.inject(AuthService) };
}

const trigger = (root: HTMLElement) => root.querySelector('.account-trigger') as HTMLButtonElement;

describe('AccountMenu', () => {
  afterEach(() => localStorage.clear());

  it('is closed until the person opens it', async () => {
    const { fixture, root } = await setup();
    expect(root.querySelector('.account-panel')).toBeNull();
    expect(trigger(root).getAttribute('aria-expanded')).toBe('false');

    trigger(root).click();
    fixture.detectChanges();

    expect(root.querySelector('.account-panel')).not.toBeNull();
    expect(trigger(root).getAttribute('aria-expanded')).toBe('true');
    expect(root.textContent).toContain('amira@example.com');
  });

  it('offers the account page to users and to admins', async () => {
    const user = await setup('USER');
    trigger(user.root).click();
    user.fixture.detectChanges();
    expect(user.root.querySelector('a[href="/account"]')).not.toBeNull();

    TestBed.resetTestingModule();
    localStorage.clear();

    const admin = await setup('ADMIN');
    trigger(admin.root).click();
    admin.fixture.detectChanges();
    expect(admin.root.querySelector('a[href="/account"]')).not.toBeNull();
    expect(admin.root.textContent).toContain('Sign out');
  });

  it('signs the person out from the menu', async () => {
    const { fixture, root, auth, navigate } = await setup();
    trigger(root).click();
    fixture.detectChanges();

    const signOut = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Sign out');
    signOut!.click();

    expect(auth.isLoggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('closes on Escape and on a click elsewhere', async () => {
    const { fixture, root } = await setup();
    trigger(root).click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(root.querySelector('.account-panel')).toBeNull();

    trigger(root).click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(root.querySelector('.account-panel')).toBeNull();
  });

  it('lets the person pick System, Light or Dark and remembers the choice', async () => {
    const { fixture, root } = await setup();
    const html = document.documentElement;
    trigger(root).click();
    fixture.detectChanges();

    const choice = (label: string) =>
      Array.from(root.querySelectorAll('.theme-switch button')).find(
        (b) => b.textContent?.trim() === label,
      ) as HTMLButtonElement;

    expect(choice('System').getAttribute('aria-pressed')).toBe('true');

    choice('Dark').click();
    fixture.detectChanges();
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('supportdesk.theme')).toBe('dark');
    expect(choice('Dark').getAttribute('aria-pressed')).toBe('true');

    choice('Light').click();
    expect(html.getAttribute('data-theme')).toBe('light');

    choice('System').click();
    expect(html.hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem('supportdesk.theme')).toBeNull();
  });
});
