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
});
