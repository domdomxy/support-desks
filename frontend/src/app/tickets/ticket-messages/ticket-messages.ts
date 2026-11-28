import { DatePipe } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { Conversation, ConversationService } from '../../core/conversation.service';
import { highlight, matcher } from '../../core/highlight';
import { errorMessage } from '../../core/http-error';
import { TimeAgoPipe } from '../../core/time-ago.pipe';

/**
 * The conversation between a ticket's owner and the admin.
 * The messages come from ConversationService, which is shared: the full ticket page and the chat
 * window of the same ticket show the same list, and a message sent in one appears in the other.
 */
@Component({
  selector: 'app-ticket-messages',
  imports: [ReactiveFormsModule, DatePipe, TimeAgoPipe],
  templateUrl: './ticket-messages.html',
})
export class TicketMessages {
  private readonly conversations = inject(ConversationService);
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  private readonly composerInput = viewChild<ElementRef<HTMLTextAreaElement>>('composerInput');
  private readonly conversation = signal<Conversation | null>(null);
  private readonly sendError = signal<string | null>(null);

  readonly ticketId = input.required<number>();
  readonly closed = input(false);
  /** Compact layout for the chat window: no card, no heading, a one-row composer. */
  readonly compact = input(false);
  /** A search from the ticket page: only the messages that contain it are shown, with the match marked. */
  readonly query = input('');

  protected readonly me = inject(AuthService).user;
  protected readonly messages = computed(() => this.conversation()?.messages() ?? []);
  protected readonly highlight = highlight;
  protected readonly searching = computed(() => this.query().trim().length > 0);
  protected readonly visible = computed(() => {
    if (!this.searching()) return this.messages();
    const matches = matcher(this.query());
    return this.messages().filter((m) => matches(m.body) || matches(m.authorName));
  });
  protected readonly error = computed(() => this.sendError() ?? this.conversation()?.error() ?? null);
  protected readonly sending = signal(false);

  protected readonly draft = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(2000)],
  });

  constructor() {
    // Join the shared conversation of this ticket, and leave it when the view goes away.
    effect((onCleanup) => {
      const id = this.ticketId();
      untracked(() => this.conversation.set(this.conversations.watch(id)));
      onCleanup(() => this.conversations.unwatch(id));
    });

    // Keep the newest message in view whenever one arrives (from the poll or from either composer).
    effect(() => {
      if (this.messages().length > 0) this.scrollToEnd();
    });
  }

  protected onSubmit(event: Event): void {
    event.preventDefault(); // a plain <form> would otherwise reload the page
    this.send();
  }

  protected onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.ctrlKey || key.metaKey) return;
    event.preventDefault();
    this.send();
  }

  protected resizeComposer(): void {
    const el = this.composerInput()?.nativeElement;
    if (!el) return;
    el.style.height = 'auto';
    const max = 140;
    const next = Math.min(el.scrollHeight, max);
    if (next > 0) el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
  }

  protected send(): void {
    const body = this.draft.value.trim();
    if (!body || this.draft.invalid || this.sending()) return;

    this.sending.set(true);
    this.conversations.send(this.ticketId(), body).subscribe({
      next: () => {
        this.draft.reset();
        this.resetComposerSize();
        this.sendError.set(null);
        this.sending.set(false);
      },
      error: (err) => {
        this.sendError.set(errorMessage(err));
        this.sending.set(false);
      },
    });
  }

  private resetComposerSize(): void {
    const el = this.composerInput()?.nativeElement;
    if (!el) return;
    el.style.height = '';
    el.style.overflowY = 'hidden';
  }

  private scrollToEnd(): void {
    setTimeout(() => {
      const el = this.thread()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
