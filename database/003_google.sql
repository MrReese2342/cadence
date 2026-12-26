-- Keep every account ID, tracker and password. Retire the old reset data.
ALTER TABLE cadence.credentials
  DROP COLUMN recovery_hash,
  ALTER COLUMN password_hash DROP NOT NULL,
  ADD COLUMN google_subject text UNIQUE,
  ADD CONSTRAINT usable_login CHECK (password_hash IS NOT NULL OR google_subject IS NOT NULL);
