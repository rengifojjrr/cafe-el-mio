// Punto 11 de docs/SEGURIDAD.md: lo que el mapa mete como HTML no puede llevar código. Se prueba con los
// textos de ataque de siempre en cada dato que llega al marcador (nombre, etiqueta, estado, tamaño).
import { describe, expect, it } from 'vitest';
import type { MapMarker } from '../../src/ui/map/MapView';
import { iconoDeMarcador } from '../../src/ui/map/marcadores';

const ATAQUES = [
  '<img src=x onerror=alert(1)>',
  '"><script>alert(1)</script>',
  "' onmouseover='alert(1)",
  '<svg onload=alert(1)>',
  'javascript:alert(1)',
];

/** Lo que leería el navegador: las etiquetas y atributos que hay en el HTML (el texto escapado no cuenta). */
function etiquetasYAtributos(html: string): string[] {
  const vistos: string[] = [];
  for (const [, nombre, resto] of html.matchAll(/<\/?([a-z0-9]+)([^>]*)>/gi)) {
    vistos.push(nombre!.toLowerCase());
    for (const [, attr] of resto!.matchAll(/\s([^\s=/>]+)(?:=("[^"]*"|'[^']*'|[^\s>]+))?/g)) vistos.push(attr!.toLowerCase());
  }
  return vistos;
}

const PERMITIDOS = new Set(['span', 'b', 'class', 'style', 'title', 'svg', 'path', 'rect', 'viewbox', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'aria-hidden', 'd', 'x', 'y']);

describe('marcadores del mapa', () => {
  for (const ataque of ATAQUES) {
    for (const kind of ['store', 'seller', 'warehouse'] as const) {
      it(`«${ataque}» en un marcador de ${kind} se queda como texto`, () => {
        const m = { id: 'x', lat: 0, lng: 0, kind, title: ataque, label: ataque, status: ataque, weight: ataque } as unknown as MapMarker;
        const { html, size } = iconoDeMarcador(m);
        const raras = etiquetasYAtributos(html).filter((t) => !PERMITIDOS.has(t));
        expect(raras, html).toEqual([]);
        expect(Number.isFinite(size[0])).toBe(true);
      });
    }
  }

  it('lo normal se sigue viendo igual', () => {
    const { html, size } = iconoDeMarcador({ id: 'x', lat: 0, lng: 0, kind: 'store', title: 'Café & Co', label: '3', status: 'activo', weight: 0.5, selected: true });
    expect(html).toBe('<span class="mk mk-store mk-activo  mk-selected" style="width:25px;height:25px" title="Café &amp; Co"><b>3</b></span>');
    expect(size).toEqual([25, 25]);
  });
});
