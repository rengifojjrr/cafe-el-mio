// Pantalla 01 (acceso 21+), móvil. Parte del export design-reference/export/01._acceso_21_m_vil/code.html
// con comportamiento real: formulario nativo a /api/age (sin JavaScript y con teclado), selector ES/EN
// que conserva ?next y el estado neutral sin catálogo tras responder «No» (?denied=1).
import { LangLink } from '@/components/shared';
import type { Lang, T } from '@/lib/i18n';
import { SITE } from '@/lib/site';
import { GateLegalLinks } from './parts';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md min-h-screen flex flex-col items-center justify-between px-4 py-6 antialiased";

const langOn = "px-2.5 py-1 rounded font-label-sm text-label-sm bg-primary-container text-surface-container-low transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2";
const langOff = "px-2.5 py-1 rounded font-label-sm text-label-sm text-on-surface-variant hover:text-primary transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2";

export default function GateMobile({ t, lang, next, denied }: { t: T; lang: Lang; next: string; denied: boolean }) {
  return (
<div className={bodyClass}>
<main className="w-full max-w-[390px] my-auto flex flex-col items-center">
<section aria-labelledby="m-heading-text" className="w-full bg-surface-container-low border border-outline-variant rounded-lg p-6 flex flex-col">
<div className="flex items-start justify-between w-full pb-6 border-b border-outline-variant">
<div className="w-20 h-auto">
<img alt={t("Tobacco National Company")} className="w-full h-auto object-contain" src="/img/brand/tnc-emblema-512.webp" />
</div>
<div aria-label={t("Language selector")} className="inline-flex items-center border border-outline-variant rounded DEFAULT bg-surface-bright p-0.5" role="group">
<LangLink className={lang === 'es' ? langOn : langOff} to="es">
{t("ES")}
</LangLink>
<LangLink className={lang === 'en' ? langOn : langOff} to="en">
{t("EN")}
</LangLink>
</div>
</div>
<div className="pt-6 pb-8 text-center flex flex-col items-center">
<span className="font-label-sm text-label-sm text-secondary uppercase tracking-widest mb-2" id="m-eyebrow-text">
{t("VERIFICACIÓN DE EDAD")}
</span>
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-tertiary mb-3" id="m-heading-text">
{denied ? t("Acceso restringido") : t("¿Tienes 21 años o más?")}
</h1>
<div className="w-12 h-0.5 bg-secondary mb-4">
</div>
<p className="font-body-md text-body-md text-on-surface-variant max-w-[300px]" id="m-subtext-text">
{denied
  ? t("Este portal comercial está reservado únicamente para personas mayores de 21 años y compradores autorizados del sector.")
  : t("Acceso exclusivo para profesionales del sector y mayores de edad.")}
</p>
</div>
{denied ? (
<>
<div className="p-3 border border-error bg-error-container text-on-error-container rounded-lg text-center font-body-md text-body-md" id="m-deny-notice" role="status">
{t("Debes tener al menos 21 años para acceder a este catálogo comercial.")}
</div>
<ul aria-label={t("Contacto")} className="mt-6 space-y-1 text-center font-body-md text-body-md text-on-surface-variant">
<li>
<a className="text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" href={SITE.phoneHref}>{SITE.phoneDisplay}</a>
</li>
<li>
<a className="text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 break-all" href={SITE.emailHref}>{SITE.email}</a>
</li>
</ul>
<GateLegalLinks t={t} lang={lang} className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2" />
</>
) : (
<form action="/api/age" method="post">
<input name="lang" type="hidden" value={lang} />
<input name="next" type="hidden" value={next} />
<div className="flex flex-col gap-3 w-full">
<button className="w-full bg-primary-container hover:bg-primary-hover text-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 text-center" id="m-btn-confirm" name="answer" type="submit" value="yes">
{t("Sí, tengo 21 años o más")}
</button>
<button className="w-full bg-transparent border border-tertiary text-tertiary hover:bg-surface-container-high font-label-lg text-label-lg py-3 px-5 rounded-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 text-center" id="m-btn-deny" name="answer" type="submit" value="no">
{t("No")}
</button>
</div>
</form>
)}
</section>
</main>
<footer className="w-full max-w-[390px] pt-6 text-center">
<p className="font-label-sm text-label-sm text-on-surface-variant">
{`${SITE.legalName} • ${SITE.city}, ${SITE.region}`}
</p>
</footer>
</div>
  );
}
