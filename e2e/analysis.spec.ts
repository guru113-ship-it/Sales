import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(process.env.OWNER_EMAIL!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.OWNER_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("button", { name: "Inspect Whole milk" }),
  ).toBeVisible();
});

test.afterEach(async ({ page }) => {
  const logout = page.getByRole("button", { name: "Sign out" });
  if (await logout.isVisible()) await logout.click();
});

test("flag navigation, method, review controls and product search", async ({
  page,
}, info) => {
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  await button("Forecast details").click();
  await expect(page.getByRole("dialog")).toContainText("1,344 product-days");
  await page.keyboard.press("Escape");
  await page.getByLabel("Chart range").selectOption("8");
  await expect(page.locator(".chart [role=button]")).toHaveCount(8);
  await button(/Flagged weeks/).click();
  await page.screenshot({ path: info.outputPath("flags.png") });
  await button(/Apr 26/)
    .last()
    .click();
  await expect(page.getByLabel("Select week")).toHaveValue("4");
  await page.reload();
  await expect(page.getByLabel("Select week")).toHaveValue("4");
  // Exercise the UI without writing a fabricated analyst judgment to the live account.
  await page.route("**/api/review", async (route) => {
    const decision = route.request().postDataJSON();
    expect(decision.week).toBe(12069);
    await route.fulfill({ json: { anomaly: decision.anomaly } });
  });
  await button(/Review week|Edit review/).click();
  const box = page.getByRole("dialog");
  const confirmed = box.getByLabel("Confirmed anomaly");
  if (await confirmed.isChecked())
    await box.getByLabel("Normal variation").check();
  else await confirmed.check();
  await button("Save review").click();
  await expect(button("Edit review")).toBeVisible();
  await button("Flagged weeks").click();
  const download = page.waitForEvent("download");
  await button("Export reviews").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("reviews.csv");
  const csv = await (await file.createReadStream()).toArray();
  expect(Buffer.concat(csv).toString()).toMatch(/"demo",12069,[01]/);
  await page.keyboard.press("Escape");
  await button("View all 12").click();
  const search = page.getByRole("searchbox");
  await search.fill("does not exist");
  await button("Clear search").click();
  await search.fill("yogurt");
  await expect(page.locator(".contributors tbody tr")).toHaveCount(1);
  await button("Inspect Greek yogurt").click();
  await expect(box).toContainText("Greek yogurt");
  await button("Close evidence").click();
  await expect(button("Inspect Greek yogurt")).toBeFocused();
});

test("retry after error, quick navigation and expired session", async ({
  page,
}) => {
  await page.route("**/api/datasets", (r) => r.abort("connectionreset"), {
    times: 1,
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Inspect Whole milk" }),
  ).toBeVisible();
  const next = page.getByRole("button", { name: "Next week" });
  await page.route(
    "**/api/breakdown?**",
    (r) =>
      r.fulfill({ status: 503, json: { detail: "Temporarily unavailable" } }),
    { times: 1 },
  );
  await next.click();
  await page.getByText("Retry", { exact: true }).click();
  await expect(page.locator(".contributors tbody tr")).toHaveCount(7);
  const select = page.getByLabel("Select week");
  await select.selectOption({ index: 0 });
  await select.selectOption({ index: 12 });
  await select.selectOption({ index: 10 });
  await expect(page.locator(".contributors tbody tr").first()).toContainText(
    "Whole milk",
  );
  await expect(page.locator(".metrics")).toContainText("5,364");
  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(other).toHaveURL(/login$/);
  await other.close();
  if (await next.isVisible()) await next.click();
  await expect(page.getByRole("alert")).toContainText("session expired");
});

test("M5 evaluation, incomplete dates and item paging", async ({
  page,
}, info) => {
  const dataset = page.getByLabel("Dataset", { exact: true });
  test.skip(
    !(await dataset.count()) ||
      !(await dataset.locator('option[value="m5-CA_1-FOODS"]').count()),
    "Needs M5 CA_1 FOODS",
  );
  await dataset.selectOption("m5-CA_1-FOODS");
  const all = page.getByRole("button", { name: "View all 1437" });
  await expect(all).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("Within range")).toBeVisible();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: info.outputPath("m5.png"), fullPage: true });
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.getByText(/Insufficient coverage/)).toBeVisible();
  await all.click();
  await expect(page.locator(".contributors tbody tr")).toHaveCount(25);
  await page.getByRole("button", { name: "Next products" }).click();
  await expect(page.locator(".pages")).toContainText("26–50");
  await page.getByRole("searchbox").fill("FOODS_1_001");
  await page.getByRole("button", { name: "Inspect FOODS_1_001" }).click();
  await expect(page.locator("dialog tbody tr")).toHaveCount(2);
  await expect(page.locator("dialog")).toContainText("d_1941");
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await dataset.selectOption("demo");
  await expect(page.locator(".metrics")).toContainText("5,364");
});
