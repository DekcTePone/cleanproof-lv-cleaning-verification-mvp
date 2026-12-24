-- The table behind launch/worker.js, in a Cloudflare D1 database that is connected to the site under the name VISITS.
-- "page" is an address on the site, or one of: /demo/ (the demo was opened), email (the email button), print (a list was printed).
CREATE TABLE IF NOT EXISTS visits (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  source TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (day, page, source)
) WITHOUT ROWID;
