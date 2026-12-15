import { BusinessError } from "./business-error";
import { authRequest, leaveSession } from "@/features/auth/browser-auth";
export async function browserBusiness<T>(
  path: string,
  options: {
    method?: "POST" | "PATCH" | "DELETE";
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const session = options.method ? await authRequest("me") : null;
  const response = await fetch(`/admin/api/backend/v1/${path}`, {
    method: options.method ?? "GET",
    cache: "no-store",
    credentials: "same-origin",
    signal: options.signal ?? AbortSignal.timeout(15000),
    headers: {
      ...(session ? { "X-CSRF-Token": session.csrf_token } : {}),
      ...(options.body === undefined
        ? {}
        : { "Content-Type": "application/json" }),
    },
    ...(options.body === undefined
      ? {}
      : { body: JSON.stringify(options.body) }),
  });
  const data =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) leaveSession();
    throw new BusinessError(
      response.status,
      data?.error?.code ?? "HTTP_ERROR",
      data?.error?.message ?? "The request could not be completed.",
      data?.error?.field,
    );
  }
  if (response.status !== 204 && data === null)
    throw new BusinessError(
      502,
      "UPSTREAM_INVALID",
      "Invalid response from the school service.",
    );
  return data as T;
}
