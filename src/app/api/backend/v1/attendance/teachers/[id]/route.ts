import { historyGateway } from "@/lib/server/recovery";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function handle(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return historyGateway(request, (await context.params).id);
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
