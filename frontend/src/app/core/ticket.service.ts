import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';
import {
  CreateTicketRequest,
  Priority,
  Status,
  Ticket,
  TicketDetails,
  TicketMessage,
  TicketPage,
} from './ticket.model';

/** What the ticket list can be asked for. Everything is optional. */
export interface TicketQuery {
  status?: Status | '';
  priority?: Priority | '';
  categoryId?: number | '';
  /** The caller's own archive instead of the active list. */
  archived?: boolean;
  search?: string;
  sort?: 'priority' | 'newest' | 'oldest' | 'updated' | '';
  /** Starts at 0. */
  page?: number;
  size?: number;
}

@Injectable({ providedIn: 'root' })
export class TicketService {
  private readonly http = inject(HttpClient);

  list(query: TicketQuery = {}): Observable<TicketPage> {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.priority) params = params.set('priority', query.priority);
    if (query.categoryId !== undefined && query.categoryId !== '') params = params.set('categoryId', query.categoryId);
    if (query.archived) params = params.set('archived', true);
    if (query.search?.trim()) params = params.set('q', query.search.trim());
    if (query.sort) params = params.set('sort', query.sort);
    if (query.page) params = params.set('page', query.page);
    if (query.size) params = params.set('size', query.size);
    return this.http.get<TicketPage>(`${API_URL}/tickets`, { params });
  }

  get(id: number): Observable<TicketDetails> {
    return this.http.get<TicketDetails>(`${API_URL}/tickets/${id}`);
  }

  create(request: CreateTicketRequest): Observable<Ticket> {
    return this.http.post<Ticket>(`${API_URL}/tickets`, request);
  }

  createWithAttachments(request: CreateTicketRequest, files: File[]): Observable<Ticket> {
    const form = new FormData();
    form.append('title', request.title);
    form.append('description', request.description);
    form.append('categoryId', String(request.categoryId));
    for (const file of files) {
      form.append('files', file, file.name);
    }
    return this.http.post<Ticket>(`${API_URL}/tickets/with-attachments`, form);
  }

  /** Moves a ticket to the caller's own archive (true) or back (false). Users archive their own tickets, admins any. */
  archive(id: number, archived: boolean): Observable<Ticket> {
    return this.http.patch<Ticket>(`${API_URL}/tickets/${id}/archive`, { archived });
  }

  /** Users only: removes the ticket from their side. */
  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${API_URL}/tickets/${id}`);
  }

  updateStatus(id: number, status: Status): Observable<Ticket> {
    return this.http.patch<Ticket>(`${API_URL}/tickets/${id}/status`, { status });
  }

  updatePriority(id: number, priority: Priority): Observable<Ticket> {
    return this.http.patch<Ticket>(`${API_URL}/tickets/${id}/priority`, { priority });
  }

  messages(ticketId: number): Observable<TicketMessage[]> {
    return this.http.get<TicketMessage[]>(`${API_URL}/tickets/${ticketId}/messages`);
  }

  sendMessage(ticketId: number, body: string): Observable<TicketMessage> {
    return this.http.post<TicketMessage>(`${API_URL}/tickets/${ticketId}/messages`, { body });
  }

  sendMessageWithAttachments(ticketId: number, body: string, files: File[]): Observable<TicketMessage> {
    const form = new FormData();
    form.append('body', body);
    for (const file of files) {
      form.append('files', file, file.name);
    }
    return this.http.post<TicketMessage>(`${API_URL}/tickets/${ticketId}/messages/attachments`, form);
  }

  downloadAttachment(ticketId: number, attachmentId: number): Observable<Blob> {
    return this.http.get(`${API_URL}/tickets/${ticketId}/attachments/${attachmentId}`, {
      responseType: 'blob',
    });
  }
}
