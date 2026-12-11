// El HTML de cada marcador del mapa (Leaflet lo mete tal cual en la página). Todo lo que viene de datos
// (nombres, etiquetas, estados) se escapa: un local llamado «<img onerror=…>» se ve como texto y no corre.
// Ver docs/SEGURIDAD.md, punto 11. Sin Leaflet aquí, para poder probarlo solo.
import type { MapMarker } from './MapView';

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const WAREHOUSE_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/></svg>';

export interface IconoDeMarcador {
  html: string;
  size: [number, number];
  anchor: [number, number];
}

export function iconoDeMarcador(m: MapMarker): IconoDeMarcador {
  if (m.kind === 'warehouse') {
    return { html: `<span class="mk mk-warehouse" title="${escapeHtml(m.title)}">${WAREHOUSE_SVG}</span>`, size: [38, 38], anchor: [19, 19] };
  }
  if (m.kind === 'seller') {
    // El vendedor se dibuja arriba a la derecha de su punto, para no tapar el local de su última visita.
    return { html: `<span class="mk mk-seller" title="${escapeHtml(m.title)}">${escapeHtml(m.label ?? '')}</span>`, size: [34, 34], anchor: [-4, 38] };
  }
  // El tamaño sale de un número entre 0 y 1, y el estado solo pone letras en la clase: nada de lo que
  // traigan los datos puede cerrar la comilla del atributo.
  const peso = typeof m.weight === 'number' && Number.isFinite(m.weight) ? Math.min(1, Math.max(0, m.weight)) : 0;
  const size = Math.round(16 + peso * 18);
  const estado = String(m.status ?? 'activo').replace(/[^a-z_-]/gi, '');
  const cls = ['mk', 'mk-store', `mk-${estado}`, m.pulse ? 'mk-pulse' : '', m.selected ? 'mk-selected' : ''].join(' ');
  return {
    html: `<span class="${cls}" style="width:${size}px;height:${size}px" title="${escapeHtml(m.title)}">${m.label ? `<b>${escapeHtml(m.label)}</b>` : ''}</span>`,
    size: [size, size],
    anchor: [size / 2, size / 2],
  };
}
