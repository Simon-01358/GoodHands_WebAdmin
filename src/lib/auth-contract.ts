export type AdminSession = {
  admin: { id: string; email: string; active: true };
  expires_at: string;
  csrf_token: string;
};
export const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
export const authActions = ["login", "me", "logout", "password"] as const;
export type AuthAction = (typeof authActions)[number];
export const cookieNames = ["goodhands_admin_dev", "__Host-goodhands_admin"];

export function parseSession(value: unknown): AdminSession | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  const admin = data.admin as Record<string, unknown> | undefined;
  if (
    !admin ||
    typeof admin.id !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(admin.id) ||
    typeof admin.email !== "string" ||
    admin.email.length > 254 ||
    admin.active !== true ||
    typeof data.expires_at !== "string" ||
    !Number.isFinite(Date.parse(data.expires_at)) ||
    typeof data.csrf_token !== "string" ||
    !tokenPattern.test(data.csrf_token)
  )
    return null;
  // Select documented fields; never relay unexpected credential fields.
  return {
    admin: { id: admin.id, email: admin.email, active: true },
    expires_at: data.expires_at,
    csrf_token: data.csrf_token,
  };
}

export class AuthError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryAfter?: string,
  ) {
    super(message);
  }
}
export function selectAdminCookie(raw: string, name: string) {
  const entries = raw
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
  const admin = entries.filter((part) =>
    cookieNames.includes(part.split("=")[0].trim()),
  );
  if (
    admin.length > 1 ||
    (admin.length === 1 && !admin[0].startsWith(`${name}=`))
  )
    throw new AuthError(401, "UNAUTHORIZED", "Sign in to continue.");
  if (!admin.length) return "";
  const value = admin[0].slice(name.length + 1);
  if (!tokenPattern.test(value))
    throw new AuthError(401, "UNAUTHORIZED", "Sign in to continue.");
  return `${name}=${value}`;
}

export function relayCookie(raw: string, name: string, secure: boolean) {
  const parts = raw.split(";").map((p) => p.trim());
  const pair = parts.shift()!;
  if (!pair.startsWith(`${name}=`))
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The sign-in service returned an invalid session.",
    );
  const value = pair.slice(name.length + 1);
  const attrs = new Map<string, string>();
  for (const part of parts) {
    const index = part.indexOf("=");
    const key = (index < 0 ? part : part.slice(0, index)).toLowerCase();
    if (attrs.has(key))
      throw new AuthError(502, "UPSTREAM_INVALID", "Invalid session cookie.");
    attrs.set(key, index < 0 ? "" : part.slice(index + 1));
  }
  const age = Number(attrs.get("max-age"));
  const expiry = attrs.get("expires");
  if (
    attrs.has("domain") ||
    attrs.get("path") !== "/" ||
    !attrs.has("httponly") ||
    attrs.get("samesite")?.toLowerCase() !== "lax" ||
    attrs.has("secure") !== secure ||
    !Number.isInteger(age) ||
    !attrs.has("max-age") ||
    age < 0 ||
    age > 28800 ||
    !expiry ||
    !Number.isFinite(Date.parse(expiry)) ||
    (age > 0 ? !tokenPattern.test(value) : value !== "")
  )
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The sign-in service returned an invalid session.",
    );
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}; Expires=${new Date(expiry).toUTCString()}${secure ? "; Secure" : ""}`;
}
export function passwordValid(password: string) {
  const count = Array.from(password).length;
  return (
    count >= 15 &&
    count <= 128 &&
    new TextEncoder().encode(password).length <= 512 &&
    !/[\p{Cc}\p{Cs}]/u.test(password)
  );
}
