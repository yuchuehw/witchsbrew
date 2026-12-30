#!/usr/bin/env bash
# Runs the migrations and pgTAP tests on a throwaway plain Postgres, for machines without Docker.
# Needs: postgres server binaries, pgTAP and pg_prove. The real check is still `npm run db:test`.
set -euo pipefail
BIN=${PG_BIN:-$(dirname "$(ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
DIR=$(mktemp -d); PORT=${PGPORT:-55432}
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
chmod 755 "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
run "$BIN/initdb -D $DIR/data -U postgres >/dev/null"
run "$BIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR -c wal_level=logical' -l $DIR/log start >/dev/null"
trap 'run "$BIN/pg_ctl -D $DIR/data stop >/dev/null"; rm -rf "$DIR"' EXIT
PSQL="psql -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p $PORT -U postgres -d postgres"
$PSQL -f test/supabase-shim.sql
for f in supabase/migrations/*.sql; do $PSQL -f "$f"; done
pg_prove -h 127.0.0.1 -p "$PORT" -U postgres -d postgres supabase/tests/database/*.sql
