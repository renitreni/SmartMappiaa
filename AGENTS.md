# AGENTS.md — Smart Mappia System Guide

> **Purpose:** single reference for AI coding sessions. Read this first; it replaces
> re-discovering the system from scratch. Update it when the system changes.
> Last global scan: **2026-11-12** · Branch at scan: `feat-fix-restaurant-orders` (clean tree)

---

## 1. What this is

**Smart Mappia** — multi-service logistics platform for **Saudi Arabia**. One codebase,
one driver fleet, three service lines:

1. **Pick & Drop** — airport transfers (original product)
2. **Food Delivery** — restaurant ordering within 15 km (live)
3. **Ecommerce** — partner-store goods (**feature-flagged off** by default via `SHOP_ENABLED`)

Live full stack: `https://www.smartmappia.com/` on Hostinger shared hosting
(`u805024096@178.16.135.22:65002`, same-origin API deployed 2026-12-04). The API is
`https://www.smartmappia.com/api`; `api.smartmappia.com` is unused. CloudLinux Passenger runs
`~/smartmappia-api/server.js`, which serves both `/api` and the built SPA through
`FRONTEND_DIST_DIR=~/domains/smartmappia.com/public_html`. The hosting Node-selector CLI is broken
(missing `/etc/cl.cpapi/domains.py`), so the working Passenger directives are maintained directly in
the site's `.htaccess`. The Docker stack is PostgreSQL-backed.
**SQLite is supported** (set `SQLITE_PATH`): `lib/database/sqlite.js` + `translate.js` run the
existing PG-style repository SQL on SQLite, schema in `migrations/sqlite/`, PL/pgSQL functions ported
to `lib/database/functions.js`, in-process SSE (`lib/localRealtime.js`) and disk object storage
(`lib/localStorage.js`) replace Redis/MinIO. Driver: `SQLITE_DRIVER=node` uses `node:sqlite`
(Node ≥ 22.13) — required on the shared host, where the `better-sqlite3` native binary segfaults.
Shared host layout: backend in `~/smartmappia-api` (+ `data/`), frontend `dist` in the site's
`public_html`, Node 22 in `~/node22`; run scripts with `set -a; . ./.env; set +a`. Seed role accounts
with `node scripts/seed-role-users.js`. Restart Passenger with
`mkdir -p ~/smartmappia-api/tmp && touch ~/smartmappia-api/tmp/restart.txt`; do not start an ad-hoc
port-bound server.

---

## 2. Current architecture (as of 2026-11 — post-Supabase)

**The backend migrated OFF Supabase in Oct 2026.** The Docker runtime is a self-contained
stack; the shared-hosting frontend was deployed separately on 2026-11-24. Anything still describing Supabase (`archive/README-legacy-supabase.md`,
parts of `backend/README.md`, `archive/PROJECT-ANALYSIS-2026-10-06.md`) is **stale** —
trust `DOCKER.md`, `DEPLOYMENT-PLAN.md`, and this file instead.

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8 (rolldown), Tailwind 4, React Router 7, shadcn-style (radix-slot + CVA + tailwind-merge), framer-motion, sweetalert2, lucide-react |
| Mobile | Capacitor 8 — Android (appId `com.smartmappia`) + iOS; native geolocation plugin |
| Backend | Node ≥ 20, Express 4, **plain JS CommonJS, no build step** |
| Data | **PostgreSQL 16** (Docker) via `pg` + `pg-copy-streams`; app-owned auth (`app_users`, scrypt hashes, `app_sessions` in Postgres) |
| Realtime | Dedicated `realtime` container (Node + Redis pub/sub, port 4100 internal); clients consume **SSE via `/api/events`** |
| Object storage | **MinIO** (S3-compatible, via `@aws-sdk/client-s3`) — payment proofs (private), merchant images, driver docs, avatars |
| Maps | Google Maps Platform (browser key; Routes/Places/Geocoding proxied server-side). `mapbox-gl` still a declared dep — cleanup debt |
| Payments | STC Pay manual bank transfer (live path, proof upload + admin verify); Tap Payments (env-gated, off by default) |
| Mail | SMTP via nodemailer (password reset) |
| Push | web-push (VAPID keys) |
| CI | GitHub Actions: unsigned iOS simulator build (`.github/workflows/ios-build.yml`) |
| Legacy | PM2 process `smartmappia-api` on `127.0.0.1:4000` kept for rollback only |

### Live shared-hosting topology (DEPLOYMENT-PLAN.md §1)

```
smartmappia.com       → 301 https://www.smartmappia.com
www.smartmappia.com   → Apache/CloudLinux Passenger → ~/smartmappia-api/server.js
                          ├─ /api/* → Express routes + SQLite + local SSE/object storage
                          └─ all other routes → built frontend dist + SPA fallback
```

Docker/VPS reference only: nginx publishes `127.0.0.1:4001` to the compose API, with private
Postgres, Redis, MinIO, realtime, and API containers.

---

## 3. Repository layout

```
SmartMappiaa/                        ← git repo root (work here)
├── AGENTS.md                        ← this file (canonical system guide)
├── README.md                        ← new landing page pointing here
├── archive/                         stale docs moved here 2026-11-12:
│   ├── README-legacy-supabase.md    ⚠ pre-Docker install guide — historical only
│   └── PROJECT-ANALYSIS-2026-10-06.md ⚠ pre-migration analysis — historical only
├── DEPLOYMENT-PLAN.md               ✅ current: cutover plan, topology, env plan, incident log
├── .smartmappia-server-credentials.env   SSH creds for shared hosting (git-excluded; never commit)
├── SmartMappiaa-backup-*.bundle     71 MB git bundle backup (gitignored)
├── .tmp-server-src/                 ad-hoc copies of FoodAdmin.jsx / ShopAdmin.jsx (Oct 28)
└── smartmappia-web-main/            ← the actual application
    ├── docker-compose.yml           full dev stack; publishes api 127.0.0.1:4001:4000
    ├── docker-compose.prod.yml      prod overlay (same port mapping; no frontend container)
    ├── DOCKER.md                    ✅ current: stack description + migration status
    ├── .env.docker.example          compose vars (Postgres, MinIO, realtime token)
    ├── postgres/init/               creates smartmappia_app role
    ├── realtime/                    standalone SSE/realtime service (Node, Redis-backed)
    ├── store-assets/
    ├── backend/
    │   ├── server.js                entry: dotenv → app.listen + dispatch sweeper
    │   ├── app.js                   helmet/CORS/rate-limit + 16 route mounts
    │   ├── api/index.js             serverless (Vercel) entry — legacy, app.js shared
    │   ├── routes/        (16)      auth, bookings, driver, food, shop, payments, files, events…
    │   ├── controllers/   (~25)     thin HTTP in/out; food/ and shop/ subdirs
    │   ├── repositories/  (~25)     ★ data-access layer (newer than old docs reflect)
    │   ├── lib/           (49)      business logic: fare, foodMoney, shopMoney, money, vat,
    │   │                            #   ledger (double-entry), dispatch, eta, geo, googleRoutes,
    │   │                            #   payments, tap, savedCards, stock, merchantHours, webPush…
    │   ├── middleware/    (4)       auth guards, foodAuth, idempotency, rateLimiters
    │   ├── migrations/postgres/     ✅ tracked baseline 0001–0007 (0005 = auth_sessions)
    │   ├── migrations/reconstructed/ ⚠ old Supabase-era SQL, reference only
    │   ├── scripts/                 seeds, checks, demo simulators, supabase import ETL
    │   └── test/          (49)      node:test unit tests (money, fare, vat, repos…)
    └── frontend/
        ├── src/main.jsx             all route definitions
        ├── src/App.jsx              marketing landing
        ├── src/sections/ pages/ components/   public site
        └── src/portal/              authenticated app
            ├── auth/ (23)           login, signup, forgot/reset, mobile variants
            ├── user/ (8)            home, book, pay, track, profile, transactions…
            ├── driver/ (3)          dispatch, driver page, verification
            ├── merchant/ (6)        food + shop merchant dashboards/orders
            ├── admin/ (17)          layout, dashboard, bookings, drivers, food/shop admin,
            │                      #   accounts, reports, errors, settings, RestaurantOrders
            ├── food/ (8)  shop/ (6)
            ├── demo/                demo pages (incl. /admin/ferdz)
            ├── components/ (22)     LocationPicker, NotificationBell…
            └── lib/ (28)            AuthProvider, api client, gatewayClient, geo, sessionStore…
```

---

## 4. Hard invariants — do not break

1. **Strict layering, one direction:** `routes/` → `controllers/` → `lib/` (→ `repositories/`
   for DB access). Controllers never hold business logic; `lib/config.js` is the only file
   allowed to read `process.env`.
2. **Money is sacred:** all fare/fee/margin/VAT math is server-side in `lib/` (`fare.js`,
   `foodMoney.js`, `shopMoney.js`, `money.js`, `vat.js`, `ledger.js` double-entry,
   `merchantCredit`-style modules). Client amounts are ignored.
3. **No multi-table transactions:** concurrency is arbitrated by unique indexes +
   compare-and-swap. Moving multi-writes into Postgres RPCs is the known top integrity fix.
4. **Auth:** app-owned sessions in Postgres (`app_sessions`). Roles resolved server-side
   from `profiles` + `ADMIN_EMAILS` — never trust client-sent roles.
5. **Payments:** STC Pay proof upload → private bucket → manual admin verify.
   `AUTO_VERIFY_STCPAY_TEST_MODE` must be `false` in prod (boot warning if on).
   Tap webhook (`/api/payments/webhooks/tap`) is exempt from the general rate limiter
   (signature-checked, own limiter — do not remove the skip).
6. **Feature flags:** `SHOP_ENABLED` gates shop routes on **both** backend and frontend.
7. **Rate limiting:** general 240/min (map-heavy screens legitimately burst), auth 20/min.
   `trust proxy = 1` — required behind nginx.

---

## 5. Environment

### Backend (`smartmappia-web-main/backend/.env`)

`DATABASE_URL` · `APP_SIGNING_KEY` · `SMTP_HOST/USER/PASSWORD` · `MAIL_FROM` ·
`CORS_ORIGINS` (comma-separated allow-list; empty = loud warning + permissive pilot) ·
`AUTO_VERIFY_STCPAY_TEST_MODE` · `SMART_MAPPIA_STCPAY_NUMBER` · `ADMIN_EMAILS` ·
`VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT` · `MAPBOX_ACCESS_TOKEN`

### Frontend (`smartmappia-web-main/frontend/.env`)

`VITE_API_BASE` · `VITE_MAP_PROVIDER` (google) · `VITE_GOOGLE_MAPS_BROWSER_KEY` ·
`VITE_GOOGLE_MAP_ID` · `VITE_MAPBOX_ACCESS_TOKEN` · `VITE_MAPBOX_STYLE`

### Compose (repo `smartmappia-web-main/.env`, from `.env.docker.example`)

`POSTGRES_DB/USER/PASSWORD` · `APP_DB_USER/PASSWORD` · `REALTIME_PUBLISH_TOKEN` ·
`MINIO_ROOT_USER/PASSWORD` · `WEB_PORT` (default 8080)

---

## 6. Commands

```bash
# Docker dev stack (full system: http://localhost:8080)
cd smartmappia-web-main && cp .env.docker.example .env && cp backend/.env.example backend/.env
docker compose up --build
docker compose down          # keep data · add -v to ERASE db/redis/objects

# Backend (standalone, needs DATABASE_URL + deps)
cd smartmappia-web-main/backend
npm run dev                  # node --watch server.js
npm test                     # node --test (49 test files)
npm run db:migrate           # node scripts/migrate.js

# Frontend
cd smartmappia-web-main/frontend
npm run dev                  # vite
npm run build                # vite build → dist/
npm run mobile:sync          # build + cap sync (Android/iOS)

# Useful backend scripts
npm run seed:admin / seed:super-admin / set:password
npm run import:supabase / :verify / :cleanup    # legacy Supabase → Postgres ETL
npm run migrate:media-urls:apply                 # rewrite stored media URLs
npm run reset:orders · delete:account
```

---

## 7. Git & branches

- Remotes: `origin` (renitreni/SmartMappiaa, HEAD → `full`), `server-deploy`
  (Rizzkkk/SmartMappiaa — **remote URL embeds a GitHub PAT; treat as leaked, rotate it**).
- Active branches: `full` (integration, CI target), `main`, `apk`, `ios`,
  `feat-fix-restaurant-orders` (current), `feat-manual-admin-password`, and a
  macos-runner test branch.
- Recent work: restaurant-orders 500 fix + regression tests, admin sidebar/profile
  fixes, manual admin password input (create + reset).

---

## 8. Known gaps & risks (carry-over, verified where noted)

1. Multi-table writes without transactions (crash = corruption window).
2. Test coverage is backend-unit only; no frontend/e2e tests.
3. **Doc drift (partially resolved 2026-11-12):** stale Supabase-era root `README.md` and
   `PROJECT-ANALYSIS.md` were moved to `archive/`. Still open: `backend/README.md`
   (Supabase/SQLite-session era) needs a refresh.
4. `mapbox-gl` dependency unused (Google is the provider); `api/index.js` + `vercel.json` legacy.
5. `/admin/ferdz` demo route in the prod route table — ensure it's protected/disabled.
6. `AUTO_VERIFY_STCPAY_TEST_MODE` foot-gun (see §4).
7. No frontend 404 catch-all (unknown routes render blank).
8. No staging env — dev → prod shared hosting directly.
9. Root `.gitignore` doesn't cover `.env*` broadly; credentials safety relies on
   `.git/info/exclude` (machine-local) for some files.
10. Server credentials file + token-bearing remote live in the working tree — never
    commit, rotate the exposed PAT.

---

## 9. Working agreements for AI sessions

- Work in `smartmappia-web-main/`; the repo root holds docs/backups only.
- **Never** SSH to the prod shared host or touch live pages unless the owner explicitly asks.
- Targeted edits only; match existing naming/structure; no new dependencies without asking.
- Backend: CommonJS, no build step, no TypeScript. Frontend: ESM + JSX.
- Run `npm test` in `backend/` after changing money/auth/dispatch/repository logic.
- Docker-aware: file permissions, volume mounts (`postgres_data`, `redis_data`,
  `object_data` are persistent), no extra host port bindings (neighbors share the box).
- When changing architecture, env vars, or deployment: **update this file** (and DOCKER.md /
  DEPLOYMENT-PLAN.md where relevant) in the same change.

---

## 10. Doc map (what to read for what)

| Need | Read |
|---|---|
| Current system truth | this file → `smartmappia-web-main/DOCKER.md` |
| Repo landing / orientation | `README.md` |
| Shared-hosting target, SQLite prerequisite, legacy deployment incidents | `DEPLOYMENT-PLAN.md` (current plan first; legacy Docker/alabiq appendix second) |
| Historical pre-Docker analysis | `archive/` (⚠ both files predate the Docker migration) |
| Backend endpoint/auth details | `smartmappia-web-main/backend/README.md` (⚠ partially stale) |
| Env var reference | `backend/.env.example`, `frontend/.env.example`, `.env.docker.example` |
