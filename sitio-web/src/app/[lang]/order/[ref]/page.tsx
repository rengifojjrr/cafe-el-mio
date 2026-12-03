// /es/pedido/<ref> · /en/order/<ref> — el pedido. Solo con la cookie de ese pedido (la deja la compra o
// la consulta referencia + correo) o con el enlace firmado ?t=…; si no, 404: nadie ve pedidos ajenos.
// La página solo lee: el estado «pagado» lo pone el webhook firmado del entorno de prueba o la
// transacción confirmada en Odoo (que se consulta aquí antes de leer), nunca la visita a esta URL.
// Un pedido «por confirmar» muestra lo que el equipo marcó en la app de gestión.
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { Responsive } from '@/components/Responsive';
import { isLang, makeT } from '@/lib/i18n';
import { href } from '@/lib/paths';
import { presentationOf } from '@/lib/products';
import { canView, orderCookie, refreshOdooPayment } from '@/server/orders';
import { getProduct } from '@/server/products';
import ClearAttempt from '@/views/order/ClearAttempt';
import OrderDesktop from '@/views/order/Desktop';
import OrderMobile from '@/views/order/Mobile';
import type { OrderViewProps, ViewLine } from '@/views/order/parts';

export const dynamic = 'force-dynamic';

type Params = { lang: string; ref: string };
type Search = Record<string, string | string[] | undefined>;

export default async function OrderPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const { lang, ref } = await params;
  if (!isLang(lang) || !/^[A-Z0-9-]{3,40}$/i.test(ref)) notFound();
  const sp = await searchParams;
  const cookieToken = (await cookies()).get(orderCookie(ref))?.value ?? null;
  const queryToken = typeof sp.t === 'string' ? sp.t : null;

  // Primero la cookie de este navegador; si no abre el pedido, el enlace firmado.
  const byCookie = cookieToken ? await canView(ref, cookieToken) : null;
  const token = byCookie ? cookieToken : queryToken;
  let order = byCookie ?? (await canView(ref, token));
  if (!order) notFound();
  if (order.paymentProvider === 'odoo') {
    await refreshOdooPayment(ref);
    order = await canView(ref, token);
    if (!order) notFound();
  }

  const t = makeT(lang);
  const lines: ViewLine[] = await Promise.all(
    order.lines.map(async (l) => {
      const p = await getProduct(l.sku);
      return { ...l, presentation: p ? presentationOf(p, lang) : l.presentation, product: p ? { image: p.image, typo: p.typo } : null };
    }),
  );
  const props: OrderViewProps = {
    t,
    lang,
    order,
    lines,
    linkToken: token === cookieToken ? null : token,
    payUnavailable: sp.pago === 'no-disponible',
    inquiryHref: `${href(lang, 'company', undefined, { topic: 'pedido', sku: order.lines[0]?.sku })}#contacto`,
  };
  return (
    <>
      {order.status === 'paid' || order.paymentProvider === 'manual' ? <ClearAttempt /> : null}
      <Responsive mobile={<OrderMobile {...props} />} desktop={<OrderDesktop {...props} />} />
    </>
  );
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { lang, ref } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Pedido {ref} — Tobacco National Company', { ref: ref.replace(/[^A-Z0-9-]/gi, '') }), robots: { index: false, follow: false } };
}
