export const DUBAI_OFFSET_MIN = 240;

/**
 * Returns the UTC instant corresponding to minutes after midnight in Dubai time (UTC+4, no DST).
 */
export function dubaiDate(year: number, month: number, day: number, minutes: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0) + (minutes - DUBAI_OFFSET_MIN) * 60_000);
}

/**
 * Formats minutes after midnight as a 24-hour HH:MM clock string.
 */
export function formatClock(minutes: number): string {
  const whole = Math.round(minutes);
  const wrapped = ((whole % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
