// Calendar arithmetic on ISO dates ("YYYY-MM-DD") without a Date object, so nothing here reads the
// clock or depends on a time zone. A "day number" is the count of days since 1970-01-01.
// Civil-date conversion follows Howard Hinnant's days_from_civil / civil_from_days
// (https://howardhinnant.github.io/date_algorithms.html). Pure, no I/O.

const ISO_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;

export function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function civilFromDays(dayNumber: number): { y: number; m: number; d: number } {
  const z = dayNumber + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** Day number for an ISO date (a time suffix is ignored); null when it is not a real calendar date. */
export function isoToDay(iso: string): number | null {
  const match = ISO_PREFIX.exec(iso);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return daysFromCivil(y, m, d);
}

export function dayToIso(dayNumber: number): string {
  const { y, m, d } = civilFromDays(dayNumber);
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** A day number as "April 16" (month in words, day without a leading zero). */
export function monthDayLabel(dayNumber: number): string {
  const { m, d } = civilFromDays(dayNumber);
  return `${MONTH_NAMES[m - 1]} ${d}`;
}

/** 1 to 366: the day of the year, counting 1 January as 1. */
export function dayOfYear(dayNumber: number): number {
  const { y } = civilFromDays(dayNumber);
  return dayNumber - daysFromCivil(y, 1, 1) + 1;
}

export function yearOf(dayNumber: number): number {
  return civilFromDays(dayNumber).y;
}

/** Distance in days between two days of the year, wrapping the new year (as pipeline/model/baseline.py). */
export function doyDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 365;
  return Math.min(d, 365 - d);
}
