#!/usr/bin/env bash
# Runs the four test suites on a throwaway site with other WordPress and PHP
# versions, from dev/docker-compose.yml, and removes it afterwards.
# Usage: tests/check-versions.sh <name> <port> <wordpress image> <wp-cli image> [core version]
#   The official images stop at WordPress 6.1.1 for PHP 7.4, so the minimum
#   run puts WordPress 6.3 on top of that image:
#   tests/check-versions.sh minimum 8092 wordpress:6.1.1-php7.4-apache wordpress:cli-php7.4 6.3
#   tests/check-versions.sh latest  8093 wordpress:latest wordpress:cli
# Run from the repo root. KEEP=1 leaves the site up.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEV="$ROOT/dev"
export COMPOSE_PROJECT_NAME="scriptdock-$1" SD_PORT="$2" SD_WP_IMAGE="$3" SD_CLI_IMAGE="$4"
BASE="http://localhost:$2"
dc() { (cd "$DEV" && docker compose "$@"); }
wp() { dc run --rm -T cli "$@" 2>/dev/null | grep -v '^ Container'; }

echo "== $1: $3 / $4"
dc down -v >/dev/null 2>&1
dc up -d >/dev/null 2>&1 || { echo "could not start the site"; exit 1; }
for i in $(seq 1 30); do curl -s -o /dev/null "$BASE" && break; sleep 2; done
sleep 5
if [ -n "${5:-}" ]; then
	wp core download --version="$5" --force --skip-content >/dev/null
fi
wp core install --url="$BASE" --title="ScriptDock Dev" --admin_user=admin --admin_password="$(openssl rand -hex 12)" --admin_email=admin@example.com --skip-email >/dev/null
wp plugin activate scriptdock >/dev/null
wp option update permalink_structure '/%postname%/' >/dev/null
wp option update scriptdock_onboarded 1 >/dev/null
wp eval-file /tests/smoke-create.php --user=admin >/dev/null
echo "WordPress $(wp core version) · PHP $(wp eval 'echo PHP_VERSION;')"

echo "-- rest.php"
wp eval-file /tests/rest.php --user=admin | grep -E "FAIL|ALL PASSED|FAILED|Fatal|Warning|Deprecated"
echo "-- check-rest.sh"
bash "$ROOT/tests/check-rest.sh" "$BASE" | grep -E "FAIL|ALL PASSED|FAILED"
echo "-- check-frontend.sh"
bash "$ROOT/tests/check-frontend.sh" "$BASE" | grep -E "FAIL|ALL PASSED|FAILED"
echo "-- check-admin-pages.sh"
out="$(bash "$ROOT/tests/check-admin-pages.sh" "$BASE")"
problems="$(echo "$out" | grep -v ' ours$' | grep -ciE 'fail|error|warning|deprecated|notice|[^0-9](4|5)[0-9][0-9] ')"
echo "$out" | grep -iE 'fail|error|warning|deprecated|notice|[^0-9](4|5)[0-9][0-9] ' | head -10
[ "$problems" = "0" ] && echo "ALL PASSED" || echo "FAILED: $problems"
echo "-- PHP log"
dc exec -T wordpress sh -c 'test -f /var/www/html/wp-content/debug.log && grep -c "PHP" /var/www/html/wp-content/debug.log || echo 0'
dc exec -T wordpress sh -c 'test -f /var/www/html/wp-content/debug.log && grep "PHP" /var/www/html/wp-content/debug.log | sed "s/^\[[^]]*\] //" | sort | uniq -c | sort -rn | head -10' 2>/dev/null

[ "${KEEP:-0}" = "1" ] || dc down -v >/dev/null 2>&1
