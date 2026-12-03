// La cabeza del tabaco en los dibujos (la silueta 2D, el 3D y comparar): redonda, en punta o con
// colita (el rabito de hoja torcida de algunos tabacos, «pigtail cap»). Una sola regla para todos.
import type { Product } from '../data/types';
import { normalize } from './products';

export type HeadShape = 'redonda' | 'punta' | 'colita';

/**
 * Opciones del campo «Cabeza» del formulario. Vacío es «Automática»: la regla de `headShape`. Se
 * guarda en los atributos del producto (`attrs.cabeza`), como los demás campos del tabaco.
 */
export const CABEZAS: readonly { value: '' | HeadShape; label: string }[] = [
  { value: '', label: 'Automática' },
  { value: 'redonda', label: 'Redonda' },
  { value: 'colita', label: 'Con colita' },
  { value: 'punta', label: 'En punta' },
];

/** Largo de la punta, en pulgadas: torpedo, pirámide, figurado y salomón; el belicoso, más corta. 0 si no tiene. */
export function pointLength(vitola: unknown): number {
  const v = normalize(String(vitola ?? ''));
  if (/(torpedo|piramide|pyramid|figurado|salomon)/.test(v)) return 0.95;
  if (/belicoso/.test(v)) return 0.6;
  return 0;
}

const COLITA = /(behike|colita|rabito|pigtail)/;

export interface HeadInput {
  name?: string;
  familyName?: string;
  attrs?: Product['attrs'];
}

/**
 * La forma de la cabeza. Si el campo «Cabeza» dice cuál, esa. Si no (automática): con colita si la
 * familia, el nombre o la vitola dicen «behike», «colita», «rabito» o «pigtail» (sin importar
 * mayúsculas ni tildes); en punta si la vitola es de punta; redonda en lo demás.
 */
export function headShape(p: HeadInput): HeadShape {
  const attrs = p.attrs ?? {};
  const forced = String(attrs.cabeza ?? '');
  if (forced === 'redonda' || forced === 'punta' || forced === 'colita') return forced;
  const text = normalize([p.familyName, p.name, attrs.vitola].filter(Boolean).map(String).join(' '));
  if (COLITA.test(text)) return 'colita';
  if (pointLength(attrs.vitola) > 0) return 'punta';
  return 'redonda';
}

/** Largo de la punta que se dibuja: la de la vitola; si se forzó «En punta» en otra vitola, la de un torpedo. */
export function headTaper(head: HeadShape, vitola: unknown): number {
  if (head !== 'punta') return 0;
  return pointLength(vitola) || 0.95;
}

/** Un punto [x, y] en pulgadas. */
export type Punto = readonly [number, number];

/** Qué parte del largo del tabaco mide la colita (del 6 al 8 %, como en el dibujo del mayorista). */
export const COLITA_PROPORCION = 0.07;

/**
 * Las medidas de la colita, en pulgadas, para un tabaco de `largo` y radio `radio` (cepo / 64 / 2).
 * Como en el dibujo del mayorista: en el centro de la punta de la cabeza redonda, un pellizco corto
 * (la hoja torcida) y, al final, un penacho pequeño de tres puntas que se abre hacia fuera, como el
 * extremo retorcido de un caramelo envuelto. Es corta y va sobre el eje del tabaco: no sube ni se
 * dobla. No cuenta en el largo. Los mínimos hacen que se lea también en la miniatura de la lista.
 */
export function colitaMedidas(largo: number, radio: number): { largo: number; base: number; cuello: number; xCuello: number; abre: number } {
  const T = COLITA_PROPORCION * Math.max(3, largo);
  return {
    largo: T,
    // Medio ancho donde sale de la cabeza, en el pellizco y en el penacho abierto.
    base: Math.max(0.05, radio * 0.24),
    cuello: Math.max(0.026, radio * 0.085),
    xCuello: T * 0.36,
    abre: Math.max(0.1, radio * 0.5),
  };
}

/** Un tramo del contorno: una línea recta hasta `a`, o una curva (Bézier cúbica) con dos controles. */
type Paso = { a: Punto } | { c1: Punto; c2: Punto; a: Punto };

/**
 * El contorno cerrado de la colita, con la punta de la cabeza en (0, 0) y el eje del tabaco hacia
 * +x (fuera): sale un poco de adentro de la cabeza, se angosta en el pellizco y se abre en tres
 * puntas (arriba, al medio y abajo), un poco desparejas para que se vea torcida y no dibujada con
 * regla.
 */
export function colitaContorno(largo: number, radio: number): { inicio: Punto; pasos: Paso[] } {
  const { largo: T, base, cuello, xCuello: xc, abre } = colitaMedidas(largo, radio);
  // Nace adentro de la cabeza: el dibujo la pone detrás del cuerpo, que tapa la unión.
  const x0 = -Math.min(0.1, radio * 0.25);
  return {
    inicio: [x0, base],
    pasos: [
      // Arriba: de la cabeza al pellizco y del pellizco a la punta de arriba del penacho.
      { c1: [T * 0.1, base], c2: [T * 0.2, cuello], a: [xc, cuello] },
      { c1: [T * 0.56, cuello * 1.05], c2: [T * 0.74, abre * 0.78], a: [T * 0.94, abre] },
      // Las tres puntas, con una muesca entre cada una.
      { a: [T * 0.8, abre * 0.36] },
      { a: [T, abre * 0.04] },
      { a: [T * 0.79, -abre * 0.34] },
      { a: [T * 0.9, -abre * 0.94] },
      // Abajo: de la punta de abajo al pellizco y del pellizco a la cabeza.
      { c1: [T * 0.72, -abre * 0.74], c2: [T * 0.56, -cuello * 1.05], a: [xc, -cuello] },
      { c1: [T * 0.2, -cuello], c2: [T * 0.1, -base], a: [x0, -base] },
    ],
  };
}

/**
 * Las rayas finas que la hacen ver torcida: dos vueltas de la hoja en el pellizco y los dos
 * pliegues del penacho (de donde se abre hasta cada muesca). Cada una, de un punto a otro.
 */
export function colitaPliegues(largo: number, radio: number): [Punto, Punto][] {
  const { largo: T, base, cuello, xCuello: xc, abre } = colitaMedidas(largo, radio);
  return [
    [[T * 0.08, base * 0.86], [T * 0.2, -cuello * 1.2]],
    [[T * 0.22, cuello * 1.5], [T * 0.34, -cuello * 1.05]],
    [[xc + T * 0.1, 0], [T * 0.8, abre * 0.36]],
    [[xc + T * 0.1, 0], [T * 0.79, -abre * 0.34]],
  ];
}

/** La colita como `d` de un `<path>` de SVG cerrado, pasando cada punto por `map` (de pulgadas a la pantalla). */
export function colitaSvg(largo: number, radio: number, map: (x: number, y: number) => [number, number]): string {
  const f = ([x, y]: Punto) => map(x, y).map((n) => Math.round(n * 100) / 100).join(' ');
  const { inicio, pasos } = colitaContorno(largo, radio);
  return `M${f(inicio)} ${pasos.map((p) => ('c1' in p ? `C${f(p.c1)}, ${f(p.c2)}, ${f(p.a)}` : `L${f(p.a)}`)).join(' ')} Z`;
}

/** Los pliegues como `d` de un `<path>` de SVG (rayas sueltas). */
export function colitaPlieguesSvg(largo: number, radio: number, map: (x: number, y: number) => [number, number]): string {
  const f = ([x, y]: Punto) => map(x, y).map((n) => Math.round(n * 100) / 100).join(' ');
  return colitaPliegues(largo, radio)
    .map(([a, b]) => `M${f(a)} L${f(b)}`)
    .join(' ');
}

/**
 * Medio ancho de la colita a una distancia `x` de la punta de la cabeza (de 0 al largo de la colita),
 * para el 3D: ancha al salir, angosta en el pellizco y abierta en el penacho.
 */
export function colitaRadio(largo: number, radio: number, x: number): number {
  const { largo: T, base, cuello, xCuello: xc, abre } = colitaMedidas(largo, radio);
  const suave = (t: number) => t * t * (3 - 2 * t);
  if (x <= xc) return base + (cuello - base) * suave(Math.max(0, Math.min(1, x / xc)));
  const t = Math.max(0, Math.min(1, (x - xc) / (T - xc)));
  return cuello + (abre * 0.92 - cuello) * Math.pow(t, 1.35);
}
