// Privacidad, términos y cookies con el aspecto de la pantalla 07. El texto viene solo del contenido
// aprobado; sin él, un aviso neutral con el correo de contacto. La página de cookies añade la lista
// real de cookies del sitio (todas estrictamente necesarias: no hay nada opcional que activar).
import { type Lang, type T, makeT } from '@/lib/i18n';
import { SITE } from '@/lib/site';
import { LegalLayout, type Variant, ui } from './Layout';
import { Markdown } from './markdown';
import { type PolicySlug, loadPolicy } from './policy';

export function policyTitle(slug: PolicySlug, t: T): string {
  if (slug === 'privacy') return t('Política de privacidad');
  if (slug === 'terms') return t('Términos del servicio');
  return t('Política de cookies');
}

function Pending({ t }: { t: T }) {
  return (
    <div className="space-y-3">
      <p className={ui.p}>{t('Esta política está pendiente de publicación.')}</p>
      <p className={ui.p}>
        {t('Para cualquier consulta sobre este tema, escríbanos a')}{' '}
        <a className={ui.link} href={SITE.emailHref}>{SITE.email}</a>.
      </p>
    </div>
  );
}

/** Las cookies que el sitio pone de verdad (ver middleware, /api/age, /api/cart y pedidos). */
function CookieList({ t, v }: { t: T; v: Variant }) {
  const rows = [
    { name: 'tnc_age', duration: t('Sesión (se borra al cerrar el navegador)'), purpose: t('Recuerda que confirmó tener 21 años o más.') },
    { name: 'tnc_cart', duration: t('30 días'), purpose: t('Guarda su cesta.') },
    { name: 'tnc_lang', duration: t('1 año'), purpose: t('Recuerda el idioma elegido.') },
    { name: 'tnc_ord_<ref>', duration: t('90 días'), purpose: t('Da acceso a su pedido desde este navegador.') },
  ];
  return (
    <div className={ui.card[v]} id={`${v}-preferencias`}>
      <h2 className={ui.cardTitle[v]}>{t('Preferencias de cookies')}</h2>
      <p className={`${ui.p} mb-5`}>
        {t('Este sitio solo usa cookies estrictamente necesarias para funcionar. No usamos cookies de analítica ni de publicidad, así que no hay ninguna cookie opcional que activar o desactivar.')}
      </p>
      <ul className="border border-outline-variant rounded-lg bg-surface-container-lowest divide-y divide-outline-variant">
        {rows.map((r) => (
          <li key={r.name} className="p-4">
            <p className="font-title-md text-title-md text-on-surface break-all">{r.name}</p>
            <dl className={v === 'd' ? 'mt-2 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2' : 'mt-2 space-y-2'}>
              <div>
                <dt className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t('Duración')}</dt>
                <dd className="font-body-md text-body-md text-on-surface mt-0.5">{r.duration}</dd>
              </div>
              <div className={v === 'd' ? 'sm:col-span-2' : undefined}>
                <dt className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t('Finalidad')}</dt>
                <dd className="font-body-md text-body-md text-on-surface mt-0.5">{r.purpose}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

export async function PolicyPage({ lang, slug }: { lang: Lang; slug: PolicySlug }) {
  const t = makeT(lang);
  const md = await loadPolicy(lang, slug);
  const content = (v: Variant) => (
    <>
      <div className={ui.card[v]}>{md ? <Markdown source={md} /> : <Pending t={t} />}</div>
      {slug === 'cookies' ? <CookieList t={t} v={v} /> : null}
    </>
  );
  return (
    <LegalLayout
      active={slug}
      desktop={<div className="lg:col-span-8 space-y-8">{content('d')}</div>}
      eyebrow={t('Información legal')}
      mobile={content('m')}
      title={policyTitle(slug, t)}
    />
  );
}
