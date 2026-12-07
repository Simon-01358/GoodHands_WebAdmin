import { AuthError } from "@/lib/auth-contract";
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Teacher = {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string | null;
  full_name: string;
  date_of_birth?: string;
  email?: string;
  phone?: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};
export type LoginStatus = "unconfigured" | "pending" | "expired" | "configured";
export type Invitation = { setup_url: string; expires_at: string };
export class TeacherError extends AuthError {
  constructor(
    status: number,
    code: string,
    message: string,
    public field?: string,
  ) {
    super(status, code, message);
  }
}
const invalid = (field: string, message: string): never => {
  throw new TeacherError(400, "VALIDATION_ERROR", message, field);
};
const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v))
    return invalid("body", "Provide a JSON object.");
  return v as Record<string, unknown>;
};
const count = (s: string) => Array.from(s).length;
export function dateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
export function validateCreate(value: unknown) {
  const body = object(value);
  const allowed = [
    "employee_code",
    "first_name",
    "last_name",
    "date_of_birth",
    "email",
    "phone",
  ];
  if (Object.keys(body).some((k) => !allowed.includes(k)))
    invalid("body", "Unsupported profile field.");
  const result: Record<string, string> = {};
  for (const field of allowed) {
    const raw = body[field];
    if (raw === undefined || raw === null) {
      if (field === "employee_code" || field === "first_name")
        invalid(field, "This field is required.");
      continue;
    }
    if (typeof raw !== "string") invalid(field, "Enter a text value.");
    const text = (raw as string).trim();
    if (!text) {
      if (field === "employee_code" || field === "first_name")
        invalid(field, "This field is required.");
      continue;
    }
    result[field] = text;
  }
  result.employee_code = result.employee_code.toUpperCase();
  if (!/^[A-Z0-9._-]{1,32}$/.test(result.employee_code))
    invalid(
      "employee_code",
      "Use 1–32 letters, digits, dots, underscores or hyphens.",
    );
  if (count(result.first_name) > 60)
    invalid("first_name", "Use at most 60 characters.");
  if (result.last_name && count(result.last_name) > 60)
    invalid("last_name", "Use at most 60 characters.");
  if (
    result.date_of_birth &&
    (!dateOnly(result.date_of_birth) ||
      result.date_of_birth >= new Date().toISOString().slice(0, 10))
  )
    invalid("date_of_birth", "Enter a valid date before today (UTC).");
  if (
    result.email &&
    (result.email.length > 254 || !/^\S+@[^\s@]+\.[^\s@]+$/.test(result.email))
  )
    invalid("email", "Enter a valid contact email.");
  if (result.phone && (count(result.phone) < 5 || count(result.phone) > 30))
    invalid("phone", "Use 5–30 characters.");
  return result;
}
export function validateActivity(value: unknown) {
  const body = object(value);
  if (Object.keys(body).join() !== "active" || typeof body.active !== "boolean")
    invalid("active", "Provide an activity setting.");
  return { active: body.active as boolean };
}
export function validateInvitation(value: unknown) {
  const body = object(value);
  if (
    Object.keys(body).join() !== "login_email" ||
    typeof body.login_email !== "string"
  )
    invalid("login_email", "Enter the intended login email.");
  const email = (body.login_email as string).trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[\x21-\x7e]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.includes(" ")
  )
    invalid("login_email", "Enter a valid ASCII login email.");
  return { login_email: email };
}
export function teacherQuery(params: URLSearchParams) {
  const allowed = ["active", "limit", "offset"];
  for (const key of params.keys())
    if (!allowed.includes(key) || params.getAll(key).length !== 1)
      invalid(key, "Unsupported or duplicate filter.");
  const active = params.get("active") || "all";
  if (!["all", "true"].includes(active))
    invalid("active", "Choose all or active teachers.");
  const limit = params.get("limit") ?? "50",
    offset = params.get("offset") ?? "0";
  if (!/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100)
    invalid("limit", "Page size must be 1–100.");
  if (!/^\d+$/.test(offset) || !Number.isSafeInteger(Number(offset)))
    invalid("offset", "Invalid page offset.");
  return { active, limit: Number(limit), offset: Number(offset) };
}
export function parseTeacher(value: unknown): Teacher {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "Invalid response from the school service.",
    );
  const t = value as Record<string, unknown>;
  if (
    typeof t.id !== "string" ||
    !uuidPattern.test(t.id) ||
    typeof t.employee_code !== "string" ||
    typeof t.first_name !== "string" ||
    typeof t.full_name !== "string" ||
    (t.last_name !== null && typeof t.last_name !== "string") ||
    typeof t.active !== "boolean" ||
    typeof t.created_at !== "string" ||
    typeof t.updated_at !== "string" ||
    !Number.isFinite(Date.parse(t.created_at)) ||
    !Number.isFinite(Date.parse(t.updated_at))
  )
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The school service returned an invalid teacher profile.",
    );
  const optional: Record<string, string> = {};
  for (const key of ["date_of_birth", "email", "phone"]) {
    if (t[key] !== undefined) {
      if (typeof t[key] !== "string")
        throw new AuthError(
          502,
          "UPSTREAM_INVALID",
          "Invalid teacher profile.",
        );
      optional[key] = t[key] as string;
    }
  }
  return {
    id: t.id,
    employee_code: t.employee_code,
    first_name: t.first_name,
    last_name: t.last_name,
    full_name: t.full_name,
    active: t.active,
    created_at: t.created_at,
    updated_at: t.updated_at,
    ...optional,
  };
}
export function parseLoginStatus(value: unknown): { status: LoginStatus } {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "Invalid response from the school service.",
    );
  const t = value as Record<string, unknown>;
  if (
    !["unconfigured", "pending", "expired", "configured"].includes(
      t.status as string,
    )
  )
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "Invalid teacher login status.",
    );
  return { status: t.status as LoginStatus };
}
export function parseInvitation(value: unknown): Invitation {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "Invalid response from the school service.",
    );
  const t = value as Record<string, unknown>;
  if (
    typeof t.setup_url !== "string" ||
    typeof t.expires_at !== "string" ||
    !Number.isFinite(Date.parse(t.expires_at))
  )
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "Invalid invitation response.",
    );
  let url: URL;
  try {
    url = new URL(t.setup_url);
  } catch {
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "Invalid invitation response.",
    );
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !/^#token=[A-Za-z0-9_-]+$/.test(url.hash)
  )
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "Invalid invitation response.",
    );
  return { setup_url: t.setup_url, expires_at: t.expires_at };
}

// Preserve the strict onboarding JSON contract before reserializing upstream.
export function parseTeacherBody(text: string) {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    invalid("body", "Invalid JSON request.");
  }
  object(value);
  const keys = new Set<string>();
  let depth = 0;
  let key = false;
  for (const token of text.matchAll(/"(?:\\.|[^"\\])*"|[{}:,]|\[|\]/g)) {
    const part = token[0];
    if (part === "{" || part === "[") {
      depth++;
      if (depth === 1) key = true;
    } else if (part === "}" || part === "]") depth--;
    else if (depth === 1 && part === ",") key = true;
    else if (depth === 1 && key && part.startsWith('"')) {
      const name = JSON.parse(part) as string;
      if (keys.has(name))
        invalid("body", "Duplicate request fields are not supported.");
      keys.add(name);
      key = false;
    }
  }
  return value;
}
