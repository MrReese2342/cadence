import { z } from "zod";
import type { Pool } from "pg";
import { createPool } from "./database.js";

export async function withDatabase(work: (pool: Pool) => Promise<void>) {
  const url = z
    .url({ protocol: /^postgres(ql)?$/ })
    .safeParse(process.env.DATABASE_URL);
  if (!url.success)
    throw new Error("Set DATABASE_URL for the restricted cadence_app role.");
  const pool = createPool({ connectionString: url.data });
  try {
    await work(pool);
  } finally {
    await pool.end();
  }
}
