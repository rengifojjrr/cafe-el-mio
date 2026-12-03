'use client';
// Estado del catálogo compartido por las dos maquetas (móvil y escritorio). La consulta (q, cat, brand,
// vitola, size, wrapper, format, sort, page, view) vive en la URL para que un enlace con filtros funcione,
// el acceso 21+ vuelva a ella y el cambio de idioma la conserve; además se guarda en un estado local para
// que la interfaz responda al instante mientras la URL se actualiza en segundo plano (router.replace).
// La búsqueda, los filtros, el orden y la paginación son los de src/lib/catalog.ts (no se reimplementan).
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useI18n } from '@/components/providers';
import { BRANDS } from '@/lib/brands';
import {
  type CatalogQuery, type CatalogResult, type Device, type FacetKey, facetOptions, queryString, runCatalog, toggleFacet,
} from '@/lib/catalog';
import type { T } from '@/lib/i18n';
import { CATEGORY_LABEL, type Category, type Product } from '@/lib/products';
import { href, SEARCH_ANCHOR } from '@/lib/paths';

type OptionFacet = Exclude<FacetKey, 'brand'>;

interface CatalogCtx {
  products: Product[];
  query: CatalogQuery;
  /** Aplica una consulta nueva. Con `debounce` (al escribir) la URL se actualiza tras una pausa breve. */
  update: (next: CatalogQuery, opts?: { debounce?: boolean }) => void;
  /** true mientras la URL nueva se está aplicando. */
  pending: boolean;
  /** Opciones de cada filtro: primero las del diseño y, tras «Ver más», el resto de los datos. */
  options: Record<OptionFacet, { primary: string[]; more: string[] }>;
}

const Ctx = createContext<CatalogCtx | null>(null);

export function CatalogProvider({ products, initialQuery, children }: { products: Product[]; initialQuery: CatalogQuery; children: React.ReactNode }) {
  const { lang } = useI18n();
  const router = useRouter();
  const [query, setQuery] = useState<CatalogQuery>(initialQuery);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const update = useCallback(
    (next: CatalogQuery, opts?: { debounce?: boolean }) => {
      setQuery(next);
      clearTimeout(timer.current);
      const go = () => startTransition(() => router.replace(`${href(lang, 'catalog')}${queryString(next)}`, { scroll: false }));
      if (opts?.debounce) timer.current = setTimeout(go, 350);
      else go();
    },
    [lang, router],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  const options = useMemo(
    () => ({
      vitola: facetOptions(products, 'vitola'),
      size: facetOptions(products, 'size'),
      wrapper: facetOptions(products, 'wrapper'),
      format: facetOptions(products, 'format'),
    }),
    [products],
  );

  const value = useMemo(() => ({ products, query, update, pending, options }), [products, query, update, pending, options]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** La consulta, los resultados de este dispositivo (8 tarjetas en escritorio, 4 en móvil) y las acciones. */
export function useCatalog(device: Device): CatalogCtx & { result: CatalogResult } {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCatalog fuera de <CatalogProvider>');
  const result = useMemo(() => runCatalog(c.products, c.query, device), [c.products, c.query, device]);
  return { ...c, result };
}

/** Las marcas del filtro «Marca» (claves de Product.brands): Hernandez Family Cigars y Moreno. */
export const BRAND_OPTIONS = BRANDS.filter((b) => b.kind === 'brand').map((b) => ({ value: b.key, label: b.name }));

export const FACET_TITLES: Record<FacetKey, string> = { brand: 'Marca', vitola: 'Vitola', size: 'Medida', wrapper: 'Capa', format: 'Formato' };
const FACET_ORDER: FacetKey[] = ['brand', 'vitola', 'size', 'wrapper', 'format'];

export interface ActiveFilter {
  kind: 'cat' | FacetKey;
  value: string;
  /** Texto del valor («Moreno», «Toro», «Mazos»…). */
  label: string;
  /** Texto del grupo («Marca», «Vitola»…). */
  group: string;
}

/** Los filtros activos reales (categoría y filtros), en el orden del panel. */
export function activeFilters(q: CatalogQuery, t: T): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  if (q.cat) out.push({ kind: 'cat', value: q.cat, label: t(CATEGORY_LABEL[q.cat]), group: t('Categoría') });
  for (const k of FACET_ORDER) {
    for (const v of q[k]) {
      const label = k === 'brand' ? (BRANDS.find((b) => b.key === v)?.name ?? v) : v;
      out.push({ kind: k, value: v, label, group: t(FACET_TITLES[k]) });
    }
  }
  return out;
}

export function removeFilter(q: CatalogQuery, f: ActiveFilter): CatalogQuery {
  if (f.kind === 'cat') return { ...q, cat: '', page: 1 };
  return toggleFacet(q, f.kind, f.value);
}

/** Alterna una categoría (pestañas y casillas «Categoría»: una a la vez; desmarcarla vuelve a «Todos»). */
export function toggleCategory(q: CatalogQuery, c: Category | ''): CatalogQuery {
  return { ...q, cat: q.cat === c ? '' : c, page: 1 };
}

export function setCategory(q: CatalogQuery, c: Category | ''): CatalogQuery {
  return { ...q, cat: c, page: 1 };
}

/** Opciones de orden de cada maqueta (las del diseño) con su SortKey. */
export const SORT_OPTIONS = {
  // El diseño de escritorio no trae «Destacados»: se añade como primera opción porque es el orden por
  // defecto verificado (CIG-053, CIG-054, CIG-067…).
  desktop: [
    { value: 'featured', label: 'Destacados' },
    { value: 'name', label: 'Nombre (A–Z)' },
    { value: 'price-asc', label: 'Precio (Menor a mayor)' },
    { value: 'price-desc', label: 'Precio (Mayor a menor)' },
  ],
  mobile: [
    { value: 'featured', label: 'Ordenar: Destacados' },
    { value: 'price-asc', label: 'Precio: Menor a mayor' },
    { value: 'price-desc', label: 'Precio: Mayor a menor' },
    { value: 'sku', label: 'SKU: A–Z' },
  ],
} as const;

/** Opción extra cuando un enlace trae un orden que la lista de esta maqueta no tiene. */
export const EXTRA_SORT: Record<string, string> = { name: 'Nombre (A–Z)', sku: 'SKU: A–Z' };

/**
 * Al llegar con #buscar (searchHref) se enfoca el buscador de la maqueta visible (las dos se dibujan en
 * la página; solo una tiene el id «buscar», así que el enfoque lo hace el navegador con este efecto).
 */
export function useFocusOnSearchAnchor(ref: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const focus = () => {
      if (window.location.hash !== `#${SEARCH_ANCHOR}`) return;
      const el = ref.current;
      if (!el || el.offsetParent === null) return;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'center' });
    };
    focus();
    window.addEventListener('hashchange', focus);
    return () => window.removeEventListener('hashchange', focus);
  }, [ref]);
}

/** Lleva la vista al inicio de los resultados (al cambiar de página), por debajo de la cabecera fija. */
export function scrollToResults(id: string, offset: number) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - offset;
  if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
}
