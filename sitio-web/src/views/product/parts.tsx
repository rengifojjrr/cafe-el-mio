'use client';
// Piezas de la ficha que comparten escritorio y móvil (y la página de marcas): textos derivados de los
// datos verificados de cada referencia, cantidad y mensajes de la cesta. Nada de capas, unidades de caja,
// existencias, orígenes ni notas de cata que no estén en la ficha: lo que es null no se muestra.
import { useState } from 'react';
import type { CartError } from '@/components/providers';
import { brandNames } from '@/lib/brands';
import type { Lang, T } from '@/lib/i18n';
import { type Category, type Product, presentationOf } from '@/lib/products';

export const QTY_MIN = 1;
export const QTY_MAX = 999;

/** Etiqueta de la categoría (claves literales para la cobertura de traducciones). */
export function categoryLabel(c: Category, t: T): string {
  return c === 'mazos' ? t('Mazos') : t('Puros premium');
}

/** Términos de vitola, capa o formato separados por « · », traducidos uno a uno («Doble Corona» → «Double Corona»). */
export function trTerms(s: string, t: T): string {
  return s
    .split(' · ')
    .map((x) => t(x))
    .join(' · ');
}

/**
 * Línea de marca sobre el título: «Hernandez & Moreno» (colección de dos marcas), «Hernandez Family Cigars»,
 * «Moreno»; sin marca, la categoría («Mazos»).
 */
export function brandLine(p: Product, t: T): string {
  const names = brandNames(p);
  if (names.length === 0) return categoryLabel(p.category, t);
  if (names.length === 1) return names[0]!;
  return names.map((n) => n.split(' ')[0]).join(' & ');
}

/** «6 × 52 — Toro» (o solo la medida); null si la referencia no tiene medida confirmada. */
export function measureLine(p: Product, t: T): string | null {
  if (!p.measure) return null;
  return p.vitola ? `${p.measure} — ${trTerms(p.vitola, t)}` : p.measure;
}

/** «6 × 52 Toro» para leyendas cortas; sin medida, la cifra tipográfica de la ficha. */
export function measureShort(p: Product, t: T): string {
  if (!p.measure) return p.typo.big;
  return p.vitola ? `${p.measure} ${trTerms(p.vitola, t)}` : p.measure;
}

/** Leyenda bajo la foto: lo que se ve (el mazo, o el producto de tienda en los premium). */
export function photoCaption(p: Product, lang: Lang, t: T): string {
  return `${t('Vista de presentación')} — ${p.category === 'mazos' ? presentationOf(p, lang) : p.name}`;
}

/**
 * Título de la ficha: en los premium, su presentación verificada (la del diseño de CIG-067: «Hernandez &
 * Moreno · Dual Edition · 10 Toro 6 × 52»); en los mazos, cuya presentación es solo «Mazo», el nombre
 * («6 × 52 Toro»).
 */
export function titleOf(p: Product, lang: Lang): string {
  return p.category === 'premium' ? presentationOf(p, lang) : p.name;
}

export interface SpecRow {
  label: string;
  value: string;
  num?: boolean;
}

/**
 * Filas de la ficha, solo con campos reales: presentación, medida, capa (si está confirmada), formato,
 * y marca (o categoría si la referencia no tiene marca).
 */
export function specRows(p: Product, lang: Lang, t: T): SpecRow[] {
  // En los premium el título ya es la presentación; la fila lleva el nombre de la presentación en tienda
  // («Dual Edition 10 Pack», «HF Box Hab»). En los mazos, la presentación («Mazo»).
  const rows: SpecRow[] = [{ label: t('Presentación'), value: p.category === 'premium' ? p.name : presentationOf(p, lang) }];
  const m = measureLine(p, t);
  if (m) rows.push({ label: t('Medida'), value: m, num: true });
  if (p.wrapper) rows.push({ label: t('Capa'), value: trTerms(p.wrapper, t) });
  if (p.format) rows.push({ label: t('Formato'), value: trTerms(p.format, t) });
  const names = brandNames(p);
  if (names.length) rows.push({ label: names.length > 1 ? t('Marcas') : t('Marca'), value: names.join(' · ') });
  else rows.push({ label: t('Categoría'), value: categoryLabel(p.category, t) });
  return rows;
}

/** La presentación sin la marca inicial (dentro de la sección de esa marca), con mayúscula inicial. */
export function presentationWithoutBrand(p: Product, lang: Lang): string {
  const parts = presentationOf(p, lang).split(' · ');
  const names = brandNames(p);
  if (parts.length > 1 && names.length && (names.includes(parts[0]!) || parts[0]!.includes('&'))) parts.shift();
  const s = parts.join(' · ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Etiqueta corta de la tarjeta: «Caja · Habano», «Caja», «5 Pack», «10 puros»… (solo datos de la ficha). */
export function cardTag(p: Product, t: T): string {
  if (/\bcaja\b/i.test(p.presentation.es)) return p.wrapper ? `${t('Caja')} · ${trTerms(p.wrapper, t)}` : t('Caja');
  if (p.badge && p.badge !== 'Puros premium' && p.badge !== 'Mazos') return trTerms(p.badge, t);
  if (p.pieces) return t('{n} puros', { n: p.pieces });
  return categoryLabel(p.category, t);
}

/** Cantidad con − / + y valor escrito, entre 1 y 999. */
export function useQty() {
  const [text, setText] = useState('1');
  const parsed = Number.parseInt(text, 10);
  const qty = Number.isFinite(parsed) ? Math.min(QTY_MAX, Math.max(QTY_MIN, parsed)) : QTY_MIN;
  return {
    qty,
    text,
    // Solo cifras; si se escribe más de 999 (p. ej. «5000») queda en el máximo, no en «500».
    setText: (v: string) => {
      const d = v.replace(/[^\d]/g, '');
      setText(d.length > String(QTY_MAX).length || Number(d) > QTY_MAX ? String(QTY_MAX) : d);
    },
    normalize: () => setText(String(qty)),
    dec: () => setText(String(Math.max(QTY_MIN, qty - 1))),
    inc: () => setText(String(Math.min(QTY_MAX, qty + 1))),
    canDec: qty > QTY_MIN,
    canInc: qty < QTY_MAX,
  };
}

/** Mensaje cuando la cesta no acepta la línea. */
export function cartErrorText(e: CartError | null, t: T): string {
  switch (e) {
    case 'unavailable':
      return t('Esta referencia no está disponible ahora. Puede consultarla con el botón «Consultar este producto».');
    case 'bad_qty':
      return t('La cantidad debe estar entre 1 y 999.');
    case 'unknown_sku':
      return t('Esta referencia ya no está en el catálogo.');
    case 'age_required':
      return t('Confirme su edad para usar la cesta.');
    default:
      return t('No se pudo añadir a la cesta. Inténtelo de nuevo.');
  }
}
