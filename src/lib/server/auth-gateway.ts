import "server-only";
import { parseTeacherBody } from "@/features/teachers/contract";
import {
  AuthError,
  authActions,
  selectAdminCookie,
  tokenPattern,
  passwordValid,
  type AuthAction,
} from "@/lib/auth-contract";
import { serverEnv } from "./env";
import { callAuth } from "./goodhands-client";

function failure(error: AuthError, setCookie?: string) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (error.retryAfter) headers.set("Retry-After", error.retryAfter);
  if (setCookie) headers.append("Set-Cookie", setCookie);
  return Response.json(
    { error: { code: error.code, message: error.message } },
    { status: error.status, headers },
  );
}
export async function boundedBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        throw new AuthError(
          413,
          "PAYLOAD_TOO_LARGE",
          "The request is too large.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const buffer = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, at);
    at += chunk.length;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new AuthError(400, "VALIDATION_ERROR", "Invalid request body.");
  }
}
export async function authGateway(request: Request, action: string) {
  try {
    if (!authActions.includes(action as AuthAction))
      throw new AuthError(404, "NOT_FOUND", "Endpoint not found.");
    const name = action as AuthAction;
    if (request.method !== (name === "me" ? "GET" : "POST"))
      return new Response(null, {
        status: 405,
        headers: {
          Allow: name === "me" ? "GET" : "POST",
          "Cache-Control": "no-store",
        },
      });
    if (new URL(request.url).search)
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "Query parameters are not supported.",
      );
    if (
      request.headers.has("x-admin-key") ||
      request.headers.has("authorization")
    )
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "Use your admin session to continue.",
      );
    const cookie = selectAdminCookie(
      request.headers.get("cookie") ?? "",
      serverEnv.adminCookieName,
    );
    const origin = request.headers.get("origin");
    if (name !== "me" && origin !== serverEnv.adminOrigin)
      throw new AuthError(
        403,
        "CSRF_INVALID",
        "Request origin could not be verified.",
      );
    if (name !== "login" && !cookie)
      throw new AuthError(401, "UNAUTHORIZED", "Sign in to continue.");
    let body: Record<string, unknown> | undefined;
    if (name !== "me") {
      const text = await boundedBody(request);
      if (name === "logout") {
        if (text && text !== "{}")
          throw new AuthError(400, "VALIDATION_ERROR", "Logout takes no body.");
      } else {
        if (
          request.headers.get("content-type")?.split(";")[0].trim() !==
          "application/json"
        )
          throw new AuthError(400, "VALIDATION_ERROR", "Send a JSON request.");
        try {
          body = parseTeacherBody(text) as Record<string, unknown>;
        } catch {
          throw new AuthError(400, "VALIDATION_ERROR", "Invalid request body.");
        }
        const fields =
          name === "login"
            ? ["email", "password"]
            : ["current_password", "new_password"];
        if (
          !body ||
          typeof body !== "object" ||
          Array.isArray(body) ||
          Object.keys(body).sort().join() !== fields.sort().join() ||
          fields.some((f) => typeof body![f] !== "string")
        )
          throw new AuthError(
            400,
            "VALIDATION_ERROR",
            "Check the entered values.",
          );
        if (
          name === "login" &&
          (!(body.email as string).trim() ||
            (body.email as string).length > 254 ||
            !(body.password as string).length ||
            new TextEncoder().encode(body.password as string).length > 512)
        )
          throw new AuthError(
            400,
            "VALIDATION_ERROR",
            "Enter your email and password.",
          );
        if (
          name === "password" &&
          (!passwordValid(body.new_password as string) ||
            new TextEncoder().encode(body.current_password as string).length >
              512)
        )
          throw new AuthError(
            400,
            "VALIDATION_ERROR",
            "Use a new password of 15–128 characters without control characters.",
          );
      }
    }
    const csrf = request.headers.get("x-csrf-token") ?? undefined;
    if (
      (name === "logout" || name === "password") &&
      (!csrf || !tokenPattern.test(csrf))
    )
      throw new AuthError(
        403,
        "CSRF_INVALID",
        "Refresh your session and try again.",
      );
    const result = await callAuth(name, {
      cookie,
      body,
      csrf,
      origin: origin ?? undefined,
      signal: request.signal,
    });
    if (!result.ok) {
      const expired =
        result.error.status === 401 && result.error.code === "UNAUTHORIZED";
      const deletion = `${serverEnv.adminCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${serverEnv.adminCookieSecure ? "; Secure" : ""}`;
      return failure(
        result.error,
        result.setCookie ?? (expired ? deletion : undefined),
      );
    }
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (result.setCookie) headers.append("Set-Cookie", result.setCookie);
    return result.session
      ? Response.json(result.session, { headers })
      : new Response(null, { status: 204, headers });
  } catch (error) {
    return failure(
      error instanceof AuthError
        ? error
        : new AuthError(
            502,
            "UPSTREAM_UNAVAILABLE",
            "The school service could not be reached.",
          ),
    );
  }
}
