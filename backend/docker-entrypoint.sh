#!/bin/sh
set -e

echo "Prisma migrate..."
npx prisma migrate deploy

PORT="${PORT:-3000}"
echo "GabDoc API listening on 0.0.0.0:${PORT}"
exec node dist/src/main.js