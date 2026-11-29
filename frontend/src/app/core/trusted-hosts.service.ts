import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { AuthService } from './auth.service';
import { API_URL } from './config';

interface HostsResponse {
  hosts: string[];
}

/**
 * The sites this person let open without the "Leaving Support desk" prompt.
 *
 * The list is kept on the account (server side), not in the browser: it follows the person to every
 * device and never carries over to another account that shares this browser. The server sends it with
 * the signed-in user, and every change made here is written to the account and then copied into the
 * session, so the prompt and the Account page always see the same list.
 */
@Injectable({ providedIn: 'root' })
export class TrustedHostsService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  /** Host names in lower case, as URL.hostname reports them. */
  readonly hosts = this.auth.trustedHosts;

  isTrusted(host: string): boolean {
    return this.hosts().includes(host.toLowerCase());
  }

  trust(host: string): Observable<string[]> {
    return this.update(this.http.put<HostsResponse>(`${API_URL}/trusted-hosts/${encodeURIComponent(host)}`, null));
  }

  revoke(host: string): Observable<string[]> {
    return this.update(this.http.delete<HostsResponse>(`${API_URL}/trusted-hosts/${encodeURIComponent(host)}`));
  }

  revokeAll(): Observable<string[]> {
    return this.update(this.http.delete<HostsResponse>(`${API_URL}/trusted-hosts`));
  }

  private update(request: Observable<HostsResponse>): Observable<string[]> {
    return request.pipe(
      map((res) => res.hosts),
      tap((hosts) => this.auth.setTrustedHosts(hosts)),
    );
  }
}
