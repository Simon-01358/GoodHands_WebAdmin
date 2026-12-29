import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseClassReport,
  subjectTotals,
  roleTotals,
  roleSummary,
} from "../src/features/reports/class-report";

const id = "22222222-2222-4222-8222-000000000001";
const row = {
  id: "44444444-4444-4444-8444-000000000001",
  teacher_id: id,
  attendance_date: "2026-12-22",
  room: "A-OLD",
  subject: "Math",
  started_at: "2026-12-22T01:00:00Z",
  ended_at: "2026-12-22T02:00:00Z",
  arrival_status: "confirmed",
  credited_minutes: 60,
};
const report = {
  teacher_id: id,
  full_name: "Teacher",
  employee_code: "T-001",
  from: "2026-12-22",
  to: "2026-12-22",
  generated_at: "2026-12-22T04:00:00Z",
  recorded_days: 1,
  total_room_minutes: 60,
  classes: [row],
};
const parse = (value: unknown) =>
  parseClassReport(value, id, report.from, report.to);
test("class report preserves subjects and historical rooms and reconciles credited totals", () => {
  const result = parse(report);
  assert.equal(result.classes[0].room, "A-OLD");
  assert.equal(result.classes[0].subject, "Math");
  assert.deepEqual(subjectTotals(result.classes), [
    { subject: "Math", classes: 1, minutes: 60, open: 0 },
  ]);
  assert.equal(
    parse({ ...report, classes: [], total_room_minutes: 0, recorded_days: 0 })
      .classes.length,
    0,
  );
});
test("class report rejects wrong identity, duplicate classes, outside dates and inconsistent pay totals", () => {
  for (const invalid of [
    { ...report, teacher_id: "other" },
    { ...report, total_room_minutes: 61 },
    { ...report, classes: [row, row], total_room_minutes: 120 },
    { ...report, classes: [{ ...row, attendance_date: "2026-12-21" }] },
    { ...report, classes: [{ ...row, ended_at: null }] },
    { ...report, classes: [{ ...row, arrival_status: "pending" }] },
    { ...report, classes: [{ ...row, ended_at: "2026-12-22T00:00:00Z" }] },
  ])
    assert.throws(() => parse(invalid));
});
test("open classes and missing subjects remain visible without increasing credited time", () => {
  const result = parse({
    ...report,
    classes: [{ ...row, ended_at: null, subject: null, credited_minutes: 0 }],
    total_room_minutes: 0,
  });
  assert.deepEqual(subjectTotals(result.classes), [
    { subject: null, classes: 1, minutes: 0, open: 1 },
  ]);
});

test("role totals preserve historical time and separate both roles for one person", () => {
  const classes = [undefined, "assistant", "teacher"].map(
    (class_role, index) => ({
      ...row,
      id: row.id.slice(0, -1) + index,
      class_role,
      credited_minutes: index + 1,
    }),
  );
  const result = parse({ ...report, total_room_minutes: 6, classes });
  assert.deepEqual(roleTotals(result.classes), {
    teacher: 3,
    assistant: 2,
    unknown: 1,
  });
  assert.throws(() =>
    parse({ ...report, classes: [{ ...row, class_role: "admin" }] }),
  );
});

test("role summary counts each class separately and reconciles its credited hours", () => {
  const classes = [
    ...Array.from({ length: 5 }, () => ({
      ...row,
      class_role: "teacher",
      credited_minutes: 120,
    })),
    ...Array.from({ length: 2 }, () => ({
      ...row,
      class_role: "assistant",
      credited_minutes: 150,
    })),
    { ...row, class_role: null, credited_minutes: 30 },
    { ...row, class_role: "assistant", ended_at: null, credited_minutes: 0 },
  ] as Parameters<typeof roleSummary>[0];
  assert.deepEqual(roleSummary(classes), {
    teacher: { classes: 5, minutes: 600, open: 0 },
    assistant: { classes: 3, minutes: 300, open: 1 },
    unknown: { classes: 1, minutes: 30, open: 0 },
  });
  assert.deepEqual(roleSummary([]), {
    teacher: { classes: 0, minutes: 0, open: 0 },
    assistant: { classes: 0, minutes: 0, open: 0 },
    unknown: { classes: 0, minutes: 0, open: 0 },
  });
});
