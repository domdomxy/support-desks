import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ChatDockService } from '../../core/chat-dock.service';
import { errorMessage } from '../../core/http-error';
import { PRIORITIES, Priority, STATUSES, Status, Ticket, statusLabel } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';

@Component({
  selector: 'app-ticket-list',
  imports: [RouterLink, DatePipe],
  templateUrl: './ticket-list.html',
})
export class TicketList implements OnInit {
  private readonly api = inject(TicketService);

  protected readonly dock = inject(ChatDockService);

  protected readonly isAdmin = inject(AuthService).isAdmin;
  protected readonly statuses = STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly label = statusLabel;

  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  private status: Status | '' = '';
  private priority: Priority | '' = '';

  ngOnInit(): void {
    this.load();
  }

  protected setStatus(value: string): void {
    this.status = value as Status | '';
    this.load();
  }

  protected setPriority(value: string): void {
    this.priority = value as Priority | '';
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.list(this.status, this.priority).subscribe({
      next: (tickets) => {
        this.tickets.set(tickets);
        this.error.set(null);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }
}
