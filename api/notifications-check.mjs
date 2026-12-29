import test from "node:test";
import assert from "node:assert/strict";
import { once, EventEmitter } from "node:events";
import https from "node:https";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { generateVAPIDKeys } from "web-push";
import { chromium, expect } from "@playwright/test";
import { withCluster, freePort } from "../database/cluster.mjs";
import { migrate } from "../database/migrate.mjs";
import { createPool } from "../build-api/api/database.js";
import { createSite, siteConfig } from "../build-api/api/site.js";
import { classifySource } from "../build-api/traffic.js";

test("Referrals use explicit tags first and never accept lookalike domains", () => {
  const home = new URL("https://webcadence.app/");
  assert.equal(
    classifySource(home, "https://www.linkedin.com/feed/"),
    "linkedin",
  );
  assert.equal(
    classifySource(home, "https://mrreese2342.github.io/portfolio/"),
    "portfolio",
  );
  assert.equal(
    classifySource(home, "https://tiktok.com.example.test/"),
    "other",
  );
  assert.equal(classifySource(home, ""), "direct");
  assert.equal(classifySource(home, home.href), "direct");
  assert.equal(
    classifySource(new URL("?utm_source=TikTok", home), "https://linkedin.com"),
    "tiktok",
  );
  assert.equal(
    classifySource(new URL("?utm_source=private-address", home), ""),
    "other",
  );
});

test("Private dashboard, subscription lifecycle and Web Push", async (t) => {
  await withCluster(
    async ({ owner }) => {
      const password = randomBytes(32).toString("hex");
      await migrate(owner, password);
      const pool = createPool({ ...owner, user: "cadence_app", password });
      const port = await freePort(),
        origin = "http://127.0.0.1:" + port;
      const app = await createSite(
        pool,
        siteConfig({ APP_ORIGIN: origin, PORT: port }),
      );
      const server = app.listen(+port, "127.0.0.1");
      await once(server, "listening");
      const browser = await chromium.launch({ channel: "msedge" });
      try {
        const page = await browser.newPage({
          viewport: { width: 375, height: 812 },
        });
        const endpoint = "https://fcm.googleapis.com/fcm/send/local-test";
        const body = {
          endpoint,
          keys: {
            auth: randomBytes(16).toString("base64url"),
            p256dh: generateVAPIDKeys().publicKey,
          },
          visits: true,
          registrations: true,
          milestones: true,
        };
        const anon = await browser.newContext();
        const headers = {
          "X-Cadence-Client": "dashboard",
          Origin: origin,
          "User-Agent": "Cadence test",
        };
        const signup = async (context, email) => {
          const r = await context.request.post(origin + "/api/auth/register", {
            headers,
            data: { email, password },
          });
          assert.equal(r.status(), 201);
          return { ...headers, "X-Cadence-Session": (await r.json()).user.ref };
        };
        const admin = await signup(page, "owner@example.test");
        const get = async () =>
          await page.request.get(origin + "/api/admin", { headers: admin });
        assert.equal((await get()).status(), 403);
        const id = (
          await pool.query("SELECT account_id FROM cadence.credentials")
        ).rows[0].account_id;
        const connectionString =
          "postgresql://" +
          owner.user +
          ":" +
          owner.password +
          "@" +
          owner.host +
          ":" +
          owner.port +
          "/" +
          owner.database;
        execFileSync(process.execPath, ["database/notifications.mjs", id], {
          env: { ...process.env, MIGRATION_DATABASE_URL: connectionString },
        });
        assert.equal((await get()).status(), 200);
        await page.goto(origin + "/admin");
        await expect(page.locator(".admin-metrics")).toBeVisible();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await page.context().grantPermissions(["notifications"], { origin });
        await page.evaluate((data) => {
          PushManager.prototype.getSubscription = async () => null;
          PushManager.prototype.subscribe = async (options) => {
            if (
              !options.userVisibleOnly ||
              options.applicationServerKey.length !== 65
            )
              throw Error("Missing VAPID key");
            return {
              endpoint: data.endpoint,
              toJSON: () => ({ keys: data.keys }),
            };
          };
        }, body);
        await page
          .getByText("Activer les notifications", { exact: true })
          .click();
        await expect(
          page.getByText("Envoyer un test", { exact: true }),
        ).toBeVisible();
        if (process.env.ADMIN_PREVIEW)
          await page.screenshot({
            path: "test-results/admin.png",
            fullPage: true,
          });
        const post = (path, data = {}, opts = admin) =>
          page.request.post(origin + "/api/admin/" + path, {
            headers: opts,
            data,
          });
        assert.equal(
          (
            await post("device", {
              ...body,
              endpoint: "https://example.test/invalid",
            })
          ).status(),
          400,
        );
        assert.equal((await post("device", body)).status(), 204);
        let status = 201;
        const sent = t.mock.method(https, "request", (options, callback) => {
          assert.equal(options.hostname, "fcm.googleapis.com");
          const request = new EventEmitter();
          request.write = (bytes) => assert.ok(bytes.length > 0);
          request.end = () => {
            const res = new EventEmitter();
            res.statusCode = status;
            callback(res);
            res.emit("end");
          };
          return request;
        });
        assert.equal((await post("test")).status(), 204);
        for (let i = 0; i < 2; i++)
          assert.equal(
            (
              await anon.request.post(origin + "/api/visit", {
                headers,
                data: { source: i ? "untrusted-text" : "linkedin" },
              })
            ).status(),
            204,
          );
        await expect.poll(() => sent.mock.callCount()).toBe(2);
        const visitor = await browser.newPage({
          userAgent: "Mozilla/5.0 (iPhone) Mobile Safari/604.1",
          locale: "fr-FR",
        });
        const hit = visitor.waitForResponse(
          (r) => r.url().endsWith("/api/visit"),
          { timeout: 8000 },
        );
        await visitor.goto(
          origin + "/?utm_source=tiktok&utm_campaign=private-text",
        );
        const recorded = await hit;
        assert.equal(recorded.status(), 204);
        assert.deepEqual(recorded.request().postDataJSON(), {
          source: "tiktok",
        });
        await visitor.close();
        await page.reload();
        await page
          .getByRole("button", { name: /TikTok/ })
          .click({ timeout: 5000 });
        await expect(page.locator(".traffic-value")).toContainText("Mobile");
        await page.getByRole("button", { name: "Langue" }).click();
        await expect(page.locator(".traffic-value")).toContainText("Français");
        await page.getByText("Liens de partage").click();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        if (process.env.ADMIN_PREVIEW)
          await page
            .locator(".traffic")
            .screenshot({ path: "test-results/traffic.png" });
        const other = await signup(anon, "other@example.test");
        await expect.poll(() => sent.mock.callCount()).toBe(3);
        assert.equal(
          (
            await anon.request.get(origin + "/api/admin", { headers: other })
          ).status(),
          403,
        );
        assert.equal(
          (
            await anon.request.post(origin + "/api/admin/device", {
              headers: other,
              data: body,
            })
          ).status(),
          403,
        );
        const report = await (await get()).json();
        assert.equal(report.days.length, 7);
        assert.equal(report.days.at(-1).views, 3);
        assert.deepEqual(
          report.traffic
            .filter((r) => r.metric === "device")
            .map((r) => r.source)
            .sort(),
          ["direct", "linkedin", "tiktok"],
        );
        assert.equal(
          report.traffic.reduce((s, r) => s + r.views, 0),
          12,
        );
        assert.doesNotMatch(
          JSON.stringify(report),
          /untrusted-text|private-text|Mozilla/,
        );
        assert.equal(report.days.at(-1).registrations, 2);
        assert.equal(report.total, 2);
        assert.ok(!JSON.stringify(report).includes("example.test"));
        status = 410;
        assert.equal((await post("test")).status(), 502);
        assert.equal((await (await get()).json()).device, null);
        assert.equal((await post("device", body)).status(), 204);
        assert.equal(
          (
            await page.request.delete(origin + "/api/admin/device", {
              headers: admin,
            })
          ).status(),
          204,
        );
        assert.equal((await post("device", body)).status(), 204);
        await page.request.post(origin + "/api/auth/logout", {
          headers: admin,
          data: {},
        });
        assert.equal((await get()).status(), 401);
        assert.equal(
          (await pool.query("SELECT 1 FROM cadence.push_devices")).rowCount,
          0,
        );
      } finally {
        await browser.close();
        server.closeAllConnections();
        await new Promise((r) => server.close(r));
        await pool.end();
      }
    },
    { initialize: false },
  );
});
