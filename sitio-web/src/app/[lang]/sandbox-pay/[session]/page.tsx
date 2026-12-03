// /es/pago-de-prueba/<sesión> · /en/test-payment/<session> — pasarela del entorno de prueba.
// Solo existe con el pago de prueba habilitado (nunca en producción salvo ensayo explícito).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang, makeT } from '@/lib/i18n';
import { sandboxEnabled } from '@/server/config';
import { sandboxSession } from '@/server/orders';
import SandboxPay from '@/views/checkout/SandboxPay';

export const dynamic = 'force-dynamic';

export default async function SandboxPayPage({ params }: { params: Promise<{ lang: string; session: string }> }) {
  const { lang, session } = await params;
  if (!sandboxEnabled() || !isLang(lang)) notFound();
  if (!/^ps_[A-Za-z0-9_-]{8,64}$/.test(session)) notFound();
  const order = sandboxSession(session);
  if (!order) notFound();
  return <SandboxPay lang={lang} order={order} session={session} t={makeT(lang)} />;
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Pago de prueba — Tobacco National Company'), robots: { index: false, follow: false } };
}
