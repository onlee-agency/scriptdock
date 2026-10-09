#!/usr/bin/env bash
# Deletes ScriptDock from a site full of its data, both ways round:
#  1. "Keep snippets if ScriptDock is deleted" on (the default): every piece
#     of data is still there afterwards.
#  2. Off: nothing ScriptDock stored is left, including the 2.0 data
#     (module settings, role grants, site file switches, the Header & Footer
#     restore copy, the order notice, term page code, the import review and
#     page code backup meta), and the site's own page and category stay.
# It builds a throwaway site (project scriptdock-uninstall, port 8091) from
# dev/docker-compose.yml and removes it afterwards. The plugin files are not
# deleted (--skip-delete), so the repo can stay mounted; WordPress runs the
# same uninstall.php either way. Run from the repo root.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEV="$ROOT/dev"
PORT=8091
BASE="http://localhost:$PORT"
export COMPOSE_PROJECT_NAME=scriptdock-uninstall SD_PORT=$PORT
fails=0
pass() { echo "  PASS $1"; }
fail() { echo "  FAIL $1${2:+ — $2}"; fails=$((fails + 1)); }
dc() { (cd "$DEV" && docker compose "$@"); }
wp() { dc run --rm -T cli "$@" 2>/dev/null | grep -v '^ Container'; }
# Reads a value from a JSON answer; the expressions are this script's own.
field() { python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(json.dumps(eval(sys.argv[2], {}, {"d": d})))' "$1" "$2"; }

echo "A site"
dc down -v >/dev/null 2>&1
dc up -d >/dev/null 2>&1
for i in $(seq 1 30); do curl -s -o /dev/null "$BASE" && break; sleep 2; done
sleep 5
wp core install --url="$BASE" --title="Uninstall check" --admin_user=admin --admin_password="$(openssl rand -hex 12)" --admin_email=admin@example.com --skip-email >/dev/null

# Activates ScriptDock, fills the site, deletes ScriptDock and prints what
# was there before and what is left.
round() { # keep|delete
	wp plugin activate scriptdock >/dev/null
	SEED="$(wp eval-file /tests/uninstall/seed.php "$1" --user=admin | tail -1)"
	ids="$(field "$SEED" 'str(d["post"]) + " " + str(d["term"])' | tr -d '"')"
	BEFORE="$(wp eval-file /tests/uninstall/leftovers.php $ids --user=admin | tail -1)"
	# Deactivated first, then deleted in a request that no longer loads it,
	# as the Plugins screen does.
	wp plugin deactivate scriptdock >/dev/null
	wp plugin uninstall scriptdock --skip-delete >/dev/null
	AFTER="$(wp eval-file /tests/uninstall/leftovers.php $ids --skip-plugins=scriptdock | tail -1)"
}

echo "Keep snippets: on"
round keep
[ "$(field "$SEED" 'd["delete"]')" = "false" ] && pass "Settings saved the switch as keep" || fail "Settings saved the switch as keep" "$SEED"
[ "$(field "$SEED" 'd["roles"]')" = "true" ] && pass "role grants were saved" || fail "role grants were saved" "$SEED"
echo "    before: $(field "$BEFORE" 'd["found"]')"
for what in options postmeta termmeta usermeta snippets "snippet revisions" tags "uploads folder"; do
	[ "$(field "$BEFORE" "\"$what\" in d[\"found\"]")" = "true" ] || fail "seeded: $what"
done
[ "$(field "$BEFORE" 'd["found"]')" = "$(field "$AFTER" 'd["found"]')" ] && pass "everything is still there after deleting the plugin" || fail "everything is still there after deleting the plugin" "after: $(field "$AFTER" 'd["found"]')"
for key in _scriptdock_page _scriptdock_page_v1 _scriptdock_import_review; do
	[ "$(field "$AFTER" "\"$key\" in d[\"found\"].get(\"postmeta\", [])")" = "true" ] && pass "kept $key" || fail "kept $key"
done
[ "$(field "$AFTER" '"_scriptdock_page" in d["found"].get("termmeta", [])')" = "true" ] && pass "kept term page code" || fail "kept term page code"
for option in scriptdock_settings scriptdock_files scriptdock_global_revisions scriptdock_global_order_notice; do
	[ "$(field "$AFTER" "\"$option\" in d[\"found\"][\"options\"]")" = "true" ] && pass "kept $option" || fail "kept $option"
done

echo "Keep snippets: off"
round delete
[ "$(field "$SEED" 'd["delete"]')" = "true" ] && pass "Settings saved the switch as delete" || fail "Settings saved the switch as delete" "$SEED"
echo "    before: $(field "$BEFORE" 'd["found"]')"
[ "$(field "$AFTER" 'd["found"]')" = "{}" ] && pass "nothing is left" || fail "nothing is left" "$(field "$AFTER" 'd["found"]')"
[ "$(field "$AFTER" 'd["site_kept"]')" = "true" ] && pass "the site's own page and category are untouched" || fail "the site's own page and category are untouched"

echo "Clean up"
[ "${KEEP:-0}" = "1" ] || dc down -v >/dev/null 2>&1

[ "$fails" = "0" ] && echo "ALL PASSED" || echo "FAILED: $fails"
