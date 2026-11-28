/** A piece of a text, either matching the search or not. */
export interface Segment {
  text: string;
  match: boolean;
}

function pattern(query: string, flags: string): RegExp | null {
  const needle = query.trim();
  if (!needle) return null;
  return new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags); // the search is plain text, not a regex
}

/** True when the text contains the search (ignoring upper/lower case). An empty search matches everything. */
export function matcher(query: string): (text: string) => boolean {
  const re = pattern(query, 'i');
  return (text) => re === null || re.test(text);
}

/** Cuts the text into pieces so the matching ones can be shown in a <mark>. Never produces HTML. */
export function highlight(text: string, query: string): Segment[] {
  const re = pattern(query, 'gi');
  if (re === null) return [{ text, match: false }];

  const segments: Segment[] = [];
  let from = 0;
  for (const found of text.matchAll(re)) {
    const start = found.index ?? 0;
    if (start > from) segments.push({ text: text.slice(from, start), match: false });
    segments.push({ text: found[0], match: true });
    from = start + found[0].length;
  }
  if (from < text.length) segments.push({ text: text.slice(from), match: false });
  return segments.length > 0 ? segments : [{ text, match: false }];
}
