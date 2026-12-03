// /es/mayoristas · /en/wholesale — Para Mayoristas y Solicitud (vista 06).
import type { Metadata } from 'next';
import { Responsive } from '@/components/Responsive';
import { isLang, makeT } from '@/lib/i18n';
import WholesaleDesktop from '@/views/wholesale/Desktop';
import { WholesaleFormProvider } from '@/views/wholesale/form';
import WholesaleMobile from '@/views/wholesale/Mobile';

export default async function WholesalePage() {
  // Un solo estado de formulario para las dos versiones (se dibujan las dos; se ve una).
  return (
    <WholesaleFormProvider>
      <Responsive mobile={<WholesaleMobile />} desktop={<WholesaleDesktop />} />
    </WholesaleFormProvider>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Para Mayoristas y Solicitud — Tobacco National Company') };
}
