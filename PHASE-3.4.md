# Phase 3.4 — Who owns this entry?

Run `npm run local` and open [Cadence](http://127.0.0.1:3000). Create an account with a passphrase of at least 12 characters. Save your password in a password manager. Email is a login identifier. Cadence does not verify the mailbox or send reset links.

## Follow a sign-in

1. In Chrome open **F12 → Network → Fetch/XHR**. Keep the request details private. They can include passwords and Google identity tokens.
2. Register. [Auth.tsx](Auth.tsx) posts the form to `/api/auth/register`. [auth.ts](api/auth.ts) hashes the password with Argon2id. One database transaction creates the account, credentials and session. With Phase 5, the web client sends `personalize: true` so users can choose their own dashboard. Clients that omit the flag still get six default trackers.
3. [Welcome.tsx](Welcome.tsx) keeps the questionnaire in React state. Only the selected template IDs, goals, units and schedules go to `POST /api/starters`. The API validates the choices, looks up the templates and inserts them in a single transaction. A repeated request skips existing IDs, preserving customizations and history.
4. Reload. The browser sends an HttpOnly cookie to `GET /api/auth/session`. PostgreSQL stores a digest of the random session token. Sessions expire after seven days. The response includes a public reference identifying which session the tab loaded.
5. Choose Steps if needed and log 600 steps. [trackingApi.ts](trackingApi.ts) sends the reference in `X-Cadence-Session`. The server compares it with the cookie session. This prevents a stale tab from accidentally writing to another account. [database.ts](api/database.ts) selects the account for the duration of a transaction. PostgreSQL filters tracker rows using that account.
6. In Settings sign out, then create a second account and select Steps again. Both have a Steps tracker with ID `0`. Only the first should show 600 steps. Sign back in to verify it.

**Authentication** identifies the session owner. **Authorization** determines which rows that person may access.

## Google sign-in

Follow [Google setup](DEPLOY.md#google-sign-in). The browser asks Google for a signed identity token. The server verifies it with Google’s library and checks a random challenge tied to the browser. The stable Google subject identifies returning users. Cadence issues its own session cookie and discards the Google token.

If the Google email already belongs to a password account, confirm the existing password once before linking. A matching address alone cannot grant access. After linking, either login method opens the same trackers. Google-only accounts manage their passwords with Google.

Password users can change their password in Settings by entering the current one. There is no self-service reset for password-only accounts. Link Google before you lose access.

For the design background, see OWASP's [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) guides.
