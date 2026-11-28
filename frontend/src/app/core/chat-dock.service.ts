import { Injectable, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { Ticket } from './ticket.model';

export interface Dock {
  /** The ticket as it was when the window was opened. */
  ticket: Ticket;
  minimized: boolean;
}

const DOCK_WIDTH = 350;
const DOCK_GAP = 12;
const MAX_ADMIN_DOCKS = 4;

/**
 * Which chat windows are open at the bottom right of the screen.
 * An admin can keep several open at once (as many as fit on the screen); a user has one.
 * They live here, not in a page, so they stay open while you move around the app.
 */
@Injectable({ providedIn: 'root' })
export class ChatDockService {
  private readonly auth = inject(AuthService);

  /** Oldest first. The newest window is shown on the left of the others. */
  readonly docks = signal<Dock[]>([]);

  constructor() {
    // Never leave one person's chats on screen for the next person to sign in.
    effect(() => {
      if (!this.auth.user()) this.closeAll();
    });
  }

  open(ticket: Ticket): void {
    const alreadyOpen = this.docks().some((d) => d.ticket.id === ticket.id);
    if (alreadyOpen) {
      // opening again brings it back up
      this.docks.update((list) => list.map((d) => (d.ticket.id === ticket.id ? { ticket, minimized: false } : d)));
      return;
    }
    this.docks.update((list) => [...list, { ticket, minimized: false }].slice(-this.limit()));
  }

  toggle(ticketId: number): void {
    this.docks.update((list) => list.map((d) => (d.ticket.id === ticketId ? { ...d, minimized: !d.minimized } : d)));
  }

  expand(ticketId: number): void {
    if (!this.docks().some((d) => d.ticket.id === ticketId && d.minimized)) return;
    this.docks.update((list) => list.map((d) => (d.ticket.id === ticketId ? { ...d, minimized: false } : d)));
  }

  close(ticketId: number): void {
    this.docks.update((list) => list.filter((d) => d.ticket.id !== ticketId));
  }

  closeAll(): void {
    if (this.docks().length > 0) this.docks.set([]);
  }

  /** Admins get as many windows as fit side by side (at most four); users get one. */
  private limit(): number {
    if (!this.auth.isAdmin()) return 1;
    const fit = Math.floor((window.innerWidth - 16) / (DOCK_WIDTH + DOCK_GAP));
    return Math.min(MAX_ADMIN_DOCKS, Math.max(1, fit));
  }
}
