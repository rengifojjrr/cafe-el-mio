// La vitrina del Inicio: los tabacos que más se vendieron, cuánto queda de cada uno en el almacén y
// para cuántos días da a ese ritmo. Funciones puras; los datos los junta services/vitrina.ts.
import type { Product } from '../data/types';
import { type HeadShape, headShape } from './cabeza';
import { capaLabel, capaShade, sizeText, unitsText } from './products';

/** Con esto o menos, ya toca pedir. */
export const DIAS_DE_AVISO = 7;
/** Cuántos tabacos salen en la vitrina. */
export const EN_VITRINA = 12;
/** Nunca se dibujan más tabacos juntos que estos: con más, la pila no se lee. */
const MAX_DIBUJOS = 6;

export type EstadoVitrina = 'bien' | 'poco' | 'agotado';

export interface FilaVitrina {
  productId: string;
  /** Sin la medida, que va aparte: «Robusto 5 × 50» → «Robusto». */
  nombre: string;
  /** «6 × 52». */
  medida: string;
  capa: string | null;
  lengthIn: number;
  ringGauge: number;
  shade: string;
  vitola: string;
  head: HeadShape;
  /** Disponible en el almacén (sin lo apartado para entregas). */
  quedan: number;
  /** «151 mazos». */
  quedanTexto: string;
  vendidos: number;
  /** Días enteros que da lo que queda al ritmo del periodo. */
  dias: number;
  estado: EstadoVitrina;
}

export interface EntradaVitrina {
  productos: readonly Product[];
  /** Disponible por producto. */
  quedan: ReadonlyMap<string, number>;
  /** Vendido por producto en los últimos `dias` días. */
  vendidos: ReadonlyMap<string, number>;
  dias: number;
}

export function armarVitrina({ productos, quedan, vendidos, dias }: EntradaVitrina, cuantos = EN_VITRINA): FilaVitrina[] {
  return productos
    .filter((p) => p.active && Number(p.attrs.lengthIn) > 0 && Number(p.attrs.ringGauge) > 0 && (vendidos.get(p.id) ?? 0) > 0)
    .map((p): FilaVitrina => {
      const medida = sizeText(p.attrs);
      const queda = Math.max(0, quedan.get(p.id) ?? 0);
      const vendido = vendidos.get(p.id) ?? 0;
      const da = Math.floor(queda / (vendido / dias));
      return {
        productId: p.id,
        nombre: sinMedida(p.familyName ?? p.name, medida),
        medida,
        capa: p.attrs.capa ? capaLabel(p.attrs.capa) : null,
        lengthIn: Number(p.attrs.lengthIn),
        ringGauge: Number(p.attrs.ringGauge),
        shade: String(p.attrs.wrapperShade ?? capaShade(p.attrs.capa)),
        vitola: String(p.attrs.vitola ?? ''),
        head: headShape(p),
        quedan: queda,
        quedanTexto: unitsText(p, queda),
        vendidos: vendido,
        dias: da,
        estado: queda === 0 ? 'agotado' : da <= DIAS_DE_AVISO ? 'poco' : 'bien',
      };
    })
    .sort((a, b) => b.vendidos - a.vendidos || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, cuantos);
}

function sinMedida(nombre: string, medida: string): string {
  return nombre.replace(medida, '').replace(/\s{2,}/g, ' ').trim() || nombre;
}

/** Cuántas unidades vale cada tabaco dibujado: 1, 2, 5, 10, 20, 50, 100… */
export function porDibujo(quedan: readonly number[]): number {
  const max = Math.max(0, ...quedan);
  for (let base = 1; ; base *= 10) {
    for (const n of [base, base * 2, base * 5]) if (Math.ceil(max / n) <= MAX_DIBUJOS) return n;
  }
}

/** «19 días», «1 día», «< 1 día», «+90 días», «Se acabó». */
export function textoDeDias(f: Pick<FilaVitrina, 'dias' | 'estado'>): string {
  if (f.estado === 'agotado') return 'Se acabó';
  if (f.dias < 1) return '< 1 día';
  if (f.dias > 90) return '+90 días';
  return f.dias === 1 ? '1 día' : `${f.dias} días`;
}
