import { ATTACHMENT_ACCEPT, attachmentTypeError, isAllowedAttachment } from './attachment-rules';

const file = (name: string, type: string) => new File(['x'], name, { type });

describe('attachment rules', () => {
  it('accepts images and videos', () => {
    expect(isAllowedAttachment(file('a.png', 'image/png'))).toBe(true);
    expect(isAllowedAttachment(file('a.JPG', 'image/jpeg'))).toBe(true);
    expect(isAllowedAttachment(file('a.gif', 'image/gif'))).toBe(true);
    expect(isAllowedAttachment(file('a.webp', 'image/webp'))).toBe(true);
    expect(isAllowedAttachment(file('a.mp4', 'video/mp4'))).toBe(true);
    expect(isAllowedAttachment(file('a.webm', 'video/webm'))).toBe(true);
    expect(isAllowedAttachment(file('a.mov', 'video/quicktime'))).toBe(true);
  });

  it('accepts a video whose type the system does not report, judged by its extension', () => {
    expect(isAllowedAttachment(file('clip.mov', ''))).toBe(true);
    expect(isAllowedAttachment(file('clip', ''))).toBe(false);
  });

  it('refuses every other type', () => {
    expect(isAllowedAttachment(file('report.pdf', 'application/pdf'))).toBe(false);
    expect(isAllowedAttachment(file('notes.txt', 'text/plain'))).toBe(false);
    expect(isAllowedAttachment(file('archive.zip', 'application/zip'))).toBe(false);
    expect(isAllowedAttachment(file('setup.exe', 'application/x-msdownload'))).toBe(false);
    expect(isAllowedAttachment(file('logo.svg', 'image/svg+xml'))).toBe(false);
    expect(isAllowedAttachment(file('song.mp3', 'audio/mpeg'))).toBe(false);
  });

  it('refuses a file whose name or type does not match an allowed one', () => {
    expect(isAllowedAttachment(file('holiday.png.exe', 'image/png'))).toBe(false);
    expect(isAllowedAttachment(file('photo.png', 'application/pdf'))).toBe(false);
  });

  it('names the first refused file in the message', () => {
    expect(attachmentTypeError([file('a.png', 'image/png')])).toBeNull();
    const message = attachmentTypeError([file('a.png', 'image/png'), file('b.pdf', 'application/pdf')]);
    expect(message).toContain('"b.pdf"');
    expect(message).toContain('images');
  });

  it('limits the file picker to images and videos', () => {
    expect(ATTACHMENT_ACCEPT).toContain('image/png');
    expect(ATTACHMENT_ACCEPT).toContain('.mp4');
    expect(ATTACHMENT_ACCEPT).not.toContain('pdf');
  });
});
