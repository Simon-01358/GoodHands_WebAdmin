import assert from "node:assert/strict";
import { test } from "node:test";
import {
  estimatePay,
  loadPeriod,
  summarizePeriod,
} from "../src/features/reports/period-summary";
import type { DailyAttendance } from "../src/features/attendance/contract";

const id = "22222222-2222-4222-8222-000000000001";
function day(index: number): DailyAttendance {
  const date = new Date("2026-01-01T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + index);
  return {
    teacher_id: id,
    employee_code: "T-001",
    full_name: "Teacher",
    attendance_date: date.toISOString().slice(0, 10),
    arrival_status: "confirmed",
    arrived_at: null,
    confirmed_at: null,
    confirmed_by: null,
    left_school_at: null,
    first_session_started_at: null,
    last_session_ended_at: null,
    sessions_count: 2,
    total_room_minutes: 91,
    open_session_id: null,
    stale_open: false,
  };
}

test("period summary reads all pages, independently of displayed page size", async () => {
  const source = Array.from({ length: 205 }, (_, i) => day(i));
  const offsets: number[] = [];
  const rows = await loadPeriod(
    id,
    "2026-01-01",
    "2026-12-31",
    async (offset) => {
      offsets.push(offset);
      return source.slice(offset, offset + 100);
    },
  );
  assert.deepEqual(offsets, [0, 100, 200]);
  assert.equal(summarizePeriod(rows).minutes, 205 * 91);
  assert.equal(summarizePeriod(rows).classes, 410);
});

test("failed or inconsistent pages cannot produce a partial period total", async () => {
  const first = Array.from({ length: 100 }, (_, i) => day(i));
  await assert.rejects(
    loadPeriod(id, "2026-01-01", "2026-12-31", async (offset) => {
      if (offset) throw new Error("Network unavailable");
      return first;
    }),
  );
  for (const invalid of [
    [day(0), day(0)],
    [day(1), day(0)],
    [{ ...day(0), teacher_id: "22222222-2222-4222-8222-000000000002" }],
    [day(365)],
  ])
    await assert.rejects(
      loadPeriod(id, "2026-01-01", "2026-12-31", async () => invalid),
    );
});

test("summary preserves backend minutes and identifies open classes without timing them", () => {
  assert.deepEqual(
    summarizePeriod([
      day(0),
      {
        ...day(1),
        total_room_minutes: 0,
        sessions_count: 1,
        open_session_id: id,
      },
    ]),
    {
      days: 2,
      minutes: 91,
      classes: 3,
      open: 1,
      hours: 1,
      remainder: 31,
      decimalHours: "1.5167",
    },
  );
  assert.equal(summarizePeriod([]).minutes, 0);
});

test("hourly estimate uses exact minutes, rounds once, and rejects invalid rates", () => {
  assert.equal(estimatePay(91, "50000"), "75833.33");
  assert.equal(estimatePay(1, "1.50"), "0.03");
  assert.equal(estimatePay(90, "10.25"), "15.38");
  assert.equal(estimatePay(0, "100"), "0.00");
  assert.equal(estimatePay(60, "0"), "0.00");
  for (const value of [
    "",
    "-1",
    "1e4",
    "50,000",
    "1.001",
    "1000000000",
    "Infinity",
  ])
    assert.equal(estimatePay(60, value), null);
});
