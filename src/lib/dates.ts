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
export function schoolTimestamp(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", {
    timeZone: publicConfig.schoolTimezone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
