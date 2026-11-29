export function getEffectiveTimezone(
  branchTimezone: string | null | undefined,
  companyDefaultTimezone: string,
): string {
  return branchTimezone?.trim() || companyDefaultTimezone || 'UTC';
}

export function getLocalDateString(date: Date | string, ianaTimezone: string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ianaTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(d);
}

export function formatInTimezone(
  date: Date | string,
  ianaTimezone: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ianaTimezone,
    dateStyle: 'medium',
    timeStyle: 'short',
    ...options,
  }).format(d);
}
