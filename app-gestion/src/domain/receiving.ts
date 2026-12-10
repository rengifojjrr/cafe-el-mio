// Recibir una importación bulto por bulto. Reglas puras: leer la lista de empaque (columnas,
// reconocer cada producto por código o por vitola, medida y capa), armar los bultos, el estado
// de cada bulto al contarlo, lo que entra al almacén y las diferencias para reclamar a la fábrica.
import type { ArrivalItem, Bale, BaleItem, BaleStatus, Product } from '../data/types';
import { cleanCode } from '../lib/barcode';
import { headerKey, parseNumber, type SheetTable } from '../lib/sheets';
import { capaFromText, capaLabel, normalize } from './products';

// ---------- Columnas de la lista de empaque ----------

export type PackingRole = 'bale' | 'qty' | 'units' | 'vitola' | 'capa' | 'code' | 'name' | 'perBundle' | 'cost' | 'costTotal' | 'client';

export const PACKING_ROLES: { role: PackingRole; label: string; hint?: string }[] = [
  { role: 'bale', label: 'Bulto', hint: 'Si una fila no lo trae, es del mismo bulto que la de arriba (bulto mixto).' },
  { role: 'qty', label: 'Mazos (cantidad)' },
  { role: 'units', label: 'Tabacos en total de la fila', hint: 'Con los mazos, saca cuántos tabacos trae cada mazo.' },
  { role: 'client', label: 'Para quién (cliente)', hint: 'Si la lista trae bultos de varios clientes.' },
  { role: 'vitola', label: 'Medida o vitola' },
  { role: 'capa', label: 'Capa' },
  { role: 'code', label: 'Código o SKU' },
  { role: 'name', label: 'Producto o descripción' },
  { role: 'perBundle', label: 'Tabacos por mazo' },
  { role: 'cost', label: 'Costo por mazo' },
  { role: 'costTotal', label: 'Costo total de la fila' },
];

export type PackingColumns = Partial<Record<PackingRole, number>>;

/** En orden: el primero que calza se queda con la columna (por eso «tabacos por mazo» va antes que «mazos»). */
const HEADER_RULES: [PackingRole, RegExp][] = [
  ['perBundle', /(tabacos?|puros?|cigars?|unidades) (x|por|per|en el|in) (mazo|bundle)|^por mazo$|^(tab )?x mazo$/],
  // «TOTAL/UNID» de la fábrica: los tabacos de la fila (no el costo).
  ['units', /^total (de )?(unid|unidades|und|tabacos|puros|cigars)$|^(tabacos|puros|unidades|unid|cigars)( en)? totale?s?$/],
  ['costTotal', /(costo|cost|precio|valor|importe|monto).*total|total.*(costo|cost|usd)|^total$|^importe$|^subtotal$|^monto$/],
  ['bale', /^(no |num |numero |n |nro )?(de )?(bulto|bultos|fardo|paca|bale)( no| num| numero| n| nro)?$/],
  ['client', /^(cliente|para|para quien|destinatario|customer|client|para cliente)$/],
  // «CAN/MZ» (cantidad de mazos) de la fábrica.
  ['qty', /^(cantidad|cant|qty|unidades|bundles|mazos)\b|^(can|cant|cantidad|no|n) (de )?(mz|mzs|mazos?)$|^mzs?$/],
  ['vitola', /(medida|vitola|tamano|size|formato)/],
  ['capa', /^(capa|wrapper|color de capa|color)\b/],
  ['code', /^(sku|codigo|cod|barcode|ean|upc|item|referencia|ref)\b/],
  ['name', /^(producto|descripcion|description|articulo|nombre|detalle)\b/],
  ['cost', /^(costo|cost|precio|valor|unit cost)\b/],
];

/** Adivina qué columna es cada cosa mirando los encabezados. */
export function detectPackingColumns(headers: readonly string[]): PackingColumns {
  const out: PackingColumns = {};
  const used = new Set<number>();
  for (const [role, re] of HEADER_RULES) {
    const i = headers.findIndex((h, idx) => !used.has(idx) && re.test(headerKey(h)));
    if (i >= 0 && out[role] === undefined) {
      out[role] = i;
      used.add(i);
    }
  }
  return out;
}

// ---------- Reconocer el producto ----------

export type MatchProduct = Pick<Product, 'id' | 'name' | 'sku' | 'active' | 'unitName' | 'attrs'> & Partial<Pick<Product, 'barcode' | 'familyName' | 'kind'>>;

/** Lo que dice una línea: «52 torpedo maduro», «6x52 Toro Habano», «6 1/8 x 52». */
export interface ParsedDescription {
  vitola?: string;
  capa?: string;
  length?: number;
  ring?: number;
}

const FRACTION_CHARS: Record<string, number> = { '⅛': 0.125, '¼': 0.25, '⅜': 0.375, '½': 0.5, '⅝': 0.625, '¾': 0.75, '⅞': 0.875 };

function parseLength(raw: string): number | undefined {
  let t = raw.trim().replace(',', '.');
  let extra = 0;
  const frac = t.match(/([⅛¼⅜½⅝¾⅞])$/);
  if (frac) {
    extra = FRACTION_CHARS[frac[1]!] ?? 0;
    t = t.slice(0, -1).trim();
  }
  const slash = t.match(/^(\d+)\s+(\d)\/(\d)$/);
  if (slash) return Number(slash[1]) + Number(slash[2]) / Number(slash[3]);
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n + extra : undefined;
}

export function parseDescription(text: string, vitolas: readonly string[]): ParsedDescription {
  const t = normalize(text);
  const out: ParsedDescription = {};
  const size = t.match(/(\d+(?:[.,]\d+)?(?:\s+\d\/\d)?[⅛¼⅜½⅝¾⅞]?)\s*[x×*]\s*(\d{2})/);
  let rest = t;
  if (size) {
    out.length = parseLength(size[1]!);
    out.ring = Number(size[2]);
    rest = t.replace(size[0], ' ');
  }
  if (out.ring === undefined) {
    const ring = rest.match(/(?:^|\D)([3-8]\d)(?:\D|$)/);
    if (ring) out.ring = Number(ring[1]);
  }
  // La vitola más larga que aparece como palabra («toro» no calza dentro de «torpedo»).
  const found = [...vitolas]
    .map((v) => normalize(v))
    .filter((v) => v && new RegExp(`(^|[^a-z])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(t))
    .sort((a, b) => b.length - a.length)[0];
  if (found) out.vitola = found;
  const capa = capaFromText(t);
  if (capa) out.capa = capa;
  return out;
}

export interface MatchResult {
  productId: string | null;
  how: 'codigo' | 'medida' | null;
  /** Los que podrían ser, el mejor primero (para elegir a mano). */
  candidates: string[];
}

// ---------- Capa escrita como en la fábrica ----------

const CAPA_ABBR: [RegExp, string][] = [
  [/^(hab|habano|h)$/, 'Habano'],
  [/^(mad|maduro|m)$/, 'Maduro'],
  [/^(con|conn|connecticut|ct)$/, 'Connecticut'],
  [/^(doble capa|d capa|dc|d c|doble)$/, 'Doble capa'],
];

/**
 * La celda de la capa de la fábrica: «HAB», «CON», «MAD», «DOBLE CAPA» → el nombre que se reconoce. Varias capas
 * en una fila («HAB, CON, MAD», «MIXTO») no son un producto: `mixed`.
 */
export function capaCell(text: string): { text: string; mixed: boolean } {
  const t = normalize(text).replace(/[.]/g, '');
  if (!t) return { text: '', mixed: false };
  if (/\b(mixto|mixta|mixtos|surtido|surtidos|varias|variado)\b/.test(t)) return { text: '', mixed: true };
  const parts = t.split(/\s*(?:,|\/|\+|;|\by\b|&)\s*/).filter(Boolean);
  const known = parts.map((x) => CAPA_ABBR.find(([re]) => re.test(x))?.[1] ?? null);
  if (parts.length > 1) return { text: '', mixed: true };
  return { text: known[0] ?? text.trim(), mixed: false };
}

/** ¿La línea dice Box Press («BXP», «BXO», «box press»)? */
const PRESSED_RE = /(^|[^a-z])(bxp|bxo|bp|box ?press|boxpressed|box pressed)([^a-z]|$)/;
function isPressedText(text: string): boolean {
  return PRESSED_RE.test(normalize(text));
}
function isPressedProduct(p: MatchProduct): boolean {
  return /box ?press/.test(normalize([p.name, p.familyName ?? '', String(p.attrs.vitola ?? ''), String(p.attrs.shape ?? '')].join(' ')));
}

/** Reconoce el producto de una línea: por código (de barras o SKU) o por vitola, medida y capa. */
export function matchPackingProduct(products: readonly MatchProduct[], line: { code?: string; text: string; perBundle?: number; mixed?: boolean }): MatchResult {
  const code = line.code ? cleanCode(line.code) : '';
  if (code) {
    const byCode = products.find((p) => (p.barcode && cleanCode(p.barcode) === code) || cleanCode(p.sku) === code);
    if (byCode) return { productId: byCode.id, how: 'codigo', candidates: [byCode.id] };
  }
  const exactName = products.find((p) => normalize(p.name) === normalize(line.text));
  if (exactName && !line.mixed) return { productId: exactName.id, how: 'medida', candidates: [exactName.id] };
  const vitolas = [...new Set(products.map((p) => String(p.attrs.vitola ?? '')).filter(Boolean))];
  const d = parseDescription(line.text, vitolas);
  const signals = [d.vitola, d.capa, d.length, d.ring].filter((x) => x !== undefined).length;
  if (signals === 0) return { productId: null, how: null, candidates: [] };
  const pressed = isPressedText(line.text) && products.some(isPressedProduct);
  const scored = products
    .map((p) => {
      const a = p.attrs;
      let score = 0;
      // «GORDO BXP» es el Box Press; «GORDO» solo, mejor el redondo.
      if (pressed && !isPressedProduct(p)) return null;
      if (!pressed && isPressedProduct(p)) score -= 1;
      if (d.vitola !== undefined) {
        if (normalize(String(a.vitola ?? '')) !== d.vitola) return null;
        score += 3;
      }
      if (d.capa !== undefined) {
        const capa = String(a.capa ?? '') || capaFromText(String(a.wrapper ?? '')) || '';
        if (capa !== d.capa) return null;
        score += 3;
      }
      if (d.ring !== undefined) {
        if (Number(a.ringGauge) !== d.ring) return null;
        score += 2;
      }
      if (d.length !== undefined) {
        if (Math.abs(Number(a.lengthIn) - d.length) > 0.02) return null;
        score += 2;
      }
      if (line.perBundle && p.unitName === 'mazo' && Number(a.cigarsPerBundle ?? 25) !== line.perBundle) score -= 1;
      if (p.unitName === 'mazo') score += 1;
      if (p.active) score += 0.5;
      return { id: p.id, score };
    })
    .filter((x): x is { id: string; score: number } => x !== null)
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  const second = scored[1];
  // Hace falta al menos dos datos (por ejemplo vitola y capa) y que no haya empate.
  // Una fila con varias capas («HAB, CON, MAD») no es un producto: se elige a mano.
  if (best && !line.mixed && signals >= 2 && (!second || best.score > second.score)) return { productId: best.id, how: 'medida', candidates: scored.map((s) => s.id) };
  return { productId: null, how: null, candidates: scored.map((s) => s.id) };
}

// ---------- Leer la lista de empaque ----------

export interface PackingLine {
  /** Fila del archivo (contando los encabezados como la 1). */
  row: number;
  bale: string;
  /** Lo que se usó para reconocer el producto («52 torpedo maduro»). */
  text: string;
  code: string;
  qty: number;
  perBundle?: number;
  unitCost?: number;
  productId: string | null;
  how: 'codigo' | 'medida' | 'mano' | null;
  candidates: string[];
  /** Tabacos de la fila, si la lista los trae («TOTAL/UNID»). */
  units?: number;
  /** Para quién viene (si la lista trae bultos de varios clientes). */
  client?: string;
  /** Varias capas en una fila («HAB, CON, MAD», «MIXTO»): se elige a mano. */
  mixed?: boolean;
}

export interface PackingParse {
  lines: PackingLine[];
  skipped: { row: number; reason: string }[];
}

/** Convierte la hoja en líneas (bulto, producto, mazos, costo). El bulto vacío es el de la fila de arriba. */
export function parsePackingList(table: SheetTable, cols: PackingColumns, products: readonly MatchProduct[]): PackingParse {
  const lines: PackingLine[] = [];
  const skipped: PackingParse['skipped'] = [];
  const cell = (r: string[], role: PackingRole) => (cols[role] === undefined ? '' : (r[cols[role]!] ?? '').trim());
  let bale = '';
  table.rows.forEach((r, i) => {
    const row = i + 2;
    if (r.every((c) => !c.trim())) return;
    const baleCell = cell(r, 'bale');
    if (baleCell) bale = baleCell.replace(/^(bulto|fardo|paca)\s*/i, '').trim();
    const capaRaw = cell(r, 'capa');
    const capa = capaCell(capaRaw);
    const text = [cell(r, 'vitola'), capaRaw, cell(r, 'name')].filter(Boolean).join(' ');
    const matchText = [cell(r, 'vitola'), capa.text, cell(r, 'name')].filter(Boolean).join(' ');
    const code = cell(r, 'code');
    const qtyText = cell(r, 'qty');
    if (/total/i.test(`${baleCell} ${text}`) && !code) {
      skipped.push({ row, reason: 'Fila de totales' });
      return;
    }
    const qty = parseNumber(qtyText);
    if (!qtyText || !Number.isFinite(qty)) {
      skipped.push({ row, reason: 'Sin cantidad de mazos' });
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      skipped.push({ row, reason: `Cantidad no válida (${qtyText})` });
      return;
    }
    if (!bale) {
      skipped.push({ row, reason: 'Sin número de bulto' });
      return;
    }
    const units = parseNumber(cell(r, 'units'));
    const perBundleCell = parseNumber(cell(r, 'perBundle'));
    // «TOTAL/UNID» ÷ mazos = tabacos por mazo (solo si da un número entero).
    const fromUnits = Number.isFinite(units) && units > 0 && Number.isInteger(units / qty) ? units / qty : undefined;
    const perBundle = Number.isFinite(perBundleCell) && perBundleCell > 0 ? perBundleCell : fromUnits;
    const unit = parseNumber(cell(r, 'cost'));
    const total = parseNumber(cell(r, 'costTotal'));
    const unitCost = Number.isFinite(unit) && unit >= 0 ? unit : Number.isFinite(total) && total >= 0 ? Math.round((total / qty) * 10000) / 10000 : undefined;
    const m = matchPackingProduct(products, { code, text: matchText || code, perBundle, mixed: capa.mixed });
    const client = cell(r, 'client');
    lines.push({
      row,
      bale,
      text: text || code,
      code,
      qty,
      perBundle,
      unitCost,
      productId: m.productId,
      how: m.how,
      candidates: m.candidates,
      ...(Number.isFinite(units) && units > 0 ? { units } : {}),
      ...(client ? { client } : {}),
      ...(capa.mixed ? { mixed: true } : {}),
    });
  });
  return { lines, skipped };
}

// ---------- La hoja de la fábrica tal cual ----------

export interface PackingSheetInfo {
  /** La fecha de envío que dice la hoja («FECHA DE ENVIO: 5/12/2026» → 2026-12-05, día/mes/año). */
  shipDate?: string;
  /** Lo que dice el resumen de la hoja: bultos, mazos y tabacos en total. */
  declared?: { bales?: number; qty?: number; units?: number };
  /** Lo que dice el resumen por cliente (mazos y tabacos). */
  declaredByClient: { client: string; qty?: number; units?: number }[];
  /** Clientes en el orden en que aparecen sus bloques. */
  clients: string[];
  /** La hoja venía con títulos, bloques por cliente o encabezados repetidos y se rearmó. */
  reshaped: boolean;
}

/** «KARELL» → «Karell»; «ARGENTINO (PUROS DE SEGUNDA)» → «Argentino (puros de segunda)». */
export function clientName(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

/** «5/12/2026» (día/mes/año, como en Nicaragua) → «2026-12-05»; «2026-12-05» se queda. */
export function shipDateFrom(text: string): string | undefined {
  const iso = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, '0')}-${iso[3]!.padStart(2, '0')}`;
  const dmy = text.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (!dmy) return undefined;
  const d = Number(dmy[1]);
  const m = Number(dmy[2]);
  let y = Number(dmy[3]);
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// «CLIENTE: TONY» (no «CLIENTES», el encabezado del resumen).
const CLIENT_ROW = /^cliente(?:\s*:\s*|\s+)(.+)$/i;
const isHeaderRow = (r: readonly string[]) => {
  const c = detectPackingColumns(r);
  return c.bale !== undefined && c.qty !== undefined;
};

/**
 * La «CONTROL DE EMPAQUE» de la fábrica como viene: un título, «FECHA DE ENVIO», un resumen por cliente, y un
 * bloque por cliente («CLIENTE: TONY») con sus encabezados (NOMBRE · MEDIDA · CAPA · CAN/MZ · TOTAL/UNID · #BULTO)
 * y su fila de TOTAL, a veces en varias hojas. Devuelve una sola tabla con los encabezados del primer bloque y una
 * columna «Para (cliente)», y lo que dice el resumen para comprobar. Una hoja normal (encabezados en la primera fila)
 * sale igual.
 */
export function reshapePackingRows(raw: readonly (readonly string[])[]): { table: SheetTable; info: PackingSheetInfo } {
  const rows = raw.map((r) => r.map((c) => String(c ?? '').replace(/\u00a0/g, ' ').trim())).filter((r) => r.some(Boolean));
  const info: PackingSheetInfo = { declaredByClient: [], clients: [], reshaped: false };
  if (rows.length === 0) return { table: { headers: [], rows: [] }, info };
  const headerIdx = rows.findIndex(isHeaderRow);
  if (headerIdx < 0) {
    const headers = rows[0]!.map((h, i) => h || `Columna ${i + 1}`);
    return { table: { headers, rows: rows.slice(1).map((r) => headers.map((_, i) => r[i] ?? '')) }, info };
  }
  const width = Math.max(...rows.map((r) => r.length));
  const header = Array.from({ length: width }, (_, i) => rows[headerIdx]![i] || `Columna ${i + 1}`);
  // Lo que viene antes de los encabezados: la fecha, el resumen por cliente y los totales.
  let summaryCols: { client?: number; qty?: number; units?: number; bales?: number } | null = null;
  const scanMeta = (r: readonly string[]): boolean => {
    for (const c of r) {
      const f = c.match(/fecha\s*(de\s*)?env[ií]o\s*:?\s*(.*)$/i);
      if (f) {
        const d = shipDateFrom(f[2] ?? '') ?? shipDateFrom(r.join(' '));
        if (d) info.shipDate = d;
        return true;
      }
    }
    return false;
  };
  for (let i = 0; i < headerIdx; i++) {
    const r = rows[i]!;
    if (scanMeta(r)) continue;
    const keys = r.map(headerKey);
    const totalBales = keys.findIndex((k) => /total de bultos|bultos en total|total bultos/.test(k));
    const clientsCol = keys.findIndex((k) => /^clientes?$/.test(k));
    if (totalBales >= 0 || clientsCol >= 0) {
      summaryCols = {
        ...(clientsCol >= 0 ? { client: clientsCol } : {}),
        ...(totalBales >= 0 ? { bales: totalBales } : {}),
        qty: keys.findIndex((k) => /mazos/.test(k)),
        units: keys.findIndex((k) => /tabacos|unid|puros/.test(k)),
      };
      continue;
    }
    if (summaryCols) {
      const num = (idx: number | undefined) => (idx === undefined || idx < 0 ? undefined : Number.isFinite(parseNumber(r[idx] ?? '')) ? parseNumber(r[idx] ?? '') : undefined);
      if (summaryCols.bales !== undefined) {
        info.declared = { bales: num(summaryCols.bales), qty: num(summaryCols.qty), units: num(summaryCols.units) };
        summaryCols = null;
      } else if (summaryCols.client !== undefined && r[summaryCols.client]) {
        info.declaredByClient.push({ client: clientName(r[summaryCols.client]!), qty: num(summaryCols.qty), units: num(summaryCols.units) });
      }
    }
  }
  let client = '';
  for (let i = 0; i < headerIdx; i++) {
    const m = rows[i]!.map((c) => c.match(CLIENT_ROW)).find(Boolean);
    if (m) client = clientName(m[1]!);
  }
  const body: string[][] = [];
  let reshaped = headerIdx > 0;
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i]!;
    if (isHeaderRow(r)) {
      reshaped = true;
      continue;
    }
    const m = r.map((c) => c.match(CLIENT_ROW)).find(Boolean);
    if (m) {
      client = clientName(m[1]!);
      reshaped = true;
      continue;
    }
    if (r.some((c) => /control de empaque|packing list/i.test(c)) && r.filter(Boolean).length === 1) {
      reshaped = true;
      continue;
    }
    if (scanMeta(r)) {
      reshaped = true;
      continue;
    }
    const cells = header.map((_, j) => r[j] ?? '');
    if (client && !info.clients.includes(client)) info.clients.push(client);
    body.push(client ? [...cells, client] : [...cells, '']);
  }
  info.reshaped = reshaped || info.clients.length > 0;
  const withClient = info.clients.length > 0;
  return {
    table: {
      headers: withClient ? [...header, 'Para (cliente)'] : header,
      rows: withClient ? body : body.map((r) => r.slice(0, header.length)),
    },
    info,
  };
}

export interface PackingTotals {
  bales: number;
  qty: number;
  /** Tabacos: los de la columna, o mazos × tabacos por mazo (si se sabe). */
  units: number;
  byClient: { client: string; bales: number; qty: number; units: number }[];
}

/** Lo que trae lo leído: bultos, mazos y tabacos, en total y por cliente (para comparar con el resumen de la hoja). */
export function packingTotals(lines: readonly Pick<PackingLine, 'bale' | 'qty' | 'units' | 'perBundle' | 'client'>[]): PackingTotals {
  const bales = new Set<string>();
  const by = new Map<string, { bales: Set<string>; qty: number; units: number }>();
  let qty = 0;
  let units = 0;
  for (const l of lines) {
    const u = l.units ?? (l.perBundle ? l.qty * l.perBundle : 0);
    bales.add(l.bale.trim().toUpperCase());
    qty += l.qty;
    units += u;
    const key = l.client ?? '';
    const c = by.get(key) ?? { bales: new Set<string>(), qty: 0, units: 0 };
    c.bales.add(l.bale.trim().toUpperCase());
    c.qty += l.qty;
    c.units += u;
    by.set(key, c);
  }
  return { bales: bales.size, qty, units, byClient: [...by].filter(([k]) => k).map(([client, v]) => ({ client, bales: v.bales.size, qty: v.qty, units: v.units })) };
}

// ---------- Bultos ----------

export interface BaleDraft {
  number: string;
  items: { productId: string; qty: number; unitCost: number }[];
  /** Para quién (los clientes de sus líneas, sin repetir). */
  client?: string;
}

/** Agrupa líneas en bultos (en el orden en que aparecen); el mismo producto dos veces en un bulto se suma. */
export function groupIntoBales(lines: readonly { bale: string; productId: string; qty: number; unitCost: number; client?: string }[]): BaleDraft[] {
  const out: BaleDraft[] = [];
  const byNumber = new Map<string, BaleDraft>();
  for (const l of lines) {
    const key = l.bale.trim();
    let b = byNumber.get(key);
    if (!b) {
      b = { number: key, items: [] };
      byNumber.set(key, b);
      out.push(b);
    }
    const who = l.client?.trim();
    if (who) {
      const list = b.client ? b.client.split(', ') : [];
      if (!list.includes(who)) b.client = [...list, who].join(', ');
    }
    const same = b.items.find((i) => i.productId === l.productId);
    if (same) {
      const qty = same.qty + l.qty;
      same.unitCost = roundCost((same.unitCost * same.qty + l.unitCost * l.qty) / qty);
      same.qty = qty;
    } else b.items.push({ productId: l.productId, qty: l.qty, unitCost: l.unitCost });
  }
  return out;
}

function roundCost(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** Lo que dice la lista de empaque por producto (mazos y costo promedio): los ítems de la llegada. */
export function itemsFromBales(bales: readonly Pick<Bale, 'items'>[]): ArrivalItem[] {
  const map = new Map<string, { qty: number; cost: number }>();
  for (const b of bales) {
    for (const it of b.items) {
      const cur = map.get(it.productId) ?? { qty: 0, cost: 0 };
      cur.qty += it.qty;
      cur.cost += it.qty * it.unitCost;
      map.set(it.productId, cur);
    }
  }
  return [...map].map(([productId, v]) => ({ productId, qty: v.qty, unitCost: roundCost(v.qty ? v.cost / v.qty : 0) }));
}

/** Lo contado de un producto en un bulto (si no se contó, lo que dice la lista; lo que vino de más, sus «extras»). */
export function countedOf(b: Pick<Bale, 'items' | 'counted'> & Partial<Pick<Bale, 'extras'>>, productId: string): number {
  const c = b.counted?.[productId];
  if (c !== undefined) return c;
  const listed = b.items.filter((i) => i.productId === productId).reduce((s, i) => s + i.qty, 0);
  if (listed) return listed;
  return (b.extras ?? []).filter((i) => i.productId === productId).reduce((s, i) => s + i.qty, 0);
}

/**
 * Estado del bulto según lo contado: bien, falta o sobra; «distinto» si vino un producto que la lista no decía
 * en ese bulto (dañado lo marca la persona).
 */
export function baleStatusFor(b: Pick<Bale, 'items'>, counted: Record<string, number>, damaged = false, extras: readonly Pick<BaleItem, 'qty'>[] = []): BaleStatus {
  if (damaged) return 'danado';
  if (extras.some((x) => x.qty > 0)) return 'distinto';
  let less = false;
  let more = false;
  for (const it of b.items) {
    const c = counted[it.productId] ?? it.qty;
    if (c < it.qty) less = true;
    if (c > it.qty) more = true;
  }
  return less ? 'falta' : more ? 'sobra' : 'bien';
}

export const BALE_STATUS_LABEL: Record<BaleStatus, string> = {
  pendiente: 'Por revisar',
  bien: 'Bien',
  falta: 'Falta',
  sobra: 'Sobra',
  danado: 'Dañado',
  distinto: 'Vino otro',
};

/** Lo listado y lo que vino de más en un bulto, una línea por producto. */
function baleLines(b: Bale): { productId: string; expected: number; counted: number; unitCost: number; extra: boolean }[] {
  const out = b.items.map((it) => ({ productId: it.productId, expected: it.qty, counted: countedOf(b, it.productId), unitCost: it.unitCost, extra: false }));
  for (const x of b.extras ?? []) {
    if (x.qty <= 0 || b.items.some((i) => i.productId === x.productId)) continue;
    out.push({ productId: x.productId, expected: 0, counted: x.qty, unitCost: x.unitCost, extra: true });
  }
  return out;
}

export interface ReceivedLine {
  productId: string;
  expected: number;
  /** Lo que entra al almacén (lo contado). */
  qty: number;
  /** Costo por unidad: el de los bultos, promediado por lo contado. */
  unitCost: number;
}

/** Lo que entra al almacén: lo contado de cada producto (también lo que vino en otro bulto), con el costo de sus bultos. */
export function receivedFromBales(bales: readonly Bale[]): ReceivedLine[] {
  const map = new Map<string, { expected: number; qty: number; cost: number; listCost: number }>();
  for (const b of bales) {
    for (const l of baleLines(b)) {
      const cur = map.get(l.productId) ?? { expected: 0, qty: 0, cost: 0, listCost: 0 };
      cur.expected += l.expected;
      cur.qty += l.counted;
      cur.cost += l.counted * l.unitCost;
      cur.listCost += l.expected * l.unitCost;
      map.set(l.productId, cur);
    }
  }
  return [...map].map(([productId, v]) => ({
    productId,
    expected: v.expected,
    qty: v.qty,
    unitCost: roundCost(v.qty ? v.cost / v.qty : v.expected ? v.listCost / v.expected : 0),
  }));
}

/** El costo de un producto en una importación (el de sus bultos), para lo que vino en un bulto que no lo decía. */
export function unitCostInBales(bales: readonly Pick<Bale, 'items'>[], productId: string): number | undefined {
  let qty = 0;
  let cost = 0;
  for (const b of bales) {
    for (const it of b.items) {
      if (it.productId !== productId) continue;
      qty += it.qty;
      cost += it.qty * it.unitCost;
    }
  }
  return qty ? roundCost(cost / qty) : undefined;
}

// ---------- Diferencias (para reclamar a la fábrica) ----------

export interface DiffRow {
  bale: string;
  productId: string;
  expected: number;
  counted: number;
  diff: number;
  unitCost: number;
  /** Diferencia en dólares (al costo del bulto): negativa si falta. */
  value: number;
  status: BaleStatus;
  /** No venía en la lista de ese bulto. */
  extra?: boolean;
  note?: string;
  photoIds?: string[];
}

export interface DiffReport {
  /** Por bulto y producto, solo los bultos con algo que reclamar (falta, sobra, vino otro o dañado). */
  rows: DiffRow[];
  /**
   * Por producto. `moved`: lo que faltó en un bulto y apareció en otro (no falta: llegó en otra caja). `diff` es lo
   * que de verdad falta o sobra en toda la importación.
   */
  byProduct: { productId: string; expected: number; counted: number; diff: number; value: number; moved: number }[];
  checked: number;
  total: number;
  withIssues: number;
  expected: number;
  counted: number;
  diff: number;
  value: number;
  /** Unidades que llegaron en otro bulto (en total). */
  moved: number;
}

export function arrivalDifferences(bales: readonly Bale[]): DiffReport {
  const rows: DiffRow[] = [];
  const byProduct = new Map<string, { expected: number; counted: number; value: number; short: number; over: number }>();
  let checked = 0;
  let withIssues = 0;
  for (const b of bales) {
    if (b.status === 'pendiente') continue;
    checked += 1;
    const issue = b.status !== 'bien';
    if (issue) withIssues += 1;
    for (const l of baleLines(b)) {
      const diff = l.counted - l.expected;
      const value = Math.round(diff * l.unitCost * 100) / 100;
      const cur = byProduct.get(l.productId) ?? { expected: 0, counted: 0, value: 0, short: 0, over: 0 };
      cur.expected += l.expected;
      cur.counted += l.counted;
      cur.value = Math.round((cur.value + value) * 100) / 100;
      if (diff < 0) cur.short += -diff;
      if (diff > 0) cur.over += diff;
      byProduct.set(l.productId, cur);
      if (issue) rows.push({ bale: b.number, productId: l.productId, expected: l.expected, counted: l.counted, diff, unitCost: l.unitCost, value, status: b.status, ...(l.extra ? { extra: true } : {}), note: b.note, photoIds: b.photoIds });
    }
  }
  const list = [...byProduct].map(([productId, v]) => ({ productId, expected: v.expected, counted: v.counted, diff: v.counted - v.expected, value: v.value, moved: Math.min(v.short, v.over) }));
  const sum = (f: (x: (typeof list)[number]) => number) => list.reduce((s, x) => s + f(x), 0);
  return {
    rows,
    byProduct: list,
    checked,
    total: bales.length,
    withIssues,
    expected: sum((x) => x.expected),
    counted: sum((x) => x.counted),
    diff: sum((x) => x.diff),
    value: Math.round(sum((x) => x.value) * 100) / 100,
    moved: sum((x) => x.moved),
  };
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV para la fábrica (con BOM para que Excel lea las tildes). */
export function differencesCsv(
  report: DiffReport,
  info: (productId: string) => { name: string; sku: string; unitName: string },
  meta: { code: string; supplier: string },
): string {
  const money = (n: number) => n.toFixed(2);
  const lines: (string | number)[][] = [
    [`Diferencias de la importación ${meta.code}`],
    [`Proveedor: ${meta.supplier}`],
    [`Bultos revisados: ${report.checked} de ${report.total}; con diferencias: ${report.withIssues}`],
    ...(report.moved ? [[`Llegaron en otro bulto (no faltan): ${report.moved}`]] : []),
    [],
    ['Bulto', 'Producto', 'SKU', 'Unidad', 'Lista de empaque', 'Contado', 'Diferencia', 'Costo por unidad (USD)', 'Diferencia (USD)', 'Estado', 'Nota'],
    ...report.rows.map((r) => {
      const p = info(r.productId);
      return [r.bale, p.name, p.sku, p.unitName, r.expected, r.counted, r.diff, money(r.unitCost), money(r.value), r.extra ? 'No venía en este bulto' : BALE_STATUS_LABEL[r.status], r.note ?? ''];
    }),
    [],
    ['Por producto'],
    ['Producto', 'SKU', 'Unidad', 'Lista de empaque', 'Contado', 'Diferencia', 'Diferencia (USD)', 'Llegó en otro bulto'],
    ...report.byProduct.map((x) => {
      const p = info(x.productId);
      return [p.name, p.sku, p.unitName, x.expected, x.counted, x.diff, money(x.value), x.moved];
    }),
    [],
    ['Total', '', '', report.expected, report.counted, report.diff, money(report.value)],
  ];
  return `\uFEFF${lines.map((l) => l.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/** Texto corto de lo que dice una descripción reconocida («Torpedo · 52 · Maduro»). */
export function describeParsed(d: ParsedDescription): string {
  return [d.vitola, d.length && d.ring ? `${d.length} × ${d.ring}` : d.ring, d.capa ? capaLabel(d.capa) : ''].filter(Boolean).join(' · ');
}
