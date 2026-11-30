import { addBusinessDays, isWeekend, differenceInBusinessDays, isWithinInterval } from 'date-fns';
import { parseISO, isValid, startOfDay, endOfDay, format } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

/**
 * Calculate business days elapsed between two dates in a given timezone.
 * Business days are Monday-Friday. Weekends are excluded.
 *
 * The threshold is reached at the end of the Nth business day.
 * I.e., if N=5 and stage_changed_at is Monday, the application becomes stale
 * at end of the following Monday (5 business days later).
 */
export function calculateBusinessDaysElapsed(
  stageChangedAt: Date | string,
  referenceDate: Date | string = new Date(),
  timezone: string = 'UTC'
): number {
  const start = typeof stageChangedAt === 'string' ? parseISO(stageChangedAt) : stageChangedAt;
  const end = typeof referenceDate === 'string' ? parseISO(referenceDate) : referenceDate;

  if (!isValid(start) || !isValid(end)) {
    return 0;
  }

  // Convert to timezone-aware dates
  const startInTz = toZonedTime(start, timezone);
  const endInTz = toZonedTime(end, timezone);

  // Calculate business days difference
  // date-fns differenceInBusinessDays(later, earlier) excludes weekends
  const businessDays = differenceInBusinessDays(endInTz, startInTz);

  return Math.max(0, businessDays);
}

/**
 * Check if an application is stale based on the configured threshold.
 * An application is stale if business days elapsed >= threshold.
 * Terminal stages are excluded.
 */
export function isApplicationStale(
  stageChangedAt: Date | string,
  thresholdDays: number,
  currentStage: string,
  timezone: string = 'UTC',
  referenceDate: Date | string = new Date()
): boolean {
  // Terminal stages are excluded from stale calculation
  const terminalStages = ['hired', 'rejected', 'withdrawn'];
  if (terminalStages.includes(currentStage)) {
    return false;
  }

  const daysElapsed = calculateBusinessDaysElapsed(
    stageChangedAt,
    referenceDate,
    timezone
  );

  return daysElapsed >= thresholdDays;
}

/**
 * Get the date when an application will become stale.
 * Returns the date when threshold business days will have elapsed.
 */
export function getStaleDate(
  stageChangedAt: Date | string,
  thresholdDays: number,
  timezone: string = 'UTC'
): Date | null {
  const start = typeof stageChangedAt === 'string' ? parseISO(stageChangedAt) : stageChangedAt;

  if (!isValid(start)) {
    return null;
  }

  // Add business days to find the stale date
  const staleDate = addBusinessDays(start, thresholdDays);

  return staleDate;
}

/**
 * Format a date for display in a specific timezone.
 */
export function formatDateInTimezone(
  date: Date | string,
  timezone: string,
  formatString: string = 'yyyy-MM-dd HH:mm'
): string {
  const d = typeof date === 'string' ? parseISO(date) : date;

  if (!isValid(d)) {
    return 'Invalid date';
  }

  const zonedDate = toZonedTime(d, timezone);
  return format(zonedDate, formatString);
}

/**
 * Check if a date is a business day (Monday-Friday).
 */
export function isBusinessDay(date: Date | string): boolean {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return !isWeekend(d);
}

/**
 * Get the next business day from a given date.
 */
export function getNextBusinessDay(date: Date | string): Date {
  const d = typeof date === 'string' ? parseISO(date) : date;
  let next = new Date(d);
  next.setDate(next.getDate() + 1);

  while (isWeekend(next)) {
    next.setDate(next.getDate() + 1);
  }

  return next;
}

export default {
  calculateBusinessDaysElapsed,
  isApplicationStale,
  getStaleDate,
  formatDateInTimezone,
  isBusinessDay,
  getNextBusinessDay,
};
