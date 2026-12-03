// Empresa y contacto (pantalla 07). Acepta ?topic=producto|cuenta-mayorista|personalizacion|pedido|general
// y &sku=CIG-xxx para preseleccionar el tema y rellenar el SKU del formulario de contacto.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Responsive } from '@/components/Responsive';
import { isLang, makeT } from '@/lib/i18n';
import { getProduct } from '@/server/products';
import { type ContactPrefill, isQueryTopic } from '@/views/company/topics';
import CompanyDesktop from '@/views/company/Desktop';
import CompanyMobile from '@/views/company/Mobile';

type Params = Promise<{ lang: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

async function prefillOf(sp: Record<string, string | string[] | undefined>): Promise<ContactPrefill> {
  const topic = one(sp.topic).toLowerCase();
  const rawSku = one(sp.sku).trim();
  let sku = '';
  if (/^[A-Za-z0-9-]{3,20}$/.test(rawSku)) {
    // Con la grafía del catálogo si existe (cig-053 → CIG-053); si no, tal cual en mayúsculas.
    sku = (await getProduct(rawSku))?.sku ?? rawSku.toUpperCase();
  }
  return { topic: isQueryTopic(topic) ? topic : '', sku };
}

export default async function Page({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const prefill = await prefillOf(await searchParams);
  return <Responsive mobile={<CompanyMobile prefill={prefill} />} desktop={<CompanyDesktop prefill={prefill} />} />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Empresa y Contacto — Tobacco National Company') };
}
