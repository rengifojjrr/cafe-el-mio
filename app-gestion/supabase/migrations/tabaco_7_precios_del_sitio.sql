-- Programa de Tabaco · 7: el sitio muestra el precio con el que se cobra.
--
-- El pedido siempre se calcula con `tabaco_web.productos` (6). Para que la ficha, la cesta y el resumen
-- del sitio no muestren otro número si el equipo cambia un precio o retira una referencia, los ajustes
-- públicos traen también el precio vigente de cada referencia activa (el sitio los guarda un minuto).

create or replace function public.tabaco_web_ajustes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('allowedStates', to_jsonb(a.estados), 'minAge', a.edad_minima, 'shippingCents', a.envio_centavos,
                            'ordersOpen', a.pedidos_abiertos,
                            'prices', coalesce((select jsonb_object_agg(p.sku, p.precio_centavos)
                                                  from tabaco_web.productos p where p.activo), '{}'::jsonb))
    from tabaco_web.ajustes a
$$;

revoke all on function public.tabaco_web_ajustes() from public;
grant execute on function public.tabaco_web_ajustes() to anon, authenticated;
