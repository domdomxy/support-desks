import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { AuthResponse, User } from './auth.model';
import { API_URL } from './config';

interface Session {
  token: string;
  user: User;
}

const STORAGE_KEY = 'supportdesk.session';

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

/**
 * Keeps the signed-in user and token. The session survives a page refresh because it is
 * kept in localStorage. Trade-off: script on the page can read it, so keep the app free of XSS.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = signal<Session | null>(readSession());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);
  readonly isAdmin = computed(() => this.session()?.user.role === 'ADMIN');
  readonly trustedHosts = computed(() => this.session()?.user.trustedHosts ?? []);

  /** True after the server rejected our token, so the login page can explain why we are there. */
  readonly sessionExpired = signal(false);

  /** True right after the user deleted their account, so the login page can confirm it. */
  readonly accountDeleted = signal(false);

  login(email: string, password: string): Observable<User> {
    return this.http.post<AuthResponse>(`${API_URL}/auth/login`, { email, password }).pipe(
      tap((res) => this.start(res)),
      map((res) => res.user),
    );
  }

  register(name: string, email: string, password: string): Observable<User> {
    return this.http.post<AuthResponse>(`${API_URL}/auth/register`, { name, email, password }).pipe(
      tap((res) => this.start(res)),
      map((res) => res.user),
    );
  }

  /**
   * Deletes the signed-in user's account and all of their tickets (the password is asked again).
   * On success the session is cleared and the user lands on the login page.
   */
  deleteAccount(password: string): Observable<void> {
    return this.http.delete<void>(`${API_URL}/auth/me`, { body: { password } }).pipe(
      tap(() => {
        this.accountDeleted.set(true);
        this.logout();
      }),
    );
  }

  /** Saves the signed-in user's own name and e-mail (normal users only). The password is needed only to change the e-mail. */
  updateProfile(name: string, email: string, currentPassword: string | null): Observable<User> {
    return this.http.patch<User>(`${API_URL}/auth/me`, { name, email, currentPassword }).pipe(
      tap((user) => {
        const current = this.session();
        if (current) this.save({ ...current, user });
      }),
    );
  }

  /** Keeps the account's trusted sites in step with what the server just answered. */
  setTrustedHosts(hosts: string[]): void {
    const current = this.session();
    if (current) this.save({ ...current, user: { ...current.user, trustedHosts: hosts } });
  }

  logout(): void {
    this.clear();
    this.router.navigate(['/login']);
  }

  /** Called when the API answers 401 to a request that carried a token. */
  expire(): void {
    this.sessionExpired.set(true);
    this.logout();
  }

  private start(res: AuthResponse): void {
    this.save({ token: res.token, user: res.user });
    this.sessionExpired.set(false);
    this.accountDeleted.set(false);
  }

  private save(session: Session): void {
    this.session.set(session);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // storage unavailable: the session just lasts until the page is closed
    }
  }

  private clear(): void {
    this.session.set(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // nothing to clean
    }
  }
}
