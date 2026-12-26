import { once } from "node:events";
import { createServer } from "node:http";
import { createServer as createViteServer } from "vite";
import { createApp } from "./app.ts";
import { checkDatabase } from "./database.ts";

// Local development uses the same cookie sessions as the deployed API.
export async function withDashboard(pool, source, port, work) {
  await checkDatabase(pool);
  const api = createApp(pool, { origin: "loopback" });
  const server = createServer();
  const vite = await createViteServer({
    define: { "import.meta.env.CADENCE_SOURCE": JSON.stringify(source) },
    server: { middlewareMode: true, hmr: { server }, cors: false },
  });
  try {
    server.on("request", (req, res) => {
      const host = "127.0.0.1:" + server.address().port;
      if (req.headers.host !== host) {
        res.writeHead(403).end();
        return;
      }
      if (!req.url.startsWith("/api/")) return vite.middlewares(req, res);

      api(req, res);
    });
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
    await work("http://127.0.0.1:" + server.address().port);
  } finally {
    await vite.close();
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  }
}
