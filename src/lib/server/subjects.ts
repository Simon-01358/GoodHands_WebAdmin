import "server-only";
import { redirect } from "next/navigation";
import { AuthError } from "@/lib/auth-contract";
import { uuidPattern } from "@/features/teachers/contract";
import {
  subjectBody,
  subjectQuery,
  parseSubject,
} from "@/features/subjects/contract";
import { parseList } from "@/features/attendance/contract";
import {
  businessCall,
  businessContext,
  businessBody,
  businessFailure,
  readBusinessCookie,
  type BusinessPath,
} from "./business";
function path(id?: string): BusinessPath {
  if (id && !uuidPattern.test(id))
    throw new AuthError(404, "SUBJECT_NOT_FOUND", "Subject not found.");
  return id ? `/admin/subjects/${id}` : "/admin/subjects";
}
export async function readSubjects(q: URLSearchParams) {
  subjectQuery(q);
  const cookie = await readBusinessCookie();
  try {
    return parseList(
      await businessCall("/admin/subjects", {
        cookie,
        method: "GET",
        query: q,
        status: 200,
      }),
      parseSubject,
    );
  } catch (e) {
    if (e instanceof AuthError && e.status === 401)
      redirect("/login?reason=expired");
    throw e;
  }
}
export async function subjectGateway(request: Request, id?: string) {
  try {
    const target = path(id);
    const allowed = id ? ["GET", "PATCH", "DELETE"] : ["GET", "POST"];
    if (!allowed.includes(request.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: allowed.join(", "), "Cache-Control": "no-store" },
      });
    const context = businessContext(request);
    const query = new URL(request.url).searchParams;
    if (!id && request.method === "GET") subjectQuery(query);
    else if (query.size)
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "This subject operation takes no query parameters.",
      );
    let body: unknown;
    if (request.method !== "GET") {
      const value = await businessBody(request);
      if (request.method !== "DELETE")
        body = subjectBody(value, request.method === "PATCH");
    }
    const status =
      request.method === "POST" ? 201 : request.method === "DELETE" ? 204 : 200;
    const data = await businessCall(target, {
      ...context,
      method: request.method as "GET" | "POST" | "PATCH" | "DELETE",
      query: !id && request.method === "GET" ? query : undefined,
      body,
      status,
    });
    if (status === 204)
      return new Response(null, {
        status,
        headers: { "Cache-Control": "no-store" },
      });
    return Response.json(
      !id && request.method === "GET"
        ? parseList(data, parseSubject)
        : parseSubject(data),
      { status, headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return businessFailure(e);
  }
}
