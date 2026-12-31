import { readFile } from "node:fs/promises";
import { Client, escapeLiteral } from "pg";

const script = (name) => readFile(new URL(name, import.meta.url), "utf8");

// Only the release task gets owner credentials. Never change an existing
// role's password, drop a table or attach an old account to a new login.
export async function migrate(owner, appPassword) {
  const db = new Client(owner);
  await db.connect();
  try {
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock(68163284)");
    const role = await db.query(
      "SELECT 1 FROM pg_roles WHERE rolname='cadence_app'",
    );
    if (!role.rowCount) {
      if (!appPassword || appPassword.length < 24)
        throw new Error(
          "Provide a random role password of at least 24 characters for first setup.",
        );
      await db.query(
        "CREATE ROLE cadence_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD " +
          escapeLiteral(appPassword),
      );
    }
    // Phase 3.3 databases already have the tracking schema and no migration history.
    const existing = await db.query(
      "SELECT to_regclass('cadence.accounts') AS accounts",
    );
    if (!existing.rows[0].accounts)
      await db.query(await script("001_tracking.sql"));
    await db.query(
      "CREATE TABLE IF NOT EXISTS cadence.migrations (name text PRIMARY KEY)",
    );
    for (const name of [
      "002_auth.sql",
      "003_google.sql",
      "004_tracker_appearance.sql",
      "005_notifications.sql",
      "006_traffic.sql",
      "007_quick_add.sql",
      "008_first_tracker.sql",
    ]) {
      const applied = await db.query(
        "SELECT 1 FROM cadence.migrations WHERE name=$1",
        [name],
      );
      if (applied.rowCount) continue;
      await db.query(await script(name));
      await db.query("INSERT INTO cadence.migrations VALUES ($1)", [name]);
    }
    await db.query(await script("grants.sql"));
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    await db.end();
  }
}
