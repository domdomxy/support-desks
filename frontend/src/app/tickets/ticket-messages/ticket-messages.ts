import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, catchError, switchMap, timer } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/http-error';
import { TicketMessage } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';

const POLL_MS = 5000;

/**
 * The conversation between a ticket's owner and the admin.
 * It asks the API for new messages every few seconds while the page is open.
 */
@Component({
  selector: 'app-ticket-messages',
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './ticket-messages.html',
})
export class TicketMessages implements OnInit {
  private readonly api = inject(TicketService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');

  readonly ticketId = input.required<number>();
  readonly closed = input(false);
  /** Compact layout for the chat window: no card, no heading, a one-row composer. */
  readonly compact = input(false);

  protected readonly me = inject(AuthService).user;
  protected readonly messages = signal<TicketMessage[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);

  protected readonly draft = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(2000)],
  });

  ngOnInit(): void {
    timer(0, POLL_MS)
      .pipe(
        switchMap(() =>
          this.api.messages(this.ticketId()).pipe(
            catchError((err) => {
              this.error.set(errorMessage(err));
              return EMPTY; // keep polling, the next attempt may work
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => {
        const grew = list.length > this.messages().length;
        this.messages.set(list);
        this.error.set(null);
        if (grew) this.scrollToEnd();
      });
  }

  protected onSubmit(event: Event): void {
    event.preventDefault(); // a plain <form> would otherwise reload the page
    this.send();
  }

  protected send(): void {
    const body = this.draft.value.trim();
    if (!body || this.draft.invalid || this.sending()) return;

    this.sending.set(true);
    this.api.sendMessage(this.ticketId(), body).subscribe({
      next: (message) => {
        this.messages.update((list) => [...list, message]);
        this.draft.reset();
        this.error.set(null);
        this.sending.set(false);
        this.scrollToEnd();
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.sending.set(false);
      },
    });
  }

  private scrollToEnd(): void {
    setTimeout(() => {
      const el = this.thread()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
