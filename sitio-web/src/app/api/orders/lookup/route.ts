// «Consultar un pedido» sin cuenta: referencia + correo del pedido. Si coinciden, se guarda el acceso
// en este navegador y se abre el pedido; si no, la misma respuesta para no revelar si existe.
import { NextResponse } from 'next/server';
import { href } from '@/lib/paths';
import { cookieBase, isLangParam, sameOrigin } from '@/server/http';
import { lookupOrder, orderCookie } from '@/server/orders';

const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 10;
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const form = await req.formData();
  const lang = isLangParam(form.get('lang')) ? (form.get('lang') as 'es' | 'en') : 'es';
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const fail = NextResponse.redirect(new URL(`${href(lang, 'account')}?consulta=no-encontrado`, req.url), 303);
  if (limited(ip)) return fail;
  const r = await lookupOrder(String(form.get('ref') ?? ''), String(form.get('email') ?? ''));
  if (!r) return fail;
  const res = NextResponse.redirect(new URL(href(lang, 'order', r.ref), req.url), 303);
  res.cookies.set(orderCookie(r.ref), r.token, { ...cookieBase, maxAge: 60 * 60 * 24 * 90 });
  return res;
}
