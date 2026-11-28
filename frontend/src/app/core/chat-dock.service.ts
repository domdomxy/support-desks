import { Injectable, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { Ticket } from './ticket.model';

/**
 * Which ticket's chat window is open at the bottom right of the screen.
 * One window at a time. It lives here, not in a page, so it stays open while you move around the app.
 */
@Injectable({ providedIn: 'root' })
export class ChatDockService {
  /** The ticket being chatted about, as it was when the window was opened. Null when closed. */
  readonly ticket = signal<Ticket | null>(null);
  readonly minimized = signal(false);

  constructor() {
    const auth = inject(AuthService);
    // Never leave one person's chat on screen for the next person to sign in.
    effect(() => {
      if (!auth.user()) this.close();
    });
  }

  open(ticket: Ticket): void {
    this.ticket.set(ticket);
    this.minimized.set(false);
  }

  toggle(): void {
    this.minimized.update((value) => !value);
  }

  close(): void {
    this.ticket.set(null);
    this.minimized.set(false);
  }

  /** Used by the full ticket page, which already shows the conversation. */
  closeIfOpenFor(ticketId: number): void {
    if (this.ticket()?.id === ticketId) this.close();
  }
}
