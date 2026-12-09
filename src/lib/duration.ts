/**
 * Helpers for formatting task duration and converting between decimal hours and minutes.
 */

export function formatDuration(hours: number | string | null | undefined): string {
  if (hours === null || hours === undefined || hours === '') return '—';
  const numHours = typeof hours === 'string' ? parseFloat(hours) : hours;
  if (isNaN(numHours) || numHours <= 0) return '0m';

  const totalMinutes = Math.round(numHours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;

  if (h === 0) {
    return `${m}m`;
  }
  if (m === 0) {
    return `${h}h`;
  }
  return `${h}h ${m}m`;
}

export function formatHours(hours: number | string | null | undefined, _decimals: number = 1): string {
  if (hours === null || hours === undefined || hours === '') return '0h';
  const num = typeof hours === 'string' ? parseFloat(hours) : hours;
  if (isNaN(num) || num <= 0) return '0h';
  return formatDuration(num);
}

export function formatDurationDetailed(hours: number | string | null | undefined): string {
  if (hours === null || hours === undefined || hours === '') return '0m';
  const num = typeof hours === 'string' ? parseFloat(hours) : hours;
  if (isNaN(num) || num <= 0) return '0m';
  return formatDuration(num);
}

export function hoursToMinutes(hours: number | string | null | undefined): number {
  if (hours === null || hours === undefined || hours === '') return 30;
  const num = typeof hours === 'string' ? parseFloat(hours) : hours;
  return isNaN(num) ? 30 : Math.round(num * 60);
}

export function minutesToHours(minutes: number | string | null | undefined): number {
  if (minutes === null || minutes === undefined || minutes === '') return 0.5;
  const num = typeof minutes === 'string' ? parseFloat(minutes) : minutes;
  return isNaN(num) || num <= 0 ? 0.5 : num / 60;
}
