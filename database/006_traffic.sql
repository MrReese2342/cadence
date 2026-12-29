-- Store separate daily distributions, not one row per visitor.
CREATE TABLE cadence.traffic (
  day date NOT NULL REFERENCES cadence.visit_days(day) ON DELETE CASCADE,
  source text NOT NULL,
  metric text NOT NULL CHECK (metric IN ('device','browser','language','hour')),
  label text NOT NULL,
  views integer NOT NULL DEFAULT 1,
  PRIMARY KEY(day, source, metric, label)
);
