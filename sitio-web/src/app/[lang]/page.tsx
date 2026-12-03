// Inicio (pantalla 02): recuentos del catálogo real; enlaces a catálogo filtrado, marcas, mayoristas,
// empresa y contacto.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Responsive } from '@/components/Responsive';
import { isLang, makeT } from '@/lib/i18n';
import { allProducts } from '@/server/products';
import { homeCounts } from '@/views/home/counts';
import HomeDesktop from '@/views/home/Desktop';
import HomeMobile from '@/views/home/Mobile';

type Params = Promise<{ lang: string }>;

export default async function Page({ params }: { params: Params }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const counts = homeCounts(await allProducts());
  return <Responsive mobile={<HomeMobile counts={counts} />} desktop={<HomeDesktop t={makeT(lang)} lang={lang} counts={counts} />} />;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Inicio | Tobacco National Company') };
}
