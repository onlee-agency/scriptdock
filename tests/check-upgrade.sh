#!/usr/bin/env bash
# Upgrades a ScriptDock 1.0.0 site to this version and checks it:
#  1. 1.x data (7-slot page code, Header & Footer priorities, per-page
#     turn-offs, site files, settings) is migrated.
#  2. The one-time notices show on ScriptDock screens.
#  3. Every marker prints where it printed before, except the moves the
#     changelog describes (tests/upgrade/expected/*.txt).
# It builds a throwaway site (project scriptdock-upgrade, port 8091) from
# dev/docker-compose.yml, with 1.0.0 unpacked from the main branch, and
# removes it afterwards. Run from the repo root.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEV="$ROOT/dev"
WORK="$DEV/.upgrade"
PORT=8091
BASE="http://localhost:$PORT"
export COMPOSE_PROJECT_NAME=scriptdock-upgrade SD_PORT=$PORT
fails=0
pass() { echo "  PASS $1"; }
fail() { echo "  FAIL $1${2:+ — $2}"; fails=$((fails + 1)); }
dc() { (cd "$DEV" && docker compose "$@"); }
wp() { dc run --rm -T cli "$@" --user=admin 2>/dev/null | grep -v '^ Container'; }

echo "A 1.0.0 site"
rm -rf "$WORK" && mkdir -p "$WORK/before" "$WORK/after"
git -C "$ROOT" archive main scriptdock | tar -x -C "$WORK"
export SD_PLUGIN=./.upgrade/scriptdock
dc down -v >/dev/null 2>&1
dc up -d >/dev/null 2>&1
for i in $(seq 1 30); do curl -s -o /dev/null "$BASE" && break; sleep 2; done
sleep 5
wp core install --url="$BASE" --title="Upgrade check" --admin_user=admin --admin_password="$(openssl rand -hex 12)" --admin_email=admin@example.com --skip-email >/dev/null
wp plugin activate scriptdock >/dev/null
SEED="$(wp eval-file /tests/upgrade/seed-1x.php | tail -1)"
echo "$SEED" | grep -q '"version":"1.0.0"' && pass "running 1.0.0, seeded" || fail "running 1.0.0, seeded" "$SEED"

grab() { # folder
	for slug in upgrade-a upgrade-b upgrade-c upgrade-d; do
		curl -s "$BASE/$slug/" > "$WORK/$1/$slug.html"
	done
	curl -s "$BASE/ads.txt" > "$WORK/$1/ads.txt"
	curl -s "$BASE/robots.txt" > "$WORK/$1/robots.txt"
	curl -s -o /dev/null -w '%{http_code}' "$BASE/llms.txt" > "$WORK/$1/llms.status"
}
grab before

echo "Upgrade to this version"
export SD_PLUGIN=../scriptdock
dc up -d --force-recreate wordpress >/dev/null 2>&1
for i in $(seq 1 30); do curl -s -o /dev/null "$BASE" && break; sleep 2; done
# The first admin request runs the upgrade, as it does for a person.
JAR="$WORK/cookies.txt"
curl -s -c "$JAR" -b "$JAR" -o /dev/null "$BASE/wp-admin/?dev-login=1"
curl -s -c "$JAR" -b "$JAR" -o "$WORK/snippets.html" "$BASE/wp-admin/admin.php?page=scriptdock-snippets"
grab after

echo "Data"
PAGES="$(echo "$SEED" | python3 -c 'import json,sys; print(json.dumps(json.load(sys.stdin)))')"
wp eval-file /tests/upgrade/verify-2x.php "$PAGES" | tee "$WORK/verify.txt" | sed 's/^/  /' | grep -E 'PASS|FAIL' | sed 's/^  //'
grep -q 'DATA PASSED' "$WORK/verify.txt" || fails=$((fails + 1))

echo "One-time notices on ScriptDock screens"
grep -q 'combined the page code slots' "$WORK/snippets.html" && pass "page code migration notice" || fail "page code migration notice"
grep -q 'Upgrade A' "$WORK/snippets.html" && pass "it names the page whose code was split" || fail "it names the page whose code was split"
grep -q 'Your custom order for Header and Footer no longer applies' "$WORK/snippets.html" && pass "Header & Footer order notice, naming Header and Footer" || fail "Header & Footer order notice"
grep -q 'Page code now prints at a fixed point in each area. On 2 pages, it now runs before some snippets and after others. Header &amp; Footer code is affected too.' "$WORK/snippets.html" && pass "page code order notice, counting the 2 pages whose order changed" || fail "page code order notice" "$(grep -o 'Page code now prints[^<]*' "$WORK/snippets.html")"
A_ID="$(echo "$SEED" | python3 -c 'import json,sys; print(json.load(sys.stdin)["pages"]["a"])')"
grep -q "page=scriptdock-pages&#038;item=post-$A_ID\">Check Pages to see the new order" "$WORK/snippets.html" && pass "it links to the first of them in Pages" || fail "it links to the first of them in Pages"

echo "Site files as visitors get them"
cmp -s "$WORK/before/ads.txt" "$WORK/after/ads.txt" && grep -q 'pub-upgrade' "$WORK/after/ads.txt" && pass "ads.txt is served the same" || fail "ads.txt is served the same"
cmp -s "$WORK/before/robots.txt" "$WORK/after/robots.txt" && grep -q 'GPTBot' "$WORK/after/robots.txt" && pass "robots.txt is served the same, WordPress's rules plus ours" || fail "robots.txt is served the same"
[ "$(cat "$WORK/after/llms.status")" = "$(cat "$WORK/before/llms.status")" ] && pass "llms.txt (empty) is still not served by ScriptDock ($(cat "$WORK/after/llms.status"))" || fail "llms.txt unchanged" "$(cat "$WORK/before/llms.status") → $(cat "$WORK/after/llms.status")"

echo "Where things print"
for slug in upgrade-a upgrade-b upgrade-c upgrade-d; do
	before="$(python3 "$ROOT/tests/upgrade/markers.py" "$WORK/before/$slug.html")"
	after="$(python3 "$ROOT/tests/upgrade/markers.py" "$WORK/after/$slug.html")"
	expected="$(cat "$ROOT/tests/upgrade/expected/$slug.txt" 2>/dev/null)"
	echo "    1.0.0:    $before"
	echo "    2.0.0:    $after"
	[ "$after" = "$expected" ] && pass "$slug prints as expected" || fail "$slug prints as expected" "expected: $expected"
done

echo "Clean up"
[ "${KEEP:-0}" = "1" ] || { dc down -v >/dev/null 2>&1; rm -rf "$WORK"; }

[ "$fails" = "0" ] && echo "ALL PASSED" || echo "FAILED: $fails"
