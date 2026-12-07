import { closeClassGateway } from "@/lib/server/recovery";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function handle(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return closeClassGateway(request, (await context.params).id);
}
export { handle as POST, handle as GET, handle as PATCH, handle as DELETE };
