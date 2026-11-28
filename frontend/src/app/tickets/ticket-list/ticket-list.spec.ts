import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ChatDockService } from '../../core/chat-dock.service';
import { API_URL } from '../../core/config';
import { Ticket } from '../../core/ticket.model';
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
  deletedByOwner: false,
  createdAt: '2026-11-28T10:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
  ...extra,
});

async function setup(role: 'USER' | 'ADMIN', tickets: Ticket[]) {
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
  http.expectOne((r) => r.url === `${API_URL}/tickets`).flush(tickets);
  fixture.detectChanges();
  return { fixture, http, root: fixture.nativeElement as HTMLElement };
}

function click(root: HTMLElement, selector: string): void {
  (root.querySelector(selector) as HTMLElement).click();
}

function buttonWithText(root: HTMLElement, text: string): HTMLButtonElement {
  return Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
}

describe('TicketList', () => {
  afterEach(() => localStorage.clear());

  it('opens and closes the description of a row', async () => {
    const { fixture, root } = await setup('USER', [ticket(1), ticket(2)]);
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

  it('lets an admin open a row too, but without archive and delete', async () => {
    const { fixture, root } = await setup('ADMIN', [ticket(1, { deletedByOwner: true })]);
    expect(root.textContent).toContain('Deleted by requester');

    click(root, 'button.expand');
    fixture.detectChanges();
    expect(root.textContent).toContain('Description of ticket 1');
    expect(buttonWithText(root, 'Archive')).toBeUndefined();
    expect(buttonWithText(root, 'Delete')).toBeUndefined();
  });

  it('archives a ticket and takes it out of the active list', async () => {
    const { fixture, http, root } = await setup('USER', [ticket(1), ticket(2)]);
    click(root, 'button.expand');
    fixture.detectChanges();

    buttonWithText(root, 'Archive').click();
    const req: TestRequest = http.expectOne({ method: 'PATCH', url: `${API_URL}/tickets/1/archive` });
    expect(req.request.body).toEqual({ archived: true });
    req.flush(ticket(1, { archivedByOwner: true }));
    fixture.detectChanges();

    expect(root.textContent).not.toContain('Ticket 1');
    expect(root.textContent).toContain('Ticket 2');
  });

  it('asks before deleting, then removes the ticket and closes its chat window', async () => {
    const { fixture, http, root } = await setup('USER', [ticket(1), ticket(2)]);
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
    fixture.detectChanges();

    expect(root.textContent).not.toContain('Ticket 1');
    expect(dock.docks().length).toBe(0);
  });

  it('switches between the active and the archived tickets', async () => {
    const { fixture, http, root } = await setup('USER', [ticket(1)]);

    buttonWithText(root, 'Archived').click();
    const req = http.expectOne((r) => r.url === `${API_URL}/tickets` && r.params.get('archived') === 'true');
    req.flush([ticket(3, { archivedByOwner: true })]);
    fixture.detectChanges();

    expect(root.textContent).toContain('Archived tickets');
    expect(root.textContent).toContain('Ticket 3');
  });

  it('filters by the id of a category', async () => {
    const { http, root } = await setup('USER', [ticket(1)]);
    const select = root.querySelectorAll('select')[2] as HTMLSelectElement;
    select.value = '1';
    select.dispatchEvent(new Event('change'));

    http.expectOne((r) => r.url === `${API_URL}/tickets` && r.params.get('categoryId') === '1').flush([]);
  });
});
