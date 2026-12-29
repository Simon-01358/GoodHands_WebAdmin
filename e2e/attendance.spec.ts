import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const api = "/admin/api/backend/v1/";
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
  await request.post("http://127.0.0.1:3101/fixture/attendance");
});
test("dashboard derives active-roster totals and queue identifies teachers beyond the first registry page", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(page.getByTestId("summary-active-teachers")).toHaveText("69");
  await expect(page.getByTestId("summary-pending-arrivals")).toHaveText("2");
  await expect(page.getByTestId("summary-confirmed-arrivals")).toHaveText("2");
  await expect(page.getByTestId("summary-open-classes")).toHaveText("1");
  await expect(
    page.getByRole("heading", { name: "1 stale open class" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Review pending arrivals" }).click();
  await expect(
    page.getByRole("heading", { name: "Teacher 61", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Teacher 12", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Pending arrivals · 3" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("arrivals-mobile.png"),
    fullPage: true,
  });
});
test("physical confirmation updates the queue and dashboard while rejection needs a reason", async ({
  page,
  context,
}) => {
  await page.goto("/admin/arrivals");
  await page
    .getByRole("button", {
      name: "Confirm arrival for Teacher 61",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", { name: "Confirm verified arrival" }),
  ).toBeDisabled();
  await page.getByRole("checkbox").check();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Confirm verified arrival" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Pending arrivals · 2" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reject arrival for Teacher 1", exact: true })
    .click();
  await page.getByLabel("Rejection reason", { exact: true }).fill("   ");
  await page.getByRole("button", { name: "Reject with reason" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "1–1000",
  );
  await page
    .getByLabel("Rejection reason", { exact: true })
    .fill("Please check with the office");
  await page.getByRole("button", { name: "Reject with reason" }).click();
  await expect(
    page.getByRole("heading", { name: "Pending arrivals · 1" }),
  ).toBeVisible();
  await page.getByLabel("Arrival status").selectOption("rejected");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(
    page.getByText("Please check with the office", { exact: true }),
  ).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByTestId("summary-pending-arrivals")).toHaveText("0");
  await expect(page.getByTestId("summary-confirmed-arrivals")).toHaveText("3");
  const headers = await context.request.get(api + "attendance/daily");
  expect(headers.headers()["cache-control"]).toBe("no-store");
});
test("competing and ambiguous decisions refetch state without replaying mutations", async ({
  page,
  request,
}) => {
  await page.goto("/admin/arrivals");
  await page
    .getByRole("button", { name: "Confirm arrival for Teacher 1", exact: true })
    .click();
  await page.getByRole("checkbox").check();
  await request.post("http://127.0.0.1:3101/fixture/compete");
  await page.getByRole("button", { name: "Confirm verified arrival" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "already confirmed",
  );
  await expect(
    page.getByRole("button", { name: "Confirm verified arrival" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Confirm arrival for Teacher 61",
      exact: true,
    })
    .click();
  await page.getByRole("checkbox").check();
  await request.post("http://127.0.0.1:3101/fixture/ambiguous");
  await page.getByRole("button", { name: "Confirm verified arrival" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "may already have been saved",
  );
  await expect(
    page.getByRole("button", { name: "Confirm verified arrival" }),
  ).toBeDisabled();
  const stats = await (
    await request.get("http://127.0.0.1:3101/fixture/stats")
  ).json();
  expect(stats.decisionAttempts).toBe(2);
});
test("offline and read failures pause decisions and can recover by refresh", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/admin/arrivals");
  await expect(
    page.getByRole("heading", { name: "Teacher 61", exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/You’re offline/)).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Confirm arrival for Teacher 61",
      exact: true,
    }),
  ).toBeDisabled();
  await context.setOffline(false);
  await expect(
    page.getByRole("button", {
      name: "Confirm arrival for Teacher 61",
      exact: true,
    }),
  ).toBeEnabled();
  await request.post("http://127.0.0.1:3101/fixture/fail-queue");
  await page
    .getByRole("button", { name: "Refresh queue", exact: true })
    .click();
  await expect(
    page.locator('p[role="alert"]').filter({ hasText: "paused" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Confirm arrival for Teacher 61",
      exact: true,
    }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Refresh queue", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Confirm arrival for Teacher 61",
      exact: true,
    }),
  ).toBeEnabled();
});
test("attendance filters and gateway enforce date, status, identity and mutation boundaries", async ({
  page,
  context,
}) => {
  await page.goto("/admin/arrivals?date=2026-02-30");
  await expect(page.locator('p[role="alert"]')).toContainText(
    "valid school date",
  );
  await page.goto("/admin/arrivals?date=2000-01-01&status=confirmed");
  await expect(
    page.getByRole("heading", { name: "No confirmed arrivals" }),
  ).toBeVisible();
  const request = context.request;
  const id = "33333333-3333-4333-8333-000000000001";
  expect((await request.get(api + "admin/arrivals?status=all")).status()).toBe(
    400,
  );
  expect((await request.get(api + "admin/arrivals?limit=50")).status()).toBe(
    400,
  );
  expect(
    (
      await request.get(
        api + "attendance/daily?date=2026-12-07&date=2026-12-08",
      )
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.get(api + "attendance/daily", {
        headers: { "X-Admin-Key": "never" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(api + `admin/arrivals/${id}/confirm`, {
        headers: { Origin: "http://localhost:3100" },
      })
    ).status(),
  ).toBe(403);
  expect((await request.post(api + `admin/arrivals/${id}/undo`)).status()).toBe(
    404,
  );
  expect(
    (await request.get(api + `admin/arrivals/${id}/reject`)).status(),
  ).toBe(405);
  const session = await (await request.get(api + "auth/me")).json();
  const headers = {
    Origin: "http://localhost:3100",
    "X-CSRF-Token": session.csrf_token,
  };
  expect(
    (
      await request.post(api + `admin/arrivals/${id}/reject`, {
        headers,
        data: { reason: "test", actor: "admin" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(api + `admin/arrivals/${id}/confirm`, {
        headers,
        data: { confirmed_at: "yesterday" },
      })
    ).status(),
  ).toBe(400);
});
