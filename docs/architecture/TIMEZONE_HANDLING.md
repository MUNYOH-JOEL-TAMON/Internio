# Internio Timezone & Date Handling

- **Storage:** All persisted timestamps use PostgreSQL `TIMESTAMPTZ` in UTC.
- **Timezone Hierarchy:**
  1. `branch.timezone` (IANA identifier, e.g., `Africa/Douala`, `Europe/London`) governs branch-local attendance and schedules when set.
  2. `company.default_timezone` serves as the fallback when a branch does not define an override.
- **Formatting & Local Dates:** `getEffectiveTimezone`, `getLocalDateString`, and `formatInTimezone` in `packages/shared/src/time.ts` use standard `Intl.DateTimeFormat` with IANA zones (handling DST transitions without fixed-offset arithmetic).
