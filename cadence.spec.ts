import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("Personal tracking", async ({ page: p }) => {
  p.setDefaultTimeout(4000);
  await p.goto("http://localhost:5173");
  await expect(p.locator("article svg.recharts-surface")).toHaveCount(6);
  await p.waitForTimeout(500);
  await p.screenshot({ path: "test-results/dashboard.png" });
  await p.getByText("Demo · Start tracking").click();
  await expect(p.getByText("View demo")).toBeVisible();
  await p.getByText("New tracker").click();
  await p
    .getByRole("button", { name: "Magnesium", exact: true })
    .first()
    .click();
  await p.getByText("Create tracker").click();
  await p.getByTitle("Log Magnesium").click();
  await p.getByPlaceholder("Amount to add").fill("50");
  await p.getByText("Save entry").click();
  await p.reload();
  await expect(p.locator("article").last()).toContainText("50");
  await p.setViewportSize({ width: 390, height: 844 });
  expect(await p.evaluate(() => document.body.scrollWidth)).toBe(390);
  await p.getByText("History", { exact: true }).click();
  await expect(p.getByText("50 mg")).toBeVisible();
});
