# Deploy Cadence

Cadence runs as one Node web service with a persistent PostgreSQL database. Express serves the compiled React site and API at the same origin. A static-only host cannot run the server.

## Run on your computer

Install Node 22.14 or compatible and put PostgreSQL 17 tools (`pg_ctl`, `psql`, `initdb`) on PATH. From the project root run `npm ci`, then `npm run local`. Open [the app](http://127.0.0.1:3000). Stop it with Ctrl+C and run the same command to reopen it. The launcher creates a separate cluster and random credentials under `%LOCALAPPDATA%\Cadence\local` on Windows or `~/.cadence/local` elsewhere. Keep the folder private. Back up the entire folder while stopped and keep PostgreSQL on the same major version until you perform a database upgrade.

## Prepare hosting

1. Choose a Node service or container host offering an HTTPS domain and persistent PostgreSQL. Use a dedicated database. Ensure your schema owner can create a restricted login called `cadence_app`, or ask the database administrator to create that role first. It must have LOGIN, NOSUPERUSER and NOBYPASSRLS and must not own the schema. Back up any existing database before migrating.
2. Build from the project root with `npm ci --include=dev` and `npm run build`, or use `docker build -t cadence .`. Keep the working directory at the application root. The image includes the migration scripts.
3. Generate a random application role password in a password manager. Supply the following secrets **only to a one-off migration job**.

| Variable | Value |
| --- | --- |
| `MIGRATION_DATABASE_URL` | Owner connection string to the target database |
| `CADENCE_DB_PASSWORD` | Random password of at least 24 characters for the initial creation of cadence_app |

4. Run `npm run db:migrate` in the job. The migration takes a transaction lock, creates missing tables and applies grants. It never resets an existing role password. Rerun it before each release. An existing Phase 3.3 schema keeps its records. Legacy accounts have no credentials and are never automatically linked to a new signup.
5. Configure the **web service** separately. See [.env.example](.env.example). Keep real values in the host's secret manager. Use the provider's verified TLS settings for both database connections. URL-encode special characters in passwords.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Connection string for cadence_app on the same database |
| `APP_ORIGIN` | Exact public HTTPS origin, for example `https://cadence.example.com`, without a trailing slash or path |
| `PORT` | Host-provided port, default 3000 |
| `TRUST_PROXY_HOPS` | Default 0. Set to 1 only when exactly one trusted reverse proxy overwrites forwarded client IPs and direct access is blocked. Incorrect values can cause shared or ineffective sign-in limits. |
| `NODE_ENV` | `production` |

6. Start with `npm start` or the Docker image's default command. Route HTTPS traffic to the internal HTTP port, redirect plain HTTP to HTTPS at the edge, and use `GET /api/health` for readiness. Never publish Vite or the tutorial server. Enable database backups and test restores.

## Verify the release

Check the health endpoint for HTTP 200. Register a test user, log an entry and reload. Sign out and confirm another account cannot see the entry. Restart the service and check the first account again. The database holds sessions and sign-in limits across restarts. If startup fails, check migrations and role permissions. If writes return 403, compare the actual browser origin with APP_ORIGIN.

Registration is open. Mailbox verification, email delivery and MFA are outside this release. Restrict access at the hosting layer for a private beta. Keep request bodies, cookies, identity tokens and database URLs out of logs. Browser records and local accounts are separate from a new hosted database. A JSON export is a copy of tracker data, not a backup of credentials or a server import.

## Optional Cloudflare Web Analytics

1. In [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/get-started/), add the hostname from `APP_ORIGIN`, for example `webcadence.app`. Choose manual JS snippet installation. Leave DNS unchanged.
2. The public token for `https://webcadence.app` is already configured. For another site or a replacement token, open the Cadence service in Render and select Environment. Set `CLOUDFLARE_WEB_ANALYTICS_TOKEN` to the public 32-character hexadecimal token from `data-cf-beacon`. Save and deploy. Cadence inserts the script automatically.
3. Visit the homepage signed out. In browser network tools check for `beacon.min.js` and a request to `cloudflareinsights.com/cdn-cgi/rum`. Switch tabs to flush performance data. Allow a few minutes for the dashboard to update. Content blockers can prevent reporting.

Only the HTTPS homepage on the configured host without a session cookie receives the beacon. Localhost, login, registration and workspace pages are excluded. This measures landing traffic, not signups. Set the variable to `off` and redeploy to disable reporting. Removing the variable restores the site default.

Run `npm run build` then `node --test api/analytics-check.mjs` to check the HTML and security headers locally without contacting Cloudflare.

## Google sign-in

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/clients). Select or create a project, complete Branding and Audience, then choose **Create client → Web application**. If the project is in testing, add your account under Test users.
2. In **Authorized JavaScript origins**, add `http://127.0.0.1:3000` for the local launcher and your exact HTTPS origin for production. For the temporary dashboard add `http://127.0.0.1:5174`. This uses a popup with a JavaScript callback. No redirect URI or client secret is needed.
3. Put `GOOGLE_CLIENT_ID=your-public-id.apps.googleusercontent.com` in the project root's ignored `.env` file and in the host's runtime environment. Restart Cadence. Without this setting only email and password appear.
4. Choose **Continue with Google**. Existing email accounts require their Cadence password once to link. Test with your own account before opening registration to others. See [Google’s setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and [token verification guide](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

For upgrades, back up PostgreSQL and run `npm run db:migrate` before restarting the deployed service. The local launcher runs migrations automatically. Migration 003 retires all prior reset codes while preserving account IDs, passwords and tracking history.
