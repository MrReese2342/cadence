# Phase 3 · Storing a tracker in PostgreSQL

Run `npm run test:db` from the project root. It needs Node and the PostgreSQL 17 commands `initdb`, `pg_ctl` and `psql` on your PATH. Run it as a regular user. The React app can be closed.

[check.mjs](check.mjs) uses [cluster.mjs](cluster.mjs) to create a disposable database cluster in the system temporary directory. It uses a fresh password and a free loopback port, applies [001_tracking.sql](001_tracking.sql), runs [check.sql](check.sql), then stops the cluster and removes it. No existing database connection or browser data is used.

## Follow a Steps entry

In [model.ts](../model.ts), the default Steps tracker has the string ID `"0"`. Every new user gets that same ID. PostgreSQL uses a **composite primary key** so each account can have its own tracker named `"0"`.

| Account | Tracker ID | Entry ID | Steps |
| --- | --- | --- | ---: |
| A | 0 | morning | 6,000 |
| A | 0 | evening | 4,000 |
| B | 0 | morning | 2,500 |

An entry references the pair `(account_id, tracker_id)`. This **foreign key** stops A from attaching an entry to a tracker owned only by B. Deleting a tracker cascades to its own entries.

The app's `Entry.date` becomes `logged_on`, a calendar date. Distinct entries can share a date because Cadence adds partial logs. A daily total is computed from the entries.

```sql
SELECT logged_on, sum(value) AS steps
FROM cadence.entries
WHERE tracker_id = '0'
GROUP BY logged_on
ORDER BY logged_on;
```

Try placing this query just before the first `DO $$` in [check.sql](check.sql) and running the test. Account B already has a log at that point. Why does the query return no rows? Account A is active, and its two entries have yet to be inserted.

## Where sign-in fits

The tests simulate a trusted backend using a restricted database role. Within a transaction, `SET LOCAL cadence.account_id` supplies the account ID to PostgreSQL's row-level security policies. The policies filter reads and check writes. Committing ends that account selection.

The [TypeScript API](../api/README.md) resolves a session cookie to an account before selecting it on a database connection. [database.ts](../api/database.ts) keeps that connection for the entire transaction. [002_auth.sql](002_auth.sql) adds credentials, sessions and rate limits. [grants.sql](grants.sql) grants the application role access to the schema and tables. The command-line tutorial still uses disposable bearer tokens. See [Phase 3.4](../PHASE-3.4.md) for sign-in and [deployment](../DEPLOY.md) for migrations.
