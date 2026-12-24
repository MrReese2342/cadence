# Cadence

Run npm ci on a fresh checkout with Node 22.14 or compatible. Run npm run dev and open http://localhost:5173 in the same browser profile each time. Use npm run build to type-check and compile. Run npm test in a second terminal while the dev server is running. The Playwright test uses Microsoft Edge.

## First session

Choose Demo · Start tracking to switch to personal records. The six default trackers have editable example goals. Use the three dots to change or remove them. Select New tracker for presets or your own unit. Press + on a card to add an amount. For cumulative step counters, enter the difference or edit the existing total in History. Each entry adds to the total.

Select a card title for Insights. Cards show 14 days or weeks ending at the selected date. Weeks begin Monday. Missing periods display zero. Reload after midnight to reset the date.

## Data

Browser local storage is specific to the origin and profile. Clearing site data deletes records. Use Settings to export JSON regularly and before changing browsers or ports. Restoring replaces the active workspace. Keep backups private. Use one tab for edits.

## Development

Start in model.ts for types, suggestions and aggregation. main.tsx handles React state, forms and Recharts. style.css contains the responsive layout. Try adding a new template and covering its weekly total in cadence.spec.ts.

For a mobile client, move model.ts into a shared TypeScript package, use Expo with React Native for screens, and introduce authenticated sync with per-user PostgreSQL access controls before handling other people's data.

