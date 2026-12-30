import { AuthError } from "@/lib/auth-contract";
import {
  arrivalStatuses,
  type ArrivalStatus,
} from "@/features/attendance/contract";
import { parseSession, type ClassSession } from "@/features/recovery/contract";

export type ReportClass = ClassSession & {
  class_role?: "teacher" | "assistant" | null;
  arrival_status: ArrivalStatus;
  credited_minutes: number;
};
export type ClassReport = {
  teacher_id: string;
  full_name: string;
  employee_code: string;
  from: string;
  to: string;
  generated_at: string;
  recorded_days: number;
  total_room_minutes: number;
  classes: ReportClass[];
};
export function parseClassReport(
  value: unknown,
  id: string,
  from: string,
  to: string,
): ClassReport {
  const fail = (): never => {
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The school service returned an inconsistent class report. Please reload.",
    );
  };
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail();
  const r = value as Record<string, unknown>;
  if (
    r.teacher_id !== id ||
    r.from !== from ||
    r.to !== to ||
    typeof r.full_name !== "string" ||
    typeof r.employee_code !== "string" ||
    typeof r.generated_at !== "string" ||
    !Number.isFinite(Date.parse(r.generated_at)) ||
    !Number.isSafeInteger(r.recorded_days) ||
    (r.recorded_days as number) < 0 ||
    (r.recorded_days as number) > 366 ||
    !Number.isSafeInteger(r.total_room_minutes) ||
    (r.total_room_minutes as number) < 0 ||
    !Array.isArray(r.classes) ||
    r.classes.length > 10000
  )
    return fail();
  const ids = new Set<string>();
  const classes = r.classes.map((value): ReportClass => {
    const s = parseSession(value);
    const row = value as Record<string, unknown>;
    if (
      (row.class_role != null &&
        row.class_role !== "teacher" &&
        row.class_role !== "assistant") ||
      s.teacher_id !== id ||
      s.attendance_date < from ||
      s.attendance_date > to ||
      ids.has(s.id) ||
      !arrivalStatuses.includes(row.arrival_status as ArrivalStatus) ||
      !Number.isSafeInteger(row.credited_minutes) ||
      (row.credited_minutes as number) < 0 ||
      ((s.ended_at === null || row.arrival_status !== "confirmed") &&
        row.credited_minutes !== 0) ||
      (s.ended_at !== null && Date.parse(s.ended_at) < Date.parse(s.started_at))
    )
      return fail();
    ids.add(s.id);
    return {
      ...s,
      class_role: row.class_role ?? null,
      arrival_status: row.arrival_status as ArrivalStatus,
      credited_minutes: row.credited_minutes as number,
    };
  });
  if (
    classes.reduce((sum, row) => sum + row.credited_minutes, 0) !==
    r.total_room_minutes
  )
    return fail();
  return {
    teacher_id: id,
    full_name: r.full_name,
    employee_code: r.employee_code,
    from,
    to,
    generated_at: r.generated_at,
    recorded_days: r.recorded_days as number,
    total_room_minutes: r.total_room_minutes as number,
    classes,
  };
}

export function roleTotals(rows: ReportClass[]) {
  const summary = roleSummary(rows);
  return {
    teacher: summary.teacher.minutes,
    assistant: summary.assistant.minutes,
    unknown: summary.unknown.minutes,
  };
}

export function roleSummary(rows: ReportClass[]) {
  const totals = {
    teacher: { classes: 0, minutes: 0, open: 0 },
    assistant: { classes: 0, minutes: 0, open: 0 },
    unknown: { classes: 0, minutes: 0, open: 0 },
  };
  for (const row of rows) {
    const total = totals[row.class_role ?? "unknown"];
    total.classes++;
    total.minutes += row.credited_minutes;
    if (row.ended_at === null) total.open++;
  }
  return totals;
}

export function subjectTotals(rows: ReportClass[]) {
  const groups = new Map<
    string | null,
    { subject: string | null; classes: number; minutes: number; open: number }
  >();
  for (const row of rows) {
    const subject = row.subject?.trim() || null;
    const group = groups.get(subject) ?? {
      subject,
      classes: 0,
      minutes: 0,
      open: 0,
    };
    group.classes++;
    group.minutes += row.credited_minutes;
    if (!row.ended_at) group.open++;
    groups.set(subject, group);
  }
  return [...groups.values()].sort((a, b) =>
    (a.subject ?? "").localeCompare(b.subject ?? ""),
  );
}
export function teachingTime(minutes: number, locale: "en" | "lo" = "en") {
  return locale === "lo"
    ? `${Math.floor(minutes / 60)} ຊົ່ວໂມງ ${minutes % 60} ນາທີ`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
