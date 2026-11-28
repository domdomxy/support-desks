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

describe('TicketForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TicketForm],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('needs a category before it sends anything', () => {
    const fixture = TestBed.createComponent(TicketForm);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    type(root.querySelector('input') as HTMLInputElement, 'Printer is broken');
    type(root.querySelector('textarea') as HTMLTextAreaElement, 'It does not print anything');
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.textContent).toContain('Choose a category.');
    TestBed.inject(HttpTestingController).expectNone(`${API_URL}/tickets`);
  });

  it('sends the chosen category with the ticket', () => {
    const fixture = TestBed.createComponent(TicketForm);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    type(root.querySelector('input') as HTMLInputElement, 'Printer is broken');
    type(root.querySelector('select') as HTMLSelectElement, 'BILLING');
    type(root.querySelector('textarea') as HTMLTextAreaElement, 'It does not print anything');
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets`);
    expect(req.request.body).toEqual({
      title: 'Printer is broken',
      description: 'It does not print anything',
      category: 'BILLING',
    });
  });
});
