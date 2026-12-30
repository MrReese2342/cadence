import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { parse } from "cookie";
import { secureSessionCookie } from "./auth.js";
import { resolve } from "node:path";
import express from "express";
import helmet from "helmet";
import type { Pool } from "pg";
import { z } from "zod";
import { createApp } from "./app.js";
import { checkDatabase } from "./database.js";

export function siteConfig(env: NodeJS.ProcessEnv) {
  const port = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(env.PORT ?? 3000);
  const origin = new URL(env.APP_ORIGIN || "");
  const secure = origin.protocol === "https:";
  if (
    origin.origin !== env.APP_ORIGIN ||
    (!secure &&
      !["http://127.0.0.1:" + port, "http://localhost:" + port].includes(
        origin.origin,
      ))
  ) {
    throw new Error(
      "Set APP_ORIGIN to the exact public HTTPS origin or a loopback URL matching PORT.",
    );
  }
  const proxyHops = z.coerce
    .number()
    .int()
    .min(0)
    .max(10)
    .parse(env.TRUST_PROXY_HOPS ?? 0);
  // Cloudflare exposes this public site identifier in the landing page HTML.
  const token =
    env.CLOUDFLARE_WEB_ANALYTICS_TOKEN ??
    (origin.origin === "https://webcadence.app"
      ? "a6e1c9ee8fac42dbb4b233372d79fb2c"
      : undefined);
  return {
    analyticsToken: secure
      ? z
          .string()
          .trim()
          .regex(/^[a-f0-9]{32}$/i)
          .safeParse(token).data
      : undefined,
    origin: origin.origin,
    port,
    host: secure ? "0.0.0.0" : "127.0.0.1",
    proxyHops,
    secure,
  };
}

// Express serves only built public assets. Vite and source files stay out of production.
export async function createSite(
  pool: Pool,
  settings: ReturnType<typeof siteConfig>,
) {
  const assets = resolve("dist");
  const html = await readFile(resolve(assets, "index.html"), "utf8");
  await checkDatabase(pool);
  const { origin, secure, proxyHops } = settings;
  const site = express();
  site.disable("x-powered-by");
  site.set("trust proxy", proxyHops);
  const beacon = "https://static.cloudflareinsights.com/beacon.min.js";
  const headers = (analytics: boolean) =>
    helmet({
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      contentSecurityPolicy: {
        directives: {
          "script-src": [
            "'self'",
            "https://accounts.google.com/gsi/client",
            ...(analytics ? [beacon] : []),
          ],
          "connect-src": [
            "'self'",
            "https://accounts.google.com/gsi/",
            ...(analytics
              ? ["https://cloudflareinsights.com/cdn-cgi/rum"]
              : []),
          ],
          "frame-src": ["'self'", "https://accounts.google.com/gsi/"],
          "style-src": [
            "'self'",
            "'unsafe-inline'",
            "https://accounts.google.com/gsi/style",
          ],
          "default-src": ["'self'"],
          // Weekly previews use a local object URL, never a remote upload.
          "img-src": ["'self'", "data:", "blob:"],
          "frame-ancestors": ["'none'"],
          "upgrade-insecure-requests": secure ? [] : null,
        },
      },
      strictTransportSecurity: secure,
    });
  const token = settings.analyticsToken;
  if (token) {
    const landing = html.replace(
      "</body>",
      `<script type="module" src="${beacon}" data-cf-beacon='{"token":"${token}","spa":false}'></script></body>`,
    );
    // Signed-in users visiting / go straight to their workspace in the same document.
    site.get(
      "/",
      (req, res, next) => {
        res.vary("Cookie").set("Cache-Control", "private, no-store");
        if (
          req.hostname !== new URL(origin).hostname ||
          parse(req.headers.cookie ?? "")[secureSessionCookie]
        )
          return next("route");
        next();
      },
      headers(true),
      (_req, res) => res.send(landing),
    );
  }
  site.use(headers(false));
  // Public documents, independent of login, analytics and the React app.
  site.get(["/privacy", "/privacy-fr"], (req, res) =>
    res.sendFile(resolve(assets, req.path.startsWith("/privacy-fr") ? "privacy-fr.html" : "privacy.html")),
  );
  site.use(express.static(assets, { index: "index.html", dotfiles: "deny" }));
  site.get(["/login", "/register", "/app", "/admin"], (_req, res) =>
    res.sendFile(resolve(assets, "index.html")),
  );
  const api = createApp(pool, { origin });
  api.set("trust proxy", proxyHops);
  site.use(api);
  return site;
}

export async function serveSite(
  pool: Pool,
  settings: ReturnType<typeof siteConfig>,
) {
  const { origin, port, host } = settings;
  const site = await createSite(pool, settings);
  const server = site.listen(port, host);
  await once(server, "listening");
  console.log("Cadence ready at", origin);
  const stop = () => server.close();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await once(server, "close");
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}
