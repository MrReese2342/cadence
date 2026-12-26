# Cadence API

Start in a VS Code terminal at the project root. Use Node 22.14 or compatible, run `npm ci` on a fresh checkout, and make sure PostgreSQL 17's `initdb`, `pg_ctl` and `psql` are on your PATH. Run the demo as a regular user. React can stay closed.

## Follow your first request

To try the API from the React dashboard, run `npm run dev:full` and follow [the Chrome walkthrough](../PHASE-3.3.md). To see the same calls printed in a terminal, run the command below.

```sh
npm run learn:api
```

[learn.mjs](learn.mjs) starts Express and a temporary PostgreSQL database on your computer. Watch for two separate `201 Created` responses. Each contains a new entry ID, even though both logs refer to Steps on the same day. The client adds 6,000 and 4,000 to get 10,000. The attempt to save `"500"` gets a `400` because that value is a string. Only the two valid entries are stored.

Follow the 6,000-step request through the code.

1. In [app.ts](app.ts), Express matches `POST /api/entries`. The server looks up the bearer token to identify the account. The caller only supplies the tracker, date and amount.
2. In [validation.ts](validation.ts), Zod checks the JSON at runtime. TypeScript checks the code when we build it, but a client can send arbitrary JSON.
3. In [store.ts](store.ts), `createEntry` generates an ID. The SQL uses placeholders such as `$1` for the account and `$2` for the entry ID. The driver sends those values separately from the SQL text.
4. In [database.ts](database.ts), `withAccount` borrows a connection, starts a transaction and selects the account for that transaction. PostgreSQL's [row-level security policies](../database/001_tracking.sql) check the row. The transaction commits on success or rolls back on failure, then releases the connection.
5. Express returns the saved row as JSON, with its address in the `Location` header. The field names match [the React model](../model.ts).

## Try it yourself in PowerShell

Run `npm run dev:api` in the first terminal. It starts with six trackers and no logs. Open [the health check](http://127.0.0.1:3001/api/health) to check the connection. In a second terminal, paste the following commands and enter the temporary token from the first terminal when prompted.

```powershell
$base = 'http://127.0.0.1:3001/api'
$token = Read-Host 'Paste the temporary demo token'
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri "$base/trackers/0" -Headers $headers

$body = @{
    tracker = '0'
    date = '2026-03-05'
    value = 6000
} | ConvertTo-Json
$entry = Invoke-RestMethod -Uri "$base/entries" -Headers $headers -Method Post -ContentType 'application/json' -Body $body
$entry
Invoke-RestMethod -Uri "$base/entries?tracker=0&from=2026-03-05&to=2026-03-05" -Headers $headers
```

**Exercise** — Change `6000` to `4000` and repeat the block starting at `$body`. Compare the two IDs. To undo just the latest log, run the following commands.

```powershell
Invoke-RestMethod -Uri "$base/entries/$($entry.id)" -Headers $headers -Method Delete
Invoke-RestMethod -Uri "$base/entries?tracker=0" -Headers $headers
```

Press Ctrl+C in the first terminal to stop the demo. **Demo data is temporary.** The next run creates a fresh database and token. Your browser records are separate.

## HTTP reference

The standalone tutorial (`npm run dev:api`) uses temporary bearer tokens. The connected dashboard and production site use [account sessions](../PHASE-3.4.md). Both accept JSON on POST and PUT, with a 16 KiB request size limit. `GET /api/health` is public.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/health` | `200` if PostgreSQL answers, otherwise `503` |
| GET | `/api/trackers` or `/api/entries` | Array of your records |
| GET | `/api/trackers/:id` or `/api/entries/:id` | One record |
| POST | `/api/trackers` or `/api/entries` | `201` with the newly created record |
| PUT | `/api/trackers/:id` or `/api/entries/:id` | `200` with the replacement, keeping its ID |
| DELETE | `/api/trackers/:id` or `/api/entries/:id` | `204` with no body. Deleting a tracker also deletes its logs |

Filter entries by any combination of `tracker`, `from` and `to`. Dates are calendar days in `YYYY-MM-DD` format and both boundaries are inclusive. Example request path `/api/entries?tracker=0&from=2026-03-01&to=2026-03-31`.

POST and PUT take the same complete body. Omit the ID and account. A tracker can have a goal of zero, as in this custom tracker.

```json
{
  "name": "Magnesium",
  "unit": "mg",
  "goal": 0,
  "weekly": false,
  "bar": true,
  "color": "#73edc4",
  "icon": 6
}
```

An entry needs a positive number. Use the ID of an existing tracker, such as the demo Steps tracker.

```json
{ "tracker": "0", "date": "2026-03-05", "value": 6000 }
```

Look for `400` on invalid input, `401` for a missing or unknown token, `404` for an unavailable record, `413` for an oversized body and `415` for an unsupported content type. Validation errors include an `issues` array with field names and messages.

Run `npm run test:api` to exercise these routes against PostgreSQL. [integration.mjs](integration.mjs) uses two accounts and a pool limited to one connection so the same connection has to switch accounts safely.

## Persistent databases

Use `npm run local` to build the full site and start a persistent PostgreSQL database for this computer. Open [Cadence](http://127.0.0.1:3000) and create an account. For an existing database or web host, follow the [deployment guide](../DEPLOY.md). Only use `npm run dev:db` with a development database where running the Vite dev server is appropriate.
