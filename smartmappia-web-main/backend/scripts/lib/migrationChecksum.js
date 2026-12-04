'use strict';
const crypto = require('node:crypto');
const hash = text => crypto.createHash('sha256').update(text).digest('hex');
// Git on Windows can convert LF to CRLF without changing the SQL. Recognize
// either historical byte representation; never ignore substantive SQL edits.
function migrationChecksums(sql) {
  const lf = sql.replace(/\r\n/g, '\n');
  return { canonical: hash(lf), accepted: new Set([hash(sql), hash(lf), hash(lf.replace(/\n/g, '\r\n'))]) };
}
module.exports = { migrationChecksums };
