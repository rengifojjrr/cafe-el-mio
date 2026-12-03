// Catálogo y búsqueda (/es/catalogo, /en/catalog). El servidor lee la consulta de la URL (?q=…&cat=…)
// y dibuja los resultados iniciales; en el navegador, CatalogProvider mantiene la consulta en un estado
// local (respuesta inmediata) y la refleja en la URL, así un enlace con filtros funciona, el acceso 21+
// vuelve a él y el cambio de idioma lo conserva.
import type { Metadata } from 'next';
import { Responsive } from '@/components/Responsive';
import { parseQuery } from '@/lib/catalog';
import { isLang, makeT } from '@/lib/i18n';
import { allProducts } from '@/server/products';
import CatalogDesktop from '@/views/catalog/Desktop';
import CatalogMobile from '@/views/catalog/Mobile';
import { CatalogProvider } from '@/views/catalog/state';

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t("Catálogo y Búsqueda — Tobacco National Company") };
}

export default async function CatalogPage({ searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<SearchParams> }) {
  const query = parseQuery(await searchParams);
  const products = await allProducts();
  return (
    <CatalogProvider initialQuery={query} products={products}>
      <Responsive desktop={<CatalogDesktop />} mobile={<CatalogMobile />} />
    </CatalogProvider>
  );
}
