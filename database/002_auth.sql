-- Authentication happens before the application can select an account for RLS.
-- These tables never contain tracker data or raw session / recovery tokens.
CREATE TABLE cadence.credentials (
  account_id uuid PRIMARY KEY REFERENCES cadence.accounts(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL CHECK (email = lower(email)),
  password_hash text NOT NULL,
  recovery_hash text NOT NULL
);

CREATE TABLE cadence.sessions (
  token_hash text PRIMARY KEY,
  ref uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES cadence.credentials(account_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_by_account ON cadence.sessions (account_id);
CREATE INDEX sessions_by_expiry ON cadence.sessions (expires_at);

CREATE TABLE cadence.auth_limits (
  bucket text PRIMARY KEY,
  attempts integer NOT NULL,
  resets_at timestamptz NOT NULL
);
CREATE INDEX auth_limits_expiry ON cadence.auth_limits (resets_at);
