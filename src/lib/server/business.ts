import "server-only";
import { headers } from "next/headers";
import {
  AuthError,
  selectAdminCookie,
  tokenPattern,
} from "@/lib/auth-contract";
import { BusinessError } from "@/lib/business-error";
import { parseTeacherBody } from "@/features/teachers/contract";
import { requireAdmin } from "./goodhands-client";
import { boundedBody } from "./auth-gateway";
import { serverEnv } from "./env";
export type BusinessPath =
  | "/admin/classrooms"
  | `/admin/classrooms/${string}`
  | "/admin/subjects"
  | `/admin/subjects/${string}`
  | `/attendance/teachers/${string}`
  | `/admin/sessions/${string}/end`;
export type BusinessMethod = "GET" | "POST" | "PATCH" | "DELETE";
export async function readBusinessCookie() {
  await requireAdmin();
  return selectAdminCookie(
    (await headers()).get("cookie") ?? "",
    serverEnv.adminCookieName,
  );
}
export function businessContext(request: Request) {
  if (
    request.headers.has("authorization") ||
    request.headers.has("x-admin-key")
  )
    throw new AuthError(
      400,
      "VALIDATION_ERROR",
      "Use only your admin session.",
    );
  const cookie = selectAdminCookie(
    request.headers.get("cookie") ?? "",
    serverEnv.adminCookieName,
  );
  if (!cookie) throw new AuthError(401, "UNAUTHORIZED", "Sign in to continue.");
  const csrf = request.headers.get("x-csrf-token") ?? undefined;
  if (
    request.method !== "GET" &&
    (request.headers.get("origin") !== serverEnv.adminOrigin ||
      !csrf ||
      !tokenPattern.test(csrf))
  )
    throw new AuthError(
      403,
      "CSRF_INVALID",
      "Refresh your session and try again.",
    );
  return { cookie, csrf, signal: request.signal };
}
export async function businessBody(request: Request) {
  const text = await boundedBody(request);
  if (request.method === "DELETE") {
    if (text)
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "Deletion takes no request body.",
      );
    return undefined;
  }
  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
    "application/json"
  )
    throw new AuthError(400, "VALIDATION_ERROR", "Send a JSON request.");
  return parseTeacherBody(text);
}
export async function businessCall(
  path: BusinessPath,
  options: {
    method: BusinessMethod;
    cookie: string;
    csrf?: string;
    query?: URLSearchParams;
    body?: unknown;
    status: number;
    signal?: AbortSignal;
  },
): Promise<unknown> {
  const signal = AbortSignal.any([
    AbortSignal.timeout(serverEnv.apiTimeoutMs),
    ...(options.signal ? [options.signal] : []),
  ]);
  try {
    const response = await fetch(
      `${serverEnv.apiBaseUrl}/api/v1${path}${options.query?.size ? `?${options.query}` : ""}`,
      {
        method: options.method,
        redirect: "error",
        cache: "no-store",
        signal,
        headers: {
          Accept: "application/json",
          Cookie: options.cookie,
          ...(options.method !== "GET"
            ? { Origin: serverEnv.adminOrigin, "X-CSRF-Token": options.csrf! }
            : {}),
          ...(options.body === undefined
            ? {}
            : { "Content-Type": "application/json" }),
        },
        ...(options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
      },
    );
    const data =
      response.status === 204
        ? null
        : await response.json().catch(() => {
            throw new AuthError(
              502,
              "UPSTREAM_INVALID",
              "Invalid response from the school service.",
            );
          });
    if (!response.ok) {
      const raw = data?.error?.code;
      const code =
        typeof raw === "string" && /^[A-Z_]{1,64}$/.test(raw)
          ? raw
          : "HTTP_ERROR";
      const messages: Record<string, string> = {
        CLASSROOM_NOT_FOUND:
          "Classroom not found. It may have been removed by another administrator.",
        DUPLICATE_CLASSROOM_CODE: "This classroom code is already in use.",
        CLASSROOM_IN_USE:
          "This classroom is referenced by class records. Deactivate it to preserve history.",
        SESSION_NOT_FOUND:
          "This class could not be found. Refresh its teacher records.",
        SESSION_ALREADY_ENDED:
          "This class is already closed. Refresh its teacher records.",
        TEACHER_NOT_FOUND: "Teacher not found.",
        UNAUTHORIZED: "Your session has ended. Sign in again.",
        CSRF_INVALID:
          "Your session could not be verified. Refresh and try again.",
        VALIDATION_ERROR: "Check the entered values and try again.",
      };
      const field =
        typeof data?.error?.field === "string" &&
        ["code", "name", "active", "reason", "from", "to"].includes(
          data.error.field,
        )
          ? data.error.field
          : undefined;
      throw new BusinessError(
        response.status,
        code,
        messages[code] ??
          "The school service could not complete the request. Refresh current records before retrying a change.",
        field,
      );
    }
    if (response.status !== options.status)
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "Unexpected school service response.",
      );
    return data;
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError(
      signal.aborted ? 504 : 502,
      signal.aborted ? "REQUEST_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
      "The school service could not be reached. Refresh current records before retrying a change.",
    );
  }
}
export function businessFailure(error: unknown) {
  const e =
    error instanceof AuthError
      ? error
      : new AuthError(
          502,
          "UPSTREAM_UNAVAILABLE",
          "The school service could not be reached.",
        );
  return Response.json(
    {
      error: {
        code: e.code,
        message: e.message,
        ...(e instanceof BusinessError && e.field ? { field: e.field } : {}),
      },
    },
    { status: e.status, headers: { "Cache-Control": "no-store" } },
  );
}
