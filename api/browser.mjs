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
            await expect(
              page.getByRole("heading", { name: "Find your rhythm." }),
            ).toBeVisible();
            await page.getByRole("link", { name: "Try the preview" }).click();
            const stepsGoal = page.getByRole("progressbar", {
              name: "Steps — Daily goal",
            });
            await expect(stepsGoal).toHaveAttribute("aria-valuenow", "82");
            await page.getByRole("button", { name: "Add 500 steps" }).click();
            await expect(stepsGoal).toHaveAttribute("aria-valuenow", "87");
            await expect(page.locator(".sample-card").first()).toContainText(
              "8,740",
            );
            await page.getByRole("button", { name: "History" }).click();
            await expect(page.locator(".sample-history").first()).toContainText(
              "8,740 steps",
            );
            await page.getByRole("button", { name: "Reset preview" }).click();
            await expect(page.locator(".sample-card").first()).toContainText(
              "8,240",
            );
            await page
              .getByRole("link", { name: "Get started free" })
              .first()
              .click();
            await expect(page).toHaveURL(url + "/register");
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
            await button("Skip and use defaults").click();
            await expect(page.locator("article")).toHaveCount(9);
            await expect(page.getByTitle("Log Home cooking")).toBeVisible();
            await expect(
              page.getByTitle("Log Time with loved ones"),
            ).toBeVisible();
            await expect(
              page
                .locator(".goal-group")
                .filter({ hasText: /Coding|Magnesium|Protein|TV shows/ }),
            ).toHaveCount(0);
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
            await page.getByText("More ideas").click();
            await button("Magnesium").first().click();
            await page.getByPlaceholder("e.g. Stretching").fill(" Magnesium ");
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
            await expect(page.locator("article")).toHaveCount(9);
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
        await t.test(
          "Mobile icons, fractional goals and water amounts survive reload",
          async () => {
            await button("Dashboard").click();
            await page.getByTitle("Edit Exercise").click();
            await expect(button("Use Strength icon")).toHaveAttribute(
              "aria-pressed",
              "true",
            );
            await button("More icons").click();
            const images = dialog.locator(".tracker-icons img");
            await expect(images).toHaveCount(33);
            await expect
              .poll(() =>
                images.evaluateAll(
                  (nodes) =>
                    new Set(
                      nodes
                        .filter((img) => img.naturalWidth)
                        .map((img) => img.src),
                    ).size,
                ),
              )
              .toBe(33);
            await button("Use Time with loved ones icon").click();
            await button("Coral").click();
            await button("Save changes").click();
            await expect(dialog).toBeHidden();
            await page.getByTitle("Edit Water").click();
            const goal = page.getByLabel("Goal (optional)");
            await goal.clear();
            await goal.pressSequentially("0,75");
            await button("Save changes").click();
            await expect(dialog).toBeHidden();
            await page.getByTitle("Log Water").click();
            await amount.pressSequentially("0");
            await expect(amount).toHaveValue("0");
            await button("Save entry").click();
            await expect(dialog).toBeVisible();
            await amount.pressSequentially(".5");
            await expect(amount).toHaveValue("0.5");
            await button("Save entry").click();
            await expect(dialog).toBeHidden();
            await page.getByTitle("Log Water").click();
            await button("250 mL").click();
            await expect(amount).toHaveValue("0.25");
            await amount.fill("0,25");
            await button("Save entry").click();
            await expect(dialog).toBeHidden();
            await page.reload();
            await expect(
              page
                .locator("article")
                .filter({ hasText: "Water" })
                .locator(".value"),
            ).toContainText("0.75 / 0.75 L");
            await page.getByTitle("Edit Exercise").click();
            await expect(
              button("Use Time with loved ones icon"),
            ).toHaveAttribute("aria-pressed", "true");
            await expect(button("Coral")).toHaveAttribute(
              "aria-pressed",
              "true",
            );
            await page.getByTitle("Close").click();
            await button("History").click();
            await expect(
              page.getByText("0.5 L", { exact: true }),
            ).toBeVisible();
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
          await expect(page.locator("article")).toHaveCount(9);
          assert.deepEqual(errors, []);
        });
        await t.test(
          "French onboarding, goal review, walkthrough and language persistence",
          async () => {
            const french = await browser.newPage({
              locale: "fr-FR",
              viewport: { width: 375, height: 812 },
            });
            french.setDefaultTimeout(7500);
            const click = (name) =>
              french.getByRole("button", { name, exact: true }).click();
            await french.goto(url);
            await french
              .getByRole("link", { name: "Se connecter", exact: true })
              .first()
              .click();
            await expect(french.locator("html")).toHaveAttribute("lang", "fr");
            await click("Passer au mode clair");
            await expect(french.locator("html")).toHaveCSS(
              "color-scheme",
              "light",
            );
            await french.screenshot({
              path: "test-results/light-login.png",
              animations: "disabled",
            });
            await click("Créer un compte");
            await french
              .getByLabel("Adresse e-mail")
              .fill("bienvenue@example.test");
            await french.locator("#password").fill("four violet clouds dance");
            await click("Créer un compte");
            const sounds = french.locator(".setup-sound");
            await expect(
              french.getByTitle("Passer au mode sombre"),
            ).toBeVisible();
            await expect(sounds).toHaveAttribute("aria-pressed", "true");
            await sounds.click();
            await expect(sounds).toHaveAttribute("aria-pressed", "false");
            await expect(french.locator(".interest-grid")).not.toContainText(
              /Programmation|Magnésium/,
            );
            await expect(french.locator(".interest-grid")).toContainText(
              "Repas maison",
            );
            await french.getByRole("button", { name: /^Sport/ }).click();
            await french.screenshot({
              path: "test-results/welcome-fr.png",
              fullPage: true,
            });
            await click("Suivant");
            await french
              .getByRole("button", { name: /^Commencer doucement/ })
              .click();
            await click("Suivant");
            await expect(french.getByLabel("Objectif pour Pas")).toHaveValue(
              "5000",
            );
            await french.getByLabel("Objectif pour Pas").fill("4200");
            await french.getByRole("checkbox", { name: /Exercice/ }).uncheck();
            await click("Ajouter les suivis");
            await expect(french.locator("article")).toHaveCount(1);
            await expect(french.locator("#weekly")).toHaveCount(0);
            await expect(french.locator("#daily")).toBeVisible();
            await expect(french.locator("article")).toContainText("4 200");
            await french.getByTitle("Saisir pour Pas").click();
            await french.getByPlaceholder("Quantité à ajouter").fill("42");
            await click("Enregistrer");
            await expect(french.locator("aside")).toContainText(
              "Suivez vos progrès",
            );
            await expect(french.locator(".liquid")).toHaveAttribute(
              "aria-valuenow",
              "1",
            );
            await click("Pas");
            await expect(french.locator("aside")).toContainText(
              "Prenez du recul",
            );
            for (const title of [
              "Remontez le temps",
              "Corrigez une saisie",
              "Ajustez vos objectifs",
              "Personnalisez",
            ]) {
              await click("Suivant");
              await expect(french.locator("aside")).toContainText(title);
            }
            await click("Terminer");
            await click("Analyses");
            await expect(
              french.getByText("Série en cours", { exact: true }),
            ).toBeVisible();
            await french.screenshot({
              path: "test-results/insights-fr.png",
              fullPage: true,
            });
            assert.equal(
              await french.evaluate(() => document.body.scrollWidth),
              375,
            );
            await french.getByTitle("Paramètres").click();
            await french.getByLabel("Langue").selectOption("en");
            await french.reload();
            await expect(french.locator("article")).toContainText("Steps");
            await expect(french.locator("html")).toHaveCSS(
              "color-scheme",
              "light",
            );
            await expect(french.locator("article")).toContainText("42 / 4,200");
            await expect(french.locator("article")).toHaveCount(1);
            await french.getByTitle("Settings").click();
            await click("Switch to dark mode");
            await expect(french.locator("html")).toHaveCSS(
              "color-scheme",
              "dark",
            );
            await expect(french.locator(".setup-sound")).toHaveAttribute(
              "aria-pressed",
              "false",
            );
            await click("Personalize dashboard");
            await french.getByRole("button", { name: /^Movement/ }).click();
            await french.getByRole("button", { name: /^Music/ }).click();
            await click("Next");
            await expect(french.locator(".setup-picks")).toHaveCount(0);
            await click("Next");
            await expect(french.getByLabel("Goal for Steps")).toHaveCount(0);
            await french
              .getByLabel("Unit for Exercise", { exact: true })
              .selectOption("hours");
            await french.getByLabel("Goal for Exercise").fill("3.5");
            await french.getByLabel("Frequency for Exercise").selectOption("0");
            await french
              .getByLabel("Unit for Music practice", { exact: true })
              .selectOption("custom");
            await french
              .getByLabel("Custom unit for Music practice")
              .fill("songs");
            await click("Back");
            await click("Next");
            await expect(french.getByLabel("Goal for Exercise")).toHaveValue(
              "3.5",
            );
            await expect(
              french.getByLabel("Custom unit for Music practice"),
            ).toHaveValue("songs");
            await click("Add trackers");
            await expect(french.locator("article")).toHaveCount(3);
            await french.reload();
            const exercise = french
              .locator("article")
              .filter({ hasText: "Exercise" });
            await expect(exercise).toContainText("3.5 hours");
            await expect(exercise).toContainText("Daily goal");
            await expect(
              french.locator("article").filter({ hasText: "Music practice" }),
            ).toContainText("songs");
            await expect(
              french.locator("article").filter({ hasText: "Steps" }),
            ).toContainText("42 / 4,200");
            await french.close();
          },
        );
      } finally {
        await browser.close();
      }
    });
  });
});
