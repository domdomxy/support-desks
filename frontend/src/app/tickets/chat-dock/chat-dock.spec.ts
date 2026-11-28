import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ChatDockService } from '../../core/chat-dock.service';
import { API_URL } from '../../core/config';
import { ConversationService } from '../../core/conversation.service';
import { Ticket, TicketMessage } from '../../core/ticket.model';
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
      providers: [provideRouter([{ path: 'tickets/:id', children: [] }]), provideHttpClient(), provideHttpClientTesting()],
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

  it('stops being minimized when a new message comes in', async () => {
    const dock = TestBed.inject(ChatDockService);
    const conversations = TestBed.inject(ConversationService);
    const http = TestBed.inject(HttpTestingController);

    dock.open(ticket);
    const fixture = TestBed.createComponent(ChatDock);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));

    // Initial history arrives while open
    const initial: TicketMessage[] = [
      {
        id: 1,
        ticketId: 7,
        authorId: 5,
        authorName: 'Amira',
        authorRole: 'USER',
        body: 'Hello',
        automated: false,
        createdAt: '2026-11-28T10:00:00Z',
      },
    ];
    http.expectOne(`${API_URL}/tickets/7/messages`).flush(initial);
    fixture.detectChanges();

    // User minimizes the dock
    dock.toggle(7);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();
    expect(dock.docks()[0].minimized).toBe(true);

    // Same user's own message (e.g. from the full ticket page) keeps it minimized
    conversations.send(7, 'Adding more info').subscribe();
    http.expectOne({ method: 'POST', url: `${API_URL}/tickets/7/messages` }).flush({
      id: 2,
      ticketId: 7,
      authorId: 5,
      authorName: 'Amira',
      authorRole: 'USER',
      body: 'Adding more info',
      automated: false,
      createdAt: '2026-11-28T10:01:00Z',
    });
    fixture.detectChanges();
    expect(dock.docks()[0].minimized).toBe(true);

    // A reply comes in from support -> dock stops being minimized
    conversations.refresh(7);
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([
      ...initial,
      {
        id: 2,
        ticketId: 7,
        authorId: 5,
        authorName: 'Amira',
        authorRole: 'USER',
        body: 'Adding more info',
        automated: false,
        createdAt: '2026-11-28T10:01:00Z',
      },
      {
        id: 3,
        ticketId: 7,
        authorId: 1,
        authorName: 'Support Admin',
        authorRole: 'ADMIN',
        body: 'We are looking into this',
        automated: false,
        createdAt: '2026-11-28T10:02:00Z',
      },
    ]);
    fixture.detectChanges();

    expect(dock.docks()[0].minimized).toBe(false);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-ticket-messages')).not.toBeNull();
    http.match(() => true);
  });

  it('stays minimized on initial load if minimized before messages arrive', async () => {
    const dock = TestBed.inject(ChatDockService);
    const http = TestBed.inject(HttpTestingController);

    dock.open(ticket);
    dock.toggle(7);
    const fixture = TestBed.createComponent(ChatDock);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));

    http.expectOne(`${API_URL}/tickets/7/messages`).flush([
      {
        id: 1,
        ticketId: 7,
        authorId: 1,
        authorName: 'Support Admin',
        authorRole: 'ADMIN',
        body: 'Existing message',
        automated: false,
        createdAt: '2026-11-28T10:00:00Z',
      },
    ]);
    fixture.detectChanges();

    expect(dock.docks()[0].minimized).toBe(true);
    http.match(() => true);
  });

  it('closes all open docks when clicking View ticket details', async () => {
    localStorage.setItem(
      'supportdesk.session',
      JSON.stringify({ token: 'x', user: { id: 1, name: 'Admin', email: 'admin@supportdesk.local', role: 'ADMIN' } }),
    );
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChatDock],
      providers: [provideRouter([{ path: 'tickets/:id', children: [] }]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const dock = TestBed.inject(ChatDockService);
    dock.open(ticket);
    dock.open({ ...ticket, id: 8, title: 'Another ticket' });
    expect(dock.docks().length).toBe(2);

    const fixture = TestBed.createComponent(ChatDock);
    fixture.componentRef.setInput('dock', dock.docks()[0]);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('a.chat-more') as HTMLAnchorElement).click();
    await fixture.whenStable();

    expect(dock.docks()).toEqual([]);
    expect(TestBed.inject(Router).url).toBe('/tickets/7');
    TestBed.inject(HttpTestingController).match(() => true);
  });
});
