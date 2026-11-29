import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { API_URL } from '../../core/config';
import { ConversationService } from '../../core/conversation.service';
import { Status, TicketDetails } from '../../core/ticket.model';
import { TicketDetail } from './ticket-detail';

function details(status: Status, allowedTransitions: Status[] = [], deletedByOwner = false): TicketDetails {
  const now = new Date().toISOString();
  return {
    ticket: {
      id: 14, ownerId: 5, title: 'Database is down', description: 'Timeouts everywhere',
      category: { id: 1, name: 'Technical' }, requesterName: 'Amira', requesterEmail: 'amira@example.com',
      priority: 'CRITICAL', status, archivedByOwner: false, archivedByAdmin: deletedByOwner, deletedByOwner, createdAt: now, updatedAt: now,
    },
    history: [],
    allowedTransitions,
  };
}

async function open(status: Status, role: 'USER' | 'ADMIN' = 'USER', allowed: Status[] = [], deleted = false) {
  localStorage.setItem(
    'supportdesk.session',
    JSON.stringify({ token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role } }),
  );
  await TestBed.configureTestingModule({
    imports: [TicketDetail],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap({ id: '14' }) }, paramMap: of(convertToParamMap({ id: '14' })) },
      },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(TicketDetail);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  http.expectOne(`${API_URL}/tickets/14`).flush(details(status, allowed, deleted));
  fixture.detectChanges();
  http.match(`${API_URL}/tickets/14/messages`).forEach((r) => r.flush([]));
  fixture.detectChanges();
  return { fixture, http, root: fixture.nativeElement as HTMLElement };
}

async function setup(status: Status) {
  return (await open(status)).root;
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

  it('fetches the conversation again after a status change, so an automated message shows at once', async () => {
    const { fixture, http, root } = await open('RESOLVED', 'ADMIN', ['CLOSED']);

    const close = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes('Move to closed'));
    (close as HTMLButtonElement).click();
    http.expectOne({ method: 'PATCH', url: `${API_URL}/tickets/14/status` }).flush(details('CLOSED').ticket);
    http.expectOne(`${API_URL}/tickets/14`).flush(details('CLOSED'));

    // closing makes the server add an automated message: it is asked for now, not at the next poll
    http.expectOne(`${API_URL}/tickets/14/messages`).flush([
      { id: 9, ticketId: 14, authorId: 0, authorName: 'Support desk', authorRole: 'ADMIN', body: 'Support has closed this ticket.', automated: true, createdAt: new Date().toISOString() },
    ]);
    fixture.detectChanges();
    expect(root.querySelector('.message.automated')?.textContent).toContain('Support has closed this ticket.');
  });
});

describe('TicketDetail for a ticket its requester deleted', () => {
  afterEach(() => localStorage.clear());

  it('gives the admin nothing to change: no status buttons, no priority, no way to write', async () => {
    const { root } = await open('NEW', 'ADMIN', [], true);

    expect(root.textContent).toContain('Deleted by requester');
    expect(root.textContent).toContain('The requester deleted this ticket. It is kept in the archive, read-only.');
    expect(root.textContent).not.toContain('Move to');
    expect(root.querySelector('#ticket-priority')).toBeNull();
    expect(root.querySelector('form textarea')).toBeNull();
    expect(root.textContent).toContain('The requester deleted this ticket, so it is read-only.');
  });

  it('still shows the admin everything to read', async () => {
    const { root } = await open('NEW', 'ADMIN', [], true);

    expect(root.querySelector('h1')?.textContent).toContain('Database is down');
    expect(root.textContent).toContain('Timeouts everywhere');
    expect(root.textContent).toContain('amira@example.com');
  });

  it('keeps the controls for a ticket that was not deleted', async () => {
    const { root } = await open('NEW', 'ADMIN', ['IN_PROGRESS'], false);

    expect(root.textContent).toContain('Move to');
    expect(root.querySelector('#ticket-priority')).not.toBeNull();
    expect(root.textContent).not.toContain('Deleted by requester');
  });
});

describe('TicketDetail attachments', () => {
  afterEach(() => localStorage.clear());

  it('shows nothing under the description when the ticket has no pictures or videos', async () => {
    const { root } = await open('NEW');
    expect(root.querySelector('.ticket-attachments')).toBeNull();
  });

  it('shows the pictures and videos of the conversation right under the description', async () => {
    const { fixture, http, root } = await open('NEW');
    const now = new Date().toISOString();
    const file = (id: number, name: string, contentType: string) => ({
      id, ticketId: 14, messageId: 1, originalFilename: name, contentType, sizeBytes: 10, createdAt: now,
    });
    TestBed.inject(ConversationService).refresh(14);
    const reply = [
      {
        id: 1, ticketId: 14, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: '', automated: false, createdAt: now,
        attachments: [file(1, 'shot.png', 'image/png'), file(2, 'clip.mp4', 'video/mp4')],
      },
    ];
    http.match(`${API_URL}/tickets/14/messages`).forEach((r) => r.flush(reply));
    fixture.detectChanges();
    http.match(`${API_URL}/tickets/14/attachments/1`).forEach((r) => r.flush(new Blob(['x'], { type: 'image/png' })));
    http.match(`${API_URL}/tickets/14/attachments/2`).forEach((r) => r.flush(new Blob(['x'], { type: 'video/mp4' })));
    fixture.detectChanges();

    const section = root.querySelector('.ticket-attachments');
    expect(section).not.toBeNull();
    expect(section?.parentElement?.previousElementSibling?.classList.contains('description')).toBe(true);
    expect(section?.querySelectorAll('.gallery-item').length).toBe(2);
    expect(section?.querySelector('img')).not.toBeNull();
    expect(section?.querySelector('video')).not.toBeNull();
  });
});
