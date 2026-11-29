import { describe, expect, it } from 'vitest';
import { formatInTimezone, getEffectiveTimezone, getLocalDateString } from './time.js';

describe('IANA Timezone Utilities', () => {
  it('resolves branch override over company default timezone', () => {
    expect(getEffectiveTimezone('Europe/London', 'Africa/Douala')).toBe('Europe/London');
    expect(getEffectiveTimezone(null, 'Africa/Douala')).toBe('Africa/Douala');
  });

  it('computes distinct local dates across timezones at UTC midnight boundaries', () => {
    // 2026-11-29 01:30 UTC is 2026-11-29 in Africa/Douala (UTC+1)
    // and 2026-11-28 in America/New_York (UTC-5)
    const utcTimestamp = new Date('2026-11-29T01:30:00.000Z');

    expect(getLocalDateString(utcTimestamp, 'Africa/Douala')).toBe('2026-11-29');
    expect(getLocalDateString(utcTimestamp, 'America/New_York')).toBe('2026-11-28');
    expect(formatInTimezone(utcTimestamp, 'Africa/Douala')).toContain('29 Nov 2026');
  });
});
