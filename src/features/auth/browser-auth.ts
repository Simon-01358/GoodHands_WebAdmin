import { AuthError, parseSession } from "@/lib/auth-contract";
export function leaveSession(reason = "expired") {
  window.location.replace(`/admin/login?reason=${reason}`);
}
export async function authRequest(
  action: "login" | "me" | "logout" | "password",
  body?: unknown,
  csrf?: string,
) {
  const response = await fetch(`/admin/api/backend/v1/auth/${action}`, {
    method: action === "me" ? "GET" : "POST",
    cache: "no-store",
    credentials: "same-origin",
    signal: AbortSignal.timeout(15000),
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const code = data?.error?.code ?? "HTTP_ERROR";
    if (
      response.status === 401 &&
      code !== "INVALID_CREDENTIALS" &&
      action !== "login"
    )
      leaveSession();
    throw new AuthError(
      response.status,
      code,
      action === "password" && code === "INVALID_CREDENTIALS"
        ? "Current password is incorrect."
        : (data?.error?.message ?? "The request could not be completed."),
      response.headers.get("retry-after") ?? undefined,
    );
  }
  if (response.status === 204) return null;
  const session = parseSession(await response.json());
  if (!session)
    throw new Error("The sign-in service returned an invalid response.");
  return session;
}
export function authMessage(error: unknown) {
  if (error instanceof AuthError)
    return error.code === "RATE_LIMITED"
      ? `${error.message}${error.retryAfter ? ` Try again in ${error.retryAfter} seconds.` : ""}`
      : error.message;
  return "The school service could not be reached. Check your connection and try again.";
}
