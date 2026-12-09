// El mapa compartido: un enlace de solo lectura con los locales por visitar de un mercado, por zona
// y en el mismo orden que Recorridos (el más cercano primero, saliendo del centro del mercado).
// Quien lo abre no entra al programa: el servidor le da solo nombre, tipo, dirección, punto y zona.
// Funciones puras.
import { direccionDelLocal } from './lugares';
import { kmDeIda, linkParada, porCercania, tramosGoogleMaps, type TramoMapa } from './recorridos';
import { haversineKm, type Point } from './routes';

export type EstadoEnlaceMapa = 'vigente' | 'vencido' | 'anulado' | 'no_existe';

/** Un local tal como lo manda el servidor (nada más que esto). */
export interface LocalDelMapa {
  id: string;
  name: string;
  type?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  lat: number;
  lng: number;
  zoneId?: string;
}

export interface ZonaDelMapa {
  id: string;
  name: string;
}

export interface MercadoDelMapa {
  id: string;
  name: string;
  lat: number;
  lng: number;
  zoom?: number;
}

/** Lo que responde el servidor al abrir el enlace. */
export interface MapaDelServidor {
  estado: EstadoEnlaceMapa;
  mercado?: MercadoDelMapa;
  vence_en?: string;
  generado_en?: string;
  zonas?: ZonaDelMapa[];
  locales?: LocalDelMapa[];
}

export interface ParadaDelMapa {
  id: string;
  nombre: string;
  tipo: string;
  direccion: string;
  lat: number;
  lng: number;
  /** En línea recta desde la parada anterior (o desde el centro, la primera). */
  kmDesdeAnterior: number;
  comoLlegar: string;
}

export interface RutaDelMapa {
  zoneId: string;
  zona: string;
  paradas: ParadaDelMapa[];
  /** Km estimados de ida desde el centro del mercado (× 1.3). */
  km: number;
  tramos: TramoMapa[];
}

export const SIN_ZONA = 'sin-zona';

/** Las rutas por zona: más paradas primero; a igual cantidad, por nombre de la zona. */
export function rutasDelMapa(mercado: MercadoDelMapa, zonas: readonly ZonaDelMapa[], locales: readonly LocalDelMapa[]): RutaDelMapa[] {
  const inicio: Point = { lat: mercado.lat, lng: mercado.lng };
  const nombres = new Map(zonas.map((z) => [z.id, z.name]));
  const porZona = new Map<string, LocalDelMapa[]>();
  for (const s of locales) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    const z = s.zoneId && nombres.has(s.zoneId) ? s.zoneId : SIN_ZONA;
    porZona.set(z, [...(porZona.get(z) ?? []), s]);
  }
  // Lo que se busca en Google Maps: el nombre y la dirección (encuentra el negocio aunque falte el número).
  const direccion = (s: LocalDelMapa) => direccionDelLocal({ address: s.address, city: s.city ?? '', state: s.state, zip: s.zip, marketId: mercado.id });
  const destino = (s: LocalDelMapa) => [s.name, direccion(s)].filter(Boolean).join(', ');
  const out: RutaDelMapa[] = [];
  for (const [zoneId, list] of porZona) {
    const orden = porCercania(inicio, list);
    let anterior: Point = inicio;
    const paradas = orden.map((s) => {
      const p: ParadaDelMapa = {
        id: s.id,
        nombre: s.name,
        tipo: s.type ?? '',
        direccion: direccion(s),
        lat: s.lat,
        lng: s.lng,
        kmDesdeAnterior: Math.round(haversineKm(anterior, s) * 10) / 10,
        comoLlegar: linkParada({ lat: s.lat, lng: s.lng, direccion: destino(s) }),
      };
      anterior = s;
      return p;
    });
    out.push({
      zoneId,
      zona: nombres.get(zoneId) ?? 'Sin zona',
      paradas,
      km: kmDeIda(inicio, orden),
      tramos: tramosGoogleMaps(orden.map((s) => ({ lat: s.lat, lng: s.lng, direccion: destino(s) }))),
    });
  }
  out.sort((a, b) => b.paradas.length - a.paradas.length || a.zona.localeCompare(b.zona, 'es'));
  return out;
}

/** Cuántos días puede valer un enlace (lo que ofrece la app; el servidor acepta de 1 a 365). */
export const DIAS_ENLACE_MAPA = [7, 30, 90, 365] as const;

/** Revisa lo que escribió Administración antes de pedirle el enlace al servidor. */
export function revisarEnlaceMapa(input: { nombre: string; mercado: string; dias: number }): string | null {
  const nombre = input.nombre.trim();
  if (!nombre) return 'Escribe para quién es el enlace.';
  if (nombre.length > 80) return 'El nombre es muy largo (hasta 80 letras).';
  if (!input.mercado) return 'Elige el mercado.';
  if (!Number.isInteger(input.dias) || input.dias < 1 || input.dias > 365) return 'El enlace vale entre 1 y 365 días.';
  return null;
}
