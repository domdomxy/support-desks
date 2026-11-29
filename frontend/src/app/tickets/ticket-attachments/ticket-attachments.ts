import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Conversation, ConversationService } from '../../core/conversation.service';
import { errorMessage } from '../../core/http-error';
import { TicketAttachment } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';

/**
 * The pictures and videos attached to a ticket, gathered from its conversation, so they can be seen
 * right under the description without scrolling through the messages. Shows nothing when there are none.
 * It joins the shared conversation of the ticket, so a file sent in the chat appears here at once.
 */
@Component({
  selector: 'app-ticket-attachments',
  templateUrl: './ticket-attachments.html',
})
export class TicketAttachments {
  private readonly conversations = inject(ConversationService);
  private readonly ticketApi = inject(TicketService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly conversation = signal<Conversation | null>(null);
  private readonly requestedMediaIds = new Set<number>();
  private readonly createdObjectUrls: string[] = [];

  readonly ticketId = input.required<number>();

  protected readonly error = signal<string | null>(null);
  protected readonly mediaUrls = signal<Record<number, string>>({});
  protected readonly lightbox = signal<{ attachment: TicketAttachment; url: string } | null>(null);
  protected readonly media = computed(() =>
    (this.conversation()?.messages() ?? [])
      .filter((m) => !m.automated)
      .flatMap((m) => m.attachments ?? [])
      .filter((a) => this.isMedia(a)),
  );

  constructor() {
    effect((onCleanup) => {
      const id = this.ticketId();
      untracked(() => this.conversation.set(this.conversations.watch(id)));
      onCleanup(() => this.conversations.unwatch(id));
    });

    // Fetch authenticated blob URLs for the previews.
    effect(() => {
      const list = this.media();
      untracked(() => this.preload(list));
    });

    this.destroyRef.onDestroy(() => {
      for (const url of this.createdObjectUrls) URL.revokeObjectURL(url);
    });
  }

  protected isImage(attachment: TicketAttachment): boolean {
    return attachment.contentType.toLowerCase().startsWith('image/');
  }

  protected isVideo(attachment: TicketAttachment): boolean {
    return attachment.contentType.toLowerCase().startsWith('video/');
  }

  private isMedia(attachment: TicketAttachment): boolean {
    return this.isImage(attachment) || this.isVideo(attachment);
  }

  protected openLightbox(attachment: TicketAttachment): void {
    const url = this.mediaUrls()[attachment.id];
    if (!url || !this.isImage(attachment)) return;
    this.lightbox.set({ attachment, url });
  }

  protected closeLightbox(): void {
    this.lightbox.set(null);
  }

  protected download(attachment: TicketAttachment, event?: Event): void {
    event?.stopPropagation();
    const url = this.mediaUrls()[attachment.id];
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.originalFilename;
      link.click();
      return;
    }
    this.ticketApi.downloadAttachment(attachment.ticketId, attachment.id).subscribe({
      next: (blob) => {
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = attachment.originalFilename;
        link.click();
        URL.revokeObjectURL(objectUrl);
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  private preload(list: TicketAttachment[]): void {
    for (const a of list) {
      if (this.requestedMediaIds.has(a.id)) continue;
      this.requestedMediaIds.add(a.id);
      this.ticketApi.downloadAttachment(a.ticketId, a.id).subscribe({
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
