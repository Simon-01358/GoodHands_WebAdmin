import "server-only";
import { readServerEnv } from "@/lib/server/config";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const config = readServerEnv(process.env);
    const response = await fetch(`${config.apiBaseUrl}/ready`, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(Math.min(config.apiTimeoutMs, 3000)),
      headers: { Accept: "application/json" },
    });
    const body: unknown = await response.json();
    if (
      !response.ok ||
      !body ||
      typeof body !== "object" ||
      !("status" in body) ||
      body.status !== "ready"
    )
      throw new Error("unavailable");
    return Response.json(
      { status: "ready" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { status: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
