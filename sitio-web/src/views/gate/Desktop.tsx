// Pantalla 01 (acceso 21+), escritorio. Parte del export
// design-reference/export/01._acceso_21_escritorio/code.html con comportamiento real: formulario nativo
// a /api/age (funciona sin JavaScript y con teclado), selector ES/EN que conserva ?next y el estado
// neutral sin catálogo tras responder «No» (?denied=1).
import { LangLink } from '@/components/shared';
import type { Lang, T } from '@/lib/i18n';
import { SITE } from '@/lib/site';
import { GateLegalLinks } from './parts';

export const bodyClass = "bg-surface-container-low text-on-background min-h-screen flex flex-col justify-center items-center px-4 py-8 antialiased selection:bg-primary-fixed selection:text-on-primary-fixed";

const langOn = "font-label-sm text-label-sm px-3 py-1.5 rounded-DEFAULT bg-primary-container text-on-primary transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2";
const langOff = "font-label-sm text-label-sm px-3 py-1.5 rounded-DEFAULT text-on-surface-variant hover:text-on-background transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2";

export default function GateDesktop({ t, lang, next, denied }: { t: T; lang: Lang; next: string; denied: boolean }) {
  return (
<div className={bodyClass}>
<main className="w-full max-w-xl mx-auto">
<section aria-describedby={denied ? "d-neutral-subtext" : "d-age-gate-subtext"} aria-labelledby={denied ? "d-neutral-heading" : "d-age-gate-heading"} aria-modal="true" className="bg-surface border border-outline-variant rounded-lg p-8 md:p-12" id="d-age-gate-dialog" role="dialog">
<div className="flex items-start justify-between gap-4 pb-6 border-b border-secondary">
<div className="flex items-center gap-4">
<img alt={t("Tobacco National Company")} className="w-16 h-auto object-contain" height="69" src="/img/brand/tnc-emblema-512.webp" width="78" />
</div>
<div aria-label={t("Language selector")} className="inline-flex items-center border border-outline-variant rounded-DEFAULT bg-surface-container-low p-0.5" role="group">
<LangLink className={lang === 'es' ? langOn : langOff} to="es">
{t("ES")}
</LangLink>
<LangLink className={lang === 'en' ? langOn : langOff} to="en">
{t("EN")}
</LangLink>
</div>
</div>
{denied ? (
<div className="pt-8 pb-6" id="d-neutral-state">
<h1 className="font-headline-md text-headline-md text-on-background mb-3" id="d-neutral-heading">
{t("Acceso restringido")}
</h1>
<p className="font-body-lg text-body-lg text-on-surface-variant mb-8" id="d-neutral-subtext">
{t("Este portal comercial está reservado únicamente para personas mayores de 21 años y compradores autorizados del sector.")}
</p>
<ul aria-label={t("Contacto")} className="space-y-1 mb-6 font-body-md text-body-md text-on-surface-variant">
<li>
<a className="text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" href={SITE.phoneHref}>{SITE.phoneDisplay}</a>
</li>
<li>
<a className="text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 break-all" href={SITE.emailHref}>{SITE.email}</a>
</li>
</ul>
<GateLegalLinks t={t} lang={lang} className="flex flex-wrap gap-x-6 gap-y-2" />
</div>
) : (
<div className="pt-8 pb-6" id="d-gate-content">
<h1 className="font-headline-lg text-headline-lg text-on-background mb-3" id="d-age-gate-heading">
{t("¿Tienes 21 años o más?")}
</h1>
<p className="font-body-lg text-body-lg text-on-surface-variant mb-8" id="d-age-gate-subtext">
{t("Acceso exclusivo para profesionales del sector y mayores de edad.")}
</p>
<form action="/api/age" method="post">
<input name="lang" type="hidden" value={lang} />
<input name="next" type="hidden" value={next} />
<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
<button className="font-label-lg text-label-lg bg-primary-container text-on-primary hover:bg-primary-hover px-5 py-3 rounded-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 text-center" id="d-btn-confirm" name="answer" type="submit" value="yes">
{t("Sí, tengo 21 años o más")}
</button>
<button className="font-label-lg text-label-lg bg-transparent border border-on-background text-on-background hover:bg-surface-container-high px-6 py-3 rounded-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 text-center" id="d-btn-decline" name="answer" type="submit" value="no">
{t("No")}
</button>
</div>
</form>
</div>
)}
<footer className="pt-6 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
<p className="font-label-sm text-label-sm text-on-surface-variant">
{`${SITE.legalName} • ${SITE.city}, ${SITE.region}`}
</p>
<span className="font-label-sm text-label-sm text-secondary" id="d-age-gate-compliance">
{t("21+ B2B VERIFICATION")}
</span>
</footer>
</section>
</main>
</div>
  );
}
