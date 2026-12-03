// Cuenta: portal de clientes de Odoo (si ODOO_PORTAL_URL está configurado) y consulta de pedidos sin
// cuenta. /api/orders/lookup vuelve aquí con ?consulta=no-encontrado si la referencia y el correo no casan.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang, makeT } from '@/lib/i18n';
import { config } from '@/server/config';
import { AccountPage } from '@/views/legal/AccountPage';

type Params = Promise<{ lang: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const portalUrl = /^https?:\/\//i.test(config.odoo.portalUrl) ? config.odoo.portalUrl : '';
  return <AccountPage lang={lang} notFoundLookup={sp.consulta === 'no-encontrado'} portalUrl={portalUrl} />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Cuenta — Tobacco National Company') };
}
