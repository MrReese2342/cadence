-- Starter templates use numeric IDs. Manually created trackers use UUIDs.
ALTER TABLE cadence.accounts ADD COLUMN created_tracker boolean NOT NULL DEFAULT false;
UPDATE cadence.accounts a SET created_tracker = true
WHERE EXISTS (
  SELECT 1 FROM cadence.trackers t WHERE t.account_id = a.id AND t.id !~ '^[0-9]+$'
);
