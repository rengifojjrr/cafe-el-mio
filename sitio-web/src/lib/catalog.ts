// Búsqueda, filtros, orden y paginación del catálogo (puro: lo usan el servidor y el navegador).
// Acepta «6x52», «6 × 52», «6 x 52», «6½x54», «6 1/2 x 54» y «Conneticut» como alias de «Connecticut»;
// no distingue mayúsculas ni acentos.
import { BRANDS } from './brands';
import type { Category, Product } from './products';

export type SortKey = 'featured' | 'name' | 'price-asc' | 'price-desc' | 'sku';
export type Device = 'desktop' | 'mobile';
export type FacetKey = 'brand' | 'vitola' | 'size' | 'wrapper' | 'format';

export interface CatalogQuery {
  q: string;
  cat: '' | Category;
  brand: string[];
  vitola: string[];
  size: string[];
  wrapper: string[];
  format: string[];
  sort: SortKey;
  page: number;
  view: 'cards' | 'list';
}

export const DEFAULT_QUERY: CatalogQuery = {
  q: '', cat: '', brand: [], vitola: [], size: [], wrapper: [], format: [], sort: 'featured', page: 1, view: 'cards',
};

/** Tarjetas por página: el escritorio dibuja 8 y el móvil 4 (la composición inicial del diseño). */
export const PAGE_SIZE: Record<Device, number> = { desktop: 8, mobile: 4 };

const SORTS: SortKey[] = ['featured', 'name', 'price-asc', 'price-desc', 'sku'];
const FACETS: FacetKey[] = ['brand', 'vitola', 'size', 'wrapper', 'format'];

type ParamsLike = URLSearchParams | Record<string, string | string[] | undefined>;

function getAll(p: ParamsLike, k: string): string[] {
  if (p instanceof URLSearchParams) return p.getAll(k);
  const v = p[k];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

/** Lee la consulta de la URL (valores desconocidos se ignoran). */
export function parseQuery(p: ParamsLike): CatalogQuery {
  const one = (k: string) => getAll(p, k)[0] ?? '';
  const cat = one('cat');
  const sort = one('sort') as SortKey;
  const page = Number.parseInt(one('page'), 10);
  const multi = (k: string) => [...new Set(getAll(p, k).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean))].slice(0, 20);
  return {
    q: one('q').slice(0, 80),
    cat: cat === 'mazos' || cat === 'premium' ? cat : '',
    brand: multi('brand'),
    vitola: multi('vitola'),
    size: multi('size'),
    wrapper: multi('wrapper'),
    format: multi('format'),
    sort: SORTS.includes(sort) ? sort : 'featured',
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 999) : 1,
    view: one('view') === 'list' ? 'list' : 'cards',
  };
}

/** La consulta como parámetros de URL (sin los valores por defecto). */
export function toSearchParams(q: CatalogQuery): URLSearchParams {
  const s = new URLSearchParams();
  if (q.q) s.set('q', q.q);
  if (q.cat) s.set('cat', q.cat);
  for (const k of FACETS) for (const v of q[k]) s.append(k, v);
  if (q.sort !== 'featured') s.set('sort', q.sort);
  if (q.page > 1) s.set('page', String(q.page));
  if (q.view !== 'cards') s.set('view', q.view);
  return s;
}

export function queryString(q: CatalogQuery): string {
  const s = toSearchParams(q).toString();
  return s ? `?${s}` : '';
}

const FRACTIONS: Record<string, string> = { '½': '.5', '¼': '.25', '¾': '.75', '⅛': '.125', '⅜': '.375', '⅝': '.625', '⅞': '.875' };
const ALIASES: [RegExp, string][] = [
  [/\bconn?ec?tt?icutt?\b/g, 'connecticut'],
  [/\bconecticut\b/g, 'connecticut'],
  [/\bbundles?\b/g, 'mazo'],
  [/\bmazos\b/g, 'mazo'],
];

/** Texto normalizado para comparar: minúsculas, sin acentos, medidas como «6x52» y «6.5x54». */
export function normalize(s: string): string {
  let out = s.replace(/[½¼¾⅛⅜⅝⅞]/g, (f) => FRACTIONS[f]!);
  out = out.replace(/(\d)[\s-]+([1357])\/([248])\b/g, (_m, a: string, n: string, d: string) => `${a}${(Number(n) / Number(d)).toString().replace(/^0/, '')}`);
  out = out.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  out = out.replace(/(\d)\s*[x×*]\s*(\d)/g, '$1x$2');
  for (const [re, to] of ALIASES) out = out.replace(re, to);
  return out.replace(/[·•|,;()]/g, ' ').replace(/\s+/g, ' ').trim();
}

function haystack(p: Product): string {
  const num = p.sku.replace(/^\D+/, '');
  return normalize(
    [
      p.sku, p.sku.replace('-', ''), num, p.name, p.storeName, p.presentation.es, p.presentation.en, p.vitola, p.wrapper,
      p.format, p.measure, p.collection === 'dual-edition' ? 'Dual Edition' : null,
      ...p.brands.map((k) => BRANDS.find((b) => b.key === k)?.name ?? k),
      p.category === 'mazos' ? 'mazo bundle' : 'puros premium premium cigars',
    ]
      .filter(Boolean)
      .join(' '),
  );
}

const HAY = new WeakMap<Product, string>();
function hay(p: Product): string {
  let h = HAY.get(p);
  if (!h) HAY.set(p, (h = haystack(p)));
  return h;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function matchesSearch(p: Product, q: string): boolean {
  const tokens = normalize(q).split(' ').filter(Boolean);
  if (!tokens.length) return true;
  const h = hay(p);
  return tokens.every((t) => (/^\d/.test(t) ? new RegExp(`(?:^|[^0-9.])${esc(t)}(?![0-9])`).test(h) : h.includes(t)));
}

function facetValues(p: Product, k: FacetKey): string[] {
  switch (k) {
    case 'brand':
      return [...p.brands, ...(p.collection ? [p.collection] : [])];
    case 'vitola':
      return p.vitola ? [p.vitola] : [];
    case 'size':
      return p.measure ? [p.measure] : [];
    case 'wrapper':
      return p.wrapper ? [p.wrapper] : [];
    case 'format':
      return p.format ? [p.format] : [];
  }
}

function passesFacets(p: Product, q: CatalogQuery, skip?: FacetKey): boolean {
  return FACETS.every((k) => k === skip || !q[k].length || facetValues(p, k).some((v) => q[k].includes(v)));
}

const skuNumber = (sku: string) => Number(sku.replace(/\D/g, '')) || 0;

export function sortProducts(list: Product[], sort: SortKey, device: Device): Product[] {
  const feat = (p: Product) => (device === 'mobile' ? (p.featuredMobile ?? (p.featuredDesktop !== null ? 10 + p.featuredDesktop : null)) : p.featuredDesktop);
  const bySku = (a: Product, b: Product) => skuNumber(a.sku) - skuNumber(b.sku);
  const out = [...list];
  switch (sort) {
    case 'featured':
      return out.sort((a, b) => (feat(a) ?? 1e6) - (feat(b) ?? 1e6) || bySku(a, b));
    case 'name':
      return out.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }) || bySku(a, b));
    case 'price-asc':
      return out.sort((a, b) => a.priceCents - b.priceCents || bySku(a, b));
    case 'price-desc':
      return out.sort((a, b) => b.priceCents - a.priceCents || bySku(a, b));
    case 'sku':
      return out.sort(bySku);
  }
}

export interface CatalogResult {
  /** Todos los resultados, ordenados (para la navegación de resultados). */
  results: Product[];
  /** Los de la página pedida. */
  pageItems: Product[];
  page: number;
  pages: number;
  pageSize: number;
  total: number;
  /** Cuántos hay en cada pestaña con la búsqueda y los filtros actuales (64/58/6 sin filtros). */
  tabs: { all: number; mazos: number; premium: number };
  /** Cuántos quedarían al marcar cada valor de cada filtro (con el resto de filtros activos). */
  facetCounts: Record<FacetKey, Record<string, number>>;
}

export function runCatalog(products: readonly Product[], q: CatalogQuery, device: Device): CatalogResult {
  const searched = products.filter((p) => matchesSearch(p, q.q));
  const inCat = (p: Product) => !q.cat || p.category === q.cat;
  const withFacets = searched.filter((p) => passesFacets(p, q));
  const results = sortProducts(withFacets.filter(inCat), q.sort, device);
  const tabs = {
    all: withFacets.length,
    mazos: withFacets.filter((p) => p.category === 'mazos').length,
    premium: withFacets.filter((p) => p.category === 'premium').length,
  };
  const facetCounts = Object.fromEntries(
    FACETS.map((k) => {
      const counts: Record<string, number> = {};
      for (const p of searched) if (inCat(p) && passesFacets(p, q, k)) for (const v of facetValues(p, k)) counts[v] = (counts[v] ?? 0) + 1;
      return [k, counts];
    }),
  ) as Record<FacetKey, Record<string, number>>;
  const pageSize = PAGE_SIZE[device];
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(q.page, pages);
  return { results, pageItems: results.slice((page - 1) * pageSize, page * pageSize), page, pages, pageSize, total: results.length, tabs, facetCounts };
}

/** Los valores de cada filtro: primero los que muestra el diseño, después («Ver más») el resto de los datos. */
export const DESIGN_FACETS: Record<Exclude<FacetKey, 'brand'>, string[]> = {
  vitola: ['Toro', 'Robusto', 'Torpedo', 'Churchill', 'Lancero', 'Salomón', 'Gordo'],
  size: ['6 × 52', '5 × 50', '7 × 48'],
  wrapper: ['Connecticut', 'Maduro', 'Habano'],
  format: ['Box Press', 'Aleta'],
};

export function facetOptions(products: readonly Product[], k: Exclude<FacetKey, 'brand'>): { primary: string[]; more: string[] } {
  const all = new Set(products.flatMap((p) => facetValues(p, k)));
  const primary = DESIGN_FACETS[k].filter((v) => all.has(v));
  const more = [...all].filter((v) => !primary.includes(v));
  if (k === 'size') more.sort((a, b) => sizeKey(a) - sizeKey(b));
  else more.sort((a, b) => a.localeCompare(b, 'es'));
  return { primary, more };
}

function sizeKey(m: string): number {
  const n = normalize(m).match(/^([\d.]+)x(\d+)/);
  return n ? Number(n[1]) * 100 + Number(n[2]) : 0;
}

export function hasActiveFilters(q: CatalogQuery): boolean {
  return Boolean(q.q || q.cat || FACETS.some((k) => q[k].length));
}

/** Alterna un valor de un filtro (vuelve a la página 1). */
export function toggleFacet(q: CatalogQuery, k: FacetKey, v: string): CatalogQuery {
  const cur = q[k];
  return { ...q, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v], page: 1 };
}

export function clearFilters(q: CatalogQuery): CatalogQuery {
  return { ...DEFAULT_QUERY, sort: q.sort, view: q.view };
}
