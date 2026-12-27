CREATE TABLE users (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  cv TEXT,
  prefs TEXT,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  company TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  geo TEXT NOT NULL DEFAULT '',
  salary TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  posted_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX jobs_live ON jobs (expires_at);
CREATE INDEX jobs_source ON jobs (source, seen_at);
CREATE TABLE matches (
  user_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  verdict TEXT NOT NULL,
  job TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, job_id)
) WITHOUT ROWID;
CREATE TABLE applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  job TEXT NOT NULL,
  status TEXT NOT NULL,
  kit TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  applied_at INTEGER,
  follow_up_at INTEGER,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, job_id)
);
CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  ran_at INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  jobs INTEGER NOT NULL DEFAULT 0,
  fails INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE usage (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  what TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, who, what)
) WITHOUT ROWID;
