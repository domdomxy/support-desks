import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ChatDockService } from '../../core/chat-dock.service';
import { API_URL } from '../../core/config';
import { Ticket } from '../../core/ticket.model';
import { ChatDock } from './chat-dock';

const session = {
  token: 'x',
  user: { id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER' },
};

const ticket: Ticket = {
  id: 7,
  ownerId: 5,
  title: 'Printer is broken',
  description: 'It does not print',
  category: { id: 1, name: 'Technical' },
  requesterName: 'Amira',
  requesterEmail: 'amira@example.com',
  priority: 'MEDIUM',
  status: 'NEW',
  archivedByOwner: false, archivedByAdmin: false,
  deletedByOwner: false,
  createdAt: '2026-11-28T10:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
};

describe('ChatDock', () => {
  beforeEach(async () => {
    localStorage.setItem('supportdesk.session', JSON.stringify(session));
    await TestBed.configureTestingModule({
      imports: [ChatDock],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => localStorage.clear());

  it('shows the ticket and a link to the full ticket page, and can be minimized', () => {
    const dock = TestBed.inject(ChatDockService);
    dock.open(ticket);

    const fixture = TestBed.createComponent(ChatDock);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Printer is broken');
    const more = root.querySelector('a.chat-more') as HTMLAnchorElement;
    expect(more.getAttribute('href')).toBe('/tickets/7');
    expect(root.querySelector('app-ticket-messages')).not.toBeNull();

    dock.toggle(7);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();
    expect(root.querySelector('a.chat-more')).toBeNull();
    expect(root.querySelector('app-ticket-messages')).toBeNull();

    TestBed.inject(HttpTestingController).match(() => true); // pending polls are not the point here
  });

  it('asks the API for the current ticket so the status is not stale', () => {
    const dock = TestBed.inject(ChatDockService);
    dock.open(ticket);
    const fixture = TestBed.createComponent(ChatDock);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_URL}/tickets/7`).flush({
      ticket: { ...ticket, status: 'CLOSED' },
      history: [],
      allowedTransitions: [],
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('closed');
    http.match(() => true);
  });

  it('shows the ticket category in the header', () => {
    const dock = TestBed.inject(ChatDockService);
    dock.open(ticket);
    const fixture = TestBed.createComponent(ChatDock);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Technical');
    TestBed.inject(HttpTestingController).match(() => true);
  });
});
