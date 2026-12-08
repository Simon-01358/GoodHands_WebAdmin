// Non-mutating availability/authorization probe. Never sends credentials.
const input = process.env.GOODHANDS_API_BASE_URL ?? "http://127.0.0.1:8080";
let base;
try {
  base = new URL(input);
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  )
    throw Error();
} catch {
  throw Error(
    "GOODHANDS_API_BASE_URL must be an HTTP(S) origin without credentials or paths.",
  );
}
const probes = [
  ["/ready", 200],
  ["/api/v1/auth/me", 401],
  ["/api/v1/attendance/daily", 401],
  ["/api/v1/admin/classrooms", 401],
  ["/api/v1/teacher/auth/me", 401],
];
let failed = false;
for (const [path, status] of probes) {
  try {
    const response = await fetch(new URL(path, base), {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    const body = await response.json();
    const valid =
      response.status === status &&
      (status === 200
        ? body?.status === "ready"
        : body?.error?.code === "UNAUTHORIZED");
    console.log(`${valid ? "PASS" : "FAIL"} GET ${path}: ${response.status}`);
    if (!valid) failed = true;
  } catch {
    failed = true;
    console.log(`FAIL GET ${path}: unavailable or invalid response`);
  }
}
if (failed) process.exitCode = 1;
