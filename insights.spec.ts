import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("Explore Insights on desktop and mobile", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.goto("http://localhost:5173/app");
  await page.getByRole("button", { name: "Insights" }).click();
  await expect(page.getByText("Current streak")).toBeVisible();
  if (
    (await page.locator(".stats strong").first().innerText()).startsWith("0 ")
  )
    await expect(page.getByText("No active streak")).toBeVisible();
  await expect(page.locator(".bucket")).toHaveCount(2);
  await expect(page.locator(".finding")).toContainText("Reading");
  await page.getByLabel("Range", { exact: true }).selectOption("30");
  await page.getByLabel("Comparison tracker").selectOption("18");
  await expect(page.getByText(/of 30 complete weeks/)).toBeVisible();
  await expect(page.locator(".bucket")).toHaveCount(2);
  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/insights.png", fullPage: true });
  await page.getByLabel("Trend tracker").selectOption("18");
  await expect(page.locator(".cells button")).toHaveCount(52);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator(".cells button").first().click();
  await expect(page.locator("output")).toContainText("Week of");
  await expect
    .poll(() => page.evaluate(() => document.body.scrollWidth))
    .toBe(375);
});
