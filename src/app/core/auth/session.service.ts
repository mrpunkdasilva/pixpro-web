import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, finalize, firstValueFrom, map, shareReplay, throwError, type Observable } from 'rxjs';
import { ImageCacheService } from '@core/media';

import { AuthService, type ApiProfile, type RegisterInput, type TokenPair } from './auth.service';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

interface Session extends TokenPair {
  user: AuthUser;
}

const STORAGE_KEY = 'pixpro.session';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(AuthService);
  private readonly imageCache = inject(ImageCacheService);
  private readonly state = signal<Session | null>(null);
  private persistent = false;
  private refreshRequest?: Observable<string>;
  private generation = 0;

  readonly user = computed(() => this.state()?.user ?? null);
  readonly accessToken = computed(() => this.state()?.accessToken ?? null);
  readonly isAuthenticated = computed(() => this.state() !== null);

  constructor() {
    try {
      const temporary = sessionStorage.getItem(STORAGE_KEY);
      const raw = temporary ?? localStorage.getItem(STORAGE_KEY);
      const saved = raw ? (JSON.parse(raw) as Partial<Session>) : null;
      if (
        saved?.user?.id &&
        saved.accessToken &&
        saved.refreshToken &&
        (saved.user.role === 'user' || saved.user.role === 'admin')
      ) {
        this.persistent = temporary === null;
        this.state.set(saved as Session);
      }
    } catch {
      // A sessão ainda pode funcionar em memória.
    }
  }

  get revision(): number {
    return this.generation;
  }

  hasRole(...roles: Array<AuthUser['role']>): boolean {
    const user = this.user();
    return user !== null && roles.includes(user.role);
  }

  async login(email: string, password: string, remember = false): Promise<AuthUser> {
    const { user: profile, ...tokens } = await firstValueFrom(this.auth.login(email, password));
    const user: AuthUser = {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      role: profile.roles.includes('ADMIN') ? 'admin' : 'user',
    };
    this.generation++;
    this.refreshRequest = undefined;
    this.persistent = remember;
    this.save({ user, ...tokens });
    return user;
  }

  register(input: RegisterInput): Promise<ApiProfile> {
    return firstValueFrom(this.auth.register(input));
  }

  requestPasswordReset(email: string): Promise<void> {
    return firstValueFrom(this.auth.requestPasswordReset(email));
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const revision = this.revision;
    await firstValueFrom(this.auth.resetPassword(token, password));
    if (revision === this.revision) this.clear();
  }

  async logout(): Promise<void> {
    const revision = this.revision;
    try {
      if (this.isAuthenticated()) await firstValueFrom(this.auth.logout());
    } finally {
      if (revision === this.revision) this.clear();
    }
  }

  clearSession(): void {
    this.clear();
  }

  refresh(): Observable<string> {
    if (this.refreshRequest) return this.refreshRequest;
    const session = this.state();
    if (!session) return throwError(() => new Error('session_expired'));

    const revision = this.revision;
    const request = this.auth.refresh(session.refreshToken).pipe(
      map((tokens) => {
        if (revision !== this.revision) throw new Error('session_changed');
        this.save({ user: this.user()!, ...tokens });
        return tokens.accessToken;
      }),
      catchError((error: unknown) => {
        if (revision === this.revision && error instanceof HttpErrorResponse && error.status === 401) {
          this.clear();
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (this.refreshRequest === request) this.refreshRequest = undefined;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.refreshRequest = request;
    return request;
  }

  updateName(name: string): void {
    this.updateUser({ name });
  }

  updateUser(patch: Partial<Pick<AuthUser, 'name' | 'email'>>): AuthUser | null {
    const session = this.state();
    if (!session) return null;
    const user = {
      ...session.user,
      name: patch.name?.trim() || session.user.name,
      email: patch.email?.trim() || session.user.email,
    };
    this.save({ ...session, user });
    return user;
  }

  private save(session: Session): void {
    this.state.set(session);
    try {
      const storage = this.persistent ? localStorage : sessionStorage;
      const previous = this.persistent ? sessionStorage : localStorage;
      previous.removeItem(STORAGE_KEY);
      storage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // A sessão ainda pode funcionar em memória.
    }
  }

  private clear(): void {
    this.generation++;
    this.refreshRequest = undefined;
    this.state.set(null);
    void this.imageCache.clear().catch(() => undefined);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // A sessão em memória já foi encerrada.
    }
  }
}
