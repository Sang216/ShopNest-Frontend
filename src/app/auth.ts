import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, Subscription, switchMap, tap, throwError } from 'rxjs';

export interface Account { id: number; email: string | null; role: string }
interface Credentials { email: string; password: string }
const auth = '/api/auth';
export const needsSession = new HttpContextToken(() => false);
export const protectedRequest = () => ({ context: new HttpContext().set(needsSession, true) });

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly currentToken = signal<string | null>(null);
  private readonly name = signal('');
  readonly displayName = this.name.asReadonly();
  readonly token = this.currentToken.asReadonly();
  readonly signedIn = computed(() => !!this.token());
  private readonly isAdmin = signal(false);
  readonly admin = this.isAdmin.asReadonly();
  // Only user input extends the idle deadline. Background HTTP calls never extend it.
  private readonly idleMs = 5 * 60_000;
  private lastInput = 0;
  private expiresAt = 0;
  private renewAt = 0;
  private renewal?: Subscription;
  private listeners?: AbortController;
  private expiryTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  signup(credentials: Credentials) {
    return this.http.post<Account>(auth + '/auth/signup', credentials);
  }

  login(credentials: Credentials) {
    return this.http.post<{ token: string }>(auth + '/auth/login', credentials, { headers: { 'X-ShopNest-Login': '1' } }).pipe(
      tap(({ token }) => this.startSession(token, credentials.email.split('@')[0])),
    );
  }

  completeProviderLogin() {
    return this.http.post<{ token: string; displayName: string }>(auth + '/auth/browser/exchange', {},
      { headers: { 'X-ShopNest-Login': '1' } }).pipe(
      tap(({ token, displayName }) => this.startSession(token, displayName || 'Profile')),
    );
  }

  private startSession(token: string, name: string) {
    this.clear();
    this.lastInput = Date.now();
    this.installToken(token);
    this.name.set(name);
    this.listeners = new AbortController();
    const options = { passive: true, capture: true, signal: this.listeners.signal };
    for (const event of ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'wheel', 'scroll']) {
      document.addEventListener(event, this.recordInput, options);
    }
    this.schedule();
  }

  private installToken(token: string) {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const expires = JSON.parse(atob(payload)).exp * 1000;
    const now = Date.now();
    if (!Number.isFinite(expires) || expires <= now) throw new Error('Expired session');
    this.expiresAt = expires;
    this.renewAt = expires - Math.min(60_000, (expires - now) / 3);
    this.currentToken.set(token);
  }

  private readonly recordInput = () => {
    const now = Date.now();
    const token = this.token();
    if (!token) return;
    if (now >= Math.min(this.expiresAt, this.lastInput + this.idleMs)) {
      this.expire(token);
      return;
    }
    const previouslyNeeded = this.lastInput + this.idleMs > this.expiresAt;
    this.lastInput = now;
    if (!previouslyNeeded && now + this.idleMs > this.expiresAt) this.schedule();
  };

  private schedule() {
    clearTimeout(this.expiryTimer);
    const deadline = Math.min(this.lastInput + this.idleMs, this.expiresAt);
    const needsRenewal = this.lastInput + this.idleMs > this.expiresAt;
    const next = needsRenewal && !this.renewal ? Math.min(deadline, this.renewAt) : deadline;
    this.expiryTimer = setTimeout(() => this.checkSession(), Math.max(0, next - Date.now()));
  }

  private checkSession() {
    const token = this.token();
    if (!token) return;
    const now = Date.now();
    if (now >= Math.min(this.lastInput + this.idleMs, this.expiresAt)) {
      this.expire(token);
      return;
    }
    if (!this.renewal && now >= this.renewAt && this.lastInput + this.idleMs > this.expiresAt) {
      this.renewal = this.http.post<{ token: string }>(auth + '/user/renew', {}, protectedRequest()).subscribe({
        next: result => {
          this.renewal = undefined;
          if (this.token() !== token) return;
          if (Date.now() >= this.lastInput + this.idleMs) { this.expire(token); return; }
          try { this.installToken(result.token); }
          catch { this.expire(token); return; }
          this.schedule();
        },
        error: () => {
          this.renewal = undefined;
          if (this.token() !== token) return;
          this.renewAt = Date.now() + 5000;
          this.schedule();
        },
      });
    }
    this.schedule();
  }

  account() {
    const token = this.token();
    return this.http.get<Pick<Account, 'email' | 'role'>>(auth + '/auth/validateToken', protectedRequest()).pipe(
      switchMap(() => this.http.get<Account>(auth + '/user/me', protectedRequest())),
      tap(account => { if (token === this.token()) this.isAdmin.set(account.role === 'ADMIN'); }),
    );
  }

  signOut() {
    this.clear();
    void this.router.navigateByUrl('/signin');
  }

  expire(token: string) {
    if (token !== this.token()) return;
    this.clear();
    void this.router.navigate(['/signin'], { queryParams: { expired: '1' } });
  }

  private clear() {
    clearTimeout(this.expiryTimer);
    this.listeners?.abort();
    this.renewal?.unsubscribe();
    this.renewal = undefined;
    this.isAdmin.set(false);
    this.name.set('');
    this.currentToken.set(null);
  }
}

@Injectable({ providedIn: 'root' })
export class StorefrontGuard {
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  canActivate() {
    return this.session.signedIn() || this.router.createUrlTree(['/signin']);
  }
}

export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.context.get(needsSession)) return next(request);
  const url = new URL(request.url, location.origin);
  if (url.origin !== location.origin || !/^\/api\/(auth|catalog|assistant)\//.test(url.pathname)) return next(request);
  const session = inject(AuthSession);
  const token = session.token();
  if (!token) return next(request);
  return next(request.clone({ setHeaders: { Authorization: 'Bearer ' + token } })).pipe(
    catchError(error => {
      if (error instanceof HttpErrorResponse && error.status === 401) session.expire(token);
      return throwError(() => error);
    }),
  );
};
