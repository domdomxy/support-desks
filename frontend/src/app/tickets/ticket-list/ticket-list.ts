import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { CategoryService } from '../../core/category.service';
import { ChatDockService } from '../../core/chat-dock.service';
import { errorMessage } from '../../core/http-error';
import {
  Category,
  PRIORITIES,
  Priority,
  STATUSES,
  Status,
  Ticket,
  categoryLabel,
  statusLabel,
} from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';

@Component({
  selector: 'app-ticket-list',
  imports: [RouterLink, DatePipe],
  templateUrl: './ticket-list.html',
})
export class TicketList implements OnInit {
  private readonly api = inject(TicketService);
  private readonly categoryApi = inject(CategoryService);

  protected readonly dock = inject(ChatDockService);

  protected readonly isAdmin = inject(AuthService).isAdmin;
  protected readonly statuses = STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly label = statusLabel;
  protected readonly categoryLabel = categoryLabel;

  protected readonly categories = signal<Category[]>([]);
  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  /** Users only: look at their archived tickets instead of the active ones. */
  protected readonly archivedView = signal(false);

  /** Ids of the rows that are open to show the description. */
  protected readonly expanded = signal<ReadonlySet<number>>(new Set());

  /** The ticket a user has asked to delete (waiting for "yes"), and the one being changed right now. */
  protected readonly deletingId = signal<number | null>(null);
  protected readonly busyId = signal<number | null>(null);
  protected readonly actionError = signal<string | null>(null);

  private status: Status | '' = '';
  private priority: Priority | '' = '';
  private categoryId: number | '' = '';

  ngOnInit(): void {
    // The filter needs the list too; if it cannot load, the tickets still show.
    this.categoryApi.list().subscribe({ next: (list) => this.categories.set(list), error: () => undefined });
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

  protected setCategory(value: string): void {
    this.categoryId = value ? Number(value) : '';
    this.load();
  }

  protected showArchived(archived: boolean): void {
    if (this.archivedView() === archived) return;
    this.archivedView.set(archived);
    this.load();
  }

  protected toggle(id: number): void {
    this.expanded.update((open) => {
      const next = new Set(open);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    if (this.deletingId() === id) this.deletingId.set(null);
  }

  protected load(): void {
    this.loading.set(true);
    this.api.list(this.status, this.priority, this.categoryId, !this.isAdmin() && this.archivedView()).subscribe({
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

  /** Archive (or bring back): the ticket leaves this view and shows up in the other one. */
  protected archive(ticket: Ticket): void {
    this.act(ticket, this.api.archive(ticket.id, !ticket.archivedByOwner));
  }

  protected askDelete(id: number): void {
    this.deletingId.set(id);
  }

  protected cancelDelete(): void {
    this.deletingId.set(null);
  }

  protected confirmDelete(ticket: Ticket): void {
    this.act(ticket, this.api.remove(ticket.id), () => this.dock.close(ticket.id));
  }

  private act(ticket: Ticket, request: Observable<unknown>, after?: () => void): void {
    if (this.busyId() !== null) return;
    this.busyId.set(ticket.id);
    this.actionError.set(null);
    request.subscribe({
      next: () => {
        after?.();
        this.tickets.update((list) => list.filter((t) => t.id !== ticket.id));
        this.expanded.update((open) => {
          const next = new Set(open);
          next.delete(ticket.id);
          return next;
        });
        this.deletingId.set(null);
        this.busyId.set(null);
      },
      error: (err: unknown) => {
        this.actionError.set(errorMessage(err));
        this.busyId.set(null);
      },
    });
  }
}
