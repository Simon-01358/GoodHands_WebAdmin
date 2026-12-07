import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  AuthError,
  selectAdminCookie,
  tokenPattern,
} from "@/lib/auth-contract";
import {
  parseArrival,
  parseDaily,
  parseList,
  attendanceQuery,
  rejectionBody,
  enrichArrivals,
  type Arrival,
  type DailyAttendance,
} from "@/features/attendance/contract";
import {
  parseTeacherBody,
  uuidPattern,
  type Teacher,
} from "@/features/teachers/contract";
import { teacherCall } from "./teachers";
import { requireAdmin } from "./goodhands-client";
import { boundedBody } from "./auth-gateway";
import { serverEnv } from "./env";
type Operation = "daily" | "arrivals" | "confirm" | "reject";
const isRead = (operation: Operation) =>
  operation === "daily" || operation === "arrivals";
function path(operation: Operation, id?: string) {
  if (operation === "daily") return "/attendance/daily";
  if (operation === "arrivals") return "/admin/arrivals";
  if (!id || !uuidPattern.test(id))
    throw new AuthError(404, "ARRIVAL_NOT_FOUND", "Arrival not found.");
  return `/admin/arrivals/${id}/${operation}`;
}
export async function attendanceCall(
  operation: Operation,
  options: {
    cookie: string;
    query?: URLSearchParams;
    id?: string;
    body?: unknown;
    csrf?: string;
    signal?: AbortSignal;
  },
) {
  const target = path(operation, options.id);
  const signal = AbortSignal.any([
    AbortSignal.timeout(serverEnv.apiTimeoutMs),
    ...(options.signal ? [options.signal] : []),
  ]);
  try {
    const response = await fetch(
      `${serverEnv.apiBaseUrl}/api/v1${target}${options.query?.size ? `?${options.query}` : ""}`,
      {
        method: isRead(operation) ? "GET" : "POST",
        cache: "no-store",
        redirect: "error",
        signal,
        headers: {
          Accept: "application/json",
          Cookie: options.cookie,
          ...(!isRead(operation)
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
    const payload = await response.json().catch(() => {
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "The attendance service returned an invalid response.",
      );
    });
    if (!response.ok) {
      const raw = payload?.error?.code;
      const code =
        typeof raw === "string" && /^[A-Z_]{1,64}$/.test(raw)
          ? raw
          : "HTTP_ERROR";
      const messages: Record<string, string> = {
        UNAUTHORIZED: "Your session has ended. Sign in again.",
        CSRF_INVALID:
          "Your session could not be verified. Refresh and try again.",
        VALIDATION_ERROR: "Check the attendance filters or rejection reason.",
        ARRIVAL_NOT_FOUND:
          "This arrival could not be found. Refresh the queue.",
        ARRIVAL_ALREADY_CONFIRMED:
          "This arrival is already confirmed. Another administrator may have acted.",
        ARRIVAL_NOT_PENDING:
          "This arrival is no longer pending. Refresh to see its current status.",
      };
      throw new AuthError(
        response.status,
        code,
        messages[code] ??
          "The school service could not complete the attendance request. Refresh the current state before retrying.",
      );
    }
    if (response.status !== 200)
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "Unexpected attendance response.",
      );
    return operation === "daily"
      ? parseList(payload, parseDaily)
      : operation === "arrivals"
        ? parseList(payload, parseArrival)
        : parseArrival(payload);
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError(
      signal.aborted ? 504 : 502,
      signal.aborted ? "REQUEST_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
      "The school service could not be reached. Refresh the queue before retrying a decision.",
    );
  }
}
async function authorizedCookie() {
  await requireAdmin();
  return selectAdminCookie(
    (await headers()).get("cookie") ?? "",
    serverEnv.adminCookieName,
  );
}
export async function readDaily(query: URLSearchParams) {
  attendanceQuery(query);
  const cookie = await authorizedCookie();
  try {
    return (await attendanceCall("daily", {
      cookie,
      query,
    })) as DailyAttendance[];
  } catch (error) {
    if (error instanceof AuthError && error.status === 401)
      redirect("/login?reason=expired");
    throw error;
  }
}
export async function readArrivals(query: URLSearchParams) {
  attendanceQuery(query, true);
  const cookie = await authorizedCookie();
  try {
    const arrivals = (await attendanceCall("arrivals", {
      cookie,
      query,
    })) as Arrival[];
    return await enrichArrivals(arrivals, async (id) => {
      const teacher = (await teacherCall("get", { cookie, id })) as Teacher;
      return {
        id: teacher.id,
        employee_code: teacher.employee_code,
        full_name: teacher.full_name,
      };
    });
  } catch (error) {
    if (error instanceof AuthError && error.status === 401)
      redirect("/login?reason=expired");
    throw error;
  }
}
export async function attendanceGateway(
  request: Request,
  operation: Operation,
  id?: string,
) {
  try {
    path(operation, id);
    const method = isRead(operation) ? "GET" : "POST";
    if (request.method !== method)
      return new Response(null, {
        status: 405,
        headers: { Allow: method, "Cache-Control": "no-store" },
      });
    const query = new URL(request.url).searchParams;
    if (isRead(operation)) attendanceQuery(query, operation === "arrivals");
    else if (query.size)
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "Decisions do not accept query parameters.",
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
    const csrf = request.headers.get("x-csrf-token") ?? undefined;
    let body: unknown;
    if (!isRead(operation)) {
      if (
        request.headers.get("origin") !== serverEnv.adminOrigin ||
        !csrf ||
        !tokenPattern.test(csrf)
      )
        throw new AuthError(
          403,
          "CSRF_INVALID",
          "Refresh your session and try again.",
        );
      const text = await boundedBody(request);
      if (operation === "confirm") {
        if (text)
          throw new AuthError(
            400,
            "VALIDATION_ERROR",
            "Confirmation takes no request body.",
          );
      } else {
        if (
          request.headers.get("content-type")?.split(";")[0].trim() !==
          "application/json"
        )
          throw new AuthError(
            400,
            "VALIDATION_ERROR",
            "Send a JSON rejection reason.",
          );
        body = rejectionBody(parseTeacherBody(text));
      }
    }
    const result = await attendanceCall(operation, {
      cookie,
      query: isRead(operation) ? query : undefined,
      id,
      body,
      csrf,
      signal: request.signal,
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const e =
      error instanceof AuthError
        ? error
        : new AuthError(
            502,
            "UPSTREAM_UNAVAILABLE",
            "The attendance service could not be reached.",
          );
    return Response.json(
      { error: { code: e.code, message: e.message } },
      { status: e.status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
