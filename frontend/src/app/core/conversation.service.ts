import { Injectable, Signal, WritableSignal, inject, signal } from '@angular/core';
import { EMPTY, Observable, Subscription, catchError, switchMap, tap, timer } from 'rxjs';
import { errorMessage } from './http-error';
import { TicketMessage } from './ticket.model';
import { TicketService } from './ticket.service';

const POLL_MS = 5000;

/** What a view (the full ticket page or a chat dock) needs to show one conversation. */
export interface Conversation {
  readonly messages: Signal<TicketMessage[]>;
  readonly error: Signal<string | null>;
}

interface Channel extends Conversation {
  readonly messages: WritableSignal<TicketMessage[]>;
  readonly error: WritableSignal<string | null>;
  watchers: number;
  poll: Subscription;
}

/** Messages never change or disappear, so merging by id is always safe. */
function mergeById(current: TicketMessage[], incoming: TicketMessage[]): TicketMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/**
 * One shared copy of each open conversation.
 *
 * The full ticket page and the chat dock both read from here, so a message sent from one of them
 * shows up in the other at once, and there is only one poll per ticket however many views are open.
 * The poll stops when the last view for that ticket goes away.
 */
@Injectable({ providedIn: 'root' })
export class ConversationService {
  private readonly api = inject(TicketService);
  private readonly channels = new Map<number, Channel>();

  /** Start (or join) the conversation of a ticket. Every call must be matched by one unwatch(). */
  watch(ticketId: number): Conversation {
    let channel = this.channels.get(ticketId);
    if (!channel) {
      channel = this.start(ticketId);
      this.channels.set(ticketId, channel);
    }
    channel.watchers++;
    return channel;
  }

  unwatch(ticketId: number): void {
    const channel = this.channels.get(ticketId);
    if (!channel) return;
    channel.watchers--;
    if (channel.watchers <= 0) {
      channel.poll.unsubscribe();
      this.channels.delete(ticketId);
    }
  }

  /** Sends a message and puts it straight into the shared list, so every open view shows it. */
  send(ticketId: number, body: string): Observable<TicketMessage> {
    return this.api.sendMessage(ticketId, body).pipe(
      tap((message) => {
        const channel = this.channels.get(ticketId);
        if (channel) channel.messages.update((list) => mergeById(list, [message]));
      }),
    );
  }

  private start(ticketId: number): Channel {
    const messages = signal<TicketMessage[]>([]);
    const error = signal<string | null>(null);

    const poll = timer(0, POLL_MS)
      .pipe(
        switchMap(() =>
          this.api.messages(ticketId).pipe(
            catchError((err) => {
              error.set(errorMessage(err));
              return EMPTY; // keep polling, the next attempt may work
            }),
          ),
        ),
      )
      .subscribe((list) => {
        error.set(null);
        const merged = mergeById(messages(), list);
        if (merged.length !== messages().length) messages.set(merged);
      });

    return { messages, error, watchers: 0, poll };
  }
}
