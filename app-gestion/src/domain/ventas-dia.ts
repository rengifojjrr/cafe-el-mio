// Los días de un mes: cuáles pesaron más y cómo se dice en una frase. Funciones puras; los datos los
// junta services/ventas-dia.ts.
import type { IsoDate } from '../data/types';
import { addDaysToDate, nyDate } from '../lib/time';

export interface DiaDeVenta {
  dia: IsoDate;
  monto: number;
  unidades: number;
  /** Facturas y ventas reportadas. */
  ventas: number;
}

/** Con más días que estos ya no es «unos pocos días hicieron el mes». */
const MAX_FUERTES = 3;

/** Los menos días que juntan la mitad de lo vendido, en orden de fecha, y qué parte hicieron. */
export function diasFuertes(dias: readonly DiaDeVenta[]): { dias: IsoDate[]; parte: number } {
  const total = dias.reduce((a, d) => a + d.monto, 0);
  if (total <= 0) return { dias: [], parte: 0 };
  const orden = [...dias].filter((d) => d.monto > 0).sort((a, b) => b.monto - a.monto || a.dia.localeCompare(b.dia));
  const elegidos: DiaDeVenta[] = [];
  let suma = 0;
  for (const d of orden) {
    elegidos.push(d);
    suma += d.monto;
    if (suma >= total / 2) break;
  }
  return { dias: elegidos.map((d) => d.dia).sort(), parte: suma / total };
}

export function nombreDelMes(mes: string): string {
  return nyDate(`${mes}-15`).toFormat('LLLL');
}

/** La frase del mes y los días que se resaltan. */
export function frasesDelMes(dias: readonly DiaDeVenta[], mes: string): { titulo: string; fuertes: IsoDate[] } {
  const nombre = nombreDelMes(mes);
  const conVenta = dias.filter((d) => d.monto > 0);
  if (conVenta.length === 0) return { titulo: `Sin ventas en ${nombre}`, fuertes: [] };
  if (conVenta.length <= 3) return { titulo: `En ${nombre} se vendió ${conVenta.length} ${conVenta.length === 1 ? 'día' : 'días'}`, fuertes: [] };
  const f = diasFuertes(dias);
  const n = f.dias.length;
  // Pesan de verdad si hicieron al menos el doble de lo que les tocaría repartido por igual.
  if (n <= MAX_FUERTES && f.parte >= (2 * n) / conVenta.length) {
    return { titulo: `${n} ${n === 1 ? 'día hizo' : 'días hicieron'} el ${Math.round(f.parte * 100)} % de ${nombre}`, fuertes: f.dias };
  }
  const mejor = conVenta.reduce((a, b) => (b.monto > a.monto ? b : a));
  return { titulo: `Ventas parejas en ${nombre}: el mejor día fue el ${Number(mejor.dia.slice(8))}`, fuertes: [mejor.dia] };
}

/** De lunes a domingo, la semana de un día. */
export function semanaDe(dia: IsoDate): IsoDate[] {
  const lunes = nyDate(dia).startOf('week').toISODate() as IsoDate;
  return Array.from({ length: 7 }, (_, i) => addDaysToDate(lunes, i));
}

/** La semana de un día, sin salirse de los días del mes que se está mirando. */
export function tramoDeSemana(dia: IsoDate, dias: readonly DiaDeVenta[]): IsoDate[] {
  const hay = new Set(dias.map((d) => d.dia));
  return semanaDe(dia).filter((d) => hay.has(d));
}
