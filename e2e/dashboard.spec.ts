import { test, expect } from "@playwright/test";

test("login, flagged week, evidence and logout", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  const capture = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: info.outputPath(name + ".png"),
      fullPage: true,
    });
  };
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await fits();
  await capture("login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("valid email");
  await page.getByLabel("Email address").fill(process.env.OWNER_EMAIL!);
  await page.getByRole("button", { name: "Show password" }).click();
  await page.getByRole("button", { name: "Hide password" }).click();
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.OWNER_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Sales overview")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Synthetic demo").first()).toBeAttached();
  const select = page.getByRole("combobox", { name: "Select week" });
  await select.selectOption({ index: 0 });
  await expect(page.getByText("Within range")).toBeVisible();
  await page.getByRole("button", { name: /Select Jun 7 .* flagged/ }).click();
  await expect(select).toHaveValue("10");
  await page.getByRole("button", { name: "Previous week" }).click();
  await select.selectOption({ index: 10 });
  await expect(page.getByText("Below expected").first()).toBeVisible();
  const milk = page.getByRole("button", { name: "Inspect Whole milk" });
  await expect(milk).toBeVisible();
  await fits();
  await page.mouse.move(0, 0);
  await capture("dashboard");
  await milk.click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("FOODS_3_001_CA_1_demo")).toBeVisible();
  await expect(panel.getByText(/Summer food fair/)).toBeVisible();
  await expect(panel.getByText("+$0.70")).toBeVisible();
  await expect(panel.locator("tbody tr")).toHaveCount(7);
  await fits();
  await capture("evidence");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "View all 12" }).click();
  await page.getByRole("button", { name: "Inspect Greek yogurt" }).click();
  await expect(panel.getByText("Missing").first()).toBeVisible();
  await panel.getByRole("button", { name: "Close evidence" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/session")).status()).toBe(401);
  expect(errors).toEqual([]);
});
