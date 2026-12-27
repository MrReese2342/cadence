-- Keep existing tracker IDs and colors valid while expanding the picker.
ALTER TABLE cadence.trackers
  DROP CONSTRAINT trackers_icon_check,
  DROP CONSTRAINT trackers_color_check,
  ADD CONSTRAINT trackers_icon_check CHECK (icon BETWEEN 0 AND 33),
  ADD CONSTRAINT trackers_color_check CHECK (color IN (
    '#73edc4', '#b49aff', '#ff996f', '#71bcff', '#f4ce69', '#fa91be',
    '#69d9ed', '#b1e878', '#ff858d'
  ));
