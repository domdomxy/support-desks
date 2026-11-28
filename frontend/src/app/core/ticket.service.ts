import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';
import { Category, CreateTicketRequest, Priority, Status, Ticket, TicketDetails, TicketMessage } from './ticket.model';

@Injectable({ providedIn: 'root' })
export class TicketService {
  private readonly http = inject(HttpClient);

  list(status: Status | '' = '', priority: Priority | '' = '', category: Category | '' = ''): Observable<Ticket[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (priority) params = params.set('priority', priority);
    if (category) params = params.set('category', category);
    return this.http.get<Ticket[]>(`${API_URL}/tickets`, { params });
  }

  get(id: number): Observable<TicketDetails> {
    return this.http.get<TicketDetails>(`${API_URL}/tickets/${id}`);
  }

  create(request: CreateTicketRequest): Observable<Ticket> {
    return this.http.post<Ticket>(`${API_URL}/tickets`, request);
  }

  updateStatus(id: number, status: Status): Observable<Ticket> {
    return this.http.patch<Ticket>(`${API_URL}/tickets/${id}/status`, { status });
  }

  messages(ticketId: number): Observable<TicketMessage[]> {
    return this.http.get<TicketMessage[]>(`${API_URL}/tickets/${ticketId}/messages`);
  }

  sendMessage(ticketId: number, body: string): Observable<TicketMessage> {
    return this.http.post<TicketMessage>(`${API_URL}/tickets/${ticketId}/messages`, { body });
  }
}
