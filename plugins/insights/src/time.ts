import { Temporal } from "@js-temporal/polyfill";

export function localDate(timezone: string, at = Date.now()): string {
  return Temporal.Instant.fromEpochMilliseconds(at)
    .toZonedDateTimeISO(timezone)
    .toPlainDate()
    .toString();
}

/** HH:MM on the 24-hour clock. */
export function localTime(timezone: string, at = Date.now()): string {
  return Temporal.Instant.fromEpochMilliseconds(at)
    .toZonedDateTimeISO(timezone)
    .toPlainTime()
    .toString({ smallestUnit: "minute" });
}

export function addDays(date: string, days: number): string {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}

export function startOf(date: string, timezone: string): number {
  return Temporal.PlainDate.from(date).toZonedDateTime(timezone)
    .epochMilliseconds;
}

/** A report period in local dates, end excluded; defaults to today. */
export function period(timezone: string, start?: string, end?: string) {
  const since = start ?? localDate(timezone);
  const until = end ?? addDays(since, 1);
  const days = Temporal.PlainDate.from(since).until(until).days;
  if (days < 1 || days > 366)
    throw new Error(
      "Kỳ báo cáo từ 1 đến 366 ngày; ngày kết thúc không tính vào kỳ.",
    );
  return {
    start: since,
    end: until,
    timezone,
    from: startOf(since, timezone),
    to: startOf(until, timezone),
  };
}
