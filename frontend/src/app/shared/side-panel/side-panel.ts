import { Component, ElementRef, OnDestroy, afterNextRender, input, output, viewChild } from '@angular/core';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let nextId = 0;

/**
 * A panel that slides in from the right over the page, for a short task that should not take you away from it.
 *
 * Put it in an @if so it exists only while it is open: it takes the focus when it appears, keeps Tab inside
 * itself, closes on Escape or with its close button (it emits `closed`; the parent removes it), and gives the focus
 * back to what had it before. A click on the dimmed page does not close it, so a half-written form is not lost by accident.
 */
@Component({
  selector: 'app-side-panel',
  templateUrl: './side-panel.html',
  host: { '(document:keydown.escape)': 'close()' },
})
export class SidePanel implements OnDestroy {
  readonly heading = input.required<string>();
  readonly closed = output<void>();

  protected readonly titleId = `side-panel-title-${nextId++}`;
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  constructor() {
    document.body.classList.add('panel-open'); // the page behind does not scroll
    afterNextRender(() => this.focusFirstField());
  }

  ngOnDestroy(): void {
    document.body.classList.remove('panel-open');
    this.opener?.focus();
  }

  protected close(): void {
    this.closed.emit();
  }

  /** Keeps Tab and Shift+Tab going round inside the panel. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(this.panel().nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === this.panel().nativeElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusFirstField(): void {
    const root = this.panel().nativeElement;
    const target =
      root.querySelector<HTMLElement>('.panel-body input:not([disabled]), .panel-body select:not([disabled]), .panel-body textarea:not([disabled])') ??
      root.querySelector<HTMLElement>('.panel-close') ??
      root;
    target.focus();
  }
}
