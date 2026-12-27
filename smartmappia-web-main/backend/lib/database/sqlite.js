'use strict';

// SQLite adapter exposing the same surface as the PostgreSQL pool
// (query / transaction / health / close). Rows are decoded so callers see the
// same JS types node-pg would give them: Date for timestamps, boolean for
// flags, parsed JSON for json/array columns.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const { openDatabase } = require('./sqliteDriver');
const { translate } = require('./translate');
const functions = require('./functions');
const { round2 } = require('../money');

const CONSTRAINT_CODES = {
  SQLITE_CONSTRAINT_UNIQUE: '23505',
  SQLITE_CONSTRAINT_PRIMARYKEY: '23505',
  SQLITE_CONSTRAINT_FOREIGNKEY: '23503',
  SQLITE_CONSTRAINT_CHECK: '23514',
  SQLITE_CONSTRAINT_NOTNULL: '23502',
};

const FUNCTION_CALL = new RegExp(
  `^\\s*SELECT\\s+(?:public\\.)?(${Object.keys(functions).join('|')})\\s*\\(([\\s\\S]*)\\)\\s+AS\\s+(\\w+)\\s*;?\\s*$`,
  'i',
);

let db = null;
let schema = null;
const statements = new Map();
const translated = new Map();
const als = new AsyncLocalStorage();
let txnChain = Promise.resolve();
let txnOpen = null;

function resolvePath(url) {
  const raw = String(url || '').replace(/^sqlite:(\/\/)?/i, '');
  if (!raw) throw new Error('SQLITE_PATH (or DATABASE_URL=sqlite:<file>) is required');
  return raw === ':memory:' ? raw : path.resolve(raw);
}

function loadSchema(handle) {
  const columns = new Map();
  const byName = new Map();
  const tables = handle.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
  ).all();
  for (const { name } of tables) {
    const cols = handle.prepare(`PRAGMA table_info(${name})`).all().map((c) => ({ name: c.name, type: c.type || '' }));
    columns.set(name, cols);
    for (const c of cols) {
      const type = c.type.toLowerCase();
      if (!['text_ts', 'text_json', 'text_arr', 'integer_bool'].includes(type)) continue;
      if (!byName.has(c.name)) byName.set(c.name, type);
    }
  }
  const boolNames = new Set([...byName].filter(([, t]) => t === 'integer_bool').map(([n]) => n));
  return { columns, byName, boolNames };
}

function open(url) {
  if (db) return db;
  const file = resolvePath(url);
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = openDatabase(file);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.function('sm_now', { deterministic: false }, () => new Date().toISOString());
  db.function('sm_ts', (ms) => (ms === null || ms === undefined ? null : new Date(Number(ms)).toISOString()));
  db.function('sm_epoch', (iso) => (iso ? Date.parse(iso) / 1000 : null));
  db.function('num_nonnulls', { varargs: true, deterministic: true },
    (...args) => args.filter((a) => a !== null && a !== undefined).length);
  schema = loadSchema(db);
  return db;
}

function refreshSchema() {
  schema = loadSchema(db);
  statements.clear();
  translated.clear();
}

function bindValue(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return value;
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return value;
}

function normaliseJson(value, boolNames) {
  if (Array.isArray(value)) return value.map((v) => normaliseJson(v, boolNames));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      out[key] = boolNames.has(key) && (v === 0 || v === 1) ? v === 1 : normaliseJson(v, boolNames);
    }
    return out;
  }
  return value;
}

function decoderFor(stmt, aliases) {
  const cols = stmt.columns();
  const plan = cols.map((c) => {
    const declared = (c.type || '').toLowerCase();
    let kind = ['text_ts', 'text_json', 'text_arr', 'integer_bool'].includes(declared) ? declared : null;
    if (declared === 'numeric(14,2)') kind = 'money';
    if (!kind && aliases.has(c.name)) kind = 'text_json';
    if (!kind && schema.byName.has(c.name) && !c.column) kind = schema.byName.get(c.name);
    return { name: c.name, kind };
  }).filter((c) => c.kind);
  return (row) => {
    for (const { name, kind } of plan) {
      const v = row[name];
      if (v === null || v === undefined) continue;
      if (kind === 'text_ts') row[name] = typeof v === 'string' ? new Date(v) : v;
      else if (kind === 'money') row[name] = typeof v === 'number' ? round2(v) : v;
      else if (kind === 'integer_bool') row[name] = v === 1 || v === true;
      else if (typeof v === 'string') {
        try { row[name] = normaliseJson(JSON.parse(v), schema.boolNames); } catch { /* keep raw text */ }
      }
    }
    return row;
  };
}

// node:sqlite reports every failure as ERR_SQLITE_ERROR and puts SQLite's
// extended result code in `errcode`; better-sqlite3 names it in `code`.
const NODE_CONSTRAINT_CODES = { 2067: '23505', 1555: '23505', 787: '23503', 275: '23514', 1299: '23502' };

function wrapError(error) {
  const code = CONSTRAINT_CODES[error.code] || NODE_CONSTRAINT_CODES[error.errcode];
  if (code) error.code = code;
  return error;
}

function prepare(text) {
  let entry = statements.get(text);
  if (entry) return entry;
  let info = translated.get(text);
  if (!info) {
    info = translate(text, schema);
    translated.set(text, info);
  }
  const stmt = db.prepare(info.sql);
  entry = {
    stmt,
    paramOrder: info.paramOrder,
    decode: stmt.reader ? decoderFor(stmt, info.jsonAliases) : null,
  };
  if (statements.size > 500) statements.clear();
  statements.set(text, entry);
  return entry;
}

function execute(text, values = []) {
  try {
    const call = FUNCTION_CALL.exec(text);
    if (call) {
      const args = [...call[2].matchAll(/\$(\d+)/g)].map((m) => values[Number(m[1]) - 1]);
      const result = db.transaction(() => functions[call[1].toLowerCase()](db, ...args))();
      return { rows: [{ [call[3]]: result }], rowCount: 1 };
    }
    const { stmt, decode, paramOrder } = prepare(text);
    const params = paramOrder.map((index) => bindValue(values[index]));
    if (decode) {
      const rows = stmt.all(...params).map(decode);
      return { rows, rowCount: rows.length };
    }
    const info = stmt.run(...params);
    return { rows: [], rowCount: info.changes };
  } catch (error) {
    throw wrapError(error);
  }
}

async function query(text, values = []) {
  if (!als.getStore()) {
    while (txnOpen) await txnOpen;
  }
  return execute(text, values);
}

// better-sqlite3 has one connection, so a transaction must not interleave
// with other callers' statements: later work waits until it finishes.
async function transaction(work) {
  if (als.getStore()) return work(als.getStore().client);
  const previous = txnChain;
  let release;
  txnChain = new Promise((resolve) => { release = resolve; });
  await previous;
  txnOpen = txnChain;
  const client = {
    query: async (text, values = []) => {
      if (/^\s*(BEGIN|COMMIT|ROLLBACK)\b/i.test(text)) return { rows: [], rowCount: 0 };
      return execute(text, values);
    },
    release() {},
  };
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = await als.run({ client }, () => work(client));
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
    throw error;
  } finally {
    txnOpen = null;
    release();
  }
}

async function health() {
  execute('SELECT 1');
  return true;
}

async function close() {
  if (!db) return;
  db.close();
  db = null;
  statements.clear();
  translated.clear();
}

function raw() {
  return db;
}

function newId() {
  return crypto.randomUUID();
}

module.exports = { open, query, transaction, health, close, refreshSchema, raw, newId };
