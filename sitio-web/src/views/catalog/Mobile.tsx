'use client';
// Catálogo — móvil. Parte de design-reference/export/03._cat_logo_y_b_squeda_m_vil/code.html (mismo DOM y
// clases) con las 64 referencias reales y su comportamiento: menú lateral, búsqueda, pestañas 64/58/6,
// orden, panel de filtros (hoja inferior) con los filtros activos reales, «Ver más» y cesta.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useCart, useI18n } from '@/components/providers';
import { AddToCartButton, CartCount, LangLink } from '@/components/shared';
import { type CatalogQuery, type FacetKey, type SortKey, clearFilters, toggleFacet } from '@/lib/catalog';
import type { Lang } from '@/lib/i18n';
import { contactHref, href } from '@/lib/paths';
import { formatUSD, imageAltOf, imageFitOf, type Product, subtitleOf } from '@/lib/products';
import {
  activeFilters, BRAND_OPTIONS, EXTRA_SORT, removeFilter, scrollToResults, setCategory, SORT_OPTIONS, toggleCategory, useCatalog,
  useFocusOnSearchAnchor,
} from './state';

export const bodyClass = "bg-surface text-on-surface font-body-md text-body-md antialiased selection:bg-primary-container selection:text-on-primary";

const PILL_ON = "category-pill shrink-0 px-3 py-1.5 rounded bg-primary-container text-on-primary font-label-lg text-label-lg border border-primary-container transition-colors duration-150";
const PILL_OFF = "category-pill shrink-0 px-3 py-1.5 rounded bg-surface-container-low text-on-surface font-label-lg text-label-lg border border-outline-variant hover:border-primary transition-colors duration-150";
const CHIP = "shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-container-low border border-outline-variant font-label-sm text-[11px] text-on-surface";
const CHIP_ON = "shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-primary-container text-on-primary border border-primary-container font-label-sm text-[11px]";
const DRAWER_LINK = "flex items-center gap-3 py-2.5 px-2 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const SECONDARY_BTN = "flex items-center justify-center gap-1.5 px-3 py-2 bg-surface-container-low border border-outline-variant rounded-lg font-label-lg text-label-lg text-on-surface hover:border-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
/** Alto de la cabecera fija (h-14) más un respiro. */
const HEADER_OFFSET = 64;

export default function CatalogMobile() {
  const { t, lang } = useI18n();
  const { cart } = useCart();
  const { query, update, result: r, options } = useCatalog('mobile');
  const [menuOpen, setMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const openMenuRef = useRef<HTMLButtonElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
  useFocusOnSearchAnchor(searchRef);
  const other: Lang = lang === 'es' ? 'en' : 'es';
  const chips = activeFilters(query, t);
  // «Ver más»: el móvil dibuja 4 tarjetas y cada pulsación añade las 4 siguientes (page en la URL).
  const shown = r.results.slice(0, r.page * r.pageSize);
  const sortOptions: { value: string; label: string }[] = [...SORT_OPTIONS.mobile];
  if (!sortOptions.some((o) => o.value === query.sort)) sortOptions.push({ value: query.sort, label: EXTRA_SORT[query.sort] ?? query.sort });
  const tabs: [CatalogQuery['cat'], string][] = [
    ['', t("Todos ({n})", { n: r.tabs.all })],
    ['mazos', t("Mazos ({n})", { n: r.tabs.mazos })],
    ['premium', t("Puros premium ({n})", { n: r.tabs.premium })],
  ];
  const toggle = (k: FacetKey, v: string) => update(toggleFacet(query, k, v));

  // Escape cierra el menú lateral y el panel de filtros.
  useEffect(() => {
    if (!menuOpen && !filtersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (menuOpen) {
        setMenuOpen(false);
        openMenuRef.current?.focus();
      } else setFiltersOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, filtersOpen]);

  useEffect(() => {
    if (menuOpen) closeMenuRef.current?.focus();
  }, [menuOpen]);

  const closeMenu = () => {
    setMenuOpen(false);
    openMenuRef.current?.focus();
  };
  const showResults = () => {
    setFiltersOpen(false);
    scrollToResults('m-catalogo', HEADER_OFFSET);
  };

  return (
<div className={bodyClass}>
<div className="mx-auto max-w-[390px] min-h-screen bg-surface flex flex-col relative border-x border-outline-variant">
<header className="tema-marino sticky top-0 z-30 bg-surface w-full border-b border-outline-variant">
<div className="flex justify-between items-center w-full px-4 h-14">
<div className="flex items-center gap-2.5 min-w-0">
<button aria-controls="m-side-drawer" aria-expanded={menuOpen} aria-label={t("Abrir menú")} className="p-1.5 -ml-1.5 text-on-surface hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" id="m-menu-open-btn" onClick={() => setMenuOpen(true)} ref={openMenuRef} type="button">
<span className="material-symbols-outlined text-[22px]" aria-hidden="true">
{"menu"}
</span>
</button>
<Link className="font-headline-sm text-headline-sm text-primary font-bold tracking-tight truncate" href={href(lang, 'home')}>
{t("Tobacco National Company")}
</Link>
</div>
<div className="flex items-center gap-1 shrink-0">
<button
  aria-label={t("Buscar")}
  className="p-2 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150"
  id="m-header-search-btn"
  onClick={() => {
    searchRef.current?.focus({ preventScroll: true });
    searchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }}
  type="button"
>
<span className="material-symbols-outlined text-[22px]" aria-hidden="true">
{"search"}
</span>
</button>
<Link aria-label={t("Carrito ({n})", { n: cart.units })} className="relative p-2 -mr-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
<span className="material-symbols-outlined text-[22px]" aria-hidden="true">
{"shopping_cart"}
</span>
{/* Sin unidades no hay marca; con unidades, su número (el punto del diseño convertido en contador). */}
<CartCount className="absolute top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary-container text-on-primary text-[10px] leading-4 font-semibold text-center tabular-nums" empty={null} />
</Link>
</div>
</div>
</header>

<main className="flex-1 px-4 pt-4 pb-36 space-y-4">
<div className="border-b-2 border-secondary pb-2.5">
<p className="font-label-sm text-label-sm uppercase text-secondary tracking-wider">
{t("Catálogo Mayorista B2B")}
</p>
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mt-0.5">
{t("Catálogo y Búsqueda")}
</h1>
</div>
<div aria-label={t("Categorías")} className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5" role="tablist">
{tabs.map(([cat, label]) => (
<button aria-controls="m-catalogo" aria-selected={query.cat === cat} className={query.cat === cat ? PILL_ON : PILL_OFF} key={cat || 'todos'} onClick={() => update(setCategory(query, cat))} role="tab" type="button">
{label}
</button>
))}
</div>
<div className="space-y-2.5">
<form
  action={href(lang, 'catalog')}
  className="relative"
  method="get"
  onSubmit={(e) => {
    e.preventDefault();
    searchRef.current?.blur();
    scrollToResults('m-catalogo', HEADER_OFFSET);
  }}
  role="search"
>
<span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
{"search"}
</span>
<input aria-label={t("Buscar por SKU, vitola o marca...")} className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg pl-9 pr-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150" id="m-catalog-search" name="q" onChange={(e) => update({ ...query, q: e.target.value, page: 1 }, { debounce: true })} placeholder={t("Buscar por SKU, vitola o marca...")} ref={searchRef} type="search" value={query.q} />
</form>
<div className="grid grid-cols-2 gap-2">
<button aria-controls="m-filter-sheet" aria-expanded={filtersOpen} className={SECONDARY_BTN} id="m-open-filters-btn" onClick={() => setFiltersOpen((o) => !o)} type="button">
<span className="material-symbols-outlined text-[18px]" aria-hidden="true">
{"tune"}
</span>
<span>
{t("Filtros")}
</span>
{/* Número de filtros activos; sin filtros la ficha queda invisible para no mover el botón. */}
<span aria-hidden={chips.length === 0} className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-primary-container text-on-primary rounded${chips.length ? '' : ' invisible'}`} data-testid="m-filter-count">
{chips.length}
</span>
</button>
<div className="relative">
<select aria-label={t("Ordenar por")} className="w-full appearance-none bg-surface-container-low border border-outline-variant rounded-lg pl-3 pr-8 py-2 font-label-lg text-label-lg text-on-surface focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150" id="m-sortSelect" onChange={(e) => update({ ...query, sort: e.target.value as SortKey, page: 1 })} value={query.sort}>
{sortOptions.map((o) => (
<option key={o.value} value={o.value}>
{t(o.label)}
</option>
))}
</select>
<span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
{"expand_more"}
</span>
</div>
</div>
</div>

{r.total > 0 ? (
<section aria-label={t("Productos del catálogo")} className="grid grid-cols-2 gap-3 pt-1" id="m-catalogo">
{shown.map((p) => (
<ProductCard key={p.sku} p={p} />
))}
</section>
) : (
<div className="border border-outline-variant rounded-lg bg-surface-container-low p-12 text-center" id="m-catalogo">
<p className="font-headline-sm text-headline-sm text-on-surface mb-2">
{t("Sin resultados para esta selección")}
</p>
<p className="font-body-md text-body-md text-on-surface-variant mb-4">
{t("Ajusta los filtros o prueba con otro término de búsqueda (ej. 6x52, Connecticut, CIG-067).")}
</p>
<button className="bg-primary text-on-primary font-label-lg text-label-lg px-4 py-2 rounded-lg" id="m-resetEmptyBtn" onClick={() => update(clearFilters(query))} type="button">
{t("Limpiar filtros")}
</button>
</div>
)}

{shown.length < r.total && (
<div className="space-y-2.5 pt-1">
<p aria-live="polite" className="font-body-md text-[12px] leading-[16px] text-on-surface-variant text-center tabular-nums">
{t("Mostrando {shown} de {total} referencias", { shown: shown.length, total: r.total })}
</p>
<button className={`w-full ${SECONDARY_BTN}`} id="m-more-results" onClick={() => update({ ...query, page: r.page + 1 })} type="button">
<span className="material-symbols-outlined text-[18px]" aria-hidden="true">
{"expand_more"}
</span>
<span>
{t("Ver más")}
</span>
</button>
</div>
)}
</main>

{/* Hoja inferior del diseño: siempre muestra los filtros activos reales y «Ver resultados (N)»; el botón
    «Filtros» la despliega con las opciones de cada filtro. */}
<div aria-label={t("Filtros")} className="sticky bottom-0 z-20 bg-surface-container-lowest border-t-2 border-secondary px-4 pt-2.5 pb-4" id="m-filter-sheet" role="region">
<div aria-hidden="true" className="w-8 h-1 bg-outline-variant rounded-full mx-auto mb-2.5">
</div>
{filtersOpen && (
<div className="max-h-[55vh] overflow-y-auto no-scrollbar space-y-4 pb-4 mb-3 border-b border-outline-variant" id="m-filter-panel">
<div>
<h2 className="font-label-sm text-label-sm uppercase text-on-surface mb-2">
{t("Categoría")}
</h2>
<div className="flex flex-wrap gap-1.5">
<button aria-pressed={query.cat === 'mazos'} className={query.cat === 'mazos' ? CHIP_ON : CHIP} onClick={() => update(toggleCategory(query, 'mazos'))} type="button">
{t("Mazos ({n})", { n: r.tabs.mazos })}
</button>
<button aria-pressed={query.cat === 'premium'} className={query.cat === 'premium' ? CHIP_ON : CHIP} onClick={() => update(toggleCategory(query, 'premium'))} type="button">
{t("Puros premium ({n})", { n: r.tabs.premium })}
</button>
</div>
</div>
<ChipGroup facet="brand" labelOf={(v) => BRAND_OPTIONS.find((b) => b.value === v)?.label ?? v} more={[]} onToggle={toggle} primary={BRAND_OPTIONS.map((b) => b.value)} selected={query.brand} title={t("Marca")} />
<ChipGroup facet="vitola" more={options.vitola.more} onToggle={toggle} primary={options.vitola.primary} selected={query.vitola} title={t("Vitola")} />
<ChipGroup facet="size" more={options.size.more} onToggle={toggle} primary={options.size.primary} selected={query.size} title={t("Medida")} />
<ChipGroup facet="wrapper" more={options.wrapper.more} onToggle={toggle} primary={options.wrapper.primary} selected={query.wrapper} title={t("Capa")} />
<ChipGroup facet="format" more={options.format.more} onToggle={toggle} primary={options.format.primary} selected={query.format} title={t("Formato")} />
</div>
)}
<div className="flex items-center justify-between mb-2.5">
<span className="font-label-sm text-label-sm uppercase text-on-surface">
{t("Filtros activos")}
</span>
<button className="font-label-sm text-label-sm text-primary underline underline-offset-2" id="m-clear-filters" onClick={() => update(clearFilters(query))} type="button">
{t("Limpiar")}
</button>
</div>
<div className="flex items-center gap-1.5 mb-3 overflow-x-auto no-scrollbar" data-testid="m-active-filters">
{chips.length > 0 ? (
  chips.map((f) => (
<button aria-label={t("Quitar filtro {f}", { f: `${f.group}: ${f.label}` })} className={CHIP} key={`${f.kind}:${f.value}`} onClick={() => update(removeFilter(query, f))} type="button">
{" "}
{`${f.group}: ${f.label}`}
{" "}
<span className="material-symbols-outlined text-[13px] text-on-surface-variant" aria-hidden="true">
{"close"}
</span>
</button>
  ))
) : (
<span className="shrink-0 inline-flex items-center gap-1 px-2 py-1 border border-transparent font-label-sm text-[11px] text-on-surface-variant">
{t("Ninguno")}
</span>
)}
</div>
<button className="w-full py-3 px-5 rounded-lg bg-primary-container text-on-primary font-label-lg text-label-lg hover:bg-primary-hover focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" id="m-show-results" onClick={showResults} type="button">
{" "}
{t("Ver resultados ({n})", { n: r.total })}
{" "}
</button>
</div>

<div aria-hidden="true" className={`fixed inset-0 z-40 bg-tertiary/40${menuOpen ? '' : ' hidden'}`} id="m-side-drawer-backdrop" onClick={closeMenu}>
</div>
<aside aria-label={t("Navegación principal")} className={`fixed top-0 left-0 z-50 h-full w-72 bg-surface border-r border-outline-variant p-6 flex flex-col justify-between${menuOpen ? '' : ' -translate-x-full'} transition-transform duration-200`} id="m-side-drawer" inert={!menuOpen}>
<div>
<div className="flex items-start justify-between border-b border-outline-variant pb-4 mb-5">
<div>
<p className="font-headline-sm text-headline-sm text-primary font-bold">
{t("Tobacco National Company")}
</p>
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{t("B2B Wholesale Catalog")}
</p>
</div>
<button aria-label={t("Cerrar menú")} className="p-1 text-on-surface-variant hover:text-primary" id="m-menu-close-btn" onClick={closeMenu} ref={closeMenuRef} type="button">
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"close"}
</span>
</button>
</div>
<nav className="space-y-1">
<a aria-current="page" className="flex items-center gap-3 py-2.5 px-2 text-primary font-bold hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'catalog')}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"inventory_2"}
</span>
<span className="font-label-lg text-label-lg">
{t("Catalog")}
</span>
</a>
<Link className={DRAWER_LINK} href={href(lang, 'brands')}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"workspace_premium"}
</span>
<span className="font-label-lg text-label-lg">
{t("Brands")}
</span>
</Link>
<Link className={DRAWER_LINK} href={href(lang, 'wholesale')}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"storefront"}
</span>
<span className="font-label-lg text-label-lg">
{t("Wholesale")}
</span>
</Link>
<Link className={DRAWER_LINK} href={href(lang, 'company')}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"business"}
</span>
<span className="font-label-lg text-label-lg">
{t("Company")}
</span>
</Link>
<Link className={DRAWER_LINK} href={contactHref(lang)} onClick={() => setMenuOpen(false)}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"mail"}
</span>
<span className="font-label-lg text-label-lg">
{t("Contact")}
</span>
</Link>
</nav>
<div className="mt-6 pt-5 border-t border-outline-variant">
<Link className="block w-full text-center py-2.5 px-4 rounded-lg bg-primary-container text-on-primary font-label-lg text-label-lg hover:bg-primary-hover transition-colors duration-150" href={href(lang, 'wholesale')}>
{" "}
{t("Wholesale Application")}
{" "}
</Link>
</div>
</div>
<div className="border-t border-outline-variant pt-4 space-y-2">
<Link className="flex items-center gap-3 py-1.5 text-on-surface-variant hover:text-primary" href={href(lang, 'account')}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"person"}
</span>
<span className="font-label-lg text-label-lg">
{t("Account")}
</span>
</Link>
<LangLink ariaLabel={other === 'en' ? 'English' : 'Español'} className="flex items-center gap-3 py-1.5 text-on-surface-variant hover:text-primary" to={other}>
<span className="material-symbols-outlined text-[20px]" aria-hidden="true">
{"language"}
</span>
<span className="font-label-lg text-label-lg">
{t("ES / EN")}
</span>
</LangLink>
</div>
</aside>
</div>
</div>
  );
}

/** Un filtro dentro de la hoja: las opciones del diseño como fichas y, tras «Ver más», el resto. */
function ChipGroup({
  facet, title, primary, more, selected, onToggle, labelOf,
}: { facet: FacetKey; title: string; primary: string[]; more: string[]; selected: string[]; onToggle: (k: FacetKey, v: string) => void; labelOf?: (v: string) => string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => more.some((v) => selected.includes(v)));
  const values = open ? [...primary, ...more] : primary;
  const listId = `m-filter-${facet}`;
  return (
<div>
<h2 className="font-label-sm text-label-sm uppercase text-on-surface mb-2">
{title}
</h2>
<div className="flex flex-wrap gap-1.5" id={listId}>
{values.map((v) => (
<button aria-pressed={selected.includes(v)} className={selected.includes(v) ? CHIP_ON : CHIP} key={v} onClick={() => onToggle(facet, v)} type="button">
{labelOf ? labelOf(v) : t(v)}
</button>
))}
</div>
{more.length > 0 && (
<button aria-controls={listId} aria-expanded={open} className="font-label-sm text-label-sm text-primary underline underline-offset-2 mt-2" onClick={() => setOpen((o) => !o)} type="button">
{open ? t("Ver menos") : t("Ver más ({n})", { n: more.length })}
</button>
)}
</div>
  );
}

/** Tarjeta móvil del diseño: con foto (como CIG-067) o tipográfica si no hay foto (como CIG-071), con los
 *  datos reales de la referencia. */
function ProductCard({ p }: { p: Product }) {
  const { t, lang } = useI18n();
  const url = href(lang, 'product', p.sku);
  return (
<article className="bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden flex flex-col" data-sku={p.sku}>
{p.image ? (
<Link aria-hidden="true" className="aspect-[3/2] w-full bg-surface-container border-b border-outline-variant overflow-hidden" href={url} prefetch={false} tabIndex={-1}>
<img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p)}`} src={p.image} />
</Link>
) : (
<Link aria-hidden="true" className="aspect-[3/2] w-full bg-surface-container-lowest border-b border-outline-variant p-3 flex flex-col justify-between" href={url} prefetch={false} tabIndex={-1}>
<div className="flex items-center justify-between">
<span className="font-label-sm text-label-sm uppercase text-secondary tracking-wider">
{t(p.badge)}
</span>
<span className="w-4 h-px bg-secondary">
</span>
</div>
<div className="text-center my-auto">
<p className="font-headline-md text-headline-md text-primary tracking-tight">
{p.typo.big}
</p>
</div>
<p className="font-label-sm text-[10px] uppercase text-on-surface-variant text-center tracking-widest">
{t(p.typo.small)}
</p>
</Link>
)}
<div className="p-2.5 flex-1 flex flex-col justify-between space-y-2">
<div>
<span className="font-label-sm text-label-sm uppercase text-secondary tabular-nums">
{p.sku}
</span>
<h2 className="font-headline-sm text-[18px] leading-[22px] font-semibold text-on-surface mt-0.5">
<Link href={url} prefetch={false}>
{p.name}
</Link>
</h2>
<p className="font-body-md text-[12px] leading-[16px] text-on-surface-variant mt-0.5">
{subtitleOf(p, lang)}
</p>
</div>
<div className="pt-1.5 border-t border-outline-variant flex items-center justify-between">
<span className="font-title-md text-[16px] font-semibold text-on-surface tabular-nums">
{formatUSD(p.priceCents)}
</span>
{p.available ? (
<AddToCartButton addedLabel={<span className="material-symbols-outlined text-[16px]" aria-hidden="true">{"check"}</span>} ariaLabel={t("Agregar {sku}", { sku: p.sku })} className="p-1.5 rounded bg-primary-container text-on-primary hover:bg-primary-hover transition-colors duration-150" sku={p.sku}>
<span className="material-symbols-outlined text-[16px]" aria-hidden="true">
{"add_shopping_cart"}
</span>
</AddToCartButton>
) : (
<span className="font-label-sm text-[11px] text-on-surface-variant">
{t("No disponible")}
</span>
)}
</div>
</div>
</article>
  );
}
