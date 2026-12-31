import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Ignore existing PostgreSQL connection settings, including any service file.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^PG/i.test(name)),
);
const sql = dirname(fileURLToPath(import.meta.url));
const host = "127.0.0.1";
const user = "cadence_test_owner";

export function run(tool, args, extraEnv = {}) {
  const result = spawnSync(tool, args, {
    env: { ...env, ...extraEnv },
    // On Windows a server launched by pg_ctl can keep a stdout pipe open.
    stdio: ["ignore", tool === "psql" ? "inherit" : "ignore", "inherit"],
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(tool + " failed");
}

export async function freePort() {
  // Ask the OS for an unused loopback port. If it gets taken, pg_ctl must
  // succeed before psql runs, and the fresh cluster has its own random password.
  const probe = createServer();
  return new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, host, () => {
      const port = probe.address().port;
      probe.close(() => resolve(String(port)));
    });
  });
}

// The SQL checks, HTTP tests and interactive demo each get a separate cluster.
export async function withCluster(work, { initialize = true } = {}) {
  console.log("Starting temporary PostgreSQL on this computer…");
  const password = randomBytes(32).toString("hex");
  const port = await freePort();
  const temp = realpathSync(tmpdir());
  const dir = mkdtempSync(join(temp, "cadence-pg-"));
  const data = join(dir, "data");
  const log = join(dir, "postgres.log");
  const passfile = join(dir, "password");
  const pid = join(data, "postmaster.pid");
  let started = false;
  try {
    writeFileSync(passfile, password + "\n", { mode: 0o600, flag: "wx" });
    run("initdb", [
      "-D",
      data,
      "-U",
      user,
      "--encoding=UTF8",
      "--locale=C",
      "--auth=scram-sha-256",
      "--pwfile=" + passfile,
      "--no-sync",
    ]);
    rmSync(passfile);
    run("pg_ctl", [
      "-D",
      data,
      "-l",
      log,
      "-o",
      `-h ${host} -p ${port} -k ""`,
      "-w",
      "start",
    ]);
    started = true;
    function psql(filename) {
      run(
        "psql",
        [
          "-X",
          "-q",
          "-w",
          "-h",
          host,
          "-p",
          port,
          "-U",
          user,
          "-d",
          "postgres",
          "-v",
          "ON_ERROR_STOP=1",
          "-f",
          join(sql, filename),
        ],
        { PGPASSWORD: password, PGCLIENTENCODING: "UTF8" },
      );
    }
    if (initialize) {
      psql("001_tracking.sql");
      psql("002_auth.sql");
      psql("003_google.sql");
      psql("004_tracker_appearance.sql");
      psql("005_notifications.sql");
      psql("006_traffic.sql");
      psql("007_quick_add.sql");
      psql("008_first_tracker.sql");
    }
    return await work({
      psql,
      owner: { host, port: Number(port), user, password, database: "postgres" },
    });
  } catch (error) {
    if (!started && existsSync(log)) console.error(readFileSync(log, "utf8"));
    throw error;
  } finally {
    if (started || existsSync(pid)) {
      run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
    }
    const target = realpathSync(dir);
    if (
      dirname(target) !== temp ||
      basename(target) !== basename(dir) ||
      existsSync(pid)
    ) {
      throw new Error("Unexpected temporary cluster path or running server");
    }
    rmSync(target, { recursive: true, maxRetries: 3 });
    console.log("Temporary PostgreSQL stopped and its data removed.");
  }
}
