import { withDatabase } from "./configured.ts";
import { withDashboard } from "./dashboard.mjs";
import { inSandbox } from "./sandbox.mjs";

const persistent = process.argv.includes("--persistent");
const run = persistent ? withDatabase : inSandbox;

await run(async (pool) => {
  const source = persistent ? "database" : "temporary";
  // Distinct origins keep an open demo tab from ever writing to the real DB.
  await withDashboard(pool, source, persistent ? 5175 : 5174, async (url) => {
    console.log("Cadence dashboard ready at", url);
    console.log(
      persistent
        ? "Sign in to your PostgreSQL workspace. Ctrl+C to stop."
        : "Temporary PostgreSQL demo. Ctrl+C stops the server and clears its data.",
    );
    await new Promise((resolve) => {
      const stop = () => {
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
        resolve();
      };
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    });
  });
});
