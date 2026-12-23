import { AuthSession, sessionInterceptor } from './auth';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AssistantChat } from './assistant-chat';

it('opens chat, posts the question once and shows the assistant reply', () => {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([sessionInterceptor])),
      provideHttpClientTesting(),
      { provide: AuthSession, useValue: { token: () => 'test-session' } },
    ],
  });
  const fixture = TestBed.createComponent(AssistantChat);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector('button')!.click();
  expect(root.querySelector('section')!.hidden).toBe(false);
  const input = root.querySelector('input')!;
  input.value = '  How do I search? ';
  input.dispatchEvent(new Event('input'));
  const form = root.querySelector('form')!;
  form.requestSubmit();
  form.requestSubmit();
  const http = TestBed.inject(HttpTestingController);
  const request = http.expectOne({ method: 'POST', url: '/api/assistant/chat' });
  expect(request.request.headers.get('Authorization')).toBe('Bearer test-session');
  expect(request.request.body).toEqual({ message: 'How do I search?' });
  request.flush({ answer: 'Use the catalog search.' });
  fixture.detectChanges();
  expect(root.querySelector('[role=log]')!.textContent).toContain('Use the catalog search.');
  http.verify();
});
