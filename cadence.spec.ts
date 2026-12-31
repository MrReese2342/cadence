import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("Personal tracking", async ({ page: p }) => {
  p.setDefaultTimeout(4000);
  await p.goto("http://localhost:5173/app");
  await expect(p.locator("article svg.recharts-surface")).toHaveCount(6);
  const daily = p.getByRole("region", { name: "Daily goals" }),
    weekly = p.getByRole("region", { name: "Weekly goals" });
  await expect(daily.locator("article")).toHaveCount(4);
  await expect(weekly.locator("article")).toHaveCount(2);
  const dailyProgress = daily.getByRole("progressbar", { name: "Daily goals" });
  const weeklyProgress = weekly.getByRole("progressbar", { name: "Weekly goals" });
  // Sleep has no target and must not dilute the daily average.
  await expect(dailyProgress).toHaveAttribute("aria-valuenow", "76");
  await expect(weeklyProgress).toHaveAttribute("aria-valuenow", "63");
  await expect(
    weekly.getByRole("progressbar", { name: /Exercise/ }),
  ).toHaveAttribute("aria-valuenow", "66");
  await expect(
    daily.getByRole("progressbar", { name: /Steps/ }),
  ).toHaveAttribute("aria-valuenow", "78");
  await expect
    .poll(() =>
      p
        .locator(".tracker-art")
        .evaluateAll(
          (images) => images.filter((img) => img.naturalWidth > 0).length,
        ),
    )
    .toBe(6);
  await p.setViewportSize({ width: 1280, height: 1350 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: "test-results/dashboard.png" });
  await p.getByText("Start tracking").click();
  await expect(dailyProgress).toHaveAttribute("aria-valuenow", "0");
  await expect(weeklyProgress).toHaveAttribute("aria-valuenow", "0");
  await expect(p.getByText("View demo")).toBeVisible();
  await p.setViewportSize({ width: 320, height: 820 });
  const create = p.getByText("New tracker", { exact: true });
  const before = await create.boundingBox();
  await create.hover();
  expect(await create.boundingBox()).toEqual(before);
  await create.click();
  await expect(p.getByText("Magnesium", { exact: true })).toBeHidden();
  await p.getByText("More ideas").click();
  await p
    .getByRole("button", { name: "Magnesium", exact: true })
    .first()
    .click();
  await p.getByText("Create tracker").click();
  await p.getByTitle("Log Magnesium").click();
  await p.getByPlaceholder("Amount to add").fill("50");
  await p.getByText("Save entry").click();
  await p.reload();
  await expect(
    daily.locator("article").filter({ hasText: "Magnesium" }),
  ).toContainText("50");
  // Five daily cards and two weekly cards must use the same dimensions.
  await expect(daily.locator("article")).toHaveCount(5);
  await expect(weekly.locator("article")).toHaveCount(2);
  for (const width of [1280, 820, 390]) {
    await p.setViewportSize({ width, height: 844 });
    const sizes = await p
      .locator("article")
      .evaluateAll((cards) =>
        cards.map((card) => [card.offsetWidth, card.offsetHeight]),
      );
    expect(sizes).toEqual(sizes.map(() => sizes[0]));
  }
  expect(await p.evaluate(() => document.body.scrollWidth)).toBe(390);
  await p.getByText("History", { exact: true }).click();
  await expect(p.getByText("50 mg")).toBeVisible();
});
