import { freePort } from "../database/cluster.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium, expect, devices } from "@playwright/test";
import { createSite, siteConfig } from "../build-api/api/site.js";

test(
  "Installable dashboard, phone instructions and offline recovery",
  { timeout: 30000 },
  async (t) => {
    const pool = {
      query: async (sql) => ({
        rows: sql.includes("row_security_active") ? [{ restricted: true }] : [],
      }),
    };
    const port = await freePort();
    const app = await createSite(
      pool,
      siteConfig({ PORT: port, APP_ORIGIN: "http://127.0.0.1:" + port }),
    );
    const server = app.listen(port, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    const desktop = await chromium.launchPersistentContext("", {
      channel: "msedge",
      locale: "en-US",
    });
    t.after(() => desktop.close());
    const browser = await chromium.launch({ channel: "msedge" });
    t.after(() => browser.close());
    const page = await desktop.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(base);
    const install = page.getByRole("button", { name: "Install Cadence" });
    await page.locator(".closing").scrollIntoViewIfNeeded();
    await expect(install).toBeVisible();
    const cdp = await page.context().newCDPSession(page);
    const manifest = await cdp.send("Page.getAppManifest");
    assert.deepEqual(manifest.errors, []);
    const data = JSON.parse(manifest.data);
    assert.equal(data.start_url, "/app");
    assert.equal(data.display, "standalone");
    for (const icon of data.icons) {
      const size = await page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img.width + "x" + img.height;
      }, icon.src);
      assert.equal(size, icon.sizes);
    }
    const { installabilityErrors } = await cdp.send(
      "Page.getInstallabilityErrors",
    );
    assert.deepEqual(installabilityErrors, []);
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true });
      e.prompt = async () => {
        window.prompted = true;
      };
      e.userChoice = Promise.resolve({ outcome: "accepted" });
      window.dispatchEvent(e);
    });
    await install.click();
    await expect(install).toHaveCount(0);
    assert.equal(await page.evaluate(() => window.prompted), true);
    await page.waitForFunction(
      async () =>
        !!(await navigator.serviceWorker.getRegistration("/app"))?.active,
    );
    assert.equal(
      await page.evaluate(
        async () => !!(await navigator.serviceWorker.getRegistration("/admin")),
      ),
      false,
    );
    await page.context().setOffline(true);
    await page.goto(base + "/app");
    await expect(page.getByText("Can’t connect")).toBeVisible();
    assert.deepEqual(await page.evaluate(() => caches.keys()), []);
    await page.context().setOffline(false);
    await page.getByText("Try again").click();
    await expect(page).toHaveURL(base + "/login");
    const phone = await browser.newPage({
      ...devices["iPhone 13"],
      locale: "fr-FR",
    });
    // Simulate Safari's lack of a programmatic install prompt in mobile emulation.
    await phone.addInitScript(() =>
      window.addEventListener("beforeinstallprompt", (event) =>
        event.stopImmediatePropagation(),
      ),
    );
    await phone.goto(base);
    await phone.locator(".closing").scrollIntoViewIfNeeded();
    await phone
      .getByRole("button", { name: "Installer Cadence" })
      .click({ timeout: 5000 });
    await expect(phone.getByRole("dialog")).toContainText("Partager");
    await phone.getByRole("button", { name: "Fermer" }).click();
    await expect(phone.getByRole("dialog")).toHaveCount(0);
  },
);
