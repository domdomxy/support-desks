import { Injectable, inject } from '@angular/core';
import { Observable, share } from 'rxjs';
import { AuthService } from './auth.service';
import { API_URL } from './config';

/** A ticket changed on the server. `ticketId` is null when "some tickets may have changed" (reload everything). */
export interface TicketChange {
  readonly ticketId: number | null;
}

interface ServerEvent {
  readonly name: string;
  readonly data: string;
}

const RECONNECT_MS = 3000;

/**
 * Cuts the text received so far into complete Server-Sent Events. Whatever does not end in a blank line yet is
 * an event that is still arriving: it is returned as `rest` to be put in front of the next chunk.
 */
export function takeEvents(buffer: string): { events: ServerEvent[]; rest: string } {
  const blocks = buffer.replace(/\r\n?/g, '\n').split('\n\n');
  const rest = blocks.pop() ?? '';
  const events: ServerEvent[] = [];
  for (const block of blocks) {
    let name = 'message';
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) name = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      // ":keepalive" comment lines and anything else are ignored
    }
    if (data.length > 0) events.push({ name, data: data.join('\n') });
  }
  return { events, rest };
}

/** The id inside a "ticket" event, or null when the event says nothing usable. */
function ticketChange(event: ServerEvent): TicketChange | null {
  if (event.name !== 'ticket') return null;
  try {
    const parsed: unknown = JSON.parse(event.data);
    const id = (parsed as { ticketId?: unknown } | null)?.ticketId;
    return { ticketId: typeof id === 'number' ? id : null };
  } catch {
    return null;
  }
}

/**
 * The live line to the server. While at least one page listens to `changes$`, one stream stays open
 * (GET /api/events); the server pushes "this ticket changed" down it and the pages ask for the new data.
 * It is a fetch and not an EventSource because the API wants the Authorization header, which EventSource cannot send.
 *
 * If the line drops it is opened again after a few seconds, and listeners are told to reload everything once it is
 * back, because they may have missed changes in between. A 401 signs the person out, like any other API call.
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly auth = inject(AuthService);

  readonly changes$: Observable<TicketChange> = new Observable<TicketChange>((subscriber) => {
    const abort = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    let missedSomething = false;

    const connect = async (): Promise<void> => {
      const token = this.auth.token();
      if (!token || abort.signal.aborted) return; // signed out: nothing to listen to
      try {
        const response = await fetch(`${API_URL}/events`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: abort.signal,
        });
        if (response.status === 401) {
          this.auth.expire();
          return;
        }
        if (!response.ok || !response.body) throw new Error(`The live stream answered ${response.status}`);

        if (missedSomething) subscriber.next({ ticketId: null });
        missedSomething = false;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let pending = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const { events, rest } = takeEvents(pending + decoder.decode(value, { stream: true }));
          pending = rest;
          for (const event of events) {
            const change = ticketChange(event);
            if (change) subscriber.next(change);
          }
        }
      } catch {
        // dropped or refused: try again below, unless nobody is listening any more
      }
      if (abort.signal.aborted) return;
      missedSomething = true;
      retry = setTimeout(() => void connect(), RECONNECT_MS);
    };

    void connect();

    return () => {
      abort.abort();
      clearTimeout(retry);
    };
  }).pipe(share());
}
