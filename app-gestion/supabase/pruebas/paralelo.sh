#!/usr/bin/env bash
# Seguridad, punto 8 (docs/SEGURIDAD.md): 50 peticiones a la vez con la misma clave dejan un solo efecto.
# · 50 «crear pedido» del sitio con la misma clave (doble clic, reintentos) → un pedido.
# · 50 «aceptar invitación» con el mismo código → una sola cuenta; las otras 49, rechazadas.
# La corre `correr.sh` contra su Postgres desechable (PGHOST/PGPORT); escribe de verdad, pero esa base se borra.
set -euo pipefail
N=50
q() { PGOPTIONS='--client-min-messages=warning' psql -X -q -t -A -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
ok() { if [ "$1" = "$2" ]; then echo "  ✓ $3"; else echo "FALLA: $3 (salió «$1», se esperaba «$2»)" >&2; exit 1; fi; }

q -c "insert into tabaco_web.productos (sku, nombre, presentacion, precio_centavos, activo) values ('PRB-PAR', 'Puro de prueba', 'Caja', 4000, true);
      update tabaco_web.ajustes set estados = '{FL}', envio_centavos = 0, pedidos_abiertos = true, edad_minima = 21, freno_10_minutos = 1000;
      insert into tabaco.registros (tabla, id, datos) values ('users', 'zz-admin', '{\"role\":\"admin\",\"name\":\"Admin\"}');
      select public.tabaco_web_cesta_cambiar('cesta_paralela_00000000001', 'add', 'PRB-PAR', 3);
      insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-4000-8000-00000000a001', 'paralelo.admin@example.com', '{\"programa\":\"tabaco\"}');
      insert into tabaco.invitaciones (token_hash, correo, nombre, rol, creada_por, vence_en)
      values (tabaco.huella('codigo-paralelo-0123456789abcdef0123'), 'paralelo@example.com', 'Paralelo', 'seller', '00000000-0000-4000-8000-00000000a001', now() + interval '1 day');" >/dev/null

TMPD="$(mktemp -d)"
trap 'rm -rf "$TMPD"' EXIT
DATOS='{"name":"Cliente Paralelo","email":"paralelo@example.com","phone":"","line1":"1 Test St","line2":"","city":"Miami","state":"FL","zip":"33101","ageConfirm":true}'
for i in $(seq 1 $N); do
  ( q -c "set role anon; select public.tabaco_web_pedido('cesta_paralela_00000000001', 'clave-paralela-000000001', 'es', '$DATOS'::jsonb, 12000, repeat('e', 64)) ->> 'ref';" \
      > "$TMPD/pedido.$i" 2>&1 || true ) &
  ( q -c "set role anon; select (public.tabaco_invitacion_aceptar('codigo-paralelo-0123456789abcdef0123', 'clave-paralela-123') ->> 'rol');" \
      > "$TMPD/inv.$i" 2>&1 || true ) &
done
wait

ok "$(q -c "select count(*) from tabaco_web.pedidos where clave = 'clave-paralela-000000001'")" 1 "carrera: $N pedidos a la vez con la misma clave dejan uno solo"
ok "$(cat "$TMPD"/pedido.* | grep -E '^(TNC|TEST)-' | sort -u | wc -l | tr -d ' ')" 1 "carrera: las $N respuestas traen la misma referencia"
ok "$(cat "$TMPD"/inv.* | grep -cx 'seller' || true)" 1 "carrera: $N «aceptar invitación» a la vez: una sola entra"
ok "$(cat "$TMPD"/inv.* | grep -c 'ya no vale' || true)" $((N - 1)) "carrera: las otras $((N - 1)) quedan rechazadas"
ok "$(q -c "select count(*) from auth.users where email = 'paralelo@example.com'")" 1 "carrera: queda una sola cuenta"
