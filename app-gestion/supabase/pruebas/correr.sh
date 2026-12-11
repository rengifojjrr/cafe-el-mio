#!/usr/bin/env bash
# Prueba las migraciones del servidor en un Postgres local desechable: no toca Supabase.
#
#   bash supabase/pruebas/correr.sh        (desde app-gestion/; o `npm run db:probar`)
#
# 1. Crea un Postgres vacío en una carpeta temporal (se borra al terminar).
# 2. Carga lo mínimo de Supabase que usan las migraciones (00_supabase_simulado.sql).
# 3. Aplica TODAS las migraciones desde cero, en orden: si una no entra limpia, se detiene ahí.
# 4. Corre cada prueba de esta carpeta dentro de una transacción que se deshace al final (no deja nada).
#    Las pruebas usan prueba.ok(condición, «qué se comprueba»): si una falla, el script se detiene ahí.
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
MIGRACIONES="$AQUI/../migrations"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)}"
if [ -z "$PGBIN" ] || [ ! -x "$PGBIN/initdb" ]; then
  echo "No encuentro Postgres (initdb). En Debian/Ubuntu: apt-get install -y postgresql" >&2
  exit 2
fi
PUERTO="${PUERTO_PRUEBA:-54329}"
TMP="$(mktemp -d)"
chmod 755 "$TMP"

# initdb no corre como root: en el contenedor se usa el usuario postgres.
como_pg() {
  if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi
}
[ "$(id -u)" = 0 ] && chown postgres "$TMP"

terminar() {
  como_pg "'$PGBIN/pg_ctl' -D '$TMP/datos' -m immediate stop" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap terminar EXIT

como_pg "'$PGBIN/initdb' -D '$TMP/datos' -U postgres -A trust --no-locale -E UTF8" >/dev/null
como_pg "'$PGBIN/pg_ctl' -D '$TMP/datos' -l '$TMP/registro.log' -w -o \"-p $PUERTO -k $TMP -c listen_addresses=''\" start" >/dev/null

# Los avisos de prueba.ok («✓ …») se muestran sin el prefijo de psql; los resultados de consultas, no.
correr_psql() {
  PGOPTIONS='--client-min-messages=notice -c prueba.local=si' psql -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=terse \
    -o /dev/null -h "$TMP" -p "$PUERTO" -U postgres -d postgres "$@" 2>&1 \
    | sed -E 's/^psql:[^ ]+ (NOTICE|NOTA): +/  /'
}

correr_psql -f "$AQUI/00_supabase_simulado.sql"
for m in $(ls "$MIGRACIONES"/*.sql | sort -V); do
  echo "· migración $(basename "$m")"
  correr_psql -f "$m"
done
for p in $(ls "$AQUI"/*.sql | grep -v '/00_supabase_simulado\.sql$' | sort -V); do
  echo "· prueba $(basename "$p")"
  correr_psql -c 'begin' -f "$p" -c 'rollback'
done
# Pruebas que necesitan varias conexiones a la vez (carreras): escriben de verdad en esta base desechable.
for p in $(ls "$AQUI"/*.sh 2>/dev/null | grep -v '/correr\.sh$' | sort -V); do
  echo "· prueba $(basename "$p")"
  PGHOST="$TMP" PGPORT="$PUERTO" bash "$p"
done
echo "Todo en orden: las migraciones entran desde cero y las pruebas pasan."
