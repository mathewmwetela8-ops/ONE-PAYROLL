# Deploying OnePayroll

The full step-by-step launch guide (accounts to open, providers, costs) is kept as a separate document.
This file is the short technical version.

## One server with Docker (recommended to start)

A small cloud server (2 vCPU, 4 GB RAM, Ubuntu 24.04) runs everything: the app, PostgreSQL,
nightly backups and HTTPS through Caddy.

```sh
git clone https://github.com/mathewmwetela8-ops/ONE-PAYROLL.git onepayroll && cd onepayroll
cp .env.example .env            # fill in APP_URL, APP_SECRET, POSTGRES_PASSWORD, DOMAIN, ADMIN_EMAIL
docker compose up -d --build
docker compose logs app | grep "first admin"   # the one-time link for the first superadmin
```

Point the domain's DNS `A` record at the server before starting, so Caddy can get a certificate.

On start the app applies database migrations, then (when `ADMIN_EMAIL` is set and no superadmin
exists) creates the first superadmin and prints a one-time link valid for 24 hours. Open it, set a
password, then scan the QR code with an authenticator app. The admin panel is at `/admin`.

## Updating

```sh
git pull && docker compose up -d --build app
```

Migrations run automatically. Anyone with the app open sees "A new version is ready" and refreshes.
Write a note for customers in Admin → Updates.

## Other hosts

Any host that runs a Docker image or Node.js 22 works (Railway, Render, Fly.io, DigitalOcean App
Platform, a VPS). Use a managed PostgreSQL 16 database, set the variables from `.env.example`, and
point the health check at `/api/health`. Without Docker: `npm ci && npm run build`, then copy
`.next/static`, `public` and `drizzle` into `.next/standalone` and run `node server.js`.

## Backups

The `backup` service writes `backups/onepayroll-<date>.sql.gz` daily and keeps 14 days. Copy that
folder off the server too (for example with `rclone` to cloud storage). To restore:

```sh
gunzip -c backups/onepayroll-2027-01-15-0100.sql.gz | docker compose exec -T db psql -U onepayroll onepayroll
```

## Useful commands

| Task | Command |
|---|---|
| Make someone a superadmin (prints a link) | `npm run admin:create -- email "Name"` from a checkout with `DATABASE_URL` and `APP_URL` set |
| Check health | `curl https://your-domain/api/health` |
| Tests | `npm test` (needs `TEST_DATABASE_URL`) |
