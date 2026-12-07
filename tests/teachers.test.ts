import assert from "node:assert/strict";
import { test } from "node:test";
import {
  validateCreate,
  parseTeacherBody,
  validateActivity,
  validateInvitation,
  teacherQuery,
  parseTeacher,
  parseInvitation,
} from "../src/features/teachers/contract";
test("teacher validation permits profile-only creation and preserves Unicode names", () => {
  assert.deepEqual(
    validateCreate({
      employee_code: " t-015 ",
      first_name: " ຄູ ",
      last_name: "",
      email: null,
    }),
    { employee_code: "T-015", first_name: "ຄູ" },
  );
  for (const body of [
    { employee_code: "x", first_name: "" },
    { employee_code: "bad code", first_name: "Name" },
    { employee_code: "x", first_name: "Name", date_of_birth: "2025-02-30" },
    { employee_code: "x", first_name: "Name", phone: "123" },
    { employee_code: "x", first_name: "Name", active: false },
  ])
    assert.throws(() => validateCreate(body));
});
test("teacher list enforces supported filters and pagination without invented inactive-only queries", () => {
  assert.deepEqual(teacherQuery(new URLSearchParams()), {
    active: "all",
    limit: 50,
    offset: 0,
  });
  for (const q of [
    "active=false",
    "limit=101",
    "offset=-1",
    "active=true&active=all",
    "search=name",
  ])
    assert.throws(() => teacherQuery(new URLSearchParams(q)));
});
test("activity and invitation accept only documented payloads", () => {
  assert.deepEqual(validateActivity({ active: false }), { active: false });
  assert.throws(() =>
    validateActivity({ active: true, first_name: "Changed" }),
  );
  assert.deepEqual(
    validateInvitation({ login_email: " Teacher@EXAMPLE.test " }),
    { login_email: "teacher@example.test" },
  );
  assert.throws(() => validateInvitation({ email: "teacher@example.test" }));
});
test("teacher response projection drops credentials and invitation requires a safe URL", () => {
  const dto = {
    id: "11111111-1111-4111-8111-111111111111",
    employee_code: "T-1",
    first_name: "Name",
    last_name: null,
    full_name: "Name",
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    password_hash: "secret",
  };
  assert.equal("password_hash" in parseTeacher(dto), false);
  assert.throws(() => parseTeacher({ ...dto, last_name: undefined }));
  assert.throws(() =>
    parseInvitation({
      setup_url: "javascript:alert(1)",
      expires_at: "2026-12-08T00:00:00Z",
    }),
  );
  assert.equal(
    parseInvitation({
      setup_url: "http://teacher.example.test/teacher/activate#token=abc",
      expires_at: "2026-12-08T00:00:00Z",
    }).setup_url,
    "http://teacher.example.test/teacher/activate#token=abc",
  );
});

test("onboarding rejects duplicate and escaped duplicate JSON keys", () => {
  assert.throws(() =>
    parseTeacherBody(
      '{"login_email":"a@example.test","login_email":"b@example.test"}',
    ),
  );
  assert.throws(() =>
    parseTeacherBody(
      '{"login_email":"a@example.test","login_\\u0065mail":"b@example.test"}',
    ),
  );
  assert.deepEqual(parseTeacherBody('{"login_email":"a@example.test"}'), {
    login_email: "a@example.test",
  });
});
