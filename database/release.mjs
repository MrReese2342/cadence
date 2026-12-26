import { migrate } from "./migrate.mjs";

const connectionString = process.env.MIGRATION_DATABASE_URL;
if (!connectionString)
  throw new Error("Set MIGRATION_DATABASE_URL for this release task.");
try {
  await migrate({ connectionString }, process.env.CADENCE_DB_PASSWORD);
  console.log("Cadence migrations applied.");
} catch (error) {
  // Avoid printing credentials or SQL that could contain a role password.
  console.error(
    "Migration failed. Check the owner URL, role privileges and initial CADENCE_DB_PASSWORD.",
    error.code ?? "",
  );
  process.exitCode = 1;
}
