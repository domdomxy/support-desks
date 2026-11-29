import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ChatDockService } from '../../core/chat-dock.service';
import { API_URL } from '../../core/config';
import { AppNotification } from '../../core/notification.model';
import { NotificationService } from '../../core/notification.service';
import { Ticket, TicketPage } from '../../core/ticket.model';
import { TicketList } from './ticket-list';

const ticket = (id: number, extra: Partial<Ticket> = {}): Ticket => ({
  id,
  ownerId: 5,
  title: `Ticket ${id}`,
  description: `Description of ticket ${id}`,
  category: { id: 1, name: 'Technical' },
  requesterName: 'Amira',
  requesterEmail: 'amira@example.com',
  priority: 'MEDIUM',
  status: 'NEW',
  archivedByOwner: false,
  archivedByAdmin: false,
  deletedByOwner: false,
  createdAt: '2026-11-28T10:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
  ...extra,
});

const pageOf = (items: Ticket[], extra: Partial<TicketPage> = {}): TicketPage => ({
  items,
  page: 0,
  size: 10,
  totalItems: items.length,
  totalPages: items.length === 0 ? 0 : 1,
  ...extra,
});

async function setup(role: 'USER' | 'ADMIN', first: TicketPage) {
  localStorage.setItem(
    'supportdesk.session',
    JSON.stringify({ token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role } }),
  );
  await TestBed.configureTestingModule({
    imports: [TicketList],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();

  const fixture = TestBed.createComponent(TicketList);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(`${API_URL}/categories`).flush([{ id: 1, name: 'Technical' }]);
  http.expectOne((r) => r.url === `${API_URL}/tickets`).flush(first);
  fixture.detectChanges();
  return { fixture, http, root: fixture.nativeElement as HTMLElement };
}

function click(root: HTMLElement, selector: string): void {
  (root.querySelector(selector) as HTMLElement).click();
}

function buttonWithText(root: HTMLElement, text: string): HTMLButtonElement {
  return Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
}

const tickets = (http: HttpTestingController, params: Record<string, string> = {}) =>
  http.expectOne(
    (r) => r.url === `${API_URL}/tickets` && Object.entries(params).every(([k, v]) => r.params.get(k) === v),
  );

describe('TicketList', () => {
  afterEach(() => localStorage.clear());

  it('opens and closes the description of a row', async () => {
    const { fixture, root } = await setup('USER', pageOf([ticket(1), ticket(2)]));
    expect(root.textContent).not.toContain('Description of ticket 1');

    click(root, 'button.expand');
    fixture.detectChanges();
    expect(root.textContent).toContain('Description of ticket 1');
    expect(root.textContent).not.toContain('Description of ticket 2');
    expect(root.querySelector('button.expand')?.getAttribute('aria-expanded')).toBe('true');

    click(root, 'button.expand');
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Description of ticket 1');
  });

  it('lets an admin open a row and archive it, but not delete it', async () => {
    const { fixture, root } = await setup('ADMIN', pageOf([ticket(1)]));

    click(root, 'button.expand');
    fixture.detectChanges();
    expect(root.textContent).toContain('Description of ticket 1');
    expect(buttonWithText(root, 'Archive')).toBeDefined();
    expect(buttonWithText(root, 'Delete')).toBeUndefined();
  });

  it('gives an admin nothing to do on a ticket its requester deleted, but still lets them read it', async () => {
    const deleted = ticket(1, { deletedByOwner: true, archivedByAdmin: true });
    const { fixture, root } = await setup('ADMIN', pageOf([deleted]));
    expect(root.textContent).toContain('Deleted by requester');

    click(root, 'button.expand');
    fixture.detectChanges();

    expect(root.textContent).toContain('Description of ticket 1');
    expect(root.textContent).toContain('read-only');
    expect(buttonWithText(root, 'Archive')).toBeUndefined();
    expect(buttonWithText(root, 'Unarchive')).toBeUndefined();
    expect(buttonWithText(root, 'Delete')).toBeUndefined();
    expect(root.querySelector('.chat-cell button')).not.toBeNull(); // the conversation can still be opened to read
  });

  it('does not ask for a reply, or call a deleted ticket overdue', async () => {
    const deleted = ticket(1, {
      deletedByOwner: true,
      archivedByAdmin: true,
      awaitingAdminReply: true,
      escalatedAt: '2026-11-27T10:00:00Z',
    });
    const { root } = await setup('ADMIN', pageOf([deleted, ticket(2, { awaitingAdminReply: true })]));

    const rows = root.querySelectorAll('tbody tr');
    expect(rows[0].textContent).not.toContain('Needs reply');
    expect(rows[0].textContent).not.toContain('Overdue');
    expect(rows[1].textContent).toContain('Needs reply'); // an ordinary ticket still does
  });

  it('lets an admin archive a ticket into the admins\' archive and asks the server again', async () => {
    const { fixture, http, root } = await setup('ADMIN', pageOf([ticket(1), ticket(2)]));
    click(root, 'button.expand');
    fixture.detectChanges();

    buttonWithText(root, 'Archive').click();
    const req: TestRequest = http.expectOne({ method: 'PATCH', url: `${API_URL}/tickets/1/archive` });
    expect(req.request.body).toEqual({ archived: true });
    req.flush(ticket(1, { archivedByAdmin: true }));

    tickets(http).flush(pageOf([ticket(2)])); // refreshed list: the archived ticket is gone
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Ticket 1');
    expect(root.textContent).toContain('Ticket 2');
  });

  it('offers "Unarchive" for a ticket in the admins\' archive', async () => {
    const { fixture, http, root } = await setup('ADMIN', pageOf([]));
    buttonWithText(root, 'Archived').click();
    tickets(http, { archived: 'true' }).flush(pageOf([ticket(4, { archivedByAdmin: true })]));
    fixture.detectChanges();

    click(root, 'button.expand');
    fixture.detectChanges();
    expect(buttonWithText(root, 'Unarchive')).toBeDefined();
    expect(root.textContent).toContain('Archived tickets');
  });

  it('archives a user\'s ticket and takes it out of the active list', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1), ticket(2)]));
    click(root, 'button.expand');
    fixture.detectChanges();

    buttonWithText(root, 'Archive').click();
    http.expectOne({ method: 'PATCH', url: `${API_URL}/tickets/1/archive` }).flush(ticket(1, { archivedByOwner: true }));
    tickets(http).flush(pageOf([ticket(2)]));
    fixture.detectChanges();

    expect(root.textContent).not.toContain('Ticket 1');
    expect(root.textContent).toContain('Ticket 2');
  });

  it('asks before deleting, then removes the ticket and closes its chat window', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1), ticket(2)]));
    const dock = TestBed.inject(ChatDockService);
    dock.open(ticket(1));
    click(root, 'button.expand');
    fixture.detectChanges();

    buttonWithText(root, 'Delete').click();
    fixture.detectChanges();
    http.expectNone({ method: 'DELETE', url: `${API_URL}/tickets/1` }); // nothing sent before the confirmation
    expect(root.textContent).toContain('Delete this ticket?');

    buttonWithText(root, 'Yes, delete').click();
    http.expectOne({ method: 'DELETE', url: `${API_URL}/tickets/1` }).flush(null);
    tickets(http).flush(pageOf([ticket(2)]));
    fixture.detectChanges();

    expect(root.textContent).not.toContain('Ticket 1');
    expect(dock.docks().length).toBe(0);
  });

  it('switches between the active and the archived tickets', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1)]));

    buttonWithText(root, 'Archived').click();
    tickets(http, { archived: 'true' }).flush(pageOf([ticket(3, { archivedByOwner: true })]));
    fixture.detectChanges();

    expect(root.textContent).toContain('Archived tickets');
    expect(root.textContent).toContain('Ticket 3');
  });

  it('filters by the id of a category', async () => {
    const { http, root } = await setup('USER', pageOf([ticket(1)]));
    const select = root.querySelectorAll('select')[2] as HTMLSelectElement;
    select.value = '1';
    select.dispatchEvent(new Event('change'));

    tickets(http, { categoryId: '1' }).flush(pageOf([]));
  });

  it('searches after a short pause in typing, and marks the match', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1), ticket(2)]));
    const input = root.querySelector('input[type="search"]') as HTMLInputElement;

    input.value = 'ticket 2';
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 50));
    http.expectNone((r) => r.url === `${API_URL}/tickets`); // still typing: nothing sent yet

    await new Promise((r) => setTimeout(r, 350));
    tickets(http, { q: 'ticket 2' }).flush(pageOf([ticket(2)]));
    fixture.detectChanges();

    expect(root.textContent).not.toContain('Ticket 1');
    expect(root.querySelector('mark')?.textContent).toBe('Ticket 2');
  });

  it('says that nothing matches when a search finds nothing', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1)]));
    const input = root.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    tickets(http, { q: 'zzz' }).flush(pageOf([]));
    fixture.detectChanges();

    expect(root.textContent).toContain('No tickets match your search and filters.');
  });

  it('shows no pagination for a few tickets', async () => {
    const { root } = await setup('USER', pageOf([ticket(1)]));
    expect(root.querySelector('nav.pagination')).toBeNull();
  });

  it('pages through the tickets with Previous and Next', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ticket(i + 1));
    const { fixture, http, root } = await setup('USER', pageOf(many, { totalItems: 23, totalPages: 3 }));
    expect(root.querySelector('nav.pagination')?.textContent).toContain('Showing 1–10 of 23');
    expect(root.querySelector('nav.pagination')?.textContent).toContain('Page 1 of 3');
    expect(buttonWithText(root, '← Previous').disabled).toBe(true);

    buttonWithText(root, 'Next →').click();
    tickets(http, { page: '1' }).flush(pageOf([ticket(11)], { page: 1, totalItems: 23, totalPages: 3 }));
    fixture.detectChanges();

    expect(root.querySelector('nav.pagination')?.textContent).toContain('Showing 11–20 of 23');
    expect(root.querySelector('nav.pagination')?.textContent).toContain('Page 2 of 3');
    expect(buttonWithText(root, '← Previous').disabled).toBe(false);
  });

  it('goes back to the first page when a filter changes, and can change the page size', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ticket(i + 1));
    const { fixture, http, root } = await setup('USER', pageOf(many, { totalItems: 23, totalPages: 3 }));

    buttonWithText(root, 'Next →').click();
    tickets(http, { page: '1' }).flush(pageOf(many, { page: 1, totalItems: 23, totalPages: 3 }));
    fixture.detectChanges();

    const sizeSelect = root.querySelector('nav.pagination select') as HTMLSelectElement;
    sizeSelect.value = '25';
    sizeSelect.dispatchEvent(new Event('change'));
    const req = http.expectOne((r) => r.url === `${API_URL}/tickets` && r.params.get('size') === '25');
    expect(req.request.params.has('page')).toBe(false); // back on page 0
    req.flush(pageOf(many, { size: 25, totalItems: 23, totalPages: 1 }));
  });

  it('opens the create panel when the address carries ?create (the link in the closing message), then tidies the address', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1)]));
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/?create=1');
    fixture.detectChanges();
    http.match(`${API_URL}/categories`).forEach((r) => r.flush([{ id: 1, name: 'Technical' }]));

    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    await new Promise((r) => setTimeout(r, 20));
    expect(router.url).toBe('/');
  });

  it('opens the create form in a panel on the same page, and closes it with Cancel', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1)]));
    expect(root.querySelector('[role="dialog"]')).toBeNull();

    buttonWithText(root, '+ Create ticket').click();
    fixture.detectChanges();
    http.match(`${API_URL}/categories`).forEach((r) => r.flush([{ id: 1, name: 'Technical' }]));

    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Create ticket');
    expect(root.querySelector('table')).not.toBeNull(); // the list is still there behind it

    buttonWithText(dialog, 'Cancel').click();
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it('closes the panel after creating, confirms it, and shows the new ticket in the list', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1)]));
    buttonWithText(root, '+ Create ticket').click();
    fixture.detectChanges();
    http.match(`${API_URL}/categories`).forEach((r) => r.flush([{ id: 1, name: 'Technical' }]));
    fixture.detectChanges();

    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;
    const input = dialog.querySelector('input') as HTMLInputElement;
    input.value = 'Printer is broken';
    input.dispatchEvent(new Event('input'));
    const select = dialog.querySelector('select') as HTMLSelectElement;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    const textarea = dialog.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'It does not print anything';
    textarea.dispatchEvent(new Event('input'));
    (dialog.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    http.expectOne({ method: 'POST', url: `${API_URL}/tickets` }).flush(ticket(7, { title: 'Printer is broken' }));
    tickets(http).flush(pageOf([ticket(7, { title: 'Printer is broken' }), ticket(1)])); // the list is refreshed
    fixture.detectChanges();

    expect(root.querySelector('[role="dialog"]')).toBeNull(); // no page change, the panel just closes
    expect(root.querySelector('.alert.success')?.textContent).toContain('Printer is broken');
    expect(root.querySelector('.alert.success a')?.getAttribute('href')).toBe('/tickets/7');
    expect(root.textContent).toContain('Printer is broken');
  });

  it('has no create button for an admin', async () => {
    const { root } = await setup('ADMIN', pageOf([ticket(1)]));
    expect(buttonWithText(root, '+ Create ticket')).toBeUndefined();
  });

  it('offers to create the first ticket from the empty list', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([]));
    buttonWithText(root, 'Create your first ticket').click();
    fixture.detectChanges();
    http.match(`${API_URL}/categories`);
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('shows placeholder rows on the first load only, with the heading keeping its place', async () => {
    await TestBed.configureTestingModule({
      imports: [TicketList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    localStorage.setItem(
      'supportdesk.session',
      JSON.stringify({ token: 'x', user: { id: 5, name: 'Amira', email: 'amira@example.com', role: 'USER' } }),
    );
    const fixture = TestBed.createComponent(TicketList);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.skeleton-row').length).toBeGreaterThan(0);
    expect(root.querySelector('.count')).not.toBeNull(); // the line under the title exists even before the count is known

    const http = TestBed.inject(HttpTestingController);
    http.match(`${API_URL}/categories`);
    tickets(http).flush(pageOf([ticket(1)]));
    fixture.detectChanges();
    expect(root.querySelector('.skeleton-row')).toBeNull();
    expect(root.querySelector('.count')?.textContent).toContain('1 ticket');
  });

  it('keeps the rows and the count on screen while a new filter loads', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1), ticket(2)]));

    const select = root.querySelectorAll('select')[0] as HTMLSelectElement;
    select.value = 'RESOLVED';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // the answer has not arrived: the old rows are still there, dimmed, and nothing was swapped for "Loading"
    expect(root.querySelectorAll('tbody tr').length).toBe(2);
    expect(root.querySelector('.table-wrap.refreshing')).not.toBeNull();
    expect(root.querySelector('.skeleton-row')).toBeNull();
    expect(root.querySelector('.count')?.textContent).toContain('2 tickets');

    tickets(http, { status: 'RESOLVED' }).flush(pageOf([ticket(2)]));
    fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr').length).toBe(1);
    expect(root.querySelector('.table-wrap.refreshing')).toBeNull();
  });

  it('drops a request that a newer choice has made pointless', async () => {
    const { fixture, http, root } = await setup('USER', pageOf([ticket(1)]));
    const select = root.querySelectorAll('select')[0] as HTMLSelectElement;

    select.value = 'NEW';
    select.dispatchEvent(new Event('change'));
    select.value = 'RESOLVED';
    select.dispatchEvent(new Event('change'));

    const [older, newer] = http.match((r) => r.url === `${API_URL}/tickets`);
    expect(older.cancelled).toBe(true);
    expect(newer.cancelled).toBe(false);
    newer.flush(pageOf([ticket(9)]));
    fixture.detectChanges();
    expect(root.textContent).toContain('Ticket 9');
  });

  it('sends the sort option, hides closed status from active filter, and marks overdue/needs-reply tickets', async () => {
    const { fixture, http, root } = await setup(
      'ADMIN',
      pageOf([
        ticket(1, { escalatedAt: '2026-11-28T09:00:00Z', awaitingAdminReply: true }),
        ticket(2, { status: 'IN_PROGRESS', awaitingAdminReply: false }),
      ]),
    );

    expect(root.textContent).toContain('Overdue');
    expect(root.textContent).toContain('Needs reply');
    const statusOptions = Array.from((root.querySelectorAll('select')[0] as HTMLSelectElement).options).map((o) => o.value);
    expect(statusOptions).not.toContain('CLOSED');

    const sortSelect = root.querySelectorAll('select')[3] as HTMLSelectElement;
    sortSelect.value = 'oldest';
    sortSelect.dispatchEvent(new Event('change'));
    tickets(http, { sort: 'oldest' }).flush(pageOf([ticket(1)]));

    buttonWithText(root, 'Archived').click();
    tickets(http, { archived: 'true', sort: 'oldest' }).flush(
      pageOf([ticket(3, { status: 'CLOSED', archivedByAdmin: true })]),
    );
    fixture.detectChanges();
    const archivedStatusOptions = Array.from((root.querySelectorAll('select')[0] as HTMLSelectElement).options).map((o) => o.value);
    expect(archivedStatusOptions).toContain('CLOSED');

    click(root, 'button.expand');
    fixture.detectChanges();
    expect(buttonWithText(root, 'Unarchive')).toBeUndefined();
    expect(root.querySelector('.detail-actions a')).toBeNull();
  });

  it('clears all filters, search, and sort back to defaults', async () => {
    const { http, root, fixture } = await setup('USER', pageOf([ticket(1)]));

    expect(buttonWithText(root, 'Clear filters')).toBeUndefined();

    const statusSelect = root.querySelectorAll('select')[0] as HTMLSelectElement;
    statusSelect.value = 'NEW';
    statusSelect.dispatchEvent(new Event('change'));
    tickets(http, { status: 'NEW' }).flush(pageOf([ticket(1)]));
    fixture.detectChanges();

    const sortSelect = root.querySelectorAll('select')[3] as HTMLSelectElement;
    sortSelect.value = 'oldest';
    sortSelect.dispatchEvent(new Event('change'));
    tickets(http, { status: 'NEW', sort: 'oldest' }).flush(pageOf([ticket(1)]));
    fixture.detectChanges();

    const clearBtn = buttonWithText(root, 'Clear filters');
    expect(clearBtn).toBeDefined();
    clearBtn.click();

    const req = tickets(http, {});
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.params.has('sort')).toBe(false);
    req.flush(pageOf([ticket(1)]));
    fixture.detectChanges();

    expect(statusSelect.value).toBe('');
    expect(sortSelect.value).toBe('');
    expect(buttonWithText(root, 'Clear filters')).toBeUndefined();
  });

  it('puts a dot on the Chat button of a ticket with an unread message, until its chat is opened', async () => {
    const { fixture, root } = await setup('ADMIN', pageOf([ticket(1), ticket(2)]));
    const notifications = TestBed.inject(NotificationService);
    const note = (id: number, ticketId: number, extra: Partial<AppNotification> = {}): AppNotification => ({
      id,
      ticketId,
      type: 'NEW_MESSAGE',
      message: 'New message',
      seen: false,
      createdAt: '2026-11-28T10:00:00Z',
      ...extra,
    });
    expect(root.querySelectorAll('.unread-dot').length).toBe(0);

    // ticket 1 has an unread message; ticket 2 only a message that was read and a status change
    notifications.syncUnreadMessages([
      note(1, 1),
      note(2, 2, { seen: true }),
      note(3, 2, { type: 'STATUS_CHANGED' }),
    ]);
    fixture.detectChanges();

    const rows = root.querySelectorAll('tbody tr[data-priority]');
    expect(rows[0].querySelector('.unread-dot')).not.toBeNull();
    expect(rows[0].querySelector('.chat-btn button')?.getAttribute('aria-label')).toContain('new message');
    expect(rows[1].querySelector('.unread-dot')).toBeNull();

    (rows[0].querySelector('.chat-btn button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.unread-dot').length).toBe(0);
    expect(TestBed.inject(ChatDockService).docks().length).toBe(1);
  });
});
