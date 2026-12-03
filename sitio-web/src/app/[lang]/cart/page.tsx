// /es/cesta · /en/cart — Cesta (vista 08). Las líneas vienen de la cesta del servidor (useCart).
import type { Metadata } from 'next';
import { Responsive } from '@/components/Responsive';
import { isLang, makeT } from '@/lib/i18n';
import { readCart } from '@/server/cart';
import { currentCartId } from '@/server/http';
import CartDesktop from '@/views/cart/Desktop';
import CartMobile from '@/views/cart/Mobile';
import { CartTitleSync } from '@/views/cart/parts';

export const dynamic = 'force-dynamic';

export default async function CartPage() {
  return (
    <>
      <CartTitleSync />
      <Responsive mobile={<CartMobile />} desktop={<CartDesktop />} />
    </>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  const cart = await readCart(await currentCartId());
  return { title: t('Cesta ({n}) — Tobacco National Company', { n: cart.units }) };
}
