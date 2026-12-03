// Términos del servicio: texto aprobado (content/policies/<lang>/terms.md) o aviso de pendiente.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang, makeT } from '@/lib/i18n';
import { PolicyPage, policyTitle } from '@/views/legal/PolicyPage';

type Params = Promise<{ lang: string }>;

export default async function Page({ params }: { params: Params }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <PolicyPage lang={lang} slug="terms" />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: `${policyTitle('terms', t)} — Tobacco National Company` };
}
