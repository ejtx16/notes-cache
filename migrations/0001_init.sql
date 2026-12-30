-- The saved version and the draft live side by side, so autosave never
-- changes what readers of a shared note can see.
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  doc TEXT,
  html TEXT,
  excerpt TEXT NOT NULL DEFAULT '',
  words INTEGER NOT NULL DEFAULT 0,
  cover TEXT,
  thumb TEXT,
  draft_title TEXT,
  draft_doc TEXT,
  draft_cover TEXT,
  has_draft INTEGER NOT NULL DEFAULT 0,
  starred INTEGER NOT NULL DEFAULT 0,
  share_slug TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX notes_by_owner ON notes (owner_id, updated_at DESC);

CREATE TABLE likes (
  note_id TEXT NOT NULL REFERENCES notes (id) ON DELETE CASCADE,
  guest_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (note_id, guest_id)
);
