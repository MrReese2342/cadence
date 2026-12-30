-- NULL uses the extension's suggestion for the current unit.
ALTER TABLE cadence.trackers ADD COLUMN quick_add numeric
  CHECK (quick_add >= 0.0001 AND quick_add < 'Infinity'::numeric AND quick_add = round(quick_add, 4));
