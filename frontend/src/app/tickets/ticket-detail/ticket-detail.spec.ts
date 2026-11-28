import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { Status, TicketDetails } from '../../core/ticket.model';
import { TicketDetail } from './ticket-detail';

function details(status: Status): TicketDetails {
  const now = new Date().toISOString();
  return {
    ticket: {
      id: 14, ownerId: 5, title: 'Database is down', description: 'Timeouts everywhere',
      category: { id: 1, name: 'Technical' }, requesterName: 'Amira', requesterEmail: 'amira@example.com',
      priority: 'CRITICAL', status, archivedByOwner: false, archivedByAdmin: false, deletedByOwner: false, createdAt: now, updatedAt: now,
    },
    history: [],
    allowedTransitions: [],
  };
}

async function setup(status: Status) {
  localStorage.setItem(
    'supportdesk.session',
    JSON.stringify({ token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER' } }),
  );
  await TestBed.configureTestingModule({
    imports: [TicketDetail],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '14' }) } } },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(TicketDetail);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  http.expectOne(`${API_URL}/tickets/14`).flush(details(status));
  fixture.detectChanges();
  http.match(`${API_URL}/tickets/14/messages`).forEach((r) => r.flush([]));
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('TicketDetail status track', () => {
  afterEach(() => localStorage.clear());

  it('shows the four steps of the workflow in order', async () => {
    const root = await setup('NEW');
    const steps = Array.from(root.querySelectorAll('.status-track li')).map((li) => li.textContent?.trim());
    expect(steps).toEqual(['new', 'in progress', 'resolved', 'closed']);
  });

  it('marks earlier steps done, the current step current, and the rest todo', async () => {
    const root = await setup('RESOLVED');
    const classes = Array.from(root.querySelectorAll('.status-track li')).map((li) => li.className);
    expect(classes).toEqual(['done', 'done', 'current', 'todo']);
  });

  it('tells assistive technology which step is current', async () => {
    const root = await setup('IN_PROGRESS');
    const current = root.querySelectorAll('.status-track li[aria-current="step"]');
    expect(current.length).toBe(1);
    expect(current[0].textContent?.trim()).toBe('in progress');
  });

  it('shows the ticket number', async () => {
    const root = await setup('NEW');
    expect(root.querySelector('.ticket-id')?.textContent).toContain('#14');
  });

  it('searches inside the ticket: marks the description and filters the conversation', async () => {
    const root = await setup('NEW');
    const input = root.querySelector('#ticket-search') as HTMLInputElement;
    input.value = 'timeouts';
    input.dispatchEvent(new Event('input'));
    TestBed.inject(ApplicationRef).tick();

    expect(root.querySelector('.description mark')?.textContent).toBe('Timeouts');
    expect(root.querySelector('.search-status')?.textContent).toContain('matching “timeouts”');
    TestBed.inject(HttpTestingController).match(() => true);
  });
});
