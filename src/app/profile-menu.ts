import { RouterLink } from '@angular/router';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AuthSession } from './auth';

@Component({
  selector: 'app-profile-menu',
  imports: [RouterLink],
  host: {
    '(document:click)': 'outside($event)',
    '(keydown.escape)': 'close(true)',
    '(focusout)': 'outsideFocus($event)',
  },
  template: `
    <button #trigger type="button" class="trigger" [attr.aria-expanded]="open()" (click)="toggle()">
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="7" r="4"/>
        <path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg>
      <span>{{ session.displayName() }}</span>
    </button>
    @if (open()) {
      <div class="panel">
        <button type="button" [attr.aria-expanded]="showProfile()" (click)="showProfile.set(!showProfile())">View profile</button>
        @if (showProfile()) {
          @if (profile.isLoading()) { <p role="status">Loading profile…</p> }
          @else if (profile.error()) {
            <p role="alert">Couldn’t load your profile.</p>
            <button type="button" (click)="profile.reload()">Retry</button>
          } @else if (profile.value(); as user) {
            <dl>@if (user.email) { <dt>Email</dt><dd>{{ user.email }}</dd> }<dt>Role</dt><dd>{{ user.role }}</dd></dl>
          }
        }
        <a routerLink="/manage" (click)="close()">Manage catalog</a>
        <button type="button" (click)="session.signOut()">Sign out</button>
      </div>
    }
  `,
  styles: [`
    :host { position: relative; }
    button { background: transparent; color: inherit; }
    .trigger { display: flex; align-items: center; gap: .35rem; padding: .5rem .1rem; }
    .trigger span { max-width: clamp(3rem, 12vw, 10rem); overflow: hidden; text-overflow: ellipsis; }
    .panel { position: absolute; right: 0; top: 100%; z-index: 2; background: #faf8f2; border: 1px solid #c7cbbd;
      padding: .5rem; width: min(16rem, 85vw); box-shadow: 0 .4rem 1rem #233b311a; }
    .panel :is(button, a) { display: block; width: 100%; padding: .5rem 1rem; text-align: start; font: inherit; text-decoration: none; }
    .panel :is(button, a):hover { background: #e9e6dc; }
    dl { padding-inline: .8rem; overflow-wrap: anywhere; } dd { margin: 0 0 .5rem; }
  `],
})
export class ProfileMenu {
  protected readonly session = inject(AuthSession);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  protected readonly open = signal(false);
  protected readonly showProfile = signal(false);
  protected readonly profile = rxResource({
    params: () => this.session.token() ?? undefined,
    stream: () => this.session.account(),
  });
  protected toggle() {
    if (this.open()) this.close();
    else this.open.set(true);
  }
  protected close(focus = false) {
    this.showProfile.set(false);
    this.open.set(false);
    if (focus) this.trigger().nativeElement.focus();
  }
  protected outside(event: MouseEvent) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }
  protected outsideFocus(event: FocusEvent) {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) this.close();
  }
}
