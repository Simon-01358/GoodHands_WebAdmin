import { attendanceGateway } from "@/lib/server/attendance";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function handle(
  request: Request,
  context: { params: Promise<{ id: string; decision: string }> },
) {
  const { id, decision } = await context.params;
  if (decision !== "confirm" && decision !== "reject")
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Endpoint not found." } },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  return attendanceGateway(request, decision, id);
}
export { handle as POST, handle as GET, handle as PATCH, handle as DELETE };
