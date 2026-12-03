'use client';
// 404 con el aspecto de la pantalla 07 y enlaces de vuelta al catálogo y al inicio. Un not-found no
// recibe params: el idioma sale de la ruta (/es/… o /en/…).
import { usePathname } from 'next/navigation';
import { useI18n } from '@/components/providers';
import { type Lang, makeT } from '@/lib/i18n';
import { href } from '@/lib/paths';
import { LegalLayout, type Variant, ui } from '@/views/legal/Layout';

export default function NotFound() {
  const pathname = usePathname();
  const ctx = useI18n();
  const seg = pathname?.split('/')[1];
  const lang: Lang = seg === 'es' || seg === 'en' ? seg : ctx.lang;
  const t = makeT(lang);

  const content = (v: Variant) => (
    <div className={ui.card[v]}>
      <p className={`${ui.p} mb-6`}>{t('La página que busca no existe o cambió de dirección. Puede seguir desde el catálogo o volver al inicio.')}</p>
      <div className={v === 'd' ? 'flex flex-wrap items-center gap-4' : 'flex flex-col gap-3'}>
        <a className={ui.button[v]} href={href(lang, 'catalog')}>{t('Ir al catálogo')}</a>
        <a className={v === 'd' ? ui.outline.d : `${ui.outline.m} w-full py-3`} href={href(lang, 'home')}>{t('Volver al inicio')}</a>
      </div>
    </div>
  );

  return (
    <>
      <title>{`${t('Página no encontrada')} — Tobacco National Company`}</title>
      <LegalLayout desktop={<div className="lg:col-span-8">{content('d')}</div>} eyebrow={t('Error 404')} mobile={content('m')} title={t('Página no encontrada')} />
    </>
  );
}
