import { randomUUID } from "node:crypto";
import type { Pool, QueryResultRow } from "pg";
import type { Entry, Tracker } from "../model.js";
import { withAccount } from "./database.js";

// pg returns NUMERIC as text and DATE as a Date by default. These projections
// match the browser's number and calendar-day types, independent of timezone.
const trackerFields =
  "id, name, unit, goal::float8 AS goal, weekly, bar, color, icon";
const entryFields = `id, tracker_id AS tracker,
  to_char(logged_on, 'YYYY-MM-DD') AS date, value::float8 AS value`;

export function trackingStore(pool: Pool, accountId: string) {
  // $1 is always the account selected by the server. User input is passed
  // separately from the SQL text, starting at $2.
  function rows<T extends QueryResultRow>(sql: string, values: unknown[] = []) {
    return withAccount(pool, accountId, async (db) => {
      const result = await db.query<T>(sql, [accountId, ...values]);
      return result.rows;
    });
  }

  return {
    quickTrackers() {
      return rows<Tracker & { quickAdd: number | null }>(
        `SELECT ${trackerFields}, quick_add::float8 AS "quickAdd"
         FROM cadence.trackers WHERE account_id=$1 ORDER BY name,id`,
      );
    },
    async setQuickAdd(id: string, unit: string, value: number | null) {
      return (
        await rows<{ id: string; quickAdd: number | null }>(
          `UPDATE cadence.trackers SET quick_add=$4
         WHERE account_id=$1 AND id=$2 AND unit=$3
         RETURNING id, quick_add::float8 AS "quickAdd"`,
          [id, unit, value],
        )
      )[0];
    },
    trackers() {
      return rows<Tracker>(
        `SELECT ${trackerFields} FROM cadence.trackers
         WHERE account_id = $1 ORDER BY name, id`,
      );
    },
    async tracker(id: string) {
      return (
        await rows<Tracker>(
          `SELECT ${trackerFields} FROM cadence.trackers
         WHERE account_id = $1 AND id = $2`,
          [id],
        )
      )[0];
    },
    async createTracker(t: Omit<Tracker, "id">) {
      // Claim this milestone atomically with the insert, even across tabs.
      return (
        await rows<Tracker & { first: boolean }>(
          `WITH milestone AS (
             UPDATE cadence.accounts SET created_tracker=true
             WHERE id=$1 AND NOT created_tracker RETURNING id
           )
           INSERT INTO cadence.trackers (account_id, id, name, unit, goal, weekly, bar, color, icon)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           RETURNING ${trackerFields}, EXISTS (SELECT 1 FROM milestone) AS first`,
          [
            randomUUID(),
            t.name,
            t.unit,
            t.goal,
            t.weekly,
            t.bar,
            t.color,
            t.icon,
          ],
        )
      )[0];
    },
    async replaceTracker(id: string, t: Omit<Tracker, "id">) {
      return (
        await rows<Tracker>(
          `UPDATE cadence.trackers SET name=$3, unit=$4, goal=$5, weekly=$6, bar=$7, color=$8, icon=$9,
           quick_add=CASE WHEN unit=$4 THEN quick_add END
         WHERE account_id=$1 AND id=$2 RETURNING ${trackerFields}`,
          [id, t.name, t.unit, t.goal, t.weekly, t.bar, t.color, t.icon],
        )
      )[0];
    },
    async deleteTracker(id: string) {
      // The composite foreign key also removes this tracker's entries.
      return (
        await rows<{ id: string }>(
          "DELETE FROM cadence.trackers WHERE account_id=$1 AND id=$2 RETURNING id",
          [id],
        )
      )[0];
    },
    entries(filters: { tracker?: string; from?: string; to?: string }) {
      return rows<Entry>(
        `SELECT ${entryFields} FROM cadence.entries
         WHERE account_id=$1
           AND ($2::text IS NULL OR tracker_id=$2)
           AND ($3::date IS NULL OR logged_on >= $3)
           AND ($4::date IS NULL OR logged_on <= $4)
         ORDER BY logged_on DESC, id`,
        [filters.tracker, filters.from, filters.to],
      );
    },
    async entry(id: string) {
      return (
        await rows<Entry>(
          `SELECT ${entryFields} FROM cadence.entries
         WHERE account_id=$1 AND id=$2`,
          [id],
        )
      )[0];
    },
    async createEntry(e: Omit<Entry, "id">) {
      return (
        await rows<Entry>(
          `INSERT INTO cadence.entries (account_id, id, tracker_id, logged_on, value)
         VALUES ($1,$2,$3,$4,$5) RETURNING ${entryFields}`,
          [randomUUID(), e.tracker, e.date, e.value],
        )
      )[0];
    },
    async replaceEntry(id: string, e: Omit<Entry, "id">) {
      return (
        await rows<Entry>(
          `UPDATE cadence.entries SET tracker_id=$3, logged_on=$4, value=$5
         WHERE account_id=$1 AND id=$2 RETURNING ${entryFields}`,
          [id, e.tracker, e.date, e.value],
        )
      )[0];
    },
    async deleteEntry(id: string) {
      return (
        await rows<{ id: string }>(
          "DELETE FROM cadence.entries WHERE account_id=$1 AND id=$2 RETURNING id",
          [id],
        )
      )[0];
    },
  };
}
