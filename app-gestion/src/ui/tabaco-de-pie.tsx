// El tabaco de pie, a escala: en «Comparar tamaños» y en la vitrina del Inicio.
import { type HeadShape, colitaMedidas, colitaPlieguesSvg, colitaSvg, headTaper } from '../domain/cabeza';
import { ColitaDibujo } from './brand';

export interface MedidasTabaco {
  lengthIn: number;
  ringGauge: number;
  shade: string;
  vitola: string;
  head: HeadShape;
}

/**
 * Un tabaco de pie: el pie abajo, la cabeza arriba. `pxPerIn` es la misma escala para todos. La
 * colita (si la tiene) sale del centro de la cabeza hacia arriba, sobre el eje: el dibujo gana un
 * poco de alto, pero el tabaco no (la colita no cuenta en el largo). `vacio`: solo el contorno, para
 * decir que de ese no queda.
 */
export function TabacoDePie({ lengthIn, ringGauge, shade, vitola, head, pxPerIn, vacio = false, sombra = true }: MedidasTabaco & { pxPerIn: number; vacio?: boolean; sombra?: boolean }) {
  const L = lengthIn * pxPerIn;
  const D = (ringGauge / 64) * pxPerIn;
  const r = D / 2;
  const borde = Math.max(0.9, D * 0.035);
  const medidas = head === 'colita' ? colitaMedidas(lengthIn, r / pxPerIn) : null;
  // De pie: lo que en la silueta acostada va hacia afuera (x) aquí va hacia arriba; lo que va hacia arriba (y), hacia un lado.
  const sobra = medidas ? medidas.largo * pxPerIn + borde * 2 : 0;
  const lado = medidas ? Math.max(0, medidas.abre * pxPerIn + borde - r) : 0;
  const w = D + 8 + lado * 2;
  const h = L + 4 + sobra;
  const x0 = 4 + lado;
  const x1 = x0 + D;
  const cx = x0 + D / 2;
  const bottom = h;
  const top = bottom - L;
  const taper = headTaper(head, vitola) * pxPerIn;
  const dePie = (x: number, y: number): [number, number] => [cx + y * pxPerIn, top - x * pxPerIn];
  const colita = head === 'colita' ? colitaSvg(lengthIn, r / pxPerIn, dePie) : '';
  const pliegues = head === 'colita' ? colitaPlieguesSvg(lengthIn, r / pxPerIn, dePie) : '';
  const body = taper
    ? `M${x0} ${bottom} V${top + taper} C${x0} ${top + taper * 0.35}, ${cx - r * 0.32} ${top}, ${cx} ${top} C${cx + r * 0.32} ${top}, ${x1} ${top + taper * 0.35}, ${x1} ${top + taper} V${bottom} Z`
    : `M${x0} ${bottom} V${top + r} A${r} ${r} 0 0 1 ${x1} ${top + r} V${bottom} Z`;
  const bandY = top + (taper ? taper + 0.55 * pxPerIn : 1.15 * pxPerIn);
  if (vacio) {
    return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden data-vacio className="block max-w-none">
        <path d={body} fill="none" style={{ stroke: 'var(--hero-tenue)' }} strokeWidth="1.4" strokeDasharray="4 4" />
      </svg>
    );
  }
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden data-cabeza={head} className={`block max-w-none ${sombra ? 'sombra-suave' : ''}`}>
      {colita ? <ColitaDibujo d={colita} pliegues={pliegues} shade={shade} borde={borde} dePie /> : null}
      {/* El borde oscuro separa un tabaco del que tiene al lado cuando van juntos. */}
      <path d={body} style={{ fill: `var(--capa-${shade}, var(--capa-colorado))`, stroke: 'var(--hero-sombra)' }} strokeWidth="1" />
      <path d={body} style={{ fill: 'var(--capa-brillo)' }} transform={`translate(${D * 0.12} 0) scale(0.45 1)`} opacity="0.5" />
      <rect x={x0 - 1} y={bandY} width={D + 2} height={0.48 * pxPerIn} style={{ fill: 'var(--anilla)' }} />
      <rect x={x0 - 1} y={bandY + 0.17 * pxPerIn} width={D + 2} height={0.14 * pxPerIn} style={{ fill: 'var(--anilla-tinta)' }} opacity="0.55" />
    </svg>
  );
}

/** Qué parte del grueso asoma de cada tabaco que va detrás de otro. */
const ASOMA = 0.36;

/** Varios iguales juntos, uno asomando detrás del otro. */
export function PilaDeTabacos({ cuantos, pxPerIn, ...m }: MedidasTabaco & { cuantos: number; pxPerIn: number }) {
  if (cuantos <= 0) return <TabacoDePie {...m} pxPerIn={pxPerIn} vacio />;
  const D = (m.ringGauge / 64) * pxPerIn;
  return (
    <span className="flex items-end" aria-hidden>
      {Array.from({ length: cuantos }, (_, i) => (
        <span key={i} className="relative block flex-none" style={{ zIndex: cuantos - i, width: i === cuantos - 1 ? undefined : D * ASOMA }}>
          {/* Sin sombra: taparía las cifras que van debajo. */}
          <TabacoDePie {...m} pxPerIn={pxPerIn} sombra={false} />
        </span>
      ))}
    </span>
  );
}
