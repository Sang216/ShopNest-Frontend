import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, tap, throwError } from 'rxjs';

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
  private expiryTimer?: ReturnType<typeof setTimeout>;

  signup(credentials: Credentials) {
    return this.http.post<Account>(auth + '/auth/signup', credentials);
  }

  login(credentials: Credentials) {
    return this.http.post<{ token: string }>(auth + '/auth/login', credentials).pipe(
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
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const expires = JSON.parse(atob(payload)).exp * 1000;
    if (!Number.isFinite(expires) || expires <= Date.now()) throw new Error('Expired session');
    this.clear();
    this.name.set(name);
    this.currentToken.set(token);
    this.expiryTimer = setTimeout(() => this.expire(token), expires - Date.now());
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
  if (url.origin !== location.origin || !/^\/api\/(auth|catalog)\//.test(url.pathname)) return next(request);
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
