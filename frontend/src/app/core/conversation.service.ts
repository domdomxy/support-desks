import { Injectable, Signal, WritableSignal, inject, signal } from '@angular/core';
import { EMPTY, Observable, Subscription, catchError, switchMap, tap, timer } from 'rxjs';
import { errorMessage } from './http-error';
import { RealtimeService } from './realtime.service';
import { TicketMessage } from './ticket.model';
import { TicketService } from './ticket.service';

const POLL_MS = 5000;

/** What a view (the full ticket page or a chat dock) needs to show one conversation. */
export interface Conversation {
  readonly messages: Signal<TicketMessage[]>;
  readonly error: Signal<string | null>;
  /** True once at least one message list response has arrived from the server. */
  readonly loaded: Signal<boolean>;
}

interface Channel extends Conversation {
  readonly messages: WritableSignal<TicketMessage[]>;
  readonly error: WritableSignal<string | null>;
  readonly loaded: WritableSignal<boolean>;
  watchers: number;
  poll: Subscription;
}

/** Messages never change or disappear, so merging by id is always safe. */
function mergeById(current: TicketMessage[], incoming: TicketMessage[]): TicketMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/** Takes new messages into the shared list; the list is only replaced when something is really new. */
function absorb(messages: WritableSignal<TicketMessage[]>, incoming: TicketMessage[]): void {
  const merged = mergeById(messages(), incoming);
  if (merged.length !== messages().length) messages.set(merged);
}

/**
 * One shared copy of each open conversation.
 *
 * The full ticket page and the chat dock both read from here, so a message sent from one of them
 * shows up in the other at once, and there is only one poll per ticket however many views are open.
 * The poll stops when the last view for that ticket goes away. The poll is only the safety net: the server also
 * pushes a note when the ticket changes (a new message included), and that makes the conversation refresh at once.
 */
@Injectable({ providedIn: 'root' })
export class ConversationService {
  private readonly api = inject(TicketService);
  private readonly realtime = inject(RealtimeService);
  private readonly channels = new Map<number, Channel>();
  /** Listens to the server's pushes for as long as at least one conversation is open. */
  private live?: Subscription;

  /** Start (or join) the conversation of a ticket. Every call must be matched by one unwatch(). */
  watch(ticketId: number): Conversation {
    let channel = this.channels.get(ticketId);
    if (!channel) {
      channel = this.start(ticketId);
      this.channels.set(ticketId, channel);
      this.live ??= this.realtime.changes$.subscribe((change) => this.onChange(change.ticketId));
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
      if (this.channels.size === 0) {
        this.live?.unsubscribe();
        this.live = undefined;
      }
    }
  }

  /** The server says a ticket changed (null: any of them may have): ask for the newest messages of the open ones. */
  private onChange(ticketId: number | null): void {
    for (const id of this.channels.keys()) {
      if (ticketId === null || ticketId === id) this.refresh(id);
    }
  }

  /**
   * Asks for the newest messages right now instead of waiting for the next poll. For when something has just
   * happened to the ticket that the system answers with a message of its own (it was closed).
   */
  refresh(ticketId: number): void {
    const channel = this.channels.get(ticketId);
    if (!channel) return;
    this.api.messages(ticketId).subscribe({
      next: (list) => {
        absorb(channel.messages, list);
        channel.loaded.set(true);
      },
      error: () => undefined, // the poll will try again
    });
  }

  /** Sends a message (with optional file attachments) and puts it straight into the shared list. */
  send(ticketId: number, body: string, files: File[] = []): Observable<TicketMessage> {
    const request$ =
      files.length > 0
        ? this.api.sendMessageWithAttachments(ticketId, body, files)
        : this.api.sendMessage(ticketId, body);
    return request$.pipe(
      tap((message) => {
        const channel = this.channels.get(ticketId);
        if (channel) channel.messages.update((list) => mergeById(list, [message]));
      }),
    );
  }

  private start(ticketId: number): Channel {
    const messages = signal<TicketMessage[]>([]);
    const error = signal<string | null>(null);
    const loaded = signal(false);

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
        absorb(messages, list);
        loaded.set(true);
      });

    return { messages, error, loaded, watchers: 0, poll };
  }
}
