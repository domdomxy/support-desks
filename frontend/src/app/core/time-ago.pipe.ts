import { Pipe, PipeTransform } from '@angular/core';

/** Formats an ISO timestamp or Date as a concise relative duration (`now`, `5m ago`, `2h ago`, ...). */
export function formatTimeAgo(value: string | Date | null | undefined, now = Date.now()): string {
  if (!value) return '';
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  if (Number.isNaN(time)) return '';

  const diffSeconds = Math.max(0, Math.floor((now - time) / 1000));
  if (diffSeconds < 60) return 'now';

  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return `${mins}m ago`;

  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks}w ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;

  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

@Pipe({
  name: 'timeAgo',
})
export class TimeAgoPipe implements PipeTransform {
  transform(value: string | Date | null | undefined): string {
    return formatTimeAgo(value);
  }
}
