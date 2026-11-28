import { formatTimeAgo } from './time-ago.pipe';

describe('formatTimeAgo', () => {
  const base = Date.parse('2026-11-28T12:00:00Z');

  it('returns "now" under 60 seconds', () => {
    expect(formatTimeAgo('2026-11-28T11:59:40Z', base)).toBe('now');
    expect(formatTimeAgo('2026-11-28T12:00:05Z', base)).toBe('now');
  });

  it('formats minutes, hours, days, weeks, months, and years', () => {
    expect(formatTimeAgo('2026-11-28T11:45:00Z', base)).toBe('15m ago');
    expect(formatTimeAgo('2026-11-28T09:00:00Z', base)).toBe('3h ago');
    expect(formatTimeAgo('2026-11-26T12:00:00Z', base)).toBe('2d ago');
    expect(formatTimeAgo('2026-11-14T12:00:00Z', base)).toBe('2w ago');
    expect(formatTimeAgo('2026-08-28T12:00:00Z', base)).toBe('3mo ago');
    expect(formatTimeAgo('2024-11-28T12:00:00Z', base)).toBe('2y ago');
  });

  it('handles empty or invalid values safely', () => {
    expect(formatTimeAgo('')).toBe('');
    expect(formatTimeAgo(null)).toBe('');
    expect(formatTimeAgo('not-a-date')).toBe('');
  });
});
