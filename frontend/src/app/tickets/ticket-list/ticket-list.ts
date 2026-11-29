import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { CategoryService } from '../../core/category.service';
import { ChatDockService } from '../../core/chat-dock.service';
import { NotificationService } from '../../core/notification.service';
import { RealtimeService } from '../../core/realtime.service';
import { highlight } from '../../core/highlight';
import { RichText } from '../../shared/rich-text/rich-text';
import { errorMessage } from '../../core/http-error';
import { SidePanel } from '../../shared/side-panel/side-panel';
import { TicketForm } from '../ticket-form/ticket-form';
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
import { TimeAgoPipe } from '../../core/time-ago.pipe';

const PAGE_SIZES = [10, 25, 50];

@Component({
  selector: 'app-ticket-list',
  imports: [RouterLink, DatePipe, TimeAgoPipe, SidePanel, TicketForm, RichText],
  templateUrl: './ticket-list.html',
})
export class TicketList implements OnInit {
  private readonly api = inject(TicketService);
  private readonly categoryApi = inject(CategoryService);
  private readonly typed = new Subject<string>();
  private readonly realtime = inject(RealtimeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly dock = inject(ChatDockService);
  private readonly notifications = inject(NotificationService);
  /** Tickets with a message the person has not read, for the dot on their Chat button. */
  protected readonly unreadTickets = this.notifications.ticketsWithUnreadMessages;

  protected readonly isAdmin = inject(AuthService).isAdmin;
  protected readonly statuses = STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly label = statusLabel;
  protected readonly categoryLabel = categoryLabel;
  protected readonly highlight = highlight;

  protected readonly categories = signal<Category[]>([]);
  protected readonly tickets = signal<Ticket[]>([]);
  /** True while a request is on its way. */
  protected readonly loading = signal(true);
  /** True once the first answer has arrived. From then on the rows stay on screen while a new answer loads. */
  protected readonly loaded = signal(false);
  protected readonly placeholderRows = [1, 2, 3, 4, 5];
  protected readonly error = signal<string | null>(null);

  /** Look at the archive (users: their own, admins: the admins') instead of the active tickets. */
  protected readonly archivedView = signal(false);
  protected readonly visibleStatuses = computed(() =>
    this.archivedView() ? STATUSES : STATUSES.filter((s) => s !== 'CLOSED'),
  );

  /** What the search box currently holds (updated immediately on input). */
  protected readonly searchInput = signal('');
  /** What the search box was applied with (after a short pause in typing). */
  protected readonly searchTerm = signal('');
  /** True when a search or a filter is on, so an empty list means "no match" and not "no tickets yet". */
  protected readonly filtered = signal(false);

  protected readonly status = signal<Status | ''>('');
  protected readonly priority = signal<Priority | ''>('');
  protected readonly categoryId = signal<number | ''>('');
  protected readonly sort = signal<'priority' | 'newest' | 'oldest' | 'updated' | ''>('');
  protected readonly hasActiveFilters = computed(
    () =>
      !!(
        this.searchInput().trim() ||
        this.searchTerm() ||
        this.status() ||
        this.priority() ||
        this.categoryId() !== '' ||
        this.sort()
      ),
  );

  protected readonly page = signal(0);
  protected readonly size = signal(PAGE_SIZES[0]);
  protected readonly totalItems = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly firstShown = computed(() => (this.totalItems() === 0 ? 0 : this.page() * this.size() + 1));
  protected readonly lastShown = computed(() => Math.min((this.page() + 1) * this.size(), this.totalItems()));
  /** Not worth showing for a handful of tickets. */
  protected readonly showPager = computed(() => this.totalItems() > PAGE_SIZES[0]);

  /** Users only: the "create ticket" panel is open. */
  protected readonly creating = signal(false);
  /** The ticket that was just created, for the confirmation message. */
  protected readonly justCreated = signal<Ticket | null>(null);

  /** Ids of the rows that are open to show the description. */
  protected readonly expanded = signal<ReadonlySet<number>>(new Set());

  /** The ticket a user has asked to delete (waiting for "yes"), and the one being changed right now. */
  protected readonly deletingId = signal<number | null>(null);
  protected readonly busyId = signal<number | null>(null);
  protected readonly actionError = signal<string | null>(null);

  private request?: Subscription;

  constructor() {
    // Search as you type, but wait for a short pause so every key press is not a request.
    this.typed
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((value) => {
        if (value !== this.searchInput()) return;
        this.searchTerm.set(value.trim());
        this.page.set(0);
        this.load();
      });

    // "create a new ticket" in the automated closing message lands here with ?create: open the panel, then tidy the address.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (!params.has('create')) return;
      if (!this.isAdmin()) this.openCreate();
      void this.router.navigate([], { queryParams: { create: null }, queryParamsHandling: 'merge', replaceUrl: true });
    });

    // The server says a ticket changed (or a new one came in): show it now, keeping the filters, the page and the open rows.
    // A short pause lets a burst of changes (a ticket's status and its automated message) become one request.
    this.realtime.changes$.pipe(debounceTime(150), takeUntilDestroyed()).subscribe(() => this.load(true));
  }

  ngOnInit(): void {
    // The filter needs the list too; if it cannot load, the tickets still show.
    this.categoryApi.list().subscribe({ next: (list) => this.categories.set(list), error: () => undefined });
    this.load();
  }

  protected openCreate(): void {
    this.creating.set(true);
  }

  protected closeCreate(): void {
    this.creating.set(false);
  }

  /** The new ticket is the newest one, so go to the first page of the active tickets to see it. */
  protected onCreated(ticket: Ticket): void {
    this.creating.set(false);
    this.justCreated.set(ticket);
    this.archivedView.set(false);
    this.page.set(0);
    this.load(true);
  }

  protected onSearch(value: string): void {
    this.searchInput.set(value);
    this.typed.next(value);
  }

  protected setStatus(value: string): void {
    this.status.set(value as Status | '');
    this.page.set(0);
    this.load();
  }

  protected setPriority(value: string): void {
    this.priority.set(value as Priority | '');
    this.page.set(0);
    this.load();
  }

  protected setCategory(value: string): void {
    this.categoryId.set(value ? Number(value) : '');
    this.page.set(0);
    this.load();
  }

  protected setSort(value: string): void {
    this.sort.set(value as 'priority' | 'newest' | 'oldest' | 'updated' | '');
    this.page.set(0);
    this.load();
  }

  protected clearFilters(): void {
    this.searchInput.set('');
    this.searchTerm.set('');
    this.status.set('');
    this.priority.set('');
    this.categoryId.set('');
    this.sort.set('');
    this.page.set(0);
    this.load();
  }

  /** Opens the ticket's chat window; reading it clears the dot right away instead of at the next poll. */
  protected openChat(ticket: Ticket): void {
    this.notifications.markTicketRead(ticket.id);
    this.dock.open(ticket);
  }

  protected showArchived(archived: boolean): void {
    if (this.archivedView() === archived) return;
    this.archivedView.set(archived);
    if (archived && this.sort() === 'updated') {
      // Archived view already defaults to "Recently updated"
      this.sort.set('');
    }
    if (!archived && this.status() === 'CLOSED') {
      this.status.set('');
    }
    this.page.set(0);
    this.load();
  }

  protected setSize(value: string): void {
    this.size.set(Number(value));
    this.page.set(0);
    this.load();
  }

  protected goTo(page: number): void {
    if (page < 0 || page >= this.totalPages()) return;
    this.page.set(page);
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

  /** `quiet` refreshes the list without swapping it for "Loading…" (after archiving or deleting). */
  protected load(quiet = false): void {
    if (!quiet) this.loading.set(true);
    // A newer choice makes the older request pointless, and its late answer must not replace the newer one.
    this.request?.unsubscribe();
    this.request = this.api
      .list({
        status: this.status(),
        priority: this.priority(),
        categoryId: this.categoryId(),
        archived: this.archivedView(),
        search: this.searchTerm(),
        sort: this.sort(),
        page: this.page(),
        size: this.size(),
      })
      .subscribe({
        next: (result) => {
          this.tickets.set(result.items);
          this.page.set(result.page); // the server brings a page past the end back to the last one
          this.totalItems.set(result.totalItems);
          this.totalPages.set(result.totalPages);
          this.filtered.set(!!(this.status() || this.priority() || this.categoryId() !== '' || this.searchTerm()));
          this.error.set(null);
          this.loaded.set(true);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(errorMessage(err));
          this.loading.set(false);
        },
      });
  }

  /** Whether the ticket is in the caller's own archive: the admins' for an admin, the user's for a user. */
  protected isArchived(ticket: Ticket): boolean {
    return this.isAdmin() ? ticket.archivedByAdmin : ticket.archivedByOwner;
  }

  /** Archive (or bring back): the ticket leaves this view and shows up in the other one. */
  protected archive(ticket: Ticket): void {
    this.act(ticket, this.api.archive(ticket.id, !this.isArchived(ticket)));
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
        this.expanded.update((open) => {
          const next = new Set(open);
          next.delete(ticket.id);
          return next;
        });
        this.deletingId.set(null);
        this.busyId.set(null);
        this.load(true); // the pages shift when a ticket leaves, so ask the server again
      },
      error: (err: unknown) => {
        this.actionError.set(errorMessage(err));
        this.busyId.set(null);
      },
    });
  }
}
