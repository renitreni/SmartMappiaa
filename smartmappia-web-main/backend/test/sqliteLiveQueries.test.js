'use strict';

// Runs against a real SQLite file, because the live site uses one: a mocked
// pool cannot notice a missing column or an untranslated constraint error.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let hasSqlite = true;
try { require('node:sqlite'); } catch { hasSqlite = false; }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-sqlite-'));
process.env.SQLITE_DRIVER = 'node';
process.env.SQLITE_PATH = path.join(dir, 'test.db');

test('live SQLite queries', { skip: !hasSqlite && 'needs Node 22 or later' }, async (t) => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/migrate.js')], { env: process.env, stdio: 'pipe' });
  const database = require('../lib/database/pool');
  const dispatch = require('../repositories/driverDispatchRepository');
  t.after(async () => {
    await database.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await t.test('a rider offer can load its food and shop order', async () => {
    assert.equal(await dispatch.orderById('food', 'missing'), null);
    assert.equal(await dispatch.orderById('shop', 'missing'), null);
  });

  await t.test('constraint failures carry the PostgreSQL codes callers check', async () => {
    const insert = "INSERT INTO public.app_settings(key,value) VALUES('dup','1')";
    await database.query(insert);
    await assert.rejects(database.query(insert), { code: '23505' });
    await assert.rejects(database.query("INSERT INTO public.app_settings(key,updated_at) VALUES('no-date',NULL)"), { code: '23502' });
  });
});

test('shop checkout loads the opening-hours helpers it calls', () => {
  const source = fs.readFileSync(path.join(__dirname, '../controllers/shop/ordersController.js'), 'utf8');
  assert.match(source, /const \{ merchantOpenState, CLOSED_RESPONSE \} = require\('\.\.\/\.\.\/lib\/storeHours'\)/);
});
