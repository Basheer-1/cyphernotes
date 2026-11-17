/** Presentation-only date helpers. Keep database dates and HTML date input values ISO. */
const PK_TIMEZONE = "Asia/Karachi";

/** Format an ISO calendar date (YYYY-MM-DD) without a timezone shift. */
export function formatDatePK(value: string | null | undefined): string {
  if (!value) return "";
  const calendar = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (calendar) return `${calendar[3]}/${calendar[2]}/${calendar[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: PK_TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric",
  }).format(d);
}

/** Format a timestamp using Pakistan Standard Time, with 12-hour AM/PM. */
export function formatDateTimePK(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PK_TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  }).formatToParts(d);
  const field = (key: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === key)?.value ?? "";
  return `${field("day")}/${field("month")}/${field("year")} ${field("hour")}:${field("minute")} ${field("dayPeriod").toUpperCase()} PKT`;
}
