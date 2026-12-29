import { OAuth2Client } from "google-auth-library";
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { chromium, expect } from "@playwright/test";
import { withCluster, freePort } from "../database/cluster.mjs";
import { migrate } from "../database/migrate.mjs";
import { createPool } from "../build-api/api/database.js";
import { createSite, siteConfig } from "../build-api/api/site.js";

await test("Compiled Cadence with migrated PostgreSQL", async (t) => {
  await withCluster(
    async ({ owner }) => {
      const appPassword = randomBytes(32).toString("hex");
      const config = { ...owner, user: "cadence_app", password: appPassword };
      await migrate(owner, appPassword);
      await migrate(owner);
      const pool = createPool(config);
      const origin = "https://cadence.example";
      process.env.GOOGLE_CLIENT_ID = "demo.apps.googleusercontent.com";
      const app = await createSite(pool, siteConfig({ APP_ORIGIN: origin }));
      delete process.env.GOOGLE_CLIENT_ID;
      const server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      const base = "http://127.0.0.1:" + server.address().port;
      const password = "violet lake!";
      const email = "test@example.com";
      async function call(
        path,
        status,
        {
          body,
          session,
          ref,
          from = origin,
          method = body ? "POST" : "GET",
        } = {},
      ) {
        const response = await fetch(base + "/api/" + path, {
          method,
          headers: {
            Origin: from,
            "X-Cadence-Client": "dashboard",
            ...(body && { "Content-Type": "application/json" }),
            ...(session && {
              Cookie: session.cookie,
              "X-Cadence-Session": ref ?? session.user.ref,
            }),
          },
          body: body && JSON.stringify(body),
        });
        assert.equal(response.status, status, method + " " + path);
        if (status === 204) return;
        const data = await response.json();
        const header = response.headers.get("set-cookie");
        if (header) {
          for (const pattern of [
            /^__Host-cadence=/,
            /HttpOnly/,
            /Secure/,
            /SameSite=Lax/,
            /Path=\//,
          ])
            assert.match(header, pattern);
          data.cookie = header.split(";")[0];
        }
        return data;
      }

      try {
        await t.test(
          "Origin checks, passwords and per-account data isolation",
          async () => {
            await call("trackers", 401);
            await call("auth/register", 403, {
              body: { email, password },
              from: "https://other.example",
            });
            await call("auth/register", 400, {
              body: { email, password: password.slice(0, -1) },
            });
            const alice = await call("auth/register", 201, {
              body: { email, password },
            });
            await call("auth/register", 409, {
              body: { email: email.toUpperCase(), password },
            });
            assert.equal(
              (await call("trackers", 200, { session: alice })).length,
              6,
            );
            const {
              rows: [row],
            } = await pool.query(
              "SELECT password_hash,token_hash FROM cadence.credentials JOIN cadence.sessions USING(account_id)",
            );
            assert.match(row.password_hash, /^\$argon2id\$/);
            assert.equal("recoveryCode" in alice, false);
            assert.ok(!alice.cookie.includes(row.token_hash));
            const bob = await call("auth/register", 201, {
              body: { email: "bob@example.com", password },
            });
            const body = { tracker: "0", date: "2026-03-05", value: 9000 };
            const entry = await call("entries", 201, { session: alice, body });
            await call("entries", 401, {
              session: bob,
              ref: alice.user.ref,
              body,
            });
            await call("entries/" + entry.id, 404, { session: bob });
            assert.deepEqual(await call("entries", 200, { session: bob }), []);
            await call("auth/logout", 204, { session: bob, body: {} });
            await call("trackers", 401, { session: bob });
            const login = await call("auth/login", 200, {
              body: { email: email.toUpperCase(), password },
            });
            assert.deepEqual(await call("entries", 200, { session: login }), [
              entry,
            ]);
            const update = {
              currentPassword: password,
              password: "twenty cranes flew into the night",
            };
            await call("auth/password", 400, {
              session: login,
              body: { ...update, currentPassword: "wrong" },
            });
            const final = await call("auth/password", 200, {
              session: login,
              body: update,
            });
            await call("entries", 401, { session: alice });
            await call("entries", 401, { session: login });
            await call("auth/login", 401, { body: { email, password } });
            assert.deepEqual(await call("entries", 200, { session: final }), [
              entry,
            ]);
          },
        );
        await t.test("Login attempts are limited in PostgreSQL", async () => {
          const body = { email: "not-registered@example.com", password };
          for (let i = 0; i < 10; i++) await call("auth/login", 401, { body });
          await call("auth/login", 429, { body });
        });
        await t.test(
          "Compiled browser signs in after a password change",
          async () => {
            const port = await freePort();
            const url = "http://127.0.0.1:" + port;
            const browser = await chromium.launch({ channel: "msedge" });
            try {
              const page = await browser.newPage({
                viewport: { width: 375, height: 812 },
              });
              page.setDefaultTimeout(7500);
              const button = (name) =>
                page.getByRole("button", { name, exact: true });
              for (const first of [true, false]) {
                const web = await createSite(
                  pool,
                  siteConfig({ APP_ORIGIN: url, PORT: port }),
                );
                const local = web.listen(Number(port), "127.0.0.1");
                await once(local, "listening");
                try {
                  await page.goto(url + (first ? "/login" : "/app"));
                  if (first) {
                    await button("Create account").click();
                    await page
                      .getByLabel("Email address")
                      .fill("mobile@example.test");
                    await page.locator("#password").fill(password);
                    await button("Create account").click();
                    await button("Skip and use defaults").click();
                    await page.getByTitle("Log Steps").click();
                    await page.getByPlaceholder("Amount to add").fill("7654");
                    await button("Save entry").click();
                  }
                  await expect(
                    page.locator("article").filter({ hasText: "Steps" }),
                  ).toContainText("7,654");
                  assert.equal(await page.evaluate(() => document.cookie), "");
                  assert.equal(
                    await page.evaluate(() => localStorage.length),
                    0,
                  );
                  if (!first) {
                    await button("Account").click();
                    await button("Change password").click();
                    await page.getByLabel("Current password").fill(password);
                    await page
                      .getByLabel("New password")
                      .fill("a dark sky full of stars");
                    await button("Save password").click();
                    await expect(page.getByRole("dialog")).toBeHidden();
                    await button("Account").click();
                    await button("Sign out").click();
                    await page
                      .getByLabel("Email address")
                      .fill("mobile@example.test");
                    await page
                      .locator("#password")
                      .fill("a dark sky full of stars");
                    await button("Sign in").click();
                    await expect(
                      page.locator("article").filter({ hasText: "Steps" }),
                    ).toContainText("7,654");
                  }
                } finally {
                  // The browser stays open across restarts and can hold a
                  // speculative connection without ever sending a request.
                  await new Promise((resolve) => {
                    local.close(resolve);
                    local.closeAllConnections();
                  });
                }
              }
            } finally {
              await browser.close();
            }
          },
        );
        await t.test(
          "Google registration, repeat sign-in, and protected linking",
          async (t) => {
            let claims;
            t.mock.method(
              OAuth2Client.prototype,
              "verifyIdToken",
              async ({ audience }) => {
                assert.equal(audience, "demo.apps.googleusercontent.com");
                return { getPayload: () => claims };
              },
            );
            async function google(email, sub, status, password, valid = true) {
              const request = (path, body, cookie) =>
                fetch(base + "/api/auth/google" + path, {
                  method: "POST",
                  headers: {
                    Origin: origin,
                    "X-Cadence-Client": "dashboard",
                    "Content-Type": "application/json",
                    ...(cookie && { Cookie: cookie }),
                  },
                  body: JSON.stringify(body),
                });
              const challenge = await request("/challenge", {});
              const { nonce } = await challenge.json();
              claims = {
                email,
                sub,
                nonce: valid ? nonce : "incorrect",
                email_verified: true,
              };
              const response = await request(
                "",
                { credential: "mock", password },
                challenge.headers.get("set-cookie").split(";")[0],
              );
              assert.equal(response.status, status);
              return response.json();
            }
            await google(
              "google@example.test",
              "google-user",
              401,
              undefined,
              false,
            );
            assert.equal(
              (await google("google@example.test", "google-user", 200)).user
                .hasPassword,
              false,
            );
            await google("google@example.test", "google-user", 200);
            assert.equal(
              (await google(email, "existing", 200)).linkEmail,
              email,
            );
            await google(email, "existing", 401, "incorrect");
            await google(
              email,
              "existing",
              200,
              "twenty cranes flew into the night",
            );
            assert.equal(
              (await google(email, "existing", 200)).user.hasPassword,
              true,
            );
            await google(email, "wrong-subject", 409);
            // The SDK is stubbed only inside this isolated browser.
            const port = await freePort();
            const url = "http://127.0.0.1:" + port;
            process.env.GOOGLE_CLIENT_ID = "demo.apps.googleusercontent.com";
            const web = await createSite(
              pool,
              siteConfig({ APP_ORIGIN: url, PORT: port }),
            );
            delete process.env.GOOGLE_CLIENT_ID;
            const local = web.listen(Number(port), "127.0.0.1");
            await once(local, "listening");
            const browser = await chromium.launch({ channel: "msedge" });
            try {
              const page = await browser.newPage();
              await page.route(
                "https://accounts.google.com/gsi/client",
                (route) =>
                  route.fulfill({
                    contentType: "application/javascript",
                    body: `window.google={accounts:{id:{
                initialize(opts){this.opts=opts},
                renderButton(el){const b=document.createElement("button");b.textContent="Continue with Google";
                b.onclick=()=>this.opts.callback({credential:"mock"});el.append(b)}
              }}}`,
                  }),
              );
              const challenge = page.waitForResponse((r) =>
                r.url().endsWith("/auth/google/challenge"),
              );
              await page.goto(url + "/login");
              const { nonce } = await (await challenge).json();
              claims = {
                sub: "browser-subject",
                email: "browser@example.test",
                email_verified: true,
                nonce,
              };
              await page
                .getByText("Continue with Google")
                .click({ timeout: 5000 });
              await page
                .getByRole("button", { name: "Skip and use defaults" })
                .click({ timeout: 5000 });
              await expect(page.locator("article")).toHaveCount(9);
              await page
                .getByRole("button", { name: "Account", exact: true })
                .click();
              await expect(
                page.getByText("browser@example.test"),
              ).toBeVisible();
              await expect(page.getByText("Change password")).toHaveCount(0);
            } finally {
              await browser.close();
              await new Promise((r) => local.close(r));
            }
          },
        );
      } finally {
        await new Promise((r) => server.close(r));
        await pool.end();
      }
    },
    { initialize: false },
  );
});
