# Phase 3.3 — From a click to a database row

## Watch one save in Chrome

From the project root, run `npm run dev:full` and open [Cadence](http://127.0.0.1:5174). Look for **Temporary API** in the header. This command uses Node 22.14 or compatible and PostgreSQL 17 tools (`initdb`, `pg_ctl`, `psql`) on your PATH. It starts all three parts of the app for you.

1. Create a temporary account and continue. Press **F12** in Chrome. Open **Network**, select **Fetch/XHR**, then reload. After the session check, two requests read your trackers and entries.
2. Click **+** on Steps. Log `6000` and click **Save entry**.
3. Select the new `entries` request. In **Headers**, look for `POST` and `201 Created`. In **Payload**, find the tracker ID, today's date and the number `6000`.
4. Open **Response**. The saved row now has an `id`. Compare that ID with the one you get when you log another `4000` steps.
5. Reload. Open the `GET /api/entries` response. Both IDs are still there. The dashboard shows 10,000 steps because [totalsThrough](model.ts) sums the two rows.

**Try predicting the next request.** In History change the 4,000-step log to 3,500. Does Cadence add a third row? Check the method, URL, response ID and new total. You should see `PUT /api/entries/<id>`, the original ID and 9,500 steps.

Press Ctrl+C in the terminal to stop the demo. **Stopping clears this temporary database.** Use Settings → Export backup first if you want to keep a JSON copy.

## Follow the code in VS Code

| Open | Find | What happens |
| --- | --- | --- |
| [main.tsx](main.tsx) | `type: "saveEntry"` | React reads the form draft and asks the workspace to save it. |
| [useWorkspace.ts](useWorkspace.ts) | `case "saveEntry"` | The hook chooses the connected API or browser storage, then waits for the save to finish. |
| [trackingApi.ts](trackingApi.ts) | `saveRow` | `fetch` sends JSON. A new log uses POST. An edit puts the existing ID in the URL and uses PUT. |
| [api/auth.ts](api/auth.ts) | `tokenHash(req)` | Since Phase 3.4, Express looks up the session associated with the browser cookie. |
| [api/app.ts](api/app.ts) | `app.post("/api/entries"` | Express validates the input with Zod. |
| [api/store.ts](api/store.ts) | `createEntry` | PostgreSQL inserts the row in the account's transaction. `RETURNING` provides the saved record. |
| [useWorkspace.ts](useWorkspace.ts) | `setData(next)` | React receives a new state object. The dashboard, History and Insights all read it. |

### Why the dashboard waits

The initial read runs in a React effect. `Promise.all` starts the two reads together and waits until both are available. An empty entries array is valid. A failed request shows **Try again** so a network error cannot masquerade as an empty account.

Writes start in event handlers. A rejected save keeps the form open with your draft intact. The browser's `fetch` also resolves on a `400` response, so the client checks `response.ok`. If a connection drops during a write, reload and check History before submitting again. The database may have committed the change before the response was lost.

### Where records live

- `npm run dev` keeps the original personal and demo workspaces in this browser.
- `npm run dev:full` creates a temporary database with six trackers and no logs. Browser records are never copied into it.
- `npm run dev:db` needs a [configured PostgreSQL database](DEPLOY.md). Open [the configured dashboard](http://127.0.0.1:5175). Sign up to start with six default trackers.

Both development servers bind to loopback and use the [Phase 3.4 sign-in flow](PHASE-3.4.md). Use one editing tab and refresh to pick up changes made elsewhere. For deployment, use the compiled server.

### Check your work

Run `npm run test:full` with Edge installed. [The browser test](api/browser.mjs) starts its own temporary server, clicks the real forms, checks the database, and simulates failed requests. You can leave your other Cadence tabs open.
