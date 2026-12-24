CREATE TABLE IF NOT EXISTS shoots (
  id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  shoot_date TEXT,
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_shoots_user_updated
  ON shoots (user_email, updated_at);

CREATE INDEX IF NOT EXISTS idx_shoots_user_date
  ON shoots (user_email, shoot_date);
