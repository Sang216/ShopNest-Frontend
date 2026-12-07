import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Observable } from 'rxjs';
import { AuthSession } from './auth';

@Component({
  selector: 'app-auth-form',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <h1>{{ signup ? 'Create account' : 'Sign in' }}</h1>
    @if (notice) { <p role="status">{{ notice }}</p> }
    <form [formGroup]="form" (ngSubmit)="submit()">
      <label>Email <input type="email" formControlName="email" autocomplete="username" required></label>
      <label>Password <input type="password" formControlName="password"
        [autocomplete]="signup ? 'new-password' : 'current-password'" required></label>
      @if (signup) { <small>Use at least 7 characters.</small> }
      @if (error()) { <p role="alert">{{ error() }}</p> }
      <button type="submit" [disabled]="busy()">{{ signup ? 'Create account' : 'Sign in' }}</button>
    </form>
    @if (!signup) {
      <div class="providers">
        <a href="/api/auth/auth/browser/start/google">Continue with Google</a>
        <a href="/api/auth/auth/browser/start/github">Continue with GitHub</a>
      </div>
    }
    <a [routerLink]="signup ? '/signin' : '/signup'">{{ signup ? 'Already registered? Sign in' : 'Create an account' }}</a>
  `,
  styles: [`h1 { font-size: 2rem; }
    form, label { display: grid; gap: .4rem; }
    form { max-width: 24rem; gap: 1rem; margin: 1rem 0; }
    .providers { display: grid; max-width: 24rem; gap: .5rem; margin-bottom: 1rem; }
    .providers a { border: 1px solid currentColor; padding: .5rem; text-align: center; text-decoration: none; }
    input { font: inherit; padding: .5rem; }`],
})
export class AuthForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(AuthSession);
  private readonly destroy = inject(DestroyRef);
  protected readonly signup = this.route.snapshot.data['signup'] === true;
  protected readonly notice = this.route.snapshot.queryParamMap.has('expired') ? 'Your session expired. Sign in again.'
    : this.route.snapshot.queryParamMap.has('registered') ? 'Account created. Sign in to continue.' : '';

  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', this.signup ? [Validators.required, Validators.minLength(7), Validators.pattern(/\S/)] : Validators.required],
  });

  ngOnInit() {
    if (!this.route.snapshot.data['exchange']) return;
    this.busy.set(true);
    this.session.completeProviderLogin().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: () => void this.router.navigateByUrl('/', { replaceUrl: true }),
      error: () => this.error.set('Provider sign-in could not be completed. Please sign in again.'),
    });
  }

  protected submit() {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.error.set(this.form.controls.email.invalid ? 'Enter a valid email address.' :
        this.signup ? 'Enter a nonblank password of at least 7 characters.' : 'Enter your password.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    const credentials = this.form.getRawValue();
    const request: Observable<unknown> = this.signup ? this.session.signup(credentials) : this.session.login(credentials);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        this.form.controls.password.reset();
        if (this.signup) void this.router.navigate(['/signin'], { queryParams: { registered: '1' } });
        else void this.router.navigateByUrl('/');
      },
      error: (err: HttpErrorResponse) => {
        if (this.signup && err.status === 409) this.error.set('An account already exists for this email.');
        else if (!this.signup && err.status === 401) this.error.set('Incorrect email or password.');
        else this.error.set('Unable to complete the request. Please try again.');
      },
    });
  }
}
