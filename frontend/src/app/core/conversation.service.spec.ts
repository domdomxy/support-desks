import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from './config';
import { ConversationService } from './conversation.service';
import { TicketMessage } from './ticket.model';

const message = (id: number, body: string): TicketMessage => ({
  id,
  ticketId: 7,
  authorId: 5,
  authorName: 'Amira',
  authorRole: 'USER',
  body,
  automated: false,
  createdAt: '2026-11-28T10:00:00Z',
});

describe('ConversationService', () => {
  let service: ConversationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ConversationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.match(() => true));

  it('shares one list between every view of the same ticket, with a single poll', async () => {
    const dockView = service.watch(7);
    const pageView = service.watch(7);
    await new Promise((r) => setTimeout(r, 20));

    http.expectOne(`${API_URL}/tickets/7/messages`).flush([message(1, 'Hello')]); // one poll, not two
    expect(dockView.messages().length).toBe(1);
    expect(pageView.messages()).toBe(dockView.messages());

    service.unwatch(7);
    service.unwatch(7);
  });

  it('puts a sent message into the shared list at once, so both views show it', async () => {
    const dockView = service.watch(7);
    const pageView = service.watch(7);
    await new Promise((r) => setTimeout(r, 20));
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([message(1, 'Hello')]);

    service.send(7, 'From the dock').subscribe();
    http.expectOne({ method: 'POST', url: `${API_URL}/tickets/7/messages` }).flush(message(2, 'From the dock'));

    expect(dockView.messages().map((m) => m.body)).toEqual(['Hello', 'From the dock']);
    expect(pageView.messages().map((m) => m.body)).toEqual(['Hello', 'From the dock']);

    service.unwatch(7);
    service.unwatch(7);
  });

  it('does not lose a just-sent message when a slightly older poll answer arrives', async () => {
    const view = service.watch(7);
    await new Promise((r) => setTimeout(r, 20));
    const poll = http.expectOne(`${API_URL}/tickets/7/messages`); // answer still on its way

    service.send(7, 'Quick one').subscribe();
    http.expectOne({ method: 'POST', url: `${API_URL}/tickets/7/messages` }).flush(message(2, 'Quick one'));
    poll.flush([message(1, 'Hello')]); // was read before the new message existed

    expect(view.messages().map((m) => m.id)).toEqual([1, 2]);
    service.unwatch(7);
  });

  it('stops polling when the last view leaves', async () => {
    service.watch(7);
    service.unwatch(7);
    await new Promise((r) => setTimeout(r, 20));
    http.expectNone(`${API_URL}/tickets/7/messages`);
  });

  it('asks for the newest messages right away when told something happened, and adds only the new ones', async () => {
    const view = service.watch(7);
    expect(view.loaded()).toBe(false);
    await new Promise((r) => setTimeout(r, 20));
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([message(1, 'Hello')]);
    expect(view.loaded()).toBe(true);

    service.refresh(7);
    http
      .expectOne(`${API_URL}/tickets/7/messages`)
      .flush([message(1, 'Hello'), { ...message(2, 'Support has closed this ticket.'), automated: true }]);

    expect(view.messages().map((m) => m.body)).toEqual(['Hello', 'Support has closed this ticket.']);

    service.refresh(99); // nobody has that conversation open: nothing is requested
    http.expectNone(`${API_URL}/tickets/99/messages`);

    service.unwatch(7);
  });
});
