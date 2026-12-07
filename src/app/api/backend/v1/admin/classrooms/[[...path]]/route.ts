import { classroomGateway } from "@/lib/server/classrooms";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function handle(
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
) {
  const path = (await context.params).path ?? [];
  if (path.length > 1)
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Endpoint not found." } },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  return classroomGateway(request, path[0]);
}
export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as DELETE,
  handle as PUT,
};
