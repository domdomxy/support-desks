import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { ExternalLinkGuard } from './external-link-guard';

async function setup(user: object | null = { id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER', trustedHosts: [] }) {
  if (user) localStorage.setItem('supportdesk.session', JSON.stringify({ token: 'x', user }));
  await TestBed.configureTestingModule({
    imports: [ExternalLinkGuard],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();

  const fixture = TestBed.createComponent(ExternalLinkGuard);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController), root: fixture.nativeElement as HTMLElement };
}

/** Puts a link on the page and clicks it; returns whether the browser would still have followed it. */
function click(href: string, init: MouseEventInit = {}): boolean {
  const a = document.createElement('a');
  a.href = href;
  document.body.appendChild(a);
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  a.dispatchEvent(event);
  a.remove();
  return !event.defaultPrevented;
}

describe('ExternalLinkGuard', () => {
  let open: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    open = vi.spyOn(window, 'open').mockReturnValue(null);
  });
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('asks before leaving for another site, and shows where the link really goes', async () => {
    const { fixture, root } = await setup();

    expect(click('https://example.com/page?x=1')).toBe(false);
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(root.textContent).toContain('Leaving Support desk?');
    expect(root.querySelector('.link-guard-host')?.textContent).toBe('example.com');
    expect(root.querySelector('.link-guard-url')?.textContent).toBe('https://example.com/page?x=1');
    expect(open).not.toHaveBeenCalled();
  });

  it('opens the site in a new tab, with no opener, only after the person confirms', async () => {
    const { fixture, root } = await setup();
    click('https://example.com/');
    fixture.detectChanges();

    (root.querySelector('.btn.primary') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(open).toHaveBeenCalledWith('https://example.com/', '_blank', 'noopener,noreferrer');
    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('stays on the page when the person cancels', async () => {
    const { fixture, root } = await setup();
    click('https://example.com/');
    fixture.detectChanges();

    (root.querySelector('[data-autofocus]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(open).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('lets same-site links, mail links and modified clicks through untouched', async () => {
    const { fixture, root } = await setup();

    expect(click(`${window.location.origin}/tickets/3`)).toBe(true);
    expect(click('mailto:support@example.com')).toBe(true);
    expect(click('https://example.com/', { ctrlKey: true })).toBe(true);
    expect(click('https://example.com/', { button: 1 })).toBe(true);
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('skips the prompt for a trusted site, but not for a different one', async () => {
    const { fixture, root } = await setup({
      id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER', trustedHosts: ['docs.example.com'],
    });

    expect(click('https://docs.example.com/guide')).toBe(true);
    expect(click('https://evil.example.com/guide')).toBe(false);
    fixture.detectChanges();
    expect(root.querySelector('.link-guard-host')?.textContent).toBe('evil.example.com');
  });

  it('saves the site on the account when the person ticks the box, and still opens the link', async () => {
    const { fixture, root, http } = await setup();
    click('https://example.com/a');
    fixture.detectChanges();

    (root.querySelector('.check-row input') as HTMLInputElement).click();
    fixture.detectChanges();
    (root.querySelector('.btn.primary') as HTMLButtonElement).click();

    const req = http.expectOne(`${API_URL}/trusted-hosts/example.com`);
    expect(req.request.method).toBe('PUT');
    req.flush({ hosts: ['example.com'] });
    expect(open).toHaveBeenCalled();

    expect(click('https://example.com/other')).toBe(true); // now trusted
  });

  it('does not save anything when the box is left unticked', async () => {
    const { fixture, root, http } = await setup();
    click('https://example.com/a');
    fixture.detectChanges();
    (root.querySelector('.btn.primary') as HTMLButtonElement).click();

    http.expectNone(`${API_URL}/trusted-hosts/example.com`);
    expect(open).toHaveBeenCalled();
  });

  it('offers no "trust" box to someone who is not signed in', async () => {
    const { fixture, root } = await setup(null);
    click('https://example.com/a');
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(root.querySelector('.check-row')).toBeNull();
  });
});
