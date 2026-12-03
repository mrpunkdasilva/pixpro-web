import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import type { Observable } from 'rxjs';

export interface ApiProfile {
  id: string;
  email: string;
  name: string;
  roles: string[];
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/auth`;

  login(email: string, password: string): Observable<TokenPair & { user: ApiProfile }> {
    return this.http.post<TokenPair & { user: ApiProfile }>(`${this.base}/login`, { email, password });
  }

  register(input: RegisterInput): Observable<ApiProfile> {
    return this.http.post<ApiProfile>(`${this.base}/register`, input);
  }

  refresh(refreshToken: string): Observable<TokenPair> {
    return this.http.post<TokenPair>(`${this.base}/refresh`, { refreshToken });
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${this.base}/logout`, null);
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.http.post<void>(`${this.base}/forgot-password`, { email });
  }

  resetPassword(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/reset-password`, { token, newPassword });
  }
}
