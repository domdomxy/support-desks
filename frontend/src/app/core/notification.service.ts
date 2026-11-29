import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';
import { AppNotification, Notifications } from './notification.model';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);

  /**
   * The tickets that have a message the person has not read yet. The bell keeps it in step with its
   * polling; the ticket list shows a dot on the Chat button of each of these tickets.
   */
  readonly ticketsWithUnreadMessages = signal<ReadonlySet<number>>(new Set());

  /**
   * When the oldest message the person has not read in each ticket arrived. Unlike the set above it is not
   * emptied when the notification is marked seen (opening the chat does that on the server), so the
   * conversation that opens next can still draw its "New messages" divider. takeUnreadSince() empties it.
   */
  private readonly unreadSince = new Map<number, string>();

  /** Rebuilds the set from the notifications the bell just loaded (or just changed). */
  syncUnreadMessages(items: AppNotification[]): void {
    const ids = new Set<number>();
    for (const n of items) {
      if (n.type !== 'NEW_MESSAGE' || n.seen) continue;
      ids.add(n.ticketId);
      const known = this.unreadSince.get(n.ticketId);
      if (known === undefined || Date.parse(n.createdAt) < Date.parse(known)) this.unreadSince.set(n.ticketId, n.createdAt);
    }
    this.ticketsWithUnreadMessages.set(ids);
  }

  /** For a conversation that is opening: when its oldest unread message arrived, once. Null if there is none. */
  takeUnreadSince(ticketId: number): string | null {
    const since = this.unreadSince.get(ticketId) ?? null;
    this.unreadSince.delete(ticketId);
    return since;
  }

  /** Forget everything, for when the person signs out. */
  reset(): void {
    this.unreadSince.clear();
    this.ticketsWithUnreadMessages.set(new Set());
  }

  /** The person opened this ticket's chat: the server marks it read, and the dot goes at once. */
  markTicketRead(ticketId: number): void {
    if (!this.ticketsWithUnreadMessages().has(ticketId)) return;
    this.ticketsWithUnreadMessages.update((ids) => new Set([...ids].filter((id) => id !== ticketId)));
  }

  list(): Observable<Notifications> {
    return this.http.get<Notifications>(`${API_URL}/notifications`);
  }

  markSeen(id: number): Observable<AppNotification> {
    return this.http.patch<AppNotification>(`${API_URL}/notifications/${id}/seen`, {});
  }

  /** Removes one notification for good. */
  dismiss(id: number): Observable<void> {
    return this.http.delete<void>(`${API_URL}/notifications/${id}`);
  }

  /** Removes all of the person's notifications for good. */
  clearAll(): Observable<void> {
    return this.http.delete<void>(`${API_URL}/notifications`);
  }

  markAllSeen(): Observable<void> {
    return this.http.post<void>(`${API_URL}/notifications/seen-all`, {});
  }
}
