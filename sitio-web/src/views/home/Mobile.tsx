'use client';
// Pantalla 02 (inicio), móvil. Parte del export design-reference/export/02._inicio_es_m_vil/code.html con
// menú lateral (abrir/cerrar, Escape, foco), enlaces reales, recuentos del catálogo real y el logo de TNC.
import { CartCount, LangLink } from '@/components/shared';
import { useI18n } from '@/components/providers';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { useDrawer } from '@/views/company/useDrawer';
import type { HomeCounts } from './counts';

export const bodyClass = "bg-background text-on-background font-body-md text-body-md antialiased selection:bg-primary-container selection:text-on-primary";

const drawerLink = "flex items-center gap-3 py-2.5 px-2 font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const drawerFootLink = "flex items-center gap-3 py-2 px-2 font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const footLink = "text-on-surface-variant hover:text-primary";

export default function HomeMobile({ counts }: { counts: HomeCounts }) {
  const { lang, t } = useI18n();
  const d = useDrawer();
  return (
<div className={bodyClass}>
<div className="w-full max-w-[390px] mx-auto min-h-screen bg-surface flex flex-col border-x border-outline-variant">
<header className="tema-marino sticky top-0 z-30 bg-surface border-b border-outline-variant px-4 h-16 flex items-center justify-between">
<div className="flex items-center gap-3">
<button ref={d.openBtn} aria-controls="m-side-drawer" aria-expanded={d.open} aria-label={t("Abrir menú")} className="p-1.5 -ml-1.5 text-on-surface hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" id="m-menu-open-btn" onClick={d.show} type="button">
<span aria-hidden="true" className="material-symbols-outlined text-[24px]">
{"menu"}
</span>
</button>
<a className="flex items-center gap-2 focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'home')}>
<img alt={t("Tobacco National Company")} className="h-9 w-auto object-contain" src="/img/brand/tnc-emblema-512.webp" />
</a>
</div>
<div className="flex items-center gap-1">
<a aria-label={t("Buscar")} className="p-2 text-on-surface hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
<span aria-hidden="true" className="material-symbols-outlined text-[22px]">
{"search"}
</span>
</a>
<a aria-label={t("Carrito")} className="p-2 -mr-1.5 flex items-center gap-1 text-on-surface hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
<span aria-hidden="true" className="material-symbols-outlined text-[22px]">
{"shopping_cart"}
</span>
<span className="font-label-sm text-label-sm tabular-nums text-primary">
(<CartCount />)
</span>
</a>
</div>
</header>
<div aria-hidden="true" className={`fixed inset-0 z-40 bg-on-background/40${d.open ? '' : ' hidden'}`} id="m-drawer-backdrop" onClick={d.hide}>
</div>
<aside
  ref={d.panel}
  aria-label={t("Menú principal")}
  className={`fixed top-0 left-0 z-50 h-full w-72 bg-surface border-r border-outline-variant flex flex-col justify-between p-6 transform ${d.open ? 'translate-x-0' : '-translate-x-full'} transition-transform duration-200 ease-out`}
  id="m-side-drawer"
  inert={!d.open}
  onClick={(e) => {
    if ((e.target as HTMLElement).closest('a')) d.hide();
  }}
>
<div>
<div className="flex items-center justify-between pb-5 border-b border-outline-variant">
<div className="flex items-center gap-3">
<img alt={t("Tobacco National Company")} className="h-10 w-10 object-contain" src="/img/brand/tnc-emblema-512.webp" />
<div>
<p className="font-headline-sm text-headline-sm text-primary leading-tight">
{t("Tobacco National Company")}
</p>
<p className="font-label-sm text-label-sm text-on-surface-variant">
{t("B2B Wholesale Catalog")}
</p>
</div>
</div>
<button ref={d.closeBtn} aria-label={t("Cerrar menú")} className="p-1 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2" id="m-menu-close-btn" onClick={d.hide} type="button">
<span aria-hidden="true" className="material-symbols-outlined text-[22px]">
{"close"}
</span>
</button>
</div>
<nav aria-label={t("Menú principal")} className="mt-6 flex flex-col gap-1">
<a className={drawerLink} href={href(lang, 'catalog')}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">{"inventory_2"}</span>
<span>{t("Catalog")}</span>
</a>
<a className={drawerLink} href={href(lang, 'brands')}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">{"workspace_premium"}</span>
<span>{t("Brands")}</span>
</a>
<a className={drawerLink} href={href(lang, 'wholesale')}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">{"storefront"}</span>
<span>{t("Wholesale")}</span>
</a>
<a className={drawerLink} href={href(lang, 'company')}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">{"business"}</span>
<span>{t("Company")}</span>
</a>
<a className={drawerLink} href={contactHref(lang)}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">{"mail"}</span>
<span>{t("Contact")}</span>
</a>
</nav>
<div className="mt-6 pt-6 border-t border-outline-variant">
<a className="block w-full text-center bg-primary-container text-on-primary font-label-lg text-label-lg py-3 px-4 rounded-lg hover:bg-primary-hover focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
{t("Wholesale Application")}
</a>
</div>
</div>
<div className="pt-4 border-t border-outline-variant flex flex-col gap-1">
<a className={drawerFootLink} href={href(lang, 'account')}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">{"person"}</span>
<span>{t("Account")}</span>
</a>
<LangLink ariaLabel={t("Cambiar idioma")} className={drawerFootLink} to={lang === 'es' ? 'en' : 'es'}>
<span aria-hidden="true" className="material-symbols-outlined text-[20px]">{"language"}</span>
<span>{t("ES / EN")}</span>
</LangLink>
</div>
</aside>
<main className="flex-1" id="m-top">
<section className="px-4 pt-6 pb-8 border-b border-outline-variant">
<p className="font-label-sm text-label-sm uppercase text-secondary tracking-widest mb-2">
{t("Catálogo Mayorista B2B")}
</p>
<h1 className="font-display-lg-mobile text-display-lg-mobile text-on-background mb-3">
{t("Puros hechos a mano en Nicaragua para tu negocio")}
</h1>
<p className="font-body-lg text-body-lg text-on-surface-variant mb-6">
{t("Mazos, cajas y selecciones premium para tabaquerías, lounges y distribuidores.")}
</p>
<div className="flex flex-col gap-3 mb-6">
<a className="w-full text-center bg-primary-container text-on-primary font-label-lg text-label-lg py-3 px-5 rounded-lg hover:bg-primary-hover focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'catalog')}>
{t("Explorar el catálogo")}
</a>
<a className="w-full text-center py-2 font-label-lg text-label-lg text-primary underline underline-offset-4 hover:text-primary-container focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
{t("Solicitar cuenta mayorista")}
</a>
</div>
<div className="border border-outline-variant rounded-lg overflow-hidden bg-surface-container-low">
<img alt={t("Cajas Hernandez Family Cigars Sunrise, la habano y la negra")} className="w-full aspect-[3/2] object-cover block" src="/img/fotos/cajas-sunrise-habano-y-negra.webp" />
</div>
</section>
<section className="px-4 py-8 border-b border-outline-variant" id="m-catalog">
<div className="pb-2 mb-5 border-b-2 border-secondary flex items-baseline justify-between">
<h2 className="font-headline-lg-mobile text-headline-lg-mobile text-on-background">
{t("Categorías")}
</h2>
<span className="font-label-sm text-label-sm uppercase text-on-surface-variant">
{t("{n} SKUs", { n: counts.total })}
</span>
</div>
<div className="flex flex-col gap-5">
<a className="group block bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'catalog', undefined, { cat: 'mazos' })}>
<div className="aspect-[3/2] w-full overflow-hidden border-b border-outline-variant">
<img alt={t("Mazos de puros nicaragüenses")} className="w-full h-full object-cover block" src="/img/stitch/mazo.webp" />
</div>
<div className="p-4 flex items-center justify-between">
<div>
<h3 className="font-headline-sm text-headline-sm text-on-background group-hover:text-primary transition-colors duration-150">
{t("Mazos")}{" "}
<span className="text-on-surface-variant font-body-md text-body-md tabular-nums">
{`(${counts.mazos})`}
</span>
</h3>
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{t("Presentación comercial de alta rotación")}
</p>
</div>
<span aria-hidden="true" className="material-symbols-outlined text-primary text-[20px]">
{"arrow_forward"}
</span>
</div>
</a>
<a className="group block bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'catalog', undefined, { cat: 'premium' })}>
<div className="aspect-[3/2] w-full overflow-hidden border-b border-outline-variant">
<img alt={t("Cajas de puros premium Hernandez Family Cigars Sunrise")} className="w-full h-full object-cover block" src="/img/fotos/cajas-sunrise-habano-y-negra.webp" />
</div>
<div className="p-4 flex items-center justify-between">
<div>
<h3 className="font-headline-sm text-headline-sm text-on-background group-hover:text-primary transition-colors duration-150">
{t("Puros premium")}{" "}
<span className="text-on-surface-variant font-body-md text-body-md tabular-nums">
{`(${counts.premium})`}
</span>
</h3>
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{t("Cajas de reserva para lounges y cava")}
</p>
</div>
<span aria-hidden="true" className="material-symbols-outlined text-primary text-[20px]">
{"arrow_forward"}
</span>
</div>
</a>
</div>
</section>
<section className="px-4 py-8 border-b border-outline-variant" id="m-brands">
<div className="pb-2 mb-5 border-b-2 border-secondary">
<h2 className="font-headline-lg-mobile text-headline-lg-mobile text-on-background">
{t("Marcas")}
</h2>
</div>
<div className="divide-y divide-outline-variant border border-outline-variant rounded-lg bg-surface-container-low">
<a className="flex items-center justify-between p-4 hover:bg-surface-container transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'brand', 'hernandez-family-cigars')}>
<div>
<h3 className="font-headline-sm text-headline-sm text-on-background">
{t("Hernandez Family Cigars")}
</h3>
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant mt-0.5">
{t("Estelí • Tradición familiar")}
</p>
</div>
<span aria-hidden="true" className="material-symbols-outlined text-primary text-[20px]">
{"chevron_right"}
</span>
</a>
<a className="flex items-center justify-between p-4 hover:bg-surface-container transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'brand', 'moreno')}>
<div>
<h3 className="font-headline-sm text-headline-sm text-on-background">
{t("Moreno")}
</h3>
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant mt-0.5">
{t("Mazos & Reservas")}
</p>
</div>
<span aria-hidden="true" className="material-symbols-outlined text-primary text-[20px]">
{"chevron_right"}
</span>
</a>
<a className="flex items-center justify-between p-4 hover:bg-surface-container transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'brand', 'dual-edition')}>
<div>
<h3 className="font-headline-sm text-headline-sm text-on-background">
{t("Dual Edition")}
</h3>
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant mt-0.5">
{t("Selección doble capa")}
</p>
</div>
<span aria-hidden="true" className="material-symbols-outlined text-primary text-[20px]">
{"chevron_right"}
</span>
</a>
</div>
</section>
<section className="px-4 py-8" id="m-company">
<div className="pb-2 mb-5 border-b-2 border-secondary">
<h2 className="font-headline-lg-mobile text-headline-lg-mobile text-on-background">
{t("Origen y oficio")}
</h2>
</div>
<div className="border border-outline-variant rounded-lg overflow-hidden bg-surface-container-low mb-4">
<img alt={t("Manos de un torcedor trabajando una hoja de tabaco")} className="w-full aspect-[4/3] object-cover block" src="/img/fotos/torcedor-manos.webp" />
</div>
<p className="font-body-md text-body-md text-on-surface-variant mb-4">
{t("Cada puro es torcido a mano en Nicaragua con tabacos seleccionados de distintos orígenes, garantizando tiro uniforme, combustión pareja y abastecimiento constante para su negocio.")}
</p>
<a className="inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary underline underline-offset-4 hover:text-primary-container focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'wholesale')}>
<span>
{t("Conocer condiciones mayoristas")}
</span>
<span aria-hidden="true" className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
</a>
</section>
</main>
<footer className="tema-marino bg-surface-container-low border-t border-outline-variant px-4 py-10" id="m-contact">
<div className="mb-6">
<p className="font-headline-sm text-headline-sm text-primary mb-1">
{t("Tobacco National Company")}
</p>
<p className="font-body-md text-body-md text-on-surface-variant">
{t("{city}, {region} • Distribución mayorista B2B", { city: SITE.city, region: SITE.region })}
</p>
</div>
<div className="grid grid-cols-2 gap-y-2.5 gap-x-4 pb-6 border-b border-outline-variant font-label-sm text-label-sm">
<a className={footLink} href={href(lang, 'catalog')}>
{t("Catalog")}
</a>
<a className={footLink} href={href(lang, 'brands')}>
{t("Brands")}
</a>
<a className={footLink} href={href(lang, 'wholesale')}>
{t("Wholesale")}
</a>
<a className={footLink} href={href(lang, 'company')}>
{t("Company")}
</a>
<a className={footLink} href={contactHref(lang)}>
{t("Contact")}
</a>
<a className={footLink} href={href(lang, 'privacy')}>
{t("Privacy Policy")}
</a>
<a className={footLink} href={href(lang, 'terms')}>
{t("Terms of Service")}
</a>
<a className={footLink} href={href(lang, 'cookies')}>
{t("Cookie Policy")}
</a>
<a className={footLink} href={SITE.teamAppUrl} rel="nofollow">
{t("Acceso del equipo")}
</a>
</div>
<p className="pt-6 font-label-sm text-label-sm text-on-surface-variant">
{`© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • `}{t("Phone & Email Support")}
</p>
</footer>
</div>
</div>
  );
}
