import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { serverEnv } from "./env";
import {
  AuthError,
  parseSession,
  selectAdminCookie,
  relayCookie,
  type AuthAction,
  type AdminSession,
} from "@/lib/auth-contract";
export type { AdminSession } from "@/lib/auth-contract";

export async function callAuth(
  action: AuthAction,
  options: {
    cookie?: string;
    body?: unknown;
    origin?: string;
    csrf?: string;
    signal?: AbortSignal;
  } = {},
) {
  const signal = AbortSignal.any([
    AbortSignal.timeout(serverEnv.apiTimeoutMs),
    ...(options.signal ? [options.signal] : []),
  ]);
  try {
    const response = await fetch(
      `${serverEnv.apiBaseUrl}/api/v1/auth/${action}`,
      {
        method: action === "me" ? "GET" : "POST",
        redirect: "error",
        cache: "no-store",
        signal,
        headers: {
          Accept: "application/json",
          ...(options.body !== undefined
            ? { "Content-Type": "application/json" }
            : {}),
          ...(options.cookie ? { Cookie: options.cookie } : {}),
          ...(options.origin ? { Origin: options.origin } : {}),
          ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}),
        },
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
      },
    );
    let payload: unknown;
    if (response.status !== 204) {
      try {
        payload = await response.json();
      } catch {
        throw new AuthError(
          502,
          "UPSTREAM_INVALID",
          "The school service returned an invalid response.",
        );
      }
    }
    let setCookie: string | undefined;
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 1)
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "The school service returned invalid cookies.",
      );
    if (cookies.length)
      setCookie = relayCookie(
        cookies[0],
        serverEnv.adminCookieName,
        serverEnv.adminCookieSecure,
      );
    if (!response.ok) {
      const receivedCode = (payload as { error?: { code?: string } })?.error
        ?.code;
      const code =
        typeof receivedCode === "string" && /^[A-Z_]{1,64}$/.test(receivedCode)
          ? receivedCode
          : "HTTP_ERROR";
      const messages: Record<string, string> = {
        INVALID_CREDENTIALS: "Email or password is incorrect.",
        UNAUTHORIZED: "Your session has ended. Sign in again.",
        CSRF_INVALID:
          "Your session could not be verified. Refresh and try again.",
        VALIDATION_ERROR: "Check the entered values and try again.",
        RATE_LIMITED: "Too many attempts. Please wait before trying again.",
        PAYLOAD_TOO_LARGE: "The request is too large.",
      };
      const retry = response.headers.get("retry-after") ?? undefined;
      return {
        ok: false as const,
        error: new AuthError(
          response.status,
          code,
          messages[code] ??
            "The school service could not complete the request.",
          retry && /^\d+$/.test(retry) ? retry : undefined,
        ),
        setCookie,
      };
    }
    if (action === "login" || action === "me") {
      const session = parseSession(payload);
      if (
        response.status !== 200 ||
        !session ||
        (action === "login" && !setCookie)
      )
        throw new AuthError(
          502,
          "UPSTREAM_INVALID",
          "The school service returned an invalid session.",
        );
      return { ok: true as const, session, setCookie };
    }
    if (response.status !== 204 || !setCookie)
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "The school service returned an invalid response.",
      );
    return { ok: true as const, session: undefined, setCookie };
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError(
      signal.aborted ? 504 : 502,
      signal.aborted ? "REQUEST_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
      "The school service could not be reached. Try again.",
    );
  }
}

export async function currentAdmin(): Promise<AdminSession | null> {
  let cookie: string;
  try {
    cookie = selectAdminCookie(
      (await headers()).get("cookie") ?? "",
      serverEnv.adminCookieName,
    );
  } catch {
    return null;
  }
  if (!cookie) return null;
  const result = await callAuth("me", { cookie });
  if (!result.ok) {
    if (result.error.status === 401) return null;
    throw result.error;
  }
  return result.session ?? null;
}
export async function requireAdmin() {
  const session = await currentAdmin();
  if (!session) redirect("/login?reason=expired");
  return session;
}
