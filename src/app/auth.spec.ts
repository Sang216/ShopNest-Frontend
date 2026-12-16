import { HttpClient, HttpContext } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { ProfileMenu } from './profile-menu';
import { appConfig } from './app.config';
import { AuthSession, needsSession } from './auth';

const prefix = '/api/auth';
const user = { email: 'shopper@example.test', id: 1, role: 'USER' };
const credentials = { email: user.email, password: 'test-only' };
const mockToken = () => 'test.' + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })) + '.test';

describe('Account sessions', () => {
  let http: HttpTestingController;
  let session: AuthSession;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(AuthSession);
  });
  afterEach(() => { http.verify(); });

  function submit(page: RouterTestingHarness) {
    const view = page.routeNativeElement!;
    for (const [key, value] of Object.entries(credentials)) {
      const input = view.querySelector<HTMLInputElement>('[formControlName="' + key + '"]')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    view.querySelector('form')!.dispatchEvent(new Event('submit'));
    page.detectChanges();
  }

  function login() {
    const token = mockToken();
    session.login(credentials).subscribe();
    http.expectOne(prefix + '/auth/login').flush({ token });
    return token;
  }

  it.each(['/', '/cart', '/manage', '/products/example'])('requires sign-in at %s', async path => {
    const page = await RouterTestingHarness.create(path);
    expect(TestBed.inject(Router).url).toBe('/signin');
    expect(page.routeNativeElement?.querySelector('a[href$="/start/google"]')).toBeTruthy();
    expect(page.routeNativeElement?.querySelector('a[href$="/start/github"]')).toBeTruthy();
    http.expectNone(req => req.url.startsWith('/api/catalog'));
  });

  it('exchanges the OAuth callback once and opens the catalog', async () => {
    const page = await RouterTestingHarness.create('/signin/complete');
    const exchange = http.expectOne({ method: 'POST', url: prefix + '/auth/browser/exchange' });
    expect(exchange.request.headers.get('X-ShopNest-Login')).toBe('1');
    exchange.flush({ token: mockToken(), displayName: 'Ada' });
    await page.fixture.whenStable();
    expect(session.displayName()).toBe('Ada');
    expect(TestBed.inject(Router).url).toBe('/');
    http.expectOne('/api/catalog/products').flush([]);
  });

  it('handles duplicate signup and routes successful registration to sign-in', async () => {
    const page = await RouterTestingHarness.create('/signup');
    submit(page);
    const duplicate = http.expectOne({ method: 'POST', url: prefix + '/auth/signup' });
    expect(duplicate.request.body).toEqual(credentials);
    duplicate.flush(null, { status: 409, statusText: 'Conflict' });
    page.detectChanges();
    expect(page.routeNativeElement?.textContent).toContain('already exists');
    submit(page);
    http.expectOne(prefix + '/auth/signup').flush(user, { status: 201, statusText: 'Created' });
    await page.fixture.whenStable();
    expect(page.routeNativeElement?.textContent).toContain('Account created');
    expect(session.signedIn()).toBe(false);
  });

  it('returns home after login and offers profile details and sign-out in the header', async () => {
    const page = await RouterTestingHarness.create('/signin');
    expect(TestBed.inject(Router).url).toBe('/signin');
    submit(page);
    http.expectOne(prefix + '/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    page.detectChanges();
    expect(page.routeNativeElement?.textContent).toContain('Incorrect email or password');
    submit(page);
    const token = mockToken();
    http.expectOne(prefix + '/auth/login').flush({ token });
    await vi.waitFor(() => {
      page.detectChanges();
      expect(TestBed.inject(Router).url).toBe('/');
    });
    http.expectOne('/api/catalog/products').flush([]);
    const menu = TestBed.createComponent(ProfileMenu);
    menu.detectChanges();
    const element = menu.nativeElement as HTMLElement;
    expect(element.textContent).toContain('shopper');
    expect(element.textContent).not.toContain('Sign out');
    element.querySelector('button')!.click();
    menu.detectChanges();
    expect(element.textContent).toContain('Sign out');
    element.querySelector<HTMLButtonElement>('.panel button')!.click();
    const validation = http.expectOne(prefix + '/auth/validateToken');
    expect(validation.request.headers.get('Authorization')).toBe('Bearer ' + token);
    validation.flush({ email: user.email, role: 'USER' });
    const me = http.expectOne(prefix + '/user/me');
    expect(me.request.headers.get('Authorization')).toBe('Bearer ' + token);
    me.flush(user);
    await page.fixture.whenStable();
    menu.detectChanges();
    expect(element.textContent).toContain(user.email);
    expect(element.textContent).toContain(user.role);
    element.querySelector<HTMLButtonElement>('.panel button:last-child')!.click();
    await page.fixture.whenStable();
    expect(session.signedIn()).toBe(false);
  });

  it('clears a rejected session before fetching the profile', async () => {
    login();
    const page = await RouterTestingHarness.create('/signin');
    TestBed.createComponent(ProfileMenu).detectChanges();
    http.expectOne(prefix + '/auth/validateToken').flush(null, { status: 401, statusText: 'Unauthorized' });
    await page.fixture.whenStable();
    expect(TestBed.inject(Router).url).toContain('expired=1');
    expect(session.signedIn()).toBe(false);
    http.expectNone(prefix + '/user/me');
  });

  it('renews while the shopper interacts, then signs out five minutes after the last input', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2025-01-01T00:00:00Z'));
      const makeToken = () => 'test.' + btoa(JSON.stringify({ exp: Date.now() / 1000 + 300 })) + '.test';
      session.login(credentials).subscribe();
      http.expectOne(prefix + '/auth/login').flush({ token: makeToken() });
      vi.advanceTimersByTime(180_000);
      document.dispatchEvent(new Event('keydown'));
      vi.advanceTimersByTime(60_000);
      const renew = http.expectOne({ method: 'POST', url: prefix + '/user/renew' });
      expect(renew.request.headers.get('Authorization')).toBe('Bearer ' + session.token());
      renew.flush({ token: makeToken() });
      vi.advanceTimersByTime(239_999);
      expect(session.signedIn()).toBe(true);
      vi.advanceTimersByTime(1);
      expect(session.signedIn()).toBe(false);
      http.expectNone(prefix + '/user/renew');
    } finally { vi.useRealTimers(); }
  });

  it('sends a bearer only for opted-in requests to the configured proxy paths', () => {
    const token = login();
    const client = TestBed.inject(HttpClient);
    for (const [url, protectedCall, expected] of [
      ['/api/catalog/products', false, null],
      ['/api/auth/auth/healthcheck', false, null],
      ['/api/catalog/products/123', true, 'Bearer ' + token],
      ['https://example.test/api/auth/user/me', true, null],
      ['/api/catalog-other/products', true, null],
    ] as const) {
      client.get(url, { context: new HttpContext().set(needsSession, protectedCall) }).subscribe();
      const call = http.expectOne(url);
      expect(call.request.headers.get('Authorization')).toBe(expected);
      call.flush({});
    }
  });
});
