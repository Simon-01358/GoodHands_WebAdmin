import { AuthError } from "@/lib/auth-contract";
import { authRequest, leaveSession } from "@/features/auth/browser-auth";
export async function attendanceRequest<T>(
  path: string,
  options: { body?: unknown; mutation?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  const session = options.mutation ? await authRequest("me") : null;
  const response = await fetch(`/admin/api/backend/v1/${path}`, {
    method: options.mutation ? "POST" : "GET",
    cache: "no-store",
    credentials: "same-origin",
    signal: options.signal ?? AbortSignal.timeout(15000),
    headers: {
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...(session ? { "X-CSRF-Token": session.csrf_token } : {}),
    },
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) leaveSession();
    throw new AuthError(
      response.status,
      data?.error?.code ?? "HTTP_ERROR",
      data?.error?.message ?? "The attendance request could not be completed.",
    );
  }
  if (data === null)
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The attendance service returned an invalid response.",
    );
  return data as T;
}
const channelName = "goodhands-attendance-updated";
export function publishAttendanceChange() {
  window.dispatchEvent(new Event(channelName));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage("refresh");
    channel.close();
  }
}
export { channelName };
