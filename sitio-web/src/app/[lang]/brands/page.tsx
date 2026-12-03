// Marcas y colecciones (diseño 05): Hernandez Family Cigars, Moreno y la colección Dual Edition con sus
// referencias reales. Cada marca tiene además su página (/marcas/<slug>).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Responsive } from '@/components/Responsive';
import { BRANDS, productsOfBrand } from '@/lib/brands';
import { isLang, makeT } from '@/lib/i18n';
import { href } from '@/lib/paths';
import { allProducts } from '@/server/products';
import BrandsDesktop from '@/views/brands/Desktop';
import BrandsMobile from '@/views/brands/Mobile';
import type { BrandSection } from '@/views/brands/data';

type Params = Promise<{ lang: string }>;

export default async function Page({ params }: { params: Params }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const all = await allProducts();
  const sections: BrandSection[] = BRANDS.map((brand, i) => ({ brand, index: i + 1, products: productsOfBrand(all, brand) }));
  const mode = { kind: 'index' } as const;
  return <Responsive mobile={<BrandsMobile mode={mode} sections={sections} />} desktop={<BrandsDesktop mode={mode} sections={sections} />} />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = makeT(lang);
  return {
    title: `${t('Marcas y colecciones')} — Tobacco National Company`,
    alternates: { languages: { es: href('es', 'brands'), en: href('en', 'brands') } },
  };
}
