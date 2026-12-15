// Pantalla 02 (inicio), escritorio. Parte del export design-reference/export/02._inicio_es_escritorio/code.html
// con enlaces reales (catálogo filtrado, marcas, mayoristas, empresa, contacto, cuenta, cesta, ES/EN),
// recuentos del catálogo real y datos de contacto de SITE. Sin unidades por mazo o caja no confirmadas.
import { CartCount, LangLink } from '@/components/shared';
import type { Lang, T } from '@/lib/i18n';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import type { HomeCounts } from './counts';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased selection:bg-primary-container selection:text-on-primary";

const navLink = "font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary pb-1 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const footLink = "font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors duration-150";

export default function HomeDesktop({ t, lang, counts }: { t: T; lang: Lang; counts: HomeCounts }) {
  return (
<div className={bodyClass}>
<header className="tema-marino bg-surface dark:bg-inverse-surface border-b border-outline-variant dark:border-outline sticky top-0 z-40">
<div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-20">
<a className="flex items-center gap-3 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'home')}>
<img alt={t("Tobacco National Company")} className="h-11 w-auto object-contain" src="/img/brand/tnc-emblema-512.webp" />
<span className="font-headline-md text-headline-md text-primary dark:text-inverse-primary tracking-tight hidden sm:inline">
{t("Tobacco National Company")}
</span>
</a>
<nav aria-label={t("Navegación principal")} className="hidden lg:flex items-center gap-7">
<a aria-current="page" className="font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 dark:border-inverse-primary dark:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'home')}>
{t("Inicio")}
</a>
<a className={navLink} href={href(lang, 'catalog')}>
{t("Catálogo")}
</a>
<a className={navLink} href={href(lang, 'brands')}>
{t("Marcas")}
</a>
<a className={navLink} href={href(lang, 'wholesale')}>
{t("Para mayoristas")}
</a>
<a className={navLink} href={href(lang, 'company')}>
{t("Empresa")}
</a>
<a className={navLink} href={contactHref(lang)}>
{t("Contacto")}
</a>
</nav>
<div className="flex items-center gap-4">
<div className="relative flex items-center">
<a aria-label={t("Abrir búsqueda")} className="p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" data-icon="search" href={searchHref(lang)} id="d-search-toggle">
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">
{"search"}
</span>
</a>
</div>
<a className="hidden sm:inline-flex items-center font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
{t("Cuenta")}
</a>
<a className="inline-flex items-center gap-1.5 font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" data-icon="shopping_cart" href={href(lang, 'cart')}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">
{"shopping_cart"}
</span>
<span>
{t("Cesta")} (<CartCount />)
</span>
</a>
<LangLink ariaLabel={t("Cambiar idioma")} className="border border-outline-variant rounded px-2.5 py-1 font-label-sm text-label-sm text-on-surface hover:border-primary hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" to={lang === 'es' ? 'en' : 'es'}>
{t("ES / EN")}
</LangLink>
</div>
</div>
</header>
<main id="d-inicio">
<section className="w-full max-w-7xl mx-auto px-4 md:px-8 py-16 md:py-24">
<div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
<div className="lg:col-span-6 space-y-8">
<div className="space-y-5">
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest border-b border-secondary pb-2 inline-block">
{t("Catálogo Mayorista B2B • Estelí, Nicaragua")}
</p>
<h1 className="font-display-lg text-display-lg text-on-surface">
{t("Puros hechos a mano en Nicaragua para tu negocio")}
</h1>
<p className="font-body-lg text-body-lg text-on-surface-variant max-w-xl">
{t("Mazos, cajas y selecciones premium para tabaquerías, lounges y distribuidores.")}
</p>
</div>
<div className="flex flex-wrap items-center gap-5 pt-2">
<a className="inline-flex items-center justify-center bg-primary-container text-on-primary hover:bg-primary-hover font-label-lg text-label-lg px-6 py-3.5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'catalog')}>
{t("Explorar el catálogo")}
</a>
<a className="inline-flex items-center justify-center border border-on-surface text-on-surface hover:border-primary hover:text-primary font-label-lg text-label-lg px-6 py-3.5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
{t("Solicitar cuenta mayorista")}
</a>
</div>
</div>
<div className="lg:col-span-6">
<div className="bg-surface border border-outline-variant rounded-lg p-6 md:p-10">
<div className="overflow-hidden rounded">
<img alt={t("Cajas Hernandez Family Cigars Sunrise, la habano y la negra")} className="w-full h-auto object-cover aspect-[3/2]" src="/img/fotos/cajas-sunrise-habano-y-negra.webp" />
</div>
<div className="mt-4 pt-3 border-t border-outline-variant flex justify-between items-center">
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Selección de Cajas y Mazos")}
</span>
<span className="font-label-sm text-label-sm text-secondary">
{t("Despacho directo {city}, {region}", { city: SITE.city, region: SITE.region })}
</span>
</div>
</div>
</div>
</div>
</section>
<section className="w-full max-w-7xl mx-auto px-4 md:px-8 py-12 border-t border-outline-variant" id="d-catalogo">
<div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
<div>
<h2 className="font-headline-lg text-headline-lg text-on-surface">
{t("Líneas principales del catálogo")}
</h2>
<div className="w-16 h-0.5 bg-secondary mt-3">
</div>
</div>
<a className="font-label-lg text-label-lg text-primary-container hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'catalog')}>
{t("Ver todas las referencias →")}
</a>
</div>
<div className="grid grid-cols-1 md:grid-cols-2 gap-8">
<article className="bg-surface border border-outline-variant rounded-lg overflow-hidden flex flex-col">
<div className="p-6 pb-0">
<img alt={t("Mazos de puros nicaragüenses")} className="w-full h-72 object-cover rounded" src="/img/stitch/mazo.webp" />
</div>
<div className="p-6 flex-1 flex flex-col justify-between space-y-4">
<div>
<div className="flex items-baseline justify-between gap-4">
<h3 className="font-headline-md text-headline-md text-on-surface">
{t("Mazos ({n})", { n: counts.mazos })}
</h3>
<span className="font-label-sm text-label-sm text-secondary border border-outline-variant px-2 py-0.5 rounded">
{t("{n} SKUs", { n: counts.mazos })}
</span>
</div>
<p className="font-body-md text-body-md text-on-surface-variant mt-2">
{t("Presentación comercial en mazos, diseñada para alta rotación en tabaquerías y puntos de venta.")}
</p>
</div>
<div className="pt-4 border-t border-outline-variant flex items-center justify-between">
<span className="font-label-sm text-label-sm text-on-surface-variant">
{t("Robusto • Toro • Churchill")}
</span>
<a className="font-label-lg text-label-lg text-primary-container hover:underline" href={href(lang, 'catalog', undefined, { cat: 'mazos' })}>
{t("Explorar mazos")}
</a>
</div>
</div>
</article>
<article className="bg-surface border border-outline-variant rounded-lg overflow-hidden flex flex-col">
<div className="p-6 pb-0">
<img alt={t("Cajas de puros premium Hernandez Family Cigars Sunrise")} className="w-full h-72 object-contain bg-surface-container-lowest rounded" src="/img/fotos/cajas-sunrise-habano-y-negra.webp" />
</div>
<div className="p-6 flex-1 flex flex-col justify-between space-y-4">
<div>
<div className="flex items-baseline justify-between gap-4">
<h3 className="font-headline-md text-headline-md text-on-surface">
{t("Puros premium ({n})", { n: counts.premium })}
</h3>
<span className="font-label-sm text-label-sm text-secondary border border-outline-variant px-2 py-0.5 rounded">
{t("{n} SKUs", { n: counts.premium })}
</span>
</div>
<p className="font-body-md text-body-md text-on-surface-variant mt-2">
{t("Ediciones en caja de madera para lounges, cavas privadas y clientes que buscan formatos de colección.")}
</p>
</div>
<div className="pt-4 border-t border-outline-variant flex items-center justify-between">
<span className="font-label-sm text-label-sm text-on-surface-variant">
{t("Cajas")}
</span>
<a className="font-label-lg text-label-lg text-primary-container hover:underline" href={href(lang, 'catalog', undefined, { cat: 'premium' })}>
{t("Explorar premium")}
</a>
</div>
</div>
</article>
</div>
</section>
<section className="w-full max-w-7xl mx-auto px-4 md:px-8 py-16 border-t border-outline-variant" id="d-marcas">
<div className="mb-10">
<h2 className="font-headline-lg text-headline-lg text-on-surface">
{t("Marcas y colecciones")}
</h2>
<div className="w-16 h-0.5 bg-secondary mt-3">
</div>
</div>
<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
<div className="bg-surface border border-outline-variant rounded-lg p-8 flex flex-col justify-between space-y-6">
<div className="space-y-3">
<span className="font-label-sm text-label-sm text-secondary uppercase">
{t("Casa Fundadora")}
</span>
<h3 className="font-headline-md text-headline-md text-on-surface">
{t("Hernandez Family Cigars")}
</h3>
<p className="font-body-md text-body-md text-on-surface-variant">
{t("Línea tradicional elaborada con tabacos seleccionados de distintos orígenes. Equilibrio constante en tiro, combustión y fortaleza media-alta.")}
</p>
</div>
<a className="inline-flex items-center font-label-lg text-label-lg text-primary-container hover:underline" href={href(lang, 'brand', 'hernandez-family-cigars')}>
{t("Ver colección →")}
</a>
</div>
<div className="bg-surface border border-outline-variant rounded-lg p-8 flex flex-col justify-between space-y-6">
<div className="space-y-3">
<span className="font-label-sm text-label-sm text-secondary uppercase">
{t("Serie Comercial")}
</span>
<h3 className="font-headline-md text-headline-md text-on-surface">
{t("Moreno")}
</h3>
<p className="font-body-md text-body-md text-on-surface-variant">
{t("Capas Habano y Maduro seleccionadas para ofrecer un perfil robusto y consistente en formatos de consumo diario.")}
</p>
</div>
<a className="inline-flex items-center font-label-lg text-label-lg text-primary-container hover:underline" href={href(lang, 'brand', 'moreno')}>
{t("Ver colección →")}
</a>
</div>
<div className="bg-surface-container border border-secondary rounded-lg p-8 flex flex-col justify-between space-y-6">
<div className="space-y-3">
<span className="font-label-sm text-label-sm text-primary uppercase">
{t("Edición Especial")}
</span>
<h3 className="font-headline-md text-headline-md text-on-surface">
{t("Hernandez & Moreno · Dual Edition")}
</h3>
<p className="font-body-md text-body-md text-on-surface-variant">
{t("Colaboración exclusiva que reúne lo mejor de ambas ligas en una presentación dual para distribuidores autorizados.")}
</p>
</div>
<a className="inline-flex items-center justify-center bg-primary-container text-on-primary hover:bg-primary-hover font-label-lg text-label-lg px-5 py-2.5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'brand', 'dual-edition')}>
{t("Hernandez & Moreno · Dual Edition")}
</a>
</div>
</div>
</section>
<section className="w-full max-w-7xl mx-auto px-4 md:px-8 py-16 border-t border-outline-variant" id="d-empresa">
<div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
<div className="lg:col-span-6">
<div className="bg-surface border border-outline-variant rounded-lg p-4">
<img alt={t("Manos de un torcedor trabajando una hoja de tabaco")} className="w-full h-auto object-cover rounded aspect-[4/3]" src="/img/fotos/torcedor-manos.webp" />
</div>
</div>
<div className="lg:col-span-6 space-y-5">
<span className="font-label-sm text-label-sm text-secondary uppercase">
{t("Estelí, Nicaragua")}
</span>
<h2 className="font-headline-lg text-headline-lg text-on-surface">
{t("Origen y oficio")}
</h2>
<div className="w-12 h-0.5 bg-secondary">
</div>
<p className="font-body-lg text-body-lg text-on-surface-variant">
{t("Cada puro se tuerce completamente a mano en nuestras galeras de Nicaragua siguiendo métodos tradicionales de fermentación y añejamiento. Controlamos la selección de capa, capote y tripa desde la finca hasta el empaque final para garantizar uniformidad de calibre, tiro y aroma en cada lote mayorista.")}
</p>
</div>
</div>
</section>
<section className="w-full max-w-7xl mx-auto px-4 md:px-8 py-12 mb-12" id="d-mayoristas">
<div className="bg-surface border border-outline-variant rounded-lg p-8 md:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8" id="d-contacto">
<div className="space-y-3 max-w-2xl">
<span className="font-label-sm text-label-sm text-secondary uppercase">
{t("Distribución B2B • Estados Unidos e Internacional")}
</span>
<h2 className="font-headline-md text-headline-md text-on-surface">
{t("Atención directa para cuentas mayoristas")}
</h2>
<p className="font-body-md text-body-md text-on-surface-variant">
{`${SITE.street}, ${SITE.city}, ${SITE.region} ${SITE.zip} • `}
<a className="hover:text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" href={SITE.phoneHref}>{SITE.phoneDisplay}</a>
{" • "}
<a className="hover:text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" href={SITE.emailHref}>{SITE.email}</a>
</p>
</div>
<div className="flex flex-wrap items-center gap-4 shrink-0">
<a className="inline-flex items-center justify-center bg-primary-container text-on-primary hover:bg-primary-hover font-label-lg text-label-lg px-6 py-3 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
{t("Solicitar cuenta mayorista")}
</a>
</div>
</div>
</section>
</main>
<footer className="tema-marino bg-surface-container-low dark:bg-inverse-surface border-t border-outline-variant dark:border-outline">
<div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10">
<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-8 border-b border-outline-variant">
<div>
<span className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary">
{t("Tobacco National Company")}
</span>
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{`© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • `}{t("Phone & Email Support")}
</p>
</div>
<nav aria-label={t("Enlaces del pie de página")} className="flex flex-wrap gap-x-6 gap-y-2">
<a className={footLink} href={href(lang, 'catalog')}>
{t("Catálogo")}
</a>
<a className={footLink} href={href(lang, 'brands')}>
{t("Marcas")}
</a>
<a className={footLink} href={href(lang, 'wholesale')}>
{t("Para mayoristas")}
</a>
<a className={footLink} href={href(lang, 'company')}>
{t("Empresa")}
</a>
<a className={footLink} href={contactHref(lang)}>
{t("Contacto")}
</a>
<a className={footLink} href={href(lang, 'privacy')}>
{t("Política de privacidad")}
</a>
<a className={footLink} href={href(lang, 'terms')}>
{t("Términos de servicio")}
</a>
<a className={footLink} href={href(lang, 'cookies')}>
{t("Política de cookies")}
</a>
<a className={footLink} href={SITE.teamAppUrl} rel="nofollow">
{t("Acceso del equipo")}
</a>
</nav>
</div>
</div>
</footer>
</div>
  );
}
