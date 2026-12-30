import { test, expect } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:3101/fixture/reset");
});
test("Lao preference survives login and reload and preserves entered data", async ({
  page,
  context,
}) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("fixture passphrase for test");
  await page.getByLabel("Language", { exact: true }).selectOption("lo");
  await expect(page.locator("html")).toHaveAttribute("lang", "lo");
  await expect(page.getByLabel("ອີເມວ", { exact: true })).toHaveValue(
    "fixture@example.test",
  );
  await expect(
    page.getByRole("heading", { name: "ເຂົ້າບັນຊີຂອງທ່ານ" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "ເຂົ້າລະບົບ", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "ພາບລວມໂຮງຮຽນ" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "lo");
  const preference = (await context.cookies()).find(
    (cookie) => cookie.name === "goodhands_language",
  );
  expect(preference?.path).toBe("/");
  expect(preference?.value).toBe("lo");
  await page.goto("/admin/subjects");
  await page.getByLabel("ລະຫັດ", { exact: true }).fill("LAO-MATH");
  await page.getByLabel("ຊື່ວິຊາ", { exact: true }).fill("ຄະນິດສາດ");
  await page.getByRole("button", { name: "ເພີ່ມວິຊາ", exact: true }).click();
  await expect(page.getByLabel("ຊື່ LAO-MATH")).toHaveValue("ຄະນິດສາດ");
  await page.screenshot({
    path: "/tmp/goodhands-admin-lao.png",
    fullPage: true,
  });
  await page.getByLabel("ພາສາ", { exact: true }).selectOption("en");
  await expect(
    page.getByRole("heading", { name: "Subjects", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("LAO-MATH name")).toHaveValue("ຄະນິດສາດ");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
