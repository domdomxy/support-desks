import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { TicketForm } from './ticket-form';

function type(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input'));
}

const categories = [
  { id: 1, name: 'Technical' },
  { id: 2, name: 'Billing' },
];

function create() {
  const fixture = TestBed.createComponent(TicketForm);
  fixture.detectChanges();
  TestBed.inject(HttpTestingController).expectOne(`${API_URL}/categories`).flush(categories);
  fixture.detectChanges();
  return fixture;
}

describe('TicketForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TicketForm],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('needs a category before it sends anything', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    type(root.querySelector('input') as HTMLInputElement, 'Printer is broken');
    type(root.querySelector('textarea') as HTMLTextAreaElement, 'It does not print anything');
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.textContent).toContain('Choose a category.');
    TestBed.inject(HttpTestingController).expectNone(`${API_URL}/tickets`);
  });

  it('sends the id of the chosen category with the ticket', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(Array.from(root.querySelectorAll('option')).map((o) => o.textContent?.trim())).toContain('Billing');

    type(root.querySelector('input') as HTMLInputElement, 'Printer is broken');
    const select = root.querySelector('select') as HTMLSelectElement;
    select.selectedIndex = Array.from(select.options).findIndex((o) => o.textContent?.trim() === 'Billing');
    select.dispatchEvent(new Event('change'));
    type(root.querySelector('textarea') as HTMLTextAreaElement, 'It does not print anything');
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets`);
    expect(req.request.body).toEqual({
      title: 'Printer is broken',
      description: 'It does not print anything',
      categoryId: 2,
    });
  });

  it('tells its parent about the created ticket, without going to another page', () => {
    const fixture = create();
    const created: unknown[] = [];
    fixture.componentInstance.created.subscribe((t) => created.push(t));
    const root = fixture.nativeElement as HTMLElement;

    type(root.querySelector('input') as HTMLInputElement, 'Printer is broken');
    const select = root.querySelector('select') as HTMLSelectElement;
    select.selectedIndex = Array.from(select.options).findIndex((o) => o.textContent?.trim() === 'Billing');
    select.dispatchEvent(new Event('change'));
    type(root.querySelector('textarea') as HTMLTextAreaElement, 'It does not print anything');
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    TestBed.inject(HttpTestingController)
      .expectOne(`${API_URL}/tickets`)
      .flush({ id: 9, title: 'Printer is broken' });
    expect(created).toEqual([{ id: 9, title: 'Printer is broken' }]);
  });

  it('tells its parent when the person cancels', () => {
    const fixture = create();
    let cancelled = 0;
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);

    const cancel = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    );
    cancel?.click();
    expect(cancelled).toBe(1);
  });

  it('submits attachments via the multipart endpoint when files are selected', () => {
    const fixture = create();
    const created: unknown[] = [];
    fixture.componentInstance.created.subscribe((t) => created.push(t));
    const root = fixture.nativeElement as HTMLElement;

    type(root.querySelector('input') as HTMLInputElement, 'Printer is broken');
    const select = root.querySelector('select') as HTMLSelectElement;
    select.selectedIndex = Array.from(select.options).findIndex((o) => o.textContent?.trim() === 'Billing');
    select.dispatchEvent(new Event('change'));
    type(root.querySelector('textarea') as HTMLTextAreaElement, 'It does not print anything');

    const fileInput = root.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['img-bytes'], 'error.png', { type: 'image/png' });
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(root.querySelector('.pending-attachments')?.textContent).toContain('error.png');

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const req = TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets/with-attachments`);
    expect(req.request.body instanceof FormData).toBe(true);
    req.flush({ id: 12, title: 'Printer is broken' });
    expect(created).toEqual([{ id: 12, title: 'Printer is broken' }]);
  });

  it('lists each selected file with its size and lets the person remove it', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const fileInput = root.querySelector('input[type="file"]') as HTMLInputElement;
    const files = [
      new File(['abcd'], 'clip.mp4', { type: 'video/mp4' }),
      new File(['xyz'], 'screen.gif', { type: 'image/gif' }),
    ];
    Object.defineProperty(fileInput, 'files', { value: files, configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const rows = root.querySelectorAll('.attachment-row');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('clip.mp4');
    expect(rows[0].textContent).toContain('MP4');
    expect(root.querySelector('.attachment-count')?.textContent).toContain('2 of 5');

    (rows[0].querySelector('.remove-attachment') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.attachment-row').length).toBe(1);
    expect(root.querySelector('.attachment-row')?.textContent).toContain('screen.gif');
  });

  it('only offers images and videos in the file picker', () => {
    const fixture = create();
    const fileInput = (fixture.nativeElement as HTMLElement).querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.accept).toContain('image/png');
    expect(fileInput.accept).toContain('video/mp4');
    expect(fileInput.accept).not.toContain('pdf');
  });

  it('refuses any file that is not an image or a video and tells why', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const fileInput = root.querySelector('input[type="file"]') as HTMLInputElement;
    const files = [
      new File(['img'], 'ok.png', { type: 'image/png' }),
      new File(['abcd'], 'notes.pdf', { type: 'application/pdf' }),
    ];
    Object.defineProperty(fileInput, 'files', { value: files, configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // nothing is selected, not even the allowed picture of the same selection
    expect(root.querySelectorAll('.attachment-row').length).toBe(0);
    expect(root.textContent).toContain('"notes.pdf" cannot be attached');
  });
});
