// Ronda 11 · el envío de la fábrica (pedido del 10/12): la «CONTROL DE EMPAQUE» se carga tal como la manda la
// fábrica (título, fecha de envío, resumen, un bloque por cliente con sus encabezados y su TOTAL, capas «HAB/CON/MAD»,
// CAN/MZ y TOTAL/UNID), y al recibir, un bulto puede traer un mazo que la lista ponía en otro: se anota en ese bulto
// y no cuenta como falta («llegó en otro bulto»). Todo con datos inventados.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Arrival, Bale, LineId, Product, User } from '../../src/data/types';
import type { LineRepo } from '../../src/data/repo';
import { openCoreRepo, openLineRepo } from '../../src/data/local/dexie';
import { WAREHOUSE, findNegative } from '../../src/domain/ledger';
import type { Actor } from '../../src/domain/permissions';
import {
  arrivalDifferences,
  baleStatusFor,
  capaCell,
  countedOf,
  detectPackingColumns,
  differencesCsv,
  groupIntoBales,
  matchPackingProduct,
  packingTotals,
  parsePackingList,
  receivedFromBales,
  reshapePackingRows,
  shipDateFrom,
  unitCostInBales,
  type MatchProduct,
} from '../../src/domain/receiving';
import { parseNumber } from '../../src/lib/sheets';
import { seedEverything } from '../../src/seed';
import { type Ctx, lineCtx } from '../../src/services/context';
import { loadInventory, receiveArrival } from '../../src/services/inventory';
import { checkBale, savePackingList, startBaleCheck } from '../../src/services/receiving';

const P = 'pruebas-ronda11-';
const NOW = new Date('2026-12-10T15:00:00Z');
let repo: LineRepo;
let admin: Actor;
let products: Product[];

const actorOf = (line: LineId, u: User): Actor => ({ accountId: `${line}:${u.id}`, userId: u.id, role: u.role, line, storeId: u.storeId, name: u.name, readOnly: false });
const T = (a: Actor): Ctx => lineCtx('tabaco', a, { repo, now: () => NOW });
const bySku = (sku: string) => products.find((p) => p.sku === sku)!;

beforeAll(async () => {
  const repos = { tabaco: openLineRepo('tabaco', P), cafe: openLineRepo('cafe', P) };
  await seedEverything(openCoreRepo(P), repos, NOW);
  repo = repos.tabaco;
  const users = await repo.users.all();
  admin = actorOf('tabaco', users.find((u) => u.role === 'admin')!);
  products = await repo.products.all();
}, 60_000);

/** Una «CONTROL DE EMPAQUE» como la de la fábrica, con clientes inventados (Alfa y Beta). */
const FABRICA: string[][] = [
  ['CONTROL DE EMPAQUE', '', '', '', '', ''],
  ['FECHA DE ENVIO: 5/12/2026', '', '', '', '', ''],
  ['CLIENTES', 'TOTAL DE MAZOS', 'TOTAL DE TABACOS', '', '', ''],
  ['ALFA', '62', '1,550', '', '', ''],
  ['BETA', '30', '750', '', '', ''],
  ['CANTIDAD TOTAL DE BULTOS', 'TOTAL DE MAZOS', 'TOTAL DE TABACOS', '', '', ''],
  ['3', '92', '2,300', '', '', ''],
  ['CONTROL DE EMPAQUE', '', '', '', '', ''],
  ['CLIENTE: ALFA', '', '', '', '', ''],
  ['NOMBRE', 'MEDIDA', 'CAPA', 'CAN/MZ', 'TOTAL/UNID', '#BULTO'],
  ['TORO', '6*52', 'HAB', '52', '1,300', '1'],
  ['TORPEDO', '6 1/8*52', 'MAD', '10', '250', ''],
  ['TOTAL', '', '', '62', '1,550', ''],
  ['', '', '', '', '', ''],
  ['CONTROL DE EMPAQUE', '', '', '', '', ''],
  ['CLIENTE: BETA', '', '', '', '', ''],
  ['NOMBRE', 'MEDIDA', 'CAPA', 'CAN/MZ', 'TOTAL/UNID', '#BULTO'],
  ['ROBUSTO', '5*50', 'MAD', '20', '500', '2'],
  ['GORDO', '6*60', 'HAB, CON,MAD', '10', '250', '3'],
  ['TOTAL BETA', '', '', '30', '750', ''],
];

describe('la lista de la fábrica tal como viene', () => {
  it('encuentra los encabezados, quita títulos, totales y encabezados repetidos y anota para quién es cada fila', () => {
    const { table, info } = reshapePackingRows(FABRICA);
    expect(table.headers).toEqual(['NOMBRE', 'MEDIDA', 'CAPA', 'CAN/MZ', 'TOTAL/UNID', '#BULTO', 'Para (cliente)']);
    expect(detectPackingColumns(table.headers)).toEqual({ name: 0, vitola: 1, capa: 2, qty: 3, units: 4, bale: 5, client: 6 });
    expect(table.rows.map((r) => r[6])).toEqual(['Alfa', 'Alfa', 'Alfa', 'Beta', 'Beta', 'Beta']);
    expect(info).toEqual({
      shipDate: '2026-12-05',
      declared: { bales: 3, qty: 92, units: 2300 },
      declaredByClient: [
        { client: 'Alfa', qty: 62, units: 1550 },
        { client: 'Beta', qty: 30, units: 750 },
      ],
      clients: ['Alfa', 'Beta'],
      reshaped: true,
    });
  });

  it('lee cada fila: capas abreviadas, tabacos por mazo de TOTAL/UNID, el bulto de arriba y la capa mezclada para elegir', () => {
    const { table } = reshapePackingRows(FABRICA);
    const r = parsePackingList(table, detectPackingColumns(table.headers), products);
    expect(r.lines.map((l) => [l.bale, l.client, l.qty, l.units, l.perBundle])).toEqual([
      ['1', 'Alfa', 52, 1300, 25],
      ['1', 'Alfa', 10, 250, 25],
      ['2', 'Beta', 20, 500, 25],
      ['3', 'Beta', 10, 250, 25],
    ]);
    expect(r.lines[0]!.productId).toBe(bySku('TB-MZ-TOR-HAB52').id);
    expect(r.lines[1]!.productId).toBe(products.find((p) => p.name === 'Torpedo 6⅛ × 52 · Maduro')!.id);
    expect(r.lines[2]!.productId).toBe(bySku('TB-MZ-ROB-MAD50').id);
    // «HAB, CON,MAD» no es un producto: se elige a mano (y se ve tal cual).
    expect(r.lines[3]).toMatchObject({ productId: null, mixed: true, text: '6*60 HAB, CON,MAD GORDO' });
    expect(r.skipped.map((s) => s.reason)).toEqual(['Fila de totales', 'Fila de totales']);
    // Lo leído cuadra con el resumen de la hoja.
    expect(packingTotals(r.lines)).toEqual({
      bales: 3,
      qty: 92,
      units: 2300,
      byClient: [
        { client: 'Alfa', bales: 1, qty: 62, units: 1550 },
        { client: 'Beta', bales: 2, qty: 30, units: 750 },
      ],
    });
  });

  it('una hoja normal (encabezados arriba) sale igual que antes', () => {
    const { table, info } = reshapePackingRows([
      ['Bulto', 'Medida o vitola', 'Capa', 'Mazos'],
      ['1', '6x52 Toro', 'Habano', '5'],
    ]);
    expect(table).toEqual({ headers: ['Bulto', 'Medida o vitola', 'Capa', 'Mazos'], rows: [['1', '6x52 Toro', 'Habano', '5']] });
    expect(info).toMatchObject({ clients: [], reshaped: false, declaredByClient: [] });
  });

  it('capas y fechas como las escribe la fábrica', () => {
    expect(capaCell('HAB')).toEqual({ text: 'Habano', mixed: false });
    expect(capaCell('mad')).toEqual({ text: 'Maduro', mixed: false });
    expect(capaCell('CON')).toEqual({ text: 'Connecticut', mixed: false });
    expect(capaCell('DOBLE CAPA')).toEqual({ text: 'Doble capa', mixed: false });
    expect(capaCell('HAB,MAD').mixed).toBe(true);
    expect(capaCell('MIXTO').mixed).toBe(true);
    expect(capaCell('Corojo')).toEqual({ text: 'Corojo', mixed: false });
    expect(shipDateFrom('5/12/2026')).toBe('2026-12-05');
    expect(shipDateFrom('2026-12-05')).toBe('2026-12-05');
    expect(shipDateFrom('sin fecha')).toBeUndefined();
    // «1,300» de la fábrica son mil trescientos; «10,90» sigue siendo decimal.
    expect(parseNumber('1,300')).toBe(1300);
    expect(parseNumber('135,468')).toBe(135468);
    expect(parseNumber('1,234,567')).toBe(1234567);
    expect(parseNumber('10,90')).toBe(10.9);
    expect(parseNumber('1,5')).toBe(1.5);
    expect(parseNumber('1.234,50')).toBe(1234.5);
  });

  it('«BXP» es el Box Press; sin «BXP», el redondo', () => {
    const base = { active: true, unitName: 'mazo' as Product['unitName'] };
    const list: MatchProduct[] = [
      { id: 'g-hab', name: 'Gordo 6 × 60 · Habano', sku: 'G1', ...base, attrs: { vitola: 'Gordo', lengthIn: 6, ringGauge: 60, capa: 'habano' } },
      { id: 'g-bxp', name: 'Gordo Box Press 6 × 60 · Habano', sku: 'G2', ...base, attrs: { vitola: 'Gordo', lengthIn: 6, ringGauge: 60, capa: 'habano' } },
    ];
    expect(matchPackingProduct(list, { text: '6*60 Habano GORDO BXP' }).productId).toBe('g-bxp');
    expect(matchPackingProduct(list, { text: '6*60 Habano GORDO' }).productId).toBe('g-hab');
  });

  it('cada bulto guarda para quién viene (sin repetir)', () => {
    const b = groupIntoBales([
      { bale: '116', productId: 'a', qty: 25, unitCost: 1, client: 'Alfa' },
      { bale: '116', productId: 'b', qty: 17, unitCost: 1, client: 'Beta' },
      { bale: '116', productId: 'c', qty: 2, unitCost: 1, client: 'Beta' },
      { bale: '117', productId: 'a', qty: 3, unitCost: 1 },
    ]);
    expect(b.map((x) => [x.number, x.client])).toEqual([
      ['116', 'Alfa, Beta'],
      ['117', undefined],
    ]);
  });
});

describe('un mazo que llegó en otro bulto', () => {
  const bales: Bale[] = [
    { id: 'b7', number: '7', items: [{ productId: 'x', qty: 10, unitCost: 10 }], status: 'falta', counted: { x: 8 } },
    { id: 'b9', number: '9', items: [{ productId: 'y', qty: 5, unitCost: 8 }], status: 'distinto', counted: { y: 5 }, extras: [{ productId: 'x', qty: 2, unitCost: 10 }] },
  ];

  it('el bulto queda «vino otro»; entra todo lo contado y no se reclama lo que solo cambió de bulto', () => {
    expect(baleStatusFor(bales[1]!, { y: 5 }, false, [{ qty: 2 }])).toBe('distinto');
    expect(baleStatusFor(bales[1]!, { y: 5 }, true, [{ qty: 2 }])).toBe('danado');
    expect(countedOf(bales[1]!, 'x')).toBe(2);
    expect(receivedFromBales(bales)).toEqual([
      { productId: 'x', expected: 10, qty: 10, unitCost: 10 },
      { productId: 'y', expected: 5, qty: 5, unitCost: 8 },
    ]);
    const r = arrivalDifferences(bales);
    expect(r.byProduct.find((x) => x.productId === 'x')).toEqual({ productId: 'x', expected: 10, counted: 10, diff: 0, value: 0, moved: 2 });
    expect(r).toMatchObject({ diff: 0, value: 0, moved: 2, withIssues: 2 });
    expect(r.rows.find((x) => x.bale === '9' && x.productId === 'x')).toMatchObject({ expected: 0, counted: 2, diff: 2, extra: true });
    const csv = differencesCsv(r, (id) => ({ name: id === 'x' ? 'Toro' : 'Robusto', sku: id, unitName: 'mazo' }), { code: 'IMP-1', supplier: 'Fábrica' });
    expect(csv).toContain('Llegaron en otro bulto (no faltan): 2');
    expect(csv).toContain('No venía en este bulto');
  });
});

describe('recibir el envío (servicios)', () => {
  let arrival: Arrival;
  const qty = async (productId: string) => (await loadInventory(T(admin))).balances.qty(WAREHOUSE, productId);

  it('guardar la lista con para quién es cada bulto y el día que salió', async () => {
    const pending = (await repo.arrivals.all()).find((a) => a.status === 'transito')!;
    const toro = bySku('TB-MZ-TOR-HAB52');
    const rob = bySku('TB-MZ-ROB-MAD50');
    const a = await savePackingList(T(admin), pending.id, {
      shippedOn: '2026-12-05',
      bales: [
        { number: '1', client: 'Alfa', items: [{ productId: toro.id, qty: 52 }] },
        { number: '2', client: 'Beta', items: [{ productId: rob.id, qty: 20 }] },
      ],
    });
    expect(a.shippedOn).toBe('2026-12-05');
    expect(a.bales!.map((b) => [b.number, b.client])).toEqual([
      ['1', 'Alfa'],
      ['2', 'Beta'],
    ]);
    await expect(savePackingList(T(admin), pending.id, { shippedOn: '5/12/2026', bales: [{ number: '1', items: [{ productId: toro.id, qty: 1 }] }] })).rejects.toThrow(/AAAA-MM-DD/);
  });

  it('un bulto con un mazo de otro bulto, otro que no llegó: entra lo contado y solo se reclama lo que falta de verdad', async () => {
    arrival = (await repo.arrivals.all()).find((a) => a.status === 'aduana' && a.bales?.length)!;
    await startBaleCheck(T(admin), arrival.id);
    const bales = (await repo.arrivals.get(arrival.id))!.bales!;
    const singles = bales.filter((b) => b.items.length === 1);
    // A y B de productos distintos; C, uno que no llegó.
    const A = singles[0]!;
    const B = singles.find((b) => b.items[0]!.productId !== A.items[0]!.productId)!;
    const C = singles.find((b) => b.id !== A.id && b.id !== B.id && b.items[0]!.productId !== A.items[0]!.productId)!;
    const pA = A.items[0]!.productId;
    const pC = C.items[0]!.productId;
    const before = new Map<string, number>();
    for (const it of arrival.items) before.set(it.productId, await qty(it.productId));

    // A: faltan 2 mazos…
    expect((await checkBale(T(admin), arrival.id, A.id, { counted: { [pA]: A.items[0]!.qty - 2 } })).status).toBe('falta');
    // …que aparecieron en B (lo de B, completo).
    const b = await checkBale(T(admin), arrival.id, B.id, { counted: { [B.items[0]!.productId]: B.items[0]!.qty }, extras: [{ productId: pA, qty: 2 }] });
    expect(b.status).toBe('distinto');
    // Con el costo de ese producto en la importación (el promedio de sus bultos).
    expect(b.extras).toEqual([{ productId: pA, qty: 2, unitCost: unitCostInBales(bales, pA) }]);
    // Un producto que no existe no se anota.
    await expect(checkBale(T(admin), arrival.id, B.id, { extras: [{ productId: 'no-existe', qty: 1 }] })).rejects.toThrow(/ya no existe/);
    // C no llegó: todo en cero, con su nota.
    const c = await checkBale(T(admin), arrival.id, C.id, { noLlego: true });
    expect(c).toMatchObject({ status: 'falta', note: 'No llegó', counted: { [pC]: 0 } });

    const r = arrivalDifferences((await repo.arrivals.get(arrival.id))!.bales!);
    expect(r.moved).toBe(2);
    expect(r.byProduct.find((x) => x.productId === pA)).toMatchObject({ diff: 0, moved: 2 });

    for (const x of bales.filter((x) => ![A.id, B.id, C.id].includes(x.id))) await checkBale(T(admin), arrival.id, x.id, { bien: true });
    await receiveArrival(T(admin), arrival.id);
    // pA entró completo (2 en B), pC no entró (C no llegó; si pC viene en otros bultos, entra lo de esos).
    const listedC = bales.filter((x) => x.id !== C.id).flatMap((x) => x.items).filter((i) => i.productId === pC).reduce((s, i) => s + i.qty, 0);
    const listedA = bales.flatMap((x) => x.items).filter((i) => i.productId === pA).reduce((s, i) => s + i.qty, 0);
    expect(await qty(pA)).toBe(before.get(pA)! + listedA);
    expect(await qty(pC)).toBe(before.get(pC)! + listedC);
    expect(findNegative(await repo.movements.all())).toBeNull();
  });
});
