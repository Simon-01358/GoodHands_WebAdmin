import { AuthError } from "@/lib/auth-contract";
import { BusinessError } from "@/lib/business-error";
import { uuidPattern } from "@/features/teachers/contract";
export type Subject = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};
function invalid(field: string, message: string): never {
  throw new BusinessError(400, "VALIDATION_ERROR", message, field);
}
export function subjectBody(v: unknown, patch = false) {
  if (!v || typeof v !== "object" || Array.isArray(v))
    return invalid("body", "Provide a subject object.");
  const d = v as Record<string, unknown>;
  const allowed = patch ? ["code", "name", "active"] : ["code", "name"];
  if (Object.keys(d).some((k) => !allowed.includes(k)))
    invalid("body", "Unsupported subject field.");
  const out: { code?: string; name?: string; active?: boolean } = {};
  if (d.code !== undefined) {
    if (typeof d.code !== "string") invalid("code", "Enter a subject code.");
    const code = (d.code as string).trim();
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(code))
      invalid(
        "code",
        "Use 1–32 letters, digits, dots, underscores or hyphens.",
      );
    out.code = code.toUpperCase();
  }
  if (!patch && !out.code) invalid("code", "Subject code is required.");
  if (d.name !== undefined) {
    if (typeof d.name !== "string") invalid("name", "Enter a subject name.");
    const name = (d.name as string).trim();
    if (!name || Array.from(name).length > 100)
      invalid("name", "Use 1–100 characters.");
    out.name = name;
  }
  if (!patch && !out.name) invalid("name", "Subject name is required.");
  if (patch && d.active !== undefined) {
    if (typeof d.active !== "boolean")
      invalid("active", "Provide an activity setting.");
    out.active = d.active;
  }
  if (patch && !Object.keys(out).length)
    invalid("body", "Provide at least one subject change.");
  return out;
}
export function subjectQuery(q: URLSearchParams) {
  for (const k of q.keys())
    if (!["active", "limit", "offset"].includes(k) || q.getAll(k).length !== 1)
      invalid(k, "Unsupported or duplicate subject filter.");
  const active = q.get("active") ?? "all",
    limit = q.get("limit") ?? "50",
    offset = q.get("offset") ?? "0";
  if (!["all", "true", "false"].includes(active))
    invalid("active", "Choose all, active or inactive subjects.");
  if (
    !/^\d+$/.test(limit) ||
    +limit < 1 ||
    +limit > 100 ||
    !/^\d+$/.test(offset) ||
    !Number.isSafeInteger(+offset)
  )
    invalid("limit", "Invalid subject page.");
  return { active, limit: +limit, offset: +offset };
}
export function parseSubject(v: unknown): Subject {
  const bad = (): never => {
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The school service returned an invalid subject.",
    );
  };
  if (!v || typeof v !== "object" || Array.isArray(v)) return bad();
  const x = v as Record<string, unknown>;
  if (
    typeof x.id !== "string" ||
    !uuidPattern.test(x.id) ||
    typeof x.code !== "string" ||
    typeof x.name !== "string" ||
    typeof x.active !== "boolean" ||
    typeof x.created_at !== "string" ||
    !Number.isFinite(Date.parse(x.created_at)) ||
    typeof x.updated_at !== "string" ||
    !Number.isFinite(Date.parse(x.updated_at))
  )
    return bad();
  return x as Subject;
}
