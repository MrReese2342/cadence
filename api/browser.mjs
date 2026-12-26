import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect } from "@playwright/test";
import { withDashboard } from "./dashboard.mjs";
import { inSandbox } from "./sandbox.mjs";
import { trackingStore } from "./store.ts";

await test("React dashboard with Express and PostgreSQL", async (t) => {
  await inSandbox(async (pool, sessions) => {
    const [other] = sessions.values();
    let db;
    await withDashboard(pool, "temporary", 0, async (url) => {
      const browser = await chromium.launch({ channel: "msedge" });
      try {
        const page = await browser.newPage();
        page.setDefaultTimeout(8000);
        const errors = [];
        const requests = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("request", (req) => {
          if (req.url().startsWith(url + "/api/")) requests.push(req);
        });
        const button = (name) =>
          page.getByRole("button", { name, exact: true });
        const amount = page.getByPlaceholder("Amount to add");
        const dialog = page.getByRole("dialog");
        const card = page.locator("article").filter({ hasText: "Magnesium" });

        await t.test(
          "Registration establishes a cookie and the workspace can retry a failed load",
          async () => {
            await page.addInitScript(() => {
              if (!localStorage.mode) {
                localStorage.mode = "personal";
                localStorage.setItem(
                  "cadence-personal",
                  '{"trackers":[],"entries":[]}',
                );
              }
            });
            await page.route(
              "**/api/entries",
              (route) => route.fulfill({ status: 503 }),
              { times: 1 },
            );
            await page.goto(url);
            await button("Create account").click();
            await page.getByLabel("Email address").fill("alice@example.test");
            await page.locator("#password").fill("four violet clouds dance");
            await button("Create account").click();
            await expect(page.getByRole("alert")).toBeVisible();
            const result = await pool.query(
              "SELECT account_id FROM cadence.credentials WHERE email='alice@example.test'",
            );
            db = trackingStore(pool, result.rows[0].account_id);
            await expect(page.getByRole("alert")).toBeVisible();
            await expect(button("New tracker")).toHaveCount(0);
            await button("Try again").click();
            await expect(page.locator("article")).toHaveCount(6);
            await expect(button("Temporary API")).toBeVisible();
            const noHeader = await fetch(url + "/api/entries");
            assert.equal(noHeader.status, 403);
            const foreign = await fetch(url + "/api/entries", {
              headers: {
                "X-Cadence-Client": "dashboard",
                Origin: "https://example.com",
              },
            });
            assert.equal(foreign.status, 403);
          },
        );

        await t.test(
          "Tracker creation uses the returned ID and trimmed server value",
          async () => {
            await button("New tracker").click();
            await button("Magnesium").first().click();
            await page.getByPlaceholder("e.g. Magnesium").fill(" Magnesium ");
            await button("Create tracker").click();
            await expect(
              page.getByTitle("Log Magnesium", { exact: true }),
            ).toBeVisible();
            const tracker = (await db.trackers()).find(
              (t) => t.name === "Magnesium",
            );
            assert.ok(tracker?.id);
            await page.getByTitle("Edit Magnesium").click();
            await page.getByLabel("Goal (optional)").fill("200");
            await button("Save changes").click();
            await expect(card).toContainText("200 mg");
            assert.equal((await db.tracker(tracker.id)).goal, 200);
          },
        );

        await t.test(
          "A rejected write keeps the form and a pending write cannot be submitted twice",
          async () => {
            await page.getByTitle("Log Magnesium").click();
            await amount.fill("50");
            // Keep the draft valid but make the first request invalid on the wire.
            await page.route(
              "**/api/entries",
              (route) =>
                route.continue({
                  postData: JSON.stringify({
                    ...route.request().postDataJSON(),
                    value: 0,
                  }),
                }),
              { times: 1 },
            );
            await button("Save entry").click();
            await expect(page.getByRole("alert")).toContainText("value");
            await expect(amount).toHaveValue("50");
            assert.deepEqual(await db.entries({}), []);

            let release;
            const waiting = new Promise((resolve) => {
              release = resolve;
            });
            await page.route(
              "**/api/entries",
              async (route) => {
                await waiting;
                await route.continue();
              },
              { times: 1 },
            );
            try {
              await button("Save entry").click();
              await expect(button("Save entry")).toBeDisabled();
              await page.keyboard.press("Escape");
              await expect(dialog).toBeVisible();
            } finally {
              release();
            }
            await expect(dialog).toHaveCount(0);
            await expect(card.locator(".value")).toContainText("50 / 200 mg");
            assert.equal((await db.entries({})).length, 1);
          },
        );

        await t.test(
          "Split logs survive refresh, update Insights and can be edited in History",
          async () => {
            await page.getByTitle("Log Magnesium").click();
            await amount.fill("30.25");
            await button("Save entry").click();
            await expect(card.locator(".value")).toContainText(
              "80.25 / 200 mg",
            );
            await page.reload();
            await expect(card.locator(".value")).toContainText(
              "80.25 / 200 mg",
            );
            await card.locator(".name").click();
            await expect(page.locator(".stats")).toContainText("80.25 mg");
            await button("History").click();
            await button("30.25 mg").click();
            await amount.fill("40");
            await button("Save entry").click();
            await expect(button("40 mg")).toBeVisible();
            const entries = await db.entries({});
            assert.deepEqual(entries.map((e) => e.value).sort(), [40, 50]);
            await button("40 mg").click();
            page.once("dialog", (d) => d.accept());
            await button("Delete entry").click();
            await expect(button("40 mg")).toHaveCount(0);
            assert.equal((await db.entries({})).length, 1);
          },
        );

        await t.test(
          "Deleting a tracker clears its logs and leaves browser records alone",
          async () => {
            await page.setViewportSize({ width: 375, height: 812 });
            await button("Dashboard").click();
            await expect(card.locator(".value")).toContainText("50 / 200 mg");
            assert.equal(
              await page.evaluate(() => document.body.scrollWidth),
              375,
            );
            await button("Temporary API").click();
            await expect(dialog).toContainText("Stopping the server");
            await expect(button("Export backup")).toBeVisible();
            await expect(dialog.locator('input[type="file"]')).toHaveCount(0);
            await page.getByTitle("Close").click();
            await page.getByTitle("Edit Magnesium").click();
            page.once("dialog", (d) => d.accept());
            await button("Delete tracker").click();
            await expect(card).toHaveCount(0);
            await page.reload();
            await expect(page.locator("article")).toHaveCount(6);
            await button("History").click();
            await expect(page.getByText("No entries yet.")).toBeVisible();
            assert.deepEqual(await db.entries({}), []);
            assert.deepEqual(await trackingStore(pool, other).entries({}), []);
            assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), {
              mode: "personal",
              "cadence-personal": '{"trackers":[],"entries":[]}',
            });
            for (const req of requests) {
              assert.equal(req.headers().authorization, undefined);
              if (req.postData()) {
                const body = req.postDataJSON();
                assert.equal("id" in body || "account_id" in body, false);
              }
            }
            assert.deepEqual(errors, []);
          },
        );
        await t.test("Sign out, reload and sign in on mobile", async () => {
          await page.getByTitle("Settings").click();
          await button("Sign out").click();
          await expect(button("Sign in")).toBeVisible();
          await page.reload();
          await expect(button("Sign in")).toBeVisible();
          await page.getByLabel("Email address").fill("ALICE@example.test");
          await page.locator("#password").fill("four violet clouds dance");
          await button("Sign in").click();
          await expect(page.locator("article")).toHaveCount(6);
          assert.deepEqual(errors, []);
        });
      } finally {
        await browser.close();
      }
    });
  });
});
