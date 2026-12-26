import { inSandbox } from "./sandbox.mjs";
import { untilShutdown } from "./listen.ts";

await inSandbox(async (pool, sessions) => {
  console.log(
    "Temporary local demo. Ctrl+C stops the server and removes this data.",
  );
  console.log(
    "Demo token for the second terminal:",
    sessions.keys().next().value,
  );
  await untilShutdown(pool, sessions, 3001);
});
