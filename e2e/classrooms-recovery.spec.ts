import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const root = "/admin/api/backend/v1/",
  roomId = "55555555-5555-4555-8555-000000000001",
  unusedId = "55555555-5555-4555-8555-000000000002",
  inactiveId = "22222222-2222-4222-8222-000000000012";
async function login(page: Page) {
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
test.beforeEach(async ({ page, request }) => {
  await request.post("http://127.0.0.1:3101/fixture/reset");
  await login(page);
});
test("classroom list, inactive filter, pagination and mobile access", async ({
  page,
}) => {
  await page.goto("/admin/classrooms?limit=10");
  await expect(
    page.getByRole("link", { name: "View classroom A-001", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "View classroom A-012", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Classroom activity").selectOption("false");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/active=false/);
  await expect(
    page.getByRole("heading", { name: "A-012", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("classrooms-mobile.png"),
    fullPage: true,
  });
});
test("create conflict preserves inputs, edit changes only selected fields and blank name clears", async ({
  page,
  context,
}) => {
  await page.goto("/admin/classrooms/new");
  await page.getByLabel("Classroom code", { exact: true }).fill("A-001");
  await page
    .getByLabel("Classroom name (optional)", { exact: true })
    .fill("Music room");
  await page
    .getByRole("button", { name: "Save classroom", exact: true })
    .click();
  await expect(page.locator('p[role="alert"]')).toContainText("already in use");
  await expect(
    page.getByLabel("Classroom name (optional)", { exact: true }),
  ).toHaveValue("Music room");
  await page.getByLabel("Classroom code", { exact: true }).fill("a-099");
  await page
    .getByRole("button", { name: "Save classroom", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A-099", exact: true }),
  ).toBeVisible();
  const id = page.url().split("/").at(-1)!;
  await page.getByLabel("Classroom name (optional)", { exact: true }).fill("");
  const sent = page.waitForRequest(
    (r) => r.method() === "PATCH" && r.url().includes("/admin/classrooms/"),
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  expect((await sent).postDataJSON()).toEqual({ name: "" });
  await expect(
    page.locator('p[role="status"]').filter({ hasText: "Classroom saved" }),
  ).toBeVisible();
  const dto = await (
    await context.request.get(root + `admin/classrooms/${id}`)
  ).json();
  expect(dto).toMatchObject({ code: "A-099", name: null, active: true });
  const proof = await (await context.request.get(root + "auth/me")).json();
  await context.request.patch(root + `admin/classrooms/${id}`, {
    headers: {
      Origin: "http://localhost:3100",
      "X-CSRF-Token": proof.csrf_token,
    },
    data: { name: "Office renamed this room" },
  });
  await page
    .getByRole("button", { name: "Deactivate classroom", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm deactivation", exact: true })
    .click();
  await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Classroom name (optional)", { exact: true }),
  ).toHaveValue("Office renamed this room");
  await page
    .getByRole("button", { name: "Activate classroom", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm activation", exact: true })
    .click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
});
test("deletion requires confirmation, handles 204, and used rooms offer deactivation", async ({
  page,
  context,
}) => {
  await page.goto(`/admin/classrooms/${unusedId}`);
  await page
    .getByRole("button", { name: "Delete classroom", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("permanently removed");
  await page
    .getByRole("button", { name: "Permanently delete", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/classrooms$/);
  expect(
    (await context.request.get(root + `admin/classrooms/${unusedId}`)).status(),
  ).toBe(404);
  await page.goto(`/admin/classrooms/${roomId}`);
  await page
    .getByRole("button", { name: "Delete classroom", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Permanently delete", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "referenced by class records",
  );
  await page
    .getByRole("button", { name: "Deactivate instead", exact: true })
    .click();
  await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
  const room = await (
    await context.request.get(root + `admin/classrooms/${roomId}`)
  ).json();
  expect(room.active).toBe(false);
});
test("dashboard recovery closes a class at server time with the historical room snapshot", async ({
  page,
  request,
  context,
}) => {
  await request.post("http://127.0.0.1:3101/fixture/attendance");
  await page.goto(`/admin/classrooms/${roomId}`);
  await page.getByLabel("Classroom code", { exact: true }).fill("A-RENAMED");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A-RENAMED", exact: true }),
  ).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByTestId("summary-open-classes")).toHaveText("1");
  await page
    .getByRole("button", { name: "Close open class", exact: true })
    .click();
  await page.getByLabel("Closure reason", { exact: true }).fill(" ");
  await page
    .getByRole("button", { name: "Confirm class closure", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "1–1000",
  );
  await page
    .getByLabel("Closure reason", { exact: true })
    .fill("Teacher asked the office to close the class");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page
    .getByRole("button", { name: "Confirm class closure", exact: true })
    .click();
  await expect(page.getByTestId("summary-open-classes")).toHaveText("0");
  await expect(
    page
      .locator('p[role="status"]')
      .filter({ hasText: "A-OLD (recorded room code)" }),
  ).toBeVisible();
  const room = await (
    await context.request.get(root + `admin/classrooms/${roomId}`)
  ).json();
  expect(room.code).toBe("A-RENAMED");
});
test("inactive teacher recovery finds a prior-day class and preserves inactivity", async ({
  page,
  request,
  context,
}) => {
  await request.post("http://127.0.0.1:3101/fixture/attendance");
  await page.goto(`/admin/teachers/${inactiveId}`);
  await page
    .getByRole("link", { name: "Recover open class", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Class recovery", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Teacher 12 · T-012 · Inactive/)).toBeVisible();
  await page
    .getByRole("button", { name: "Close open class", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("does not backdate");
  await page
    .getByLabel("Closure reason", { exact: true })
    .fill("Inactive teacher could not close yesterday’s class");
  await page
    .getByRole("button", { name: "Confirm class closure", exact: true })
    .click();
  await expect(page.getByText(/No open classes were found/)).toBeVisible();
  await expect(
    page
      .locator('p[role="status"]')
      .filter({ hasText: "A-OLD (recorded room code)" }),
  ).toBeVisible();
  const teacher = await (
    await context.request.get(root + `teachers/${inactiveId}`)
  ).json();
  expect(teacher.active).toBe(false);
});
test("competing and uncertain class closures refetch without automatic replay", async ({
  page,
  request,
}) => {
  await request.post("http://127.0.0.1:3101/fixture/attendance");
  await page.goto(`/admin/teachers/${inactiveId}/recovery`);
  await page
    .getByRole("button", { name: "Close open class", exact: true })
    .click();
  await page
    .getByLabel("Closure reason", { exact: true })
    .fill("Manual recovery");
  await request.post("http://127.0.0.1:3101/fixture/closure-conflict");
  await page
    .getByRole("button", { name: "Confirm class closure", exact: true })
    .click();
  await expect(
    page.locator('p[role="status"]').filter({ hasText: "already closed" }),
  ).toBeVisible();
  await expect(page.getByText(/No open classes were found/)).toBeVisible();
  await page.goto("/admin");
  await page
    .getByRole("button", { name: "Close open class", exact: true })
    .click();
  await page
    .getByLabel("Closure reason", { exact: true })
    .fill("Another recovery");
  await request.post("http://127.0.0.1:3101/fixture/closure-ambiguous");
  await page
    .getByRole("button", { name: "Confirm class closure", exact: true })
    .click();
  await expect(page.getByTestId("summary-open-classes")).toHaveText("0");
  await expect(
    page
      .locator('p[role="status"]')
      .filter({ hasText: "may already have been saved" }),
  ).toBeVisible();
  const stats = await (
    await request.get("http://127.0.0.1:3101/fixture/stats")
  ).json();
  expect(stats.closureAttempts).toBe(2);
});
test("classroom and recovery gateway reject unsafe payloads, keys, dates and missing proof", async ({
  context,
  page,
}) => {
  const api = context.request;
  const session = await (await api.get(root + "auth/me")).json();
  const headers = {
    Origin: "http://localhost:3100",
    "X-CSRF-Token": session.csrf_token,
  };
  expect(
    (
      await api.put(root + `admin/classrooms/${roomId}`, {
        headers,
        data: { code: "x" },
      })
    ).status(),
  ).toBe(405);
  expect(
    (
      await api.patch(root + `admin/classrooms/${roomId}`, {
        headers,
        data: { name: null },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await api.delete(root + `admin/classrooms/${roomId}`, {
        headers,
        data: { cascade: true },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await api.post(root + "admin/classrooms", {
        headers,
        data: { code: "x", active: false },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await api.get(root + "admin/classrooms", {
        headers: { "X-Admin-Key": "never" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await api.post(
        root + "admin/sessions/44444444-4444-4444-8444-000000000001/end",
        { headers, data: { reason: "x", ended_at: "yesterday" } },
      )
    ).status(),
  ).toBe(400);
  expect(
    (
      await api.post(
        root + "admin/sessions/44444444-4444-4444-8444-000000000001/end",
        { data: { reason: "x" } },
      )
    ).status(),
  ).toBe(403);
  expect(
    (
      await api.get(
        root +
          `attendance/teachers/${inactiveId}?from=2024-01-01&to=2025-01-01`,
      )
    ).status(),
  ).toBe(400);
  await page.goto("/admin/classrooms/not-a-uuid");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});

test("admin creates, edits, deactivates, reactivates and deletes a subject", async ({
  page,
}) => {
  await page.goto("/admin/subjects");
  await page.getByLabel("Code", { exact: true }).fill("ROLE-MATH");
  await page.getByLabel("Subject name", { exact: true }).fill("Math");
  await page.getByRole("button", { name: "Add subject", exact: true }).click();
  const row = page
    .getByRole("row")
    .filter({ has: page.getByLabel("ROLE-MATH code") });
  await expect(row).toBeVisible();
  await page.getByLabel("ROLE-MATH name").fill("Mathematics");
  await row.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("ROLE-MATH name")).toHaveValue("Mathematics");
  await row.getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(
    row.getByRole("cell", { name: "Inactive", exact: true }),
  ).toBeVisible();
  await row.getByRole("button", { name: "Activate", exact: true }).click();
  await expect(
    row.getByRole("cell", { name: "Active", exact: true }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(row).toHaveCount(0);
});
