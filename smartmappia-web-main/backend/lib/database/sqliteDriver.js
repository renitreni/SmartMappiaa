'use strict';

// Opens a SQLite file through either better-sqlite3 (native addon) or Node's built-in
// node:sqlite (Node >= 22.13, run with --experimental-sqlite before Node 24). The built-in
// driver is wrapped to expose the small better-sqlite3 surface the adapter relies on.
// SQLITE_DRIVER=better-sqlite3|node|auto (auto prefers better-sqlite3 when installed).

function wantNode() {
  const choice = (process.env.SQLITE_DRIVER || 'auto').toLowerCase();
  if (choice === 'node') return true;
  if (choice === 'better-sqlite3') return false;
  try {
    require.resolve('better-sqlite3');
    return false;
  } catch {
    return true;
  }
}

function wrapStatement(stmt) {
  const reader = stmt.columns().length > 0;
  return {
    reader,
    columns: () => stmt.columns(),
    all: (...params) => stmt.all(...params),
    get: (...params) => stmt.get(...params),
    run: (...params) => stmt.run(...params),
  };
}

function wrapNode(DatabaseSync, file) {
  const db = new DatabaseSync(file);
  return {
    pragma: (text) => { db.exec(`PRAGMA ${text}`); },
    function: (name, options, fn) => {
      if (typeof options === 'function') db.function(name, options);
      else db.function(name, { varargs: !!options.varargs, deterministic: !!options.deterministic }, fn);
    },
    prepare: (sql) => wrapStatement(db.prepare(sql)),
    exec: (sql) => db.exec(sql),
    transaction: (work) => (...args) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = work(...args);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw error;
      }
    },
    close: () => db.close(),
  };
}

function openDatabase(file) {
  if (wantNode()) {
    const { DatabaseSync } = require('node:sqlite');
    return wrapNode(DatabaseSync, file);
  }
  const Database = require('better-sqlite3');
  return new Database(file);
}

module.exports = { openDatabase };
