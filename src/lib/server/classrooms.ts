import "server-only";
import { redirect } from "next/navigation";
import { AuthError } from "@/lib/auth-contract";
import { uuidPattern } from "@/features/teachers/contract";
import {
  classroomBody,
  classroomQuery,
  parseClassroom,
} from "@/features/classrooms/contract";
import { parseList } from "@/features/attendance/contract";
import {
  businessCall,
  businessContext,
  businessBody,
  businessFailure,
  readBusinessCookie,
  type BusinessPath,
} from "./business";
function classroomPath(id?: string): BusinessPath {
  if (id && !uuidPattern.test(id))
    throw new AuthError(404, "CLASSROOM_NOT_FOUND", "Classroom not found.");
  return id ? `/admin/classrooms/${id}` : "/admin/classrooms";
}
export async function readClassrooms(query: URLSearchParams) {
  classroomQuery(query);
  const cookie = await readBusinessCookie();
  try {
    return parseList(
      await businessCall("/admin/classrooms", {
        cookie,
        method: "GET",
        query,
        status: 200,
      }),
      parseClassroom,
    );
  } catch (e) {
    if (e instanceof AuthError && e.status === 401)
      redirect("/login?reason=expired");
    throw e;
  }
}
export async function readClassroom(id: string) {
  const path = classroomPath(id);
  const cookie = await readBusinessCookie();
  try {
    return parseClassroom(
      await businessCall(path, { cookie, method: "GET", status: 200 }),
    );
  } catch (e) {
    if (e instanceof AuthError && e.status === 401)
      redirect("/login?reason=expired");
    throw e;
  }
}
export async function classroomGateway(request: Request, id?: string) {
  try {
    const path = classroomPath(id);
    const allowed = id ? ["GET", "PATCH", "DELETE"] : ["GET", "POST"];
    if (!allowed.includes(request.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: allowed.join(", "), "Cache-Control": "no-store" },
      });
    const context = businessContext(request);
    const query = new URL(request.url).searchParams;
    if (!id && request.method === "GET") classroomQuery(query);
    else if (query.size)
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "This classroom operation takes no query parameters.",
      );
    let body: unknown;
    if (request.method !== "GET") {
      const value = await businessBody(request);
      if (request.method !== "DELETE")
        body = classroomBody(value, request.method === "PATCH");
    }
    const status =
      request.method === "POST" ? 201 : request.method === "DELETE" ? 204 : 200;
    const data = await businessCall(path, {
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
        ? parseList(data, parseClassroom)
        : parseClassroom(data),
      { status, headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return businessFailure(e);
  }
}
