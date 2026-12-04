'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MIGRATIONS_DIR = path.join(__dirname, '../../migrations/sqlite');

// Applies migrations/sqlite/*.sql once each, in name order. Applied files are
// checksummed; editing one is an error (add a new migration instead).
function migrateSqlite(sqlite) {
  const db = sqlite.raw();
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    checksum text NOT NULL,
    applied_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`);
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((n) => /^\d+_[a-z0-9_]+\.sql$/i.test(n)).sort();
  const applied = [];
  for (const name of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');
    const row = db.prepare('SELECT checksum FROM schema_migrations WHERE name = ?').get(name);
    if (row) {
      if (row.checksum !== checksum) {
        throw new Error(`Applied migration ${name} was changed; create a new migration instead`);
      }
      continue;
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations(name, checksum) VALUES (?, ?)').run(name, checksum);
      db.exec('COMMIT');
      applied.push(name);
    } catch (error) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${name} failed: ${error.message}`, { cause: error });
    }
  }
  sqlite.refreshSchema();
  return { files: files.length, applied };
}

module.exports = { migrateSqlite, MIGRATIONS_DIR };
