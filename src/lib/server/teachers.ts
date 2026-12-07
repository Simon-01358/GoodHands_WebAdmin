import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  AuthError,
  selectAdminCookie,
  tokenPattern,
} from "@/lib/auth-contract";
import {
  TeacherError,
  parseTeacherBody,
  teacherQuery,
  uuidPattern,
  validateActivity,
  validateCreate,
  validateInvitation,
  parseTeacher,
  parseLoginStatus,
  parseInvitation,
} from "@/features/teachers/contract";
import { serverEnv } from "./env";
import { requireAdmin } from "./goodhands-client";
import { boundedBody } from "./auth-gateway";
export type TeacherOperation =
  "list" | "get" | "create" | "activity" | "status" | "invite";
function operationPath(operation: TeacherOperation, id?: string) {
  if (operation === "list" || operation === "create") return "/teachers";
  if (!id || !uuidPattern.test(id))
    throw new TeacherError(404, "TEACHER_NOT_FOUND", "Teacher not found.");
  return operation === "get" || operation === "activity"
    ? `/teachers/${id}`
    : `/admin/teachers/${id}/${operation === "status" ? "login-status" : "invitations"}`;
}
const methods: Record<TeacherOperation, string> = {
  list: "GET",
  get: "GET",
  create: "POST",
  activity: "PATCH",
  status: "GET",
  invite: "POST",
};
export async function teacherCall(
  operation: TeacherOperation,
  options: {
    id?: string;
    query?: URLSearchParams;
    body?: unknown;
    cookie: string;
    csrf?: string;
    origin?: string;
    signal?: AbortSignal;
  },
) {
  const path = operationPath(operation, options.id);
  const signal = AbortSignal.any([
    AbortSignal.timeout(serverEnv.apiTimeoutMs),
    ...(options.signal ? [options.signal] : []),
  ]);
  try {
    const response = await fetch(
      `${serverEnv.apiBaseUrl}/api/v1${path}${options.query ? `?${options.query}` : ""}`,
      {
        method: methods[operation],
        cache: "no-store",
        redirect: "error",
        signal,
        headers: {
          Accept: "application/json",
          Cookie: options.cookie,
          ...(options.body !== undefined
            ? { "Content-Type": "application/json" }
            : {}),
          ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}),
          ...(options.origin ? { Origin: options.origin } : {}),
        },
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
      },
    );
    const data = await response.json().catch(() => {
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "Invalid response from the school service.",
      );
    });
    if (!response.ok) {
      const code =
        typeof data?.error?.code === "string" &&
        /^[A-Z_]{1,64}$/.test(data.error.code)
          ? data.error.code
          : "HTTP_ERROR";
      const messages: Record<string, string> = {
        DUPLICATE_EMPLOYEE_CODE: "This employee code is already registered.",
        EMAIL_IN_USE: "This contact email is already in use.",
        TEACHER_NOT_FOUND: "Teacher not found.",
        TEACHER_INACTIVE: "Activate the teacher before issuing an invitation.",
        TEACHER_LOGIN_CONFIGURED:
          "This teacher already has login credentials. Contact the operator for account recovery.",
        LOGIN_EMAIL_IN_USE:
          "This login email is reserved by another teacher or invitation.",
        UNAUTHORIZED: "Your session has ended. Sign in again.",
        CSRF_INVALID:
          "Your session could not be verified. Refresh and try again.",
        VALIDATION_ERROR: "Check the entered values and try again.",
      };
      const field =
        typeof data?.error?.field === "string" &&
        [
          "employee_code",
          "first_name",
          "last_name",
          "date_of_birth",
          "email",
          "phone",
          "login_email",
          "active",
        ].includes(data.error.field)
          ? data.error.field
          : undefined;
      throw new TeacherError(
        response.status,
        code,
        messages[code] ?? "The school service could not complete the request.",
        field,
      );
    }
    if (
      response.status !==
      (operation === "create" || operation === "invite" ? 201 : 200)
    )
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "Unexpected school service response.",
      );
    if (operation === "list") {
      if (!Array.isArray(data))
        throw new AuthError(502, "UPSTREAM_INVALID", "Invalid teacher list.");
      return data.map(parseTeacher);
    }
    if (operation === "status") return parseLoginStatus(data);
    if (operation === "invite") return parseInvitation(data);
    return parseTeacher(data);
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError(
      signal.aborted ? 504 : 502,
      signal.aborted ? "REQUEST_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
      "The school service could not be reached. Refresh the current state before retrying a change.",
    );
  }
}
export async function readTeachers(
  operation: "list" | "get",
  options: { id?: string; query?: URLSearchParams } = {},
) {
  await requireAdmin();
  const cookie = selectAdminCookie(
    (await headers()).get("cookie") ?? "",
    serverEnv.adminCookieName,
  );
  try {
    return await teacherCall(operation, { ...options, cookie });
  } catch (error) {
    if (error instanceof AuthError && error.status === 401)
      redirect("/login?reason=expired");
    throw error;
  }
}
export async function teacherGateway(
  request: Request,
  operation: TeacherOperation,
  id?: string,
) {
  try {
    operationPath(operation, id);
    if (request.method !== methods[operation])
      return new Response(null, {
        status: 405,
        headers: { Allow: methods[operation], "Cache-Control": "no-store" },
      });
    const params = new URL(request.url).searchParams;
    if (operation === "list") teacherQuery(params);
    else if (params.size)
      throw new TeacherError(
        400,
        "VALIDATION_ERROR",
        "This operation takes no query parameters.",
      );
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
    if (!cookie)
      throw new AuthError(401, "UNAUTHORIZED", "Sign in to continue.");
    const mutation = request.method !== "GET";
    const csrf = request.headers.get("x-csrf-token") ?? undefined;
    if (
      mutation &&
      (request.headers.get("origin") !== serverEnv.adminOrigin ||
        !csrf ||
        !tokenPattern.test(csrf))
    )
      throw new AuthError(
        403,
        "CSRF_INVALID",
        "Refresh your session and try again.",
      );
    let body: unknown;
    if (mutation) {
      if (
        request.headers.get("content-type")?.split(";")[0].trim() !==
        "application/json"
      )
        throw new TeacherError(400, "VALIDATION_ERROR", "Send a JSON request.");
      let parsed: unknown;
      try {
        parsed = parseTeacherBody(await boundedBody(request));
      } catch (error) {
        if (error instanceof AuthError) throw error;
        throw new TeacherError(
          400,
          "VALIDATION_ERROR",
          "Invalid JSON request.",
        );
      }
      body =
        operation === "create"
          ? validateCreate(parsed)
          : operation === "activity"
            ? validateActivity(parsed)
            : validateInvitation(parsed);
    }
    const result = await teacherCall(operation, {
      id,
      query: operation === "list" ? params : undefined,
      body,
      cookie,
      csrf,
      origin: mutation ? serverEnv.adminOrigin : undefined,
      signal: request.signal,
    });
    return Response.json(result, {
      status: operation === "create" || operation === "invite" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const e =
      error instanceof AuthError
        ? error
        : new AuthError(
            502,
            "UPSTREAM_UNAVAILABLE",
            "The school service could not complete the request.",
          );
    return Response.json(
      {
        error: {
          code: e.code,
          message: e.message,
          ...(e instanceof TeacherError && e.field ? { field: e.field } : {}),
        },
      },
      { status: e.status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
