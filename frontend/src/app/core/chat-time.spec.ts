import { TIME_GAP_MS, needsTimeSeparator, separatorLabel } from './chat-time';

const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).toISOString();

describe('chat time separators', () => {
  it('asks for a time before the first message', () => {
    expect(needsTimeSeparator(null, at(2026, 11, 28, 22, 23))).toBe(true);
  });

  it('asks for a time only after a noticeable pause', () => {
    const first = at(2026, 11, 28, 22, 0);
    expect(needsTimeSeparator(first, at(2026, 11, 28, 22, 5))).toBe(false);
    expect(needsTimeSeparator(first, at(2026, 11, 28, 22, TIME_GAP_MS / 60000))).toBe(true);
    expect(needsTimeSeparator(first, at(2026, 11, 28, 23, 30))).toBe(true);
  });

  it('asks for a time when a new day starts, even after a short pause', () => {
    expect(needsTimeSeparator(at(2026, 11, 28, 23, 58), at(2026, 11, 29, 0, 2))).toBe(true);
  });

  it('writes the time as 10:23 PM for today', () => {
    const now = new Date(2026, 10, 29, 12, 0);
    expect(separatorLabel(at(2026, 11, 29, 22, 23), now)).toBe('10:23 PM');
    expect(separatorLabel(at(2026, 11, 29, 0, 5), now)).toBe('12:05 AM');
    expect(separatorLabel(at(2026, 11, 29, 12, 0), now)).toBe('12:00 PM');
  });

  it('adds the day for earlier messages', () => {
    const now = new Date(2026, 10, 29, 12, 0);
    expect(separatorLabel(at(2026, 11, 28, 22, 23), now)).toBe('Yesterday 10:23 PM');
    expect(separatorLabel(at(2026, 11, 20, 9, 7), now)).toBe('20 Nov, 9:07 AM');
    expect(separatorLabel(at(2025, 12, 31, 18, 45), now)).toBe('31 Dec 2025, 6:45 PM');
  });
});
