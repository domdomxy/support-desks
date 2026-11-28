import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ChatDockService } from './chat-dock.service';
import { Ticket } from './ticket.model';

const session = {
  token: 'x',
  user: { id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER' },
};

const ticket = { id: 7, title: 'Printer is broken' } as Ticket;

describe('ChatDockService', () => {
  beforeEach(() => {
    localStorage.setItem('supportdesk.session', JSON.stringify(session));
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
  });

  afterEach(() => localStorage.clear());

  it('opens, minimizes and closes', () => {
    const dock = TestBed.inject(ChatDockService);
    dock.open(ticket);
    expect(dock.ticket()?.id).toBe(7);

    dock.toggle();
    expect(dock.minimized()).toBe(true);

    dock.open(ticket); // opening again brings it back up
    expect(dock.minimized()).toBe(false);

    dock.close();
    expect(dock.ticket()).toBeNull();
  });

  it('closes only when the full page is for the same ticket', () => {
    const dock = TestBed.inject(ChatDockService);
    dock.open(ticket);

    dock.closeIfOpenFor(8);
    expect(dock.ticket()).not.toBeNull();

    dock.closeIfOpenFor(7);
    expect(dock.ticket()).toBeNull();
  });
});
