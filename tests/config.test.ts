import assert from "node:assert/strict";
import { test } from "node:test";
import { readServerEnv } from "../src/lib/server/config";
import { readPublicConfig } from "../src/lib/config";

test("development defaults keep upstream settings out of public display configuration", () => {
  assert.deepEqual(readServerEnv({}), {
    apiBaseUrl: "http://127.0.0.1:8080",
    adminOrigin: "http://localhost:3000",
    apiTimeoutMs: 7000,
    adminCookieName: "goodhands_admin_dev",
    adminCookieSecure: false,
  });
  assert.deepEqual(
    readPublicConfig({
      GOODHANDS_API_BASE_URL: "https://private.example.test",
      NEXT_PUBLIC_SCHOOL_TZ: "Asia/Vientiane",
    }),
    {
      schoolName: "GoodHands",
      schoolTimezone: "Asia/Vientiane",
      language: "en",
    },
  );
});

test("production requires explicit origins and browser HTTPS but accepts private upstream HTTP", () => {
  assert.throws(() => readServerEnv({ NODE_ENV: "production" }));
  assert.throws(() =>
    readServerEnv({
      NODE_ENV: "production",
      GOODHANDS_API_BASE_URL: "http://go:8080",
      GOODHANDS_ADMIN_ORIGIN: "http://localhost:3000",
    }),
  );
  assert.equal(
    readServerEnv({
      NODE_ENV: "production",
      GOODHANDS_API_BASE_URL: "http://go:8080",
      GOODHANDS_ADMIN_ORIGIN: "https://admin.example.test",
    }).apiBaseUrl,
    "http://go:8080",
  );
});

test("reject ambiguous or unsafe URLs without echoing supplied secrets", () => {
  for (const value of [
    "ftp://go",
    "http://go/api/v1",
    "http://user:secret@go",
    "http://go?token=secret",
    "http://go#secret",
    "invalid-secret",
  ]) {
    assert.throws(
      () => readServerEnv({ GOODHANDS_API_BASE_URL: value }),
      (error) => error instanceof Error && !error.message.includes("secret"),
    );
  }
  for (const value of [
    "https://admin.example.test/",
    "https://admin.example.test/path",
    "null",
    "http://school.example.test",
    "https://user:secret@admin.example.test",
  ]) {
    assert.throws(() => readServerEnv({ GOODHANDS_ADMIN_ORIGIN: value }));
  }
});

test("timeouts and timezone fail early on invalid configuration", () => {
  for (const value of ["", "0", "99", "30001", "7.5", "7e3", "NaN"])
    assert.throws(() => readServerEnv({ GOODHANDS_API_TIMEOUT_MS: value }));
  assert.throws(() =>
    readPublicConfig({ NEXT_PUBLIC_SCHOOL_TZ: "invalid/timezone" }),
  );
  assert.throws(() =>
    readPublicConfig({ NEXT_PUBLIC_SCHOOL_NAME: "x".repeat(81) }),
  );
});
