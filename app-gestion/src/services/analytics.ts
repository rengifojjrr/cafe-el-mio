// Contabilidad por línea (nunca mezclada), rentabilidad, reportes y datos del mapa.
import type { Invoice, Market, Product, Store } from '../data/types';
import { CLASE_PLURAL, type ClaseCliente, claseDe, esLocal } from '../domain/clientes';
import { invoiceBalance, isInvoiceOverdue, vigente } from '../domain/invoices';
import { WAREHOUSE, storeLoc } from '../domain/ledger';
import { aging, settlementBalance } from '../domain/money-rules';
import { capasDelLocal, valorDeCapas } from '../domain/precios-local';
import { round2 } from '../lib/money';
import { addDays, daysBetween, monthKey, toIsoDate } from '../lib/time';
import { type Ctx, guard, getSettings } from './context';
import { loadInventory } from './inventory';
import { loadMarketIndex } from './markets';
import { distributionShares } from './routes';
import { scopedStores } from './stores';

export interface PnlMonth {
  month: string;
  /** Ventas totales: consignación (a precio al local) + en firme (facturas, sin impuesto). */
  revenue: number;
  cogs: number;
  commissions: number;
  shrink: number;
  /** Costo de distribución: los repartos terminados del mes (km, chofer y peajes). */
  distribution: number;
  grossMargin: number;
  units: number;
  /** Consignación: lo vendido que reportan los locales. */
  revenueConsignment: number;
  cogsConsignment: number;
  commissionsConsignment: number;
  marginConsignment: number;
  /** Venta en firme: facturas (entregas firmadas y ventas rápidas), sin el impuesto. */
  revenueFirm: number;
  /** Lo mismo, por clase de cliente: a locales, a personas y en el almacén (mostrador). */
  revenueFirmLocales: number;
  revenueFirmPersonas: number;
  revenueFirmAlmacen: number;
  cogsFirm: number;
  commissionsFirm: number;
  marginFirm: number;
}

async function loadMoney(ctx: Ctx) {
  const [reports, commissions, returns, settlements, payments, stores, users, zones, reorders, unmet, invoices] = await Promise.all([
    ctx.repo.salesReports.all(),
    ctx.repo.commissions.all(),
    ctx.repo.returns.all(),
    ctx.repo.settlements.all(),
    ctx.repo.payments.all(),
    ctx.repo.stores.all(),
    ctx.repo.users.all(),
    ctx.repo.zones.all(),
    ctx.repo.reorders.all(),
    ctx.repo.unmetDemand.all(),
    ctx.repo.invoices.all(),
  ]);
  // Una venta anulada no cuenta, y lo que se había cobrado de ella se devolvió.
  const anuladas = new Set(invoices.filter((i) => !vigente(i)).map((i) => i.id));
  return {
    reports,
    commissions,
    returns,
    settlements,
    // Un pago anulado (ronda 8) tampoco cuenta.
    payments: payments.filter((p) => !p.anulado && (!p.invoiceId || !anuladas.has(p.invoiceId))),
    stores,
    users,
    zones,
    reorders,
    unmet,
    invoices: invoices.filter(vigente),
  };
}

/** Estado de resultados por mes: ventas (en consignación y en firme), costo por lote, comisiones y mermas. */
export async function pnlByMonth(ctx: Ctx, months = 4): Promise<PnlMonth[]> {
  guard(ctx, 'accounting.read');
  const [{ reports, commissions, returns, invoices, stores }, dist] = await Promise.all([loadMoney(ctx), distributionShares(ctx)]);
  const storesById = new Map(stores.map((s) => [s.id, s]));
  return computePnl(
    reports,
    commissions,
    returns,
    ctx.now(),
    months,
    invoices,
    dist.shares.map((s) => ({ at: s.date, amount: s.cost })),
    (storeId) => claseDe(storesById.get(storeId)),
  );
}

export function computePnl(
  reports: Awaited<ReturnType<typeof loadMoney>>['reports'],
  commissions: Awaited<ReturnType<typeof loadMoney>>['commissions'],
  returns: Awaited<ReturnType<typeof loadMoney>>['returns'],
  now: Date,
  months: number,
  invoices: readonly Invoice[] = [],
  /** Costo de distribución por fecha (repartos terminados). */
  distribution: readonly { at: string; amount: number }[] = [],
  /** La clase de cliente de cada factura (sin dato: local). */
  claseDeCliente: (storeId: string) => ClaseCliente = () => 'local',
): PnlMonth[] {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(15);
    d.setUTCMonth(d.getUTCMonth() - i);
    keys.push(monthKey(d));
  }
  const empty = (month: string) => ({
    month,
    revenue: 0,
    cogs: 0,
    commissions: 0,
    shrink: 0,
    distribution: 0,
    grossMargin: 0,
    units: 0,
    revenueConsignment: 0,
    cogsConsignment: 0,
    commissionsConsignment: 0,
    marginConsignment: 0,
    revenueFirm: 0,
    revenueFirmLocales: 0,
    revenueFirmPersonas: 0,
    revenueFirmAlmacen: 0,
    cogsFirm: 0,
    commissionsFirm: 0,
    marginFirm: 0,
  });
  const rows = new Map(keys.map((k) => [k, empty(k)]));
  for (const r of reports) {
    const row = rows.get(monthKey(r.at));
    if (!row) continue;
    for (const l of r.lines) {
      row.revenueConsignment += l.qty * l.unitPrice;
      row.cogsConsignment += l.cost;
      row.units += l.qty;
    }
  }
  for (const inv of invoices) {
    const row = rows.get(monthKey(inv.issuedAt));
    if (!row) continue;
    row.revenueFirm += inv.subtotal;
    const clase = claseDeCliente(inv.storeId);
    if (clase === 'persona') row.revenueFirmPersonas += inv.subtotal;
    else if (clase === 'almacen') row.revenueFirmAlmacen += inv.subtotal;
    else row.revenueFirmLocales += inv.subtotal;
    for (const l of inv.lines) {
      row.cogsFirm += l.cost;
      row.units += l.qty;
    }
  }
  for (const c of commissions) {
    const row = rows.get(monthKey(c.accruedAt));
    if (!row) continue;
    if (c.invoiceId) row.commissionsFirm += c.amount;
    else row.commissionsConsignment += c.amount;
  }
  for (const x of returns) {
    if (x.kind !== 'merma') continue;
    const row = rows.get(monthKey(x.at));
    if (row) row.shrink += x.cost;
  }
  for (const d of distribution) {
    // Una fecha sin hora (la del reparto) es de ese día en Miami.
    const row = rows.get(d.at.length === 10 ? d.at.slice(0, 7) : monthKey(d.at));
    if (row) row.distribution += d.amount;
  }
  return [...rows.values()].map((r) => {
    const revenue = r.revenueConsignment + r.revenueFirm;
    const cogs = r.cogsConsignment + r.cogsFirm;
    const commissions = r.commissionsConsignment + r.commissionsFirm;
    return {
      ...r,
      revenue: round2(revenue),
      cogs: round2(cogs),
      commissions: round2(commissions),
      shrink: round2(r.shrink),
      distribution: round2(r.distribution),
      grossMargin: round2(revenue - cogs - commissions - r.shrink - r.distribution),
      revenueConsignment: round2(r.revenueConsignment),
      cogsConsignment: round2(r.cogsConsignment),
      commissionsConsignment: round2(r.commissionsConsignment),
      marginConsignment: round2(r.revenueConsignment - r.cogsConsignment - r.commissionsConsignment),
      revenueFirmLocales: round2(r.revenueFirmLocales),
      revenueFirmPersonas: round2(r.revenueFirmPersonas),
      revenueFirmAlmacen: round2(r.revenueFirmAlmacen),
      revenueFirm: round2(r.revenueFirm),
      cogsFirm: round2(r.cogsFirm),
      commissionsFirm: round2(r.commissionsFirm),
      marginFirm: round2(r.revenueFirm - r.cogsFirm - r.commissionsFirm),
    };
  });
}

export interface Valuation {
  warehouseUnits: number;
  warehouseCost: number;
  consignmentUnits: number;
  consignmentCost: number;
  consignmentAtStorePrice: number;
  byProduct: { productId: string; name: string; warehouse: number; consignment: number; cost: number }[];
  byStore: { storeId: string; name: string; units: number; cost: number }[];
}

/** Inventario valorado al costo de cada lote. Lo que está en locales sigue siendo de la empresa. */
export async function inventoryValuation(ctx: Ctx): Promise<Valuation> {
  guard(ctx, 'accounting.read');
  const [snap, stores] = await Promise.all([loadInventory(ctx), ctx.repo.stores.all()]);
  const storesById = new Map(stores.map((s) => [s.id, s]));
  const v: Valuation = {
    warehouseUnits: 0,
    warehouseCost: 0,
    consignmentUnits: 0,
    consignmentCost: 0,
    consignmentAtStorePrice: 0,
    byProduct: [],
    byStore: [],
  };
  const prod = new Map<string, { productId: string; name: string; warehouse: number; consignment: number; cost: number }>();
  const st = new Map<string, { storeId: string; name: string; units: number; cost: number }>();
  const enLocales = new Set<string>();
  for (const e of snap.balances.entries()) {
    if (e.qty <= 0) continue;
    const lot = snap.lotsById.get(e.lotId);
    const p = snap.productsById.get(e.productId);
    const cost = e.qty * (lot?.unitCost ?? p?.cost ?? 0);
    const pr = prod.get(e.productId) ?? { productId: e.productId, name: p?.name ?? e.productId, warehouse: 0, consignment: 0, cost: 0 };
    pr.cost += cost;
    if (e.loc === 'warehouse') {
      v.warehouseUnits += e.qty;
      v.warehouseCost += cost;
      pr.warehouse += e.qty;
    } else if (e.loc.startsWith('store:')) {
      const storeId = e.loc.slice(6);
      v.consignmentUnits += e.qty;
      v.consignmentCost += cost;
      enLocales.add(`${storeId}|${e.productId}`);
      pr.consignment += e.qty;
      const s = st.get(storeId) ?? { storeId, name: storesById.get(storeId)?.name ?? storeId, units: 0, cost: 0 };
      s.units += e.qty;
      s.cost += cost;
      st.set(storeId, s);
    }
    prod.set(e.productId, pr);
  }
  v.warehouseCost = round2(v.warehouseCost);
  v.consignmentCost = round2(v.consignmentCost);
  // Lo que está en los locales, a los precios a los que se le dejó a cada uno.
  const movsPorLocal = new Map<string, typeof snap.movements>();
  for (const m of snap.movements) {
    if (!m.storeId) continue;
    const xs = movsPorLocal.get(m.storeId) ?? [];
    xs.push(m);
    movsPorLocal.set(m.storeId, xs);
  }
  for (const k of enLocales) {
    const [storeId, productId] = k.split('|') as [string, string];
    v.consignmentAtStorePrice += valorDeCapas(capasDelLocal(movsPorLocal.get(storeId) ?? [], storeId, productId, snap.productsById.get(productId)?.priceToStore ?? 0));
  }
  v.consignmentAtStorePrice = round2(v.consignmentAtStorePrice);
  v.byProduct = [...prod.values()].map((x) => ({ ...x, cost: round2(x.cost) })).sort((a, b) => b.cost - a.cost);
  v.byStore = [...st.values()].map((x) => ({ ...x, cost: round2(x.cost) })).sort((a, b) => b.cost - a.cost);
  return v;
}

export interface BalanceSheet {
  /** Liquidado sin pagar (consignación). */
  receivable: number;
  unsettledSales: number;
  /** Facturas de venta en firme sin pagar, y lo vencido de ellas. */
  invoicesReceivable: number;
  invoicesOverdue: number;
  /** Antigüedad de todo lo que se debe: liquidaciones y facturas. */
  aging: ReturnType<typeof aging>;
  payableAccrued: number;
  payableReady: number;
  paidCommissions: number;
  collectedLast30: number;
}

/** Todo lo que falta cobrar: lo liquidado en consignación y las facturas sin pagar. */
export function porCobrarTotal(b: Pick<BalanceSheet, 'receivable' | 'invoicesReceivable'>): number {
  return round2(b.receivable + b.invoicesReceivable);
}

/** Por cobrar a locales (liquidaciones y facturas) y por pagar a vendedores. */
export async function balances(ctx: Ctx): Promise<BalanceSheet> {
  guard(ctx, 'accounting.read');
  const { reports, commissions, settlements, payments, invoices } = await loadMoney(ctx);
  const now = ctx.now();
  const since = addDays(now, -30);
  const openInvoices = invoices.filter((i) => invoiceBalance(i) > 0);
  return {
    receivable: round2(settlements.reduce((a, s) => a + settlementBalance(s), 0)),
    unsettledSales: round2(reports.filter((r) => !r.settlementId).reduce((a, r) => a + r.total, 0)),
    invoicesReceivable: round2(openInvoices.reduce((a, i) => a + invoiceBalance(i), 0)),
    invoicesOverdue: round2(openInvoices.filter((i) => isInvoiceOverdue(i, now)).reduce((a, i) => a + invoiceBalance(i), 0)),
    aging: aging([...settlements, ...openInvoices.map((i) => ({ amount: i.total, paid: i.paid, issuedAt: i.issuedAt }))], now),
    payableAccrued: round2(commissions.filter((c) => c.status === 'devengada').reduce((a, c) => a + c.amount, 0)),
    payableReady: round2(commissions.filter((c) => c.status === 'pagable').reduce((a, c) => a + c.amount, 0)),
    paidCommissions: round2(commissions.filter((c) => c.status === 'pagada').reduce((a, c) => a + c.amount, 0)),
    collectedLast30: round2(payments.filter((p) => p.at >= since).reduce((a, p) => a + p.amount, 0)),
  };
}

// ---------- Reportes ----------

export interface ProfitRow {
  key: string;
  label: string;
  units: number;
  revenue: number;
  cogs: number;
  commissions: number;
  /** Costo de distribución (repartos terminados), repartido por unidades entregadas. */
  distribution: number;
  margin: number;
  marginPct: number;
}

export interface ReportsData {
  periodDays: number;
  /** Mercado filtrado (o null: todos). */
  marketId: string | null;
  markets: Market[];
  /** Costo de repartos terminados del periodo que no se pudo repartir (no entregaron nada). */
  distributionUnallocated: number;
  topSold: { productId: string; name: string; units: number; revenue: number }[];
  topRequested: { productId: string; name: string; units: number; orders: number }[];
  sellThrough: { productId: string; name: string; placed: number; sold: number; ratio: number; rotationDays: number | null }[];
  byProduct: ProfitRow[];
  byStore: ProfitRow[];
  bySeller: ProfitRow[];
  byZone: ProfitRow[];
  /** Por clase de cliente: locales (consignación y en firme), personas y almacén (mostrador). */
  byClase: ProfitRow[];
  nonRotating: { storeId: string; name: string; units: number; daysSinceSale: number | null }[];
  stockouts: { productId: string; name: string; available: number; threshold: number; unmet: number }[];
  unmetDemand: { productId: string; name: string; units: number; stores: number }[];
}

export async function reports(ctx: Ctx, periodDays = 90, opts?: { marketId?: string | null }): Promise<ReportsData> {
  guard(ctx, 'reports.read');
  const now = ctx.now();
  const since = addDays(now, -periodDays);
  const [snap, all, settings, idx, dist] = await Promise.all([loadInventory(ctx), loadMoney(ctx), getSettings(ctx), loadMarketIndex(ctx), distributionShares(ctx, toIsoDate(since))]);
  // Mercado: todo lo de los locales de ese mercado (ventas, pedidos, demanda, consignación y repartos).
  const marketId = opts?.marketId && idx.markets.some((m) => m.id === opts.marketId) ? opts.marketId : null;
  const storeById = new Map(all.stores.map((st) => [st.id, st]));
  const inMarket = (storeId: string | null | undefined) => {
    if (!marketId) return true;
    const st = storeId ? storeById.get(storeId) : undefined;
    return st ? idx.storeMarket(st) === marketId : false;
  };
  const money = marketId
    ? {
        ...all,
        reports: all.reports.filter((r) => inMarket(r.storeId)),
        invoices: all.invoices.filter((i) => inMarket(i.storeId)),
        commissions: all.commissions.filter((c) => inMarket(c.storeId)),
        stores: all.stores.filter((st) => inMarket(st.id)),
        reorders: all.reorders.filter((o) => inMarket(o.storeId)),
        unmet: all.unmet.filter((u) => inMarket(u.storeId)),
      }
    : all;
  const shares = dist.shares.filter((x) => inMarket(x.storeId));
  const pName = (id: string) => snap.productsById.get(id)?.name ?? id;
  const storesById = storeById;
  const usersById = new Map(money.users.map((u) => [u.id, u]));
  const zonesById = new Map(money.zones.map((z) => [z.id, z]));

  const recent = money.reports.filter((r) => r.at >= since);
  const commByReportProduct = new Map<string, number>();
  for (const c of money.commissions) {
    // Las de una venta en firme van por factura; las de consignación, por venta reportada.
    const k = `${c.invoiceId || c.salesReportId}|${c.productId}`;
    commByReportProduct.set(k, (commByReportProduct.get(k) ?? 0) + c.amount);
  }

  const profit = new Map<string, Map<string, ProfitRow>>();
  const bump = (dim: string, key: string, label: string, units: number, revenue: number, cogs: number, comm: number, distribution = 0) => {
    let m = profit.get(dim);
    if (!m) {
      m = new Map();
      profit.set(dim, m);
    }
    const row = m.get(key) ?? { key, label, units: 0, revenue: 0, cogs: 0, commissions: 0, distribution: 0, margin: 0, marginPct: 0 };
    row.units += units;
    row.revenue += revenue;
    row.cogs += cogs;
    row.commissions += comm;
    row.distribution += distribution;
    m.set(key, row);
  };
  for (const r of recent) {
    const store = storesById.get(r.storeId);
    const seller = usersById.get(r.sellerId);
    const zone = store ? zonesById.get(store.zoneId) : undefined;
    for (const l of r.lines) {
      const revenue = l.qty * l.unitPrice;
      const comm = commByReportProduct.get(`${r.id}|${l.productId}`) ?? 0;
      bump('product', l.productId, pName(l.productId), l.qty, revenue, l.cost, comm);
      bump('store', r.storeId, store?.name ?? r.storeId, l.qty, revenue, l.cost, comm);
      bump('seller', r.sellerId, seller?.name ?? r.sellerId, l.qty, revenue, l.cost, comm);
      bump('zone', zone?.id ?? 'sin-zona', zone?.name ?? 'Sin zona', l.qty, revenue, l.cost, comm);
      bump('clase', 'local', CLASE_PLURAL.local, l.qty, revenue, l.cost, comm);
    }
  }
  // Costo de distribución: cada parte de un reparto terminado va a su producto, local, vendedor y zona.
  for (const x of shares) {
    const store = storesById.get(x.storeId);
    const seller = usersById.get(x.sellerId);
    const zone = store ? zonesById.get(store.zoneId) : undefined;
    bump('product', x.productId, pName(x.productId), 0, 0, 0, 0, x.cost);
    bump('store', x.storeId, store?.name ?? x.storeId, 0, 0, 0, 0, x.cost);
    bump('seller', x.sellerId, seller?.name ?? x.sellerId, 0, 0, 0, 0, x.cost);
    bump('zone', zone?.id ?? 'sin-zona', zone?.name ?? 'Sin zona', 0, 0, 0, 0, x.cost);
    bump('clase', claseDe(store), CLASE_PLURAL[claseDe(store)], 0, 0, 0, 0, x.cost);
  }
  // La venta en firme también cuenta (sin el impuesto). Sin vendedor: «venta directa».
  for (const inv of money.invoices) {
    if (inv.issuedAt < since) continue;
    const store = storesById.get(inv.storeId);
    const seller = inv.sellerId ? usersById.get(inv.sellerId) : undefined;
    const zone = store ? zonesById.get(store.zoneId) : undefined;
    const counted = new Set<string>();
    for (const l of inv.lines) {
      // Un producto puede ir en dos líneas (cajas y sueltos): su comisión se cuenta una vez.
      const key = `${inv.id}|${l.productId}`;
      const comm = counted.has(key) ? 0 : (commByReportProduct.get(key) ?? 0);
      counted.add(key);
      bump('product', l.productId, pName(l.productId), l.qty, l.amount, l.cost, comm);
      bump('store', inv.storeId, store?.name ?? inv.storeId, l.qty, l.amount, l.cost, comm);
      bump('seller', inv.sellerId ?? 'directa', seller?.name ?? 'Venta directa', l.qty, l.amount, l.cost, comm);
      bump('zone', zone?.id ?? 'sin-zona', zone?.name ?? 'Sin zona', l.qty, l.amount, l.cost, comm);
      bump('clase', claseDe(store), CLASE_PLURAL[claseDe(store)], l.qty, l.amount, l.cost, comm);
    }
  }
  const finish = (dim: string): ProfitRow[] =>
    [...(profit.get(dim)?.values() ?? [])]
      .map((r) => {
        const margin = r.revenue - r.cogs - r.commissions - r.distribution;
        return {
          ...r,
          revenue: round2(r.revenue),
          cogs: round2(r.cogs),
          commissions: round2(r.commissions),
          distribution: round2(r.distribution),
          margin: round2(margin),
          marginPct: r.revenue > 0 ? margin / r.revenue : 0,
        };
      })
      .sort((a, b) => b.margin - a.margin);

  const byProduct = finish('product');
  const topSold = [...byProduct]
    .sort((a, b) => b.units - a.units)
    .map((r) => ({ productId: r.key, name: r.label, units: r.units, revenue: r.revenue }));

  const requested = new Map<string, { units: number; orders: number }>();
  for (const o of money.reorders) {
    if (o.createdAt < since) continue;
    for (const it of o.items) {
      const cur = requested.get(it.productId) ?? { units: 0, orders: 0 };
      cur.units += it.qty;
      cur.orders += 1;
      requested.set(it.productId, cur);
    }
  }
  const topRequested = [...requested]
    .map(([productId, v]) => ({ productId, name: pName(productId), ...v }))
    .sort((a, b) => b.units - a.units);

  const placed = new Map<string, number>();
  const sold = new Map<string, number>();
  for (const m of snap.movements) {
    if (m.at < since || !inMarket(m.storeId)) continue;
    if (m.type === 'salida_consignacion') placed.set(m.productId, (placed.get(m.productId) ?? 0) + m.qty);
    if (m.type === 'venta_reportada') sold.set(m.productId, (sold.get(m.productId) ?? 0) + m.qty);
  }
  const consign = marketId ? new Map<string, number>() : snap.balances.consignmentTotals();
  if (marketId) {
    for (const st of money.stores) {
      for (const [pid, q] of snap.balances.byProduct(storeLoc(st.id))) if (q > 0) consign.set(pid, (consign.get(pid) ?? 0) + q);
    }
  }
  const sellThrough = snap.products
    .filter((p) => p.active)
    .map((p) => {
      const pl = placed.get(p.id) ?? 0;
      const so = sold.get(p.id) ?? 0;
      const daily = so / periodDays;
      return {
        productId: p.id,
        name: p.name,
        placed: pl,
        sold: so,
        ratio: pl > 0 ? so / pl : 0,
        rotationDays: daily > 0 ? Math.round((consign.get(p.id) ?? 0) / daily) : null,
      };
    })
    .sort((a, b) => b.ratio - a.ratio);

  const lastSale = new Map<string, string>();
  for (const r of money.reports) {
    const cur = lastSale.get(r.storeId);
    if (!cur || r.at > cur) lastSale.set(r.storeId, r.at);
  }
  const nonRotating = money.stores
    .filter((s) => s.status === 'activo')
    .map((s) => {
      const units = [...snap.balances.byProduct(storeLoc(s.id)).values()].reduce((a, b) => a + Math.max(0, b), 0);
      const last = lastSale.get(s.id);
      return { storeId: s.id, name: s.name, units, daysSinceSale: last ? daysBetween(last, now) : null };
    })
    .filter((x) => x.units > 0 && (x.daysSinceSale === null || x.daysSinceSale >= settings.noRotationDays))
    .sort((a, b) => (b.daysSinceSale ?? 999) - (a.daysSinceSale ?? 999));

  const unmetByProduct = new Map<string, { units: number; stores: Set<string> }>();
  for (const u of money.unmet) {
    const cur = unmetByProduct.get(u.productId) ?? { units: 0, stores: new Set<string>() };
    cur.units += u.qty;
    cur.stores.add(u.storeId);
    unmetByProduct.set(u.productId, cur);
  }
  const unmetDemand = [...unmetByProduct]
    .map(([productId, v]) => ({ productId, name: pName(productId), units: v.units, stores: v.stores.size }))
    .sort((a, b) => b.units - a.units);

  const stockouts = snap.products
    .filter((p: Product) => p.active)
    .map((p) => {
      const available = Math.max(0, snap.balances.qty(WAREHOUSE, p.id) - (snap.reserved.get(p.id) ?? 0));
      return { productId: p.id, name: p.name, available, threshold: p.lowStockThreshold, unmet: unmetByProduct.get(p.id)?.units ?? 0 };
    })
    .filter((x) => x.available <= x.threshold || x.unmet > 0)
    .sort((a, b) => a.available - b.available);

  return {
    periodDays,
    marketId,
    markets: idx.markets,
    distributionUnallocated: marketId ? 0 : dist.unallocated,
    topSold,
    topRequested,
    sellThrough,
    byProduct,
    byStore: finish('store'),
    byClase: finish('clase'),
    bySeller: finish('seller'),
    byZone: finish('zone'),
    nonRotating,
    stockouts,
    unmetDemand,
  };
}

// ---------- Mapa ----------

export interface MapStore {
  store: Store;
  /** Mercado del local (el suyo, el de su zona o el primero). */
  marketId: string;
  sellerName: string;
  units: number;
  sales30: number;
  pendingOrder: boolean;
  lastVisitAt?: string;
  productIds: string[];
  balanceDue: number;
}

export interface MapData {
  warehouse: { name: string; lat: number; lng: number; units: number };
  stores: MapStore[];
  sellers: { id: string; name: string; lat: number; lng: number; at: string; storeName: string; storeId: string; marketId: string }[];
  maxSales: number;
  /** Mercados de la línea; el almacén queda en el primero. */
  markets: Market[];
}

export async function mapData(ctx: Ctx): Promise<MapData> {
  guard(ctx, 'map.read');
  const stores = (await scopedStores(ctx)).filter(esLocal);
  const [snap, users, visits, reports, reorders, deliveries, warehouse, settlements, idx, invoices] = await Promise.all([
    loadInventory(ctx),
    ctx.repo.users.all(),
    ctx.repo.visits.all(),
    ctx.repo.salesReports.all(),
    ctx.repo.reorders.all(),
    ctx.repo.deliveries.all(),
    ctx.repo.warehouses.get('almacen'),
    ctx.repo.settlements.all(),
    loadMarketIndex(ctx),
    ctx.repo.invoices.all().then((l) => l.filter(vigente)),
  ]);
  const now = ctx.now();
  const since = addDays(now, -30);
  const usersById = new Map(users.map((u) => [u.id, u]));
  const storesById = new Map(stores.map((s) => [s.id, s]));
  const out: MapStore[] = stores.map((s) => {
    const held = snap.balances.byProduct(storeLoc(s.id));
    const productIds = [...held].filter(([, q]) => q > 0).map(([p]) => p);
    const lastVisit = visits.filter((v) => v.storeId === s.id).sort((a, b) => b.at.localeCompare(a.at))[0];
    return {
      store: s,
      marketId: idx.storeMarket(s),
      sellerName: usersById.get(s.sellerId)?.name ?? '—',
      units: [...held.values()].reduce((a, b) => a + Math.max(0, b), 0),
      sales30: round2(
        reports.filter((r) => r.storeId === s.id && r.at >= since).reduce((a, r) => a + r.total, 0) +
          invoices.filter((i) => i.storeId === s.id && i.issuedAt >= since).reduce((a, i) => a + i.subtotal, 0),
      ),
      pendingOrder:
        reorders.some((r) => r.storeId === s.id && (r.status === 'enviado' || r.status === 'confirmado' || r.status === 'preparado')) ||
        deliveries.some((d) => d.storeId === s.id && (d.status === 'solicitada' || d.status === 'preparada')),
      lastVisitAt: lastVisit?.at,
      productIds,
      balanceDue: round2(
        settlements.filter((x) => x.storeId === s.id).reduce((a, x) => a + settlementBalance(x), 0) +
          invoices.filter((i) => i.storeId === s.id).reduce((a, i) => a + invoiceBalance(i), 0),
      ),
    };
  });
  // Cada vendedor, en el punto de su última visita.
  const sellerIds = ctx.actor.role === 'seller' ? [ctx.actor.userId] : users.filter((u) => u.role === 'seller').map((u) => u.id);
  const sellers: MapData['sellers'] = [];
  for (const id of sellerIds) {
    const v = visits
      .filter((x) => x.sellerId === id && storesById.has(x.storeId))
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    if (!v) continue;
    const store = storesById.get(v.storeId)!;
    sellers.push({
      id,
      name: usersById.get(id)?.name ?? '—',
      lat: v.geo?.lat ?? store.lat,
      lng: v.geo?.lng ?? store.lng,
      at: v.at,
      storeName: store.name,
      storeId: store.id,
      marketId: idx.storeMarket(store),
    });
  }
  return {
    warehouse: {
      name: warehouse?.name ?? 'Almacén',
      lat: warehouse?.lat ?? 25.81,
      lng: warehouse?.lng ?? -80.33,
      units: [...snap.balances.byProduct(WAREHOUSE).values()].reduce((a, b) => a + b, 0),
    },
    stores: out,
    sellers,
    maxSales: Math.max(1, ...out.map((s) => s.sales30)),
    markets: idx.markets,
  };
}

/** La ruta del día del vendedor: sus locales activos que más necesitan visita, en orden de cercanía. */
export async function sellerRoute(ctx: Ctx): Promise<{ store: Store; reason: string; daysSinceVisit: number | null }[]> {
  guard(ctx, 'map.read');
  const stores = (await scopedStores(ctx)).filter((s) => s.status === 'activo' || s.status === 'firmado' || s.status === 'contrato_enviado');
  const [visits, reorders, deliveries, warehouse] = await Promise.all([
    ctx.repo.visits.all(),
    ctx.repo.reorders.all(),
    ctx.repo.deliveries.all(),
    ctx.repo.warehouses.get('almacen'),
  ]);
  const now = ctx.now();
  const scored = stores.map((s) => {
    const last = visits.filter((v) => v.storeId === s.id).sort((a, b) => b.at.localeCompare(a.at))[0];
    const days = last ? daysBetween(last.at, now) : null;
    const order = reorders.some((r) => r.storeId === s.id && r.status === 'enviado');
    const ready = deliveries.some((d) => d.storeId === s.id && d.status === 'preparada');
    let score = days ?? 30;
    let reason = days === null ? 'Sin visitas todavía' : `Última visita hace ${days} días`;
    if (s.status === 'contrato_enviado') {
      score += 40;
      reason = 'Contrato por firmar';
    }
    if (order) {
      score += 30;
      reason = 'Tiene un pedido por confirmar';
    }
    if (ready) {
      score += 50;
      reason = 'Entrega lista para llevar';
    }
    return { store: s, reason, daysSinceVisit: days, score };
  });
  const top = scored.sort((a, b) => b.score - a.score).slice(0, 6);
  // Ordena por cercanía empezando en el almacén (vecino más cercano).
  const route: typeof top = [];
  let cur = { lat: warehouse?.lat ?? 25.81, lng: warehouse?.lng ?? -80.33 };
  const left = [...top];
  while (left.length) {
    let best = 0;
    let bestD = Infinity;
    left.forEach((x, i) => {
      const d = (x.store.lat - cur.lat) ** 2 + (x.store.lng - cur.lng) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    const [next] = left.splice(best, 1);
    if (!next) break;
    route.push(next);
    cur = { lat: next.store.lat, lng: next.store.lng };
  }
  return route.map(({ store, reason, daysSinceVisit }) => ({ store, reason, daysSinceVisit }));
}

/** CSV con separador coma y comillas donde haga falta. */
export function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = String(v);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(','),
    )
    .join('\n');
}
