import { Pool, type PoolClient, type PoolConfig } from "pg";

export function createPool(config: PoolConfig) {
  const pool = new Pool({ connectionTimeoutMillis: 5000, ...config });
  pool.on("error", () =>
    console.error("An idle PostgreSQL connection failed."),
  );
  return pool;
}

// Run this before opening the HTTP port. An owner or a superuser can bypass RLS.
export async function checkDatabase(pool: Pool) {
  const { rows } = await pool.query<{ restricted: boolean }>(`
    SELECT row_security_active('cadence.accounts') AND
           row_security_active('cadence.trackers') AND
           row_security_active('cadence.entries') AS restricted
  `);
  if (!rows[0].restricted) {
    throw new Error(
      "Cadence requires a database role subject to row-level security.",
    );
  }
  await pool.query(
    "SELECT 1 FROM cadence.credentials, cadence.sessions, cadence.auth_limits LIMIT 0",
  );
}

export async function withAccount<T>(
  pool: Pool,
  accountId: string,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    // true limits this setting to the current transaction, like SET LOCAL.
    await client.query("SELECT set_config('cadence.account_id', $1, true)", [
      accountId,
    ]);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}
