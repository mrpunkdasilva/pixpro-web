import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import type { Observable } from 'rxjs';

export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
}

interface UsersPage {
  items: UserRecord[];
  totalItems: number;
}

@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/users`;
  readonly pageSize = 10;

  list(page: number): Observable<UsersPage> {
    return this.http.get<UsersPage>(this.base, {
      params: { page, limit: this.pageSize },
    });
  }

  get(id: string): Observable<UserRecord> {
    return this.http.get<UserRecord>(this.url(id));
  }

  create(input: { name: string; email: string; password: string; status: UserStatus }): Observable<UserRecord> {
    return this.http.post<UserRecord>(this.base, input);
  }

  update(id: string, input: { name: string; status?: UserStatus }): Observable<UserRecord> {
    return this.http.patch<UserRecord>(this.url(id), input);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(this.url(id));
  }

  private url(id: string): string {
    return `${this.base}/${encodeURIComponent(id)}`;
  }
}
