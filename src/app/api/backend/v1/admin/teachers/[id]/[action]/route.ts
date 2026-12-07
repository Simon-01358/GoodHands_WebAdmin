import { teacherGateway } from "@/lib/server/teachers";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function handle(
  request: Request,
  context: { params: Promise<{ id: string; action: string }> },
) {
  const { id, action } = await context.params;
  if (!["login-status", "invitations"].includes(action))
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Endpoint not found." } },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  return teacherGateway(
    request,
    action === "login-status" ? "status" : "invite",
    id,
  );
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
