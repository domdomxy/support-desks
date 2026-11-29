import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Role } from './auth.model';
import { API_URL } from './config';

/** A ready-to-send message saved for one category. `audience` is who is offered it: ADMIN = support, USER = the requester. */
export interface CategoryQuickReply {
  id: number;
  categoryId: number;
  audience: Role;
  label: string;
  text: string;
}

export interface QuickReplyInput {
  audience: Role;
  label: string;
  text: string;
}

/** The longest message the server accepts, and the limits of a quick reply (the same as the API's). */
export const QUICK_REPLY_LABEL_MAX = 60;
export const QUICK_REPLY_TEXT_MAX = 2000;

@Injectable({ providedIn: 'root' })
export class QuickReplyService {
  private readonly http = inject(HttpClient);

  /**
   * A requester always gets their own list. An admin gets both lists, or one when `audience` is given:
   * the chat asks for ADMIN, the management page for both.
   */
  list(categoryId: number, audience?: Role): Observable<CategoryQuickReply[]> {
    let params = new HttpParams();
    if (audience) params = params.set('audience', audience);
    return this.http.get<CategoryQuickReply[]>(`${this.url(categoryId)}`, { params });
  }

  /** Admins only. */
  create(categoryId: number, input: QuickReplyInput): Observable<CategoryQuickReply> {
    return this.http.post<CategoryQuickReply>(this.url(categoryId), input);
  }

  /** Admins only. */
  update(categoryId: number, id: number, input: QuickReplyInput): Observable<CategoryQuickReply> {
    return this.http.patch<CategoryQuickReply>(`${this.url(categoryId)}/${id}`, input);
  }

  /** Admins only. */
  remove(categoryId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.url(categoryId)}/${id}`);
  }

  private url(categoryId: number): string {
    return `${API_URL}/categories/${categoryId}/quick-replies`;
  }
}
