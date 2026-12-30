import { publicConfig } from "./config";
export function schoolToday(
  now: Date = new Date(),
  timezone = publicConfig.schoolTimezone,
) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function schoolTimestamp(
  value: string | null | undefined,
  locale: "en" | "lo" = "en",
) {
  if (!value) return "—";
  if (locale === "lo")
    return formatLaoDate(new Date(value), publicConfig.schoolTimezone, true);
  return new Intl.DateTimeFormat(locale, {
    timeZone: publicConfig.schoolTimezone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

/** Keep Lao dates identical in browsers and servers with different ICU data. */
function formatLaoDate(
  date: Date,
  timeZone: string,
  includeTime = false,
): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "numeric",
    year: "numeric",
    ...(includeTime
      ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const }
      : {}),
  }).formatToParts(date);
  const part = (type: string) =>
    parts.find((value) => value.type === type)!.value;
  const months = [
    "ມ.ກ.",
    "ກ.ພ.",
    "ມີ.ນ.",
    "ເມ.ສ.",
    "ພ.ພ.",
    "ມິ.ຖ.",
    "ກ.ລ.",
    "ສ.ຫ.",
    "ກ.ຍ.",
    "ຕ.ລ.",
    "ພ.ຈ.",
    "ທ.ວ.",
  ];
  const label =
    part("day") + " " + months[Number(part("month")) - 1] + " " + part("year");
  return includeTime
    ? label + " ເວລາ " + part("hour") + ":" + part("minute")
    : label;
}
