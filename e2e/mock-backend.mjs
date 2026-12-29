// Synthetic contract server, used only by Playwright. No database credentials.
import { createServer } from "node:http";
import { randomBytes, createHmac, randomUUID } from "node:crypto";
const sessions = new Map();
let classrooms = [];
let subjects = [];
const classSessions = new Map();
let closureAttempts = 0,
  conflictClosure = false,
  ambiguousClosure = false;
const usedRooms = new Set();
function resetClassrooms() {
  subjects = [];
  classrooms = Array.from({ length: 12 }, (_, i) => ({
    id: `55555555-5555-4555-8555-${String(i + 1).padStart(12, "0")}`,
    code: `A-${String(i + 1).padStart(3, "0")}`,
    name: i === 0 ? "Main room" : null,
    active: i !== 11,
    created_at: "2026-12-01T01:00:00Z",
    updated_at: "2026-12-01T01:00:00Z",
  }));
  usedRooms.clear();
  usedRooms.add(classrooms[0].id);
  classSessions.clear();
  closureAttempts = 0;
  conflictClosure = false;
  ambiguousClosure = false;
}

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

  const room = classrooms[0].id;
  const yesterday = new Date(localDate() + "T00:00:00Z");
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const priorDate = yesterday.toISOString().slice(0, 10);
  for (const [number, date, age, id] of [
    [6, localDate(), 9, 1],
    [12, priorDate, 26, 2],
  ]) {
    const teacher = teachers.find(
      (t) => t.employee_code === `T-${String(number).padStart(3, "0")}`,
    );
    const session = {
      id: `44444444-4444-4444-8444-${String(id).padStart(12, "0")}`,
      teacher_id: teacher.id,
      classroom_id: room,
      attendance_date: date,
      room: "A-OLD",
      subject: "Mathematics",
      started_at: new Date(Date.now() - age * 3600000).toISOString(),
      ended_at: null,
    };
    classSessions.set(session.id, session);
    if (
      !arrivals.some(
        (a) => a.teacher_id === teacher.id && a.attendance_date === date,
      )
    )
      arrivals.push({
        id: "33333333-3333-4333-8333-000000000007",
        teacher_id: teacher.id,
        attendance_date: date,
        arrived_at: session.started_at,
        status: "confirmed",
        confirmed_by: "admin:fixture",
        confirmed_at: session.started_at,
      });
  }
}

function teacherReport(t, date) {
  const a = arrivals.find(
    (a) => a.teacher_id === t.id && a.attendance_date === date,
  );
  const all = [...classSessions.values()].filter(
    (s) => s.teacher_id === t.id && s.attendance_date === date,
  );
  const current = all.find((s) => !s.ended_at);
  const completed = a?.status === "confirmed" && t.employee_code === "T-002";
  const ended = all.filter((s) => s.ended_at);
  const minutes = ended.reduce(
    (sum, s) =>
      sum +
      Math.floor((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000),
    0,
  );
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
      : (all[0]?.started_at ?? null),
    last_session_ended_at: completed
      ? `${date}T03:30:00Z`
      : (ended.at(-1)?.ended_at ?? null),
    sessions_count: completed ? 2 : all.length,
    total_room_minutes: completed ? 90 : minutes,
    open_session_id: current?.id ?? null,
    stale_open:
      !!current && Date.now() - Date.parse(current.started_at) > 8 * 3600000,
  };
}
function dailyRows(date) {
  return teachers
    .filter((t) => t.active)
    .sort((a, b) => a.employee_code.localeCompare(b.employee_code))
    .map((t) => teacherReport(t, date));
}

function resetTeachers() {
  resetClassrooms();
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
const origin = process.env.GOODHANDS_FIXTURE_ORIGIN ?? "http://localhost:3100";
const cookieSecure = origin.startsWith("https:");
const cookieName = cookieSecure
  ? "__Host-goodhands_admin"
  : "goodhands_admin_dev";
const fixturePort = Number(process.env.GOODHANDS_FIXTURE_PORT ?? "3101");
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
  if (req.url === "/fixture/closure-conflict" && req.method === "POST") {
    conflictClosure = true;
    return send(204);
  }
  if (req.url === "/fixture/closure-ambiguous" && req.method === "POST") {
    ambiguousClosure = true;
    return send(204);
  }
  if (req.url === "/fixture/stats")
    return send(200, { decisionAttempts, closureAttempts });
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
    !new RegExp(`^${cookieName}=[A-Za-z0-9_-]{43}$`).test(req.headers.cookie)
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
      `${cookieName}=${remove ? "" : token}; Path=/; Expires=${new Date(remove ? 1000 : Date.now() + 28800000).toUTCString()}; Max-Age=${remove ? 0 : 28800}; HttpOnly; SameSite=Lax${cookieSecure ? "; Secure" : ""}`,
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

  const subjectPath = parsedUrl.pathname.match(
    /^\/api\/v1\/admin\/subjects(?:\/([^/]+))?$/,
  );
  if (subjectPath) {
    if (
      req.method !== "GET" &&
      req.headers["x-csrf-token"] !== view(token).csrf_token
    )
      return error(403, "CSRF_INVALID");
    const id = subjectPath[1];
    if (!id && req.method === "GET") {
      const active = parsedUrl.searchParams.get("active") ?? "all";
      const list = subjects
        .filter((c) => active === "all" || String(c.active) === active)
        .sort((a, b) => a.code.localeCompare(b.code));
      const offset = Number(parsedUrl.searchParams.get("offset") || 0),
        limit = Number(parsedUrl.searchParams.get("limit") || 50);
      return send(200, list.slice(offset, offset + limit));
    }
    if (!id && req.method === "POST") {
      if (subjects.some((c) => c.code === body.code))
        return error(409, "DUPLICATE_SUBJECT_CODE");
      const room = {
        id: randomUUID(),
        code: body.code,
        name: body.name || null,
        active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      subjects.push(room);
      return send(201, room);
    }
    const room = subjects.find((c) => c.id === id);
    if (!room) return error(404, "SUBJECT_NOT_FOUND");
    if (req.method === "GET") return send(200, room);
    if (req.method === "PATCH") {
      if (
        body.code &&
        subjects.some((c) => c.id !== id && c.code === body.code)
      )
        return error(409, "DUPLICATE_SUBJECT_CODE");
      if (body.code !== undefined) room.code = body.code;
      if (body.name !== undefined) room.name = body.name || null;
      if (body.active !== undefined) room.active = body.active;
      room.updated_at = new Date().toISOString();
      return send(200, room);
    }
    if (req.method === "DELETE") {
      if ([...classSessions.values()].some((s) => s.subject_id === id))
        return error(409, "SUBJECT_IN_USE");
      subjects = subjects.filter((c) => c.id !== id);
      return send(204);
    }
    return error(405, "METHOD_NOT_ALLOWED");
  }
  const roomPath = parsedUrl.pathname.match(
    /^\/api\/v1\/admin\/classrooms(?:\/([^/]+))?$/,
  );
  if (roomPath) {
    if (
      req.method !== "GET" &&
      req.headers["x-csrf-token"] !== view(token).csrf_token
    )
      return error(403, "CSRF_INVALID");
    const id = roomPath[1];
    if (!id && req.method === "GET") {
      const active = parsedUrl.searchParams.get("active") ?? "all";
      const list = classrooms
        .filter((c) => active === "all" || String(c.active) === active)
        .sort((a, b) => a.code.localeCompare(b.code));
      const offset = Number(parsedUrl.searchParams.get("offset") || 0),
        limit = Number(parsedUrl.searchParams.get("limit") || 50);
      return send(200, list.slice(offset, offset + limit));
    }
    if (!id && req.method === "POST") {
      if (classrooms.some((c) => c.code === body.code))
        return error(409, "DUPLICATE_CLASSROOM_CODE");
      const room = {
        id: randomUUID(),
        code: body.code,
        name: body.name || null,
        active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      classrooms.push(room);
      return send(201, room);
    }
    const room = classrooms.find((c) => c.id === id);
    if (!room) return error(404, "CLASSROOM_NOT_FOUND");
    if (req.method === "GET") return send(200, room);
    if (req.method === "PATCH") {
      if (
        body.code &&
        classrooms.some((c) => c.id !== id && c.code === body.code)
      )
        return error(409, "DUPLICATE_CLASSROOM_CODE");
      if (body.code !== undefined) room.code = body.code;
      if (body.name !== undefined) room.name = body.name || null;
      if (body.active !== undefined) room.active = body.active;
      room.updated_at = new Date().toISOString();
      return send(200, room);
    }
    if (req.method === "DELETE") {
      if (
        usedRooms.has(id) ||
        [...classSessions.values()].some((s) => s.classroom_id === id)
      )
        return error(409, "CLASSROOM_IN_USE");
      classrooms = classrooms.filter((c) => c.id !== id);
      return send(204);
    }
    return error(405, "METHOD_NOT_ALLOWED");
  }
  const classReportPath = parsedUrl.pathname.match(
    /^\/api\/v1\/attendance\/teachers\/([^/]+)\/classes$/,
  );
  if (classReportPath && req.method === "GET") {
    const teacher = teachers.find((t) => t.id === classReportPath[1]);
    if (!teacher) return error(404, "TEACHER_NOT_FOUND");
    const from = parsedUrl.searchParams.get("from"),
      to = parsedUrl.searchParams.get("to");
    const days = [
      ...new Set(
        arrivals
          .filter(
            (a) =>
              a.teacher_id === teacher.id &&
              a.attendance_date >= from &&
              a.attendance_date <= to,
          )
          .map((a) => a.attendance_date),
      ),
    ];
    const classes = [...classSessions.values()]
      .filter(
        (s) =>
          s.teacher_id === teacher.id &&
          s.attendance_date >= from &&
          s.attendance_date <= to,
      )
      .map((s) => ({
        ...s,
        arrival_status:
          arrivals.find(
            (a) =>
              a.teacher_id === s.teacher_id &&
              a.attendance_date === s.attendance_date,
          )?.status ?? "pending",
        credited_minutes: s.ended_at
          ? Math.round(
              (Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000,
            )
          : 0,
      }));
    if (teacher.employee_code === "T-002" && days.includes(localDate())) {
      for (const [number, subject, start, end] of [
        [1, "Mathematics", "02:00", "02:45"],
        [2, "English", "02:45", "03:30"],
      ])
        classes.push({
          id: `44444444-4444-4444-8444-${String(number + 20).padStart(12, "0")}`,
          teacher_id: teacher.id,
          attendance_date: localDate(),
          room: "A-OLD",
          subject,
          class_role: number === 1 ? "teacher" : "assistant",
          started_at: `${localDate()}T${start}:00Z`,
          ended_at: `${localDate()}T${end}:00Z`,
          arrival_status: "confirmed",
          credited_minutes: 45,
        });
    }
    classes.sort(
      (a, b) =>
        a.attendance_date.localeCompare(b.attendance_date) ||
        a.started_at.localeCompare(b.started_at) ||
        a.id.localeCompare(b.id),
    );
    return send(200, {
      teacher_id: teacher.id,
      employee_code: teacher.employee_code,
      full_name: teacher.full_name,
      from,
      to,
      generated_at: new Date().toISOString(),
      recorded_days: days.length,
      total_room_minutes: classes.reduce(
        (sum, s) => sum + s.credited_minutes,
        0,
      ),
      classes,
    });
  }
  const historyPath = parsedUrl.pathname.match(
    /^\/api\/v1\/attendance\/teachers\/([^/]+)$/,
  );
  if (historyPath && req.method === "GET") {
    const teacher = teachers.find((t) => t.id === historyPath[1]);
    if (!teacher) return error(404, "TEACHER_NOT_FOUND");
    const from = parsedUrl.searchParams.get("from"),
      to = parsedUrl.searchParams.get("to");
    const dates = [
      ...new Set([
        ...arrivals
          .filter((a) => a.teacher_id === teacher.id)
          .map((a) => a.attendance_date),
        ...[...classSessions.values()]
          .filter((s) => s.teacher_id === teacher.id)
          .map((s) => s.attendance_date),
      ]),
    ]
      .filter((d) => d >= from && d <= to)
      .sort();
    const offset = Number(parsedUrl.searchParams.get("offset") || 0),
      limit = Number(parsedUrl.searchParams.get("limit") || 50);
    return send(
      200,
      dates
        .slice(offset, offset + limit)
        .map((date) => teacherReport(teacher, date)),
    );
  }
  const closePath = parsedUrl.pathname.match(
    /^\/api\/v1\/admin\/sessions\/([^/]+)\/end$/,
  );
  if (closePath && req.method === "POST") {
    if (req.headers["x-csrf-token"] !== view(token).csrf_token)
      return error(403, "CSRF_INVALID");
    closureAttempts++;
    const session = classSessions.get(closePath[1]);
    if (!session) return error(404, "SESSION_NOT_FOUND");
    if (session.ended_at) return error(409, "SESSION_ALREADY_ENDED");
    if (!body.reason?.trim()) return error(400, "VALIDATION_ERROR");
    session.ended_at = new Date().toISOString();
    if (conflictClosure) {
      conflictClosure = false;
      return error(409, "SESSION_ALREADY_ENDED");
    }
    if (ambiguousClosure) {
      ambiguousClosure = false;
      return error(504, "REQUEST_TIMEOUT");
    }
    return send(200, session);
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
}).listen(fixturePort, "127.0.0.1");
