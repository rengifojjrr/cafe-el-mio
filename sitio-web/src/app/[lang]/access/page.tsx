// Acceso 21+ (pantalla 01). El middleware trae aquí cualquier página sin la confirmación de esta sesión
// con ?next=<ruta pedida>; «Sí» vuelve a ella (filtros y ficha incluidos) y «No» deja ?denied=1.
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { Responsive } from '@/components/Responsive';
import { isLang, makeT } from '@/lib/i18n';
import { safeNext, switchLangPath } from '@/lib/paths';
import GateDesktop from '@/views/gate/Desktop';
import GateMobile from '@/views/gate/Mobile';

type Params = Promise<{ lang: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const t = makeT(lang);
  const raw = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  // Destino interno seguro (el API lo vuelve a validar). Si quien llega cambió de idioma en el acceso,
  // vuelve a la misma ruta en el idioma elegido.
  let next = safeNext(raw, lang);
  if (!next.startsWith(`/${lang}`)) next = switchLangPath(next, lang);
  // «No» se recuerda durante la sesión: el acceso sigue en estado neutral aunque se abra sin ?denied=1.
  const denied = sp.denied === '1' || (await cookies()).get('tnc_age')?.value === 'no';
  return (
    <Responsive
      mobile={<GateMobile t={t} lang={lang} next={next} denied={denied} />}
      desktop={<GateDesktop t={t} lang={lang} next={next} denied={denied} />}
    />
  );
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const t = makeT(isLang(lang) ? lang : 'es');
  return { title: t('Tobacco National Company — Acceso 21+') };
}
