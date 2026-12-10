// Ronda 11 · la lista que llena la fábrica por su enlace (migración tabaco_11): las filas se revisan igual que en
// el servidor, se suman por bulto y por cliente, se leen del Excel de la fábrica tal cual, y Miami las carga con el
// mismo importador de la lista de empaque. Datos inventados (clientes Alfa y Beta).
import { describe, expect, it } from 'vitest';
import {
  filasDesdeHoja,
  hojaDesdeFilas,
  limpiarFila,
  porBulto,
  revisarFilaFabrica,
  siguienteBulto,
  totalesFabrica,
  type FilaFabrica,
} from '../../src/domain/envio-fabrica';
import { detectPackingColumns, parsePackingList, type MatchProduct } from '../../src/domain/receiving';

const FILAS: FilaFabrica[] = [
  { bulto: '1', nombre: 'TORO', medida: '6*52', capa: 'HAB', mazos: 52, tabacos: 1300, para: 'ALFA' },
  { bulto: '1', nombre: 'TORPEDO', medida: '6 1/8*52', capa: 'MAD', mazos: 10, tabacos: 250, para: 'Alfa' },
  { bulto: '2', nombre: 'ROBUSTO', medida: '5*50', capa: 'MAD', mazos: 20, para: 'Beta' },
  { bulto: '3', nombre: 'GORDO', medida: '6*60', capa: 'HAB, CON,MAD', mazos: 10, tabacos: 250, para: 'Beta' },
];

describe('las filas de la fábrica', () => {
  it('se revisan igual que en el servidor', () => {
    expect(FILAS.map((f, i) => revisarFilaFabrica(f, i + 1))).toEqual([null, null, null, null]);
    expect(revisarFilaFabrica({ bulto: ' ', nombre: 'TORO', mazos: 2 }, 3)).toBe('Fila 3: falta el número de bulto.');
    expect(revisarFilaFabrica({ bulto: '1', mazos: 2 }, 1)).toBe('Fila 1: escribe el nombre o la medida del tabaco.');
    expect(revisarFilaFabrica({ bulto: '1', nombre: 'TORO', mazos: 0 }, 1)).toMatch(/los mazos van de 1/);
    expect(revisarFilaFabrica({ bulto: '1', nombre: 'TORO', mazos: 2.5 }, 1)).toMatch(/sin decimales/);
    expect(revisarFilaFabrica({ bulto: '1', nombre: 'TORO', mazos: 2, tabacos: 10.5 }, 1)).toMatch(/tabacos van sin decimales/);
    expect(revisarFilaFabrica({ bulto: '1', nombre: 'x'.repeat(81), mazos: 2 }, 1)).toMatch(/muy largo/);
  });

  it('se limpian como las guarda el servidor (texto recortado, sin campos vacíos)', () => {
    expect(limpiarFila({ bulto: ' 7 ', nombre: ' Toro ', medida: '', capa: '  ', mazos: 4, para: '' })).toEqual({ bulto: '7', nombre: 'Toro', mazos: 4 });
  });

  it('suman bultos, mazos y tabacos, en total y por cliente («ALFA» y «Alfa» son el mismo)', () => {
    expect(totalesFabrica(FILAS)).toEqual({
      bultos: 3,
      mazos: 92,
      tabacos: 1800,
      porCliente: [
        { para: 'ALFA', bultos: 1, mazos: 62, tabacos: 1550 },
        { para: 'Beta', bultos: 2, mazos: 30, tabacos: 250 },
      ],
    });
    expect(siguienteBulto(FILAS)).toBe('4');
    expect(siguienteBulto([])).toBe('1');
    expect(porBulto(FILAS).map((g) => [g.bulto, g.filas.map((x) => x.i)])).toEqual([
      ['1', [0, 1]],
      ['2', [2]],
      ['3', [3]],
    ]);
  });
});

describe('el Excel de la fábrica, subido por su enlace', () => {
  const HOJA: string[][] = [
    ['CONTROL DE EMPAQUE', '', '', '', '', ''],
    ['FECHA DE ENVIO: 5/12/2026', '', '', '', '', ''],
    ['CONTROL DE EMPAQUE', '', '', '', '', ''],
    ['CLIENTE: ALFA', '', '', '', '', ''],
    ['NOMBRE', 'MEDIDA', 'CAPA', 'CAN/MZ', 'TOTAL/UNID', '#BULTO'],
    ['TORO', '6*52', 'HAB', '52', '1,300', '1'],
    ['TORPEDO', '6 1/8*52', 'MAD', '10', '250', ''],
    ['TOTAL', '', '', '62', '1,550', ''],
    ['CLIENTE: BETA', '', '', '', '', ''],
    ['NOMBRE', 'MEDIDA', 'CAPA', 'CAN/MZ', 'TOTAL/UNID', '#BULTO'],
    ['ROBUSTO', '5*50', 'MAD', '20', '500', '2'],
    ['', '', 'MAD', '', '', ''],
    ['TOTAL BETA', '', '', '20', '500', ''],
  ];

  it('se lee tal cual: el bulto vacío es el de arriba, sin totales, con la fecha y para quién', () => {
    const r = filasDesdeHoja(HOJA);
    expect(r.faltan).toEqual([]);
    expect(r.fechaEnvio).toBe('2026-12-05');
    expect(r.saltadas).toBe(1);
    expect(r.filas).toEqual([
      { bulto: '1', nombre: 'TORO', medida: '6*52', capa: 'HAB', mazos: 52, tabacos: 1300, para: 'Alfa' },
      { bulto: '1', nombre: 'TORPEDO', medida: '6 1/8*52', capa: 'MAD', mazos: 10, tabacos: 250, para: 'Alfa' },
      { bulto: '2', nombre: 'ROBUSTO', medida: '5*50', capa: 'MAD', mazos: 20, tabacos: 500, para: 'Beta' },
    ]);
  });

  it('dice qué columna falta si no las encuentra', () => {
    expect(filasDesdeHoja([['Cosa', 'Otra'], ['a', 'b']]).faltan).toEqual(['el bulto', 'los mazos', 'el nombre o la medida']);
  });
});

describe('Miami carga la lista de la fábrica', () => {
  const productos: MatchProduct[] = [
    { id: 'p-toro-hab', name: 'Toro Habano 6x52', sku: 'ZZ-TH', active: true, unitName: 'mazo', attrs: { vitola: 'Toro', capa: 'habano', lengthIn: 6, ringGauge: 52 } },
    { id: 'p-torp-mad', name: 'Torpedo Maduro 6 1/8x52', sku: 'ZZ-TPM', active: true, unitName: 'mazo', attrs: { vitola: 'Torpedo', capa: 'maduro', lengthIn: 6.125, ringGauge: 52 } },
    { id: 'p-rob-mad', name: 'Robusto Maduro 5x50', sku: 'ZZ-RM', active: true, unitName: 'mazo', attrs: { vitola: 'Robusto', capa: 'maduro', lengthIn: 5, ringGauge: 50 } },
  ];

  it('como si fuera su Excel: columnas que reconoce el importador, clientes (como se escribieron la primera vez) y fecha', () => {
    const { table, info } = hojaDesdeFilas(FILAS, '2026-12-05');
    const cols = detectPackingColumns(table.headers);
    expect(cols).toEqual({ bale: 0, name: 1, vitola: 2, capa: 3, qty: 4, units: 5, client: 6 });
    expect(info).toEqual({ shipDate: '2026-12-05', declaredByClient: [], clients: ['ALFA', 'Beta'], reshaped: false });
    const { lines, skipped } = parsePackingList(table, cols, productos);
    expect(skipped).toEqual([]);
    expect(lines.map((l) => [l.bale, l.qty, l.client, l.productId ?? null, Boolean(l.mixed)])).toEqual([
      ['1', 52, 'ALFA', 'p-toro-hab', false],
      ['1', 10, 'ALFA', 'p-torp-mad', false],
      ['2', 20, 'Beta', 'p-rob-mad', false],
      // Capa mezclada: nunca se elige sola.
      ['3', 10, 'Beta', null, true],
    ]);
    // 1,300 tabacos en 52 mazos: 25 por mazo.
    expect(lines[0]!.perBundle).toBe(25);
  });
});
