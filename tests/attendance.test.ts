import assert from "node:assert/strict";
import { test } from "node:test";
import {
  attendanceQuery,
  attendanceSummary,
  parseArrival,
  parseDaily,
  rejectionBody,
  enrichArrivals,
  type DailyAttendance,
} from "../src/features/attendance/contract";
import { schoolToday, schoolTimestamp } from "../src/lib/dates";
const teacherId = "22222222-2222-4222-8222-000000000001";
const arrival = {
  id: "33333333-3333-4333-8333-000000000001",
  teacher_id: teacherId,
  attendance_date: "2026-12-07",
  arrived_at: "2026-12-07T01:00:00Z",
  status: "pending",
};
const daily: DailyAttendance = {
  attendance_date: "2026-12-07",
  teacher_id: teacherId,
  employee_code: "T-001",
  full_name: "Teacher",
  arrival_status: null,
  arrived_at: null,
  confirmed_by: null,
  confirmed_at: null,
  left_school_at: null,
  first_session_started_at: null,
  last_session_ended_at: null,
  sessions_count: 0,
  total_room_minutes: 0,
  open_session_id: null,
  stale_open: false,
};
test("attendance filters reject invalid dates, all-status, duplicates and unsupported pagination", () => {
  assert.deepEqual(
    attendanceQuery(
      new URLSearchParams("date=2026-12-07&status=rejected"),
      true,
    ),
    { date: "2026-12-07", status: "rejected" },
  );
  for (const query of [
    "date=2026-02-30",
    "date=0000-01-01",
    "status=all",
    "status=pending&status=confirmed",
    "limit=50",
  ])
    assert.throws(() => attendanceQuery(new URLSearchParams(query), true));
  assert.throws(() => attendanceQuery(new URLSearchParams("status=pending")));
});
test("arrival and report DTOs preserve absent/null fields and reject fabricated states", () => {
  assert.deepEqual(parseArrival({ ...arrival, actor: "untrusted" }), arrival);
  assert.deepEqual(parseDaily(daily), daily);
  assert.throws(() => parseArrival({ ...arrival, status: "absent" }));
  assert.throws(() => parseDaily({ ...daily, total_room_minutes: undefined }));
  assert.throws(() => parseDaily({ ...daily, open_session_id: "bad" }));
});
test("dashboard uses backend per-teacher totals without counting open intervals as minutes", () => {
  assert.deepEqual(
    attendanceSummary([
      daily,
      {
        ...daily,
        teacher_id: "22222222-2222-4222-8222-000000000002",
        arrival_status: "confirmed",
        sessions_count: 2,
        total_room_minutes: 90,
      },
      { ...daily, arrival_status: "pending" },
      { ...daily, arrival_status: "rejected" },
      {
        ...daily,
        arrival_status: "confirmed",
        open_session_id: teacherId,
        stale_open: true,
      },
    ]),
    {
      teachers: 5,
      pending: 1,
      confirmed: 2,
      rejected: 1,
      noArrival: 1,
      open: 1,
      stale: 1,
      minutes: 90,
    },
  );
});
test("rejection reason is trimmed, Unicode-counted and cannot carry client actor/timestamp fields", () => {
  assert.deepEqual(
    rejectionBody({ reason: "  Please check with the office  " }),
    { reason: "Please check with the office" },
  );
  assert.equal(
    rejectionBody({ reason: "😀".repeat(1000) }).reason.length,
    2000,
  );
  for (const value of [
    { reason: " " },
    { reason: "a".repeat(1001) },
    { reason: "x", actor: "admin" },
  ])
    assert.throws(() => rejectionBody(value));
});
test("teacher enrichment deduplicates IDs, bounds parallelism and keeps missing profiles explicit", async () => {
  let active = 0,
    max = 0,
    calls = 0;
  const rows = Array.from({ length: 9 }, (_, i) =>
    parseArrival({
      ...arrival,
      id: `33333333-3333-4333-8333-${String(i + 1).padStart(12, "0")}`,
      teacher_id: `22222222-2222-4222-8222-${String((i % 8) + 1).padStart(12, "0")}`,
    }),
  );
  const result = await enrichArrivals(rows, async (id) => {
    calls++;
    active++;
    max = Math.max(max, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    if (id.endsWith("008")) throw Error("not found");
    return { id, full_name: id, employee_code: "T" };
  });
  assert.equal(calls, 8);
  assert.ok(max <= 4);
  assert.equal(result[7].teacher, null);
  assert.equal(result[8].teacher?.id, teacherId);
});
test("school calendar dates follow the configured zone at midnight without parsing date-only strings for display", () => {
  assert.equal(
    schoolToday(new Date("2026-12-07T16:59:59Z"), "Asia/Vientiane"),
    "2026-12-07",
  );
  assert.equal(
    schoolToday(new Date("2026-12-07T17:00:00Z"), "Asia/Vientiane"),
    "2026-12-08",
  );
  assert.equal(schoolTimestamp(null), "—");
});
