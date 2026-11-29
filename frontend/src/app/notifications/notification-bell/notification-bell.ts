import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, debounceTime, switchMap, timer } from 'rxjs';
import { AppNotification, Notifications } from '../../core/notification.model';
import { NotificationService } from '../../core/notification.service';
import { RealtimeService } from '../../core/realtime.service';
import { TimeAgoPipe } from '../../core/time-ago.pipe';

const POLL_MS = 5000;

/**
 * The bell in the top bar: a badge with the number of unseen notifications and a list of the latest ones.
 * It asks the API for news every 5 seconds while the person is signed in, and straight away when the server says a
 * ticket changed (which is also what puts the unread dot on the Chat buttons of the ticket list).
 */
@Component({
  selector: 'app-notification-bell',
  imports: [RouterLink, DatePipe, TimeAgoPipe],
  templateUrl: './notification-bell.html',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
})
export class NotificationBell implements OnInit {
  private readonly api = inject(NotificationService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Ids already shown, so only genuinely new ones are announced to screen readers. */
  private known: Set<number> | null = null;

  protected readonly items = signal<AppNotification[]>([]);
  protected readonly unread = signal(0);
  protected readonly open = signal(false);
  protected readonly announcement = signal('');

  ngOnInit(): void {
    // Nobody inherits the dots of the person who signed out.
    this.destroyRef.onDestroy(() => this.api.reset());
    timer(0, POLL_MS)
      .pipe(
        switchMap(() => this.api.list().pipe(catchError(() => EMPTY))), // keep polling, the next try may work
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => this.apply(result));
    this.realtime.changes$
      .pipe(
        debounceTime(150),
        switchMap(() => this.api.list().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => this.apply(result));
  }

  protected toggle(): void {
    this.open.update((value) => !value);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  /** Called when a notification is clicked; the link itself takes the person to the ticket. */
  protected openNotification(notification: AppNotification): void {
    this.close();
    if (notification.seen) return;
    this.items.update((list) => list.map((n) => (n.id === notification.id ? { ...n, seen: true } : n)));
    this.unread.update((count) => Math.max(0, count - 1));
    this.api.syncUnreadMessages(this.items());
    this.api.markSeen(notification.id).subscribe({ error: () => undefined }); // the next poll puts things right
  }

  protected markAll(): void {
    this.items.update((list) => list.map((n) => ({ ...n, seen: true })));
    this.unread.set(0);
    this.api.syncUnreadMessages(this.items());
    this.api.markAllSeen().subscribe({ error: () => undefined });
  }

  /** The × on one notification: it goes at once, and the server forgets it. The next poll puts things right if that fails. */
  protected dismiss(notification: AppNotification): void {
    this.items.update((list) => list.filter((n) => n.id !== notification.id));
    this.known?.delete(notification.id);
    if (!notification.seen) this.unread.update((count) => Math.max(0, count - 1));
    this.api.syncUnreadMessages(this.items());
    this.api.dismiss(notification.id).subscribe({ error: () => undefined });
  }

  /** "Clear all": empties the list and the badge, and the server forgets every notification. */
  protected clearAll(): void {
    this.items.set([]);
    this.known = new Set();
    this.unread.set(0);
    this.api.syncUnreadMessages([]);
    this.api.clearAll().subscribe({ error: () => undefined });
  }

  private apply(result: Notifications): void {
    if (this.known) {
      const fresh = result.items.filter((n) => !n.seen && !this.known!.has(n.id));
      if (fresh.length > 0) this.announcement.set(`New notification: ${fresh[0].message}`);
    }
    this.known = new Set(result.items.map((n) => n.id));
    this.items.set(result.items);
    this.unread.set(result.unreadCount);
    this.api.syncUnreadMessages(result.items);
  }
}
