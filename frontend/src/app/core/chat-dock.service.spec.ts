import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ChatDockService } from './chat-dock.service';
import { Ticket } from './ticket.model';

function sessionFor(role: 'USER' | 'ADMIN') {
  return { token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role } };
}

const ticket = (id: number) => ({ id, title: `Ticket ${id}` }) as Ticket;

function setup(role: 'USER' | 'ADMIN', width = 1600) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  localStorage.setItem('supportdesk.session', JSON.stringify(sessionFor(role)));
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
  return TestBed.inject(ChatDockService);
}

describe('ChatDockService', () => {
  afterEach(() => localStorage.clear());

  it('opens, minimizes and closes', () => {
    const dock = setup('USER');
    dock.open(ticket(7));
    expect(dock.docks().map((d) => d.ticket.id)).toEqual([7]);

    dock.toggle(7);
    expect(dock.docks()[0].minimized).toBe(true);

    dock.open(ticket(7)); // opening again brings it back up, without a second window
    expect(dock.docks().length).toBe(1);
    expect(dock.docks()[0].minimized).toBe(false);

    dock.close(7);
    expect(dock.docks()).toEqual([]);
  });

  it('gives a user one window: opening another replaces it', () => {
    const dock = setup('USER');
    dock.open(ticket(7));
    dock.open(ticket(8));
    expect(dock.docks().map((d) => d.ticket.id)).toEqual([8]);
  });

  it('lets an admin keep several windows open, and minimize or close each on its own', () => {
    const dock = setup('ADMIN');
    dock.open(ticket(1));
    dock.open(ticket(2));
    dock.open(ticket(3));
    expect(dock.docks().map((d) => d.ticket.id)).toEqual([1, 2, 3]);

    dock.toggle(2);
    expect(dock.docks().map((d) => d.minimized)).toEqual([false, true, false]);

    dock.close(1);
    expect(dock.docks().map((d) => d.ticket.id)).toEqual([2, 3]);
  });

  it('expands a minimized dock without touching other minimized docks', () => {
    const dock = setup('ADMIN');
    dock.open(ticket(1));
    dock.open(ticket(2));
    dock.toggle(1);
    dock.toggle(2);
    expect(dock.docks().map((d) => d.minimized)).toEqual([true, true]);

    dock.expand(1);
    expect(dock.docks().map((d) => d.minimized)).toEqual([false, true]);

    dock.expand(999); // unknown dock is a no-op
    expect(dock.docks().map((d) => d.minimized)).toEqual([false, true]);
  });

  it('never opens more windows than fit on the screen', () => {
    const dock = setup('ADMIN', 1600);
    [1, 2, 3, 4, 5].forEach((id) => dock.open(ticket(id)));
    expect(dock.docks().map((d) => d.ticket.id)).toEqual([2, 3, 4, 5]); // the oldest makes room

    TestBed.resetTestingModule();
    const narrow = setup('ADMIN', 600);
    narrow.open(ticket(1));
    narrow.open(ticket(2));
    expect(narrow.docks().map((d) => d.ticket.id)).toEqual([2]);
  });
});
