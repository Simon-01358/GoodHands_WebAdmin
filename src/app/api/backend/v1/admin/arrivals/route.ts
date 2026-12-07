import { attendanceGateway } from "@/lib/server/attendance";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const handle = (request: Request) => attendanceGateway(request, "arrivals");
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
