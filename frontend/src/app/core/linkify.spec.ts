import { linkify, richText, safeHref } from './linkify';

describe('linkify', () => {
  it('leaves text without links alone', () => {
    expect(linkify('Nothing to click here.')).toEqual([{ text: 'Nothing to click here.' }]);
  });

  it('turns a bare address into a link and keeps the sentence punctuation outside it', () => {
    expect(linkify('See https://example.com/help, then reply.')).toEqual([
      { text: 'See ' },
      { text: 'https://example.com/help', href: 'https://example.com/help' },
      { text: ', then reply.' },
    ]);
  });

  it('adds https to a www address and keeps the address as typed on screen', () => {
    expect(linkify('Try www.example.com/a?b=1.')).toEqual([
      { text: 'Try ' },
      { text: 'www.example.com/a?b=1', href: 'https://www.example.com/a?b=1' },
      { text: '.' },
    ]);
  });

  it('keeps balanced brackets inside an address but not the closing one of the sentence', () => {
    expect(linkify('(see https://en.wikipedia.org/wiki/Foo_(bar))')).toEqual([
      { text: '(see ' },
      { text: 'https://en.wikipedia.org/wiki/Foo_(bar)', href: 'https://en.wikipedia.org/wiki/Foo_(bar)' },
      { text: ')' },
    ]);
  });

  it('supports named links', () => {
    expect(linkify('Read [the guide](https://example.com/guide) first')).toEqual([
      { text: 'Read ' },
      { text: 'the guide', href: 'https://example.com/guide' },
      { text: ' first' },
    ]);
  });

  it('never lets a label pose as another site', () => {
    expect(linkify('[https://bank.com](https://evil.example/login)')).toEqual([
      { text: 'https://evil.example/login', href: 'https://evil.example/login' },
    ]);
    expect(linkify('[https://bank.com/help](https://bank.com/other)')).toEqual([
      { text: 'https://bank.com/help', href: 'https://bank.com/other' },
    ]);
  });

  it('does not link anything but http and https', () => {
    expect(linkify('javascript:alert(1)')).toEqual([{ text: 'javascript:alert(1)' }]);
    expect(linkify('[click](javascript:alert(1))')).toEqual([{ text: '[click](javascript:alert(1))' }]);
    expect(linkify('ftp://example.com/file')).toEqual([{ text: 'ftp://example.com/file' }]);
  });

  it('does not link an address with a user name in it, which can hide the real host', () => {
    expect(linkify('https://trusted.com@evil.example/')).toEqual([{ text: 'https://trusted.com@evil.example/' }]);
  });

  it('does not touch an e-mail address or a file name', () => {
    expect(linkify('write to amira@example.com or open report.pdf')).toEqual([
      { text: 'write to amira@example.com or open report.pdf' },
    ]);
  });
});

describe('safeHref', () => {
  it('accepts only usable http(s) addresses', () => {
    expect(safeHref('https://example.com')).toBe('https://example.com/');
    expect(safeHref('www.example.com')).toBe('https://www.example.com/');
    expect(safeHref('mailto:a@b.c')).toBeNull();
    expect(safeHref('https://')).toBeNull();
  });
});

describe('richText', () => {
  it('highlights a search term inside a link and inside the text around it', () => {
    expect(richText('Docs at https://example.com/docs please', 'docs')).toEqual([
      { text: 'Docs', match: true },
      { text: ' at ', match: false },
      { text: 'https://example.com/', match: false, href: 'https://example.com/docs' },
      { text: 'docs', match: true, href: 'https://example.com/docs' },
      { text: ' please', match: false },
    ]);
  });

  it('is plain text when there is nothing to link or search', () => {
    expect(richText('Hello', '')).toEqual([{ text: 'Hello', match: false }]);
  });
});
