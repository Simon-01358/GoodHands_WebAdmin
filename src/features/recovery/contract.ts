import { AuthError } from "@/lib/auth-contract";
import { dateOnly, uuidPattern } from "@/features/teachers/contract";
export type ClassSession = {
  id: string;
  teacher_id: string;
  classroom_id?: string;
  attendance_date: string;
  room: string;
  subject: string | null;
  started_at: string;
  ended_at: string | null;
};
export function historyQuery(params: URLSearchParams) {
  const invalid = (message: string): never => {
    throw new AuthError(400, "VALIDATION_ERROR", message);
  };
  for (const key of params.keys())
    if (
      !["from", "to", "limit", "offset"].includes(key) ||
      params.getAll(key).length !== 1
    )
      invalid("Unsupported or duplicate history filter.");
  const from = params.get("from"),
    to = params.get("to");
  if (!from || !to || !dateOnly(from) || !dateOnly(to))
    return invalid("Choose valid start and end dates.");
  const days =
    (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) /
      86400000 +
    1;
  if (days < 1 || days > 366)
    invalid("Choose an inclusive date range of 1–366 days.");
  const limit = params.get("limit") ?? "50",
    offset = params.get("offset") ?? "0";
  if (
    !/^\d+$/.test(limit) ||
    Number(limit) < 1 ||
    Number(limit) > 100 ||
    !/^\d+$/.test(offset) ||
    !Number.isSafeInteger(Number(offset))
  )
    invalid("Invalid history pagination.");
  return { from, to, limit: Number(limit), offset: Number(offset) };
}
export function parseSession(value: unknown): ClassSession {
  const fail = (): never => {
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The school service returned an invalid class record.",
    );
  };
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail();
  const s = value as Record<string, unknown>;
  if (
    typeof s.id !== "string" ||
    !uuidPattern.test(s.id) ||
    typeof s.teacher_id !== "string" ||
    !uuidPattern.test(s.teacher_id) ||
    typeof s.attendance_date !== "string" ||
    !dateOnly(s.attendance_date) ||
    typeof s.room !== "string" ||
    (s.subject !== null && typeof s.subject !== "string") ||
    typeof s.started_at !== "string" ||
    !Number.isFinite(Date.parse(s.started_at)) ||
    (s.ended_at !== null &&
      (typeof s.ended_at !== "string" ||
        !Number.isFinite(Date.parse(s.ended_at)))) ||
    (s.classroom_id !== undefined &&
      (typeof s.classroom_id !== "string" || !uuidPattern.test(s.classroom_id)))
  )
    return fail();
  return {
    id: s.id,
    teacher_id: s.teacher_id,
    attendance_date: s.attendance_date,
    room: s.room,
    subject: s.subject,
    started_at: s.started_at,
    ended_at: s.ended_at,
    ...(typeof s.classroom_id === "string"
      ? { classroom_id: s.classroom_id }
      : {}),
  };
}
