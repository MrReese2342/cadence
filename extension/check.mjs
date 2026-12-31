import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import { withCluster } from "../database/cluster.mjs";
import { migrate } from "../database/migrate.mjs";
import { createPool } from "../build-api/api/database.js";
import { createSite, siteConfig } from "../build-api/api/site.js";

test("Popup shares the session, logs decimals and updates the open site", async () => {
  await withCluster(
    async ({ owner }) => {
      const password = randomBytes(32).toString("hex");
      await migrate(owner, password);
      const pool = createPool({ ...owner, user: "cadence_app", password });
      const origin = "http://127.0.0.1:17391";
      const app = await createSite(
        pool,
        siteConfig({ APP_ORIGIN: origin, PORT: "17391" }),
      );
      const server = app.listen(17391, "127.0.0.1");
      let browser;
      try {
        await once(server, "listening");
        const dir = resolve("release/chrome-test");
        browser = await chromium.launchPersistentContext("", {
          channel: process.env.CADENCE_BROWSER || "msedge",
          locale: "fr-FR",
          args: [
            "--headless=new",
            "--disable-extensions-except=" + dir,
            "--load-extension=" + dir,
          ],
        });
        const ext = "chrome-extension://hiicdalegadfnmkhokckadadpokhgnif";
        const popup = await browser.newPage();
        await popup.goto(ext + "/popup.html");
        await expect(popup.locator("footer a")).toHaveAttribute(
          "href",
          origin + "/login",
        );
        const headers = { Origin: origin, "X-Cadence-Client": "dashboard" };
        const register = await browser.request.post(
          origin + "/api/auth/register",
          {
            headers,
            data: {
              email: "tester@example.com",
              password: "extension-test-only",
            },
          },
        );
        assert.equal(register.status(), 201);
        const ref = (await register.json()).user.ref;
        const privileged = {
          "X-Cadence-Session": ref,
          "X-Cadence-Client": "popup",
          Origin: ext,
        };
        const store = {
          ...privileged,
          Origin: "chrome-extension://amgebkgekkmnbaglhhndgiiemppfefjc",
        };
        for (const [path, Origin] of [
          ["auth/logout", store.Origin],
          ["entries", store.Origin.slice(0, -1) + "a"],
          ["auth/logout", ext],
          ["entries", ext.slice(0, -1) + "a"],
        ]) {
          const r = await browser.request.post(origin + "/api/" + path, {
            data: {},
            headers: { ...privileged, Origin },
          });
          assert.equal(r.status(), 403);
        }
        const site = await browser.newPage();
        await site.goto(origin + "/app");
        await site.waitForSelector("article", { timeout: 5000 });
        await popup.reload();
        for (const page of [popup, site]) {
          await expect(page.locator(".coffee-link")).toHaveAttribute(
            "href",
            "https://buymeacoffee.com/webcadence",
          );
        }
        const water = popup
          .locator("article")
          .filter({ hasText: /Eau|Water/ })
          .first();
        await water.locator("[aria-expanded]").click({ timeout: 5000 });
        await water.locator("input").fill("0,5");
        const refresh = site.waitForResponse(
          (r) => r.url() === origin + "/api/entries",
          { timeout: 5000 },
        );
        await water.locator("form button").click();
        await expect(water.locator("small")).toContainText("0,5");
        assert.equal((await refresh).status(), 200);
        await expect(
          site
            .locator("article")
            .filter({ hasText: /Eau|Water/ })
            .first(),
        ).toContainText("0,5");
        await popup.reload();
        await expect(water.locator("small")).toContainText("0,5");
        await water.locator(".quick").click();
        await expect(water.locator("small")).toContainText("0,75");
        const configure = async () => {
          await water.locator("[aria-expanded]").click();
          await water
            .getByRole("button", { name: "Raccourci", exact: true })
            .click();
        };
        await configure();
        await water.locator("input").fill("0,00001");
        await expect(water.locator("form button")).toBeDisabled();
        await water.locator("input").fill("0,5");
        await popup
          .locator("body")
          .screenshot({ path: "test-results/popup.png" });
        await water.locator("form button").click();
        await expect(water.locator(".quick")).toHaveText("+0,5");
        await popup.reload();
        await expect(water.locator(".quick")).toHaveText("+0,5");
        await expect(water.locator("small")).toContainText("0,75");
        await water.locator(".quick").click();
        await expect(water.locator(".info small")).toContainText("1,25");
        await configure();
        await water.locator(".reset").click();
        await expect(water.locator(".quick")).toHaveText("+0,25");
        const readHeaders = { ...headers, "X-Cadence-Session": ref };
        const trackers = await (
          await browser.request.get(origin + "/api/quick-add", {
            headers: readHeaders,
          })
        ).json();
        const t = trackers.find((row) => row.unit === "L");
        assert.equal(t.quickAdd, null);
        const set = (unit, value, options = privileged) =>
          browser.request.put(origin + "/api/quick-add", {
            headers: options,
            data: { id: t.id, unit, value },
          });
        assert.equal((await set("L", 0)).status(), 400);
        assert.equal((await set("ml", 100)).status(), 404);
        assert.equal(
          (
            await set("L", 1, { ...privileged, Origin: "https://example.com" })
          ).status(),
          403,
        );
        assert.equal((await set("L", 0.7)).status(), 200);
        const { id, quickAdd, ...fields } = t;
        const changeUnit = (unit) =>
          browser.request.put(origin + "/api/trackers/" + id, {
            headers: readHeaders,
            data: { ...fields, unit },
          });
        assert.equal((await changeUnit("ml")).status(), 200);
        await popup.reload();
        await expect(water.locator(".quick")).toHaveText("+250");
        assert.equal((await changeUnit("L")).status(), 200);
        assert.equal((await set("L", 0.7, store)).status(), 200);
        const saved = await browser.request.post(origin + "/api/entries", {
          headers: store,
          data: { tracker: id, date: "2025-01-01", value: 0.7 },
        });
        assert.equal(saved.status(), 201);
        const logout = await browser.request.post(origin + "/api/auth/logout", {
          headers: { ...headers, "X-Cadence-Session": ref },
          data: {},
        });
        assert.ok(logout.ok());
        assert.equal((await set("L", 1, store)).status(), 401);
        assert.equal((await set("L", 1)).status(), 401);
        await popup.reload();
        await expect(popup.locator("footer a")).toHaveAttribute(
          "href",
          origin + "/login",
        );
        const second = await browser.request.post(
          origin + "/api/auth/register",
          {
            headers,
            data: {
              email: "second@example.com",
              password: "extension-test-only",
            },
          },
        );
        assert.equal(second.status(), 201);
        await popup.reload();
        await expect(water.locator(".quick")).toHaveText("+0,25");
        assert.equal((await set("L", 1)).status(), 401);
      } finally {
        await browser?.close();
        server.closeAllConnections();
        server.close();
        await pool.end();
      }
    },
    { initialize: false },
  );
});
