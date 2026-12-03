// Política y preferencias de cookies: texto aprobado (content/policies/<lang>/cookies.md) o aviso de
// pendiente, más la lista de las cookies estrictamente necesarias que usa el sitio.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang, makeT } from '@/lib/i18n';
import { PolicyPage, policyTitle } from '@/views/legal/PolicyPage';

type Params = Promise<{ lang: string }>;

export default async function Page({ params }: { params: Params }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <PolicyPage lang={lang} slug="cookies" />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: `${policyTitle('cookies', t)} — Tobacco National Company` };
}
