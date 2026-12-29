# Cadence admin

Run the standard owner migration before deploying. Only the migration operator can assign the single admin. Confirm the account ID out of band with the owner, preferably using an existing Google-linked account. Cadence does not verify email addresses on password registration.

With MIGRATION_DATABASE_URL in an owner-only environment, run:

    node database/notifications.mjs <confirmed-account-uuid>

This creates a persistent VAPID pair once. Repeating the command for the same ID keeps existing keys. Never expose the owner URL or private key in frontend variables or logs. To revoke access and delete all push subscriptions and keys, run:

    node database/notifications.mjs off

Visit /admin in Chrome over HTTPS and sign in. Select categories, enable notifications, allow the browser permission, then send a test. Repeat on each device and after signing out or session expiry (seven days). Subscription delivery supports the configured Google, Mozilla and Apple push hosts. Browser and OS settings can prevent delivery. A successful send means the provider accepted the request. There is no durable delivery queue.

The report polls every 30 seconds when visible. Registration dates are available from migration 005. The total includes earlier accounts. Milestones at 10, 25, 50, 100, 250, 500 and every 1,000 accounts replace the signup alert when enabled.

Landing views count successful anonymous home opens visible at the 1.5 second check. Refreshes can count again. Common bots are filtered, with an in-memory IP digest rate limit reset every ten minutes. Daily totals use Europe/Paris time. Old buckets are pruned on the first view of each new day, keeping 30 days. Only one visit alert is sent per minute. No tracker contents or email addresses are sent in push messages.

Run npm run test:notifications with local PostgreSQL tools and Edge. The integration test uses a temporary cluster and stubs the push provider.
