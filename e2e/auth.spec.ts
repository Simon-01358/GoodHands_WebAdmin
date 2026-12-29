import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const origin = "http://localhost:3100";
const base = "/admin/api/backend/v1/auth/";
async function login(page: import("@playwright/test").Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("fixture passphrase for test");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "School overview" }),
  ).toBeVisible();
}
test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:3101/fixture/reset");
});
test("unauthenticated pages, endpoint allowlist, Origin, mixed credentials and size bounds", async ({
  page,
  request,
}) => {
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/login/);
  expect((await request.get(base + "me")).status()).toBe(401);
  expect((await request.get(base + "activate")).status()).toBe(404);
  expect((await request.get(base + "login")).status()).toBe(405);
  expect(
    (
      await request.post(base + "login", {
        headers: { Origin: "https://evil.example" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post(base + "login", {
        headers: { Origin: origin, "X-Admin-Key": "never-forward" },
        data: {},
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(base + "login", {
        headers: { Origin: origin },
        data: { email: "a".repeat(5000), password: "a" },
      })
    ).status(),
  ).toBe(413);
  expect((await request.get(base + "me?extra=1")).status()).toBe(400);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test("login, refresh, role-cookie isolation, CSRF rejection, wrong password preserves session, logout", async ({
  page,
  context,
}) => {
  await login(page);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "School overview" }),
  ).toBeVisible();
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "goodhands_admin_dev")).toMatchObject({
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
  });
  await context.addCookies([
    { name: "goodhands_teacher_dev", value: "foreign", url: origin },
    { name: "unrelated", value: "private", url: origin },
  ]);
  const me = await context.request.get(base + "me");
  expect(me.status()).toBe(200);
  const session = await me.json();
  expect(
    (
      await context.request.post(base + "logout", {
        headers: { Origin: origin },
      })
    ).status(),
  ).toBe(403);
  expect((await context.request.get(base + "me")).status()).toBe(200);
  await page
    .getByRole("navigation", { name: "Main navigation", exact: true })
    .getByRole("link", { name: "Settings", exact: true })
    .click();
  await page
    .getByLabel("Current password", { exact: true })
    .fill("wrong password");
  await page
    .getByLabel("New password", { exact: true })
    .fill("replacement passphrase for test");
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill("replacement passphrase for test");
  await page
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  await expect(page.locator('p[role="alert"]')).toContainText("incorrect");
  expect((await context.request.get(base + "me")).status()).toBe(200);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/reason=signed-out/);
  expect(
    (await context.cookies()).some((c) => c.name === "goodhands_admin_dev"),
  ).toBe(false);
  const revoked = await context.request.get(base + "me", {
    headers: {
      Cookie: `goodhands_admin_dev=${cookies.find((c) => c.name === "goodhands_admin_dev")!.value}`,
    },
  });
  expect(revoked.status()).toBe(401);
  expect(session.csrf_token).toHaveLength(43);
});
test("password change clears cookie, revokes session and requires the new password", async ({
  page,
  context,
}) => {
  await login(page);
  await page.goto("/admin/settings");
  await page
    .getByLabel("Current password", { exact: true })
    .fill("fixture passphrase for test");
  await page
    .getByLabel("New password", { exact: true })
    .fill("replacement passphrase for test");
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill("replacement passphrase for test");
  await page
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  await expect(page).toHaveURL(/reason=password-changed/);
  expect(
    (await context.cookies()).some((c) => c.name === "goodhands_admin_dev"),
  ).toBe(false);
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("replacement passphrase for test");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "School overview" }),
  ).toBeVisible();
});
test("revocation on navigation clears private UI", async ({
  page,
  request,
}) => {
  await login(page);
  await request.post("http://127.0.0.1:3101/fixture/expire");
  await page
    .getByRole("navigation", { name: "Main navigation", exact: true })
    .getByRole("link", { name: "Teachers", exact: true })
    .click();
  await expect(page).toHaveURL(/\/login/);
  await expect(
    page.getByRole("heading", { name: "School overview" }),
  ).toBeHidden();
});
test("login rate limit preserves Retry-After and actionable feedback", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email", { exact: true }).fill("limited@example.test");
  await page.getByLabel("Password", { exact: true }).fill("anything");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("60 seconds");
});

test("auth rejects duplicate and escaped duplicate JSON fields before upstream login", async ({
  request,
}) => {
  for (const data of [
    '{"email":"wrong@example.test","email":"fixture@example.test","password":"fixture passphrase for test"}',
    '{"email":"wrong@example.test","em\\u0061il":"fixture@example.test","password":"fixture passphrase for test"}',
  ]) {
    const result = await request.post(base + "login", {
      headers: { Origin: origin, "Content-Type": "application/json" },
      data,
    });
    expect(result.status()).toBe(400);
    expect(result.headers()["set-cookie"]).toBeUndefined();
  }
});
