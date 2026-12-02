import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, from, switchMap, throwError } from 'rxjs';
import { currentLang } from './i18n';
import { User } from './models';

/** Only the (non-secret) profile is kept in the browser: the session itself
 * lives in httpOnly cookies that JavaScript cannot read. */
const STORAGE_KEY = 'proppilot.user';
/** Pre-cookie versions stored the JWT here; it is removed on startup. */
const LEGACY_KEY = 'proppilot.session';

/** Sent on every API call. Cross-site forms cannot add it, so the API uses it
 * to reject CSRF attempts on cookie-authenticated requests. */
export const CSRF_HEADER = { 'X-Requested-With': 'PropPilot' } as const;

const isAuthUrl = (url: string) => /\/api\/auth\/(login|refresh|logout)$/.test(url);

function readUser(): User | null {
  try {
    localStorage.removeItem(LEGACY_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function writeUser(user: User | null) {
  try {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: the profile lives only in memory.
  }
}

/** Headers for raw `fetch` calls (the copilot stream) that skip HttpClient. */
export const apiHeaders = (): Record<string, string> => ({ ...CSRF_HEADER, 'X-Lang': currentLang() });

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly profile = signal<User | null>(readUser());
  private refreshing?: Promise<boolean>;

  readonly user = this.profile.asReadonly();
  readonly isLoggedIn = computed(() => !!this.profile());

  async login(email: string, password: string) {
    const { user } = await firstValueFrom(
      this.http.post<{ user: User }>('/api/auth/login', { email, password }),
    );
    this.setUser(user);
  }

  /**
   * Swaps the refresh cookie for a new access cookie. Concurrent 401s share
   * one request, so the rotated refresh token is only used once.
   */
  refresh(): Promise<boolean> {
    this.refreshing ??= fetch('/api/auth/refresh', { method: 'POST', headers: apiHeaders() })
      .then(async (res) => {
        if (!res.ok) return false;
        const body = (await res.json()) as { user: User };
        this.setUser(body.user);
        return true;
      })
      .catch(() => false)
      .finally(() => (this.refreshing = undefined));
    return this.refreshing;
  }

  logout() {
    // Revoke the refresh token server-side; the local state is cleared anyway.
    void fetch('/api/auth/logout', { method: 'POST', headers: apiHeaders() }).catch(() => undefined);
    this.expire();
  }

  /** The session ended (expired or revoked): forget the user and go to /login. */
  expire() {
    this.setUser(null);
    void this.router.navigateByUrl('/login');
  }

  private setUser(user: User | null) {
    this.profile.set(user);
    writeUser(user);
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  // X-Lang makes the API answer (errors, match reasons, AI output) in the UI language.
  const request = req.clone({ setHeaders: apiHeaders() });
  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status !== 401 || isAuthUrl(req.url)) return throwError(() => err);
      // The access cookie lasts minutes: renew it once and replay the request.
      return from(auth.refresh()).pipe(
        switchMap((ok) => {
          if (ok) return next(request);
          auth.expire();
          return throwError(() => err);
        }),
      );
    }),
  );
};

export const authGuard: CanActivateFn = () =>
  inject(Auth).isLoggedIn() ? true : inject(Router).createUrlTree(['/login']);

export const guestGuard: CanActivateFn = () =>
  inject(Auth).isLoggedIn() ? inject(Router).createUrlTree(['/']) : true;
