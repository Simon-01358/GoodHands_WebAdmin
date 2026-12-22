import "server-only";
import { AuthError } from "@/lib/auth-contract";
import { uuidPattern } from "@/features/teachers/contract";
import { historyQuery } from "@/features/recovery/contract";
import { parseClassReport } from "@/features/reports/class-report";
import { businessCall, businessContext, businessFailure } from "./business";

export async function classReportGateway(request: Request, id: string) {
  try {
    if (request.method !== "GET")
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET", "Cache-Control": "no-store" },
      });
    if (!uuidPattern.test(id))
      throw new AuthError(404, "TEACHER_NOT_FOUND", "Teacher not found.");
    const context = businessContext(request);
    const params = new URL(request.url).searchParams;
    for (const key of params.keys())
      if (key !== "from" && key !== "to")
        throw new AuthError(
          400,
          "VALIDATION_ERROR",
          "Choose a start and end date only.",
        );
    const { from, to } = historyQuery(params);
    const data = await businessCall(`/attendance/teachers/${id}/classes`, {
      ...context,
      method: "GET",
      query: params,
      status: 200,
    });
    return Response.json(parseClassReport(data, id, from, to), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return businessFailure(error);
  }
}
