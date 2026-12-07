import { test } from "node:test";
import assert from "node:assert/strict";
import {
  selectAdminCookie,
  relayCookie,
  parseSession,
  passwordValid,
} from "../src/lib/auth-contract";
const token = "A".repeat(43);
const good = `goodhands_admin_dev=${token}; Path=/; Expires=Mon, 07 Dec 2026 23:00:00 GMT; Max-Age=28000; HttpOnly; SameSite=Lax`;
test("select only the admin cookie and reject duplicate, wrong-mode and malformed cookies", () => {
  assert.equal(
    selectAdminCookie(
      `other=private; goodhands_teacher_dev=teacher; goodhands_admin_dev=${token}`,
      "goodhands_admin_dev",
    ),
    `goodhands_admin_dev=${token}`,
  );
  for (const raw of [
    `goodhands_admin_dev=${token}; goodhands_admin_dev=${token}`,
    `__Host-goodhands_admin=${token}`,
    "goodhands_admin_dev",
    "goodhands_admin_dev=bad",
  ]) {
    assert.throws(() => selectAdminCookie(raw, "goodhands_admin_dev"));
  }
});
test("cookie relay rejects foreign names, Domain, wrong secure mode and missing flags", () => {
  assert.match(relayCookie(good, "goodhands_admin_dev", false), /HttpOnly/);
  assert.match(
    relayCookie(
      good.replace(token, "").replace("Max-Age=28000", "Max-Age=0"),
      "goodhands_admin_dev",
      false,
    ),
    /Max-Age=0/,
  );
  for (const raw of [
    good.replace("goodhands_admin_dev", "untrusted"),
    good + "; Domain=example.com",
    good.replace("HttpOnly", ""),
    good + "; Secure",
    good.replace("Path=/", "Path=/api"),
    good.replace("28000", "999999"),
  ])
    assert.throws(() => relayCookie(raw, "goodhands_admin_dev", false));
});
test("session projection strips unexpected bearer fields and rejects invalid role/session DTOs", () => {
  const payload = {
    admin: {
      id: "11111111-1111-4111-8111-111111111111",
      email: "a@example.com",
      active: true,
    },
    csrf_token: token,
    expires_at: "2026-12-07T23:00:00Z",
    bearer: "secret",
  };
  assert.equal("bearer" in parseSession(payload)!, false);
  assert.equal(parseSession({ ...payload, csrf_token: "wrong" }), null);
  assert.equal(
    parseSession({ ...payload, admin: { ...payload.admin, active: false } }),
    null,
  );
});
test("password policy counts Unicode characters, preserves spaces and rejects controls", () => {
  assert.equal(passwordValid("a".repeat(15)), true);
  assert.equal(passwordValid("a".repeat(14)), false);
  assert.equal(passwordValid(" ".repeat(15)), true);
  assert.equal(passwordValid("😀".repeat(128)), true);
  assert.equal(passwordValid("a".repeat(15) + "\n"), false);
});
