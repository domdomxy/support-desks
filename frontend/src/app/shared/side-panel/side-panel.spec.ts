import { ApplicationRef, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SidePanel } from './side-panel';

@Component({
  imports: [SidePanel],
  template: `
    <button id="opener" type="button" (click)="open.set(true)">Open</button>
    @if (open()) {
      <app-side-panel heading="Create ticket" (closed)="closes.update((n) => n + 1)">
        <input id="first" />
        <button id="last" type="button">Last</button>
      </app-side-panel>
    }
  `,
})
class Host {
  readonly open = signal(false);
  readonly closes = signal(0);
}

async function openPanel() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const opener = root.querySelector('#opener') as HTMLButtonElement;
  opener.focus();
  opener.click();
  fixture.detectChanges();
  await fixture.whenStable();
  TestBed.inject(ApplicationRef).tick();
  return { fixture, root, opener, host: fixture.componentInstance };
}

const press = (key: string, shiftKey = false) =>
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));

describe('SidePanel', () => {
  it('is a labelled dialog with the heading and the content inside', async () => {
    const { root } = await openPanel();
    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;

    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(root.querySelector(`#${dialog.getAttribute('aria-labelledby')}`)?.textContent).toContain('Create ticket');
    expect(dialog.querySelector('#first')).not.toBeNull();
  });

  it('puts the focus on the first field and stops the page behind from scrolling', async () => {
    const { root } = await openPanel();
    expect(document.activeElement).toBe(root.querySelector('#first'));
    expect(document.body.classList.contains('panel-open')).toBe(true);
  });

  it('closes with Escape and with the close button, but not with a click on the dimmed page', async () => {
    const { fixture, root, host } = await openPanel();

    (root.querySelector('.panel-backdrop') as HTMLElement).click();
    expect(host.closes()).toBe(0);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(host.closes()).toBe(1);

    (root.querySelector('.panel-close') as HTMLButtonElement).click();
    expect(host.closes()).toBe(2);
    fixture.detectChanges();
  });

  it('keeps Tab inside the panel by going round', async () => {
    const { root } = await openPanel();
    (root.querySelector('#last') as HTMLElement).focus();
    press('Tab');
    expect(document.activeElement).toBe(root.querySelector('.panel-close')); // the first control of the panel

    press('Tab', true); // Shift+Tab from the first control goes to the last
    expect(document.activeElement).toBe(root.querySelector('#last'));
  });

  it('gives the focus back and lets the page scroll again when it goes away', async () => {
    const { fixture, root, opener, host } = await openPanel();

    host.open.set(false);
    fixture.detectChanges();

    expect(root.querySelector('app-side-panel')).toBeNull();
    expect(document.body.classList.contains('panel-open')).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});
