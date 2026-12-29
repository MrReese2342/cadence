import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("French step averages round to whole steps while litres retain decimals", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-28T12:00:00"));
  await page.addInitScript(() => {
    localStorage.setItem("cadence.language", "fr");
    const base = { weekly: false, bar: false, color: "#73edc4" };
    const trackers = [
      {
        ...base,
        id: "walk",
        name: "Marche",
        unit: "pas",
        goal: 10000,
        icon: 0,
      },
      { ...base, id: "water", name: "Eau", unit: "L", goal: 2, icon: 3 },
    ];
    const entries = [2000, 3000, 8900, 3700, 1800, 1500, 4200, 2707].flatMap(
      (value, i) =>
        trackers.map(({ id }, j) => ({
          id: id + i,
          tracker: id,
          date: "2026-12-" + (21 + i),
          value: j ? 1.5 : value,
        })),
    );
    localStorage.setItem("cadence-demo", JSON.stringify({ trackers, entries }));
  });
  await page.goto("http://localhost:5173/app");
  await page.getByRole("button", { name: "Analyses" }).click();
  const average = page.locator(".stats strong").last();
  await expect(average).toHaveText("3 476 pas", { timeout: 5000 });
  await page.getByLabel("Suivi à analyser").selectOption("water");
  await expect(average).toHaveText("1,5 L");
});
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
