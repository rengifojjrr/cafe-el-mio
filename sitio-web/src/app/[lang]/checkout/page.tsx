// /es/compra · /en/checkout — Compra (vista derivada de la cesta 08 y del formulario 06).
// El presupuesto inicial es el mismo que devuelve GET /api/checkout (precios del servidor); el cliente
// lo vuelve a pedir al abrir y antes de confirmar.
import type { Metadata } from 'next';
import { Responsive } from '@/components/Responsive';
import { isLang, makeT } from '@/lib/i18n';
import { currentCartId } from '@/server/http';
import { checkoutSettings, quoteCart } from '@/server/orders';
import CheckoutDesktop from '@/views/checkout/Desktop';
import CheckoutMobile from '@/views/checkout/Mobile';
import { CheckoutProvider, type Quote } from '@/views/checkout/state';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const [q, s] = await Promise.all([quoteCart(await currentCartId()), checkoutSettings()]);
  const initialQuote: Quote = { ...q, ...s, totalCents: q.subtotalCents + s.shippingCents };
  return (
    <CheckoutProvider initialQuote={initialQuote}>
      <Responsive mobile={<CheckoutMobile />} desktop={<CheckoutDesktop />} />
    </CheckoutProvider>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Compra — Tobacco National Company') };
}
