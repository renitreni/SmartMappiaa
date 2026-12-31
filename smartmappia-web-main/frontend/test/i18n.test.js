import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import { buildOf } from '../src/portal/lib/appVersion.js';

const src = fileURLToPath(new URL('../src', import.meta.url));
const arabic = JSON.parse(readFileSync(join(src, 'i18n/ar.json'), 'utf8'));

function textsIn(file, found) {
  const code = readFileSync(file, 'utf8');
  if (!/\btr\(/.test(code)) return;
  const add = (node) => {
    if (node?.type === 'StringLiteral') found.set(node.value, file);
    if (node?.type === 'ConditionalExpression') { add(node.consequent); add(node.alternate); }
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'CallExpression' && node.callee.name === 'tr') add(node.arguments[0]);
    for (const key in node) if (key !== 'loc') walk(node[key]);
  };
  walk(parse(code, { sourceType: 'module', plugins: ['jsx'] }).program);
}

test('every text on screen has an Arabic translation', () => {
  const found = new Map();
  const visit = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) visit(path);
    else if (/\.jsx?$/.test(entry.name)) textsIn(path, found);
  });
  visit(src);
  assert.ok(found.size > 2000);
  const missing = [...found].filter(([text]) => !Object.hasOwn(arabic, text)).map(([text, file]) => `${text}  (${file})`);
  assert.deepEqual(missing, [], 'add these to src/i18n/ar.json');
});

// These only shape the English sentence; the Arabic is worded without them.
const OPTIONAL = new Set(['{s}', '{noun}', '{lower}', '{pickupNoun}']);

test('Arabic texts keep the same {values} as the English', () => {
  const names = (text) => new Set(text.match(/\{\w+\}/g) || []);
  for (const [english, translated] of Object.entries(arabic)) {
    const want = names(english);
    const got = names(translated);
    for (const name of got) assert.ok(want.has(name), `${name} is not in "${english}"`);
    for (const name of want) assert.ok(got.has(name) || OPTIONAL.has(name), `${name} is missing from "${english}"`);
  }
});

test('in Arabic, values are filled in and server messages with numbers are matched', async () => {
  globalThis.localStorage = { getItem: (key) => (key === 'sm_lang' ? 'ar' : null) };
  const { setMessages, tr, trServer } = await import('../src/lib/i18n.js?arabic');
  setMessages(arabic);
  const plain = (text) => text.replace(/[\u2068\u2069]/g, '');
  assert.equal(plain(tr('SAR {amount}', { amount: '30.00' })), '30.00 ر.س');
  assert.equal(tr('Not in the list'), 'Not in the list');
  assert.equal(plain(trServer('Minimum order is SAR 30.00')), 'الحد الأدنى للطلب 30.00 ر.س');
  assert.equal(plain(trServer('This order is already delivered')), 'حالة هذا الطلب بالفعل: تم التوصيل');
  assert.equal(trServer('Order not found'), arabic['Order not found']);
  assert.equal(trServer(undefined), undefined);
  delete globalThis.localStorage;
});

test('the start file of a build is read from the page', () => {
  assert.equal(buildOf('<script type="module" crossorigin src="/assets/index-AbC1.js"></script>'), '/assets/index-AbC1.js');
  assert.equal(buildOf('<html></html>'), null);
});
