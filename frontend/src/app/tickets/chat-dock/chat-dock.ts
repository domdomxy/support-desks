import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Dock, ChatDockService } from '../../core/chat-dock.service';
import { Ticket, categoryLabel, statusLabel } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';
import { TicketMessages } from '../ticket-messages/ticket-messages';

/** A small chat window for one ticket. The full ticket page is one click away. */
@Component({
  selector: 'app-chat-dock',
  imports: [RouterLink, TicketMessages],
  templateUrl: './chat-dock.html',
})
export class ChatDock {
  private readonly api = inject(TicketService);
  private readonly fresh = signal<Ticket | null>(null);

  readonly dock = input.required<Dock>();

  protected readonly chat = inject(ChatDockService);
  protected readonly isAdmin = inject(AuthService).isAdmin;
  protected readonly label = statusLabel;
  protected readonly categoryLabel = categoryLabel;

  /** The ticket from the server when it has arrived, otherwise the row it was opened from. */
  protected readonly ticket = computed(() => {
    const opened = this.dock().ticket;
    const latest = this.fresh();
    return latest && latest.id === opened.id ? latest : opened;
  });

  constructor() {
    // The list row can be out of date (the status may have changed), so ask for the current ticket.
    effect(() => {
      const id = this.dock().ticket.id;
      this.api.get(id).subscribe({
        next: (details) => this.fresh.set(details.ticket),
        error: () => {
          // the row we already have is enough to show the chat
        },
      });
    });
  }
}
