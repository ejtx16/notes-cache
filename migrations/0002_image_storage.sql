-- Who added each picture, so it can be deleted with the last note that shows it.
CREATE TABLE images (
  key TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX images_by_owner ON images (owner_id);

-- One row: the size of all pictures together. Adding them up each time would read every row.
CREATE TABLE storage (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  bytes INTEGER NOT NULL
);
INSERT INTO storage (id, bytes) VALUES (1, 0);

-- What each visitor added today. Rows from earlier days are deleted.
CREATE TABLE usage (
  day INTEGER NOT NULL,
  visitor TEXT NOT NULL,
  notes INTEGER NOT NULL DEFAULT 0,
  images INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, visitor)
);
