// Locales (tiendas): el vendedor los inscribe; administración los aprueba.
import { z } from 'zod';
import type { Contract, Invoice, Movement, Photo, SaleMode, Store, StoreStatus, User } from '../data/types';
import { permitState, type PermitState } from '../domain/compliance';
import { esLocal } from '../domain/clientes';
import { vendedorDelLocal } from '../domain/equipo';
import { capasDelLocal, importeDeCapas, precioDelLocal, valorDeCapas } from '../domain/precios-local';
import { emisorPorEstado, normalizeEin } from '../domain/fiscal';
import { ciudadesDelEstado, esEstado, estadoDelLocal, etiquetaEstado, normalizarCiudad, puntoEnEEUU, separarCiudad, zipValido } from '../domain/lugares';
import { pointInMarket } from '../domain/markets';
import { invoiceBalance, isInvoiceOverdue, venceEl, vigente } from '../domain/invoices';
import { WAREHOUSE, storeLoc } from '../domain/ledger';
import { settlementBalance } from '../domain/money-rules';
import { can } from '../domain/permissions';
import { fmtMoney, round2 } from '../lib/money';
import { addDays, addDaysToDate, daysBetween, toIsoDate } from '../lib/time';
import { type Ctx, ForbiddenError, NotFoundError, ValidationError, audit, guard, mutate, notify, nowIso } from './context';
import { loadInventory } from './inventory';
import { loadMarketIndex } from './markets';

export const STORE_STATUS_LABEL: Record<StoreStatus, string> = {
  prospecto: 'Prospecto',
  contrato_enviado: 'Contrato por firmar',
  firmado: 'Firmado · por aprobar',
  activo: 'Activo',
  pausado: 'Pausado',
  cerrado: 'Cerrado',
};

export interface StoreView {
  store: Store;
  sellerName: string;
  zoneName: string;
  permit: PermitState | null;
  consignmentUnits: number;
  /** Valor de lo que tiene en consignación, a precio al local. */
  consignmentValue: number;
  /** Lo liquidado que falta pagar. */
  balanceDue: number;
  /** Lo vendido que todavía no entró en una liquidación (igual se debe). */
  unsettled: number;
  /** Facturas de venta en firme sin pagar. */
  invoiceBalance: number;
  /** Todo lo que debe el local: liquidado sin pagar + vendido sin liquidar + facturas sin pagar. */
  owedTotal: number;
  overdue: boolean;
  lastVisitAt?: string;
  sales30: number;
  pendingOrders: number;
  contractStatus?: Contract['status'];
}

/** Locales que este actor puede ver. Vendedor: los suyos. Local: el propio. */
export async function scopedStores(ctx: Ctx): Promise<Store[]> {
  if (ctx.actor.role === 'admin') {
    guard(ctx, 'store.list');
    return ctx.repo.stores.all();
  }
  if (ctx.actor.role === 'seller') {
    guard(ctx, 'store.list');
    return ctx.repo.stores.where('sellerId', ctx.actor.userId);
  }
  if (ctx.actor.role === 'store' && ctx.actor.storeId) {
    const s = await ctx.repo.stores.get(ctx.actor.storeId);
    if (!s) return [];
    guard(ctx, 'store.read', { type: 'store', store: s });
    return [s];
  }
  throw new ForbiddenError();
}

export async function loadStoreForActor(ctx: Ctx, storeId: string): Promise<Store> {
  const s = await ctx.repo.stores.get(storeId);
  if (!s) throw new NotFoundError('el local');
  guard(ctx, 'store.read', { type: 'store', store: s });
  return s;
}

export async function listStores(ctx: Ctx): Promise<StoreView[]> {
  // Las personas y el mostrador (clientes de la venta rápida) están en «Clientes», no aquí.
  const stores = (await scopedStores(ctx)).filter(esLocal);
  const ids = new Set(stores.map((s) => s.id));
  const [snap, users, zones, visits, reports, settlements, reorders, contracts, invoices] = await Promise.all([
    loadInventory(ctx),
    ctx.repo.users.all(),
    ctx.repo.zones.all(),
    ctx.repo.visits.all(),
    ctx.repo.salesReports.all(),
    ctx.repo.settlements.all(),
    ctx.repo.reorders.all(),
    ctx.repo.contracts.all(),
    ctx.repo.invoices.all().then((l) => l.filter(vigente)),
  ]);
  const now = ctx.now();
  const usersById = new Map(users.map((u) => [u.id, u]));
  const zonesById = new Map(zones.map((z) => [z.id, z]));
  const since = addDays(now, -30);
  // Los movimientos de cada local, una sola pasada (para el valor de lo que tiene en consignación).
  const movsPorLocal = new Map<string, Movement[]>();
  for (const m of snap.movements) {
    if (!m.storeId) continue;
    const xs = movsPorLocal.get(m.storeId) ?? [];
    xs.push(m);
    movsPorLocal.set(m.storeId, xs);
  }
  return stores
    .map((store) => {
      const held = snap.balances.byProduct(storeLoc(store.id));
      let units = 0;
      let value = 0;
      for (const [pid, q] of held) {
        if (q <= 0) continue;
        units += q;
        // A los precios a los que se le dejó (lo dejado sin precio guardado, al precio base de hoy).
        value += valorDeCapas(capasDelLocal(movsPorLocal.get(store.id) ?? [], store.id, pid, snap.productsById.get(pid)?.priceToStore ?? 0));
      }
      const mySettlements = settlements.filter((s) => s.storeId === store.id);
      const myInvoices = invoices.filter((i) => i.storeId === store.id);
      const balanceDue = round2(mySettlements.reduce((a, s) => a + settlementBalance(s), 0));
      const invoiceDue = round2(myInvoices.reduce((a, i) => a + invoiceBalance(i), 0));
      const overdue = mySettlements.some((s) => settlementBalance(s) > 0 && daysBetween(s.dueOn, now) > 0) || myInvoices.some((i) => isInvoiceOverdue(i, now));
      const unsettled = round2(reports.filter((r) => r.storeId === store.id && !r.settlementId).reduce((a, r) => a + r.total, 0));
      const lastVisit = visits.filter((v) => v.storeId === store.id).sort((a, b) => b.at.localeCompare(a.at))[0];
      const sales30 = round2(
        reports.filter((r) => r.storeId === store.id && r.at >= since).reduce((a, r) => a + r.total, 0) +
          myInvoices.filter((i) => i.issuedAt >= since).reduce((a, i) => a + i.subtotal, 0),
      );
      const pendingOrders = reorders.filter((r) => r.storeId === store.id && (r.status === 'enviado' || r.status === 'confirmado' || r.status === 'preparado')).length;
      const contract = contracts.filter((c) => c.storeId === store.id && c.status !== 'anulado').sort((a, b) => b.version - a.version)[0];
      return {
        store,
        sellerName: usersById.get(store.sellerId)?.name ?? '—',
        zoneName: zonesById.get(store.zoneId)?.name ?? 'Sin zona asignada',
        permit: ctx.config.requiresTobaccoPermit ? permitState(store, now) : null,
        consignmentUnits: units,
        consignmentValue: round2(value),
        balanceDue,
        unsettled,
        invoiceBalance: invoiceDue,
        owedTotal: round2(balanceDue + unsettled + invoiceDue),
        overdue,
        lastVisitAt: lastVisit?.at,
        sales30,
        pendingOrders,
        contractStatus: contract?.status,
      } satisfies StoreView;
    })
    .filter((v) => ids.has(v.store.id))
    .sort((a, b) => a.store.name.localeCompare(b.store.name, 'es'));
}

export interface ConsignmentLine {
  productId: string;
  name: string;
  sku: string;
  /** Unidad del producto (mazo, tabaco, unidad). */
  unitName: string;
  qty: number;
  /** Lo que paga el local por la próxima unidad que venda (lo más viejo primero). */
  priceToStore: number;
  suggestedRetail: number;
  /** PVP sugerido menos `priceToStore`. */
  storeEarning: number;
  /** Lo que vale todo lo que tiene, a los precios a los que se le dejó. */
  value: number;
  /** Lo que tiene, por precio (lo más viejo primero). Una sola capa si todo se le dejó al mismo precio. */
  capas: { qty: number; unitPrice: number }[];
  /** Café: lote más próximo a vencer en el local. */
  nextExpiry?: string;
  expiringQty: number;
}

export async function storeConsignment(ctx: Ctx, storeId: string): Promise<ConsignmentLine[]> {
  const store = await loadStoreForActor(ctx, storeId);
  const snap = await loadInventory(ctx);
  const movs = snap.movements.filter((m) => m.storeId === storeId || (m.to.kind === 'store' && m.to.storeId === storeId) || (m.from.kind === 'store' && m.from.storeId === storeId));
  const now = ctx.now();
  const out: ConsignmentLine[] = [];
  for (const [pid, qty] of snap.balances.byProduct(storeLoc(storeId))) {
    if (qty <= 0) continue;
    const p = snap.productsById.get(pid);
    if (!p) continue;
    let nextExpiry: string | undefined;
    let expiringQty = 0;
    for (const l of snap.balances.lots(storeLoc(storeId), pid)) {
      const lot = snap.lotsById.get(l.lotId);
      if (!lot?.bestBefore) continue;
      if (!nextExpiry || lot.bestBefore < nextExpiry) nextExpiry = lot.bestBefore;
      if (daysBetween(now, lot.bestBefore) <= 21) expiringQty += l.qty;
    }
    // A los precios a los que se le dejó; si las capas no cubren todo (no debería), lo que falta, al de hoy.
    // Al local le importa a qué precio, no con qué base: lo seguido al mismo precio va junto.
    const capas: { qty: number; unitPrice: number }[] = [];
    const sumar = (q: number, unitPrice: number) => {
      const ultima = capas[capas.length - 1];
      if (ultima && ultima.unitPrice === unitPrice) ultima.qty += q;
      else capas.push({ qty: q, unitPrice });
    };
    for (const c of capasDelLocal(movs, storeId, pid, p.priceToStore)) sumar(c.qty, c.unitPrice);
    const enCapas = capas.reduce((a, c) => a + c.qty, 0);
    if (enCapas < qty) sumar(qty - enCapas, precioDelLocal(store, p));
    const precio = capas[0]?.unitPrice ?? precioDelLocal(store, p);
    out.push({
      productId: pid,
      name: p.name,
      sku: p.sku,
      unitName: p.unitName,
      qty,
      priceToStore: precio,
      suggestedRetail: p.suggestedRetail,
      storeEarning: round2(p.suggestedRetail - precio),
      value: importeDeCapas(capas, qty, precio),
      capas,
      nextExpiry,
      expiringQty,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

const storeSchema = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre de la tienda.').max(80),
  type: z.string().trim().min(2, 'Elige el tipo de tienda.'),
  address: z.string().trim().min(5, 'Escribe la dirección.'),
  city: z.string().trim().min(2, 'Escribe la ciudad.').max(60, 'La ciudad es muy larga.'),
  /** Ronda 9 · El estado («FL», «NJ»). Sin enviar: el que tenía (o, en uno nuevo, el de antes: sale de la ciudad o del mercado). */
  state: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === '' || esEstado(v), 'Elige el estado de la lista.')
    .optional(),
  /** Código postal: 5 dígitos; vacío lo borra; sin enviar, se conserva. */
  zip: z
    .string()
    .trim()
    .refine((v) => v === '' || zipValido(v), 'El código postal tiene 5 dígitos.')
    .optional(),
  /** Vacía: «sin zona asignada» (una ciudad o un estado nuevo entra así). */
  zoneId: z.string().default(''),
  // El punto se revisa contra el área de su mercado (validateLocation).
  lat: z.number({ error: 'Ubica la tienda en el mapa.' }),
  lng: z.number({ error: 'Ubica la tienda en el mapa.' }),
  /** Mercado (Miami, Houston…). Si falta, el de la zona. */
  marketId: z.string().optional(),
  // Un prospecto se guarda con lo que se sepa (se completa en la visita); al pasar de prospecto,
  // encargado y teléfono hacen falta (ver `validateRequired`).
  managerName: z.string().trim().max(80).default(''),
  phone: z
    .string()
    .trim()
    .default('')
    .refine((v) => v === '' || /^[0-9 ()+.-]{7,20}$/.test(v), 'Escribe un teléfono válido.'),
  email: z.union([z.literal(''), z.string().trim().email('Escribe un correo válido.')]),
  hours: z.string().trim().max(120).default(''),
  notes: z.string().trim().max(500).default(''),
  sellerId: z.string().optional(),
  tobaccoPermit: z
    .object({
      number: z.string().trim(),
      expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige la fecha de vencimiento del permiso.'),
      /** Quién lo emite (Florida DBPR, Texas Comptroller…). */
      issuer: z.string().trim().max(60).optional(),
    })
    .optional(),
  /** Tax ID (EIN): vacío lo borra; sin enviar, se conserva. */
  taxId: z.string().trim().max(12).optional(),
  /** Certificado de reventa: null lo borra; sin enviar, se conserva. */
  resaleCert: z
    .object({
      number: z.string().trim().min(4, 'Escribe el número del certificado de reventa.').max(40),
      expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige la fecha de vencimiento del certificado.'),
    })
    .nullable()
    .optional(),
  /** Ronda 3: cómo compra (solo administración). Si no viene, no cambia. */
  terms: z
    .object({
      saleMode: z.enum(['consignacion', 'firme']),
      creditDays: z.number().int('Los días de crédito son un número entero.').min(0, 'Los días de crédito no pueden ser negativos.').max(120, 'Máximo 120 días de crédito.').default(0),
      priceListId: z.string().optional(),
    })
    .optional(),
});
export type StoreInput = z.input<typeof storeSchema>;
export type StoreTerms = z.input<typeof storeSchema>['terms'];

function validatePermit(ctx: Ctx, data: z.output<typeof storeSchema>, status: StoreStatus): void {
  if (!ctx.config.requiresTobaccoPermit) return;
  const number = data.tobaccoPermit?.number ?? '';
  // Un prospecto puede no tener el permiso todavía: se pide antes del contrato (contracts.ts).
  if (status === 'prospecto' && number === '') return;
  if (number.length < 4) {
    throw new ValidationError('En tabaco hay que registrar el número del permiso de venta de tabaco del local.');
  }
}

/**
 * Lo que hace falta según el estado. Un prospecto se guarda con lo que se sepa (el recorrido lo
 * completa en la visita); un local que ya pasó de prospecto necesita encargado, teléfono y permiso.
 */
function validateRequired(ctx: Ctx, data: z.output<typeof storeSchema>, status: StoreStatus): void {
  if (status !== 'prospecto') {
    if (data.managerName.length < 3) throw new ValidationError('Escribe el nombre del encargado.');
    if (data.phone === '') throw new ValidationError('Escribe un teléfono válido.');
  }
  validatePermit(ctx, data, status);
}

/**
 * Lo que le falta a un prospecto para el contrato o para activarse (encargado, teléfono y, en tabaco,
 * el permiso), o null si está completo.
 */
export function faltaParaFormalizar(ctx: Ctx, store: Pick<Store, 'managerName' | 'phone' | 'tobaccoPermit'>): string | null {
  if (store.managerName.trim().length < 3) return 'el nombre del encargado';
  if (!store.phone.trim()) return 'el teléfono';
  if (ctx.config.requiresTobaccoPermit && permitState(store, ctx.now()) === 'sin_permiso') return 'el permiso de venta de tabaco';
  return null;
}

/** Tax ID normalizado («12-3456789»), vacío para borrarlo o undefined para conservarlo. */
function parseTaxId(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  if (raw.trim() === '') return '';
  const ein = normalizeEin(raw);
  if (!ein) throw new ValidationError('El Tax ID (EIN) tiene 9 dígitos: NN-NNNNNNN.');
  return ein;
}

/**
 * El mercado del local y que el punto tenga sentido. Con zona: el mercado de la zona y el punto en su
 * área (como siempre). Sin zona (una ciudad o un estado nuevo): el mercado elegido (o el primero) y el
 * punto en EE. UU.; no falla por quedar lejos del mercado.
 */
async function resolveLocation(ctx: Ctx, data: z.output<typeof storeSchema>): Promise<string> {
  const idx = await loadMarketIndex(ctx);
  const elegido = data.marketId && idx.markets.some((m) => m.id === data.marketId) ? data.marketId : undefined;
  if (!data.zoneId) {
    if (!puntoEnEEUU(data.lat, data.lng)) throw new ValidationError('El punto queda fuera de Estados Unidos: búscalo otra vez o toca el mapa donde está la tienda.');
    return elegido ?? idx.markets[0]!.id;
  }
  const zone = idx.zonesById.get(data.zoneId);
  if (!zone) throw new ValidationError('Esa zona ya no existe: elige otra o deja «Sin zona asignada».');
  const zoneMarket = idx.zoneMarket(zone);
  const marketId = elegido ?? zoneMarket;
  if (marketId !== zoneMarket) throw new ValidationError('La zona elegida es de otro mercado.');
  const market = idx.markets.find((m) => m.id === marketId)!;
  if (!pointInMarket(market, data.lat, data.lng)) {
    throw new ValidationError(
      `${market.id === 'miami' ? 'El punto queda fuera del sur de Florida' : `El punto queda lejos de ${market.name}`}: si la tienda es de otra ciudad o estado, deja «Sin zona asignada».`,
    );
  }
  return marketId;
}

/**
 * Ronda 9 · La ciudad, el estado y el código postal que se guardan. Si la ciudad no se tocó (al editar),
 * se queda exactamente como estaba. Si es nueva o cambió: se recorta, se arregla la mayúscula y, si ya
 * hay una igual en ese estado, se usa esa. «Newark, NJ» en la ciudad pone el estado (si no choca).
 */
async function resolverLugar(ctx: Ctx, data: z.output<typeof storeSchema>, prev?: Store): Promise<Pick<Store, 'city' | 'state' | 'zip'>> {
  const elegido = data.state || undefined;
  const sinTocar = prev !== undefined && data.city === prev.city.trim();
  const { ciudad, estado: enTexto, zip: zipEnTexto } = separarCiudad(data.city);
  if (enTexto && elegido && enTexto !== elegido) {
    throw new ValidationError(`La ciudad dice ${enTexto} pero el estado elegido es ${etiquetaEstado(elegido)}: deja uno solo.`);
  }
  const state = elegido ?? (sinTocar ? prev.state : (enTexto ?? prev?.state));
  const zipElegido = data.zip === undefined ? prev?.zip : data.zip || undefined;
  if (sinTocar) return { city: prev.city, state, zip: zipElegido };
  // «Spring, TX 77373» escrito en la ciudad: el código postal pasa a su campo si no se escribió otro.
  const zip = zipElegido ?? zipEnTexto;
  const enEstado = state ?? estadoDelLocal({ city: data.city, marketId: data.marketId ?? prev?.marketId });
  const conocidas = ciudadesDelEstado((await ctx.repo.stores.all()).filter((s) => s.id !== prev?.id), enEstado);
  const city = normalizarCiudad(enTexto ? ciudad : data.city, conocidas);
  if (city.length < 2) throw new ValidationError('Escribe la ciudad.');
  return { city, state, zip };
}

/** Pone ciudad, estado y código postal (los que faltan se quitan). */
function conLugar(store: Store, lugar: Pick<Store, 'city' | 'state' | 'zip'>): Store {
  const next: Store = { ...store, city: lugar.city, state: lugar.state, zip: lugar.zip };
  if (!next.state) delete next.state;
  if (!next.zip) delete next.zip;
  return next;
}

function permitFrom(ctx: Ctx, data: z.output<typeof storeSchema>, estado: string, prev?: Store): Store['tobaccoPermit'] {
  if (!ctx.config.requiresTobaccoPermit || !data.tobaccoPermit || data.tobaccoPermit.number === '') return undefined;
  // Fuera de Florida y Texas no se inventa quién lo emite: si no se escribió, queda sin emisor.
  const issuer = data.tobaccoPermit.issuer || prev?.tobaccoPermit?.issuer || emisorPorEstado(estado);
  return { number: data.tobaccoPermit.number, expiresOn: data.tobaccoPermit.expiresOn, ...(issuer ? { issuer } : {}) };
}

/** Aplica Tax ID y certificado de reventa: lo que no se envió se conserva. */
function withFiscal(store: Store, data: z.output<typeof storeSchema>): Store {
  const next = { ...store };
  const taxId = parseTaxId(data.taxId);
  if (taxId !== undefined) {
    if (taxId) next.taxId = taxId;
    else delete next.taxId;
  }
  if (data.resaleCert !== undefined) {
    if (data.resaleCert) next.resaleCert = { number: data.resaleCert.number, expiresOn: data.resaleCert.expiresOn };
    else delete next.resaleCert;
  }
  return next;
}

export const SALE_MODE_LABEL: Record<SaleMode, string> = {
  consignacion: 'Consignación',
  firme: 'Compra en firme (mayoreo)',
};

/**
 * Condiciones de compra (consignación o en firme, días de crédito y lista de precios). Solo
 * administración; un local con producto en consignación no pasa a firme hasta devolverlo o venderlo.
 */
async function applyTerms(ctx: Ctx, store: Store, terms: z.output<typeof storeSchema>['terms']): Promise<boolean> {
  if (!terms) return false;
  const mode = terms.saleMode;
  const creditDays = mode === 'firme' ? terms.creditDays : undefined;
  const priceListId = terms.priceListId || undefined;
  const changed = (store.saleMode ?? 'consignacion') !== mode || store.creditDays !== creditDays || store.priceListId !== priceListId;
  if (!changed) return false;
  guard(ctx, 'store.terms');
  if (priceListId) {
    const list = await ctx.repo.priceLists.get(priceListId);
    if (!list || !list.active) throw new ValidationError('Elige una lista de precios activa.');
  }
  if (mode === 'firme' && (store.saleMode ?? 'consignacion') !== 'firme') {
    const snap = await loadInventory(ctx);
    const units = [...snap.balances.byProduct(storeLoc(store.id)).values()].reduce((a, b) => a + Math.max(0, b), 0);
    if (units > 0) throw new ValidationError(`${store.name} tiene ${units} unidades en consignación. Regístralas como devolución (o como venta) antes de pasarlo a compra en firme.`);
  }
  store.saleMode = mode;
  store.creditDays = creditDays;
  store.priceListId = priceListId;
  return true;
}

/** Ronda 9 · Ciudad, estado y mercado de los locales que ve quien pregunta (para sugerir ciudades). */
export async function lugaresConocidos(ctx: Ctx): Promise<Pick<Store, 'city' | 'state' | 'zip' | 'clase' | 'marketId'>[]> {
  guard(ctx, 'store.list');
  return (await ctx.repo.stores.all()).filter((s) => !s.clase).map((s) => ({ city: s.city, state: s.state, zip: s.zip, marketId: s.marketId }));
}

export async function registerStore(ctx: Ctx, input: StoreInput): Promise<Store> {
  guard(ctx, 'store.create');
  const data = storeSchema.parse(input);
  validateRequired(ctx, data, 'prospecto');
  parseTaxId(data.taxId);
  return mutate(ctx, async () => {
    // El vendedor: el responsable de la zona; quien registra (si es vendedor) o el que eligió
    // Administración, como excepción si no es el responsable.
    const zone = data.zoneId ? await ctx.repo.zones.get(data.zoneId) : undefined;
    const elegido = ctx.actor.role === 'seller' ? ctx.actor.userId : data.sellerId || undefined;
    const { sellerId, fijo } = vendedorDelLocal(zone, elegido);
    if (!sellerId) throw new ValidationError(zone ? `La zona ${zone.name} no tiene vendedor responsable: elige el vendedor.` : 'Sin zona asignada: elige el vendedor responsable.');
    const seller = await ctx.repo.users.get(sellerId);
    if (!seller || seller.role !== 'seller') throw new ValidationError('El vendedor no existe en esta línea.');
    const marketId = await resolveLocation(ctx, data);
    const lugar = await resolverLugar(ctx, { ...data, marketId });
    const at = nowIso(ctx);
    const base: Store = {
      id: ctx.newId('loc'),
      name: data.name,
      type: data.type,
      address: data.address,
      city: data.city,
      zoneId: data.zoneId,
      lat: data.lat,
      lng: data.lng,
      managerName: data.managerName,
      phone: data.phone,
      email: data.email,
      hours: data.hours,
      sellerId,
      ...(fijo ? { sellerFijo: true } : {}),
      status: 'prospecto',
      tobaccoPermit: permitFrom(ctx, data, estadoDelLocal({ ...lugar, marketId })),
      marketId,
      notes: data.notes,
      createdAt: at,
      createdBy: ctx.actor.userId,
      statusHistory: [{ status: 'prospecto', at, by: ctx.actor.userId }],
    };
    const store = withFiscal(conLugar(base, lugar), data);
    if (!store.tobaccoPermit) delete store.tobaccoPermit;
    if (ctx.actor.role === 'admin') await applyTerms(ctx, store, data.terms);
    await ctx.repo.stores.put(store);
    await audit(ctx, 'local.registrar', 'store', store.id, `Tienda registrada: ${store.name} (${store.city})`);
    await notify(ctx, 'admins', 'local_por_aprobar', `Tienda nueva: ${store.name}`, `${seller.name} la registró como prospecto en ${store.city}.`, `/${ctx.line}/locales/${store.id}`);
    return store;
  });
}

export async function updateStore(ctx: Ctx, storeId: string, input: StoreInput): Promise<Store> {
  const data = storeSchema.parse(input);
  parseTaxId(data.taxId);
  return mutate(ctx, async () => {
    const s = await ctx.repo.stores.get(storeId);
    if (!s) throw new NotFoundError('el local');
    guard(ctx, 'store.update', { type: 'store', store: s });
    validateRequired(ctx, data, s.status);
    const marketId = await resolveLocation(ctx, data);
    const lugar = await resolverLugar(ctx, { ...data, marketId }, s);
    // Administración elige el vendedor («el de la zona» o uno a mano). Quien no es Administración
    // no lo cambia; si mueve el local a una zona de otro responsable, el local queda como excepción.
    const zone = data.zoneId ? await ctx.repo.zones.get(data.zoneId) : undefined;
    const asignado = ctx.actor.role === 'admin' ? vendedorDelLocal(zone, data.sellerId || undefined, s) : { sellerId: s.sellerId, fijo: Boolean(zone?.sellerId && zone.sellerId !== s.sellerId) };
    const sellerId = asignado.sellerId ?? s.sellerId;
    if (sellerId !== s.sellerId) {
      const seller = await ctx.repo.users.get(sellerId);
      if (!seller || seller.role !== 'seller') throw new ValidationError('El vendedor no existe en esta línea.');
    }
    const next: Store = withFiscal(conLugar({
      ...s,
      name: data.name,
      type: data.type,
      address: data.address,
      city: data.city,
      zoneId: data.zoneId,
      lat: data.lat,
      lng: data.lng,
      managerName: data.managerName,
      phone: data.phone,
      email: data.email,
      hours: data.hours,
      notes: data.notes,
      tobaccoPermit: permitFrom(ctx, data, estadoDelLocal({ ...lugar, marketId }), s),
      marketId,
      sellerId,
      sellerFijo: asignado.fijo || undefined,
    }, lugar), data);
    if (!next.tobaccoPermit) delete next.tobaccoPermit;
    if (!next.sellerFijo) delete next.sellerFijo;
    const termsChanged = ctx.actor.role === 'admin' ? await applyTerms(ctx, next, data.terms) : false;
    await ctx.repo.stores.put(next);
    await audit(ctx, 'local.editar', 'store', s.id, `Datos de ${next.name} actualizados`);
    if (termsChanged) {
      const how = next.saleMode === 'firme' ? `en firme, ${next.creditDays ? `a crédito ${next.creditDays} días` : 'de contado'}` : 'en consignación';
      await audit(ctx, 'local.condiciones', 'store', s.id, `${next.name} compra ${how}`);
    }
    return next;
  });
}

const TRANSITIONS: Record<StoreStatus, StoreStatus[]> = {
  prospecto: ['cerrado'],
  contrato_enviado: ['cerrado'],
  firmado: ['activo', 'cerrado'],
  activo: ['pausado', 'cerrado'],
  pausado: ['activo', 'cerrado'],
  cerrado: ['prospecto'],
};

export function allowedTransitions(status: StoreStatus): StoreStatus[] {
  return TRANSITIONS[status];
}

/** Un local que compra en firme no firma contrato de consignación: administración lo aprueba directo. */
export function transitionsFor(store: Pick<Store, 'status' | 'saleMode'>): StoreStatus[] {
  const base = TRANSITIONS[store.status];
  if (store.saleMode === 'firme' && (store.status === 'prospecto' || store.status === 'contrato_enviado')) return ['activo', ...base];
  return base;
}

/** Administración aprueba (activa), pausa, cierra o reabre un local. */
export async function setStoreStatus(ctx: Ctx, storeId: string, status: StoreStatus, note = ''): Promise<void> {
  guard(ctx, 'store.approve');
  await mutate(ctx, async () => {
    const s = await ctx.repo.stores.get(storeId);
    if (!s) throw new NotFoundError('el local');
    if (!transitionsFor(s).includes(status)) {
      throw new ValidationError(`Un local «${STORE_STATUS_LABEL[s.status]}» no puede pasar a «${STORE_STATUS_LABEL[status]}».`);
    }
    // Un prospecto que compra en firme se activa sin contrato: tiene que tener lo que pide el contrato.
    if (status === 'activo' && (s.status === 'prospecto' || s.status === 'contrato_enviado')) {
      const falta = faltaParaFormalizar(ctx, s);
      if (falta) throw new ValidationError(`Antes de activarlo, completa ${falta} en los datos del local.`);
    }
    if (status === 'cerrado') {
      const snap = await loadInventory(ctx);
      const units = [...snap.balances.byProduct(storeLoc(s.id)).values()].reduce((a, b) => a + Math.max(0, b), 0);
      if (units > 0) throw new ValidationError(`${s.name} todavía tiene ${units} unidades en consignación. Regístralas como devolución antes de cerrarlo.`);
    }
    await applyStoreStatus(ctx, s, status, note);
  });
}

/** Cambia el estado y, al activar, crea la cuenta del local si no la tiene. Uso interno. */
export async function applyStoreStatus(ctx: Ctx, s: Store, status: StoreStatus, note = ''): Promise<void> {
  const at = nowIso(ctx);
  s.status = status;
  s.statusHistory.push({ status, at, by: ctx.actor.userId });
  if (status === 'activo' && !s.approvedAt) s.approvedAt = at;
  await ctx.repo.stores.put(s);
  if (status === 'activo') {
    const existing = await ctx.repo.users.where('storeId', s.id);
    if (existing.length === 0) {
      const user: User = {
        id: ctx.newId('usr'),
        role: 'store',
        name: s.managerName,
        email: s.email,
        phone: s.phone,
        zoneId: s.zoneId,
        storeId: s.id,
        active: true,
        createdAt: at,
      };
      await ctx.repo.users.put(user);
    }
    await notify(
      ctx,
      [s.sellerId],
      'local_por_aprobar',
      `${s.name} quedó activo`,
      s.saleMode === 'firme' ? 'Ya le puedes tomar pedidos en firme.' : 'Ya puedes colocarle producto en consignación.',
      `/${ctx.line}/locales/${s.id}`,
    );
  }
  await audit(ctx, `local.${status}`, 'store', s.id, `${s.name}: ${STORE_STATUS_LABEL[status]}${note ? ` (${note})` : ''}`);
}

export async function setFacadePhoto(ctx: Ctx, storeId: string, photo: Omit<Photo, 'id' | 'ownerType' | 'ownerId' | 'createdAt'>): Promise<void> {
  await mutate(ctx, async () => {
    const s = await ctx.repo.stores.get(storeId);
    if (!s) throw new NotFoundError('el local');
    guard(ctx, 'store.update', { type: 'store', store: s });
    const id = ctx.newId('pho');
    await ctx.repo.photos.put({ ...photo, id, ownerType: 'store', ownerId: storeId, createdAt: nowIso(ctx) });
    if (s.facadePhotoId) await ctx.repo.photos.remove(s.facadePhotoId);
    s.facadePhotoId = id;
    await ctx.repo.stores.put(s);
    await audit(ctx, 'local.foto', 'store', s.id, `Foto de fachada de ${s.name}`);
  });
}

export async function getStorePhoto(ctx: Ctx, storeId: string): Promise<Photo | undefined> {
  const s = await loadStoreForActor(ctx, storeId);
  return s.facadePhotoId ? ctx.repo.photos.get(s.facadePhotoId) : undefined;
}

/** Vendedores de la línea (para elegir responsable). Solo nombre y zona. */
export async function listSellers(ctx: Ctx): Promise<Pick<User, 'id' | 'name' | 'zoneId'>[]> {
  if (!can(ctx.actor, 'user.read', ctx.line) && ctx.actor.role !== 'seller') throw new ForbiddenError();
  const sellers = await ctx.repo.users.where('role', 'seller');
  const visible = ctx.actor.role === 'seller' ? sellers.filter((s) => s.id === ctx.actor.userId) : sellers;
  return visible.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, zoneId: s.zoneId }));
}

export async function listZones(ctx: Ctx) {
  guard(ctx, 'product.read');
  return ctx.repo.zones.all();
}

/** El almacén aparece en el mapa de todos los que ven mapa. */
export async function warehouseStockUnits(ctx: Ctx): Promise<number> {
  const snap = await loadInventory(ctx);
  return [...snap.balances.byProduct(WAREHOUSE).values()].reduce((a, b) => a + b, 0);
}

export interface StoreDebt {
  /** Liquidado y sin pagar. */
  settled: number;
  /** Vendido y todavía sin liquidar: se debe igual, pero aún no vence. */
  unsettled: number;
  /** Facturas de venta en firme sin pagar. */
  invoices: number;
  /** Cuántas facturas tienen saldo. */
  openInvoices: number;
  total: number;
  overdue: number;
  /** Próximo vencimiento (de lo liquidado o de una factura). */
  nextDueOn?: string;
  /** Cuándo se liquida lo vendido que falta. */
  nextSettlementOn?: string;
}

/** Lo que debe un local, completo: lo liquidado sin pagar, lo vendido sin liquidar y las facturas sin pagar. */
export async function storeDebt(ctx: Ctx, storeId: string): Promise<StoreDebt> {
  const store = await loadStoreForActor(ctx, storeId);
  guard(ctx, 'settlement.read', { type: 'store', store });
  const [settlements, reports, settings, invoices] = await Promise.all([
    ctx.repo.settlements.where('storeId', storeId),
    ctx.repo.salesReports.where('storeId', storeId),
    ctx.repo.settings.get('settings'),
    ctx.repo.invoices.where('storeId', storeId).then((l) => l.filter(vigente)),
  ]);
  const now = ctx.now();
  const open = settlements.filter((s) => settlementBalance(s) > 0);
  const settled = round2(open.reduce((a, s) => a + settlementBalance(s), 0));
  const pending = reports.filter((r) => !r.settlementId);
  const unsettled = round2(pending.reduce((a, r) => a + r.total, 0));
  const openInv: Invoice[] = invoices.filter((i) => invoiceBalance(i) > 0);
  const invoiceDue = round2(openInv.reduce((a, i) => a + invoiceBalance(i), 0));
  const overdue = round2(
    open.filter((s) => daysBetween(s.dueOn, now) > 0).reduce((a, s) => a + settlementBalance(s), 0) +
      openInv.filter((i) => isInvoiceOverdue(i, now)).reduce((a, i) => a + invoiceBalance(i), 0),
  );
  const last = [...settlements].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))[0];
  const base = last?.issuedAt ?? pending.map((r) => r.at).sort()[0];
  const every = settings?.settlementEveryDays ?? 15;
  return {
    settled,
    unsettled,
    invoices: invoiceDue,
    openInvoices: openInv.length,
    total: round2(settled + unsettled + invoiceDue),
    overdue,
    nextDueOn: [...open.map((s) => s.dueOn), ...openInv.map((i) => venceEl(i))].sort()[0],
    nextSettlementOn: pending.length && base ? addDaysToDate(toIsoDate(base), every) : undefined,
  };
}

// ---------- Precios de cada local ----------

/**
 * Pone (o quita, con `null`) el precio de este local para cada producto: lo que el local paga por
 * unidad. Nunca menos que el precio base del producto. Administración o el vendedor del local. Lo
 * que ya está en el local en consignación sigue al precio con que se dejó: el precio nuevo vale para
 * lo que se entregue después (y para las ventas en firme desde ahora).
 */
export interface PrecioDelLocalFila {
  productId: string;
  name: string;
  unitName: string;
  /** Precio base del producto, por unidad. */
  base: number;
  /** PVP sugerido: por encima, el local pierde si lo vende a ese precio. */
  pvp: number;
  /** El precio propio de este local, si tiene (si no, paga el base). */
  precio?: number;
}

export interface PreciosDelLocal {
  filas: PrecioDelLocalFila[];
  /** Nombre del vendedor del local. */
  vendedor?: string;
  /** Su vendedor gana la diferencia entre lo que cobra y el precio base. */
  diferencia: boolean;
  /** Consignación con contrato firmado: el anexo tiene los precios de cuando firmó. */
  contratoFirmado: boolean;
}

/**
 * Los precios de un local, producto por producto, con el base al lado. Solo Administración y el
 * vendedor del local (la cuenta del local nunca ve el precio base).
 */
export async function preciosDelLocal(ctx: Ctx, storeId: string): Promise<PreciosDelLocal> {
  const s = await loadStoreForActor(ctx, storeId);
  const esSuVendedor = ctx.actor.role === 'seller' && s.sellerId === ctx.actor.userId;
  if (ctx.actor.role !== 'admin' && !esSuVendedor) throw new ForbiddenError('Solo Administración o el vendedor del local ven sus precios.');
  const [products, seller, contracts] = await Promise.all([ctx.repo.products.all(), ctx.repo.users.get(s.sellerId), ctx.repo.contracts.where('storeId', s.id)]);
  const filas = products
    .filter((p) => p.active || s.precios?.[p.id] !== undefined)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .map((p) => {
      const propio = s.precios?.[p.id];
      return { productId: p.id, name: p.name, unitName: p.unitName, base: round2(p.priceToStore), pvp: round2(p.suggestedRetail), precio: propio !== undefined && propio >= p.priceToStore ? propio : undefined };
    });
  return {
    filas,
    vendedor: seller?.name,
    diferencia: seller?.commissionOverride?.type === 'diferencia',
    contratoFirmado: s.saleMode !== 'firme' && contracts.some((c) => c.status === 'firmado'),
  };
}

export async function guardarPreciosDelLocal(ctx: Ctx, storeId: string, cambios: Record<string, number | null>): Promise<Store> {
  return mutate(ctx, async () => {
    const s = await ctx.repo.stores.get(storeId);
    if (!s) throw new NotFoundError('el local');
    guard(ctx, 'store.update', { type: 'store', store: s });
    if (ctx.actor.role !== 'admin' && ctx.actor.role !== 'seller') throw new ForbiddenError('Solo Administración o el vendedor del local ponen sus precios.');
    const productos = new Map((await ctx.repo.products.all()).map((p) => [p.id, p]));
    const precios: Record<string, number> = { ...(s.precios ?? {}) };
    const cambiados: string[] = [];
    for (const [pid, valor] of Object.entries(cambios)) {
      const p = productos.get(pid);
      if (!p) throw new NotFoundError('el producto');
      if (valor === null || !Number.isFinite(valor)) {
        if (pid in precios) {
          delete precios[pid];
          cambiados.push(`${p.name}: el precio base`);
        }
        continue;
      }
      if (valor < p.priceToStore) {
        throw new ValidationError(`${p.name}: el precio no puede ser menor que el precio base (${fmtMoney(p.priceToStore)}).`);
      }
      const precio = round2(valor);
      if (precios[pid] !== precio) {
        precios[pid] = precio;
        cambiados.push(`${p.name}: ${fmtMoney(precio)} (base ${fmtMoney(p.priceToStore)})`);
      }
    }
    const next: Store = { ...s, precios };
    if (Object.keys(precios).length === 0) delete next.precios;
    await ctx.repo.stores.put(next);
    if (cambiados.length) await audit(ctx, 'local.precios', 'store', s.id, `Precios de ${s.name}: ${cambiados.join('; ')}`);
    return next;
  });
}
