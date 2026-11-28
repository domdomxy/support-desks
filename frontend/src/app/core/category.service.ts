import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';
import { Category } from './ticket.model';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);

  list(): Observable<Category[]> {
    return this.http.get<Category[]>(`${API_URL}/categories`);
  }

  /** Admins only. */
  create(name: string): Observable<Category> {
    return this.http.post<Category>(`${API_URL}/categories`, { name });
  }

  /** Admins only. */
  rename(id: number, name: string): Observable<Category> {
    return this.http.patch<Category>(`${API_URL}/categories/${id}`, { name });
  }

  /** Admins only. The tickets of the category stay, without a category. */
  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${API_URL}/categories/${id}`);
  }
}
