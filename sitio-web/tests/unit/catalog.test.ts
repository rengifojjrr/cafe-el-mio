import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_QUERY, facetOptions, normalize, parseQuery, queryString, runCatalog } from '@/lib/catalog';
import type { Product } from '@/lib/products';

const products: Product[] = (JSON.parse(readFileSync('db/seed-products.json', 'utf8')) as Product[]).map((p) => ({ ...p, available: true }));
const q = (o: Partial<typeof DEFAULT_QUERY>) => ({ ...DEFAULT_QUERY, ...o });
const skus = (r: { results: Product[] }) => r.results.map((p) => p.sku);

describe('anexo de datos', () => {
  it('64 referencias: 58 mazos a US$40 y 6 premium', () => {
    expect(products).toHaveLength(64);
    expect(products.filter((p) => p.category === 'mazos')).toHaveLength(58);
    expect(products.filter((p) => p.category === 'mazos').every((p) => p.priceCents === 4000)).toBe(true);
    const prem = Object.fromEntries(products.filter((p) => p.category === 'premium').map((p) => [p.sku, p.priceCents]));
    expect(prem).toEqual({ 'CIG-067': 5000, 'CIG-068': 12000, 'CIG-069': 12000, 'CIG0-070': 2500, 'CIG-071': 6000, 'CIG-072': 2500 });
  });
  it('respeta los huecos de numeración y CIG0-070', () => {
    const all = new Set(products.map((p) => p.sku));
    expect(all.has('CIG-033')).toBe(false);
    for (const s of ['CIG-060', 'CIG-061', 'CIG-062', 'CIG-063', 'CIG-064', 'CIG-065', 'CIG-066', 'CIG-070']) expect(all.has(s)).toBe(false);
    expect(all.has('CIG0-070')).toBe(true);
  });
  it('CIG-053 es «6 × 52 Toro» sin capa ni piezas; CIG-071 es premium', () => {
    const p = products.find((x) => x.sku === 'CIG-053')!;
    expect(p.name).toBe('6 × 52 Toro');
    expect(p.wrapper).toBeNull();
    expect(p.pieces).toBeNull();
    expect(products.find((x) => x.sku === 'CIG-071')!.category).toBe('premium');
  });
  it('no hay datos de ejemplo del diseño en la semilla', () => {
    const text = JSON.stringify(products);
    for (const bad of ['Mazo Clásico 20', 'Hernandez Family Reserve', 'Caja · 20 uds', 'Nicaragua', 'Estelí', 'Mazo Comercial']) expect(text).not.toContain(bad);
  });
});

describe('búsqueda', () => {
  it('normaliza medidas, fracciones, acentos y el alias Conneticut', () => {
    expect(normalize('6 × 52')).toBe('6x52');
    expect(normalize('6 x 52')).toBe('6x52');
    expect(normalize('6½ × 54')).toBe('6.5x54');
    expect(normalize('6 1/2 x 54')).toBe('6.5x54');
    expect(normalize('Salomón')).toBe('salomon');
    expect(normalize('Conneticut')).toBe('connecticut');
  });
  it('«6x52» y «6 × 52» encuentran lo mismo; con Mazos, CIG-053 entre 5', () => {
    const a = runCatalog(products, q({ q: '6x52' }), 'desktop');
    const b = runCatalog(products, q({ q: '6 × 52' }), 'desktop');
    expect(skus(a).sort()).toEqual(skus(b).sort());
    const m = runCatalog(products, q({ q: '6x52', cat: 'mazos' }), 'desktop');
    expect(skus(m).sort()).toEqual(['CIG-010', 'CIG-013', 'CIG-053', 'CIG-054', 'CIG-055']);
    // 6⅛ × 52 (Torpedo) no es 6 × 52.
    expect(skus(a)).not.toContain('CIG-056');
  });
  it('«Conneticut» encuentra los Connecticut', () => {
    const r = runCatalog(products, q({ q: 'Conneticut' }), 'desktop');
    expect(r.total).toBe(products.filter((p) => p.wrapper === 'Connecticut').length);
    expect(r.total).toBeGreaterThan(10);
  });
  it('por SKU, marca y vitola', () => {
    expect(skus(runCatalog(products, q({ q: 'CIG-067' }), 'desktop'))).toEqual(['CIG-067']);
    expect(skus(runCatalog(products, q({ q: 'cig0-070' }), 'desktop'))).toEqual(['CIG0-070']);
    expect(skus(runCatalog(products, q({ q: 'moreno' }), 'desktop')).sort()).toEqual(['CIG-067', 'CIG-072']);
    expect(runCatalog(products, q({ q: 'salomon' }), 'desktop').total).toBe(4);
  });
  it('sin resultados', () => {
    const r = runCatalog(products, q({ q: 'zzzz' }), 'desktop');
    expect(r.total).toBe(0);
    expect(r.tabs).toEqual({ all: 0, mazos: 0, premium: 0 });
  });
});

describe('filtros, pestañas, orden y páginas', () => {
  it('pestañas 64/58/6', () => {
    expect(runCatalog(products, DEFAULT_QUERY, 'desktop').tabs).toEqual({ all: 64, mazos: 58, premium: 6 });
  });
  it('Dual Edition aparece desde Hernandez y desde Moreno, sin duplicarse', () => {
    const h = skus(runCatalog(products, q({ brand: ['hernandez'] }), 'desktop'));
    const m = skus(runCatalog(products, q({ brand: ['moreno'] }), 'desktop'));
    const both = skus(runCatalog(products, q({ brand: ['hernandez', 'moreno'] }), 'desktop'));
    expect(h).toContain('CIG-067');
    expect(m).toContain('CIG-067');
    expect(both.filter((s) => s === 'CIG-067')).toHaveLength(1);
    expect(both).toHaveLength(6);
  });
  it('composición inicial: 8 destacados en escritorio y 4 en móvil', () => {
    expect(runCatalog(products, DEFAULT_QUERY, 'desktop').pageItems.map((p) => p.sku)).toEqual(['CIG-053', 'CIG-054', 'CIG-067', 'CIG-068', 'CIG-069', 'CIG0-070', 'CIG-071', 'CIG-072']);
    expect(runCatalog(products, DEFAULT_QUERY, 'mobile').pageItems.map((p) => p.sku)).toEqual(['CIG-067', 'CIG-068', 'CIG-071', 'CIG-053']);
  });
  it('las 64 se alcanzan paginando, sin repetir', () => {
    const seen = new Set<string>();
    const first = runCatalog(products, DEFAULT_QUERY, 'desktop');
    for (let page = 1; page <= first.pages; page++) for (const p of runCatalog(products, q({ page }), 'desktop').pageItems) seen.add(p.sku);
    expect(first.pages).toBe(8);
    expect(seen.size).toBe(64);
  });
  it('orden por precio y por SKU', () => {
    const asc = runCatalog(products, q({ sort: 'price-asc' }), 'desktop').results;
    expect(asc[0]!.priceCents).toBe(2500);
    const desc = runCatalog(products, q({ sort: 'price-desc' }), 'desktop').results;
    expect(desc[0]!.priceCents).toBe(12000);
    const bySku = runCatalog(products, q({ sort: 'sku' }), 'desktop').results.map((p) => p.sku);
    expect(bySku.slice(0, 2)).toEqual(['CIG-001', 'CIG-002']);
    expect(bySku.indexOf('CIG0-070')).toBe(bySku.indexOf('CIG-069') + 1);
  });
  it('la consulta va y vuelve por la URL', () => {
    const query = q({ q: '6x52', cat: 'mazos', vitola: ['Toro'], sort: 'price-asc', page: 2 });
    expect(parseQuery(new URLSearchParams(queryString(query).slice(1)))).toEqual(query);
    expect(parseQuery({ cat: 'otra', sort: 'raro', page: '-3' })).toEqual(DEFAULT_QUERY);
  });
  it('opciones de filtro: primero las del diseño, luego el resto', () => {
    const v = facetOptions(products, 'vitola');
    expect(v.primary).toEqual(['Toro', 'Robusto', 'Torpedo', 'Churchill', 'Lancero', 'Salomón', 'Gordo']);
    expect(v.more).toContain('Coronita');
    expect(facetOptions(products, 'wrapper').primary).toEqual(['Connecticut', 'Maduro', 'Habano']);
  });
});
