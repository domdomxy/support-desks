import { Segment, highlight } from './highlight';

/** A piece of a text for display: plain, or a link (with the address it goes to). Never HTML. */
export interface RichSegment extends Segment {
  /** Set when this piece is a link. Always an http(s) address. */
  href?: string;
}

/**
 * Two kinds of link are recognised in plain text:
 *   [label](https://example.com)   a named link
 *   https://example.com, www.example.com   a bare address
 * Anything else stays text, so a message can never smuggle in markup or a javascript: link.
 */
const LINK = /\[([^\]\n]{1,200})\]\(\s*((?:https?:\/\/|www\.)[^\s()<>]+)\s*\)|\b((?:https?:\/\/|www\.)[^\s<>]+)/gi;

/** Punctuation that usually ends a sentence rather than the address. */
const TRAILING = /[.,;:!?'"”’»\]}]+$/;

/** Returns a safe absolute http(s) address, or null when the text is not one. */
export function safeHref(candidate: string): string | null {
  const withScheme = /^www\./i.test(candidate) ? `https://${candidate}` : candidate;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname || url.username || url.password) return null; // https://trusted.com@evil.com looks like the first host
    return url.href;
  } catch {
    return null;
  }
}

/** True when the label of a named link is itself an address, but for a different site than the link goes to. */
function impersonates(label: string, target: string): boolean {
  if (!/^(?:https?:\/\/|www\.)/i.test(label)) return false;
  const shownHref = safeHref(label);
  const realHref = safeHref(target);
  return shownHref === null || realHref === null || new URL(shownHref).hostname !== new URL(realHref).hostname;
}

/** Takes a bare address out of the text it was found in, leaving sentence punctuation (and an unmatched ")") outside it. */
function trimBare(raw: string): string {
  let url = raw.replace(TRAILING, '');
  while (url.endsWith(')') && (url.match(/\)/g)?.length ?? 0) > (url.match(/\(/g)?.length ?? 0)) {
    url = url.slice(0, -1).replace(TRAILING, '');
  }
  return url;
}

/** Cuts the text into plain pieces and links. */
export function linkify(text: string): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  let from = 0;

  for (const found of text.matchAll(LINK)) {
    const start = found.index ?? 0;
    let shown: string;
    let target: string;
    let length: number;

    if (found[1] !== undefined) {
      shown = found[1].trim();
      target = found[2];
      length = found[0].length;
      if (impersonates(shown, target)) shown = target; // never let a label pose as another site
    } else {
      shown = target = trimBare(found[3]);
      length = shown.length;
    }

    const href = shown ? safeHref(target) : null;
    if (href === null) continue; // not a usable link: leave it as text

    if (start > from) parts.push({ text: text.slice(from, start) });
    parts.push({ text: shown, href });
    from = start + length;
  }

  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts.length > 0 ? parts : [{ text }];
}

/** Links first, then the search highlighting inside each piece, so a search term can light up inside a link too. */
export function richText(text: string, query: string): RichSegment[] {
  return linkify(text).flatMap((part) =>
    highlight(part.text, query).map((s): RichSegment => (part.href ? { ...s, href: part.href } : s)),
  );
}
