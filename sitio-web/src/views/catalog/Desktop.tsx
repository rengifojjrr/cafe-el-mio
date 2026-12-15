'use client';
// Catálogo — escritorio. Parte de design-reference/export/03._cat_logo_y_b_squeda_escritorio/code.html
// (mismo DOM y clases) con las 64 referencias reales y su comportamiento: búsqueda (también desde la
// cabecera), pestañas 64/58/6, filtros con «Ver más», filtros activos, orden, tarjetas/lista compacta,
// paginación, estado vacío y cesta. La consulta vive en la URL (ver ./state).
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useI18n } from '@/components/providers';
import { AddToCartButton, CartCount, LangLink } from '@/components/shared';
import { brandNames } from '@/lib/brands';
import { type CatalogQuery, type FacetKey, type SortKey, clearFilters, toggleFacet } from '@/lib/catalog';
import type { Lang } from '@/lib/i18n';
import { contactHref, href, SEARCH_ANCHOR } from '@/lib/paths';
import { formatUSD, imageAltOf, imageFitOf, presentationOf, type Product, subtitleOf } from '@/lib/products';
import { SITE } from '@/lib/site';
import {
  activeFilters, BRAND_OPTIONS, EXTRA_SORT, removeFilter, scrollToResults, setCategory, SORT_OPTIONS, toggleCategory, useCatalog,
  useFocusOnSearchAnchor,
} from './state';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col";

const NAV_LINK = "font-label-lg text-label-lg text-on-surface-variant hover:text-primary pb-1 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const FOOTER_LINK = "font-label-sm text-label-sm text-on-surface-variant hover:text-primary";
const TAB_ON = "category-tab bg-primary text-on-primary border border-primary px-4 py-2 rounded-lg font-label-lg text-label-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2";
const TAB_OFF = "category-tab bg-surface-container-lowest text-on-surface border border-outline-variant hover:border-primary px-4 py-2 rounded-lg font-label-lg text-label-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2";
const CHECKBOX = "w-4 h-4 rounded border-on-surface text-primary focus:ring-primary";
const MORE_TOGGLE = "font-label-sm text-label-sm text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2";
const VIEW_ON = "flex items-center gap-1.5 px-3 py-1.5 bg-primary text-on-primary font-label-sm text-label-sm transition-colors duration-150";
const VIEW_OFF = "flex items-center gap-1.5 px-3 py-1.5 text-on-surface-variant hover:text-primary font-label-sm text-label-sm transition-colors duration-150";
/** Alto de la cabecera fija (h-20) más un respiro, para llevar la vista al inicio de los resultados. */
const HEADER_OFFSET = 96;

export default function CatalogDesktop() {
  const { t, lang } = useI18n();
  const { query, update, result: r, options } = useCatalog('desktop');
  const searchRef = useRef<HTMLInputElement>(null);
  useFocusOnSearchAnchor(searchRef);
  const other: Lang = lang === 'es' ? 'en' : 'es';
  const chips = activeFilters(query, t);
  const setSearch = (q: string) => update({ ...query, q, page: 1 }, { debounce: true });
  const toggle = (k: FacetKey, v: string) => update(toggleFacet(query, k, v));
  const goPage = (page: number) => {
    update({ ...query, page });
    scrollToResults('d-results', HEADER_OFFSET);
  };
  const sortOptions: { value: string; label: string }[] = [...SORT_OPTIONS.desktop];
  if (!sortOptions.some((o) => o.value === query.sort)) sortOptions.push({ value: query.sort, label: EXTRA_SORT[query.sort] ?? query.sort });
  const tabs: [CatalogQuery['cat'], string][] = [
    ['', t("Todos ({n})", { n: r.tabs.all })],
    ['mazos', t("Mazos ({n})", { n: r.tabs.mazos })],
    ['premium', t("Puros premium ({n})", { n: r.tabs.premium })],
  ];

  return (
<div className={bodyClass}>
<header className="tema-marino bg-surface border-b border-outline-variant sticky top-0 z-40">
<div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-20 gap-6">
<Link className="flex items-center gap-3 shrink-0 focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'home')}>
<img alt={t("Tobacco National Company")} className="h-11 w-auto object-contain" src="/img/brand/tnc-emblema-512.webp" />
<span className="font-headline-md text-headline-md text-primary font-bold tracking-tight hidden xl:inline">
{t("Tobacco National Company")}
</span>
</Link>
<nav aria-label={t("Navegación principal")} className="hidden md:flex items-center gap-6 lg:gap-8">
<a aria-current="page" className="font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'catalog')}>
{t("Catálogo")}
</a>
<Link className={NAV_LINK} href={href(lang, 'brands')}>
{t("Marcas")}
</Link>
<Link className={NAV_LINK} href={href(lang, 'wholesale')}>
{t("Mayoreo")}
</Link>
<Link className={NAV_LINK} href={href(lang, 'company')}>
{t("Empresa")}
</Link>
<Link className={NAV_LINK} href={contactHref(lang)}>
{t("Contacto")}
</Link>
</nav>
<div className="flex items-center gap-4 lg:gap-5">
{/* Buscador de la cabecera: sin JavaScript es un formulario GET al catálogo; con él, filtra al escribir. */}
<form
  action={href(lang, 'catalog')}
  className="relative hidden lg:block w-64"
  method="get"
  onSubmit={(e) => {
    e.preventDefault();
    scrollToResults('d-results', HEADER_OFFSET);
  }}
  role="search"
>
<span className="material-symbols-outlined text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 text-[18px]" aria-hidden="true">
{"search"}
</span>
<input aria-label={t("Buscar en el catálogo")} className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg pl-9 pr-3 py-1.5 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0 focus:outline-none" id="d-headerSearchInput" name="q" onChange={(e) => setSearch(e.target.value)} placeholder={t("Buscar SKU, marca, 6x52...")} type="text" value={query.q} />
</form>
<Link className="font-label-lg text-label-lg text-on-surface-variant hover:text-primary flex items-center gap-1.5 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"person"}
</span>
<span className="hidden sm:inline">
{t("Cuenta")}
</span>
</Link>
<Link className="font-label-lg text-label-lg text-primary hover:text-secondary flex items-center gap-1.5 border border-outline-variant bg-surface-container-lowest px-3 py-1.5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
<span className="material-symbols-outlined text-[18px]" aria-hidden="true">
{"shopping_cart"}
</span>
<span>
{t("Cesta (")}
<CartCount className="tabular-nums" />
{")"}
</span>
</Link>
<LangLink ariaLabel={other === 'en' ? 'English' : 'Español'} className="font-label-sm text-label-sm text-on-surface-variant hover:text-primary border-l border-outline-variant pl-4 text-center focus:outline-2 focus:outline-primary focus:outline-offset-2" to={other}>
{" "}
{t("ES / EN")}
{" "}
</LangLink>
</div>
</div>
</header>

<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-8">
<section className="border-b border-outline-variant pb-6 mb-6">
<div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
<div>
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest mb-1">
{t("Catálogo B2B · Nicaragua")}
</p>
<h1 className="font-headline-lg text-headline-lg text-on-surface">
{t("Catálogo y Búsqueda")}
</h1>
</div>
{/* id «buscar»: searchHref(lang) llega aquí y enfoca el buscador. */}
<form action={href(lang, 'catalog')} className="w-full lg:w-[460px]" id={SEARCH_ANCHOR} method="get" onSubmit={(e) => e.preventDefault()} role="search">
<label className="sr-only" htmlFor="d-catalogSearch">
{t("Buscar por marca, SKU, nombre o medida")}
</label>
<div className="relative flex items-center">
<span className="material-symbols-outlined text-on-surface-variant absolute left-3.5 text-[20px]" aria-hidden="true">
{"search"}
</span>
<input className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg pl-10 pr-20 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0 focus:outline-none" id="d-catalogSearch" name="q" onChange={(e) => setSearch(e.target.value)} placeholder={t("Buscar por marca, SKU, nombre o medida (ej. 6x52, 6 × 52, Connecticut)...")} ref={searchRef} type="text" value={query.q} />
<button className={`${query.q ? '' : 'hidden '}absolute right-3 font-label-sm text-label-sm text-primary hover:underline`} id="d-clearSearchBtn" onClick={() => { update({ ...query, q: '', page: 1 }); searchRef.current?.focus(); }} type="button">
{t("Limpiar")}
</button>
</div>
</form>
</div>
<div className="flex flex-wrap items-center gap-2 mt-6 pt-4 border-t border-outline-variant">
{tabs.map(([cat, label]) => (
<button aria-pressed={query.cat === cat} className={query.cat === cat ? TAB_ON : TAB_OFF} data-category-tab={cat || 'todos'} key={cat || 'todos'} onClick={() => update(setCategory(query, cat))} type="button">
{label}
</button>
))}
</div>
</section>

<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
<aside aria-label={t("Filtros")} className="lg:col-span-3 bg-surface-container-low border border-outline-variant rounded-lg p-5">
<div className="flex items-center justify-between pb-3 mb-4 border-b-2 border-secondary">
<h2 className="font-title-md text-title-md text-on-surface">
{t("Filtros")}
</h2>
<button className="font-label-sm text-label-sm text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" id="d-clearAllFilters" onClick={() => update(clearFilters(query))} type="button">
{" "}
{t("Limpiar filtros")}
{" "}
</button>
</div>
<div className={`${chips.length ? 'flex' : 'hidden'} flex-wrap gap-1.5 mb-5 pb-4 border-b border-outline-variant`} id="d-activeFiltersContainer">
{chips.map((f) => (
<button aria-label={t("Quitar filtro {f}", { f: `${f.group}: ${f.label}` })} className="inline-flex items-center gap-1 bg-primary text-on-primary px-2.5 py-1 rounded font-label-sm text-label-sm" key={`${f.kind}:${f.value}`} onClick={() => update(removeFilter(query, f))} type="button">
<span>{f.label}</span>
<span className="material-symbols-outlined text-[14px]" aria-hidden="true">{"close"}</span>
</button>
))}
</div>
<div className="space-y-5">
<div className="border-b border-outline-variant pb-4">
<h3 className="font-label-sm text-label-sm text-on-surface uppercase mb-2.5">
{t("Categoría")}
</h3>
<div className="space-y-2">
<label className="flex items-center gap-2.5 cursor-pointer">
<input checked={query.cat === 'mazos'} className={CHECKBOX} name="filter-category" onChange={() => update(toggleCategory(query, 'mazos'))} type="checkbox" value="mazos" />
<span className="font-body-md text-body-md text-on-surface">
{t("Mazos ({n})", { n: r.tabs.mazos })}
</span>
</label>
<label className="flex items-center gap-2.5 cursor-pointer">
<input checked={query.cat === 'premium'} className={CHECKBOX} name="filter-category" onChange={() => update(toggleCategory(query, 'premium'))} type="checkbox" value="premium" />
<span className="font-body-md text-body-md text-on-surface">
{t("Puros premium ({n})", { n: r.tabs.premium })}
</span>
</label>
</div>
</div>
<FacetGroup facet="brand" grid={false} labelOf={(v) => BRAND_OPTIONS.find((b) => b.value === v)?.label ?? v} more={[]} onToggle={toggle} primary={BRAND_OPTIONS.map((b) => b.value)} selected={query.brand} title={t("Marca")} />
<FacetGroup facet="vitola" grid more={options.vitola.more} onToggle={toggle} primary={options.vitola.primary} selected={query.vitola} title={t("Vitola")} />
<FacetGroup facet="size" grid={false} more={options.size.more} numeric onToggle={toggle} primary={options.size.primary} selected={query.size} title={t("Medida")} />
<FacetGroup facet="wrapper" grid={false} more={options.wrapper.more} onToggle={toggle} primary={options.wrapper.primary} selected={query.wrapper} title={t("Capa")} />
<FacetGroup facet="format" grid={false} last more={options.format.more} onToggle={toggle} primary={options.format.primary} selected={query.format} title={t("Formato")} />
</div>
</aside>

<section aria-label={t("Productos del catálogo")} className="lg:col-span-9" id="d-results">
<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-6 border-b border-outline-variant">
<p aria-live="polite" className="font-body-md text-body-md text-on-surface-variant">
{" "}
{t("Mostrando")}
{" "}
<span className="font-semibold text-on-surface tabular-nums" id="d-visibleCount">
{r.total}
</span>
{" "}
{r.total === 1 ? t("referencia de catálogo") : t("referencias de catálogo")}
{" "}
</p>
<div className="flex flex-wrap items-center gap-4">
<div className="flex items-center gap-2">
<label className="font-label-sm text-label-sm text-on-surface-variant uppercase" htmlFor="d-sortSelect">
{t("Ordenar:")}
</label>
<select className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-1.5 font-body-md text-body-md text-on-surface focus:border-primary focus:ring-0 focus:outline-none" id="d-sortSelect" onChange={(e) => update({ ...query, sort: e.target.value as SortKey, page: 1 })} value={query.sort}>
{sortOptions.map((o) => (
<option key={o.value} value={o.value}>
{t(o.label)}
</option>
))}
</select>
</div>
<div className="inline-flex border border-outline-variant rounded-lg overflow-hidden bg-surface-container-lowest">
<button aria-pressed={query.view === 'cards'} className={query.view === 'cards' ? VIEW_ON : VIEW_OFF} id="d-viewCardsBtn" onClick={() => update({ ...query, view: 'cards' })} type="button">
<span className="material-symbols-outlined text-[16px]" aria-hidden="true">
{"grid_view"}
</span>
<span>
{t("Tarjetas")}
</span>
</button>
<button aria-pressed={query.view === 'list'} className={query.view === 'list' ? VIEW_ON : VIEW_OFF} id="d-viewListBtn" onClick={() => update({ ...query, view: 'list' })} type="button">
<span className="material-symbols-outlined text-[16px]" aria-hidden="true">
{"view_list"}
</span>
<span>
{t("Lista compacta")}
</span>
</button>
</div>
</div>
</div>

{r.total > 0 && query.view === 'cards' && (
<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6" id="d-productGrid">
{r.pageItems.map((p) => (
<ProductCard key={p.sku} p={p} />
))}
</div>
)}

{r.total > 0 && query.view === 'list' && (
<div className="overflow-x-auto border border-outline-variant rounded-lg bg-surface-container-lowest" id="d-productListContainer">
<table className="w-full text-left border-collapse">
<thead>
<tr className="border-b-2 border-secondary bg-surface-container-low">
<th className="py-3 px-4 font-label-sm text-label-sm text-on-surface uppercase">
{t("SKU")}
</th>
<th className="py-3 px-4 font-label-sm text-label-sm text-on-surface uppercase">
{t("Producto")}
</th>
<th className="py-3 px-4 font-label-sm text-label-sm text-on-surface uppercase">
{t("Vitola / Medida")}
</th>
<th className="py-3 px-4 font-label-sm text-label-sm text-on-surface uppercase">
{t("Capa")}
</th>
<th className="py-3 px-4 font-label-sm text-label-sm text-on-surface uppercase text-right">
{t("Precio")}
</th>
<th className="py-3 px-4 font-label-sm text-label-sm text-on-surface uppercase text-right">
{t("Acción")}
</th>
</tr>
</thead>
<tbody className="divide-y divide-outline-variant" id="d-productListBody">
{r.pageItems.map((p) => (
<ProductRow key={p.sku} p={p} />
))}
</tbody>
</table>
</div>
)}

{r.total === 0 && (
<div className="border border-outline-variant rounded-lg bg-surface-container-low p-12 text-center" id="d-emptyState">
<p className="font-headline-sm text-headline-sm text-on-surface mb-2">
{t("Sin resultados para esta selección")}
</p>
<p className="font-body-md text-body-md text-on-surface-variant mb-4">
{t("Ajusta los filtros o prueba con otro término de búsqueda (ej. 6x52, Connecticut, CIG-067).")}
</p>
<button className="bg-primary text-on-primary font-label-lg text-label-lg px-4 py-2 rounded-lg" id="d-resetEmptyBtn" onClick={() => update(clearFilters(query))} type="button">
{t("Limpiar filtros")}
</button>
</div>
)}

{r.pages > 1 && (
<nav aria-label={t("Páginas de resultados")} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 mt-6 border-t border-outline-variant">
<p className="font-body-md text-body-md text-on-surface-variant tabular-nums">
{t("Página {page} de {pages}", { page: r.page, pages: r.pages })}
</p>
<div className="flex flex-wrap items-center gap-2">
<button className={`${TAB_OFF} disabled:opacity-40 disabled:pointer-events-none`} disabled={r.page <= 1} onClick={() => goPage(r.page - 1)} type="button">
{t("Anterior")}
</button>
{pageList(r.page, r.pages).map((n, i) =>
  n === null ? (
<span aria-hidden="true" className="font-label-lg text-label-lg text-on-surface-variant px-1" key={`gap${i}`}>
{"…"}
</span>
  ) : (
<button aria-current={n === r.page ? 'page' : undefined} aria-label={t("Página {n}", { n })} className={`${n === r.page ? TAB_ON : TAB_OFF} tabular-nums`} key={n} onClick={() => goPage(n)} type="button">
{n}
</button>
  ),
)}
<button className={`${TAB_OFF} disabled:opacity-40 disabled:pointer-events-none`} disabled={r.page >= r.pages} onClick={() => goPage(r.page + 1)} type="button">
{t("Siguiente")}
</button>
</div>
</nav>
)}
</section>
</div>
</main>

<footer className="tema-marino bg-surface-container-low border-t border-outline-variant mt-12">
<div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
<div>
<p className="font-headline-sm text-headline-sm text-primary">
{t("Tobacco National Company")}
</p>
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{`© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • `}
{t("Phone & Email Support")}
</p>
</div>
<div className="flex flex-wrap gap-x-6 gap-y-2">
<a aria-current="page" className="font-label-sm text-label-sm text-primary hover:underline" href={href(lang, 'catalog')}>
{t("Catálogo")}
</a>
<Link className={FOOTER_LINK} href={href(lang, 'brands')}>
{t("Marcas")}
</Link>
<Link className={FOOTER_LINK} href={href(lang, 'wholesale')}>
{t("Mayoreo")}
</Link>
<Link className={FOOTER_LINK} href={href(lang, 'company')}>
{t("Empresa")}
</Link>
<Link className={FOOTER_LINK} href={contactHref(lang)}>
{t("Contacto")}
</Link>
<Link className={FOOTER_LINK} href={href(lang, 'privacy')}>
{t("Privacy Policy")}
</Link>
<Link className={FOOTER_LINK} href={href(lang, 'terms')}>
{t("Terms of Service")}
</Link>
<Link className={FOOTER_LINK} href={href(lang, 'cookies')}>
{t("Política de cookies")}
</Link>
<a className={FOOTER_LINK} href={SITE.teamAppUrl} rel="nofollow">
{t("Acceso del equipo")}
</a>
</div>
</div>
</footer>
</div>
  );
}

/** Páginas a mostrar: todas si son pocas; si no, la primera, la última y las vecinas (null = «…»). */
function pageList(page: number, pages: number): (number | null)[] {
  if (pages <= 9) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const out: (number | null)[] = [];
  let prev = 0;
  for (const n of [...keep].sort((a, b) => a - b)) {
    if (n - prev > 1) out.push(null);
    out.push(n);
    prev = n;
  }
  return out;
}

/** Un grupo de filtros del panel: las opciones del diseño y, tras «Ver más», el resto de los datos. */
function FacetGroup({
  facet, title, primary, more, selected, onToggle, grid, numeric, last, labelOf,
}: {
  facet: FacetKey; title: string; primary: string[]; more: string[]; selected: string[]; onToggle: (k: FacetKey, v: string) => void;
  grid: boolean; numeric?: boolean; last?: boolean; labelOf?: (v: string) => string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => more.some((v) => selected.includes(v)));
  const values = open ? [...primary, ...more] : primary;
  const listId = `d-filter-${facet}`;
  return (
<div className={last ? undefined : 'border-b border-outline-variant pb-4'}>
{more.length > 0 ? (
// «Ver más» en la línea del título (como «Filtros · Limpiar filtros»): el panel conserva su alto.
<div className="flex items-center justify-between gap-2 mb-2.5">
<h3 className="font-label-sm text-label-sm text-on-surface uppercase">
{title}
</h3>
<button aria-controls={listId} aria-expanded={open} className={MORE_TOGGLE} onClick={() => setOpen((o) => !o)} type="button">
{open ? t("Ver menos") : t("Ver más ({n})", { n: more.length })}
</button>
</div>
) : (
<h3 className="font-label-sm text-label-sm text-on-surface uppercase mb-2.5">
{title}
</h3>
)}
<div className={grid ? 'grid grid-cols-2 gap-2' : 'space-y-2'} id={listId}>
{values.map((v) => (
<label className={grid ? 'flex items-center gap-2 cursor-pointer' : 'flex items-center gap-2.5 cursor-pointer'} key={v}>
<input checked={selected.includes(v)} className={CHECKBOX} name={`filter-${facet}`} onChange={() => onToggle(facet, v)} type="checkbox" value={v} />
<span className={`font-body-md text-body-md text-on-surface${numeric ? ' tabular-nums' : ''}`}>
{labelOf ? labelOf(v) : t(v)}
</span>
</label>
))}
</div>
</div>
  );
}

/** Tarjeta del diseño: con foto (como CIG-053) o tipográfica si no hay foto (como CIG-054 en los mazos y
 *  CIG-071 en los puros premium), con los datos reales de la referencia. */
function ProductCard({ p }: { p: Product }) {
  const { t, lang } = useI18n();
  return (
<article className="product-card bg-surface-container-low border border-outline-variant rounded-lg flex flex-col justify-between overflow-hidden" data-sku={p.sku}>
<Link href={href(lang, 'product', p.sku)} prefetch={false}>
{p.image ? (
<div className="aspect-[3/2] bg-surface-container-lowest border-b border-outline-variant overflow-hidden">
<img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p)}`} src={p.image} />
</div>
) : p.category === 'premium' ? (
<div className="aspect-[3/2] bg-surface-container border-b border-outline-variant flex flex-col items-center justify-center p-6 text-center">
<span className="font-display-lg text-display-lg text-primary tracking-tight">
{p.typo.big}
</span>
<span className="font-label-sm text-label-sm text-secondary uppercase mt-2 tracking-widest">
{t(p.typo.small)}
</span>
</div>
) : (
<div className="aspect-[3/2] bg-surface-container border-b border-outline-variant flex flex-col items-center justify-center p-6 text-center">
<span className="font-headline-lg text-headline-lg text-primary tabular-nums">
{p.typo.big}
</span>
<span className="font-label-sm text-label-sm text-secondary uppercase mt-1 tracking-widest">
{t(p.typo.small)}
</span>
</div>
)}
<div className="p-4">
<div className="flex items-center justify-between gap-2 mb-1">
<span className="font-label-sm text-label-sm text-secondary uppercase tabular-nums">
{p.sku}
</span>
<span className="font-label-sm text-label-sm text-on-surface-variant">
{t(p.badge)}
</span>
</div>
<h3 className="font-headline-sm text-headline-sm text-on-surface mb-1">
{p.name}
</h3>
<p className="font-body-md text-body-md text-on-surface-variant">
{subtitleOf(p, lang)}
</p>
</div>
</Link>
<div className="px-4 pb-4 pt-3 border-t border-outline-variant flex items-center justify-between">
<span className="font-title-md text-title-md text-on-surface tabular-nums">
{formatUSD(p.priceCents)}
</span>
{p.available ? (
<AddToCartButton addedLabel={t("Añadido")} ariaLabel={t("Añadir {sku} a la cesta", { sku: p.sku })} className="add-to-cart bg-primary-container hover:bg-primary-hover text-on-primary font-label-lg text-label-lg px-3.5 py-2 rounded-lg transition-colors duration-150" sku={p.sku}>
{" "}
{t("Añadir")}
{" "}
</AddToCartButton>
) : (
<span className="font-label-sm text-label-sm text-on-surface-variant">
{t("No disponible")}
</span>
)}
</div>
</article>
  );
}

/** Fila de la lista compacta del diseño (la tabla que dibujaba el script del export). */
function ProductRow({ p }: { p: Product }) {
  const { t, lang } = useI18n();
  const brands = brandNames(p);
  const vitola = [p.vitola ? t(p.vitola) : null, p.measure].filter(Boolean).join(' · ');
  return (
<tr className="hover:bg-surface-container-low transition-colors duration-150" data-sku={p.sku}>
<td className="py-3 px-4 font-label-sm text-label-sm text-secondary uppercase tabular-nums">{p.sku}</td>
<td className="py-3 px-4 font-body-md text-body-md font-semibold text-on-surface">
<Link href={href(lang, 'product', p.sku)} prefetch={false}>{p.name}</Link>
<div className="font-body-md text-body-md font-normal text-on-surface-variant">{brands.length ? brands.join(' · ') : presentationOf(p, lang)}</div>
</td>
<td className="py-3 px-4 font-body-md text-body-md text-on-surface tabular-nums">{vitola || '—'}</td>
<td className="py-3 px-4 font-body-md text-body-md text-on-surface-variant">{p.wrapper ? t(p.wrapper) : '—'}</td>
<td className="py-3 px-4 font-title-md text-title-md text-on-surface text-right tabular-nums">{formatUSD(p.priceCents)}</td>
<td className="py-3 px-4 text-right">
{p.available ? (
<AddToCartButton addedLabel={t("Añadido")} ariaLabel={t("Añadir {sku} a la cesta", { sku: p.sku })} className="list-add-btn bg-primary-container hover:bg-primary-hover text-on-primary font-label-sm text-label-sm px-3 py-1.5 rounded-lg" sku={p.sku}>
{t("Añadir")}
</AddToCartButton>
) : (
<span className="font-label-sm text-label-sm text-on-surface-variant">{t("No disponible")}</span>
)}
</td>
</tr>
  );
}
