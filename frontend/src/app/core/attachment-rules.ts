/**
 * What can be attached to a ticket: images and videos, nothing else.
 * The server makes the final decision (it reads the file's content); these rules only give people
 * an immediate answer, and the file picker hides everything else.
 */
const ALLOWED_EXTENSIONS: ReadonlySet<string> = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'm4v', 'mov', 'webm']);

const ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

/** Value for the `accept` attribute of a file input. */
export const ATTACHMENT_ACCEPT = [...ALLOWED_MIME_TYPES, ...[...ALLOWED_EXTENSIONS].map((e) => `.${e}`)].join(',');

/** Short reminder shown next to the attach button. */
export const ATTACHMENT_HINT = 'images and videos only';

function extensionOf(name: string): string | null {
  const dot = name.lastIndexOf('.');
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : null;
}

/** True for an image or a video in one of the accepted formats. */
export function isAllowedAttachment(file: File): boolean {
  const ext = extensionOf(file.name);
  if (ext !== null && !ALLOWED_EXTENSIONS.has(ext)) return false;
  // some systems do not report a type for videos: then the extension has to be there and be an allowed one
  return file.type !== '' ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : ext !== null;
}

/** The message to show when a selection contains a file that is not an image or a video, or null when all are fine. */
export function attachmentTypeError(files: readonly File[]): string | null {
  const refused = files.find((f) => !isAllowedAttachment(f));
  return refused
    ? `"${refused.name}" cannot be attached. Only images (JPEG, PNG, GIF, WebP) and videos (MP4, WebM, MOV) are allowed.`
    : null;
}
