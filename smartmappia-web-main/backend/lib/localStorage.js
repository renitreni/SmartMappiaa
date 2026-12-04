'use strict';

// Filesystem object store with the same surface as lib/objectStorage.js (S3/MinIO).
// Used when OBJECT_STORAGE_DRIVER=local (default with SQLite): shared hosting has no MinIO.

const fs = require('node:fs/promises');
const path = require('node:path');

const TYPES = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.gif': 'image/gif', '.pdf': 'application/pdf', '.svg': 'image/svg+xml',
};

function create(rootDir) {
  const root = path.resolve(rootDir);

  function resolve(bucket, key = '') {
    const full = path.resolve(root, bucket, key);
    const base = path.resolve(root, bucket);
    if (full !== base && !full.startsWith(base + path.sep)) throw new Error('Invalid object path');
    return full;
  }

  async function ensureBucket(name, { maxBytes, allowedMimeTypes } = {}) {
    const dir = resolve(name);
    let existed = true;
    try { await fs.access(dir); } catch { existed = false; }
    await fs.mkdir(dir, { recursive: true });
    return { bucket: name, action: existed ? 'exists' : 'created', maxBytes, allowedMimeTypes };
  }

  async function putObject(bucket, key, body) {
    const file = resolve(bucket, key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
  }

  async function getObject(bucket, key) {
    const file = resolve(bucket, key);
    const body = await fs.readFile(file).catch((error) => {
      if (error.code === 'ENOENT') {
        const missing = new Error('NoSuchKey');
        missing.name = 'NoSuchKey';
        missing.$metadata = { httpStatusCode: 404 };
        throw missing;
      }
      throw error;
    });
    return { body, contentType: TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' };
  }

  async function listObjects(bucket, prefix) {
    const dir = resolve(bucket, prefix);
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    return entries.filter((e) => e.isFile()).map((e) => ({ Key: `${prefix}/${e.name}` }));
  }

  async function deleteObjects(bucket, keys) {
    await Promise.all(keys.map((key) => fs.rm(resolve(bucket, key), { force: true })));
  }

  return { ensureBucket, putObject, getObject, listObjects, deleteObjects, resetClientForTests() {} };
}

module.exports = { create };
