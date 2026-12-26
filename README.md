# Cadence

Use Node 22.14 or compatible and PostgreSQL 17 tools on your PATH. Run `npm ci` on a fresh checkout, then `npm run local`. Open [Cadence](http://127.0.0.1:3000) and create an account. [Enable Google sign-in](DEPLOY.md#google-sign-in) if desired. Read the [authentication walkthrough](PHASE-3.4.md) and [deployment guide](DEPLOY.md).

## Choose your workspace

| Command | Open | Where edits go |
| --- | --- | --- |
| `npm run dev` | [Browser workspace](http://localhost:5173) | This browser's demo or personal storage |
| `npm run dev:full` | [Temporary API](http://127.0.0.1:5174) | A new PostgreSQL database that clears on shutdown |
| `npm run local` | [Persistent app](http://127.0.0.1:3000) | Private local PostgreSQL folder |
| `npm run dev:db` | [Configured database](http://127.0.0.1:5175) | A [separately configured database](DEPLOY.md) |

Follow [a click from React to PostgreSQL](PHASE-3.3.md) in Chrome DevTools. Browser storage and database accounts are independent. No automatic import runs.

## First session

New accounts can select interests, choose a goal style and review trackers before saving. Skipping adds nine defaults. Soft feedback sounds are enabled by default after interaction. Mute them during setup or in Settings. Overview groups daily and weekly trackers separately. Each target has a liquid progress bar. Trackers without a target are excluded from the goal counts. From Settings, **Personalize dashboard** suggests additional activities and **Show walkthrough** opens the guide. The language selector on the sign-in screen and in Settings remembers English or French in this browser.

To try the first-run experience without affecting real accounts, use `npm run dev:full` and register with test details at [the temporary dashboard](http://127.0.0.1:5174). Stopping the server clears this database.

In the browser workspace, choose Demo · Start tracking to switch to personal records. The six default trackers have editable example goals. Use the three dots to change or remove them. Select New tracker for presets or your own unit. Press + on a card to add an amount. For cumulative step counters, enter the difference or edit the existing total in History. Each entry adds to the total.

Select a card title for Insights. Cards show 14 days or weeks ending at the selected date. Weeks begin Monday. Missing periods display zero. Reload after midnight to reset the date.

## Data

Browser local storage is specific to the origin and profile. Clearing site data deletes records. Use Settings to export JSON regularly and before changing browsers or ports. Restoring replaces the active workspace. Keep backups private. Use one tab for edits.

## Development

Phase 3 covers [PostgreSQL](database/README.md), the [TypeScript API](api/README.md) and the [React connection](PHASE-3.3.md). With PostgreSQL 17 tools on your PATH, run `npm run learn:api` to see real requests, responses and a validation error. Use `npm run dev:api` for a standalone API session with disposable data.

Run `npm run test:db` for SQL, `npm run test:api` for HTTP, `npm run test:full` for the connected dashboard and `npm run test:auth` for the compiled site and authentication. Each creates its own temporary database. The browser tests use Edge. Run `npm test` with `npm run dev` on port 5173 for browser-only tests.

Start in model.ts for types, suggestions and aggregation. main.tsx handles React state, forms and Recharts. style.css contains the responsive layout. Try adding a new template and covering its weekly total in cadence.spec.ts.

For a mobile client, move model.ts into a shared TypeScript package, use Expo with React Native for screens, and introduce authenticated sync with per-user PostgreSQL access controls before handling other people's data.

