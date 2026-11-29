import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Conversation, ConversationService } from '../../core/conversation.service';
import { needsTimeSeparator, separatorLabel } from '../../core/chat-time';
import { highlight, matcher } from '../../core/highlight';
import { QuickReply, quickRepliesFor } from '../../core/quick-replies';
import { QuickReplyService } from '../../core/quick-reply.service';
import { errorMessage } from '../../core/http-error';
import { NotificationService } from '../../core/notification.service';
import { Status, TicketAttachment, TicketMessage } from '../../core/ticket.model';
import { RichText } from '../../shared/rich-text/rich-text';
import { ATTACHMENT_ACCEPT, attachmentTypeError } from '../../core/attachment-rules';
import { TicketService } from '../../core/ticket.service';
import { TimeAgoPipe } from '../../core/time-ago.pipe';

/** What the thread shows, top to bottom: messages, the times between them and the "New messages" divider. */
type ThreadRow =
  | { kind: 'time'; key: string; label: string }
  | { kind: 'new'; key: string }
  | { kind: 'message'; key: string; message: TicketMessage };

/** The notification is saved a moment after its message, so look a little before it. */
const NEW_MESSAGE_TOLERANCE_MS = 2000;

/** In the automated "ticket closed" message, this phrase becomes a link that opens the create-ticket panel. */
const NEW_TICKET_PHRASE = 'create a new ticket';

/** The longest message the server accepts. */
const MAX_MESSAGE_LENGTH = 2000;

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * The conversation between a ticket's owner and the admin.
 * The messages come from ConversationService, which is shared: the full ticket page and the chat
 * window of the same ticket show the same list, and a message sent in one appears in the other.
 */
@Component({
  selector: 'app-ticket-messages',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, TimeAgoPipe, RichText],
  templateUrl: './ticket-messages.html',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class TicketMessages {
  /** Gives every conversation on screen its own id for the quick replies list (the page and a chat window can show one ticket twice). */
  private static nextTrayId = 0;

  private readonly conversations = inject(ConversationService);
  private readonly ticketApi = inject(TicketService);
  private readonly notifications = inject(NotificationService);
  private readonly quickReplyApi = inject(QuickReplyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  private readonly composerInput = viewChild<ElementRef<HTMLTextAreaElement>>('composerInput');
  private readonly quickToggle = viewChild<ElementRef<HTMLButtonElement>>('quickToggle');
  private readonly quickTray = viewChild<ElementRef<HTMLElement>>('quickTray');
  private readonly conversation = signal<Conversation | null>(null);
  private readonly sendError = signal<string | null>(null);
  private readonly requestedMediaIds = new Set<number>();
  private readonly createdObjectUrls: string[] = [];

  readonly ticketId = input.required<number>();
  /** The ticket's status: it decides which quick replies make sense, and whether sending reopens the ticket. */
  readonly status = input<Status | null>(null);
  /** The ticket's category: it decides which category-specific quick replies are offered (none when uncategorized). */
  readonly categoryId = input<number | null>(null);
  readonly closed = input(false);
  /** The requester deleted the ticket: an admin can read the conversation but not write in it. */
  readonly deleted = input(false);
  /** Compact layout for the chat window: no card, no heading, a one-row composer. */
  readonly compact = input(false);
  /** A search from the ticket page: only the messages that contain it are shown, with the match marked. */
  readonly query = input('');

  protected readonly me = inject(AuthService).user;
  protected readonly trayId = `quick-replies-${TicketMessages.nextTrayId++}`;
  protected readonly quickOpen = signal(false);
  /** Ready-to-send messages for this side of the conversation, given the ticket's status. */
  protected readonly quickSet = computed(() =>
    quickRepliesFor(this.me()?.role === 'ADMIN' ? 'ADMIN' : 'USER', this.status()),
  );
  /** The ready-to-send messages that admins saved for this ticket's category, for this side of the conversation. */
  protected readonly categoryReplies = signal<QuickReply[]>([]);
  protected readonly hasQuickReplies = computed(() => this.categoryReplies().length > 0 || this.quickSet().replies.length > 0);
  protected readonly messages = computed(() => this.conversation()?.messages() ?? []);
  protected readonly highlight = highlight;
  protected readonly newTicketPhrase = NEW_TICKET_PHRASE;
  protected readonly searching = computed(() => this.query().trim().length > 0);
  protected readonly visible = computed(() => {
    if (!this.searching()) return this.messages();
    const matches = matcher(this.query());
    return this.messages().filter((m) => matches(m.body) || matches(m.authorName));
  });
  /**
   * The text around the "create a new ticket" phrase of an automated message, so the phrase can be a link.
   * Only people who can create tickets get the link (admins cannot); anything else is null: plain text.
   */
  protected newTicketParts(body: string): { before: string; after: string } | null {
    if (this.me()?.role !== 'USER') return null;
    const at = body.indexOf(NEW_TICKET_PHRASE);
    if (at < 0) return null;
    return { before: body.slice(0, at), after: body.slice(at + NEW_TICKET_PHRASE.length) };
  }

  /** When the oldest message that was unread as this conversation opened arrived; null if all were read. */
  private readonly newSince = signal<string | null>(null);
  protected readonly rows = computed<ThreadRow[]>(() => {
    const myId = this.me()?.id;
    const since = this.newSince();
    const sinceMs = since === null ? null : Date.parse(since) - NEW_MESSAGE_TOLERANCE_MS;
    const rows: ThreadRow[] = [];
    let previous: string | null = null;
    let dividerDone = false;
    for (const message of this.visible()) {
      if (needsTimeSeparator(previous, message.createdAt)) {
        rows.push({ kind: 'time', key: `time-${message.id}`, label: separatorLabel(message.createdAt) });
      }
      if (
        sinceMs !== null &&
        !dividerDone &&
        !message.automated &&
        message.authorId !== myId &&
        Date.parse(message.createdAt) >= sinceMs
      ) {
        rows.push({ kind: 'new', key: 'new-messages' });
        dividerDone = true;
      }
      rows.push({ kind: 'message', key: `message-${message.id}`, message });
      previous = message.createdAt;
    }
    return rows;
  });
  protected readonly error = computed(() => this.sendError() ?? this.conversation()?.error() ?? null);
  protected readonly sending = signal(false);
  protected readonly pendingFiles = signal<File[]>([]);
  protected readonly accept = ATTACHMENT_ACCEPT;
  protected readonly draftText = signal('');
  protected readonly mediaUrls = signal<Record<number, string>>({});
  protected readonly stackIndex = signal<Record<number, number>>({});
  protected readonly lightbox = signal<{ attachment: TicketAttachment; url: string } | null>(null);
  protected readonly canSend = computed(
    () => !this.sending() && !this.draft.invalid && (this.draftText().trim().length > 0 || this.pendingFiles().length > 0),
  );

  protected readonly draft = new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(MAX_MESSAGE_LENGTH)],
  });

  constructor() {
    // Join the shared conversation of this ticket, and leave it when the view goes away.
    effect((onCleanup) => {
      const id = this.ticketId();
      untracked(() => {
        this.newSince.set(this.notifications.takeUnreadSince(id));
        this.conversation.set(this.conversations.watch(id));
      });
      onCleanup(() => this.conversations.unwatch(id));
    });

    // Load the quick replies of the ticket's category (again when the category changes).
    effect(() => {
      const id = this.categoryId();
      untracked(() => this.loadCategoryReplies(id));
    });

    // Keep the newest message in view whenever one arrives (from the poll or from either composer).
    effect(() => {
      if (this.messages().length > 0) this.scrollToEnd();
    });

    // Fetch authenticated blob URLs for inline picture/video previews.
    effect(() => {
      const list = this.messages();
      untracked(() => this.preloadMedia(list));
    });

    this.destroyRef.onDestroy(() => {
      for (const url of this.createdObjectUrls) URL.revokeObjectURL(url);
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

  protected toggleQuickReplies(): void {
    const opening = !this.quickOpen();
    this.quickOpen.set(opening);
    // admins can edit the replies at any time: look again each time the list is opened
    if (opening) this.loadCategoryReplies(this.categoryId());
  }

  /** A failure only means the category-specific replies are not offered; the general ones and typing still work. */
  private loadCategoryReplies(categoryId: number | null): void {
    if (categoryId === null) {
      this.categoryReplies.set([]);
      return;
    }
    const audience = this.me()?.role === 'ADMIN' ? 'ADMIN' : undefined;
    this.quickReplyApi.list(categoryId, audience).subscribe({
      next: (list) =>
        // an admin asks for their own side only; a requester always gets theirs
        this.categoryReplies.set(list.map((r) => ({ id: `category-${r.id}`, label: r.label, text: r.text }))),
      error: () => this.categoryReplies.set([]),
    });
  }

  /**
   * Puts a ready-made reply in the message box, after whatever is already typed, and leaves the sending to the
   * person: they can still change it. It never sends by itself.
   */
  protected useQuickReply(reply: QuickReply): void {
    const typed = this.draft.value.replace(/\s+$/, '');
    // a reply that ends with a colon waits for the person to finish it: leave a space to type after
    const wanted = reply.text.endsWith(':') ? `${reply.text} ` : reply.text;
    const text = typed ? `${typed}\n\n${wanted}` : wanted;
    this.quickOpen.set(false);
    if (text.length > MAX_MESSAGE_LENGTH) {
      this.sendError.set(`That reply would make your message longer than ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }
    this.sendError.set(null);
    this.draft.setValue(text);
    this.draft.markAsDirty();
    this.draftText.set(text);
    // once the box has the new text: grow it to fit, and put the cursor at the end so typing can continue
    setTimeout(() => {
      const box = this.composerInput()?.nativeElement;
      if (!box) return;
      this.resizeComposer();
      box.focus();
      box.setSelectionRange(text.length, text.length);
    });
  }

  protected onDocumentClick(event: Event): void {
    if (!this.quickOpen()) return;
    const target = event.target as Node;
    if (this.quickTray()?.nativeElement.contains(target) || this.quickToggle()?.nativeElement.contains(target)) return;
    this.quickOpen.set(false);
  }

  /** Escape closes the list and gives the focus back to the button that opened it. */
  protected onEscape(): void {
    if (!this.quickOpen()) return;
    this.quickOpen.set(false);
    this.quickToggle()?.nativeElement.focus();
  }

  protected onInput(): void {
    this.draftText.set(this.draft.value);
    this.resizeComposer();
  }

  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selected = Array.from(input.files ?? []);
    input.value = '';
    if (selected.length === 0) return;

    const typeError = attachmentTypeError(selected);
    if (typeError) {
      this.sendError.set(typeError);
      return;
    }
    const current = this.pendingFiles();
    if (current.length + selected.length > MAX_FILES) {
      this.sendError.set(`You can attach up to ${MAX_FILES} files per message.`);
      return;
    }
    const oversized = selected.find((f) => f.size > MAX_FILE_BYTES);
    if (oversized) {
      this.sendError.set(`"${oversized.name}" exceeds the 5 MB limit.`);
      return;
    }
    const empty = selected.find((f) => f.size === 0);
    if (empty) {
      this.sendError.set(`"${empty.name}" is empty and cannot be attached.`);
      return;
    }

    this.sendError.set(null);
    this.pendingFiles.set([...current, ...selected]);
  }

  protected removePendingFile(index: number): void {
    this.pendingFiles.update((files) => files.filter((_, i) => i !== index));
  }

  protected formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  protected isImage(attachment: TicketAttachment): boolean {
    return attachment.contentType.toLowerCase().startsWith('image/');
  }

  protected isVideo(attachment: TicketAttachment): boolean {
    return attachment.contentType.toLowerCase().startsWith('video/');
  }

  protected isMedia(attachment: TicketAttachment): boolean {
    return this.isImage(attachment) || this.isVideo(attachment);
  }

  protected mediaAttachments(attachments?: TicketAttachment[]): TicketAttachment[] {
    return (attachments ?? []).filter((a) => this.isMedia(a));
  }

  protected fileAttachments(attachments?: TicketAttachment[]): TicketAttachment[] {
    return (attachments ?? []).filter((a) => !this.isMedia(a));
  }

  protected activeMediaIndex(messageId: number, length: number): number {
    if (length <= 0) return 0;
    return (this.stackIndex()[messageId] ?? 0) % length;
  }

  protected stepStack(messageId: number, delta: number, length: number, event: Event): void {
    event.stopPropagation();
    if (length <= 1) return;
    const current = this.activeMediaIndex(messageId, length);
    const next = (current + delta + length) % length;
    this.stackIndex.update((map) => ({ ...map, [messageId]: next }));
  }

  protected setStackIndex(messageId: number, index: number, event: Event): void {
    event.stopPropagation();
    this.stackIndex.update((map) => ({ ...map, [messageId]: index }));
  }

  protected openLightbox(attachment: TicketAttachment): void {
    const url = this.mediaUrls()[attachment.id];
    if (!url || !this.isImage(attachment)) return;
    this.lightbox.set({ attachment, url });
  }

  protected closeLightbox(): void {
    this.lightbox.set(null);
  }

  protected downloadAttachment(ticketId: number, attachment: TicketAttachment, event?: Event): void {
    event?.stopPropagation();
    const cachedUrl = this.mediaUrls()[attachment.id];
    if (cachedUrl) {
      const link = document.createElement('a');
      link.href = cachedUrl;
      link.download = attachment.originalFilename;
      link.click();
      return;
    }
    this.ticketApi.downloadAttachment(ticketId, attachment.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = attachment.originalFilename;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => this.sendError.set(errorMessage(err)),
    });
  }

  private preloadMedia(list: { ticketId: number; attachments?: TicketAttachment[] }[]): void {
    for (const msg of list) {
      for (const a of msg.attachments ?? []) {
        if (!this.isMedia(a) || this.requestedMediaIds.has(a.id)) continue;
        this.requestedMediaIds.add(a.id);
        this.ticketApi.downloadAttachment(msg.ticketId, a.id).subscribe({
          next: (blob) => {
            const url = URL.createObjectURL(blob);
            this.createdObjectUrls.push(url);
            this.mediaUrls.update((map) => ({ ...map, [a.id]: url }));
          },
          error: () => undefined,
        });
      }
    }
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
    const files = this.pendingFiles();
    if ((!body && files.length === 0) || this.draft.invalid || this.sending()) return;

    this.sending.set(true);
    this.conversations.send(this.ticketId(), body, files).subscribe({
      next: () => {
        this.draft.reset();
        this.draftText.set('');
        this.pendingFiles.set([]);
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
