const cors = require('cors');

// The addresses the installed phone apps send as their Origin. These are fixed
// by Capacitor, so they are always accepted: leaving one out of CORS_ORIGINS
// used to stop every login from that platform's app.
const APP_ORIGINS = [
  'https://localhost', // Android
  'capacitor://localhost', // iOS
];

// CORS_ORIGINS is a comma-separated allow-list and is enforced strictly.
// Requests with no Origin (curl, server-to-server, same-origin) are always
// allowed. An empty list allows every browser origin and logs a warning. Auth is
// Bearer-token based (no cookies), so another site still cannot use a visitor's
// session, but the list must be set in production.
module.exports = function createCors(configured = '') {
  const origins = String(configured || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (!origins.length) {
    console.warn(
      '[cors] CORS_ORIGINS is not set — every browser origin is currently allowed. ' +
        'Set CORS_ORIGINS to your production web origins before launch.'
    );
  }
  const allowed = new Set([...origins, ...APP_ORIGINS]);
  return cors({
    origin: (origin, cb) => cb(null, !origin || !origins.length || allowed.has(origin)),
  });
};
module.exports.APP_ORIGINS = APP_ORIGINS;
