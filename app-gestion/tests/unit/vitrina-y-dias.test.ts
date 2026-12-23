// La vitrina del Inicio (cuánto queda de lo que más se vende), los días que más pesaron en el mes,
// quién compró más y «Por cobrar». Datos inventados.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Invoice, Product, User } from '../../src/data/types';
import { openCoreRepo, openLineRepo } from '../../src/data/local/dexie';
import type { LineRepo } from '../../src/data/repo';
import { ID_MOSTRADOR } from '../../src/domain/clientes';
import { vigente } from '../../src/domain/invoices';
import type { Actor } from '../../src/domain/permissions';
import { type DiaDeVenta, diasFuertes, frasesDelMes, semanaDe, tramoDeSemana } from '../../src/domain/ventas-dia';
import { type EntradaVitrina, armarVitrina, porDibujo, textoDeDias } from '../../src/domain/vitrina';
import { round2 } from '../../src/lib/money';
import { monthKey, toIsoDate } from '../../src/lib/time';
import { seedEverything } from '../../src/seed';
import { balances, porCobrarTotal, pnlByMonth } from '../../src/services/analytics';
import { type Ctx, ForbiddenError, lineCtx } from '../../src/services/context';
import { stockSummary } from '../../src/services/inventory';
import { ventasDelMes } from '../../src/services/ventas-dia';
import { vitrina } from '../../src/services/vitrina';

const P = 'pruebas-vitrina-';
const NOW = new Date('2026-12-03T15:00:00Z');

const tabaco = (id: string, attrs: Product['attrs'], extra: Partial<Product> = {}): Product => ({ id, name: id, familyName: id, active: true, unitName: 'mazo', attrs, ...extra }) as Product;

describe('la vitrina', () => {
  const productos = [
    tabaco('Toro', { lengthIn: 6, ringGauge: 52, vitola: 'Toro', capa: 'habano' }),
    tabaco('Robusto', { lengthIn: 5, ringGauge: 50, vitola: 'Robusto', capa: 'habano' }),
    tabaco('Robusto maduro', { lengthIn: 5, ringGauge: 50, vitola: 'Robusto', capa: 'maduro' }, { familyName: 'Robusto' }),
    tabaco('Torpedo', { lengthIn: 6.125, ringGauge: 52, vitola: 'Torpedo', capa: 'habano' }),
    tabaco('Sin medida', {}),
    tabaco('No se vende', { lengthIn: 6, ringGauge: 60, vitola: 'Gordo', capa: 'habano' }),
    tabaco('Retirado', { lengthIn: 6, ringGauge: 60, vitola: 'Gordo', capa: 'habano' }, { active: false }),
  ];
  const entrada: EntradaVitrina = {
    productos,
    quedan: new Map([['Toro', 151], ['Torpedo', 525], ['Robusto maduro', 4], ['No se vende', 80], ['Retirado', 9]]),
    vendidos: new Map([['Toro', 650], ['Robusto', 474], ['Torpedo', 814], ['Robusto maduro', 300], ['Sin medida', 999], ['Retirado', 700]]),
    dias: 30,
  };

  it('va de lo que más se vende a lo que menos, solo lo activo, con medida y con ventas', () => {
    expect(armarVitrina(entrada).map((x) => x.productId)).toEqual(['Torpedo', 'Toro', 'Robusto', 'Robusto maduro']);
    expect(armarVitrina(entrada, 2)).toHaveLength(2);
  });

  it('dice cuánto queda y para cuántos días da al ritmo de esos 30 días', () => {
    const [torpedo, toro, robusto, maduro] = armarVitrina(entrada);
    expect(torpedo).toMatchObject({ quedan: 525, dias: 19, estado: 'bien' });
    expect(toro).toMatchObject({ quedan: 151, dias: 6, estado: 'poco' });
    // Agotado: cero días, sin inventar.
    expect(robusto).toMatchObject({ quedan: 0, dias: 0, estado: 'agotado' });
    // Queda algo, pero no llega al día.
    expect(maduro).toMatchObject({ quedan: 4, dias: 0, estado: 'poco' });
  });

  it('la medida se escribe una sola vez aunque el nombre ya la traiga', () => {
    const conMedida = tabaco('r', { lengthIn: 5, ringGauge: 50, vitola: 'Robusto', capa: 'maduro' }, { familyName: 'Box Press Robusto 5 × 50' });
    const [f] = armarVitrina({ productos: [conMedida], quedan: new Map([['r', 10]]), vendidos: new Map([['r', 5]]), dias: 30 });
    expect(f).toMatchObject({ nombre: 'Box Press Robusto', medida: '5 × 50', capa: 'Maduro', quedanTexto: '10 mazos' });
  });

  it('los días se dicen corto', () => {
    expect(textoDeDias({ dias: 19, estado: 'bien' })).toBe('19 días');
    expect(textoDeDias({ dias: 1, estado: 'poco' })).toBe('1 día');
    expect(textoDeDias({ dias: 0, estado: 'poco' })).toBe('< 1 día');
    expect(textoDeDias({ dias: 400, estado: 'bien' })).toBe('+90 días');
    expect(textoDeDias({ dias: 0, estado: 'agotado' })).toBe('Se acabó');
  });

  it('cada tabaco dibujado vale una cantidad redonda y nunca salen más de seis', () => {
    expect(porDibujo([525, 151, 0])).toBe(100);
    expect(porDibujo([48, 12])).toBe(10);
    expect(porDibujo([6, 2])).toBe(1);
    expect(porDibujo([0, 0])).toBe(1);
    for (const max of [1, 7, 13, 61, 299, 601, 1_250, 40_000]) {
      const n = porDibujo([max]);
      expect(Math.ceil(max / n)).toBeLessThanOrEqual(6);
      expect(String(n)).toMatch(/^(1|2|5)0*$/);
    }
  });
});

describe('los días que más pesan', () => {
  const dia = (d: number, monto: number): DiaDeVenta => ({ dia: `2026-12-${String(d).padStart(2, '0')}`, monto, unidades: Math.round(monto / 33), ventas: monto ? 1 : 0 });
  const mes = (montos: Record<number, number>) => Array.from({ length: 31 }, (_, i) => dia(i + 1, montos[i + 1] ?? 0));

  it('los menos días que juntan la mitad de lo vendido', () => {
    const r = diasFuertes(mes({ 1: 600, 2: 14_000, 4: 6_000, 5: 4_500, 8: 2_500, 15: 35_000, 16: 40_000, 17: 2_600, 22: 9_000 }));
    expect(r.dias).toEqual(['2026-12-15', '2026-12-16']);
    expect(r.parte).toBeCloseTo(75_000 / 114_200, 6);
    expect(frasesDelMes(mes({ 1: 600, 2: 14_000, 4: 6_000, 5: 4_500, 8: 2_500, 15: 35_000, 16: 40_000, 17: 2_600, 22: 9_000 }), '2026-12').titulo).toBe('2 días hicieron el 66 % de diciembre');
  });

  it('un solo día que hizo más de la mitad', () => {
    const f = frasesDelMes(mes({ 3: 900, 9: 100, 11: 150, 20: 200 }), '2026-12');
    expect(f.titulo).toBe('1 día hizo el 67 % de diciembre');
    expect(f.fuertes).toEqual(['2026-12-03']);
  });

  it('un mes parejo no presume de días fuertes: dice cuál fue el mejor', () => {
    const parejo = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i + 1, 1_000 + i]));
    const f = frasesDelMes(mes(parejo), '2026-12');
    expect(f.titulo).toBe('Ventas parejas en diciembre: el mejor día fue el 24');
    expect(f.fuertes).toEqual(['2026-12-24']);
  });

  it('con uno, dos o tres días de venta no hay nada que comparar', () => {
    expect(frasesDelMes(mes({ 5: 100, 6: 300 }), '2026-12').titulo).toBe('En diciembre se vendió 2 días');
    expect(frasesDelMes(mes({ 5: 100 }), '2026-12').titulo).toBe('En diciembre se vendió 1 día');
    expect(frasesDelMes(mes({}), '2026-12')).toEqual({ titulo: 'Sin ventas en diciembre', fuertes: [] });
  });

  it('la semana es de lunes a domingo y no se sale del mes', () => {
    expect(semanaDe('2026-12-16')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(tramoDeSemana('2026-12-02', mes({}))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  });
});

describe('con el libro de verdad', () => {
  let repo: LineRepo;
  let users: User[];
  const actorOf = (u: User): Actor => ({ accountId: `tabaco:${u.id}`, userId: u.id, role: u.role, line: 'tabaco', storeId: u.storeId, name: u.name, readOnly: false });
  const T = (u: User): Ctx => lineCtx('tabaco', actorOf(u), { repo, now: () => NOW });
  const admin = () => users.find((u) => u.role === 'admin')!;
  const vendedor = () => users.find((u) => u.role === 'seller')!;

  beforeAll(async () => {
    const repos = { tabaco: openLineRepo('tabaco', P), cafe: openLineRepo('cafe', P) };
    await seedEverything(openCoreRepo(P), repos, NOW);
    repo = repos.tabaco;
    users = await repo.users.all();
  });

  it('«Por cobrar» suma lo liquidado y las facturas sin pagar', async () => {
    const b = await balances(T(admin()));
    expect(b.invoicesReceivable).toBeGreaterThan(0);
    expect(porCobrarTotal(b)).toBe(round2(b.receivable + b.invoicesReceivable));
  });

  it('la vitrina cuadra con el almacén', async () => {
    const filas = await vitrina(T(admin()));
    expect(filas.length).toBeGreaterThan(3);
    const { lines } = await stockSummary(T(admin()));
    for (const f of filas) expect(f.quedan).toBe(lines.get(f.productId)!.available);
  });

  it('los días del mes suman lo mismo que Contabilidad', async () => {
    const meses = await pnlByMonth(T(admin()), 3);
    for (const m of meses.filter((x) => x.revenue > 0)) {
      const v = await ventasDelMes(T(admin()), { mes: m.month });
      expect(v.total).toBe(m.revenue);
      expect(v.unidades).toBe(m.units);
      expect(round2(v.dias.reduce((a, d) => a + d.monto, 0))).toBe(m.revenue);
      expect(v.dias.every((d) => d.dia.startsWith(m.month))).toBe(true);
    }
  });

  it('cada día dice qué se vendió y a quién, y cuadra con el día', async () => {
    const v = await ventasDelMes(T(admin()), {});
    expect(v.meses[0]).toBe(v.mes);
    const mejor = [...v.dias].sort((a, b) => b.monto - a.monto)[0]!;
    const d = v.detalle[mejor.dia]!;
    expect(round2(d.productos.reduce((a, x) => a + x.monto, 0))).toBe(mejor.monto);
    expect(round2(d.clientes.reduce((a, x) => a + x.monto, 0))).toBe(mejor.monto);
    expect(d.productos[0]!.monto).toBeGreaterThanOrEqual(d.productos.at(-1)!.monto);
  });

  it('quién compró más: de mayor a menor, y el mostrador aparte porque no es un cliente', async () => {
    const base = (await repo.invoices.all()).find(vigente)!;
    const nueva: Invoice = { ...base, id: 't-prueba-mostrador', code: 'PRB-1', storeId: ID_MOSTRADOR, issuedAt: NOW.toISOString(), subtotal: base.subtotal };
    await repo.invoices.put(nueva);
    const v = await ventasDelMes(T(admin()), { mes: monthKey(NOW) });
    expect(v.compradores.map((c) => c.storeId)).not.toContain(ID_MOSTRADOR);
    expect(v.mostrador).toMatchObject({ compras: 1 });
    expect(v.mostrador!.monto).toBeGreaterThanOrEqual(base.subtotal);
    const montos = v.compradores.map((c) => c.monto);
    expect(montos).toEqual([...montos].sort((a, b) => b - a));
    const suma = v.compradores.reduce((a, c) => a + c.parte, 0) + v.mostrador!.parte;
    expect(suma).toBeCloseTo(1, 6);
    // Anulada: deja de contar.
    await repo.invoices.put({ ...nueva, anulada: { at: NOW.toISOString(), by: 'x', byName: 'x', motivo: 'prueba', devuelto: 0 } });
    expect((await ventasDelMes(T(admin()), { mes: monthKey(NOW) })).mostrador).toBeNull();
    await repo.invoices.remove(nueva.id);
  });

  it('el día se cuenta en la hora de Miami', async () => {
    const base = (await repo.invoices.all()).find(vigente)!;
    // 2 de diciembre, 9:30 de la noche en Miami: en UTC ya es día 3.
    await repo.invoices.put({ ...base, id: 't-prueba-noche', code: 'PRB-2', issuedAt: '2026-12-03T02:30:00.000Z' });
    const v = await ventasDelMes(T(admin()), { mes: '2026-12' });
    expect(toIsoDate('2026-12-03T02:30:00.000Z')).toBe('2026-12-02');
    expect(v.dias.find((d) => d.dia === '2026-12-02')!.monto).toBeGreaterThanOrEqual(base.subtotal);
    await repo.invoices.remove('t-prueba-noche');
  });

  it('un vendedor no ve ni la vitrina de Administración ni las ventas del mes', async () => {
    await expect(vitrina(T(vendedor()))).rejects.toThrow(ForbiddenError);
    await expect(ventasDelMes(T(vendedor()), {})).rejects.toThrow(ForbiddenError);
  });
});
