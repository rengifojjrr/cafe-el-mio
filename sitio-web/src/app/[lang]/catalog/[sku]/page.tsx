// Ficha de producto: una página estable por referencia (/es/catalogo/CIG-053, /en/catalog/CIG0-070).
// SKU desconocido → 404; el SKU con otras mayúsculas → el canónico. La plantilla es el diseño 04 (CIG-067).
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Responsive } from '@/components/Responsive';
import { isLang } from '@/lib/i18n';
import { href } from '@/lib/paths';
import { allProducts, getProduct, relatedProducts } from '@/server/products';
import ProductDesktop from '@/views/product/Desktop';
import ProductMobile from '@/views/product/Mobile';

type Params = Promise<{ lang: string; sku: string }>;

/** Relacionados que el diseño de CIG-067 ya mostraba con referencias reales. */
const DESIGN_RELATED: Record<string, string[]> = { 'CIG-067': ['CIG-068', 'CIG0-070', 'CIG-072'] };

function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export default async function Page({ params }: { params: Params }) {
  const { lang, sku: raw } = await params;
  if (!isLang(lang)) notFound();
  const sku = decode(raw);
  const p = await getProduct(sku);
  if (!p) notFound();
  if (p.sku !== sku) permanentRedirect(href(lang, 'product', p.sku));
  const all = await allProducts();
  const related = relatedProducts(all, p, 3, DESIGN_RELATED[p.sku] ?? []);
  return <Responsive mobile={<ProductMobile p={p} related={related} />} desktop={<ProductDesktop p={p} related={related} />} />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang, sku } = await params;
  const p = isLang(lang) ? await getProduct(decode(sku)) : null;
  if (!p) return { title: 'Tobacco National Company' };
  // Patrón del <title> del diseño: «CIG-067 Dual Edition — Tobacco National Company».
  return {
    title: `${p.sku} ${p.name} — Tobacco National Company`,
    alternates: { languages: { es: href('es', 'product', p.sku), en: href('en', 'product', p.sku) } },
  };
}
