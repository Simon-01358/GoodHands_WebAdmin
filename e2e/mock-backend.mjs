// Synthetic contract server, used only by Playwright. No database credentials.
import { createServer } from "node:http";
import { randomBytes, createHmac, randomUUID } from "node:crypto";
const sessions = new Map();
let teachers = [];
const loginStates = new Map();
const links = new Map();
let failInvitation = false;
let arrivals = [];
let competeNext = false,
  failAfterDecision = false,
  failQueueRead = false;
let decisionAttempts = 0;
function localDate() {
  const p = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Vientiane",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"]
    .map((t) => p.find((v) => v.type === t).value)
    .join("-");
}
function seedAttendance() {
  for (let i = 13; i <= 70; i++)
    teachers.push({
      id: `22222222-2222-4222-8222-${String(i).padStart(12, "0")}`,
      employee_code: `T-${String(i).padStart(3, "0")}`,
      first_name: `Teacher ${i}`,
      last_name: null,
      full_name: `Teacher ${i}`,
      active: true,
      created_at: "2026-12-01T01:00:00Z",
      updated_at: "2026-12-01T01:00:00Z",
    });
  arrivals = [
    [1, 1, "pending"],
    [2, 2, "confirmed"],
    [3, 3, "rejected"],
    [4, 61, "pending"],
    [5, 12, "pending"],
    [6, 6, "confirmed"],
  ].map(([id, number, status]) => ({
    id: `33333333-3333-4333-8333-${String(id).padStart(12, "0")}`,
    teacher_id: teachers.find(
      (t) => t.employee_code === `T-${String(number).padStart(3, "0")}`,
    ).id,
    attendance_date: localDate(),
    arrived_at: `${localDate()}T01:00:00Z`,
    status,
    ...(status === "confirmed"
      ? {
          confirmed_by: "admin:fixture",
          confirmed_at: `${localDate()}T01:01:00Z`,
        }
      : {}),
    ...(status === "rejected"
      ? {
          rejected_by: "admin:fixture",
          rejected_at: `${localDate()}T01:02:00Z`,
          reject_reason: "Please verify at the office",
        }
      : {}),
  }));
}
function dailyRows(date) {
  return teachers
    .filter((t) => t.active)
    .sort((a, b) => a.employee_code.localeCompare(b.employee_code))
    .map((t) => {
      const a = arrivals.find(
        (a) => a.teacher_id === t.id && a.attendance_date === date,
      );
      const completed =
        a?.status === "confirmed" && t.employee_code === "T-002";
      const open = a?.status === "confirmed" && t.employee_code === "T-006";
      return {
        attendance_date: date,
        teacher_id: t.id,
        employee_code: t.employee_code,
        full_name: t.full_name,
        arrival_status: a?.status ?? null,
        arrived_at: a?.arrived_at ?? null,
        confirmed_by: a?.confirmed_by ?? null,
        confirmed_at: a?.confirmed_at ?? null,
        left_school_at: null,
        first_session_started_at: completed
          ? `${date}T02:00:00Z`
          : open
            ? new Date(Date.now() - 9 * 3600000).toISOString()
            : null,
        last_session_ended_at: completed ? `${date}T03:30:00Z` : null,
        sessions_count: completed ? 2 : open ? 1 : 0,
        total_room_minutes: completed ? 90 : 0,
        open_session_id: open ? "44444444-4444-4444-8444-000000000001" : null,
        stale_open: !!open,
      };
    });
}

function resetTeachers() {
  teachers = Array.from({ length: 12 }, (_, i) => ({
    id: `22222222-2222-4222-8222-${String(i + 1).padStart(12, "0")}`,
    employee_code: `T-${String(i + 1).padStart(3, "0")}`,
    first_name: `Teacher ${i + 1}`,
    last_name: null,
    full_name: `Teacher ${i + 1}`,
    active: i !== 11,
    created_at: "2026-12-01T01:00:00Z",
    updated_at: "2026-12-01T01:00:00Z",
    ...(i === 0 ? { email: "contact@example.test" } : {}),
  }));
  loginStates.clear();
  links.clear();
  failInvitation = false;
  arrivals = [];
  competeNext = false;
  failAfterDecision = false;
  failQueueRead = false;
  decisionAttempts = 0;
  loginStates.set(teachers[1].id, "configured");
  loginStates.set(teachers[2].id, "expired");
  loginStates.set(teachers[3].id, "pending");
}
resetTeachers();
const initial = "fixture passphrase for test";
let password = initial;
const origin = "http://localhost:3100";
const view = (token) => ({
  admin: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "fixture@example.test",
    active: true,
  },
  expires_at: new Date(Date.now() + 28800000).toISOString(),
  csrf_token: createHmac("sha256", Buffer.from(token, "base64url"))
    .update("goodhands-csrf-v1")
    .digest("base64url"),
});
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  const send = (status, data) => {
    res.statusCode = status;
    res.end(data ? JSON.stringify(data) : undefined);
  };
  const error = (status, code) =>
    send(status, { error: { code, message: code } });
  if (req.url === "/ready") return send(200, { status: "ready" });
  if (req.url === "/fixture/reset" && req.method === "POST") {
    password = initial;
    sessions.clear();
    resetTeachers();
    return send(204);
  }

  if (req.url === "/fixture/attendance" && req.method === "POST") {
    seedAttendance();
    return send(204);
  }
  if (req.url === "/fixture/compete" && req.method === "POST") {
    competeNext = true;
    return send(204);
  }
  if (req.url === "/fixture/ambiguous" && req.method === "POST") {
    failAfterDecision = true;
    return send(204);
  }
  if (req.url === "/fixture/fail-queue" && req.method === "POST") {
    failQueueRead = true;
    return send(204);
  }
  if (req.url === "/fixture/stats") return send(200, { decisionAttempts });
  if (req.url === "/fixture/fail-invitation" && req.method === "POST") {
    failInvitation = true;
    return send(204);
  }
  if (req.url === "/fixture/expire" && req.method === "POST") {
    sessions.clear();
    return send(204);
  }
  if (req.headers["x-admin-key"] || req.headers.authorization)
    return error(400, "VALIDATION_ERROR");
  // Verify that the gateway never forwards unrelated browser cookies/headers.
  if (
    req.headers.cookie &&
    !/^goodhands_admin_dev=[A-Za-z0-9_-]{43}$/.test(req.headers.cookie)
  )
    return error(400, "VALIDATION_ERROR");
  if (req.method !== "GET" && req.headers.origin !== origin)
    return error(403, "CSRF_INVALID");
  let body = {};
  let text = "";
  for await (const chunk of req) text += chunk;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      return error(400, "VALIDATION_ERROR");
    }
  }
  const cookie = (token, remove = false) =>
    res.setHeader(
      "Set-Cookie",
      `goodhands_admin_dev=${remove ? "" : token}; Path=/; Expires=${new Date(remove ? 1000 : Date.now() + 28800000).toUTCString()}; Max-Age=${remove ? 0 : 28800}; HttpOnly; SameSite=Lax`,
    );
  if (req.url === "/api/v1/auth/login" && req.method === "POST") {
    if (body.email === "limited@example.test") {
      res.setHeader("Retry-After", "60");
      return error(429, "RATE_LIMITED");
    }
    if (body.email !== "fixture@example.test" || body.password !== password)
      return error(401, "INVALID_CREDENTIALS");
    const token = randomBytes(32).toString("base64url");
    sessions.set(token, true);
    cookie(token);
    return send(200, view(token));
  }
  const token = req.headers.cookie?.split("=")[1];
  if (!token || !sessions.has(token)) {
    if (req.url?.endsWith("logout")) cookie("", true);
    return error(401, "UNAUTHORIZED");
  }
  if (req.url === "/api/v1/auth/me" && req.method === "GET")
    return send(200, view(token));

  const parsedUrl = new URL(req.url, "http://127.0.0.1:3101");

  if (parsedUrl.pathname === "/api/v1/attendance/daily" && req.method === "GET")
    return send(
      200,
      dailyRows(parsedUrl.searchParams.get("date") ?? localDate()),
    );
  if (parsedUrl.pathname === "/api/v1/admin/arrivals" && req.method === "GET") {
    if (failQueueRead) {
      failQueueRead = false;
      return error(503, "INTERNAL");
    }
    return send(
      200,
      arrivals.filter(
        (a) =>
          a.attendance_date ===
            (parsedUrl.searchParams.get("date") ?? localDate()) &&
          a.status === (parsedUrl.searchParams.get("status") ?? "pending"),
      ),
    );
  }
  const decision = parsedUrl.pathname.match(
    /^\/api\/v1\/admin\/arrivals\/([^/]+)\/(confirm|reject)$/,
  );
  if (decision && req.method === "POST") {
    if (req.headers["x-csrf-token"] !== view(token).csrf_token)
      return error(403, "CSRF_INVALID");
    decisionAttempts++;
    const row = arrivals.find((a) => a.id === decision[1]);
    if (!row) return error(404, "ARRIVAL_NOT_FOUND");
    if (competeNext) {
      competeNext = false;
      row.status = "confirmed";
      row.confirmed_by = "admin:other";
      row.confirmed_at = new Date().toISOString();
      return error(409, "ARRIVAL_ALREADY_CONFIRMED");
    }
    if (row.status !== "pending")
      return error(
        409,
        row.status === "confirmed"
          ? "ARRIVAL_ALREADY_CONFIRMED"
          : "ARRIVAL_NOT_PENDING",
      );
    if (decision[2] === "confirm") {
      if (text) return error(400, "VALIDATION_ERROR");
      row.status = "confirmed";
      row.confirmed_by = "admin:fixture";
      row.confirmed_at = new Date().toISOString();
    } else {
      if (!body.reason?.trim()) return error(400, "VALIDATION_ERROR");
      row.status = "rejected";
      row.reject_reason = body.reason.trim();
      row.rejected_by = "admin:fixture";
      row.rejected_at = new Date().toISOString();
    }
    if (failAfterDecision) {
      failAfterDecision = false;
      return error(504, "REQUEST_TIMEOUT");
    }
    return send(200, row);
  }
  const teacherPath = parsedUrl.pathname.match(
    /^\/api\/v1\/teachers(?:\/([^/]+))?$/,
  );
  const onboardingPath = parsedUrl.pathname.match(
    /^\/api\/v1\/admin\/teachers\/([^/]+)\/(login-status|invitations)$/,
  );
  if (teacherPath || onboardingPath) {
    if (
      req.method !== "GET" &&
      req.headers["x-csrf-token"] !== view(token).csrf_token
    )
      return error(403, "CSRF_INVALID");
    if (teacherPath) {
      const id = teacherPath[1];
      if (!id && req.method === "GET") {
        const all = teachers
          .filter(
            (t) => parsedUrl.searchParams.get("active") !== "true" || t.active,
          )
          .sort((a, b) => a.employee_code.localeCompare(b.employee_code));
        const offset = Number(parsedUrl.searchParams.get("offset") || 0),
          limit = Number(parsedUrl.searchParams.get("limit") || 50);
        return send(200, all.slice(offset, offset + limit));
      }
      if (!id && req.method === "POST") {
        if (teachers.some((t) => t.employee_code === body.employee_code))
          return error(409, "DUPLICATE_EMPLOYEE_CODE");
        if (
          body.email &&
          teachers.some(
            (t) => t.email?.toLowerCase() === body.email.toLowerCase(),
          )
        )
          return error(409, "EMAIL_IN_USE");
        const teacher = {
          ...body,
          id: randomUUID(),
          last_name: body.last_name ?? null,
          full_name: [body.first_name, body.last_name]
            .filter(Boolean)
            .join(" "),
          active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        teachers.push(teacher);
        return send(201, teacher);
      }
      const teacher = teachers.find((t) => t.id === id);
      if (!teacher) return error(404, "TEACHER_NOT_FOUND");
      if (req.method === "GET") return send(200, teacher);
      if (req.method === "PATCH") {
        teacher.active = body.active;
        teacher.updated_at = new Date().toISOString();
        if (loginStates.get(id) === "pending") loginStates.delete(id);
        return send(200, teacher);
      }
    }
    if (onboardingPath) {
      const [, id, action] = onboardingPath;
      const teacher = teachers.find((t) => t.id === id);
      if (!teacher) return error(404, "TEACHER_NOT_FOUND");
      if (action === "login-status" && req.method === "GET")
        return send(200, { status: loginStates.get(id) ?? "unconfigured" });
      if (action === "invitations" && req.method === "POST") {
        if (failInvitation) {
          failInvitation = false;
          return error(500, "INTERNAL");
        }
        if (!teacher.active) return error(409, "TEACHER_INACTIVE");
        if (loginStates.get(id) === "configured")
          return error(409, "TEACHER_LOGIN_CONFIGURED");
        if (body.login_email === "taken@example.test")
          return error(409, "LOGIN_EMAIL_IN_USE");
        const setup_url = `http://teacher.example.test/teacher/activate#token=${randomBytes(32).toString("base64url")}`;
        links.set(id, setup_url);
        loginStates.set(id, "pending");
        return send(201, {
          setup_url,
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        });
      }
    }
    return error(405, "METHOD_NOT_ALLOWED");
  }
  if (req.headers["x-csrf-token"] !== view(token).csrf_token)
    return error(403, "CSRF_INVALID");
  if (req.url === "/api/v1/auth/logout" && req.method === "POST") {
    sessions.delete(token);
    cookie("", true);
    return send(204);
  }
  if (req.url === "/api/v1/auth/password" && req.method === "POST") {
    if (body.current_password !== password)
      return error(401, "INVALID_CREDENTIALS");
    password = body.new_password;
    sessions.clear();
    cookie("", true);
    return send(204);
  }
  return error(404, "NOT_FOUND");
}).listen(3101, "127.0.0.1");
