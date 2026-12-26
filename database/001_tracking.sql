CREATE SCHEMA cadence;

-- Sign-in credentials are stored separately from tracking data.
CREATE TABLE cadence.accounts (
  id uuid PRIMARY KEY
);

CREATE TABLE cadence.trackers (
  account_id uuid NOT NULL REFERENCES cadence.accounts(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (id <> ''),
  name text NOT NULL CHECK (btrim(name) <> ''),
  unit text NOT NULL CHECK (btrim(unit) <> ''),
  goal numeric NOT NULL CHECK (goal >= 0 AND goal < 'Infinity'::numeric),
  weekly boolean NOT NULL,
  bar boolean NOT NULL,
  color text NOT NULL CHECK (color IN (
    '#73edc4', '#b49aff', '#ff996f', '#71bcff', '#f4ce69', '#fa91be'
  )),
  icon smallint NOT NULL CHECK (icon BETWEEN 0 AND 7),
  PRIMARY KEY (account_id, id)
);

CREATE TABLE cadence.entries (
  account_id uuid NOT NULL,
  id text NOT NULL CHECK (id <> ''),
  tracker_id text NOT NULL,
  logged_on date NOT NULL CHECK (isfinite(logged_on)),
  value numeric NOT NULL CHECK (value > 0 AND value < 'Infinity'::numeric),
  PRIMARY KEY (account_id, id),
  FOREIGN KEY (account_id, tracker_id)
    REFERENCES cadence.trackers(account_id, id) ON DELETE CASCADE
);

-- Split logs are intentional. Multiple entries may share the same date.
CREATE INDEX entries_by_tracker_date
  ON cadence.entries (account_id, tracker_id, logged_on);

-- The API sets this transaction-local value after verifying a session.
-- With no account selected, each predicate evaluates to NULL and denies access.
ALTER TABLE cadence.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cadence.trackers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cadence.entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_account ON cadence.accounts
  USING (id = nullif(current_setting('cadence.account_id', true), '')::uuid);
CREATE POLICY own_trackers ON cadence.trackers
  USING (account_id = nullif(current_setting('cadence.account_id', true), '')::uuid);
CREATE POLICY own_entries ON cadence.entries
  USING (account_id = nullif(current_setting('cadence.account_id', true), '')::uuid);
