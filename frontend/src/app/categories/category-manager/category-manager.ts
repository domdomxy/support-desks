import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { CategoryService } from '../../core/category.service';
import { highlight, matcher } from '../../core/highlight';
import { errorMessage } from '../../core/http-error';
import { Category } from '../../core/ticket.model';

/** Admin page: add, rename and delete the categories that users choose from. */
@Component({
  selector: 'app-category-manager',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './category-manager.html',
})
export class CategoryManager implements OnInit {
  private readonly api = inject(CategoryService);

  protected readonly categories = signal<Category[]>([]);
  protected readonly search = signal('');
  protected readonly highlight = highlight;
  protected readonly visible = computed(() => {
    const matches = matcher(this.search());
    return this.categories().filter((c) => matches(c.name));
  });
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** The category being renamed, and the one waiting for "yes, delete it". */
  protected readonly editingId = signal<number | null>(null);
  protected readonly deletingId = signal<number | null>(null);

  private readonly nameRules = [Validators.required, Validators.minLength(2), Validators.maxLength(50)];
  protected readonly newName = new FormControl('', { nonNullable: true, validators: this.nameRules });
  protected readonly editName = new FormControl('', { nonNullable: true, validators: this.nameRules });

  ngOnInit(): void {
    this.api.list().subscribe({
      next: (list) => {
        this.categories.set(list);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  protected add(event: Event): void {
    event.preventDefault();
    const name = this.newName.value.trim();
    if (!name || this.newName.invalid || this.busy()) return;
    this.run(this.api.create(name), (created) => {
      this.categories.update((list) => this.sorted([...list, created]));
      this.newName.reset();
    });
  }

  protected startEdit(category: Category): void {
    this.deletingId.set(null);
    this.editingId.set(category.id);
    this.editName.setValue(category.name);
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
  }

  protected saveEdit(event: Event, category: Category): void {
    event.preventDefault();
    const name = this.editName.value.trim();
    if (!name || this.editName.invalid || this.busy()) return;
    if (name === category.name) {
      this.cancelEdit();
      return;
    }
    this.run(this.api.rename(category.id, name), (renamed) => {
      this.categories.update((list) => this.sorted(list.map((c) => (c.id === renamed.id ? renamed : c))));
      this.cancelEdit();
    });
  }

  protected askDelete(category: Category): void {
    this.editingId.set(null);
    this.deletingId.set(category.id);
  }

  protected cancelDelete(): void {
    this.deletingId.set(null);
  }

  protected confirmDelete(category: Category): void {
    if (this.busy()) return;
    this.run(this.api.remove(category.id), () => {
      this.categories.update((list) => list.filter((c) => c.id !== category.id));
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

  private sorted(list: Category[]): Category[] {
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }
}
