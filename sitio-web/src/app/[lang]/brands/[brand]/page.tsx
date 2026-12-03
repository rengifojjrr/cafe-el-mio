// Página de una marca o colección (/es/marcas/moreno, /en/brands/dual-edition): vista derivada de la
// página de marcas (mismo encabezado, sección y tarjetas) con todas sus referencias. Slug desconocido → 404.
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Responsive } from '@/components/Responsive';
import { BRANDS, brandBySlug, productsOfBrand } from '@/lib/brands';
import { isLang, makeT } from '@/lib/i18n';
import { href } from '@/lib/paths';
import { allProducts } from '@/server/products';
import BrandsDesktop from '@/views/brands/Desktop';
import BrandsMobile from '@/views/brands/Mobile';
import type { BrandSection } from '@/views/brands/data';

type Params = Promise<{ lang: string; brand: string }>;

export default async function Page({ params }: { params: Params }) {
  const { lang, brand: slug } = await params;
  if (!isLang(lang)) notFound();
  const b = brandBySlug(slug);
  if (!b) notFound();
  if (b.slug !== slug) permanentRedirect(href(lang, 'brand', b.slug));
  const all = await allProducts();
  const sections: BrandSection[] = BRANDS.map((brand, i) => ({ brand, index: i + 1, products: productsOfBrand(all, brand) }));
  const mode = { kind: 'detail', slug: b.slug } as const;
  return <Responsive mobile={<BrandsMobile mode={mode} sections={sections} />} desktop={<BrandsDesktop mode={mode} sections={sections} />} />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang, brand: slug } = await params;
  const b = brandBySlug(slug);
  if (!isLang(lang) || !b) return {};
  const t = makeT(lang);
  // Patrón del diseño: «Marcas y colecciones — Tobacco National Company», con la marca delante.
  return {
    title: `${b.name} · ${t('Marcas y colecciones')} — Tobacco National Company`,
    alternates: { languages: { es: href('es', 'brand', b.slug), en: href('en', 'brand', b.slug) } },
  };
}
