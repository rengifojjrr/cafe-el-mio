// Ronda 7: el registro de las ventas del almacén («Venta rápida»): periodo, filtros, totales, resumen
// por producto, descuento por volumen, anular con rastro, lo que ve un vendedor y la exportación.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Invoice, Product, User } from '../../src/data/types';
import { setDbPrefix } from '../../src/data';
import { openCoreRepo, openLineRepo } from '../../src/data/local/dexie';
import type { LineRepo } from '../../src/data/repo';
import { CLASE_LABEL } from '../../src/domain/clientes';
import { Balances, WAREHOUSE } from '../../src/domain/ledger';
import type { Actor } from '../../src/domain/permissions';
import { COLUMNAS_CSV, type FiltroVentas, type VentaAlmacen, conMedida, filasCsv, filtrarVentas, rangoDelPeriodo, resumenPorProducto, totalesVentas } from '../../src/domain/ventas-almacen';
import { tablePdf } from '../../src/lib/report-pdf';
import { round2 } from '../../src/lib/money';
import { seedEverything } from '../../src/seed';
import { asegurarMostrador, crearPersona, listarClientes } from '../../src/services/clientes';
import { type Ctx, ForbiddenError, ValidationError, lineCtx } from '../../src/services/context';
import { listInvoices, quickSale, quickSaleStores } from '../../src/services/invoices';
import { anularVenta, textoDePago, ventasDelAlmacen } from '../../src/services/ventas-almacen';

// Jueves 3 de diciembre de 2026, 10:00 en Miami.
const NOW = new Date('2026-12-03T15:00:00Z');
const P = 'pruebas-ronda7-';
let repo: LineRepo;
let users: User[];
const actorOf = (u: User): Actor => ({ accountId: `tabaco:${u.id}`, userId: u.id, role: u.role, line: 'tabaco', storeId: u.storeId, name: u.name, readOnly: false });
/** El reloj de las pruebas: cada lectura avanza un segundo; `enDia` lo pone en otro momento. */
let reloj = NOW.getTime();
const T = (u: User): Ctx => lineCtx('tabaco', actorOf(u), { repo, now: () => new Date((reloj += 1000)) });
const enDia = (iso: string) => {
  reloj = new Date(iso).getTime();
};
const admin = () => users.find((u) => u.role === 'admin')!;

/** Un producto de mazo activo con al menos `minimo` unidades en el almacén (sin contar `salvo`). */
async function conStock(minimo: number, salvo: string[] = []): Promise<Product> {
  const b = Balances.from(await repo.movements.all());
  return (await repo.products.all()).find((p) => p.active && p.kind === 'mazo' && !salvo.includes(p.id) && b.qty(WAREHOUSE, p.id) >= minimo)!;
}
const enAlmacen = async (productId: string) => Balances.from(await repo.movements.all()).qty(WAREHOUSE, productId);

/** Las ventas hechas en estas pruebas (por código), para no depender de las de la demo. */
const mias = new Map<string, Invoice>();
const vistas = async (u: User = admin()) => (await ventasDelAlmacen(T(u))).ventas;
const solo = (ventas: VentaAlmacen[]) => ventas.filter((v) => mias.has(v.code));

beforeAll(async () => {
  setDbPrefix(P);
  const repos = { tabaco: openLineRepo('tabaco', P), cafe: openLineRepo('cafe', P) };
  await seedEverything(openCoreRepo(P), repos, NOW);
  repo = repos.tabaco;
  users = await repo.users.all();
});

describe('el periodo (en la hora de Miami)', () => {
  it('hoy, esta semana (desde el lunes), este mes (desde el 1) y un rango escrito', () => {
    expect(rangoDelPeriodo({ periodo: 'hoy' }, NOW)).toEqual({ desde: '2026-12-03', hasta: '2026-12-03' });
    expect(rangoDelPeriodo({ periodo: 'semana' }, NOW)).toEqual({ desde: '2026-11-30', hasta: '2026-12-03' });
    expect(rangoDelPeriodo({ periodo: 'mes' }, NOW)).toEqual({ desde: '2026-12-01', hasta: '2026-12-03' });
    expect(rangoDelPeriodo({ periodo: 'rango', desde: '2026-11-01', hasta: '2026-11-15' }, NOW)).toEqual({ desde: '2026-11-01', hasta: '2026-11-15' });
    // Al revés, se dan vuelta; sin «desde», desde siempre; sin «hasta», hasta hoy.
    expect(rangoDelPeriodo({ periodo: 'rango', desde: '2026-11-15', hasta: '2026-11-01' }, NOW)).toEqual({ desde: '2026-11-01', hasta: '2026-11-15' });
    expect(rangoDelPeriodo({ periodo: 'rango' }, NOW)).toEqual({ desde: null, hasta: '2026-12-03' });
    // A las 9 de la noche en Miami ya es otro día en UTC, pero sigue siendo hoy.
    expect(rangoDelPeriodo({ periodo: 'hoy' }, new Date('2026-12-04T02:00:00Z'))).toEqual({ desde: '2026-12-03', hasta: '2026-12-03' });
  });

  it('el nombre con su medida, sin repetirla', () => {
    expect(conMedida('Toro 6 × 52 · Habano', '6 × 52')).toBe('Toro 6 × 52 · Habano');
    expect(conMedida('Behike', '6 × 52')).toBe('Behike · 6 × 52');
    expect(conMedida('Café molido', '')).toBe('Café molido');
  });

  it('la forma de pago en palabras', () => {
    expect(textoDePago(['efectivo'], 0, false)).toBe('Efectivo');
    expect(textoDePago(['zelle', 'efectivo'], 0, false)).toBe('Zelle + efectivo');
    expect(textoDePago([], 120, false)).toBe('Pendiente de pago');
    expect(textoDePago(['efectivo'], 10, false)).toBe('Efectivo (abono) · debe $10.00');
    expect(textoDePago(['tarjeta'], 0, true)).toBe('Tarjeta (devuelto al anular)');
  });
});

describe('ventas de varios días', () => {
  let persona: string;
  let mostrador: string;
  let localMayorista: string;
  let mazoVolumen: Product;
  let p1: Product;
  let p2: Product;

  beforeAll(async () => {
    p1 = await conStock(10);
    p2 = await conStock(10, [p1.id]);
    // Un local en firme con la lista «Mayorista» (desde 3 cajas, la caja más barata) al que se le puede vender.
    const locales = await quickSaleStores(T(admin()));
    const may = locales.find((q) => !q.blocked && q.store.priceListId === 't-lpr_mayorista' && !q.store.clase && !q.store.precios)!;
    localMayorista = may.store.id;
    const b = Balances.from(await repo.movements.all());
    mazoVolumen = (await repo.products.all()).find((p) => p.active && p.kind === 'mazo' && p.packSize > 1 && ![p1.id, p2.id].includes(p.id) && b.qty(WAREHOUSE, p.id) >= p.packSize * 3)!;
    persona = (await crearPersona(T(admin()), { nombre: 'Lucía Prueba Ronda Siete' })).persona.id;
    mostrador = (await asegurarMostrador(T(admin()))).id;

    // El mes pasado: a un local, en efectivo.
    enDia('2026-11-20T16:00:00Z');
    const a = await quickSale(T(admin()), { storeId: localMayorista, items: [{ productId: p1.id, pack: 'unidad', packQty: 2 }], payment: { method: 'efectivo' } });
    // Esta semana (martes 1): a una persona, dos productos, por Zelle.
    enDia('2026-12-01T18:30:00Z');
    const b2 = await quickSale(T(admin()), {
      storeId: persona,
      items: [
        { productId: p1.id, pack: 'unidad', packQty: 3 },
        { productId: p2.id, pack: 'unidad', packQty: 1 },
      ],
      payment: { method: 'zelle', reference: 'ZL-123' },
      edadComprobada: true,
    });
    // Hoy: en el mostrador (efectivo) y a un local con 3 cajas a precio de volumen, a cuenta.
    enDia('2026-12-03T13:10:00Z');
    const c = await quickSale(T(admin()), { storeId: mostrador, items: [{ productId: p2.id, pack: 'unidad', packQty: 2 }], payment: { method: 'efectivo' }, edadComprobada: true });
    enDia('2026-12-03T14:20:00Z');
    const d = await quickSale(T(admin()), { storeId: localMayorista, items: [{ productId: mazoVolumen.id, pack: 'caja', packQty: 3 }], payment: { method: 'cuenta' } });
    for (const r of [a, b2, c, d]) mias.set(r.invoice.code, r.invoice);
    enDia(NOW.toISOString());
  });

  const codigo = (i: number) => [...mias.keys()][i]!;

  it('cada venta trae fecha y hora, cliente, quién la hizo, productos con medida, cantidad, precio, total y forma de pago', async () => {
    const ventas = solo(await vistas());
    expect(ventas).toHaveLength(4);
    const b = ventas.find((v) => v.code === codigo(1))!;
    expect(b).toMatchObject({ cliente: 'Lucía Prueba Ronda Siete', clase: 'persona', vendedor: admin().name, vendedorId: admin().id, formas: ['zelle'], pago: 'Zelle', saldo: 0 });
    expect(b.at.slice(0, 16)).toBe('2026-12-01T18:30');
    expect(b.lineas).toHaveLength(2);
    expect(b.lineas[0]).toMatchObject({ productId: p1.id, unidades: 3, precioUnitario: mias.get(codigo(1))!.lines[0]!.unitPrice, descuento: 0 });
    expect(b.lineas[0]!.cantidad).toMatch(/^3 /);
    expect(b.lineas[0]!.medida).toMatch(/×/);
    expect(b.unidades).toBe(4);
    expect(b.total).toBeCloseTo(mias.get(codigo(1))!.total, 2);
    const c = ventas.find((v) => v.code === codigo(2))!;
    expect(c).toMatchObject({ clase: 'almacen', pago: 'Efectivo' });
    const d = ventas.find((v) => v.code === codigo(3))!;
    expect(d).toMatchObject({ pago: 'Pendiente de pago', formas: [], estado: 'pendiente' });
    expect(d.saldo).toBeGreaterThan(0);
  });

  it('3 cajas al precio «desde 3 cajas»: el descuento queda anotado (por caja × cajas)', async () => {
    const inv = mias.get(codigo(3))!;
    const linea = inv.lines[0]!;
    expect(linea.precioSinDescuento).toBeGreaterThan(linea.unitPrice);
    const d = solo(await vistas()).find((v) => v.code === codigo(3))!;
    expect(d.lineas[0]!.descuento).toBeCloseTo(round2((linea.precioSinDescuento! - linea.unitPrice) * 3), 2);
    expect(d.lineas[0]!.por).toBe('caja');
    expect(d.descuento).toBeGreaterThan(0);
    // Sin volumen no hay descuento.
    expect(mias.get(codigo(0))!.lines[0]!.precioSinDescuento).toBeUndefined();
  });

  it('filtros por periodo, cliente, producto, vendedor y forma de pago; totales y ticket promedio', async () => {
    const ventas = solo(await vistas());
    const f = (x: Partial<FiltroVentas>) => filtrarVentas(ventas, { periodo: 'mes', ...x }, NOW).map((v) => v.code);
    expect(f({ periodo: 'hoy' })).toEqual([codigo(3), codigo(2)]);
    expect(f({ periodo: 'semana' })).toEqual([codigo(3), codigo(2), codigo(1)]);
    expect(f({ periodo: 'mes' })).toEqual([codigo(3), codigo(2), codigo(1)]);
    expect(f({ periodo: 'rango', desde: '2026-11-01', hasta: '2026-11-30' })).toEqual([codigo(0)]);
    expect(f({ periodo: 'rango' })).toHaveLength(4);
    expect(f({ periodo: 'rango', clienteId: persona })).toEqual([codigo(1)]);
    expect(f({ periodo: 'rango', productId: p1.id })).toEqual([codigo(1), codigo(0)]);
    expect(f({ periodo: 'rango', vendedorId: admin().id })).toHaveLength(4);
    expect(f({ periodo: 'rango', vendedorId: 'nadie' })).toEqual([]);
    expect(f({ periodo: 'rango', pago: 'zelle' })).toEqual([codigo(1)]);
    expect(f({ periodo: 'rango', pago: 'cuenta' })).toEqual([codigo(3)]);
    expect(f({ periodo: 'rango', pago: 'efectivo' })).toEqual([codigo(2), codigo(0)]);

    const hoy = filtrarVentas(ventas, { periodo: 'hoy' }, NOW);
    const t = totalesVentas(hoy);
    const esperado = round2(mias.get(codigo(2))!.total + mias.get(codigo(3))!.total);
    expect(t).toMatchObject({ ventas: 2, anuladas: 0 });
    expect(t.total).toBeCloseTo(esperado, 2);
    expect(t.ticket).toBeCloseTo(round2(esperado / 2), 2);
    expect(t.unidades).toBe(2 + 3 * mazoVolumen.packSize);
  });

  it('el resumen por producto suma unidades, ventas e importe de lo filtrado', async () => {
    const ventas = filtrarVentas(solo(await vistas()), { periodo: 'rango' }, NOW);
    const r = resumenPorProducto(ventas);
    const de1 = r.find((x) => x.productId === p1.id)!;
    expect(de1).toMatchObject({ unidades: 5, ventas: 2 });
    expect(de1.importe).toBeCloseTo(round2(mias.get(codigo(0))!.lines[0]!.amount + mias.get(codigo(1))!.lines[0]!.amount), 2);
    expect(r.reduce((a, x) => a + x.importe, 0)).toBeCloseTo(
      [...mias.values()].reduce((a, i) => a + i.subtotal, 0),
      2,
    );
    // Con el filtro de un producto, el resumen es solo ese.
    expect(resumenPorProducto(ventas, p2.id).map((x) => x.productId)).toEqual([p2.id]);
  });

  it('la exportación: una fila por producto vendido, con todas las columnas; el PDF sale con el resumen', async () => {
    const ventas = filtrarVentas(solo(await vistas()), { periodo: 'rango' }, NOW);
    const filas = filasCsv(ventas, { fecha: (at) => at.slice(0, 10), hora: (at) => at.slice(11, 16), clase: (c) => CLASE_LABEL[c] });
    expect(filas).toHaveLength(5);
    expect(filas.every((f) => f.length === COLUMNAS_CSV.length)).toBe(true);
    const deLaPersona = filas.filter((f) => f[3] === 'Lucía Prueba Ronda Siete');
    expect(deLaPersona).toHaveLength(2);
    expect(deLaPersona[0]).toEqual(expect.arrayContaining(['2026-12-01', 'Persona', 'Zelle', 'Pagada']));
    const pdf = await tablePdf({
      title: 'Ventas del almacén',
      subtitle: ['Prueba'],
      columns: [{ label: 'Venta', width: 1 }, { label: 'Total', width: 1, align: 'right' }],
      rows: ventas.map((v) => [v.code, v.total.toFixed(2)]),
      totals: ['Total', totalesVentas(ventas).total.toFixed(2)],
      anexo: { title: 'Resumen por producto', columns: [{ label: 'Producto', width: 2 }, { label: 'Importe', width: 1, align: 'right' }], rows: resumenPorProducto(ventas).map((r) => [r.nombre, r.importe.toFixed(2)]) },
    });
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
  });

  it('anular deja rastro (quién, cuándo, por qué), devuelve lo vendido al almacén y deja de contar', async () => {
    const c = mias.get(codigo(2))!;
    const antes = await enAlmacen(p2.id);
    const almacenAntes = (await listarClientes(T(admin()))).totales.almacen.total;
    await expect(anularVenta(T(admin()), c.id, { motivo: 'no' })).rejects.toThrow();
    enDia('2026-12-03T17:00:00Z');
    const anulada = await anularVenta(T(admin()), c.id, { motivo: 'Se registró dos veces' });
    expect(anulada.anulada).toMatchObject({ by: admin().id, byName: admin().name, motivo: 'Se registró dos veces', devuelto: c.paid });
    expect(anulada.anulada!.at.slice(0, 16)).toBe('2026-12-03T17:00');
    // Lo de la factura no se cambia: mismas líneas y mismo total.
    expect(anulada.lines).toEqual(c.lines);
    expect(anulada.total).toBe(c.total);
    // Lo vendido vuelve al almacén.
    expect(await enAlmacen(p2.id)).toBe(antes + 2);
    // Deja de contar: sin saldo, fuera de los totales del registro y de «Clientes».
    expect((await listInvoices(T(admin()), { storeId: c.storeId })).find((i) => i.id === c.id)).toMatchObject({ balance: 0, overdue: false });
    const ventas = solo(await vistas());
    expect(filtrarVentas(ventas, { periodo: 'hoy' }, NOW).map((v) => v.code)).toEqual([codigo(3)]);
    const conAnuladas = filtrarVentas(ventas, { periodo: 'hoy', anuladas: true }, NOW);
    expect(conAnuladas.map((v) => v.code)).toEqual([codigo(3), codigo(2)]);
    expect(totalesVentas(conAnuladas)).toMatchObject({ ventas: 1, anuladas: 1 });
    expect(conAnuladas[1]!.anulada).toMatchObject({ byName: admin().name, motivo: 'Se registró dos veces' });
    expect((await listarClientes(T(admin()))).totales.almacen.total).toBeCloseTo(round2(almacenAntes - c.total), 2);
    // En la auditoría.
    const audit = (await repo.audit.all()).find((a) => a.action === 'venta.anular' && a.entityId === c.id)!;
    expect(audit.summary).toContain('Se registró dos veces');
    expect(audit.actorId).toBe(admin().id);
    // No se anula dos veces.
    await expect(anularVenta(T(admin()), c.id, { motivo: 'Otra vez por si acaso' })).rejects.toThrow(ValidationError);
    enDia(NOW.toISOString());
  });

  it('solo se anulan ventas del almacén, y solo Administración', async () => {
    const entrega = (await repo.invoices.all()).find((i) => i.origin === 'entrega')!;
    await expect(anularVenta(T(admin()), entrega.id, { motivo: 'Probando una entrega' })).rejects.toThrow(ValidationError);
    const seller = users.find((u) => u.role === 'seller')!;
    await expect(anularVenta(T(seller), mias.get(codigo(3))!.id, { motivo: 'No me toca anular' })).rejects.toThrow(ForbiddenError);
  });

  it('un vendedor ve solo las ventas del almacén de sus locales (no las de personas, del mostrador ni de otros), y no anula', async () => {
    const local = await repo.stores.get(localMayorista);
    const seller = users.find((u) => u.id === local!.sellerId)!;
    const r = await ventasDelAlmacen(T(seller));
    expect(r.puedeAnular).toBe(false);
    const misLocales = new Set((await repo.stores.all()).filter((s) => s.sellerId === seller.id).map((s) => s.id));
    expect(r.ventas.length).toBeGreaterThan(0);
    expect(r.ventas.every((v) => misLocales.has(v.clienteId))).toBe(true);
    const codigos = r.ventas.map((v) => v.code);
    expect(codigos).toEqual(expect.arrayContaining([codigo(0), codigo(3)]));
    expect(codigos).not.toContain(codigo(1));
    expect(codigos).not.toContain(codigo(2));
    // Otro vendedor no ve las de este local.
    const otro = users.find((u) => u.role === 'seller' && u.active && u.id !== seller.id)!;
    expect((await ventasDelAlmacen(T(otro))).ventas.map((v) => v.code)).not.toContain(codigo(3));
  });
});
