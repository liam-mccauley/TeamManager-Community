#!/bin/sh
set -e

# Invoke Prisma's bundled CLI directly because the standalone Next.js image does not ship npm/npx.
PRISMA="node ./node_modules/prisma/build/index.js"

echo "[Entrypoint] Running Prisma migrations..."

# On the first deployment with Prisma Migrate, the existing database won't have
# a _prisma_migrations table. Mark the baseline (0_init) as already applied so
# migrate deploy doesn't try to recreate tables that already exist.
# This is idempotent — on subsequent deployments it silently no-ops or is ignored.
$PRISMA migrate resolve --applied 0_init 2>/dev/null || true

# Apply any pending migrations
$PRISMA migrate deploy

echo "[Entrypoint] Starting Next.js server..."
exec node server.js
