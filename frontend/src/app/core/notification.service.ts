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

  /** Rebuilds the set from the notifications the bell just loaded (or just changed). */
  syncUnreadMessages(items: AppNotification[]): void {
    const ids = new Set(items.filter((n) => n.type === 'NEW_MESSAGE' && !n.seen).map((n) => n.ticketId));
    this.ticketsWithUnreadMessages.set(ids);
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

  markAllSeen(): Observable<void> {
    return this.http.post<void>(`${API_URL}/notifications/seen-all`, {});
  }
}
