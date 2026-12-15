-- Optional, separate from the community review queue. One counter per UTC day.
CREATE TABLE IF NOT EXISTS assistant_daily_budget (
  day TEXT PRIMARY KEY NOT NULL,
  used INTEGER NOT NULL CHECK (used >= 0)
);
