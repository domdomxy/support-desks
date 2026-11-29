import { Component, DestroyRef, OnInit, computed, inject, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CategoryService } from '../../core/category.service';
import { ATTACHMENT_ACCEPT, ATTACHMENT_HINT, attachmentTypeError } from '../../core/attachment-rules';
import { errorMessage } from '../../core/http-error';
import { Category, Ticket } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';

@Component({
  selector: 'app-ticket-form',
  imports: [ReactiveFormsModule],
  templateUrl: './ticket-form.html',
})
/** The form to create a ticket. It lives in a side panel on the ticket list and tells its parent how it ended. */
export class TicketForm implements OnInit {
  private static readonly MAX_FILES = 5;
  private static readonly MAX_FILE_BYTES = 5 * 1024 * 1024;

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TicketService);
  private readonly categoryApi = inject(CategoryService);
  private readonly destroyRef = inject(DestroyRef);

  /** The ticket that was just created. */
  readonly created = output<Ticket>();
  readonly cancelled = output<void>();

  protected readonly categories = signal<Category[]>([]);

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(120)]],
    categoryId: this.fb.control<number | null>(null, Validators.required),
    description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(2000)]],
  });

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly pendingFiles = signal<File[]>([]);
  /** Object URLs for the thumbnails of selected images, keyed by file; revoked when a file is removed or the form closes. */
  private readonly previewUrls = new Map<File, string>();
  protected readonly pendingItems = computed(() =>
    this.pendingFiles().map((file) => ({ file, previewUrl: this.previewUrls.get(file) ?? null })),
  );
  protected readonly maxFiles = TicketForm.MAX_FILES;
  protected readonly accept = ATTACHMENT_ACCEPT;
  protected readonly hint = ATTACHMENT_HINT;

  constructor() {
    this.destroyRef.onDestroy(() => this.previewUrls.forEach((url) => URL.revokeObjectURL(url)));
  }

  ngOnInit(): void {
    this.categoryApi.list().subscribe({
      next: (list) => this.categories.set(list),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selected = Array.from(input.files ?? []);
    input.value = '';
    if (selected.length === 0) return;

    const typeError = attachmentTypeError(selected);
    if (typeError) {
      this.error.set(typeError);
      return;
    }
    const current = this.pendingFiles();
    if (current.length + selected.length > TicketForm.MAX_FILES) {
      this.error.set(`You can attach up to ${TicketForm.MAX_FILES} files.`);
      return;
    }
    const oversized = selected.find((f) => f.size > TicketForm.MAX_FILE_BYTES);
    if (oversized) {
      this.error.set(`"${oversized.name}" exceeds the 5 MB limit.`);
      return;
    }
    const empty = selected.find((f) => f.size === 0);
    if (empty) {
      this.error.set(`"${empty.name}" is empty and cannot be attached.`);
      return;
    }
    this.error.set(null);
    for (const file of selected) {
      if (file.type.startsWith('image/') && typeof URL.createObjectURL === 'function') {
        this.previewUrls.set(file, URL.createObjectURL(file));
      }
    }
    this.pendingFiles.set([...current, ...selected]);
  }

  protected removePendingFile(index: number): void {
    const file = this.pendingFiles()[index];
    const url = file && this.previewUrls.get(file);
    if (url) {
      URL.revokeObjectURL(url);
      this.previewUrls.delete(file);
    }
    this.pendingFiles.update((files) => files.filter((_, i) => i !== index));
  }

  protected fileExtension(name: string): string {
    const dot = name.lastIndexOf('.');
    return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1, dot + 5).toUpperCase() : 'FILE';
  }

  protected formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  protected showError(name: string): boolean {
    const control = this.form.get(name);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected submit(): void {
    const value = this.form.getRawValue();
    if (this.form.invalid || value.categoryId === null) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const payload = { title: value.title, description: value.description, categoryId: value.categoryId };
    const files = this.pendingFiles();
    const req$ = files.length > 0 ? this.api.createWithAttachments(payload, files) : this.api.create(payload);
    req$.subscribe({
      next: (ticket) => this.created.emit(ticket),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.submitting.set(false);
      },
    });
  }
}
