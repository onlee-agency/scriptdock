#!/usr/bin/env bash
# Deletes a network-activated ScriptDock from a two-site multisite network.
# Each site follows its own "Keep snippets if ScriptDock is deleted":
#  1. Main site keeps, second site deletes: the main site keeps everything
#     (and the rows-per-page preference every site shares), the second has
#     nothing left but its own page and category.
#  2. Both delete: nothing ScriptDock stored is left on either site, and the
#     shared preference goes too.
# It builds a throwaway network (project scriptdock-network, port 8092) from
# dev/docker-compose.yml and removes it afterwards. Run from the repo root.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEV="$ROOT/dev"
PORT=8092
BASE="http://localhost:$PORT"
SECOND="$BASE/second/"
export COMPOSE_PROJECT_NAME=scriptdock-network SD_PORT=$PORT
fails=0
pass() { echo "  PASS $1"; }
fail() { echo "  FAIL $1${2:+ — $2}"; fails=$((fails + 1)); }
dc() { (cd "$DEV" && docker compose "$@"); }
wp() { dc run --rm -T cli "$@" 2>/dev/null | grep -v '^ Container'; }
# Reads a value from a JSON answer; the expressions are this script's own.
field() { python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(json.dumps(eval(sys.argv[2], {}, {"d": d})))' "$1" "$2"; }

echo "A network with two sites"
dc down -v >/dev/null 2>&1
dc up -d >/dev/null 2>&1
for i in $(seq 1 30); do curl -s -o /dev/null "$BASE" && break; sleep 2; done
sleep 5
wp core multisite-install --url="$BASE" --title="Network uninstall check" --admin_user=admin --admin_password="$(openssl rand -hex 12)" --admin_email=admin@example.com --skip-email >/dev/null
wp site create --slug=second --title="Second" --email=admin@example.com >/dev/null
[ "$(wp site list --field=url | wc -l | tr -d ' ')" = "2" ] && pass "two sites" || fail "two sites"

# Fills both sites, deletes ScriptDock, and keeps what each site had
# before and has left.
round() { # main keep|delete, second keep|delete, round name
	wp plugin activate scriptdock --network >/dev/null
	MAIN_SEED="$(wp eval-file /tests/uninstall/seed.php "$1" "$3" --url="$BASE" --user=admin | tail -1)"
	SECOND_SEED="$(wp eval-file /tests/uninstall/seed.php "$2" "$3" --url="$SECOND" --user=admin | tail -1)"
	main_ids="$(field "$MAIN_SEED" 'str(d["post"]) + " " + str(d["term"])' | tr -d '"')"
	second_ids="$(field "$SECOND_SEED" 'str(d["post"]) + " " + str(d["term"])' | tr -d '"')"
	MAIN_BEFORE="$(wp eval-file /tests/uninstall/leftovers.php $main_ids --url="$BASE" --user=admin | tail -1)"
	SECOND_BEFORE="$(wp eval-file /tests/uninstall/leftovers.php $second_ids --url="$SECOND" --user=admin | tail -1)"
	wp plugin deactivate scriptdock --network >/dev/null
	wp plugin uninstall scriptdock --skip-delete >/dev/null
	MAIN_AFTER="$(wp eval-file /tests/uninstall/leftovers.php $main_ids --url="$BASE" --skip-plugins=scriptdock | tail -1)"
	SECOND_AFTER="$(wp eval-file /tests/uninstall/leftovers.php $second_ids --url="$SECOND" --skip-plugins=scriptdock | tail -1)"
}

echo "Main site keeps, second site deletes"
round keep delete one
[ "$(field "$MAIN_SEED" 'd["delete"]')" = "false" ] && [ "$(field "$SECOND_SEED" 'd["delete"]')" = "true" ] && pass "each site saved its own choice" || fail "each site saved its own choice" "$MAIN_SEED / $SECOND_SEED"
for what in options postmeta snippets "uploads folder"; do
	[ "$(field "$SECOND_BEFORE" "\"$what\" in d[\"found\"]")" = "true" ] || fail "second site seeded: $what"
done
echo "    main before:   $(field "$MAIN_BEFORE" 'd["found"]')"
[ "$(field "$MAIN_BEFORE" 'd["found"]')" = "$(field "$MAIN_AFTER" 'd["found"]')" ] && pass "the main site still has everything" || fail "the main site still has everything" "after: $(field "$MAIN_AFTER" 'd["found"]')"
[ "$(field "$MAIN_AFTER" '"scriptdock_snippets_per_page" in d["found"].get("usermeta", [])')" = "true" ] && pass "including the rows-per-page preference all sites share" || fail "including the rows-per-page preference all sites share"
[ "$(field "$SECOND_AFTER" 'd["found"]')" = "{}" ] && pass "the second site has nothing left" || fail "the second site has nothing left" "$(field "$SECOND_AFTER" 'd["found"]')"
[ "$(field "$SECOND_AFTER" 'd["site_kept"]')" = "true" ] && pass "its own page and category are untouched" || fail "its own page and category are untouched"

echo "Both sites delete"
round delete delete two
[ "$(field "$MAIN_AFTER" 'd["found"]')" = "{}" ] && pass "the main site has nothing left, the shared preference included" || fail "the main site has nothing left" "$(field "$MAIN_AFTER" 'd["found"]')"
[ "$(field "$SECOND_AFTER" 'd["found"]')" = "{}" ] && pass "the second site has nothing left" || fail "the second site has nothing left" "$(field "$SECOND_AFTER" 'd["found"]')"
[ "$(field "$MAIN_AFTER" 'd["site_kept"]')" = "true" ] && [ "$(field "$SECOND_AFTER" 'd["site_kept"]')" = "true" ] && pass "both sites' own pages and categories are untouched" || fail "both sites' own pages and categories are untouched"

echo "Clean up"
[ "${KEEP:-0}" = "1" ] || dc down -v >/dev/null 2>&1

[ "$fails" = "0" ] && echo "ALL PASSED" || echo "FAILED: $fails"
