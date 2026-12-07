import { AuthError } from "@/lib/auth-contract";
import { dateOnly, uuidPattern } from "@/features/teachers/contract";
export type ArrivalStatus = "pending" | "confirmed" | "rejected";
export type Arrival = {
  id: string;
  teacher_id: string;
  attendance_date: string;
  arrived_at: string;
  status: ArrivalStatus;
  confirmed_by?: string;
  confirmed_at?: string;
  rejected_by?: string;
  rejected_at?: string;
  reject_reason?: string;
};
export type TeacherName = {
  id: string;
  employee_code: string;
  full_name: string;
};
export type QueueRow = Arrival & { teacher: TeacherName | null };
export type DailyAttendance = {
  attendance_date: string;
  teacher_id: string;
  employee_code: string;
  full_name: string;
  arrival_status: ArrivalStatus | null;
  arrived_at: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  left_school_at: string | null;
  first_session_started_at: string | null;
  last_session_ended_at: string | null;
  sessions_count: number;
  total_room_minutes: number;
  open_session_id: string | null;
  stale_open: boolean;
};
export const arrivalStatuses: ArrivalStatus[] = [
  "pending",
  "confirmed",
  "rejected",
];
const fail = (): never => {
  throw new AuthError(
    502,
    "UPSTREAM_INVALID",
    "The school service returned invalid attendance data.",
  );
};
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail();
  return value as Record<string, unknown>;
}
const timestamp = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  Number.isFinite(Date.parse(value));
export function parseArrival(value: unknown): Arrival {
  const a = record(value);
  if (
    typeof a.id !== "string" ||
    !uuidPattern.test(a.id) ||
    typeof a.teacher_id !== "string" ||
    !uuidPattern.test(a.teacher_id) ||
    typeof a.attendance_date !== "string" ||
    !dateOnly(a.attendance_date) ||
    !timestamp(a.arrived_at) ||
    !arrivalStatuses.includes(a.status as ArrivalStatus)
  )
    return fail();
  const optional: Partial<Arrival> = {};
  for (const field of [
    "confirmed_by",
    "rejected_by",
    "reject_reason",
  ] as const) {
    if (a[field] !== undefined) {
      if (typeof a[field] !== "string") return fail();
      optional[field] = a[field] as string;
    }
  }
  for (const field of ["confirmed_at", "rejected_at"] as const) {
    if (a[field] !== undefined) {
      if (!timestamp(a[field])) return fail();
      optional[field] = a[field] as string;
    }
  }
  return {
    id: a.id,
    teacher_id: a.teacher_id,
    attendance_date: a.attendance_date,
    arrived_at: a.arrived_at,
    status: a.status as ArrivalStatus,
    ...optional,
  };
}
export function parseDaily(value: unknown): DailyAttendance {
  const d = record(value);
  if (
    typeof d.attendance_date !== "string" ||
    !dateOnly(d.attendance_date) ||
    typeof d.teacher_id !== "string" ||
    !uuidPattern.test(d.teacher_id) ||
    typeof d.employee_code !== "string" ||
    typeof d.full_name !== "string" ||
    (d.arrival_status !== null &&
      !arrivalStatuses.includes(d.arrival_status as ArrivalStatus)) ||
    typeof d.stale_open !== "boolean" ||
    (d.open_session_id !== null &&
      (typeof d.open_session_id !== "string" ||
        !uuidPattern.test(d.open_session_id)))
  )
    return fail();
  for (const key of [
    "arrived_at",
    "confirmed_at",
    "left_school_at",
    "first_session_started_at",
    "last_session_ended_at",
  ])
    if (d[key] !== null && !timestamp(d[key])) return fail();
  if (d.confirmed_by !== null && typeof d.confirmed_by !== "string")
    return fail();
  for (const key of ["sessions_count", "total_room_minutes"])
    if (!Number.isSafeInteger(d[key]) || (d[key] as number) < 0) return fail();
  const keys = [
    "attendance_date",
    "teacher_id",
    "employee_code",
    "full_name",
    "arrival_status",
    "arrived_at",
    "confirmed_by",
    "confirmed_at",
    "left_school_at",
    "first_session_started_at",
    "last_session_ended_at",
    "sessions_count",
    "total_room_minutes",
    "open_session_id",
    "stale_open",
  ];
  return Object.fromEntries(
    keys.map((key) => [key, d[key]]),
  ) as DailyAttendance;
}
export function parseList<T>(value: unknown, parse: (row: unknown) => T): T[] {
  if (!Array.isArray(value)) return fail();
  return value.map(parse);
}
export function attendanceQuery(params: URLSearchParams, queue = false) {
  const allowed = queue ? ["date", "status"] : ["date"];
  for (const key of params.keys())
    if (!allowed.includes(key) || params.getAll(key).length !== 1)
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "Unsupported or duplicate attendance filter.",
      );
  const date = params.get("date");
  if (date !== null && !dateOnly(date))
    throw new AuthError(400, "VALIDATION_ERROR", "Choose a valid school date.");
  const status = params.get("status") ?? "pending";
  if (queue && !arrivalStatuses.includes(status as ArrivalStatus))
    throw new AuthError(
      400,
      "VALIDATION_ERROR",
      "Choose pending, confirmed or rejected arrivals.",
    );
  return { date: date ?? undefined, status: status as ArrivalStatus };
}
export function rejectionBody(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).join() !== "reason" ||
    typeof (value as { reason?: unknown }).reason !== "string"
  )
    throw new AuthError(400, "VALIDATION_ERROR", "Provide a rejection reason.");
  const reason = (value as { reason: string }).reason.trim();
  if (Array.from(reason).length < 1 || Array.from(reason).length > 1000)
    throw new AuthError(
      400,
      "VALIDATION_ERROR",
      "Use a rejection reason of 1–1000 characters.",
    );
  return { reason };
}
export function attendanceSummary(rows: DailyAttendance[]) {
  return {
    teachers: rows.length,
    pending: rows.filter((r) => r.arrival_status === "pending").length,
    confirmed: rows.filter((r) => r.arrival_status === "confirmed").length,
    rejected: rows.filter((r) => r.arrival_status === "rejected").length,
    noArrival: rows.filter((r) => r.arrival_status === null).length,
    open: rows.filter((r) => r.open_session_id !== null).length,
    stale: rows.filter((r) => r.open_session_id !== null && r.stale_open)
      .length,
    minutes: rows.reduce((sum, r) => sum + r.total_room_minutes, 0),
  };
}
export async function enrichArrivals(
  rows: Arrival[],
  resolve: (id: string) => Promise<TeacherName>,
): Promise<QueueRow[]> {
  const ids = [...new Set(rows.map((row) => row.teacher_id))];
  const names = new Map<string, TeacherName | null>();
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, ids.length) }, async () => {
      while (next < ids.length) {
        const id = ids[next++];
        try {
          names.set(id, await resolve(id));
        } catch (error) {
          if (error instanceof AuthError && error.status === 401) throw error;
          names.set(id, null);
        }
      }
    }),
  );
  return rows.map((row) => ({
    ...row,
    teacher: names.get(row.teacher_id) ?? null,
  }));
}
