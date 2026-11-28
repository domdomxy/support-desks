import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CategoryService } from '../../core/category.service';
import { errorMessage } from '../../core/http-error';
import { Category } from '../../core/ticket.model';
import { TicketService } from '../../core/ticket.service';

@Component({
  selector: 'app-ticket-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './ticket-form.html',
})
export class TicketForm implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TicketService);
  private readonly router = inject(Router);
  private readonly categoryApi = inject(CategoryService);

  protected readonly categories = signal<Category[]>([]);

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(120)]],
    categoryId: this.fb.control<number | null>(null, Validators.required),
    description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(2000)]],
  });

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.categoryApi.list().subscribe({
      next: (list) => this.categories.set(list),
      error: (err) => this.error.set(errorMessage(err)),
    });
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
    this.api.create({ title: value.title, description: value.description, categoryId: value.categoryId }).subscribe({
      next: (ticket) => this.router.navigate(['/tickets', ticket.id]),
      error: (err) => {
        this.error.set(errorMessage(err));
        this.submitting.set(false);
      },
    });
  }
}
