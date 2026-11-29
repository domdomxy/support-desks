import { Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { TrustedHostsService } from '../../core/trusted-hosts.service';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled])';

interface Pending {
  href: string;
  hostname: string;
  target: string;
}

/**
 * Stops every plain click on a link that would take the person off Support desk and asks "Leaving
 * Support desk?" before going. Mounted once in the app shell.
 *
 * It listens for clicks on the whole document (in the capture phase, so it runs before any handler on
 * the link itself) instead of fixing every place a link can appear: ticket text, messages and anything
 * added later render plain <a> elements, and this catches them all.
 *
 * "External" means an http(s) address on a different host. Relative links, mailto:/tel:, blob: downloads and
 * same-site links go straight through, and so do ctrl/cmd/shift/middle-clicks: opening in a background tab is a
 * deliberate gesture, not a plain click.
 *
 * A site the person ticked "Trust links from ... from now on" for skips the prompt. That list lives on their
 * account (see TrustedHostsService) and can be revoked from the Account page.
 */
@Component({
  selector: 'app-external-link-guard',
  templateUrl: './external-link-guard.html',
  host: { '(document:keydown.escape)': 'cancel()' },
})
export class ExternalLinkGuard {
  private readonly auth = inject(AuthService);
  private readonly trusted = inject(TrustedHostsService);
  private readonly injector = inject(Injector);

  protected readonly pending = signal<Pending | null>(null);
  protected readonly trustChecked = signal(false);

  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');
  private opener: HTMLElement | null = null;

  constructor() {
    const onClick = (event: MouseEvent) => this.onClick(event);
    document.addEventListener('click', onClick, true);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('click', onClick, true));
  }

  /** Only a signed-in person has an account to remember a trusted site on. */
  protected canTrust(): boolean {
    return this.auth.isLoggedIn();
  }

  protected cancel(): void {
    if (!this.pending()) return;
    this.pending.set(null);
    this.opener?.focus();
    this.opener = null;
  }

  protected confirm(): void {
    const target = this.pending();
    if (!target) return;

    if (this.canTrust() && this.trustChecked() && !this.trusted.isTrusted(target.hostname)) {
      // Best effort: if saving fails the site is simply not trusted, and the prompt asks again next time.
      this.trusted.trust(target.hostname).subscribe({ error: () => undefined });
    }

    window.open(target.href, target.target, 'noopener,noreferrer');
    this.cancel();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const root = this.dialog()?.nativeElement;
    if (!root) return;
    const focusable = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private onClick(event: MouseEvent): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;

    let url: URL;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch {
      return; // not an address, so there is nothing to check
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') return; // mailto:, tel:, blob: ...
    if (url.hostname === window.location.hostname) return; // this site
    if (this.trusted.isTrusted(url.hostname)) return; // trusted: go straight there

    event.preventDefault();
    event.stopPropagation();

    this.opener = anchor;
    this.trustChecked.set(false);
    this.pending.set({ href: url.href, hostname: url.hostname, target: anchor.target || '_blank' });
    afterNextRender(() => this.dialog()?.nativeElement.querySelector<HTMLElement>('[data-autofocus]')?.focus(), {
      injector: this.injector,
    });
  }

}
