import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createSite, siteConfig } from "../build-api/api/site.js";

const config = (token, origin = "https://webcadence.app") =>
  siteConfig({
    APP_ORIGIN: origin,
    TRUST_PROXY_HOPS: "1",
    CLOUDFLARE_WEB_ANALYTICS_TOKEN: token,
  });

test("Only anonymous canonical landing pages get the Web Analytics beacon", async (t) => {
  const token = config(undefined).analyticsToken;
  assert.match(token, /^[a-f0-9]{32}$/);
  assert.equal(
    config(undefined, "https://other.example").analyticsToken,
    undefined,
  );
  assert.equal(config("abcd".repeat(8)).analyticsToken, "abcd".repeat(8));
  assert.equal(config("off").analyticsToken, undefined);
  assert.equal(config("invalid").analyticsToken, undefined);
  assert.equal(
    config(token, "http://localhost:3000").analyticsToken,
    undefined,
  );
  const pool = { query: async () => ({ rows: [{ restricted: true }] }) };
  const app = await createSite(pool, config(undefined));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  for (const [path, host, cookie, enabled] of [
    ["/?utm_source=tiktok", "webcadence.app", "", true],
    ["/", "webcadence.app", "__Host-cadence=test", false],
    ["/", "example.onrender.com", "", false],
    ...["/login", "/register", "/app"].map((path) => [
      path,
      "webcadence.app",
      "",
      false,
    ]),
  ]) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + path,
      {
        headers: { "X-Forwarded-Host": host, Cookie: cookie },
      },
    );
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.equal(
      html.split("data-cf-beacon=").length - 1,
      enabled ? 1 : 0,
      path,
    );
    if (enabled)
      assert.ok(html.includes(JSON.stringify({ token, spa: false })));
    const policy = res.headers.get("content-security-policy");
    assert.equal(
      policy.includes("https://static.cloudflareinsights.com/beacon.min.js"),
      enabled,
    );
    assert.equal(
      policy.includes("https://cloudflareinsights.com/cdn-cgi/rum"),
      enabled,
    );
  }
});
