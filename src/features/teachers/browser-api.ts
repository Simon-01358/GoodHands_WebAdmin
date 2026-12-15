import { AuthError } from "@/lib/auth-contract";
import { authRequest, leaveSession } from "@/features/auth/browser-auth";
import { TeacherError } from "./contract";
export async function teacherRequest<T>(
  path: string,
  options: {
    method?: "POST" | "PATCH";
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
      ...(options.method
        ? {
            "Content-Type": "application/json",
            "X-CSRF-Token": session!.csrf_token,
          }
        : {}),
    },
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) leaveSession();
    throw new TeacherError(
      response.status,
      data?.error?.code ?? "HTTP_ERROR",
      data?.error?.message ?? "The request could not be completed.",
      data?.error?.field,
    );
  }
  if (data === null)
    throw new AuthError(
      502,
      "UPSTREAM_INVALID",
      "The school service returned an invalid response.",
    );
  return data as T;
}
