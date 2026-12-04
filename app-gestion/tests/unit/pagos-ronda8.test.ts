// Ronda 8 · Ventas «pendiente a pago»: pagado ahora, pendiente (7 días o lo que diga Ajustes), abono al
// vender, pago completo después, dos abonos, pago anulado con motivo, vencida desde el día siguiente,
// quién puede anotar pagos, la venta vieja de contado (como la F-0053), lo que se debe y el PDF.
// Datos inventados (PRB-…): nada real.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Invoice, LineSettings, Product, Store, User } from '../../src/data/types';
import { setDbPrefix } from '../../src/data';
import { openCoreRepo, openLineRepo } from '../../src/data/local/dexie';
import type { LineRepo } from '../../src/data/repo';
import { estadoDePago, textoEstadoPago, venceEl, venceSugerido } from '../../src/domain/estado-pago';
import { Balances, WAREHOUSE } from '../../src/domain/ledger';
import type { Actor } from '../../src/domain/permissions';
import { filtrarVentas, resumenPorCobrar, totalesVentas } from '../../src/domain/ventas-almacen';
import { seedEverything } from '../../src/seed';
import { crearPersona, listarClientes } from '../../src/services/clientes';
import { createPhoneOrder, prepareDelivery, receiveDelivery } from '../../src/services/consignment';
import { type Ctx, ForbiddenError, lineCtx } from '../../src/services/context';
import { anularPago, getInvoice, invoiceDocument, puedeAnularPago, puedeRegistrarPago, quickSale, recordInvoicePayment } from '../../src/services/invoices';
import { ventasDelAlmacen } from '../../src/services/ventas-almacen';

// Jueves 3 de diciembre de 2026, 10:00 en Miami.
const NOW = '2026-12-03T15:00:00Z';
const P = 'pruebas-ronda8-';
const SIGNATURE = `data:image/png;base64,${'A'.repeat(400)}`;
let repo: LineRepo;
let users: User[];
let stores: Store[];
const actorOf = (u: User): Actor => ({ accountId: `tabaco:${u.id}`, userId: u.id, role: u.role, line: 'tabaco', storeId: u.storeId, name: u.name, readOnly: false });
/** El reloj de las pruebas: cada lectura avanza un segundo; `enDia` lo pone en otro momento. */
let reloj = new Date(NOW).getTime();
const T = (u: User): Ctx => lineCtx('tabaco', actorOf(u), { repo, now: () => new Date((reloj += 1000)) });
const enDia = (iso: string) => {
  reloj = new Date(iso).getTime();
};
const admin = () => users.find((u) => u.role === 'admin')!;
const vendedor = (name: string) => users.find((u) => u.name === name)!;
const store = (name: string) => stores.find((s) => s.name === name)!;
const userOf = (s: Store) => users.find((u) => u.storeId === s.id)!;

/** Un producto de mazo activo con al menos `minimo` unidades en el almacén. */
async function conStock(minimo: number): Promise<Product> {
  const b = Balances.from(await repo.movements.all());
  return (await repo.products.all()).find((p) => p.active && p.kind === 'mazo' && b.qty(WAREHOUSE, p.id) >= minimo)!;
}

let persona: Store;
/** Una venta rápida a la persona de prueba (1 mazo por unidad × `n`). */
async function venta(payment: Parameters<typeof quickSale>[1]['payment'], n = 2) {
  const p = await conStock(n + 5);
  return quickSale(T(admin()), { storeId: persona.id, items: [{ productId: p.id, pack: 'unidad', packQty: n }], payment, edadComprobada: true });
}

beforeAll(async () => {
  setDbPrefix(P);
  const repos = { tabaco: openLineRepo('tabaco', P), cafe: openLineRepo('cafe', P) };
  await seedEverything(openCoreRepo(P), repos, new Date(NOW));
  repo = repos.tabaco;
  users = await repo.users.all();
  stores = await repo.stores.all();
  enDia(NOW);
  persona = (await crearPersona(T(admin()), { nombre: 'PRB Persona Uno', telefono: '' })).persona;
});

describe('al vender: «¿Cómo paga?»', () => {
  it('«Pagado ahora»: queda el pago anotado (con quién) y la venta sale Pagada', async () => {
    enDia(NOW);
    const { invoice, payment } = await venta({ method: 'zelle', reference: 'PRB-123' });
    expect(payment).toMatchObject({ method: 'zelle', reference: 'PRB-123', amount: invoice.total, recordedBy: admin().id, recordedByName: admin().name });
    const v = await getInvoice(T(admin()), invoice.id);
    expect(v).toMatchObject({ estado: 'pagada', balance: 0, cobro: { modo: 'ahora' } });
    expect(v.payments).toHaveLength(1);
  });

  it('«Pendiente de pago»: sin fecha, paga en 7 días; nunca sale Vencida el mismo día ni el día de pago', async () => {
    enDia(NOW);
    const { invoice, payment } = await venta({ method: 'cuenta', nota: 'pasa el viernes' });
    expect(payment).toBeUndefined();
    expect(invoice).toMatchObject({ dueOn: '2026-12-10', creditDays: 7, cobro: { modo: 'pendiente', nota: 'pasa el viernes' } });
    expect(estadoDePago(invoice, new Date('2026-12-04T04:00:00Z'))).toBe('pendiente'); // 23:00 del mismo día en Miami
    expect(estadoDePago(invoice, new Date('2026-12-10T23:00:00Z'))).toBe('pendiente'); // el día de pago
    expect(estadoDePago(invoice, new Date('2026-12-11T15:00:00Z'))).toBe('vencida'); // el día siguiente
    expect(textoEstadoPago(invoice, new Date('2026-12-11T15:00:00Z'))).toBe(`Vencida ayer · debe $${invoice.total.toFixed(2)}`);
    expect(textoEstadoPago(invoice, new Date(NOW))).toBe('Pendiente de pago · paga el 10 dic 2026');
  });

  it('el día que promete pagar se puede escribir (desde hoy) y los días por defecto salen de Ajustes', async () => {
    enDia(NOW);
    const { invoice } = await venta({ method: 'cuenta', vence: '2026-12-20' });
    expect(invoice.dueOn).toBe('2026-12-20');
    await expect(venta({ method: 'cuenta', vence: '2026-12-02' })).rejects.toThrow(/antes de hoy/);
    const settings = (await repo.settings.get('settings')) as LineSettings;
    await repo.settings.put({ ...settings, diasPendiente: 10 });
    try {
      const { invoice: otra } = await venta({ method: 'cuenta' });
      expect(otra.dueOn).toBe('2026-12-13');
    } finally {
      await repo.settings.put(settings);
    }
    // Un local en firme con días de crédito acordados: esos días.
    expect(venceSugerido('2026-12-03', { saleMode: 'firme', creditDays: 15 }, {})).toBe('2026-12-18');
    expect(venceSugerido('2026-12-03', { saleMode: 'firme', creditDays: 0 }, { diasPendiente: 0 })).toBe('2026-12-10');
  });

  it('abono al vender: «Pago parcial · debe X»; un abono de todo no es abono', async () => {
    enDia(NOW);
    const { invoice, payment } = await venta({ method: 'cuenta', abono: { amount: 10, method: 'efectivo' } }, 3);
    expect(payment).toMatchObject({ amount: 10, nota: 'Abono al comprar' });
    const v = await getInvoice(T(admin()), invoice.id);
    expect(v).toMatchObject({ estado: 'parcial', paid: 10, balance: invoice.total - 10 });
    expect(textoEstadoPago(v, new Date(NOW))).toBe(`Pago parcial · debe $${(invoice.total - 10).toFixed(2)}`);
    await expect(venta({ method: 'cuenta', abono: { amount: 9999, method: 'efectivo' } })).rejects.toThrow();
  });

  it('al mostrador no se le deja pendiente', async () => {
    enDia(NOW);
    const mostrador = stores.find((s) => s.clase === 'almacen') ?? (await repo.stores.all()).find((s) => s.clase === 'almacen');
    if (!mostrador) return;
    const p = await conStock(3);
    await expect(quickSale(T(admin()), { storeId: mostrador.id, items: [{ productId: p.id, pack: 'unidad', packQty: 1 }], payment: { method: 'cuenta' }, edadComprobada: true })).rejects.toThrow(/mostrador/);
  });
});

describe('«Registrar pago» después', () => {
  it('pago completo después: Pagada, con fecha, monto, forma y quién', async () => {
    enDia(NOW);
    const { invoice } = await venta({ method: 'cuenta' });
    enDia('2026-12-05T16:00:00Z');
    const pago = await recordInvoicePayment(T(admin()), invoice.id, { amount: invoice.total, method: 'efectivo', nota: 'pagó en la oficina' });
    expect(pago).toMatchObject({ amount: invoice.total, method: 'efectivo', recordedByName: admin().name, nota: 'pagó en la oficina' });
    expect(pago.at.slice(0, 10)).toBe('2026-12-05');
    const v = await getInvoice(T(admin()), invoice.id);
    expect(v).toMatchObject({ estado: 'pagada', status: 'pagada', balance: 0 });
    await expect(recordInvoicePayment(T(admin()), invoice.id, { amount: 1, method: 'efectivo' })).rejects.toThrow(/ya está pagada/);
  });

  it('dos abonos: Pago parcial y luego Pagada; nunca más del saldo; el día del pago no puede ser futuro ni antes de la venta', async () => {
    enDia(NOW);
    const { invoice } = await venta({ method: 'cuenta' }, 4);
    const mitad = Math.round((invoice.total / 2) * 100) / 100;
    await recordInvoicePayment(T(admin()), invoice.id, { amount: mitad, method: 'efectivo', fecha: '2026-12-03' });
    let v = await getInvoice(T(admin()), invoice.id);
    expect(v).toMatchObject({ estado: 'parcial', paid: mitad });
    await expect(recordInvoicePayment(T(admin()), invoice.id, { amount: invoice.total, method: 'efectivo' })).rejects.toThrow(/saldo/);
    await expect(recordInvoicePayment(T(admin()), invoice.id, { amount: 1, method: 'efectivo', fecha: '2026-12-09' })).rejects.toThrow(/después de hoy/);
    await expect(recordInvoicePayment(T(admin()), invoice.id, { amount: 1, method: 'efectivo', fecha: '2026-11-30' })).rejects.toThrow(/antes de la venta/);
    await recordInvoicePayment(T(admin()), invoice.id, { amount: v.balance, method: 'zelle', reference: 'PRB-9' });
    v = await getInvoice(T(admin()), invoice.id);
    expect(v).toMatchObject({ estado: 'pagada', balance: 0 });
    expect(v.payments).toHaveLength(2);
  });

  it('un pago mal anotado se anula con motivo (no se borra): queda tachado y el saldo vuelve a subir', async () => {
    enDia(NOW);
    const { invoice } = await venta({ method: 'cuenta' });
    const malo = await recordInvoicePayment(T(admin()), invoice.id, { amount: invoice.total, method: 'efectivo' });
    expect((await getInvoice(T(admin()), invoice.id)).estado).toBe('pagada');
    await expect(anularPago(T(admin()), malo.id, { motivo: 'no' })).rejects.toThrow(/al menos 5 letras/);
    const { payment } = await anularPago(T(admin()), malo.id, { motivo: 'Se anotó dos veces' });
    expect(payment.anulado).toMatchObject({ by: admin().id, motivo: 'Se anotó dos veces' });
    expect(await repo.payments.get(malo.id)).toBeTruthy();
    const v = await getInvoice(T(admin()), invoice.id);
    expect(v).toMatchObject({ estado: 'pendiente', paid: 0, balance: invoice.total });
    expect(v.payments).toHaveLength(0);
    expect(v.pagosAnulados.map((p) => p.id)).toEqual([malo.id]);
    await expect(anularPago(T(admin()), malo.id, { motivo: 'otra vez más' })).rejects.toThrow(/ya está anulado/);
    // Con el pago anulado se puede anotar el bueno.
    await recordInvoicePayment(T(admin()), invoice.id, { amount: invoice.total, method: 'tarjeta' });
    expect((await getInvoice(T(admin()), invoice.id)).estado).toBe('pagada');
  });

  it('el PDF y el recibo dicen PAGADA o lo que se debe', async () => {
    enDia(NOW);
    const pagada = (await venta({ method: 'efectivo' })).invoice;
    const pendiente = (await venta({ method: 'cuenta' })).invoice;
    const parcial = (await venta({ method: 'cuenta', abono: { amount: 5, method: 'efectivo' } }, 3)).invoice;
    expect((await invoiceDocument(T(admin()), pagada.id)).paymentText).toMatch(/^PAGADA/);
    // «De contado» no va con una venta que se debe.
    expect((await invoiceDocument(T(admin()), pendiente.id)).terms).toBe('En firme · pendiente de pago');
    expect((await invoiceDocument(T(admin()), pagada.id)).terms).toBe('En firme · de contado');
    expect((await invoiceDocument(T(admin()), pendiente.id)).paymentText).toBe(`Pendiente de pago: debe $${pendiente.total.toFixed(2)} · paga el 10 dic 2026`);
    expect((await invoiceDocument(T(admin()), parcial.id)).paymentText).toMatch(/^Pago parcial: pagó \$5\.00, debe/);
    enDia('2026-12-12T15:00:00Z');
    expect((await invoiceDocument(T(admin()), pendiente.id)).paymentText).toMatch(/^VENCIDA el 10 dic 2026: debe/);
    enDia(NOW);
  });
});

describe('quién anota pagos', () => {
  it('el vendedor, solo de sus ventas; Administración, de todas; el dueño del local, no; anular, solo Administración', async () => {
    enDia(NOW);
    const primo = store('Bodega El Primo');
    const andres = vendedor('Andrés Molina');
    const yanelis = vendedor('Yanelis Cruz');
    const p = await conStock(30);
    const { delivery } = await createPhoneOrder(T(admin()), { storeId: primo.id, items: [{ productId: p.id, qty: 10 }], note: 'PRB' });
    await prepareDelivery(T(admin()), delivery.id);
    const recibida = await receiveDelivery(T(userOf(primo)), delivery.id, { name: primo.managerName, image: SIGNATURE });
    const inv = (await repo.invoices.get(recibida.invoiceId!)) as Invoice;
    expect(inv.sellerId).toBe(andres.id);
    expect(puedeRegistrarPago(actorOf(andres), 'tabaco', inv)).toBe(true);
    expect(puedeRegistrarPago(actorOf(yanelis), 'tabaco', inv)).toBe(false);
    expect(puedeRegistrarPago(actorOf(admin()), 'tabaco', inv)).toBe(true);
    expect(puedeAnularPago(actorOf(andres), 'tabaco')).toBe(false);
    expect(puedeAnularPago(actorOf(admin()), 'tabaco')).toBe(true);
    await expect(recordInvoicePayment(T(yanelis), inv.id, { amount: 1, method: 'efectivo' })).rejects.toThrow(ForbiddenError);
    await expect(recordInvoicePayment(T(userOf(primo)), inv.id, { amount: 1, method: 'efectivo' })).rejects.toThrow(ForbiddenError);
    const suyo = await recordInvoicePayment(T(andres), inv.id, { amount: 10, method: 'efectivo' });
    expect(suyo).toMatchObject({ recordedBy: andres.id, recordedByName: andres.name });
    await expect(anularPago(T(andres), suyo.id, { motivo: 'me equivoqué' })).rejects.toThrow(ForbiddenError);
    await recordInvoicePayment(T(admin()), inv.id, { amount: 5, method: 'efectivo' });
    expect((await getInvoice(T(admin()), inv.id)).paid).toBe(15);
  });

  it('pedido por teléfono con «¿Cómo paga?»: pendiente hasta el día dicho, con el abono anotado al entregar', async () => {
    enDia(NOW);
    const primo = store('Bodega El Primo');
    const p = await conStock(30);
    const { delivery, reorder } = await createPhoneOrder(T(admin()), {
      storeId: primo.id,
      items: [{ productId: p.id, qty: 10 }],
      note: 'PRB',
      cobro: { modo: 'pendiente', vence: '2026-12-15', nota: 'paga el martes', abono: 20, metodo: 'efectivo' },
    });
    expect(reorder.cobro).toMatchObject({ modo: 'pendiente', vence: '2026-12-15', abono: 20 });
    await prepareDelivery(T(admin()), delivery.id);
    const recibida = await receiveDelivery(T(admin()), delivery.id, { name: primo.managerName, image: SIGNATURE });
    const v = await getInvoice(T(admin()), recibida.invoiceId!);
    expect(v).toMatchObject({ dueOn: '2026-12-15', estado: 'parcial', paid: 20, cobro: { modo: 'pendiente', nota: 'paga el martes' } });
    // Si entrega quien no es Administración, el pago no lo anota él: queda pendiente con una nota.
    const otro = await createPhoneOrder(T(admin()), { storeId: primo.id, items: [{ productId: p.id, qty: 5 }], note: 'PRB', cobro: { modo: 'ahora', metodo: 'efectivo' } });
    await prepareDelivery(T(admin()), otro.delivery.id);
    const r2 = await receiveDelivery(T(userOf(primo)), otro.delivery.id, { name: primo.managerName, image: SIGNATURE });
    const v2 = await getInvoice(T(admin()), r2.invoiceId!);
    expect(v2.estado).toBe('pendiente');
    expect(v2.cobro?.nota).toMatch(/falta que Administración anote el pago/);
  });
});

describe('la venta vieja de contado sin pagos (como la F-0053)', () => {
  it('no se da por pagada: Pendiente hasta la venta + 7 y Vencida después; se le puede registrar el pago', async () => {
    enDia('2026-11-30T15:00:00Z');
    const { invoice } = await venta({ method: 'cuenta' }, 2);
    // Como quedaban antes de la ronda 8: «a cuenta» sin días de crédito y sin «¿Cómo paga?».
    const vieja: Invoice = { ...invoice, creditDays: 0, dueOn: '2026-11-30' };
    delete vieja.cobro;
    await repo.invoices.put(vieja);
    expect(venceEl(vieja)).toBe('2026-12-07');
    enDia(NOW);
    let v = await getInvoice(T(admin()), vieja.id);
    expect(v).toMatchObject({ estado: 'pendiente', vence: '2026-12-07', overdue: false });
    enDia('2026-12-08T15:00:00Z');
    v = await getInvoice(T(admin()), vieja.id);
    expect(v).toMatchObject({ estado: 'vencida', diasVencida: 1, overdue: true });
    await recordInvoicePayment(T(admin()), vieja.id, { amount: v.balance, method: 'efectivo' });
    expect((await getInvoice(T(admin()), vieja.id)).estado).toBe('pagada');
    enDia(NOW);
  });
});

describe('lo que se debe', () => {
  it('Por cobrar: de la más vieja a la más nueva, con el total, lo vencido y lo de cada cliente; el filtro suma lo suyo', async () => {
    enDia(NOW);
    const otra = (await crearPersona(T(admin()), { nombre: 'PRB Persona Dos', telefono: '' })).persona;
    const p = await conStock(10);
    enDia('2026-11-20T15:00:00Z');
    const a = (await quickSale(T(admin()), { storeId: otra.id, items: [{ productId: p.id, pack: 'unidad', packQty: 1 }], payment: { method: 'cuenta' }, edadComprobada: true })).invoice;
    enDia('2026-12-01T15:00:00Z');
    const b = (await quickSale(T(admin()), { storeId: otra.id, items: [{ productId: p.id, pack: 'unidad', packQty: 2 }], payment: { method: 'cuenta', abono: { amount: 1, method: 'efectivo' } }, edadComprobada: true })).invoice;
    enDia(NOW);
    const { ventas, porCobrar } = await ventasDelAlmacen(T(admin()));
    const r = resumenPorCobrar(porCobrar, { clienteId: otra.id });
    expect(r.filas.map((x) => x.code)).toEqual([a.code, b.code]);
    expect(r.total).toBe(Math.round((a.total + b.total - 1) * 100) / 100);
    expect(r.vencido).toBe(a.total); // la del 20 nov venció el 27
    expect(r.porCliente).toEqual([expect.objectContaining({ clienteId: otra.id, saldo: r.total, vencido: a.total, ventas: 2 })]);
    expect(r.filas[0]).toMatchObject({ estado: 'vencida', dias: 13, origen: 'Venta rápida' });
    // En todas las ventas, el total por cobrar es la suma de los saldos de las que deben.
    const todas = resumenPorCobrar(porCobrar);
    const deben = filtrarVentas(ventas, { periodo: 'rango', desde: '2026-01-01', hasta: '2026-12-31', estado: 'debe' }, new Date(NOW));
    const t = totalesVentas(deben);
    expect(t.porCobrar).toBeCloseTo(deben.reduce((s, x) => s + x.saldo, 0), 2);
    expect(todas.total).toBeGreaterThanOrEqual(t.porCobrar - 0.001);
    const soloVencidas = filtrarVentas(ventas, { periodo: 'rango', desde: '2026-01-01', hasta: '2026-12-31', estado: 'vencida' }, new Date(NOW));
    expect(soloVencidas.every((x) => x.estado === 'vencida')).toBe(true);
    expect(soloVencidas.some((x) => x.code === a.code)).toBe(true);
    // En la ficha de Clientes: lo que debe y lo vencido.
    const clientes = await listarClientes(T(admin()));
    const fila = clientes.porClase.persona.find((x) => x.store.id === otra.id)!;
    expect(fila).toMatchObject({ saldo: r.total, vencido: a.total });
  });
});
