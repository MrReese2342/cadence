import { once } from "node:events";
import type { Pool } from "pg";
import { createApp } from "./app.js";
import { checkDatabase, withAccount } from "./database.js";

export async function prepareApp(
  pool: Pool,
  sessions: ReadonlyMap<string, string>,
) {
  await checkDatabase(pool);
  for (const id of new Set(sessions.values())) {
    const result = await withAccount(pool, id, (db) =>
      db.query("SELECT 1 FROM cadence.accounts WHERE id=$1", [id]),
    );
    if (!result.rowCount) throw new Error("Missing Cadence account.");
  }
  return createApp(pool, { tutorialTokens: sessions });
}

export async function listen(
  pool: Pool,
  sessions: ReadonlyMap<string, string>,
  port: number,
) {
  const app = await prepareApp(pool, sessions);
  const server = app.listen(port, "127.0.0.1");
  await once(server, "listening");
  return server;
}

export async function untilShutdown(
  pool: Pool,
  sessions: ReadonlyMap<string, string>,
  port: number,
) {
  const server = await listen(pool, sessions, port);
  console.log(`Cadence API ready at http://127.0.0.1:${port}/api/health`);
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
