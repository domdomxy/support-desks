import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { ConversationService } from '../../core/conversation.service';
import { NotificationService } from '../../core/notification.service';
import { TicketMessage } from '../../core/ticket.model';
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

    // the sender's own message has no icon; the other person's has an icon and a name
    const mine = root.querySelector('.message.mine') as HTMLElement;
    expect(mine.querySelector('.avatar')).toBeNull();
    expect(mine.textContent).toContain('Hello support');
    const theirs = root.querySelector('.message.theirs') as HTMLElement;
    expect(theirs.querySelector('.avatar')).not.toBeNull();
    expect(theirs.querySelector('header strong')?.textContent).toContain('Support Admin');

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

  describe('quick replies', () => {
    function open(inputs: Record<string, unknown> = {}) {
      const fixture = TestBed.createComponent(TicketMessages);
      fixture.componentRef.setInput('ticketId', 7);
      for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const toggle = () => root.querySelector('button.quick-btn') as HTMLButtonElement;
      const item = (label: string) =>
        Array.from(root.querySelectorAll('.quick-item')).find((b) => b.querySelector('.quick-label')?.textContent === label) as HTMLButtonElement;
      const box = () => root.querySelector('textarea') as HTMLTextAreaElement;
      return { fixture, root, toggle, item, box, http: TestBed.inject(HttpTestingController) };
    }

    it('starts closed and opens from the lightning button', () => {
      const { fixture, root, toggle } = open({ status: 'IN_PROGRESS' });
      expect(root.querySelector('.quick-tray')).toBeNull();
      expect(toggle().getAttribute('aria-expanded')).toBe('false');

      toggle().click();
      fixture.detectChanges();

      expect(root.querySelector('.quick-tray')).not.toBeNull();
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      expect(toggle().getAttribute('aria-controls')).toBe(root.querySelector('.quick-tray')?.id);
    });

    it('offers the requester replies that match the status of the ticket', () => {
      const { fixture, root, toggle } = open({ status: 'IN_PROGRESS' });
      toggle().click();
      fixture.detectChanges();

      expect(root.textContent).toContain('Ask for an update');
      expect(root.textContent).not.toContain('Acknowledge'); // that one is for support
      expect(root.querySelector('.quick-hint')).toBeNull();
    });

    it('warns the requester on a resolved ticket that a message reopens it', () => {
      const { fixture, root, toggle } = open({ status: 'RESOLVED' });
      toggle().click();
      fixture.detectChanges();

      expect(root.querySelector('.quick-hint')?.textContent).toContain('reopens');
      expect(root.textContent).toContain('It is still happening');
      expect(root.textContent).not.toContain('Say thanks');
    });

    it('puts the chosen reply in the message box without sending it', () => {
      const { fixture, root, toggle, item, box, http } = open({ status: 'IN_PROGRESS' });
      toggle().click();
      fixture.detectChanges();

      item('Ask for an update').click();
      fixture.detectChanges();

      expect(box().value).toBe('Hello, is there any update on my ticket? Thank you for your help.');
      expect(root.querySelector('.quick-tray')).toBeNull(); // the list closes
      http.expectNone({ method: 'POST', url: `${API_URL}/tickets/7/messages` }); // nothing is sent by itself
      expect((root.querySelector('button.send-btn') as HTMLButtonElement).disabled).toBe(false); // but it can be sent
    });

    it('adds the reply after what is already typed', () => {
      const { fixture, toggle, item, box } = open({ status: 'IN_PROGRESS' });
      box().value = 'My order number is 4521.';
      box().dispatchEvent(new Event('input'));
      toggle().click();
      fixture.detectChanges();

      item('Say thanks').click();
      fixture.detectChanges();

      expect(box().value).toBe('My order number is 4521.\n\nThank you for your help.');
    });

    it('does not squeeze in a reply that would pass the 2000 character limit', () => {
      const { fixture, root, toggle, item, box } = open({ status: 'IN_PROGRESS' });
      const long = 'a'.repeat(1990);
      box().value = long;
      box().dispatchEvent(new Event('input'));
      toggle().click();
      fixture.detectChanges();

      item('Say thanks').click();
      fixture.detectChanges();

      expect(box().value).toBe(long);
      expect(root.querySelector('.alert.error')?.textContent).toContain('longer than 2000 characters');
    });

    it('closes on Escape and on a click elsewhere', () => {
      const { fixture, root, toggle } = open({ status: 'IN_PROGRESS' });
      toggle().click();
      fixture.detectChanges();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(root.querySelector('.quick-tray')).toBeNull();

      toggle().click();
      fixture.detectChanges();
      document.body.click();
      fixture.detectChanges();
      expect(root.querySelector('.quick-tray')).toBeNull();
    });

    it('offers support its own replies, and says that a first reply moves a new ticket to In progress', () => {
      localStorage.setItem(
        'supportdesk.session',
        JSON.stringify({ token: 'x', user: { id: 1, name: 'Support Admin', email: 'admin@example.com', role: 'ADMIN' } }),
      );
      const { fixture, root, toggle } = open({ status: 'NEW' });
      toggle().click();
      fixture.detectChanges();

      expect(root.textContent).toContain('Acknowledge');
      expect(root.textContent).not.toContain('Ask for an update');
      expect(root.querySelector('.quick-hint')?.textContent).toContain('In progress');
    });

    it('is not offered when the ticket is closed or deleted, because nobody can write', () => {
      expect(open({ status: 'CLOSED', closed: true }).toggle()).toBeNull();
      expect(open({ status: 'NEW', deleted: true }).toggle()).toBeNull();
    });
  });

  it('turns off the form when the ticket is closed', () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.componentRef.setInput('closed', true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
  });

  it('turns off the form when the requester deleted the ticket', () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.componentRef.setInput('deleted', true);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('form')).toBeNull();
    expect(root.textContent).toContain('The requester deleted this ticket, so it is read-only.');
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

  it('allows attaching files and sends them via the attachments endpoint', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const fileInput = root.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['hello'], 'screenshot.png', { type: 'image/png' });
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(root.querySelector('.pending-attachments')?.textContent).toContain('screenshot.png');

    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    const post = http.expectOne({ method: 'POST', url: `${API_URL}/tickets/7/messages/attachments` });
    expect(post.request.body instanceof FormData).toBe(true);
    post.flush({
      id: 2,
      ticketId: 7,
      authorId: 5,
      authorName: 'Amira',
      authorRole: 'USER',
      body: '',
      automated: false,
      createdAt: '2026-11-28T10:07:00Z',
      attachments: [
        {
          id: 10,
          ticketId: 7,
          messageId: 2,
          originalFilename: 'screenshot.png',
          contentType: 'image/png',
          sizeBytes: 5,
          createdAt: '2026-11-28T10:07:00Z',
        },
      ],
    });
    fixture.detectChanges();

    const previewReq = http.expectOne(`${API_URL}/tickets/7/attachments/10`);
    expect(previewReq.request.responseType).toBe('blob');
    previewReq.flush(new Blob(['hello'], { type: 'image/png' }));
    fixture.detectChanges();

    expect(root.querySelector('.pending-attachments')).toBeNull();
    expect(root.querySelector('.media-single')).not.toBeNull();
    expect(root.querySelector('.media-single .media-badge')?.textContent).toContain('Picture');
  });

  it('refuses files that are not images or videos', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const fileInput = root.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.accept).toContain('video/mp4');
    expect(fileInput.accept).not.toContain('pdf');

    const file = new File(['%PDF'], 'invoice.pdf', { type: 'application/pdf' });
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(root.querySelector('.pending-attachments')).toBeNull();
    expect(root.textContent).toContain('"invoice.pdf" cannot be attached');
  });

  it('displays multiple picture or video attachments as an interactive stack', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_URL}/tickets/7/messages`).flush([
      {
        id: 5,
        ticketId: 7,
        authorId: 5,
        authorName: 'Amira',
        authorRole: 'USER',
        body: 'Two clips',
        automated: false,
        createdAt: '2026-11-28T10:08:00Z',
        attachments: [
          {
            id: 21,
            ticketId: 7,
            messageId: 5,
            originalFilename: 'photo.png',
            contentType: 'image/png',
            sizeBytes: 120,
            createdAt: '2026-11-28T10:08:00Z',
          },
          {
            id: 22,
            ticketId: 7,
            messageId: 5,
            originalFilename: 'demo.mp4',
            contentType: 'video/mp4',
            sizeBytes: 240,
            createdAt: '2026-11-28T10:08:00Z',
          },
        ],
      },
    ]);
    fixture.detectChanges();

    http.expectOne(`${API_URL}/tickets/7/attachments/21`).flush(new Blob(['img'], { type: 'image/png' }));
    http.expectOne(`${API_URL}/tickets/7/attachments/22`).flush(new Blob(['vid'], { type: 'video/mp4' }));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const stack = root.querySelector('.media-stack') as HTMLElement;
    expect(stack).not.toBeNull();
    expect(stack.querySelectorAll('.stack-layer').length).toBe(2);
    expect(stack.querySelector('.media-badge')?.textContent).toContain('Picture · 1 / 2');

    (stack.querySelector('.stack-nav.next') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(stack.querySelector('.media-badge')?.textContent).toContain('Video · 2 / 2');
    expect(stack.querySelector('video')).not.toBeNull();
  });

  it('shows the time between messages that are a while apart, and not between quick ones', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    const at = (h: number, m: number) => new Date(2026, 10, 28, h, m).toISOString();
    TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets/7/messages`).flush([
      { id: 1, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'Hello', createdAt: at(10, 0) },
      { id: 2, ticketId: 7, authorId: 1, authorName: 'Support Admin', authorRole: 'ADMIN', body: 'Hi', createdAt: at(10, 3) },
      { id: 3, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'Back again', createdAt: at(22, 23) },
    ]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const times = Array.from(root.querySelectorAll('.time-divider')).map((e) => e.textContent?.trim());
    expect(times.length).toBe(2); // before the first message, and before the one after the long pause
    expect(times[0]).toMatch(/10:00 AM$/);
    expect(times[1]).toMatch(/10:23 PM$/);
    expect(root.querySelector('.new-divider')).toBeNull();
  });

  it('draws a "New messages" divider before the first message that was unread when the chat opened', async () => {
    const notifications = TestBed.inject(NotificationService);
    notifications.syncUnreadMessages([
      { id: 9, ticketId: 7, type: 'NEW_MESSAGE', message: 'x', seen: false, createdAt: '2026-11-28T10:05:00.200Z' },
    ]);

    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets/7/messages`).flush([
      { id: 1, ticketId: 7, authorId: 5, authorName: 'Amira', authorRole: 'USER', body: 'Hello', createdAt: '2026-11-28T10:00:00Z' },
      { id: 2, ticketId: 7, authorId: 1, authorName: 'Support Admin', authorRole: 'ADMIN', body: 'First reply', createdAt: '2026-11-28T10:05:00Z' },
      { id: 3, ticketId: 7, authorId: 1, authorName: 'Support Admin', authorRole: 'ADMIN', body: 'Second reply', createdAt: '2026-11-28T10:06:00Z' },
    ]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const dividers = root.querySelectorAll('.new-divider');
    expect(dividers.length).toBe(1);
    const next = dividers[0].nextElementSibling as HTMLElement;
    expect(next.textContent).toContain('First reply');
    expect(dividers[0].previousElementSibling?.textContent).toContain('Hello');
    // taken once: a conversation opened later is not marked again
    expect(notifications.takeUnreadSince(7)).toBeNull();
  });

  it('shows the name on every message, and the icon only on the other person\'s messages', async () => {
    const fixture = TestBed.createComponent(TicketMessages);
    fixture.componentRef.setInput('ticketId', 7);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    const msg = (id: number, authorId: number, name: string, role: string, minute: number, body: string) => ({
      id, ticketId: 7, authorId, authorName: name, authorRole: role, body,
      createdAt: new Date(2026, 10, 28, 10, minute).toISOString(),
    });
    TestBed.inject(HttpTestingController).expectOne(`${API_URL}/tickets/7/messages`).flush([
      msg(1, 1, 'Support Admin', 'ADMIN', 0, 'first'),
      msg(2, 1, 'Support Admin', 'ADMIN', 1, 'second'),
      msg(3, 5, 'Amira', 'USER', 2, 'mine one'),
      msg(4, 5, 'Amira', 'USER', 3, 'mine two'),
    ]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const articles = Array.from(root.querySelectorAll('.message')) as HTMLElement[];
    expect(articles.map((a) => a.querySelector('header strong')?.textContent?.trim())).toEqual([
      'Support Admin', 'Support Admin', 'Amira', 'Amira',
    ]);
    expect(articles.map((a) => !!a.querySelector('.avatar'))).toEqual([true, true, false, false]);
  });

  describe('quick replies of the ticket category', () => {
    const adminSession = { token: 'x', user: { id: 1, name: 'Support Admin', email: 'admin@supportdesk.local', role: 'ADMIN' } };
    const url = `${API_URL}/categories/3/quick-replies`;

    function open(inputs: Record<string, unknown> = {}) {
      const fixture = TestBed.createComponent(TicketMessages);
      fixture.componentRef.setInput('ticketId', 7);
      fixture.componentRef.setInput('status', 'IN_PROGRESS');
      for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      return { fixture, root, http: TestBed.inject(HttpTestingController) };
    }

    const reply = (id: number, audience: string, label: string, text: string) => ({ id, categoryId: 3, audience, label, text });

    it('asks for no replies when the ticket has no category', () => {
      const { http } = open();
      http.expectNone((r) => r.url.includes('/quick-replies'));
    });

    it('offers the replies of the category first, then the general ones, and puts the picked text in the box', () => {
      const { fixture, root, http } = open({ categoryId: 3 });
      const req = http.expectOne(url);
      expect(req.request.params.has('audience')).toBe(false); // a requester always gets their own list
      req.flush([reply(11, 'USER', 'Invoice number', 'The invoice number I am asking about is:')]);
      fixture.detectChanges();

      (root.querySelector('button.quick-btn') as HTMLButtonElement).click();
      http.expectOne(url).flush([reply(11, 'USER', 'Invoice number', 'The invoice number I am asking about is:')]); // looked at again when opened
      fixture.detectChanges();

      expect(Array.from(root.querySelectorAll('.quick-group')).map((e) => e.textContent?.trim())).toEqual(['For this category', 'General']);
      const labels = Array.from(root.querySelectorAll('.quick-label')).map((e) => e.textContent);
      expect(labels[0]).toBe('Invoice number');
      expect(labels).toContain('Ask for an update');

      (root.querySelector('.quick-item') as HTMLButtonElement).click();
      fixture.detectChanges();
      // a reply that ends with a colon leaves a space to type after it
      expect((root.querySelector('textarea') as HTMLTextAreaElement).value).toBe('The invoice number I am asking about is: ');
    });

    it('asks for the support list when the person is an admin', () => {
      localStorage.setItem('supportdesk.session', JSON.stringify(adminSession));
      const { http } = open({ categoryId: 3 });
      expect(http.expectOne((r) => r.url === url).request.params.get('audience')).toBe('ADMIN');
    });

    it('keeps the general replies when the category replies cannot be loaded', () => {
      const { fixture, root, http } = open({ categoryId: 3 });
      http.expectOne(url).flush({ message: 'nope' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      (root.querySelector('button.quick-btn') as HTMLButtonElement).click();
      http.expectOne(url).flush({ message: 'nope' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(root.querySelector('.quick-group')).toBeNull();
      expect(root.textContent).toContain('Ask for an update');
    });

    it('shows no button on a closed ticket, even when its category has replies', () => {
      const { fixture, root, http } = open({ categoryId: 3, status: 'CLOSED', closed: true });
      http.expectOne(url).flush([reply(12, 'USER', 'Hello', 'Hello there')]);
      fixture.detectChanges();
      // a closed ticket has no message box at all, so no button either
      expect(root.querySelector('button.quick-btn')).toBeNull();
    });
  });
});

const closedMessage: TicketMessage = {
  id: 1,
  ticketId: 7,
  authorId: 0,
  authorName: 'Support',
  authorRole: 'ADMIN',
  body: 'Support has closed this ticket. If the problem comes back or you have a new question, please create a new ticket.',
  automated: true,
  createdAt: '2026-11-29T10:00:00Z',
};

function render(role: 'USER' | 'ADMIN') {
  localStorage.setItem(
    'supportdesk.session',
    JSON.stringify({ token: 't', user: { id: 5, name: 'Amira', email: 'a@example.com', role, trustedHosts: [] } }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ConversationService,
        useValue: {
          watch: () => ({ messages: signal([closedMessage]), error: signal(null), loaded: signal(true) }),
          unwatch: () => undefined,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(TicketMessages);
  fixture.componentRef.setInput('ticketId', 7);
  fixture.componentRef.setInput('closed', true);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('TicketMessages closing message', () => {
  afterEach(() => localStorage.removeItem('supportdesk.session'));

  it('turns "create a new ticket" into a link that opens the create panel', () => {
    const link = render('USER').querySelector<HTMLAnchorElement>('.automated a');
    expect(link?.textContent?.trim()).toBe('create a new ticket');
    expect(link?.getAttribute('href')).toBe('/?create=1');
  });

  it('keeps it plain text for admins, who cannot create tickets', () => {
    const element = render('ADMIN');
    expect(element.querySelector('.automated a')).toBeNull();
    expect(element.querySelector('.automated')?.textContent).toContain('please create a new ticket.');
  });
});
