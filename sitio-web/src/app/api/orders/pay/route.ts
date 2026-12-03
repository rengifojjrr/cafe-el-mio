// Reintentar el pago de un pedido (mismo pedido, nueva sesión de pago). Formulario nativo con «ref».
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { href } from '@/lib/paths';
import { sameOrigin } from '@/server/http';
import { canView, orderCookie, retryPayment } from '@/server/orders';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const form = await req.formData();
  const ref = String(form.get('ref') ?? '');
  const token = (await cookies()).get(orderCookie(ref))?.value ?? String(form.get('t') ?? '');
  const o = await canView(ref, token);
  if (!o) return new NextResponse('Not found', { status: 404 });
  const r = await retryPayment(ref, token);
  const to = r.ok ? r.redirectUrl : `${href(o.lang, 'order', ref)}?pago=no-disponible`;
  return NextResponse.redirect(new URL(to, req.url), 303);
}
