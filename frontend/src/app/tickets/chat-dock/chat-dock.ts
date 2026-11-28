import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Dock, ChatDockService } from '../../core/chat-dock.service';
import { Conversation, ConversationService } from '../../core/conversation.service';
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
  private readonly auth = inject(AuthService);
  private readonly conversations = inject(ConversationService);
  private readonly fresh = signal<Ticket | null>(null);
  private readonly conversation = signal<Conversation | null>(null);
  private readonly ticketId = computed(() => this.dock().ticket.id);

  private initializedForTicketId: number | null = null;
  private knownMessageIds = new Set<number>();

  readonly dock = input.required<Dock>();

  protected readonly chat = inject(ChatDockService);
  protected readonly isAdmin = this.auth.isAdmin;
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
      const id = this.ticketId();
      this.api.get(id).subscribe({
        next: (details) => this.fresh.set(details.ticket),
        error: () => {
          // the row we already have is enough to show the chat
        },
      });
    });

    // Keep watching the conversation even while minimized so incoming messages can expand the dock.
    effect((onCleanup) => {
      const id = this.ticketId();
      untracked(() => {
        this.initializedForTicketId = null;
        this.knownMessageIds = new Set();
        this.conversation.set(this.conversations.watch(id));
      });
      onCleanup(() => this.conversations.unwatch(id));
    });

    effect(() => {
      const id = this.ticketId();
      const conv = this.conversation();
      if (!conv || !conv.loaded()) return;

      const msgs = conv.messages();
      if (this.initializedForTicketId !== id) {
        this.initializedForTicketId = id;
        this.knownMessageIds = new Set(msgs.map((m) => m.id));
        return;
      }

      const myId = untracked(() => this.auth.user()?.id);
      const hasIncoming = msgs.some(
        (m) => !this.knownMessageIds.has(m.id) && (m.automated || m.authorId !== myId),
      );
      for (const m of msgs) this.knownMessageIds.add(m.id);

      if (hasIncoming && untracked(() => this.dock().minimized)) {
        untracked(() => this.chat.expand(id));
      }
    });
  }
}
