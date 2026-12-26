import { withDatabase } from "./configured.js";
import { serveSite, siteConfig } from "./site.js";

try {
  const settings = siteConfig(process.env);
  await withDatabase((pool) => serveSite(pool, settings));
} catch (error) {
  console.error(
    "Cadence could not start. Check APP_ORIGIN, PORT, the frontend build, DATABASE_URL and migrations.",
    (error as NodeJS.ErrnoException).code ?? "",
  );
  process.exitCode = 1;
}
