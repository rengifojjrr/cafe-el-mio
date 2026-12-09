// Ronda 9 · Ciudad, estado y código postal de un local. Funciones puras.
// - Estado: uno de los 50 de EE. UU. o DC, por su abreviatura («FL», «NJ»). Florida va primero y es el
//   de por defecto.
// - Ciudad: libre. Al guardar se recorta, se arregla la mayúscula («west palm beach» → «West Palm
//   Beach») y, si ya hay una igual en ese estado con otra mayúscula, se usa la que ya estaba.
// - Lo guardado antes no se reescribe: un local viejo sin estado lo toma del final de su ciudad
//   («Hialeah, FL») o de su mercado (Houston: TX; los demás, Florida).
import type { Store } from '../data/types';
import { normalize } from './products';

export interface EstadoEEUU {
  code: string;
  name: string;
  /** Un punto en el medio (para centrar el mapa). */
  lat: number;
  lng: number;
}

export const ESTADO_POR_DEFECTO = 'FL';

/** Los 50 estados y DC: Florida primero, los demás por nombre. */
export const ESTADOS_EEUU: readonly EstadoEEUU[] = [
  { code: 'FL', name: 'Florida', lat: 27.8, lng: -81.7 },
  { code: 'AL', name: 'Alabama', lat: 32.8, lng: -86.8 },
  { code: 'AK', name: 'Alaska', lat: 64.0, lng: -152.0 },
  { code: 'AZ', name: 'Arizona', lat: 34.3, lng: -111.7 },
  { code: 'AR', name: 'Arkansas', lat: 34.9, lng: -92.4 },
  { code: 'CA', name: 'California', lat: 37.2, lng: -119.5 },
  { code: 'CO', name: 'Colorado', lat: 39.0, lng: -105.5 },
  { code: 'CT', name: 'Connecticut', lat: 41.6, lng: -72.7 },
  { code: 'DE', name: 'Delaware', lat: 39.0, lng: -75.5 },
  { code: 'DC', name: 'District of Columbia', lat: 38.9, lng: -77.03 },
  { code: 'GA', name: 'Georgia', lat: 32.7, lng: -83.4 },
  { code: 'HI', name: 'Hawaii', lat: 20.8, lng: -156.3 },
  { code: 'ID', name: 'Idaho', lat: 44.4, lng: -114.6 },
  { code: 'IL', name: 'Illinois', lat: 40.0, lng: -89.2 },
  { code: 'IN', name: 'Indiana', lat: 39.9, lng: -86.3 },
  { code: 'IA', name: 'Iowa', lat: 42.1, lng: -93.5 },
  { code: 'KS', name: 'Kansas', lat: 38.5, lng: -98.4 },
  { code: 'KY', name: 'Kentucky', lat: 37.5, lng: -85.3 },
  { code: 'LA', name: 'Louisiana', lat: 31.1, lng: -92.0 },
  { code: 'ME', name: 'Maine', lat: 45.4, lng: -69.2 },
  { code: 'MD', name: 'Maryland', lat: 39.0, lng: -76.8 },
  { code: 'MA', name: 'Massachusetts', lat: 42.3, lng: -71.8 },
  { code: 'MI', name: 'Michigan', lat: 44.3, lng: -85.4 },
  { code: 'MN', name: 'Minnesota', lat: 46.3, lng: -94.3 },
  { code: 'MS', name: 'Mississippi', lat: 32.7, lng: -89.7 },
  { code: 'MO', name: 'Missouri', lat: 38.4, lng: -92.5 },
  { code: 'MT', name: 'Montana', lat: 47.0, lng: -109.6 },
  { code: 'NE', name: 'Nebraska', lat: 41.5, lng: -99.8 },
  { code: 'NV', name: 'Nevada', lat: 39.3, lng: -116.6 },
  { code: 'NH', name: 'New Hampshire', lat: 43.7, lng: -71.6 },
  { code: 'NJ', name: 'New Jersey', lat: 40.1, lng: -74.7 },
  { code: 'NM', name: 'New Mexico', lat: 34.4, lng: -106.1 },
  { code: 'NY', name: 'New York', lat: 42.9, lng: -75.5 },
  { code: 'NC', name: 'North Carolina', lat: 35.5, lng: -79.4 },
  { code: 'ND', name: 'North Dakota', lat: 47.5, lng: -100.5 },
  { code: 'OH', name: 'Ohio', lat: 40.3, lng: -82.8 },
  { code: 'OK', name: 'Oklahoma', lat: 35.6, lng: -97.5 },
  { code: 'OR', name: 'Oregon', lat: 43.9, lng: -120.6 },
  { code: 'PA', name: 'Pennsylvania', lat: 40.9, lng: -77.8 },
  { code: 'RI', name: 'Rhode Island', lat: 41.7, lng: -71.5 },
  { code: 'SC', name: 'South Carolina', lat: 33.9, lng: -80.9 },
  { code: 'SD', name: 'South Dakota', lat: 44.4, lng: -100.2 },
  { code: 'TN', name: 'Tennessee', lat: 35.9, lng: -86.4 },
  { code: 'TX', name: 'Texas', lat: 31.5, lng: -99.3 },
  { code: 'UT', name: 'Utah', lat: 39.3, lng: -111.7 },
  { code: 'VT', name: 'Vermont', lat: 44.1, lng: -72.7 },
  { code: 'VA', name: 'Virginia', lat: 37.5, lng: -78.9 },
  { code: 'WA', name: 'Washington', lat: 47.4, lng: -120.5 },
  { code: 'WV', name: 'West Virginia', lat: 38.6, lng: -80.6 },
  { code: 'WI', name: 'Wisconsin', lat: 44.6, lng: -89.9 },
  { code: 'WY', name: 'Wyoming', lat: 43.0, lng: -107.6 },
];

const POR_CODIGO = new Map(ESTADOS_EEUU.map((e) => [e.code, e]));

export function esEstado(code: string | undefined | null): code is string {
  return Boolean(code && POR_CODIGO.has(code.toUpperCase()));
}

export function estadoPorCodigo(code: string | undefined): EstadoEEUU | undefined {
  return code ? POR_CODIGO.get(code.toUpperCase()) : undefined;
}

/** «Florida (FL)». */
export function etiquetaEstado(code: string): string {
  const e = estadoPorCodigo(code);
  return e ? `${e.name} (${e.code})` : code;
}

/** Los estados que coinciden con lo escrito (por nombre o abreviatura), Florida primero. */
export function buscarEstados(texto: string): EstadoEEUU[] {
  const t = normalize(texto).replace(/[^a-z ]/g, '').trim();
  if (!t) return [...ESTADOS_EEUU];
  const codigo = t.length <= 2 ? ESTADOS_EEUU.filter((e) => e.code.toLowerCase() === t) : [];
  const porNombre = ESTADOS_EEUU.filter((e) => !codigo.includes(e) && normalize(e.name).split(' ').some((w) => w.startsWith(t)));
  const contiene = ESTADOS_EEUU.filter((e) => !codigo.includes(e) && !porNombre.includes(e) && normalize(e.name).includes(t));
  return [...codigo, ...porNombre, ...contiene];
}

// ---------- Ciudad ----------

// «Newark, NJ», y también «Spring, TX 77373»: así vienen muchas ciudades de locales viejos (con el código
// postal pegado). El código postal, si viene, es de 5 dígitos (o ZIP+4, del que se toman los 5).
const SUFIJO_ESTADO = /,\s*([A-Za-z]{2})\.?(?:\s+(\d{5})(?:-\d{4})?)?\s*$/;

/** «Sugar Land, TX», «sugar land» y «Sugar Land» son la misma ciudad. */
export function claveCiudad(city: string): string {
  return normalize(city.replace(SUFIJO_ESTADO, '')).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

/** La ciudad sin el estado del final («Sugar Land, TX» → «Sugar Land»); vacía si no hay. */
export function soloCiudad(city: string): string {
  return city.replace(SUFIJO_ESTADO, '').trim();
}

/** El nombre para mostrar: sin el estado del final («Sugar Land, TX» → «Sugar Land»). */
export function nombreCiudad(city: string): string {
  return soloCiudad(city) || 'Sin ciudad';
}

/** Si la ciudad termina en el estado («Newark, NJ», «Spring, TX 77373»), la ciudad, ese estado y el código postal. */
export function separarCiudad(city: string): { ciudad: string; estado?: string; zip?: string } {
  const m = SUFIJO_ESTADO.exec(city);
  const code = m?.[1]?.toUpperCase();
  if (!m || !esEstado(code)) return { ciudad: city.trim() };
  const out: { ciudad: string; estado: string; zip?: string } = { ciudad: city.slice(0, m.index).trim(), estado: code };
  if (m[2]) out.zip = m[2];
  return out;
}

/** Palabras que van en minúscula si no son la primera («Lauderdale-by-the-Sea»). */
const MENORES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'of', 'the', 'by', 'on']);

function capitalizar(w: string): string {
  // «o'fallon» → «O'Fallon»; «st.» → «St.»
  return w.toLocaleLowerCase('es').replace(/(^|['’])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('es'));
}

/**
 * La ciudad con espacios y mayúsculas arreglados: «  west   palm beach » → «West Palm Beach». Las
 * palabras que ya traen mayúsculas mezcladas («McAllen», «DeLand») se dejan como están. Si en
 * `conocidas` ya hay una igual (con otra mayúscula o sin acento), se usa la que ya estaba.
 */
export function normalizarCiudad(texto: string, conocidas: readonly string[] = []): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  const clave = claveCiudad(limpio);
  const igual = conocidas.find((c) => claveCiudad(c) === clave);
  if (igual) return soloCiudad(igual);
  let palabra = 0;
  return limpio
    .split(/([\s-]+)/)
    .map((tok) => {
      if (!tok || /^[\s-]+$/.test(tok)) return tok;
      const i = palabra++;
      const letras = tok.replace(/[^\p{L}]/gu, '');
      const mezclada = letras !== letras.toLocaleLowerCase('es') && letras !== letras.toLocaleUpperCase('es');
      if (mezclada) return tok;
      const lower = tok.toLocaleLowerCase('es');
      if (i > 0 && MENORES.has(lower)) return lower;
      return capitalizar(tok);
    })
    .join('');
}

// ---------- El lugar de un local ----------

type ConLugar = Pick<Store, 'city'> & Partial<Pick<Store, 'state' | 'zip' | 'clase' | 'marketId' | 'address'>>;

/** El estado del local: el guardado, o el del final de su ciudad, o el de su mercado. Vacío si no tiene dirección (personas, mostrador). */
export function estadoDelLocal(s: ConLugar): string {
  if (s.clase) return '';
  if (esEstado(s.state)) return s.state.toUpperCase();
  const enTexto = separarCiudad(s.city).estado;
  if (enTexto) return enTexto;
  if (s.marketId === 'houston') return 'TX';
  return ESTADO_POR_DEFECTO;
}

/** La ciudad del local para mostrar (sin el estado del final); vacía si no tiene. */
export function ciudadDelLocal(s: ConLugar): string {
  return s.clase ? '' : soloCiudad(s.city);
}

/** «West Palm Beach», «Newark, NJ»: la ciudad, y el estado si no es Florida (para listas y tarjetas). */
export function lugarCorto(s: ConLugar): string {
  const ciudad = ciudadDelLocal(s);
  const st = estadoDelLocal(s);
  if (!ciudad) return st && st !== ESTADO_POR_DEFECTO ? st : '';
  return st && st !== ESTADO_POR_DEFECTO ? `${ciudad}, ${st}` : ciudad;
}

/** «Ciudad, ST 12345» (facturas, PDF y direcciones). Vacío si el cliente no tiene dirección. */
export function lugarDelLocal(s: ConLugar): string {
  const ciudad = ciudadDelLocal(s);
  const st = estadoDelLocal(s);
  if (!ciudad && !st) return '';
  // El código postal guardado; si no hay, el que venga pegado a la ciudad («Spring, TX 77373»).
  const zip = s.zip || (s.clase ? '' : separarCiudad(s.city).zip) || '';
  return [ciudad, [st, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

/** «123 Calle 8, West Palm Beach, FL 33401». */
export function direccionDelLocal(s: ConLugar): string {
  return [s.address?.trim() ?? '', lugarDelLocal(s)].filter(Boolean).join(', ');
}

/**
 * La dirección tal como se guardó, para documentos que ya pudieron firmarse (el contrato): un local
 * viejo sin estado sigue saliendo igual que antes; uno con estado, con su estado y código postal.
 */
export function direccionGuardada(s: ConLugar): string {
  const st = esEstado(s.state) ? s.state.toUpperCase() : '';
  const lugar = st ? [soloCiudad(s.city), [st, s.zip ?? ''].filter(Boolean).join(' ')].filter(Boolean).join(', ') : s.city;
  return [s.address ?? '', lugar].filter(Boolean).join(', ');
}

/** Las ciudades que ya se usan en un estado (una por nombre, con la mayúscula más repetida), por nombre. */
export function ciudadesDelEstado(stores: readonly ConLugar[], estado: string): string[] {
  const conteo = new Map<string, Map<string, number>>();
  for (const s of stores) {
    if (s.clase || estadoDelLocal(s) !== estado) continue;
    const nombre = soloCiudad(s.city);
    const clave = claveCiudad(nombre);
    if (!clave) continue;
    const m = conteo.get(clave) ?? new Map<string, number>();
    m.set(nombre, (m.get(nombre) ?? 0) + 1);
    conteo.set(clave, m);
  }
  return [...conteo.values()].map((m) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0]![0]).sort((a, b) => a.localeCompare(b, 'es'));
}

/** Los estados y las ciudades que hay entre los locales (para los filtros). */
export function lugaresDeLocales(stores: readonly ConLugar[]): { estados: string[]; ciudades: { estado: string; ciudad: string; clave: string }[] } {
  const estados = new Set<string>();
  for (const s of stores) {
    const st = estadoDelLocal(s);
    if (st) estados.add(st);
  }
  const orden = (a: string, b: string) => (a === ESTADO_POR_DEFECTO ? -1 : b === ESTADO_POR_DEFECTO ? 1 : (estadoPorCodigo(a)?.name ?? a).localeCompare(estadoPorCodigo(b)?.name ?? b));
  const lista = [...estados].sort(orden);
  const ciudades = lista.flatMap((estado) => ciudadesDelEstado(stores, estado).map((ciudad) => ({ estado, ciudad, clave: claveLugar(estado, ciudad) })));
  return { estados: lista, ciudades };
}

/** La clave de una ciudad dentro de su estado («FL|west palm beach»): Newark NJ y Newark DE son dos. */
export function claveLugar(estado: string, ciudad: string): string {
  return `${estado}|${claveCiudad(ciudad)}`;
}

/** ¿El local entra en el filtro de estado y ciudad? (vacío: todos) */
export function enLugar(s: ConLugar, filtro: { estado?: string; ciudad?: string }): boolean {
  if (!filtro.estado && !filtro.ciudad) return true;
  const st = estadoDelLocal(s);
  if (filtro.estado && st !== filtro.estado) return false;
  if (filtro.ciudad && claveLugar(st, ciudadDelLocal(s)) !== filtro.ciudad) return false;
  return true;
}

/** Código postal: 5 dígitos (no se revisa que sea de ese estado). */
export function zipValido(zip: string): boolean {
  return /^\d{5}$/.test(zip);
}

/** ¿El punto está en EE. UU.? (los 48 de abajo, Alaska o Hawái; a grandes rasgos) */
export function puntoEnEEUU(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const abajo = lat >= 24 && lat <= 50 && lng >= -125.5 && lng <= -66.5;
  const alaska = lat >= 51 && lat <= 72 && lng >= -180 && lng <= -129.5;
  const hawai = lat >= 18.5 && lat <= 22.5 && lng >= -160.5 && lng <= -154.5;
  return abajo || alaska || hawai;
}
