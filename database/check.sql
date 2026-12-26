-- Only run in the disposable cluster created by check.mjs.
CREATE ROLE cadence_app NOSUPERUSER NOBYPASSRLS;
\ir grants.sql

INSERT INTO cadence.accounts VALUES
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
INSERT INTO cadence.trackers
  SELECT id, '0', 'Steps', 'steps', 10000, false, false, '#73edc4', 0
  FROM cadence.accounts;
INSERT INTO cadence.trackers VALUES
  ('00000000-0000-4000-8000-000000000002', 'water', 'Water', 'L', 2.5, false, true, '#71bcff', 3);
INSERT INTO cadence.entries VALUES
  ('00000000-0000-4000-8000-000000000002', 'morning', '0', '2026-03-05', 2500);

-- Exercise the policies as an ordinary application role, never as the owner.
SET ROLE cadence_app;
BEGIN;
SET LOCAL cadence.account_id = '00000000-0000-4000-8000-000000000001';
DO $$
DECLARE
  me uuid := current_setting('cadence.account_id')::uuid;
BEGIN
  IF (SELECT count(*) FROM cadence.accounts) <> 1
      OR (SELECT count(*) FROM cadence.trackers) <> 1
      OR EXISTS (SELECT FROM cadence.entries) THEN
    RAISE EXCEPTION 'Another account is visible';
  END IF;

  INSERT INTO cadence.entries VALUES
    (me, 'morning', '0', '2026-03-05', 6000),
    (me, 'evening', '0', '2026-03-05', 4000);
  IF (SELECT sum(value) FROM cadence.entries) IS DISTINCT FROM 10000 THEN
    RAISE EXCEPTION 'Split logs did not add up';
  END IF;

  BEGIN
    INSERT INTO cadence.entries VALUES (me, 'x', 'water', '2026-03-05', 1);
    RAISE EXCEPTION 'Referenced another account’s tracker';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO cadence.entries VALUES
      ('00000000-0000-4000-8000-000000000002', 'x', '0', '2026-03-05', 1);
    RAISE EXCEPTION 'Wrote to another account';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO cadence.entries VALUES (me, 'x', '0', '2026-03-05', 0);
    RAISE EXCEPTION 'Accepted a zero amount';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  DELETE FROM cadence.trackers WHERE id = '0';
  IF EXISTS (SELECT FROM cadence.entries) THEN
    RAISE EXCEPTION 'Deleting a tracker left entries behind';
  END IF;
END $$;
COMMIT;

DO $$
BEGIN
  IF EXISTS (SELECT FROM cadence.accounts) OR EXISTS (SELECT FROM cadence.trackers)
      OR EXISTS (SELECT FROM cadence.entries) THEN
    RAISE EXCEPTION 'The previous account leaked outside its transaction';
  END IF;
END $$;

BEGIN;
SET LOCAL cadence.account_id = '00000000-0000-4000-8000-000000000002';
DO $$
BEGIN
  IF (SELECT count(*) FROM cadence.trackers) <> 2
      OR (SELECT sum(value) FROM cadence.entries) IS DISTINCT FROM 2500 THEN
    RAISE EXCEPTION 'The other account’s data changed';
  END IF;
END $$;
COMMIT;
