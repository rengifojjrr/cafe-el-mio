// La «pasarela» de prueba: aprobar o rechazar emite el evento firmado al webhook y vuelve al pedido.
// Formulario nativo (session, outcome). No existe con el pago de prueba deshabilitado.
import { NextResponse } from 'next/server';
import { href } from '@/lib/paths';
import { sandboxEnabled } from '@/server/config';
import { sameOrigin } from '@/server/http';
import { simulateSandboxPayment } from '@/server/orders';

export async function POST(req: Request) {
  if (!sandboxEnabled()) return new NextResponse('Not found', { status: 404 });
  if (!sameOrigin(req)) return new NextResponse('Forbidden', { status: 403 });
  const form = await req.formData();
  const session = String(form.get('session') ?? '');
  const outcome = form.get('outcome') === 'approve' ? 'approve' : 'decline';
  const r = simulateSandboxPayment(session, outcome);
  if (!r.ok || !r.ref || !r.lang) return new NextResponse('Sesión de pago no encontrada', { status: 404 });
  return NextResponse.redirect(new URL(href(r.lang, 'order', r.ref), req.url), 303);
}
