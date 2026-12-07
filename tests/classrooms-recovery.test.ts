import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classroomBody,
  classroomQuery,
  parseClassroom,
} from "../src/features/classrooms/contract";
import { historyQuery, parseSession } from "../src/features/recovery/contract";
test("classroom updates preserve omitted fields, clear names and exclude readonly fields", () => {
  assert.deepEqual(classroomBody({ code: " a-101 ", name: " Room " }), {
    code: "A-101",
    name: "Room",
  });
  assert.deepEqual(classroomBody({ name: " " }, true), { name: "" });
  assert.deepEqual(
    classroomBody({ active: false, code: null, name: null }, true),
    { active: false },
  );
  for (const value of [
    {},
    { name: null },
    { created_at: "now" },
    { code: "bad code" },
    { active: "false" },
  ])
    assert.throws(() => classroomBody(value, true));
  assert.throws(() => classroomBody({ code: "ß" }));
  assert.throws(() => classroomBody({ code: "a", active: false }));
  assert.throws(() => classroomBody({ code: "a", name: "😀".repeat(101) }));
});
test("classrooms support inactive-only queries with strict pagination", () => {
  assert.deepEqual(
    classroomQuery(new URLSearchParams("active=false&limit=10&offset=20")),
    { active: "false", limit: 10, offset: 20 },
  );
  for (const query of [
    "active=unknown",
    "active=true&active=false",
    "limit=101",
    "offset=-1",
    "search=room",
  ])
    assert.throws(() => classroomQuery(new URLSearchParams(query)));
});
test("classroom wire projection excludes unexpected mutable/history data", () => {
  const room = {
    id: "55555555-5555-4555-8555-000000000001",
    code: "A-101",
    name: null,
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    sessions: ["private"],
  };
  assert.equal("sessions" in parseClassroom(room), false);
  assert.throws(() => parseClassroom({ ...room, name: 42 }));
});
test("teacher recovery history enforces required and inclusive 366-day ranges", () => {
  assert.equal(
    historyQuery(new URLSearchParams("from=2024-01-01&to=2024-12-31")).limit,
    50,
  );
  for (const query of [
    "from=2024-01-01&to=2025-01-01",
    "from=2026-12-08&to=2026-12-07",
    "from=2026-02-30&to=2026-03-01",
    "from=2026-12-01",
    "from=2026-12-01&to=2026-12-07&limit=101",
    "from=2026-12-01&to=2026-12-07&from=2026-12-02",
  ])
    assert.throws(() => historyQuery(new URLSearchParams(query)));
});
test("class closure keeps the original date/start and historical room code", () => {
  const session = {
    id: "44444444-4444-4444-8444-000000000001",
    teacher_id: "22222222-2222-4222-8222-000000000012",
    attendance_date: "2026-12-06",
    room: "A-OLD",
    subject: null,
    started_at: "2026-12-06T01:00:00Z",
    ended_at: "2026-12-07T12:00:00Z",
    password_hash: "hidden",
  };
  assert.deepEqual(parseSession(session), {
    id: session.id,
    teacher_id: session.teacher_id,
    attendance_date: session.attendance_date,
    room: "A-OLD",
    subject: null,
    started_at: session.started_at,
    ended_at: session.ended_at,
  });
  assert.throws(() => parseSession({ ...session, ended_at: undefined }));
});
