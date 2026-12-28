'use strict';

// Shared accounts must never get a password that is written in this
// repository: it is public. Call this before touching the database.
const MIN_LENGTH = 12;

function requireSeedPassword(name, env = process.env) {
  const value = env[name] || '';
  if (value.length < MIN_LENGTH) {
    throw new Error(`Set ${name} to a password of at least ${MIN_LENGTH} characters. There is no default.`);
  }
  return value;
}

module.exports = { requireSeedPassword, MIN_LENGTH };
