// Ronda 11 · La lista de empaque que llena la fábrica por su enlace (migración tabaco_11).
// La fábrica escribe como en su Excel: bulto, nombre, medida, capa, mazos, tabacos y para quién. Aquí
// se revisan las filas igual que en el servidor, se suman, se leen de su Excel y se convierten en la
// hoja que el importador de la lista de empaque ya sabe leer (para que Miami reconozca cada producto).
import type { SheetTable } from '../lib/sheets';
import { cellText, parseNumber } from '../lib/sheets';
import { detectPackingColumns, reshapePackingRows, type PackingSheetInfo } from './receiving';

export interface FilaFabrica {
  bulto: string;
  nombre?: string;
  medida?: string;
  capa?: string;
  mazos: number;
  tabacos?: number;
  para?: string;
}

export const MAX_FILAS_FABRICA = 5000;
export const DIAS_ENLACE_ENVIO = [7, 15, 30, 60, 90] as const;

const LARGO: Record<'bulto' | 'nombre' | 'medida' | 'capa' | 'para', number> = { bulto: 20, nombre: 80, medida: 30, capa: 30, para: 80 };

/** Lo que el servidor rechazaría de una fila (null si está bien). `n` es el número de fila para el aviso. */
export function revisarFilaFabrica(f: FilaFabrica, n: number): string | null {
  if (!f.bulto.trim()) return `Fila ${n}: falta el número de bulto.`;
  for (const k of Object.keys(LARGO) as (keyof typeof LARGO)[]) {
    if ((f[k] ?? '').trim().length > LARGO[k]) return `Fila ${n}: un texto es muy largo.`;
  }
  if (!(f.nombre ?? '').trim() && !(f.medida ?? '').trim()) return `Fila ${n}: escribe el nombre o la medida del tabaco.`;
  if (!Number.isInteger(f.mazos) || f.mazos < 1 || f.mazos > 100_000) return `Fila ${n}: los mazos van de 1 a 100,000, sin decimales.`;
  if (f.tabacos !== undefined && (!Number.isInteger(f.tabacos) || f.tabacos < 0 || f.tabacos > 10_000_000)) return `Fila ${n}: los tabacos van sin decimales.`;
  return null;
}

/** La fila como la guarda el servidor: texto recortado y sin campos vacíos. */
export function limpiarFila(f: FilaFabrica): FilaFabrica {
  const t = (v: string | undefined) => (v ?? '').trim() || undefined;
  const out: FilaFabrica = { bulto: f.bulto.trim(), mazos: f.mazos };
  for (const [k, v] of [['nombre', t(f.nombre)], ['medida', t(f.medida)], ['capa', t(f.capa)], ['para', t(f.para)]] as const) if (v) out[k] = v;
  if (f.tabacos !== undefined) out.tabacos = f.tabacos;
  return out;
}

export interface TotalesFabrica {
  bultos: number;
  mazos: number;
  tabacos: number;
  porCliente: { para: string; bultos: number; mazos: number; tabacos: number }[];
}

export function totalesFabrica(filas: readonly FilaFabrica[]): TotalesFabrica {
  const bultos = new Set<string>();
  const porCliente = new Map<string, { para: string; bultos: Set<string>; mazos: number; tabacos: number }>();
  let mazos = 0;
  let tabacos = 0;
  for (const f of filas) {
    const b = f.bulto.trim().toUpperCase();
    bultos.add(b);
    mazos += f.mazos;
    tabacos += f.tabacos ?? 0;
    const para = (f.para ?? '').trim();
    if (para) {
      const c = porCliente.get(para.toLowerCase()) ?? { para, bultos: new Set<string>(), mazos: 0, tabacos: 0 };
      c.bultos.add(b);
      c.mazos += f.mazos;
      c.tabacos += f.tabacos ?? 0;
      porCliente.set(para.toLowerCase(), c);
    }
  }
  return {
    bultos: bultos.size,
    mazos,
    tabacos,
    porCliente: [...porCliente.values()].map((c) => ({ para: c.para, bultos: c.bultos.size, mazos: c.mazos, tabacos: c.tabacos })),
  };
}

/** El número que sigue para un bulto nuevo (el mayor número + 1). */
export function siguienteBulto(filas: readonly FilaFabrica[]): string {
  const nums = filas.map((f) => Number.parseInt(f.bulto, 10)).filter((n) => Number.isFinite(n));
  return String(nums.length ? Math.max(...nums) + 1 : 1);
}

/** Las filas agrupadas por bulto, en el orden en que aparecen. */
export function porBulto(filas: readonly FilaFabrica[]): { bulto: string; filas: { fila: FilaFabrica; i: number }[] }[] {
  const out: { bulto: string; filas: { fila: FilaFabrica; i: number }[] }[] = [];
  filas.forEach((fila, i) => {
    const key = fila.bulto.trim().toUpperCase();
    const g = out.find((x) => x.bulto.trim().toUpperCase() === key);
    if (g) g.filas.push({ fila, i });
    else out.push({ bulto: fila.bulto.trim(), filas: [{ fila, i }] });
  });
  return out;
}

/**
 * Lee el Excel de la fábrica («Control de empaque» tal como lo hacen, aunque traiga varios clientes) y lo
 * pasa a filas, con las mismas reglas que el importador: el bulto vacío es el de la fila de arriba, las
 * filas de totales no cuentan. Lo que no tiene mazos o nombre se salta y se dice cuántas.
 */
export function filasDesdeHoja(raw: readonly (readonly unknown[])[]): { filas: FilaFabrica[]; saltadas: number; fechaEnvio?: string; faltan: string[] } {
  const { table, info } = reshapePackingRows(raw.map((r) => r.map((c) => cellText(c))));
  const cols = detectPackingColumns(table.headers);
  const fecha = info.shipDate ? { fechaEnvio: info.shipDate } : {};
  const faltan: string[] = [];
  if (cols.bale === undefined) faltan.push('el bulto');
  if (cols.qty === undefined) faltan.push('los mazos');
  if (cols.vitola === undefined && cols.name === undefined) faltan.push('el nombre o la medida');
  if (faltan.length) return { filas: [], saltadas: 0, faltan, ...fecha };
  const filas: FilaFabrica[] = [];
  let saltadas = 0;
  let bulto = '';
  for (const row of table.rows) {
    const celda = (i: number | undefined) => (i === undefined ? '' : cellText(row[i]).trim());
    if (row.every((c) => !cellText(c).trim())) continue;
    const baleCell = celda(cols.bale);
    if (baleCell) bulto = baleCell.replace(/^(bulto|fardo|paca)\s*/i, '').trim();
    const nombre = celda(cols.name);
    const medida = celda(cols.vitola);
    const capa = celda(cols.capa);
    if (/total/i.test(`${baleCell} ${nombre} ${medida} ${capa}`)) continue;
    const mazos = parseNumber(celda(cols.qty));
    if (!bulto || !Number.isInteger(mazos) || mazos < 1 || (!nombre && !medida)) {
      saltadas += 1;
      continue;
    }
    const tabacos = parseNumber(celda(cols.units));
    filas.push(
      limpiarFila({
        bulto,
        nombre,
        medida,
        capa,
        mazos,
        ...(Number.isInteger(tabacos) && tabacos >= 0 ? { tabacos } : {}),
        para: celda(cols.client),
      }),
    );
  }
  return { filas, saltadas, faltan, ...fecha };
}

/** Los encabezados que reconoce el importador (detectPackingColumns). */
export const ENCABEZADOS_FABRICA = ['Bulto', 'Nombre', 'Medida', 'Capa', 'Mazos', 'Tabacos en total', 'Para'] as const;

/**
 * La lista de la fábrica como la hoja que lee el importador de la lista de empaque: así Miami reconoce
 * cada producto con el mismo paso que con el Excel (y elige cuando la capa viene mezclada).
 */
export function hojaDesdeFilas(filas: readonly FilaFabrica[], fechaEnvio?: string | null): { table: SheetTable; info: PackingSheetInfo } {
  // «ALFA» y «Alfa» son el mismo cliente: queda como se escribió la primera vez.
  const como = new Map<string, string>();
  const parejas = filas.map((f) => {
    const p = (f.para ?? '').replace(/\s+/g, ' ').trim();
    if (!p) return { ...f, para: undefined };
    if (!como.has(p.toLowerCase())) como.set(p.toLowerCase(), p);
    return { ...f, para: como.get(p.toLowerCase()) };
  });
  const rows = parejas.map((f) => [f.bulto, f.nombre ?? '', f.medida ?? '', f.capa ?? '', String(f.mazos), f.tabacos === undefined ? '' : String(f.tabacos), f.para ?? '']);
  const clients: string[] = [];
  for (const f of parejas) if (f.para && !clients.includes(f.para)) clients.push(f.para);
  // Sin «lo que dice la hoja»: los totales saldrían de las mismas filas y siempre «cuadrarían».
  return {
    table: { headers: [...ENCABEZADOS_FABRICA], rows },
    info: { ...(fechaEnvio ? { shipDate: fechaEnvio } : {}), declaredByClient: [], clients, reshaped: false },
  };
}
