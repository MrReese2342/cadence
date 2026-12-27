import { once } from "node:events";
import { access } from "node:fs/promises";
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
  return {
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
  await access(resolve(assets, "index.html"));
  await checkDatabase(pool);
  const { origin, secure, proxyHops } = settings;
  const site = express();
  site.disable("x-powered-by");
  site.set("trust proxy", proxyHops);
  site.use(
    helmet({
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      contentSecurityPolicy: {
        directives: {
          "script-src": ["'self'", "https://accounts.google.com/gsi/client"],
          "connect-src": ["'self'", "https://accounts.google.com/gsi/"],
          "frame-src": ["'self'", "https://accounts.google.com/gsi/"],
          "style-src": [
            "'self'",
            "'unsafe-inline'",
            "https://accounts.google.com/gsi/style",
          ],
          "default-src": ["'self'"],
          "frame-ancestors": ["'none'"],
          "upgrade-insecure-requests": secure ? [] : null,
        },
      },
      strictTransportSecurity: secure,
    }),
  );
  site.use(express.static(assets, { index: "index.html", dotfiles: "deny" }));
  site.get(["/login", "/register", "/app"], (_req, res) =>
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
