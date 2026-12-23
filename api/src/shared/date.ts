import { BUSINESS_POLICY } from './constants';

/**
 * Formats a UTC Date into YYYY-MM-DD in Asia/Kolkata business timezone.
 */
export function getKolkataBusinessDate(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_POLICY.BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Returns [startUtc, endUtc] covering 00:00:00.000 to 23:59:59.999 Asia/Kolkata for a YYYY-MM-DD date.
 */
export function getKolkataDayRangeUtc(businessDate: string = getKolkataBusinessDate()): {
  startUtc: Date;
  endUtc: Date;
} {
  // IST is fixed UTC+05:30 (no DST)
  const startUtc = new Date(`${businessDate}T00:00:00.000+05:30`);
  const endUtc = new Date(`${businessDate}T23:59:59.999+05:30`);
  return { startUtc, endUtc };
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(Number(rupees || 0) * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(Number(paise || 0)) / 100;
}
