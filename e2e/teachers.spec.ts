import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const first = "22222222-2222-4222-8222-000000000001";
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
test("registry filters, pagination, empty next page and accessible mobile list", async ({
  page,
}) => {
  await page.goto("/admin/teachers?limit=10");
  await expect(
    page.getByRole("link", { name: "View profile for Teacher 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(
    page.getByRole("link", {
      name: "View profile for Teacher 12",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Teacher activity").selectOption("true");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/active=true/);
  await expect(page).not.toHaveURL(/offset=/);
  await expect(
    page.getByRole("heading", { name: "Teachers", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("teachers-mobile.png"),
    fullPage: true,
  });
});
test("register profile, preserve input on conflicts, retry failed invitation and clear one-time link", async ({
  page,
  request,
}) => {
  await page.goto("/admin/teachers/new");
  await page.getByLabel("Employee code *", { exact: true }).fill("T-001");
  await page.getByLabel("First name *", { exact: true }).fill("New Teacher");
  await page.getByRole("button", { name: "Save teacher profile" }).click();
  await expect(
    page.locator('[role="alert"]').filter({ hasText: "already registered" }),
  ).toBeVisible();
  await expect(page.getByLabel("First name *", { exact: true })).toHaveValue(
    "New Teacher",
  );
  await page.getByLabel("Employee code *", { exact: true }).fill("T-099");
  await page.getByRole("button", { name: "Save teacher profile" }).click();
  await expect(
    page.getByRole("heading", { name: "New Teacher", exact: true }),
  ).toBeVisible();
  const profile = page.url();
  await expect(page.getByText("unconfigured", { exact: true })).toBeVisible();
  await request.post("http://127.0.0.1:3101/fixture/fail-invitation");
  await page.getByRole("button", { name: "Set up login", exact: true }).click();
  await page
    .getByLabel("Login email", { exact: true })
    .fill("new@example.test");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Issue invitation", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  expect(page.url()).toBe(profile);
  await page
    .getByRole("button", { name: "Issue invitation", exact: true })
    .click();
  await expect(page.getByLabel("Setup link", { exact: true })).toHaveValue(
    /#token=/,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const original = await page
    .getByLabel("Setup link", { exact: true })
    .inputValue();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByLabel("Setup link", { exact: true })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Replace invitation", exact: true })
    .click();
  await expect(
    page.getByText(
      "Replacing this invitation invalidates the previous setup link.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Issue replacement", exact: true }),
  ).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Issue replacement", exact: true })
    .click();
  await expect(page.getByLabel("Setup link", { exact: true })).not.toHaveValue(
    original,
  );
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await expect(page.getByLabel("Setup link", { exact: true })).toHaveCount(0);
  await expect(page.getByText("pending", { exact: true })).toBeVisible();
});
test("activity confirmation, configured/expired/inactive states, email conflict and missing resource", async ({
  page,
}) => {
  await page.goto(`/admin/teachers/${first}`);
  await expect(page.getByText("unconfigured", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Deactivate teacher", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "revokes existing teacher sessions",
  );
  await page.getByRole("button", { name: "Confirm deactivation" }).click();
  await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Set up login", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Activate teacher", exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm activation" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await page.goto(`/admin/teachers/${first.slice(0, -1)}2`);
  await expect(page.getByText("configured", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Set up login", exact: true }),
  ).toBeDisabled();
  await page.goto(`/admin/teachers/${first.slice(0, -1)}3`);
  await expect(page.getByText("expired", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Replace invitation", exact: true })
    .click();
  await page
    .getByLabel("Login email", { exact: true })
    .fill("taken@example.test");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Issue replacement", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "reserved",
  );
  await page.getByRole("button", { name: "Close dialog" }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto("/admin/teachers/not-a-uuid");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});
test("teacher gateway rejects unsupported actions, foreign credentials, missing CSRF and invalid queries", async ({
  context,
}) => {
  const api = context.request;
  const base = "/admin/api/backend/v1/";
  expect((await api.get(base + "teachers?active=false")).status()).toBe(400);
  expect((await api.get(base + "teachers?limit=10&limit=20")).status()).toBe(
    400,
  );
  expect((await api.delete(base + `teachers/${first}`)).status()).toBe(405);
  expect(
    (
      await api.patch(base + `teachers/${first}`, {
        headers: { Origin: "http://localhost:3100" },
        data: { active: false },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await api.get(base + "teachers", { headers: { "X-Admin-Key": "never" } })
    ).status(),
  ).toBe(400);
  expect(
    (await api.post(base + `admin/teachers/${first}/unknown`)).status(),
  ).toBe(404);
});
