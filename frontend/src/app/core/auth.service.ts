import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { AuthResponse, User } from './models';
import { tap } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  user: User | null = null;
  // Access tokens live only in memory. A browser refresh/new tab always requires login.
  private accessToken = '';

  get token(): string {
    return this.accessToken;
  }

  get isLoggedIn(): boolean {
    return !!this.token;
  }

  register(body: { fullName: string; email: string; password: string }) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, body).pipe(tap((r) => this.store(r)));
  }

  login(body: { email: string; password: string }) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, body).pipe(tap((r) => this.store(r)));
  }

  forgot(email: string) {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/auth/forgot-password`, { email });
  }

  me() {
    return this.http.get<User>(`${environment.apiUrl}/auth/me`).pipe(tap((u) => (this.user = u)));
  }

  /** No persisted session is restored on application startup. */
  async initialize(): Promise<void> {
    // Remove tokens written by older versions so they cannot restore a session.
    localStorage.removeItem('finora_token');
    sessionStorage.removeItem('finora_token_session');
    this.accessToken = '';
    this.user = null;
  }

  logout() {
    const token = this.token;
    if (token) {
      this.http.post(`${environment.apiUrl}/auth/logout`, {}).subscribe({ error: () => undefined });
    }
    this.clearSession();
    void this.router.navigateByUrl('/login');
  }

  /** Clears the session on a 401; navigates to login only after initial navigation. */
  expire() {
    this.clearSession();
    if (this.router.navigated) void this.router.navigateByUrl('/login');
  }

  private clearSession() {
    this.accessToken = '';
    localStorage.removeItem('finora_token');
    sessionStorage.removeItem('finora_token_session');
    this.user = null;
  }

  private store(r: AuthResponse) {
    localStorage.removeItem('finora_token');
    sessionStorage.removeItem('finora_token_session');
    this.accessToken = r.token;
    this.user = r.user;
  }
}
