import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/config';
import { TicketAttachment } from '../../core/ticket.model';
import { TicketAttachments } from './ticket-attachments';

const attachment = (id: number, name: string, contentType: string, sizeBytes = 2048): TicketAttachment => ({
  id,
  ticketId: 14,
  messageId: 90,
  originalFilename: name,
  contentType,
  sizeBytes,
  createdAt: '2026-11-29T00:41:00Z',
});

describe('TicketAttachments', () => {
  const realCreate = URL.createObjectURL;
  const realRevoke = URL.revokeObjectURL;
  let counter = 0;

  beforeEach(() => {
    counter = 0;
    URL.createObjectURL = () => `blob:test/${++counter}`;
    URL.revokeObjectURL = () => undefined;
  });

  afterEach(() => {
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
  });

  function create(list: TicketAttachment[]) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(TicketAttachments);
    fixture.componentRef.setInput('ticketId', 14);
    fixture.componentRef.setInput('attachments', list);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    return { fixture, http, root: fixture.nativeElement as HTMLElement };
  }

  const file = (http: HttpTestingController, id: number) => http.expectOne(`${API_URL}/tickets/14/attachments/${id}`);

  it('shows how many files came with the ticket', () => {
    const { http, root } = create([attachment(1, 'a.png', 'image/png'), attachment(2, 'b.mp4', 'video/mp4')]);
    file(http, 1);
    file(http, 2);
    expect(root.querySelector('h2')?.textContent).toContain('Attachments');
    expect(root.querySelector('.count-badge')?.textContent?.trim()).toBe('2');
  });

  it('fetches each picture and video once and shows a picture and a video player', () => {
    const { fixture, http, root } = create([attachment(1, 'screen.png', 'image/png'), attachment(2, 'clip.mp4', 'video/mp4')]);
    expect(root.querySelectorAll('.media-loading').length).toBe(2); // while they load

    file(http, 1).flush(new Blob(['png'], { type: 'image/png' }));
    file(http, 2).flush(new Blob(['mp4'], { type: 'video/mp4' }));
    fixture.detectChanges();

    const image = root.querySelector('img.media-preview') as HTMLImageElement;
    const video = root.querySelector('video.media-preview') as HTMLVideoElement;
    expect(image.getAttribute('src')).toBe('blob:test/1');
    expect(image.alt).toBe('screen.png');
    expect(video.getAttribute('src')).toBe('blob:test/2');
    expect(video.controls).toBe(true);
    expect(root.textContent).toContain('screen.png');
    expect(root.textContent).toContain('2 KB');
  });

  it('does not fetch a file again when the list is refreshed', () => {
    const { fixture, http } = create([attachment(1, 'screen.png', 'image/png')]);
    file(http, 1).flush(new Blob(['png'], { type: 'image/png' }));

    fixture.componentRef.setInput('attachments', [attachment(1, 'screen.png', 'image/png'), attachment(3, 'new.png', 'image/png')]);
    fixture.detectChanges();

    file(http, 3); // only the new one
    http.expectNone(`${API_URL}/tickets/14/attachments/1`);
  });

  it('opens a picture large and closes it with the button or Escape', () => {
    const { fixture, http, root } = create([attachment(1, 'screen.png', 'image/png')]);
    file(http, 1).flush(new Blob(['png'], { type: 'image/png' }));
    fixture.detectChanges();

    (root.querySelector('img.media-preview') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelector('.media-lightbox')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(root.querySelector('.media-lightbox')).toBeNull();

    (root.querySelector('img.media-preview') as HTMLElement).click();
    fixture.detectChanges();
    (root.querySelector('.lightbox-actions button[aria-label="Close preview"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelector('.media-lightbox')).toBeNull();
  });

  it('offers any other file (older tickets) as a download instead of a preview', () => {
    const { http, root } = create([attachment(5, 'invoice.pdf', 'application/pdf', 3 * 1024 * 1024)]);
    http.expectNone(`${API_URL}/tickets/14/attachments/5`); // nothing is fetched until the person asks

    expect(root.querySelector('.attachment-grid')).toBeNull();
    const chip = root.querySelector('.attachment-chip') as HTMLButtonElement;
    expect(chip.textContent).toContain('invoice.pdf');
    expect(chip.textContent).toContain('3.0 MB');

    chip.click();
    file(http, 5).flush(new Blob(['%PDF'], { type: 'application/pdf' }));
  });

  it('says so when a file cannot be loaded', () => {
    const { fixture, http, root } = create([attachment(1, 'screen.png', 'image/png')]);
    file(http, 1).flush(new Blob(['gone']), { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(root.querySelector('.media-loading')?.textContent).toContain('Could not load');
  });
});
