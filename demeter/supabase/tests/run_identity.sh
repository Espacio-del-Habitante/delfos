#!/usr/bin/env bash
# Ejecuta las pruebas de identidad en una base local desechable.
# No usar contra el proyecto compartido edh.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="mercapp_identity_test"
HOST="${PGHOST:-/var/run/postgresql}"

if [[ "${MERCAPP_ALLOW_REMOTE_TEST:-}" == "1" ]]; then
  echo "estas pruebas no se ejecutan contra una base remota" >&2
  exit 1
fi

psql_admin() {
  psql -h "$HOST" -d postgres -v ON_ERROR_STOP=1 "$@"
}

psql_db() {
  psql -h "$HOST" -d "$DB" -v ON_ERROR_STOP=1 "$@"
}

psql_admin -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$DB' and pid <> pg_backend_pid();" >/dev/null
psql_admin -c "drop database if exists $DB;"
psql_admin -c "create database $DB;"

cleanup() {
  psql_admin -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$DB' and pid <> pg_backend_pid();" >/dev/null || true
  psql_admin -c "drop database if exists $DB;" >/dev/null || true
}
trap cleanup EXIT

psql_db -f "$ROOT/tests/local_auth_stub.sql"
psql_db -f "$ROOT/migrations/20270102120000_mercapp_identity_households.sql"
psql_db -f "$ROOT/tests/identity_isolation.sql"

psql_db -c "insert into auth.users (id) values ('00000000-0000-4000-8000-000000000099');"

pids=()
for n in 1 2 3 4 5 6; do
  psql_db -c "select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000099', false); set role authenticated; select * from mercapp.bootstrap_account('Concurrente', 'Casa concurrente');" >"/tmp/mercapp-bootstrap-$n.log" 2>&1 &
  pids+=("$!")
done

fail=0
for pid in "${pids[@]}"; do
  if ! wait "$pid"; then
    fail=1
  fi
done
if [[ "$fail" -ne 0 ]]; then
  echo "bootstrap concurrente fallo" >&2
  exit 1
fi

households="$(psql_db -Atc "select count(*) from mercapp.household_members where user_id = '00000000-0000-4000-8000-000000000099';")"
profiles="$(psql_db -Atc "select count(*) from mercapp.profiles where id = '00000000-0000-4000-8000-000000000099';")"
if [[ "$households" != "1" || "$profiles" != "1" ]]; then
  echo "concurrencia creo duplicados: perfiles=$profiles hogares=$households" >&2
  exit 1
fi

echo "identity concurrency ok"
echo "identity tests ok"
