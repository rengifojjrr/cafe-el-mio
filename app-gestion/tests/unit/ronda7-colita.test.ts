// Ronda 7: la colita del Behike como en el dibujo del mayorista. En el centro de la punta de la
// cabeza redonda, un pellizco corto y un penacho de tres puntas que se abre hacia fuera; del 6 al
// 8 % del largo; sobre el eje (no sube ni se dobla como el gancho de antes).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COLITA_PROPORCION, colitaContorno, colitaMedidas, colitaPliegues, colitaRadio, colitaSvg } from '../../src/domain/cabeza';
import { CigarSilhouette } from '../../src/ui/brand';

const radio = (cepo: number) => cepo / 64 / 2;

/** Todos los puntos del contorno (los de llegada de cada tramo y los controles de las curvas). */
function puntos(largo: number, r: number): (readonly [number, number])[] {
  const { inicio, pasos } = colitaContorno(largo, r);
  return [inicio, ...pasos.flatMap((p) => ('c1' in p ? [p.c1, p.c2, p.a] : [p.a]))];
}

describe('la forma de la colita', () => {
  it('mide del 6 al 8 % del largo del tabaco (el 7 %), en tabacos chicos y grandes', () => {
    expect(COLITA_PROPORCION).toBeGreaterThanOrEqual(0.06);
    expect(COLITA_PROPORCION).toBeLessThanOrEqual(0.08);
    for (const [largo, cepo] of [[4.5, 40], [6, 52], [7, 56]] as const) {
      const m = colitaMedidas(largo, radio(cepo));
      expect(m.largo / largo).toBeCloseTo(0.07, 5);
      // La punta del penacho, el punto más lejano, es el largo de la colita.
      expect(Math.max(...puntos(largo, radio(cepo)).map(([x]) => x))).toBeCloseTo(m.largo, 5);
    }
  });

  it('va sobre el eje: no sube ni baja más que el tabaco y nunca se dobla hacia atrás', () => {
    const r = radio(52);
    const pts = puntos(6, r);
    expect(Math.max(...pts.map(([, y]) => Math.abs(y)))).toBeLessThanOrEqual(r * 0.6);
    // Nada vuelve hacia la cabeza más allá de donde nace (el gancho de antes sí volvía).
    const x0 = colitaContorno(6, r).inicio[0];
    expect(Math.min(...pts.map(([x]) => x))).toBeGreaterThanOrEqual(x0);
    // Simétrica arriba y abajo (más o menos): el penacho se abre parejo hacia los dos lados.
    const ys = pts.map(([, y]) => y);
    expect(Math.abs(Math.max(...ys) + Math.min(...ys))).toBeLessThan(r * 0.05);
  });

  it('se angosta en el pellizco y se abre en el penacho, en tres puntas', () => {
    const r = radio(52);
    const m = colitaMedidas(6, r);
    expect(m.cuello).toBeLessThan(m.base);
    expect(m.abre).toBeGreaterThan(m.base * 1.5);
    // Para el 3D: angosta en el cuello, abierta al final.
    expect(colitaRadio(6, r, m.xCuello)).toBeCloseTo(m.cuello, 5);
    expect(colitaRadio(6, r, m.largo)).toBeGreaterThan(m.cuello * 3);
    // Tres puntas: los vértices rectos del penacho que llegan casi al final, separados por dos muescas.
    const rectos = colitaContorno(6, r).pasos.filter((p) => !('c1' in p)).map((p) => p.a);
    const puntas = [colitaContorno(6, r).pasos[1]!.a, ...rectos].filter(([x]) => x >= m.largo * 0.88);
    expect(puntas).toHaveLength(3);
    expect(rectos.filter(([x]) => x < m.largo * 0.85)).toHaveLength(2);
    // Las rayas de la hoja torcida: dos vueltas en el pellizco y dos pliegues en el penacho.
    expect(colitaPliegues(6, r)).toHaveLength(4);
  });

  it('el dibujo es un contorno cerrado; la silueta la pone detrás de la cabeza y dice «con colita»', () => {
    const d = colitaSvg(6, radio(52), (x, y) => [100 + x * 40, 50 - y * 40]);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    const svg = renderToStaticMarkup(createElement(CigarSilhouette, { lengthIn: 6, ringGauge: 52, shade: 'colorado', vitola: 'Toro', head: 'colita', title: 'Silueta a escala de Behike' }));
    expect(svg).toContain('aria-label="Silueta a escala de Behike, con colita"');
    expect(svg).toContain('data-parte="colita"');
    // Detrás: la colita se dibuja antes que el cuerpo.
    expect(svg.indexOf('data-parte="colita"')).toBeLessThan(svg.indexOf('data-parte="cuerpo"'));
    // Sin el gancho de antes: ya no es un trazo con rayas punteadas.
    expect(svg).not.toContain('stroke-dasharray');
  });

  it('en un tabaco largo, el dibujo se agranda lo justo para que la colita no se corte', () => {
    const ancho = (largo: number) => Number(/viewBox="0 0 ([\d.]+)/.exec(renderToStaticMarkup(createElement(CigarSilhouette, { lengthIn: largo, ringGauge: 52, shade: 'colorado', head: 'colita' })))![1]);
    expect(ancho(6)).toBe(8 * 40 + 28);
    expect(ancho(8)).toBeGreaterThan(8 * 40 + 28);
  });
});
