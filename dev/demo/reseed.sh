#!/usr/bin/env bash
# DEV ONLY - never ships. Resets the Lumen Coffee demo site and seeds it with
# the v2 design's sample data (sample-data.json). Wipes the demo database.
# Run from anywhere: bash dev/demo/reseed.sh
set -euo pipefail
cd "$(dirname "$0")"

docker compose down -v --remove-orphans >/dev/null 2>&1
docker compose up -d >/dev/null 2>&1

# Wait for the database, then install WordPress.
for _ in $(seq 1 30); do
	if docker compose run --rm -T cli core install --url=http://localhost:8090 \
		--title="Lumen Coffee Roasters" --admin_user=maya --admin_password=maya \
		--admin_email=maya@lumen.coffee --skip-email >/dev/null 2>&1; then
		break
	fi
	sleep 2
done

docker compose run --rm -T cli plugin activate scriptdock >/dev/null 2>&1
docker compose run --rm -T -v "$PWD:/demo" cli eval-file /demo/seed.php --user=maya 2>&1 | grep -v '^ Container'
