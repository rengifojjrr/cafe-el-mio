'use client';
// Marcas y colecciones, escritorio (diseño 05). Parte de design-reference/export/05._marcas_y_colecciones_escritorio/code.html
// con las referencias reales de cada marca (productsOfBrand). La misma vista dibuja la página de una marca
// (/marcas/<slug>): mismo encabezado, misma sección y mismas tarjetas, solo con esa marca y todas sus
// referencias. Los id llevan el prefijo d-.
import Link from 'next/link';
import { CartCount, LangLink } from '@/components/shared';
import { useI18n } from '@/components/providers';
import { type Brand, brandByKey } from '@/lib/brands';
import type { T } from '@/lib/i18n';
import { type Product, formatUSD, imageAltOf, imageFitOf } from '@/lib/products';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { brandLine, cardTag, categoryLabel, presentationWithoutBrand, trTerms } from '../product/parts';
import { BrandGallery } from './Gallery';
import { type BrandSection, type BrandsMode, brandCta, collectionProducts, indexLink, pad2, sectionId, shownProducts } from './data';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased selection:bg-primary selection:text-on-primary";

const NAV = "font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const NAV_ACTIVE = "font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 dark:border-inverse-primary dark:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const FOOT = "font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors";
const CHIP = "px-3 py-1.5 border border-outline-variant rounded-DEFAULT font-label-sm text-label-sm text-on-surface hover:border-primary hover:text-primary transition-colors";
const CHIP_ACTIVE = "px-3 py-1.5 border border-primary rounded-DEFAULT font-label-sm text-label-sm text-primary transition-colors";
const CTA = "inline-flex items-center justify-center gap-2 bg-primary-container hover:bg-primary-hover text-surface-container-low font-label-lg text-label-lg px-5 py-3 rounded-lg transition-colors focus:outline-2 focus:outline-primary focus:outline-offset-2 shrink-0";
const STRETCH = "after:absolute after:inset-0 focus:outline-2 focus:outline-primary focus:outline-offset-2";

/** «5 SKUs», «1 SKU». */
export function skuCount(n: number, t: T): string {
  return n === 1 ? t('1 SKU') : t('{n} SKUs', { n });
}

/** Título de la sección: el de la marca; la colección lleva delante sus marcas («Hernandez & Moreno · Dual Edition»). */
export function sectionTitle(s: BrandSection, t: T): string {
  if (s.brand.kind === 'collection' && s.products[0]) return `${brandLine(s.products[0], t)} · ${s.brand.name}`;
  return s.brand.name;
}

export default function BrandsDesktop({ sections, mode }: { sections: BrandSection[]; mode: BrandsMode }) {
  const { lang, t } = useI18n();
  const current = mode.kind === 'detail' ? sections.find((s) => s.brand.slug === mode.slug) : undefined;
  const visible = current ? [current] : sections;
  const other = lang === 'es' ? 'en' : 'es';
  const productHref = (p: Product) => href(lang, 'product', p.sku);

  const header = (s: BrandSection, second: string, subtitle?: string) => (
<div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b-2 border-secondary">
{" "}
<div>
{" "}
<div className="flex items-center gap-3 mb-2">
{" "}
<span className="font-label-sm text-label-sm uppercase text-secondary">
{t("Colección {n}", { n: pad2(s.index) })}
</span>
{" "}
<span className="text-outline-variant">
{"•"}
</span>
{" "}
<span className="font-label-sm text-label-sm uppercase text-on-surface-variant">
{second}
</span>
{" "}
</div>
{" "}
<h2 className="font-headline-lg text-headline-lg text-on-surface">
{mode.kind === 'index' ? <Link className="hover:text-primary transition-colors" href={href(lang, 'brand', s.brand.slug)}>{sectionTitle(s, t)}</Link> : sectionTitle(s, t)}
</h2>
{" "}
{subtitle ? (
<p className="font-body-lg text-body-lg text-on-surface mt-1">
{subtitle}
</p>
) : null}
{" "}
</div>
{" "}
<Link className={CTA} data-brand-cta={s.brand.slug} href={brandCta(lang, mode, s.brand)}>
{" "}
<span>
{t("Consulta comercial")}
</span>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
{" "}
</Link>
{" "}
</div>
  );

  const price = (p: Product, cls = "font-title-md text-title-md text-on-surface tabular-nums") => (
<>
<span className={cls}>
{formatUSD(p.priceCents)}
</span>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Mayorista")}
</span>
</>
  );

  const typoVisual = (p: Product) => (
<div className="w-full h-full min-h-full bg-surface-container flex flex-col items-center justify-center p-6 text-center">
{" "}
<span className="font-display-lg text-display-lg text-primary tracking-tight tabular-nums">
{p.typo.big}
</span>
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase mt-2 tracking-widest">
{trTerms(p.typo.small, t)}
</span>
{" "}
</div>
  );

  // Tarjeta con foto de la rejilla (Hernandez) y tarjeta tipográfica (CIG-071), con el marcado del diseño.
  const gridCard = (p: Product) =>
    p.image ? (
<article className="relative bg-surface-container-low border border-outline-variant rounded-lg flex flex-col justify-between" data-sku={p.sku} key={p.sku}>
{" "}
<div>
{" "}
<div className="aspect-[4/3] w-full bg-surface-container border-b border-outline-variant overflow-hidden rounded-t-lg">
{" "}
<img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p)}`} src={p.image} />
{" "}
</div>
{" "}
<div className="p-4">
{" "}
<div className="flex items-center justify-between gap-2 mb-1">
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase">
{p.sku}
</span>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant">
{cardTag(p, t)}
</span>
{" "}
</div>
{" "}
<h3 className="font-headline-sm text-headline-sm text-on-surface">
<Link className={STRETCH} href={productHref(p)}>{p.name}</Link>
</h3>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{presentationWithoutBrand(p, lang)}
</p>
{" "}
</div>
{" "}
</div>
{" "}
<div className="px-4 py-3 border-t border-outline-variant flex items-center justify-between">
{" "}
{price(p)}
{" "}
</div>
{" "}
</article>
    ) : (
<article className="relative bg-surface border border-outline-variant rounded-lg flex flex-col justify-between" data-sku={p.sku} data-typographic="true" key={p.sku}>
{" "}
<div className="p-5 flex-1 flex flex-col justify-between">
{" "}
<div>
{" "}
<div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase">
{p.sku}
</span>
{" "}
<span className="px-2 py-0.5 border border-outline-variant rounded-DEFAULT font-label-sm text-label-sm text-on-surface-variant">
{cardTag(p, t)}
</span>
{" "}
</div>
{" "}
<h3 className="font-headline-md text-headline-md text-on-surface mt-4">
<Link className={STRETCH} href={productHref(p)}>{p.typo.big}</Link>
</h3>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-2">
{" "}
{p.presentation[lang]}
{" "}
</p>
{" "}
</div>
{" "}
<div className="mt-6 pt-3 border-t border-outline-variant space-y-1.5">
{" "}
<div className="flex justify-between gap-3 font-body-md text-body-md">
{" "}
<span className="text-on-surface-variant">
{t("Nombre")}
</span>
{" "}
<span className="text-on-surface text-right">
{p.name}
</span>
{" "}
</div>
{" "}
<div className="flex justify-between gap-3 font-body-md text-body-md">
{" "}
<span className="text-on-surface-variant">
{t("Categoría")}
</span>
{" "}
<span className="text-on-surface text-right">
{categoryLabel(p.category, t)}
</span>
{" "}
</div>
{" "}
</div>
{" "}
</div>
{" "}
<div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between rounded-b-lg">
{" "}
{price(p)}
{" "}
</div>
{" "}
</article>
    );

  // Tarjeta ancha (Moreno).
  const wideCard = (p: Product) => (
<article className="relative bg-surface-container-low border border-outline-variant rounded-lg grid grid-cols-1 sm:grid-cols-12 overflow-hidden" data-sku={p.sku} key={p.sku}>
{" "}
<div className="sm:col-span-6 aspect-[3/2] sm:aspect-auto bg-surface-container border-b sm:border-b-0 sm:border-r border-outline-variant">
{" "}
{p.image ? <img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p)}`} src={p.image} /> : typoVisual(p)}
{" "}
</div>
{" "}
<div className="sm:col-span-6 p-6 flex flex-col justify-between">
{" "}
<div>
{" "}
<div className="flex items-center justify-between gap-2 mb-2">
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase">
{p.sku}
</span>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant">
{cardTag(p, t)}
</span>
{" "}
</div>
{" "}
<h3 className="font-headline-md text-headline-md text-on-surface">
<Link className={STRETCH} href={productHref(p)}>{p.name}</Link>
</h3>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-2">
{" "}
{presentationWithoutBrand(p, lang)}
{" "}
</p>
{" "}
</div>
{" "}
<div className="mt-6 pt-4 border-t border-outline-variant flex items-center justify-between">
{" "}
{price(p)}
{" "}
</div>
{" "}
</div>
{" "}
</article>
  );

  // Tarjeta destacada de una colección (Dual Edition).
  const featureCard = (p: Product) => (
<div className="mt-8 bg-surface border border-outline-variant rounded-lg grid grid-cols-1 lg:grid-cols-12 overflow-hidden" data-sku={p.sku} key={p.sku}>
{" "}
<div className="lg:col-span-6 aspect-[3/2] bg-surface-container border-b lg:border-b-0 lg:border-r border-outline-variant">
{" "}
{p.image ? <img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p)}`} src={p.image} /> : typoVisual(p)}
{" "}
</div>
{" "}
<div className="lg:col-span-6 p-6 md:p-8 flex flex-col justify-between">
{" "}
<div>
{" "}
<div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-outline-variant">
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase">
{`SKU: ${p.sku}`}
</span>
{" "}
{p.vitola && p.measure ? (
<span className="px-2.5 py-1 border border-outline-variant rounded-DEFAULT font-label-sm text-label-sm text-on-surface">
{`${t("Vitola")} ${trTerms(p.vitola, t)} ${p.measure}`}
</span>
) : null}
{" "}
</div>
{" "}
<h3 className="font-headline-md text-headline-md text-on-surface mt-5">
<Link className="hover:text-primary transition-colors" href={productHref(p)}>{p.name}</Link>
</h3>
{" "}
<p className="font-body-lg text-body-lg text-on-surface-variant mt-3">
{" "}
{p.collection === 'dual-edition'
  ? t("Edición compartida entre Hernandez Family Cigars y Moreno. Reúne 10 puros en formato Toro 6 × 52 dentro de un solo SKU de catálogo, enlazado desde ambas marcas sin duplicar inventario.")
  : p.presentation[lang]}
{" "}
</p>
{" "}
<div className="mt-6 flex flex-wrap gap-3">
{p.brands.map((k) => brandByKey(k)).filter((b): b is Brand => Boolean(b)).map((b) => (
<Link className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-outline-variant rounded-DEFAULT font-label-sm text-label-sm text-on-surface hover:border-primary hover:text-primary transition-colors" href={href(lang, 'brand', b.slug)} key={b.slug}>
{" "}
<span className="material-symbols-outlined text-[15px]">
{"north_west"}
</span>
{" "}
<span>
{b.name}
</span>
{" "}
</Link>
))}
</div>
{" "}
</div>
{" "}
<div className="mt-8 pt-5 border-t border-outline-variant flex items-center justify-between">
{" "}
<div>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase block">
{t("Precio Mayorista")}
</span>
{" "}
<span className="font-headline-md text-headline-md text-on-surface tabular-nums">
{formatUSD(p.priceCents)}
</span>
{" "}
</div>
{" "}
<Link className="inline-flex items-center gap-2 border border-on-surface text-on-surface hover:bg-on-surface hover:text-surface font-label-lg text-label-lg px-4 py-2.5 rounded-lg transition-colors" href={productHref(p)}>
{" "}
<span>
{t("Solicitar disponibilidad")}
</span>
{" "}
</Link>
{" "}
</div>
{" "}
</div>
{" "}
</div>
  );

  const collabLink = (p: Product) => {
    const c = p.collection ? brandByKey(p.collection) : undefined;
    return c ? { to: href(lang, 'brand', c.slug), label: `${c.name} (${p.sku})` } : null;
  };

  const section = (s: BrandSection, last: boolean) => {
    const cls = `py-12 md:py-16${last ? '' : ' border-b border-outline-variant'}`;
    const shown = shownProducts(s, mode);
    const collab = collectionProducts(s).map(collabLink).filter((x): x is { to: string; label: string } => Boolean(x));

    if (s.brand.kind === 'collection') {
      const p0 = s.products[0];
      return (
<section className={cls} id={sectionId(s.brand, 'd')} key={s.brand.slug}>
{" "}
{header(s, t("Edición Conjunta"), p0 && p0.pieces && p0.vitola && p0.measure ? t("Selección conjunta de {n} puros {vitola} {measure}", { n: p0.pieces, vitola: trTerms(p0.vitola, t), measure: p0.measure }) : undefined)}
{" "}
{shown.map(featureCard)}
{" "}
</section>
      );
    }

    if (s.brand.key === 'moreno') {
      const standalone = s.products.filter((p) => !p.collection);
      return (
<section className={cls} id={sectionId(s.brand, 'd')} key={s.brand.slug}>
{" "}
{header(s, t("Línea Clásica"))}
{mode.kind === 'detail' ? <BrandGallery brandKey={s.brand.key} t={t} /> : null}
{" "}
<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-8 items-start">
{" "}
<div className="lg:col-span-5 space-y-5">
{" "}
<p className="font-body-lg text-body-lg text-on-surface-variant">
{" "}
{t("Selección pensada para puntos de venta que requieren formatos compactos: empaque de 5 puros Toro 6 × 52 con presentación uniforme y fácil reposición, y la edición conjunta Dual Edition con Hernandez Family Cigars.")}
{" "}
</p>
{" "}
<div className="border-t border-outline-variant pt-4 space-y-2">
{" "}
{standalone.length ? (
<div className="flex justify-between gap-3 font-body-md text-body-md">
{" "}
<span className="text-on-surface-variant">
{standalone.length === 1 ? t("SKU activo") : t("SKUs activos")}
</span>
{" "}
<span className="text-on-surface font-medium">
{standalone.map((p) => p.sku).join(', ')}
</span>
{" "}
</div>
) : null}
{" "}
{collab.map((c) => (
<div className="flex justify-between gap-3 font-body-md text-body-md" key={c.to}>
{" "}
<span className="text-on-surface-variant">
{t("Edición conjunta")}
</span>
{" "}
<Link className="text-primary hover:underline font-medium" href={c.to}>
{c.label}
</Link>
{" "}
</div>
))}
{" "}
</div>
{" "}
</div>
{" "}
<div className="lg:col-span-7 space-y-6">
{" "}
{shown.map(wideCard)}
{" "}
</div>
{" "}
</div>
{" "}
</section>
      );
    }

    // Hernandez (y cualquier otra marca): descripción, enlace a la colaboración y rejilla de tarjetas.
    return (
<section className={cls} id={sectionId(s.brand, 'd')} key={s.brand.slug}>
{" "}
{header(s, skuCount(s.products.length, t))}
{mode.kind === 'detail' ? <BrandGallery brandKey={s.brand.key} t={t} /> : null}
{" "}
<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 py-8">
{" "}
<div className="lg:col-span-8">
{" "}
<p className="font-body-lg text-body-lg text-on-surface-variant">
{" "}
{s.brand.key === 'hernandez'
  ? t("La línea abarca presentaciones en caja Sunrise (capa Habano en CIG-068), empaques de 5 puros Toro 6 × 52 para rotación rápida en punto de venta, mazos comerciales de 25 unidades y la edición conjunta Dual Edition con Moreno.")
  : t("{n} referencias en catálogo, disponibles para distribución mayorista.", { n: s.products.length })}
{" "}
</p>
{" "}
</div>
{" "}
<div className="lg:col-span-4 flex lg:justify-end items-start">
{" "}
{collab.map((c) => (
<Link className="inline-flex items-center gap-2 px-3 py-2 border border-outline-variant rounded-DEFAULT bg-surface text-on-surface hover:border-secondary transition-colors" href={c.to} key={c.to}>
{" "}
<span className="material-symbols-outlined text-[16px] text-secondary">
{"link"}
</span>
{" "}
<span className="font-label-sm text-label-sm">
{t("Ver colaboración: {name}", { name: c.label })}
</span>
{" "}
</Link>
))}
{" "}
</div>
{" "}
</div>
{" "}
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
{" "}
{shown.map(gridCard)}
{" "}
</div>
{" "}
</section>
    );
  };

  return (
<div className={bodyClass}>
{" "}
{" "}
<header className="tema-marino bg-surface dark:bg-inverse-surface border-b border-outline-variant dark:border-outline sticky top-0 z-40">
{" "}
<div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-20">
{" "}
{" "}
<Link className="font-headline-md text-headline-md text-primary dark:text-inverse-primary tracking-tight focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</Link>
{" "}
{" "}
<nav aria-label={t("Primary Navigation")} className="hidden md:flex items-center gap-8">
{" "}
<Link className={NAV} href={href(lang, 'catalog')}>
{t("Catalog")}
</Link>
{" "}
<Link aria-current={mode.kind === 'index' ? 'page' : undefined} className={NAV_ACTIVE} href={href(lang, 'brands')}>
{t("Brands")}
</Link>
{" "}
<Link className={NAV} href={href(lang, 'wholesale')}>
{t("Wholesale")}
</Link>
{" "}
<Link className={NAV} href={href(lang, 'company')}>
{t("Company")}
</Link>
{" "}
<Link className={NAV} href={contactHref(lang)}>
{t("Contact")}
</Link>
{" "}
</nav>
{" "}
{" "}
<div className="flex items-center gap-5">
{" "}
<LangLink ariaLabel={other === 'en' ? 'English' : 'Español'} className="hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" to={other}>
{t("ES / EN")}
</LangLink>
{" "}
<Link className="hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
{t("Account")}
</Link>
{" "}
<div className="flex items-center gap-3 pl-2 border-l border-outline-variant">
{" "}
<Link aria-label={t("Search")} className="p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
{" "}
<span className="material-symbols-outlined text-[20px]">
{"search"}
</span>
{" "}
</Link>
{" "}
<Link aria-label={t("Shopping Cart")} className="p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 relative" href={href(lang, 'cart')}>
{" "}
<span className="material-symbols-outlined text-[20px]">
{"shopping_cart"}
</span>
{" "}
<CartCount className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-primary-container text-on-primary font-label-sm text-label-sm flex items-center justify-center" empty={null} />
{" "}
</Link>
{" "}
</div>
{" "}
</div>
{" "}
</div>
{" "}
</header>
{" "}
{" "}
<main className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16">
{" "}
{" "}
<section className="pb-10 border-b border-outline-variant">
{" "}
<div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
{" "}
<div className="max-w-2xl">
{" "}
<p className="font-label-sm text-label-sm uppercase text-secondary tracking-widest mb-3">
{current ? (
<>
<Link className="hover:text-primary transition-colors" href={href(lang, 'brands')}>{t("Marcas y colecciones")}</Link>
{` · ${t("Colección {n}", { n: pad2(current.index) })}`}
</>
) : t("Directorio B2B · Portafolio Oficial")}
</p>
{" "}
<h1 className="font-display-lg text-display-lg text-on-surface">
{current ? sectionTitle(current, t) : t("Marcas y colecciones")}
</h1>
{" "}
<p className="font-body-lg text-body-lg text-on-surface-variant mt-4">
{" "}
{current
  ? current.products.length === 1
    ? t("1 referencia en catálogo, disponible para distribución mayorista, estancos especializados y programas de hospitalidad.")
    : t("{n} referencias en catálogo, disponibles para distribución mayorista, estancos especializados y programas de hospitalidad.", { n: current.products.length })
  : t("Líneas de producción artesanal de Hernandez y Moreno, disponibles para distribución mayorista, estancos especializados y programas de hospitalidad.")}
{" "}
</p>
{" "}
</div>
{" "}
{" "}
<nav aria-label={t("Índice de marcas")} className="flex flex-wrap gap-2">
{" "}
{sections.map((s) => (
<Link aria-current={current?.brand.slug === s.brand.slug ? 'page' : undefined} className={current?.brand.slug === s.brand.slug ? CHIP_ACTIVE : CHIP} href={indexLink(lang, mode, s.brand, 'd')} key={s.brand.slug}>
{`${pad2(s.index)}. ${s.brand.name}`}
</Link>
))}
{" "}
</nav>
{" "}
</div>
{" "}
</section>
{" "}
{" "}
{visible.map((s, i) => section(s, i === visible.length - 1))}
{" "}
</main>
{" "}
{" "}
<footer className="tema-marino bg-surface-container-low dark:bg-inverse-surface border-t border-outline-variant dark:border-outline" id="d-consulta">
{" "}
<div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10">
{" "}
<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-8 border-b border-outline-variant">
{" "}
<div>
{" "}
<span className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary">
{t("Tobacco National Company")}
</span>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{t("Atención comercial mayorista para distribuidores y estancos.")}
</p>
{" "}
</div>
{" "}
<nav aria-label={t("Footer Navigation")} className="flex flex-wrap gap-x-6 gap-y-2">
{" "}
<Link className={FOOT} href={href(lang, 'catalog')}>
{t("Catalog")}
</Link>
{" "}
<Link className="font-label-sm text-label-sm text-primary dark:text-inverse-primary transition-colors" href={href(lang, 'brands')}>
{t("Brands")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'wholesale')}>
{t("Wholesale")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'company')}>
{t("Company")}
</Link>
{" "}
<Link className={FOOT} href={contactHref(lang)}>
{t("Contact")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'privacy')}>
{t("Privacy Policy")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'terms')}>
{t("Terms of Service")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'cookies')}>
{t("Cookie Policy")}
</Link>
{" "}
<a className={FOOT} href={SITE.teamAppUrl} rel="nofollow">
{t("Acceso del equipo")}
</a>
{" "}
</nav>
{" "}
</div>
{" "}
<div className="pt-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
{" "}
<p className="font-body-md text-body-md text-on-surface-variant">
{`© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • `}{t("Phone & Email Support")}
</p>
{" "}
</div>
{" "}
</div>
{" "}
</footer>
{" "}
</div>
  );
}

