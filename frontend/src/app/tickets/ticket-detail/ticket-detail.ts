import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { debounceTime, filter } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ConversationService } from '../../core/conversation.service';
import { RealtimeService } from '../../core/realtime.service';
import { RichText } from '../../shared/rich-text/rich-text';
import { errorMessage } from '../../core/http-error';
import { PRIORITIES, Priority, STATUSES, Status, TicketDetails, categoryLabel, statusLabel } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';
import { TimeAgoPipe } from '../../core/time-ago.pipe';
import { TicketAttachments } from '../ticket-attachments/ticket-attachments';
import { TicketMessages } from '../ticket-messages/ticket-messages';

@Component({
  selector: 'app-ticket-detail',
  imports: [RouterLink, DatePipe, TimeAgoPipe, TicketMessages, TicketAttachments, RichText],
  templateUrl: './ticket-detail.html',
})
export class TicketDetail implements OnInit {
  private readonly api = inject(TicketService);
  private readonly conversations = inject(ConversationService);
  private readonly realtime = inject(RealtimeService);
  private readonly route = inject(ActivatedRoute);
  private id = Number(this.route.snapshot.paramMap.get('id'));
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isAdmin = inject(AuthService).isAdmin;
  protected readonly label = statusLabel;
  protected readonly track = STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly categoryLabel = categoryLabel;
  /** What the person is looking for in this ticket: its description and its conversation. */
  protected readonly search = signal('');
  protected readonly details = signal<TicketDetails | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = Number(params.get('id'));
        if (!Number.isFinite(id) || id <= 0) {
          this.error.set('Invalid ticket ID.');
          this.details.set(null);
          return;
        }

        this.id = id;
        this.search.set('');
        this.details.set(null);
        this.error.set(null);
        this.load();
      });

    // The server says this ticket changed (status, priority, history, who is waiting): show it now.
    this.realtime.changes$
      .pipe(
        filter((change) => change.ticketId === null || change.ticketId === this.id),
        debounceTime(100),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.load(true));
  }

  /** Where a step of the status track stands for a ticket that is currently in `current`. */
  protected stage(step: Status, current: Status): 'done' | 'current' | 'todo' {
    const at = STATUSES.indexOf(step);
    const now = STATUSES.indexOf(current);
    return at < now ? 'done' : at === now ? 'current' : 'todo';
  }

  protected move(status: Status): void {
    this.busy.set(true);
    this.api.updateStatus(this.id, status).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
        this.conversations.refresh(this.id); // closing adds an automated message: show it now, not at the next poll
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(errorMessage(err));
      },
    });
  }

  protected setPriority(priority: string): void {
    this.busy.set(true);
    this.api.updatePriority(this.id, priority as Priority).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(errorMessage(err));
      },
    });
  }

  /** `quiet` is for a refresh nobody asked for: a hiccup in the connection is not worth an error message. */
  private load(quiet = false): void {
    this.api.get(this.id).subscribe({
      next: (details) => {
        this.details.set(details);
        this.error.set(null);
      },
      error: (err: unknown) => {
        const gone = err instanceof HttpErrorResponse && (err.status === 403 || err.status === 404);
        if (!quiet || gone) this.error.set(errorMessage(err));
      },
    });
  }
}
