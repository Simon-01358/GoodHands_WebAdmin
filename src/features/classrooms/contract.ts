import { AuthError } from "@/lib/auth-contract";
import { BusinessError } from "@/lib/business-error";
import { uuidPattern } from "@/features/teachers/contract";
export type Classroom = {
  id: string;
  code: string;
  name: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};
function invalid(field: string, message: string): never {
  throw new BusinessError(400, "VALIDATION_ERROR", message, field);
}
export function classroomBody(value: unknown, patch = false) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return invalid("body", "Provide a classroom object.");
  const data = value as Record<string, unknown>;
  const allowed = patch ? ["code", "name", "active"] : ["code", "name"];
  if (Object.keys(data).some((key) => !allowed.includes(key)))
    invalid("body", "Unsupported classroom field.");
  const body: { code?: string; name?: string | null; active?: boolean } = {};
  if (data.code !== undefined && data.code !== null) {
    if (typeof data.code !== "string")
      invalid("code", "Enter a classroom code.");
    const code = (data.code as string).trim();
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(code))
      invalid(
        "code",
        "Use 1–32 letters, digits, dots, underscores or hyphens.",
      );
    body.code = code.toUpperCase();
  }
  if (!patch && !body.code) invalid("code", "Classroom code is required.");
  if (data.name !== undefined && data.name !== null) {
    if (typeof data.name !== "string")
      invalid("name", "Enter a classroom name.");
    const name = (data.name as string).trim();
    if (Array.from(name).length > 100)
      invalid("name", "Use at most 100 characters.");
    body.name = name;
  } else if (!patch && data.name === null) body.name = null;
  if (patch && data.active !== undefined && data.active !== null) {
    if (typeof data.active !== "boolean")
      invalid("active", "Provide a boolean activity setting.");
    body.active = data.active;
  }
  if (patch && !Object.keys(body).length)
    invalid("body", "Provide at least one classroom change.");
  return body;
}
export function classroomQuery(params: URLSearchParams) {
  for (const key of params.keys())
    if (
      !["active", "limit", "offset"].includes(key) ||
      params.getAll(key).length !== 1
    )
      invalid(key, "Unsupported or duplicate classroom filter.");
  const active = params.get("active") ?? "all",
    limit = params.get("limit") ?? "50",
    offset = params.get("offset") ?? "0";
  if (!["all", "true", "false"].includes(active))
    invalid("active", "Choose all, active or inactive classrooms.");
  if (!/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100)
    invalid("limit", "Page size must be 1–100.");
  if (!/^\d+$/.test(offset) || !Number.isSafeInteger(Number(offset)))
    invalid("offset", "Invalid page offset.");
  return { active, limit: Number(limit), offset: Number(offset) };
}
export function parseClassroom(value: unknown): Classroom {
  const fail = (): never => {
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The school service returned an invalid classroom.",
    );
  };
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail();
  const c = value as Record<string, unknown>;
  if (
    typeof c.id !== "string" ||
    !uuidPattern.test(c.id) ||
    typeof c.code !== "string" ||
    (c.name !== null && typeof c.name !== "string") ||
    typeof c.active !== "boolean" ||
    typeof c.created_at !== "string" ||
    !Number.isFinite(Date.parse(c.created_at)) ||
    typeof c.updated_at !== "string" ||
    !Number.isFinite(Date.parse(c.updated_at))
  )
    return fail();
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    active: c.active,
    created_at: c.created_at,
    updated_at: c.updated_at,
  };
}
