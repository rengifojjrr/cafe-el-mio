// Cuenta: consulta de pedidos sin usuario (referencia + correo), atención a clientes y entrada del equipo.
// /api/orders/lookup vuelve aquí con ?consulta=no-encontrado si la referencia y el correo no casan.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang, makeT } from '@/lib/i18n';
import { AccountPage } from '@/views/legal/AccountPage';

type Params = Promise<{ lang: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  return <AccountPage lang={lang} notFoundLookup={sp.consulta === 'no-encontrado'} />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Cuenta — Tobacco National Company') };
}
