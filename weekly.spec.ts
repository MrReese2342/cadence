import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("weekly export matches the chosen highlights and dimensions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto("http://localhost:5173/app");
  await page.getByText("Share week", { exact: true }).click();
  const preview = page.locator(".week-preview img");
  await page.getByTitle("Previous week").click();
  await expect(preview).toHaveJSProperty("naturalHeight", 1350);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/card-editor.png" });
  await page.getByLabel("Card title").fill("Small steps, every day");
  await page.getByText("Afterglow").click();
  await page.getByText("Story · 9:16").click();
  await page.locator(".week-choices button").first().click();
  await page.getByLabel("Show daily bars").uncheck();
  await expect(preview).toHaveJSProperty("naturalHeight", 1920);
  await expect(preview).toHaveAttribute("alt", /^Small steps/);
  await expect(preview).not.toHaveAttribute("alt", /Steps/);
  await page.getByTitle("Previous week").click();
  await expect(page.locator(".week-choices button").first()).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(preview).toHaveJSProperty("naturalHeight", 1920);
  const download = page.waitForEvent("download");
  await page.getByText("Download PNG").click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Cadence-.*\.png$/);
  const bytes = await (await file.createReadStream()).toArray();
  const png = Buffer.concat(bytes);
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBe(1920);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(400);
  await page
    .locator(".week-result")
    .screenshot({ path: "test-results/card-mobile.png" });
  expect(
    await page
      .locator("dialog")
      .evaluate((n) => n.scrollWidth <= n.clientWidth),
  ).toBe(true);
  for (const b of await page
    .locator(".week-choices [aria-pressed=true]")
    .all()
    .then((list) => list.reverse()))
    await b.click();
  await expect(page.getByText("Download PNG")).toBeDisabled();
});
test("week boundaries, fractional totals and empty weeks", async ({ page }) => {
  await page.addInitScript(() => {
    const tracker = {
      id: "custom",
      name: "Water",
      unit: "L",
      goal: 2,
      weekly: false,
      bar: false,
      color: "#73edc4",
      icon: 3,
    };
    const entries = [
      "2025-12-28",
      "2025-12-29",
      "2025-12-29",
      "2026-01-04",
      "2026-01-05",
    ].map((date, i) => ({
      id: String(i),
      tracker: tracker.id,
      date,
      value: [10, 0.1, 0.2, 0.5, 20][i],
    }));
    localStorage.setItem(
      "cadence-demo",
      JSON.stringify({ trackers: [tracker], entries }),
    );
  });
  await page.goto("http://localhost:5173/app");
  await page.getByLabel("Dashboard date").fill("2026-01-02");
  await page.locator(".week-open").click();
  await expect(page.locator(".week-preview img")).toHaveAttribute(
    "alt",
    /Water 0.8 L/,
  );
  await page.getByTitle("Previous week").click();
  await expect(page.locator(".week-preview img")).toHaveAttribute(
    "alt",
    /Water 10 L/,
  );
  await page.getByTitle("Previous week").click();
  await expect(page.getByText("Download PNG")).toBeDisabled();
  await expect(page.locator(".week-preview img")).toHaveCount(0);
});
test("French card on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.addInitScript(() =>
    localStorage.setItem("cadence.language", "fr"),
  );
  await page.goto("http://localhost:5173/app");
  await page.locator(".week-open").click();
  await page.getByText("Clair de lune").click();
  await expect(page.locator(".week-preview img")).toHaveJSProperty(
    "naturalWidth",
    1080,
  );
  expect(
    await page
      .locator("dialog")
      .evaluate((n) => n.scrollWidth <= n.clientWidth),
  ).toBe(true);
});
