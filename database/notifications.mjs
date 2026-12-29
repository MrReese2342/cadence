import { Client } from "pg";
import * as push from "web-push";
import { z } from "zod";

// Owner-only operation. No automatic promotion by email or signup order.
const id = process.argv[2];
const connectionString = process.env.MIGRATION_DATABASE_URL;
if (!connectionString || (!z.uuid().safeParse(id).success && id !== "off"))
  throw Error(
    "Set MIGRATION_DATABASE_URL and pass the confirmed account UUID or off.",
  );
const db = new Client({ connectionString });
try {
  await db.connect();
  await db.query("BEGIN");
  await db.query("LOCK TABLE cadence.notification_owner IN EXCLUSIVE MODE");
  const current = (
    await db.query("SELECT account_id FROM cadence.notification_owner")
  ).rows[0];
  if (id === "off") {
    await db.query("DELETE FROM cadence.notification_owner");
    await db.query("DELETE FROM cadence.push_devices");
  } else if (!current) {
    const keys = push.generateVAPIDKeys();
    await db.query(
      "INSERT INTO cadence.notification_owner(account_id,public_key,private_key) VALUES($1,$2,$3)",
      [id, keys.publicKey, keys.privateKey],
    );
  } else if (current.account_id !== id.toLowerCase()) {
    throw Error("Disable the previous owner first.");
  }
  await db.query("COMMIT");
  console.log(
    id === "off"
      ? "Notifications disabled."
      : "Open /admin with the selected account.",
  );
} catch {
  console.error(
    "Could not configure notifications. Check migrations, account UUID and existing owner.",
  );
  process.exitCode = 1;
} finally {
  await db.end();
}
