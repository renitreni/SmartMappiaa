// Build the web bundle for iOS and copy it into the Xcode project.
//
//   npm run mobile:sync:ios          uses the live server, or VITE_API_BASE if set (must be https)
//   npm run mobile:sync:ios:local    uses a backend on your own machine
//
// The packaged app runs on capacitor://localhost, so a missing or relative API
// address builds fine but fails at login. Refuse it here instead.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { PRODUCTION_API_BASE } from '../src/portal/lib/apiConfig.js';

// 10.0.2.2 is the host PC as seen from a QEMU guest. If the backend runs on
// the Mac itself, set IOS_LOCAL_API=http://localhost:4000.
const DEFAULT_LOCAL_API = 'http://10.0.2.2:4000';

// Web-only files that Vite copies from public/ but the app never uses.
const WEB_ONLY = ['downloads', 'media/smartmappia-ads.mp4'];

const root = fileURLToPath(new URL('..', import.meta.url));
const local = process.argv.includes('--local');
const apiBase = local
  ? process.env.IOS_LOCAL_API || DEFAULT_LOCAL_API
  : loadEnv('production', root, 'VITE_').VITE_API_BASE || PRODUCTION_API_BASE;

if (!(local ? /^https?:\/\/[^/]/ : /^https:\/\/[^/]/).test(apiBase)) {
  console.error(
    `VITE_API_BASE must be a full https:// address for an iOS build (got "${apiBase}").\n` +
      'For testing against a local backend, run: npm run mobile:sync:ios:local'
  );
  process.exit(1);
}

function run(script, args) {
  const result = spawnSync(process.execPath, [path.join(root, 'node_modules', script), ...args], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, VITE_API_BASE: apiBase },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run('vite/bin/vite.js', ['build']);
run('@capacitor/cli/bin/capacitor', ['sync', 'ios']);

const bundle = path.join(root, 'ios/App/App/public');
for (const file of WEB_ONLY) rmSync(path.join(bundle, file), { recursive: true, force: true });

// On Windows, cap sync writes backslash paths that Swift cannot resolve on a Mac.
const manifest = path.join(root, 'ios/App/CapApp-SPM/Package.swift');
if (existsSync(manifest)) {
  const before = readFileSync(manifest, 'utf8');
  const after = before.replace(/path: "([^"]+)"/g, (_, p) => `path: "${p.replace(/\\+/g, '/')}"`);
  if (after !== before) writeFileSync(manifest, after);
}

console.log(`\niOS project ready. API: ${apiBase}`);
