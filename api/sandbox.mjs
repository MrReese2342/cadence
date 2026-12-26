import { randomBytes, randomUUID } from "node:crypto";
import { Client, escapeLiteral } from "pg";
import { withCluster } from "../database/cluster.mjs";
import { initial } from "../model.ts";
import { createPool } from "./database.ts";

// Only the fixture setup uses the temporary owner. HTTP requests always
// connect as cadence_app, exactly as they would with a provisioned database.
export async function inSandbox(work) {
  await withCluster(async ({ owner, psql }) => {
    const admin = new Client(owner);
    const password = randomBytes(32).toString("hex");
    const sessions = new Map();
    await admin.connect();
    try {
      await admin.query(
        "CREATE ROLE cadence_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD " +
          escapeLiteral(password),
      );
      psql("grants.sql");
      for (let i = 0; i < 2; i++) {
        const account = randomUUID();
        sessions.set(randomBytes(32).toString("hex"), account);
        await admin.query("INSERT INTO cadence.accounts (id) VALUES ($1)", [
          account,
        ]);
        for (const t of initial(false).trackers) {
          await admin.query(
            `INSERT INTO cadence.trackers (account_id, id, name, unit, goal, weekly, bar, color, icon)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              account,
              t.id,
              t.name,
              t.unit,
              t.goal,
              t.weekly,
              t.bar,
              t.color,
              t.icon,
            ],
          );
        }
      }
    } finally {
      await admin.end();
    }

    // A one-connection pool also makes cross-request account leaks easy to test.
    const pool = createPool({
      ...owner,
      user: "cadence_app",
      password,
      max: 1,
    });
    try {
      await work(pool, sessions);
    } finally {
      await pool.end();
    }
  });
}
