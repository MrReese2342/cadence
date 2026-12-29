-- Historical registration times are unknown. Only future inserts get a date.
ALTER TABLE cadence.credentials ADD COLUMN joined_at timestamptz;
ALTER TABLE cadence.credentials ALTER COLUMN joined_at SET DEFAULT now();
CREATE INDEX registrations_by_date ON cadence.credentials(joined_at);

-- Only the database owner can designate an administrator or change VAPID keys.
CREATE TABLE cadence.notification_owner (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  account_id uuid UNIQUE NOT NULL REFERENCES cadence.credentials(account_id) ON DELETE CASCADE,
  public_key text NOT NULL,
  private_key text NOT NULL
);
CREATE TABLE cadence.push_devices (
  ref uuid PRIMARY KEY REFERENCES cadence.sessions(ref) ON DELETE CASCADE,
  endpoint text UNIQUE NOT NULL,
  keys jsonb NOT NULL,
  visits boolean NOT NULL,
  registrations boolean NOT NULL,
  milestones boolean NOT NULL
);
CREATE TABLE cadence.visit_days (
  day date PRIMARY KEY,
  views integer NOT NULL,
  last_alert timestamptz NOT NULL
);
