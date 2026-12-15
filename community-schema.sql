-- On the MakeKit D1 database only.
CREATE TABLE IF NOT EXISTS tools (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, steps TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  bucket TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS tools_queue ON tools(status, created_at);
CREATE INDEX IF NOT EXISTS tools_daily_bucket ON tools(bucket, day);
-- Review with: SELECT id, name, steps, created_at FROM tools WHERE status='pending' ORDER BY created_at;
-- After review: UPDATE tools SET status='approved' WHERE id='<selected id>' AND status='pending';
