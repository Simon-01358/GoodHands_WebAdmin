import "server-only";
import { redirect } from "next/navigation";
import { AuthError } from "@/lib/auth-contract";
import { uuidPattern } from "@/features/teachers/contract";
import {
  parseDaily,
  parseList,
  rejectionBody,
} from "@/features/attendance/contract";
import { historyQuery, parseSession } from "@/features/recovery/contract";
import {
  businessCall,
  businessContext,
  businessBody,
  businessFailure,
  readBusinessCookie,
  type BusinessPath,
} from "./business";
function historyPath(id: string): BusinessPath {
  if (!uuidPattern.test(id))
    throw new AuthError(404, "TEACHER_NOT_FOUND", "Teacher not found.");
  return `/attendance/teachers/${id}`;
}
export async function readHistory(id: string, query: URLSearchParams) {
  const path = historyPath(id);
  historyQuery(query);
  const cookie = await readBusinessCookie();
  try {
    return parseList(
      await businessCall(path, { cookie, method: "GET", query, status: 200 }),
      parseDaily,
    );
  } catch (e) {
    if (e instanceof AuthError && e.status === 401)
      redirect("/login?reason=expired");
    throw e;
  }
}
export async function historyGateway(request: Request, id: string) {
  try {
    const path = historyPath(id);
    if (request.method !== "GET")
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET", "Cache-Control": "no-store" },
      });
    const context = businessContext(request),
      query = new URL(request.url).searchParams;
    historyQuery(query);
    const data = await businessCall(path, {
      ...context,
      method: "GET",
      query,
      status: 200,
    });
    return Response.json(parseList(data, parseDaily), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return businessFailure(e);
  }
}
export async function closeClassGateway(request: Request, id: string) {
  try {
    if (!uuidPattern.test(id))
      throw new AuthError(404, "SESSION_NOT_FOUND", "Class not found.");
    if (request.method !== "POST")
      return new Response(null, {
        status: 405,
        headers: { Allow: "POST", "Cache-Control": "no-store" },
      });
    const context = businessContext(request);
    if (new URL(request.url).search)
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "Class closure takes no query parameters.",
      );
    const body = rejectionBody(await businessBody(request));
    const session = parseSession(
      await businessCall(`/admin/sessions/${id}/end`, {
        ...context,
        method: "POST",
        body,
        status: 200,
      }),
    );
    if (session.id !== id || !session.ended_at)
      throw new AuthError(
        502,
        "UPSTREAM_INVALID",
        "The school service returned an invalid closure record. Refresh the teacher's records.",
      );
    return Response.json(session, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return businessFailure(e);
  }
}
