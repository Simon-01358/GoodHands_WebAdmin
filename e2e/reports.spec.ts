import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ timezoneId: "America/Los_Angeles" });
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
let today: string;
test.beforeEach(async ({ page, request }) => {
  await request.post("http://127.0.0.1:3101/fixture/reset");
  await login(page);
  await request.post("http://127.0.0.1:3101/fixture/attendance");
  const rows = await (
    await page.request.get("/admin/api/backend/v1/attendance/daily")
  ).json();
  today = rows[0].attendance_date;
});
test("daily report shows backend totals, nulls, school times and active-roster scope", async ({
  page,
}) => {
  await page.goto("/admin/reports/daily");
  const table = page.getByRole("table", { name: "Daily attendance records" });
  await expect(table).toBeVisible();
  const completed = table.getByRole("row").filter({
    has: page.getByRole("link", { name: "Teacher 2", exact: true }),
  });
  await expect(completed).toContainText("90 completed minutes");
  await expect(completed).toContainText("2 classes");
  await expect(completed).toContainText("9:00 AM");
  await expect(table).toContainText("Stale open class");
  const absent = table.getByRole("row").filter({
    has: page.getByRole("link", { name: "Teacher 4", exact: true }),
  });
  await expect(absent).toContainText("No arrival");
  await expect(absent).toContainText("Arrived: —");
  await expect(
    table.getByRole("link", { name: "Teacher 12", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("69 currently active teachers", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Asia/Vientiane", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("School date").fill("2000-01-01");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByLabel("School date")).toHaveValue("2000-01-01");
  await expect(table).toContainText("No arrival");
  await expect(table).not.toContainText("90 completed minutes");
  await page.getByRole("link", { name: "Today", exact: true }).click();
  await expect(page.getByLabel("School date")).toHaveValue(today);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(
    page.getByRole("list", { name: "Daily attendance records" }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("reports-mobile.png"),
    fullPage: true,
  });
});
test("teacher history preserves filters, paginates recorded days and supports inactive teachers", async ({
  page,
}) => {
  const id = "22222222-2222-4222-8222-000000000012";
  await page.goto(`/admin/teachers/${id}`);
  await page
    .getByRole("link", { name: "Attendance history", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Attendance history", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Teacher 12 · T-012 · Inactive/)).toBeVisible();
  await expect(
    page.getByText(/Only days with recorded arrivals appear/),
  ).toBeVisible();
  await page.getByLabel("Rows per page").selectOption("10");
  await page.getByRole("button", { name: "Find attendance records" }).click();
  await expect(page.getByText("2 recorded days on this page.")).toBeVisible();
  const url = new URL(page.url());
  url.searchParams.set("limit", "1");
  await page.goto(url.toString());
  const first = await page
    .getByRole("table")
    .getByRole("row")
    .nth(1)
    .getByRole("rowheader")
    .innerText();
  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/offset=1/);
  await expect(
    page.getByRole("table").getByRole("row").nth(1).getByRole("rowheader"),
  ).not.toHaveText(first);
  await page.getByRole("link", { name: "Previous", exact: true }).click();
  await expect(page).toHaveURL(/offset=0/);
  await expect(
    page.getByRole("link", { name: "Next", exact: true }),
  ).toHaveAttribute("href", /offset=1$/);
  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Next", exact: true }),
  ).toHaveAttribute("href", /offset=2$/);
  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(page.getByText(/No recorded days on this page/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test("report validation, read failure and offline feedback preserve the loaded snapshot", async ({
  page,
  context,
}) => {
  await page.goto("/admin/reports/daily?date=2026-02-30");
  await expect(page.locator('p[role="alert"]')).toContainText(
    "valid school date",
  );
  const id = "22222222-2222-4222-8222-000000000002";
  await page.goto(
    `/admin/teachers/${id}/history?from=2024-01-01&to=2025-01-01`,
  );
  await expect(page.locator('p[role="alert"]')).toContainText("1–366");
  await page.goto(`/admin/teachers/${id}/history?from=${today}`);
  await expect(page.locator('p[role="alert"]')).toContainText(
    "valid start and end",
  );
  await page.goto(`/admin/teachers/${id}/history`);
  await expect(page.getByRole("table")).toContainText("90 completed minutes");
  await page.route("**/api/backend/v1/attendance/teachers/**", (route) =>
    route.fulfill({
      status: 504,
      json: {
        error: {
          code: "REQUEST_TIMEOUT",
          message: "School service timed out.",
        },
      },
    }),
  );
  await page
    .getByRole("button", { name: "Refresh records", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "last loaded records" }),
  ).toBeVisible();
  await expect(page.getByRole("table")).toContainText("90 completed minutes");
  await page.unroute("**/api/backend/v1/attendance/teachers/**");
  await page
    .getByRole("button", { name: "Refresh records", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "last loaded records" }),
  ).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByText(/You’re offline/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Refresh records", exact: true }),
  ).toBeDisabled();
  await context.setOffline(false);
  await page.goto("/admin/reports/daily");
  await page.route("**/api/backend/v1/attendance/daily?**", (route) =>
    route.fulfill({
      status: 504,
      json: {
        error: {
          code: "REQUEST_TIMEOUT",
          message: "School service timed out.",
        },
      },
    }),
  );
  await page
    .getByRole("button", { name: "Refresh report", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "last loaded report" }),
  ).toBeVisible();
  await expect(page.getByRole("table")).toContainText("90 completed minutes");
});

test("report page and gateway reads require an admin session independently", async ({
  page,
  context,
}) => {
  const id = "22222222-2222-4222-8222-000000000002";
  await page.goto("/admin/reports/daily");
  await page
    .getByRole("table")
    .getByRole("link", { name: "Teacher 2", exact: true })
    .click();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue(today);
  await expect(page.getByLabel("To", { exact: true })).toHaveValue(today);
  await expect(page.getByRole("table")).toContainText("90 completed minutes");
  const classPath = `/admin/api/backend/v1/attendance/teachers/${id}/classes?from=${today}&to=${today}`;
  expect((await context.request.get(classPath + "&limit=100")).status()).toBe(
    400,
  );
  expect((await context.request.post(classPath)).status()).toBe(405);
  await context.clearCookies();
  const classes = await context.request.get(classPath);
  expect(classes.status()).toBe(401);
  expect(classes.headers()["cache-control"]).toBe("no-store");
  const daily = await context.request.get(
    "/admin/api/backend/v1/attendance/daily",
  );
  expect(daily.status()).toBe(401);
  expect(daily.headers()["cache-control"]).toBe("no-store");
  expect(
    (
      await context.request.get(
        `/admin/api/backend/v1/attendance/teachers/${id}?from=${today}&to=${today}`,
      )
    ).status(),
  ).toBe(401);
  await page.goto("/admin/reports/daily");
  await expect(page).toHaveURL(/\/login/);
  await page.goto(`/admin/teachers/${id}/history`);
  await expect(page).toHaveURL(/\/login/);
});

test("teacher period summary loads beyond the displayed page and estimates hourly pay", async ({
  page,
}) => {
  const inactive = "22222222-2222-4222-8222-000000000012";
  const prior = new Date(today + "T00:00:00Z");
  prior.setUTCDate(prior.getUTCDate() - 1);
  await page.goto(
    `/admin/teachers/${inactive}/history?from=${prior.toISOString().slice(0, 10)}&to=${today}&limit=1&offset=1`,
  );
  await expect(page.getByText("1 recorded days on this page.")).toBeVisible();
  expect(
    await page
      .getByRole("heading", { name: "Teacher period summary" })
      .evaluate((heading) => {
        const history = document.querySelector(
          'nav[aria-label="Teacher history pagination"]',
        );
        return Boolean(
          history &&
          history.compareDocumentPosition(heading) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
      }),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Load period summary", exact: true })
    .click();
  const summary = page
    .getByRole("heading", { name: "Teacher period summary" })
    .locator("..");
  await expect(
    summary.getByText("Recorded attendance days").locator(".."),
  ).toContainText("2");
  await expect(summary).toContainText("Review required: 1 open class");
  await expect(summary.getByLabel("Hourly rate")).toHaveValue("");
  await page.goto(
    `/admin/teachers/22222222-2222-4222-8222-000000000002/history?from=${today}&to=${today}`,
  );
  await page
    .getByRole("button", { name: "Load period summary", exact: true })
    .click();
  await page.getByLabel("Hourly rate").fill("10.25");
  await expect(
    page.getByRole("table", { name: "Teacher classes in selected period" }),
  ).toContainText("Assistant");
  await expect(
    page.getByRole("heading", { name: "Classes and hours by role" }),
  ).toBeVisible();
  await expect(
    page
      .locator("dt")
      .filter({ hasText: /^Teacher$/ })
      .locator(".."),
  ).toContainText("1 class · 0 h 45 min credited");
  await expect(
    page
      .locator("dt")
      .filter({ hasText: /^Assistant$/ })
      .locator(".."),
  ).toContainText("1 class · 0 h 45 min credited");
  await expect(
    page.getByRole("table", { name: "Teacher classes in selected period" }),
  ).toContainText("Mathematics");
  await expect(
    page.getByRole("table", { name: "Teacher classes in selected period" }),
  ).toContainText("English");
  await expect(
    page.getByRole("table", { name: "Teacher classes in selected period" }),
  ).toContainText("1 h 30 min");
  await expect(
    page.getByText("Estimated teaching pay: 15.38 LAK"),
  ).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.route("**/api/backend/v1/attendance/teachers/**", (route) =>
    route.fulfill({ status: 503, json: { error: { message: "Unavailable" } } }),
  );
  await page.getByRole("button", { name: "Reload period summary" }).click();
  await expect(page.getByText(/no partial totals are shown/)).toBeVisible();
  await expect(page.getByText("Estimated teaching pay: 15.38 LAK")).toHaveCount(
    0,
  );
});
