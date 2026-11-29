import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { NotificationService } from '../../core/notification.service';
import { NotificationBell } from './notification-bell';

const list = {
  unreadCount: 1,
  items: [
    { id: 2, ticketId: 7, type: 'NEW_MESSAGE', message: 'Support replied on "Printer"', seen: false, createdAt: '2026-11-28T10:05:00Z' },
    { id: 1, ticketId: 7, type: 'STATUS_CHANGED', message: 'Ticket "Printer" moved to in progress', seen: true, createdAt: '2026-11-28T10:00:00Z' },
  ],
};

async function setup() {
  await TestBed.configureTestingModule({
    imports: [NotificationBell],
    providers: [provideRouter([{ path: 'tickets/:id', children: [] }]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();

  const fixture = TestBed.createComponent(NotificationBell);
  fixture.detectChanges();
  await new Promise((r) => setTimeout(r, 20)); // the first poll starts right away
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(`${API_URL}/notifications`).flush(list);
  fixture.detectChanges();
  return { fixture, http, root: fixture.nativeElement as HTMLElement };
}

describe('NotificationBell', () => {
  it('shows how many are unseen and lists them when opened', async () => {
    const { fixture, root } = await setup();

    expect(root.querySelector('.bell-badge')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('button.bell')?.getAttribute('aria-label')).toBe('Notifications, 1 unread');
    expect(root.querySelector('.notif-panel')).toBeNull();

    (root.querySelector('button.bell') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(root.querySelectorAll('.notif-item').length).toBe(2);
    expect(root.querySelectorAll('.notif-item.unread').length).toBe(1);
    expect(root.querySelector('a.notif-item')?.getAttribute('href')).toBe('/tickets/7');
  });

  it('tells the ticket list which tickets have an unread message', async () => {
    await setup();
    const unread = TestBed.inject(NotificationService).ticketsWithUnreadMessages();
    expect(unread.has(7)).toBe(true); // an unseen new-message notification
    expect(unread.size).toBe(1); // the seen status change does not count
  });

  it('marks everything as read', async () => {
    const { fixture, http, root } = await setup();
    (root.querySelector('button.bell') as HTMLButtonElement).click();
    fixture.detectChanges();

    (root.querySelector('.link-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    http.expectOne({ method: 'POST', url: `${API_URL}/notifications/seen-all` }).flush(null);
    expect(root.querySelector('.bell-badge')).toBeNull();
    expect(root.querySelectorAll('.notif-item.unread').length).toBe(0);
  });

  it('marks one as read and closes when it is clicked', async () => {
    const { fixture, http, root } = await setup();
    (root.querySelector('button.bell') as HTMLButtonElement).click();
    fixture.detectChanges();

    (root.querySelector('.notif-item.unread') as HTMLAnchorElement).click();
    await fixture.whenStable(); // let the navigation to the ticket finish
    fixture.detectChanges();

    http.expectOne({ method: 'PATCH', url: `${API_URL}/notifications/2/seen` }).flush({});
    expect(root.querySelector('.notif-panel')).toBeNull();
    expect(root.querySelector('.bell-badge')).toBeNull();
  });

  it('removes one notification with its × button', async () => {
    const { fixture, http, root } = await setup();
    (root.querySelector('button.bell') as HTMLButtonElement).click();
    fixture.detectChanges();

    const dismiss = root.querySelector('.notif-list li .notif-dismiss') as HTMLButtonElement; // the unseen one
    dismiss.click();
    fixture.detectChanges();

    const req = http.expectOne(`${API_URL}/notifications/2`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    expect(root.querySelectorAll('.notif-item').length).toBe(1);
    expect(root.querySelector('.bell-badge')).toBeNull(); // it was the only unseen one
    expect(TestBed.inject(NotificationService).ticketsWithUnreadMessages().size).toBe(0);
  });

  it('clears every notification', async () => {
    const { fixture, http, root } = await setup();
    (root.querySelector('button.bell') as HTMLButtonElement).click();
    fixture.detectChanges();

    const clear = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Clear all');
    clear!.click();
    fixture.detectChanges();

    const req = http.expectOne((r) => r.method === 'DELETE' && r.url === `${API_URL}/notifications`);
    req.flush(null);
    expect(root.querySelectorAll('.notif-item').length).toBe(0);
    expect(root.textContent).toContain('You are all caught up.');
    expect(root.querySelector('.bell-badge')).toBeNull();
    expect(Array.from(root.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Clear all')).toBe(false);
  });
});
