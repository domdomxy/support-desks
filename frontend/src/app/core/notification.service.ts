import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './config';
import { AppNotification, Notifications } from './notification.model';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);

  list(): Observable<Notifications> {
    return this.http.get<Notifications>(`${API_URL}/notifications`);
  }

  markSeen(id: number): Observable<AppNotification> {
    return this.http.patch<AppNotification>(`${API_URL}/notifications/${id}/seen`, {});
  }

  markAllSeen(): Observable<void> {
    return this.http.post<void>(`${API_URL}/notifications/seen-all`, {});
  }
}
