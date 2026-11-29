/** Two messages further apart than this get a time between them in the conversation. */
export const TIME_GAP_MS = 10 * 60 * 1000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** True before the first message, after a pause of TIME_GAP_MS or more, and when a new day starts. */
export function needsTimeSeparator(previousIso: string | null, iso: string): boolean {
  if (previousIso === null) return true;
  const previous = new Date(previousIso);
  const current = new Date(iso);
  return current.getTime() - previous.getTime() >= TIME_GAP_MS || !sameDay(previous, current);
}

/**
 * The centered label of a time separator: "10:23 PM" for today, "Yesterday 10:23 PM",
 * "28 Nov, 10:23 PM" for earlier days of this year and "28 Nov 2025, 10:23 PM" for earlier years.
 */
export function separatorLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const hours = date.getHours() % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const time = `${hours}:${minutes} ${date.getHours() < 12 ? 'AM' : 'PM'}`;

  if (sameDay(date, now)) return time;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(date, yesterday)) return `Yesterday ${time}`;
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? `${day}, ${time}` : `${day} ${date.getFullYear()}, ${time}`;
}
