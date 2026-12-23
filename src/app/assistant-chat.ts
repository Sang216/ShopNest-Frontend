import { protectedRequest } from './auth';
import { HttpClient } from '@angular/common/http';
import { afterRenderEffect, ElementRef, viewChild, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-assistant-chat',
  template: `
    <button #launcher class="launcher" aria-label="Open ShopNest Assistant"
      (click)="launcher.hidden = true; panel.hidden = false; question.focus()">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
        <path d="M7 18H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-6l-5 4zM8 9h8M8 13h5"/>
      </svg>
    </button>
    <section #panel hidden aria-label="ShopNest Assistant" (keydown.escape)="close.click()">
      <header>
        <h2>ShopNest Assistant</h2>
        <button #close aria-label="Close chat" (click)="panel.hidden = true; launcher.hidden = false; launcher.focus()">&#215;</button>
      </header>
      <div role="log" aria-label="Conversation" tabindex="0" #log>
        <p>Hi! What would you like to know about ShopNest?</p>
        @for (message of messages(); track $index) {
          <p [class.mine]="message.mine">{{ message.text }}</p>
        }
        @if (pending()) { <p>Thinking…</p> }
      </div>
      <form (submit)="$event.preventDefault(); send(question)">
        <input #question aria-label="Ask ShopNest" placeholder="Ask ShopNest…" autocomplete="off"
          [readOnly]="pending()" (input)="draft.set(question.value)">
        <button [disabled]="pending() || !draft().trim()">Send</button>
      </form>
    </section>
  `,
  styles: [`
    :host { position:fixed; bottom:1rem; right:1rem; z-index:10; }
    [hidden] { display:none; }
    .launcher, section { box-shadow:0 8px 32px #152c2433; }
    .launcher { display:grid; place-items:center; width:3.6rem; height:3.6rem; border-radius:50%; }
    section { display:flex; flex-direction:column; width:min(23rem, 100vw - 2rem);
      height:min(32rem, 100dvh - 2rem); background:#faf8f2; border-radius:1rem; overflow:hidden; }
    header, form { display:flex; align-items:center; gap:.6rem; padding:.8rem; }
    header { background:#233b31; color:white; justify-content:space-between; padding:.4rem .4rem .4rem 1rem; }
    h2 { font-size:1.3rem; }
    header button { font-size:1.5rem; padding:.2rem .7rem; }
    header button:focus-visible { outline-color:white; }
    div { flex:1; overflow:auto; padding:1rem; }
    p { margin:0 0 .75rem; padding:.6rem .85rem; border-radius:1rem 1rem 1rem .2rem;
      background:white; width:fit-content; max-width:90%; overflow-wrap:anywhere; white-space:pre-wrap; }
    .mine { margin-left:auto; background:#dcebdc; border-radius:1rem 1rem .2rem; }
    form { background:white; }
    input { min-width:0; flex:1; font:inherit; border:1px solid #c7cbbd; padding:.5rem; }
    input, form button { border-radius:.6rem; }
    button:disabled { opacity:.55; cursor:default; }
  `],
})
export class AssistantChat {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  readonly draft = signal('');
  readonly pending = signal(false);
  readonly messages = signal<{ text: string; mine: boolean }[]>([]);

  private readonly log = viewChild.required<ElementRef<HTMLElement>>("log");

  constructor() {
    afterRenderEffect(() => {
      this.messages();
      const log = this.log().nativeElement;
      log.scrollTop = log.scrollHeight;
    });
  }

  send(input: HTMLInputElement) {
    const message = this.draft().trim();
    if (!message || this.pending()) return;
    this.messages.update(items => [...items, { text: message, mine: true }]);
    this.pending.set(true);
    input.value = '';
    this.draft.set('');
    input.focus();

    const finish = (answer?: string) => {
      this.pending.set(false);
      const text = answer?.trim() || 'I couldn’t get a reply. Please try again.';
      this.messages.update(items => [...items, { text, mine: false }]);
      if (!answer?.trim()) {
        input.value = message;
        this.draft.set(message);
      }
    };
    this.http.post<{ answer: string }>('/api/assistant/chat', { message }, { ...protectedRequest(), timeout: 60000 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: reply => finish(reply?.answer), error: () => finish() });
  }
}
