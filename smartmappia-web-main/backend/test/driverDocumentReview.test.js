'use strict';

// Runs against a real SQLite file, because the live site uses one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let hasSqlite = true;
try { require('node:sqlite'); } catch { hasSqlite = false; }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-docs-'));
process.env.SQLITE_DRIVER = 'node';
process.env.SQLITE_PATH = path.join(dir, 'test.db');

test('checking driver documents one by one', { skip: !hasSqlite && 'needs Node 22 or later' }, async (t) => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/migrate.js')], { env: process.env, stdio: 'pipe' });
  const database = require('../lib/database/pool');
  const { reviewDriverDocument } = require('../repositories/adminRepository');
  t.after(async () => {
    await database.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const q = (sql, values) => database.query(sql, values);
  const person = async (id, role, approved) => {
    await q('INSERT INTO public.app_users(id,email,password_hash) VALUES($1,$2,$3)', [id, `${id}@example.com`, 'x']);
    await q('INSERT INTO public.profiles(id,email,full_name,role,driver_approved) VALUES($1,$2,$1,$3,$4)',
      [id, `${id}@example.com`, role, approved]);
  };
  const requiredTypes = ['license', 'insurance'];
  const review = (driverId, type, status) => reviewDriverDocument({
    driverId, docId: `${driverId}-${type}`, status, reason: status === 'rejected' ? 'blurry' : null, adminId: 'boss', requiredTypes,
  });
  const standing = async (id) => {
    const row = (await q('SELECT driver_approved,driver_verification_status FROM public.profiles WHERE id=$1', [id])).rows[0];
    return [!!row.driver_approved, row.driver_verification_status];
  };

  await person('boss', 'admin', true);
  for (const [id, approved] of [['working', true], ['new', false]]) {
    await person(id, 'driver', approved);
    for (const type of requiredTypes) {
      await q('INSERT INTO public.driver_documents(id,driver_id,doc_type,storage_path) VALUES($1,$2,$3,$4)',
        [`${id}-${type}`, id, type, `${id}/${type}.jpg`]);
    }
  }

  await review('working', 'license', 'verified');
  assert.deepEqual(await standing('working'), [true, 'submitted'], 'an approved driver keeps working while documents are checked');
  await review('working', 'insurance', 'verified');
  assert.deepEqual(await standing('working'), [true, 'approved']);
  await review('working', 'insurance', 'rejected');
  assert.deepEqual(await standing('working'), [false, 'rejected'], 'a rejected document stops the driver');
  await review('working', 'insurance', 'verified');
  assert.deepEqual(await standing('working'), [true, 'approved']);

  await review('new', 'license', 'verified');
  assert.deepEqual(await standing('new'), [false, 'submitted'], 'a new driver waits for every required document');
  await review('new', 'insurance', 'verified');
  assert.deepEqual(await standing('new'), [true, 'approved']);
});
