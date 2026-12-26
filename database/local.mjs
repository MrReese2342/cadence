import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { freePort, run } from "./cluster.mjs";
import { migrate } from "./migrate.mjs";
import { createPool } from "../build-api/api/database.js";
import { serveSite, siteConfig } from "../build-api/api/site.js";

// The personal database lives outside the repository and Vite's public root.
// Never use a default PostgreSQL service, delete files or reset an existing DB.
const dir = process.env.LOCALAPPDATA
  ? join(process.env.LOCALAPPDATA, "Cadence", "local")
  : join(homedir(), ".cadence", "local");
const data = join(dir, "postgres");
const key = join(dir, "credentials");
const host = "127.0.0.1";
const user = "cadence_local_owner";
const port = await freePort();
mkdirSync(dir, { recursive: true, mode: 0o700 });
if (!existsSync(key) && !existsSync(data)) {
  const password = () => randomBytes(32).toString("hex");
  writeFileSync(key, password() + "\n" + password() + "\n", {
    mode: 0o600,
    flag: "wx",
  });
}
const [ownerPassword, appPassword] = readFileSync(key, "utf8").split("\n");
if (!existsSync(join(data, "PG_VERSION"))) {
  run("initdb", [
    "-D",
    data,
    "-U",
    user,
    "--encoding=UTF8",
    "--locale=C",
    "--auth=scram-sha-256",
    "--pwfile=" + key,
  ]);
}
// PostgreSQL checks its own process lock. A stale PID file after Windows
// closes a console is not by itself evidence that the server is running.
run("pg_ctl", [
  "-D",
  data,
  "-l",
  join(dir, "postgres.log"),
  "-o",
  `-h ${host} -p ${port} -k ""`,
  "-w",
  "start",
]);
try {
  const base = { host, port: Number(port), database: "postgres" };
  await migrate({ ...base, user, password: ownerPassword }, appPassword);
  const pool = createPool({
    ...base,
    user: "cadence_app",
    password: appPassword,
  });
  try {
    console.log("Persistent local data folder", dir);
    await serveSite(pool, siteConfig({ APP_ORIGIN: "http://127.0.0.1:3000" }));
  } finally {
    await pool.end();
  }
} finally {
  run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
}
