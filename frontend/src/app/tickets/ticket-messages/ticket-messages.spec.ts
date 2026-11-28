import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/config';
import { TicketMessages } from './ticket-messages';

const session = {
  token: 'x',
  user: { id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER' },
};

describe('TicketMessages', () => {
  beforeEach(async () => {
    localStorage.setItem('supportdesk.session', JSON.stringify(session));
    await TestBed.configureTestingModule({
      imports: [TicketMessages],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => localStorage.clear());

  it('shows the conversation and sends a new message', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20)); // the first poll starts right away

    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([
      { id: 1, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'Hello support', createdAt: '2026-11-28T10:00:00Z' },
      { id: 2, ticketId: 7, authorId: 1, authorName: 'Support Admin', authorRole: 'ADMIN', body: 'We are on it', createdAt: '2026-11-28T10:05:00Z' },
    ]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Hello support');
    expect(root.textContent).toContain('We are on it');
    expect(root.querySelectorAll('.message.mine').length).toBe(1);
    expect(root.querySelectorAll('.message.theirs').length).toBe(1);

    const textarea = root.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'Thanks!';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const post = http.expectOne(`${API_URL}/tickets/7/messages`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ body: 'Thanks!' });
    post.flush({ id: 3, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'Thanks!', createdAt: '2026-11-28T10:06:00Z' });
    fixture.detectChanges();

    expect(root.textContent).toContain('Thanks!');
  });

  it('turns off the form when the ticket is closed', () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.componentRef.setInput('closed', true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
  });

  it('shows only the messages that match a search, and marks the match', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets/7/messages`).flush([
      { id: 1, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'My invoice is wrong', createdAt: '2026-11-28T10:00:00Z' },
      { id: 2, ticketId: 7, authorId: 1, authorName: 'Support Admin', authorRole: 'ADMIN', body: 'Checking the INVOICE now', createdAt: '2026-11-28T10:05:00Z' },
      { id: 3, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'Thanks', createdAt: '2026-11-28T10:06:00Z' },
    ]);
    const root = fixture.nativeElement as HTMLElement;

    fixture.componentRef.setInput('query', 'invoice');
    fixture.detectChanges();

    expect(root.querySelectorAll('.message').length).toBe(2);
    expect(root.textContent).not.toContain('Thanks');
    expect(Array.from(root.querySelectorAll('mark')).map((m) => m.textContent)).toEqual(['invoice', 'INVOICE']);
    expect(root.querySelector('.search-status')?.textContent).toContain('Showing 2 of 3 messages');

    fixture.componentRef.setInput('query', 'nothing like this');
    fixture.detectChanges();
    expect(root.textContent).toContain('No messages match');

    fixture.componentRef.setInput('query', '');
    fixture.detectChanges();
    expect(root.querySelectorAll('.message').length).toBe(3);
  });

  it('shows an automated message as a notice in the middle, not as somebody\'s bubble', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets/7/messages`).flush([
      { id: 1, ticketId: 7, authorId: 0, authorName: 'Support desk', authorRole: 'ADMIN', body: 'Thanks for contacting support.', automated: true, createdAt: '2026-11-28T10:00:00Z' },
      { id: 2, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'Hello', automated: false, createdAt: '2026-11-28T10:01:00Z' },
    ]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const notice = root.querySelector('.message.automated') as HTMLElement;
    expect(notice.textContent).toContain('Automated message');
    expect(notice.textContent).toContain('Thanks for contacting support.');
    expect(notice.querySelector('.role')).toBeNull(); // it is not a person, so no "admin" tag
    expect(notice.querySelector('.avatar')).toBeNull();
    expect(root.querySelectorAll('.message.mine, .message.theirs').length).toBe(1); // only Amira's own message
  });

  it('uses an arrow-only send button and expands a single-line input as text grows', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const textarea = root.querySelector('textarea') as HTMLTextAreaElement;
    const sendButton = root.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(textarea.getAttribute('rows')).toBe('1');
    expect(sendButton.getAttribute('aria-label')).toBe('Send message');
    expect(sendButton.textContent?.trim()).toBe('');
    expect(sendButton.querySelector('svg')).not.toBeNull();

    // Growing content expands height up to the max cap, and sending resets it
    Object.defineProperty(textarea, 'scrollHeight', { value: 96, configurable: true });
    textarea.value = 'A longer message that wraps onto multiple lines';
    textarea.dispatchEvent(new Event('input'));
    expect(textarea.style.height).toBe('96px');

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    http.expectNone({ method: 'POST', url: `${API_URL}/tickets/7/messages` });

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const post = http.expectOne({ method: 'POST', url: `${API_URL}/tickets/7/messages` });
    post.flush({ id: 1, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: textarea.value, automated: false, createdAt: '2026-11-28T10:06:00Z' });
    fixture.detectChanges();
    expect(textarea.style.height).toBe('');
  });
});
