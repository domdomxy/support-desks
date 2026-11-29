import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { QuickReplyManager } from './quick-reply-manager';

const url = `${API_URL}/categories/3/quick-replies`;
const reply = (id: number, audience: string, label: string, text: string) => ({ id, categoryId: 3, audience, label, text });

function type(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input'));
}

function buttonWithText(root: ParentNode, text: string): HTMLButtonElement {
  return Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
}

async function setup() {
  await TestBed.configureTestingModule({
    imports: [QuickReplyManager],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(QuickReplyManager);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(`${API_URL}/categories`).flush([
    { id: 2, name: 'Account' },
    { id: 3, name: 'Billing' },
  ]);
  http.expectOne(url).flush([
    reply(1, 'ADMIN', 'Ask for the invoice number', 'Could you tell us the invoice number?'),
    reply(2, 'USER', 'Invoice number', 'The invoice number I am asking about is:'),
    reply(3, 'USER', 'Request a copy', 'Could you please send me a copy of my invoice?'),
  ]);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const columns = () => Array.from(root.querySelectorAll('.qr-col')) as HTMLElement[];
  return { fixture, http, root, columns };
}

describe('QuickReplyManager', () => {
  it('shows the category and one list for support and one for users', async () => {
    const { root, columns } = await setup();
    expect(root.querySelector('h1')?.textContent).toContain('Billing');
    expect(columns().length).toBe(2);
    expect(columns()[0].querySelectorAll('.qr-list li').length).toBe(1);
    expect(columns()[0].textContent).toContain('Ask for the invoice number');
    expect(columns()[1].querySelectorAll('.qr-list li').length).toBe(2);
    expect(columns()[1].textContent).toContain('Request a copy');
  });

  it('adds a reply to the list it was written in', async () => {
    const { fixture, http, columns } = await setup();
    const column = columns()[0];
    type(column.querySelector('input') as HTMLInputElement, 'Refund passed on');
    type(column.querySelector('textarea') as HTMLTextAreaElement, 'We passed your request to billing.');
    fixture.detectChanges();
    (column.querySelector('form.qr-add') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = http.expectOne({ method: 'POST', url });
    expect(req.request.body).toEqual({ audience: 'ADMIN', label: 'Refund passed on', text: 'We passed your request to billing.' });
    req.flush(reply(4, 'ADMIN', 'Refund passed on', 'We passed your request to billing.'));
    fixture.detectChanges();

    expect(columns()[0].querySelectorAll('.qr-list li').length).toBe(2);
    expect(columns()[1].querySelectorAll('.qr-list li').length).toBe(2);
    expect((column.querySelector('input') as HTMLInputElement).value).toBe('');
  });

  it('edits a reply', async () => {
    const { fixture, http, columns } = await setup();
    buttonWithText(columns()[0], 'Edit').click();
    fixture.detectChanges();

    type(columns()[0].querySelector('.qr-edit textarea') as HTMLTextAreaElement, 'Could you tell us the invoice number and date?');
    fixture.detectChanges();
    (columns()[0].querySelector('form.qr-edit') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = http.expectOne({ method: 'PATCH', url: `${url}/1` });
    expect(req.request.body).toEqual({
      audience: 'ADMIN',
      label: 'Ask for the invoice number',
      text: 'Could you tell us the invoice number and date?',
    });
    req.flush(reply(1, 'ADMIN', 'Ask for the invoice number', 'Could you tell us the invoice number and date?'));
    fixture.detectChanges();

    expect(columns()[0].textContent).toContain('invoice number and date');
    expect(columns()[0].querySelector('form.qr-edit')).toBeNull();
  });

  it('asks before deleting a reply', async () => {
    const { fixture, http, columns } = await setup();
    buttonWithText(columns()[1], 'Delete').click();
    fixture.detectChanges();
    http.expectNone({ method: 'DELETE', url: `${url}/2` });

    buttonWithText(columns()[1], 'Yes, delete').click();
    http.expectOne({ method: 'DELETE', url: `${url}/2` }).flush(null);
    fixture.detectChanges();

    expect(columns()[1].querySelectorAll('.qr-list li').length).toBe(1);
  });

  it('shows the reason when the server refuses a reply', async () => {
    const { fixture, http, root, columns } = await setup();
    const column = columns()[1];
    type(column.querySelector('input') as HTMLInputElement, 'Rush');
    type(column.querySelector('textarea') as HTMLTextAreaElement, 'This is urgent.');
    fixture.detectChanges();
    (column.querySelector('form.qr-add') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http
      .expectOne({ method: 'POST', url })
      .flush({ message: 'This reply contains wording that would raise a ticket\'s priority' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(root.querySelector('.alert')?.textContent).toContain('raise a ticket');
    expect(columns()[1].querySelectorAll('.qr-list li').length).toBe(2);
  });
});
