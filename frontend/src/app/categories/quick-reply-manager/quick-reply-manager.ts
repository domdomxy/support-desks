import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, forkJoin } from 'rxjs';
import { Role } from '../../core/auth.model';
import { CategoryService } from '../../core/category.service';
import { errorMessage } from '../../core/http-error';
import {
  CategoryQuickReply,
  QUICK_REPLY_LABEL_MAX,
  QUICK_REPLY_TEXT_MAX,
  QuickReplyService,
} from '../../core/quick-reply.service';
import { Category } from '../../core/ticket.model';

interface Column {
  readonly audience: Role;
  readonly title: string;
  readonly intro: string;
}

/**
 * Admin page: the ready-to-send messages of one category, in two lists.
 * "Support" replies are offered to admins in the conversation; "User" replies to the person who opened the ticket.
 * Picking one only fills the message box, so the sender can still change it.
 */
@Component({
  selector: 'app-quick-reply-manager',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './quick-reply-manager.html',
})
export class QuickReplyManager implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly categoriesApi = inject(CategoryService);
  private readonly api = inject(QuickReplyService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly labelMax = QUICK_REPLY_LABEL_MAX;
  protected readonly textMax = QUICK_REPLY_TEXT_MAX;
  protected readonly columns: readonly Column[] = [
    {
      audience: 'ADMIN',
      title: 'Support replies',
      intro: 'Offered to the admin, in the conversations of tickets in this category.',
    },
    {
      audience: 'USER',
      title: 'User replies',
      intro: 'Offered to the person who opened the ticket, in the same conversations.',
    },
  ];

  protected readonly category = signal<Category | null>(null);
  protected readonly replies = signal<CategoryQuickReply[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** The reply being edited, and the one waiting for "yes, delete it". */
  protected readonly editingId = signal<number | null>(null);
  protected readonly deletingId = signal<number | null>(null);

  private categoryId = 0;

  private newForm() {
    return this.fb.group({
      label: ['', [Validators.required, Validators.maxLength(QUICK_REPLY_LABEL_MAX)]],
      text: ['', [Validators.required, Validators.maxLength(QUICK_REPLY_TEXT_MAX)]],
    });
  }
  protected readonly newForms = { ADMIN: this.newForm(), USER: this.newForm() };
  protected readonly editForm = this.newForm();

  ngOnInit(): void {
    this.categoryId = Number(this.route.snapshot.paramMap.get('id'));
    forkJoin({ categories: this.categoriesApi.list(), replies: this.api.list(this.categoryId) }).subscribe({
      next: ({ categories, replies }) => {
        this.category.set(categories.find((c) => c.id === this.categoryId) ?? null);
        this.replies.set(replies);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  protected listFor(audience: Role): CategoryQuickReply[] {
    return this.replies().filter((r) => r.audience === audience);
  }

  protected add(event: Event, audience: Role): void {
    event.preventDefault();
    const form = this.newForms[audience];
    if (form.invalid || this.busy()) {
      form.markAllAsTouched();
      return;
    }
    const { label, text } = form.getRawValue();
    this.run(this.api.create(this.categoryId, { audience, label, text }), (created) => {
      this.replies.update((list) => [...list, created]);
      form.reset();
    });
  }

  protected startEdit(reply: CategoryQuickReply): void {
    this.deletingId.set(null);
    this.editingId.set(reply.id);
    this.editForm.setValue({ label: reply.label, text: reply.text });
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
  }

  protected saveEdit(event: Event, reply: CategoryQuickReply): void {
    event.preventDefault();
    if (this.editForm.invalid || this.busy()) {
      this.editForm.markAllAsTouched();
      return;
    }
    const { label, text } = this.editForm.getRawValue();
    if (label.trim() === reply.label && text.trim() === reply.text) {
      this.cancelEdit();
      return;
    }
    this.run(this.api.update(this.categoryId, reply.id, { audience: reply.audience, label, text }), (saved) => {
      this.replies.update((list) => list.map((r) => (r.id === saved.id ? saved : r)));
      this.cancelEdit();
    });
  }

  protected askDelete(reply: CategoryQuickReply): void {
    this.editingId.set(null);
    this.deletingId.set(reply.id);
  }

  protected cancelDelete(): void {
    this.deletingId.set(null);
  }

  protected confirmDelete(reply: CategoryQuickReply): void {
    if (this.busy()) return;
    this.run(this.api.remove(this.categoryId, reply.id), () => {
      this.replies.update((list) => list.filter((r) => r.id !== reply.id));
      this.deletingId.set(null);
    });
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    this.busy.set(true);
    this.error.set(null);
    request.subscribe({
      next: (value) => {
        done(value);
        this.busy.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.busy.set(false);
      },
    });
  }
}
