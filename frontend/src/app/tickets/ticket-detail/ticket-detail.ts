import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ConversationService } from '../../core/conversation.service';
import { highlight } from '../../core/highlight';
import { errorMessage } from '../../core/http-error';
import { STATUSES, Status, TicketDetails, categoryLabel, statusLabel } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';
import { TicketMessages } from '../ticket-messages/ticket-messages';

@Component({
  selector: 'app-ticket-detail',
  imports: [RouterLink, DatePipe, TicketMessages],
  templateUrl: './ticket-detail.html',
})
export class TicketDetail implements OnInit {
  private readonly api = inject(TicketService);
  private readonly conversations = inject(ConversationService);
  private readonly route = inject(ActivatedRoute);
  private readonly id = Number(this.route.snapshot.paramMap.get('id'));

  protected readonly isAdmin = inject(AuthService).isAdmin;
  protected readonly label = statusLabel;
  protected readonly track = STATUSES;
  protected readonly categoryLabel = categoryLabel;
  protected readonly highlight = highlight;
  /** What the person is looking for in this ticket: its description and its conversation. */
  protected readonly search = signal('');
  protected readonly details = signal<TicketDetails | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  ngOnInit(): void {
    this.load();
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

  private load(): void {
    this.api.get(this.id).subscribe({
      next: (details) => {
        this.details.set(details);
        this.error.set(null);
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }
}
