import { subjectGateway } from "@/lib/server/subjects";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function handle(r: Request, c: { params: Promise<{ path?: string[] }> }) {
  const p = (await c.params).path ?? [];
  if (p.length > 1)
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Endpoint not found." } },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  return subjectGateway(r, p[0]);
}
export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as DELETE,
  handle as PUT,
};
