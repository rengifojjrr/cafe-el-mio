// El mapa compartido (migración tabaco_10): las rutas que ve quien recibe el link, armadas con lo
// poco que manda el servidor, y las llamadas de la app. Datos inventados.
import { afterEach, describe, expect, it } from 'vitest';
import { revisarEnlaceMapa, rutasDelMapa, SIN_ZONA, type LocalDelMapa } from '../../src/domain/mapa-compartido';
import { usarFetch } from '../../src/servidor/cliente';
import { crearEnlaceMapa, linkDeMapa, verMapaCompartido } from '../../src/services/mapa-compartido';

const MERCADO = { id: 'houston', name: 'Houston', lat: 29.76, lng: -95.37 };
const ZONAS = [
  { id: 'zz-norte', name: 'PRB Norte' },
  { id: 'zz-sur', name: 'PRB Sur' },
];
const local = (id: string, lat: number, lng: number, zoneId?: string, extra: Partial<LocalDelMapa> = {}): LocalDelMapa => ({
  id,
  name: `PRB ${id}`,
  type: 'Licorería',
  address: '100 Calle Falsa',
  city: 'Pruebaville',
  lat,
  lng,
  zoneId,
  ...extra,
});

describe('rutas del mapa compartido', () => {
  it('agrupa por zona, ordena por cercanía desde el centro y pone primero la zona con más paradas', () => {
    const rutas = rutasDelMapa(MERCADO, ZONAS, [
      local('s1', 29.5, -95.37, 'zz-sur'),
      local('n2', 29.9, -95.37, 'zz-norte'),
      local('n1', 29.8, -95.37, 'zz-norte'),
      local('n3', 30.0, -95.37, 'zz-norte'),
    ]);
    expect(rutas.map((r) => r.zona)).toEqual(['PRB Norte', 'PRB Sur']);
    expect(rutas[0]!.paradas.map((p) => p.id)).toEqual(['n1', 'n2', 'n3']);
    expect(rutas[0]!.km).toBeGreaterThan(0);
    expect(rutas[0]!.tramos).toHaveLength(1);
    // La primera parada mide desde el centro; las demás, desde la anterior (unos 11 km por décima de grado).
    expect(rutas[0]!.paradas[1]!.kmDesdeAnterior).toBeCloseTo(11.1, 0);
  });

  it('a igual cantidad de paradas, por nombre de la zona; sin zona conocida va a «Sin zona»', () => {
    const rutas = rutasDelMapa(MERCADO, ZONAS, [local('s1', 29.5, -95.37, 'zz-sur'), local('n1', 29.8, -95.37, 'zz-norte'), local('x1', 29.7, -95.3, 'zz-otra')]);
    expect(rutas.map((r) => r.zona)).toEqual(['PRB Norte', 'PRB Sur', 'Sin zona']);
    expect(rutas[2]!.zoneId).toBe(SIN_ZONA);
  });

  it('Google Maps busca el nombre y la dirección completa, con el estado del mercado', () => {
    const [r] = rutasDelMapa(MERCADO, ZONAS, [local('n1', 29.8, -95.37, 'zz-norte', { zip: '77000' })]);
    const p = r!.paradas[0]!;
    expect(p.direccion).toBe('100 Calle Falsa, Pruebaville, TX 77000');
    expect(decodeURIComponent(p.comoLlegar)).toContain('destination=PRB n1, 100 Calle Falsa, Pruebaville, TX 77000');
  });

  it('una ciudad que ya trae el estado no lo repite', () => {
    const [r] = rutasDelMapa(MERCADO, ZONAS, [local('n1', 29.8, -95.37, 'zz-norte', { city: 'Pruebaville, TX 77001' })]);
    expect(r!.paradas[0]!.direccion).toBe('100 Calle Falsa, Pruebaville, TX 77001');
  });

  it('más de 4 paradas van en tramos de Google Maps', () => {
    const muchos = Array.from({ length: 9 }, (_, i) => local(`n${i}`, 29.8 + i / 100, -95.37, 'zz-norte'));
    const [r] = rutasDelMapa(MERCADO, ZONAS, muchos);
    expect(r!.tramos.map((t) => [t.desde, t.hasta])).toEqual([
      [1, 4],
      [5, 8],
      [9, 9],
    ]);
  });

  it('un punto sin coordenadas no rompe el mapa: se salta', () => {
    const rutas = rutasDelMapa(MERCADO, ZONAS, [local('n1', Number.NaN, -95.37, 'zz-norte'), local('n2', 29.8, -95.37, 'zz-norte')]);
    expect(rutas[0]!.paradas.map((p) => p.id)).toEqual(['n2']);
  });
});

describe('revisar el enlace antes de pedirlo', () => {
  it('pide nombre, mercado y de 1 a 365 días', () => {
    expect(revisarEnlaceMapa({ nombre: '  ', mercado: 'houston', dias: 30 })).toMatch(/para quién/);
    expect(revisarEnlaceMapa({ nombre: 'x'.repeat(81), mercado: 'houston', dias: 30 })).toMatch(/80/);
    expect(revisarEnlaceMapa({ nombre: 'PRB Persona', mercado: '', dias: 30 })).toMatch(/mercado/);
    expect(revisarEnlaceMapa({ nombre: 'PRB Persona', mercado: 'houston', dias: 400 })).toMatch(/365/);
    expect(revisarEnlaceMapa({ nombre: 'PRB Persona', mercado: 'houston', dias: 30 })).toBeNull();
  });
});

describe('las llamadas al servidor', () => {
  afterEach(() => usarFetch(null));

  it('abrir el link va sin sesión y con el código tal cual', async () => {
    const pedidos: { url: string; init?: RequestInit }[] = [];
    usarFetch(async (url, init) => {
      pedidos.push({ url, init });
      return new Response(JSON.stringify({ estado: 'vencido' }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const r = await verMapaCompartido('abc123');
    expect(r.estado).toBe('vencido');
    expect(pedidos[0]!.url).toMatch(/\/rest\/v1\/rpc\/tabaco_mapa_ver$/);
    expect(JSON.parse(String(pedidos[0]!.init?.body))).toEqual({ p_token: 'abc123' });
    expect((pedidos[0]!.init?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('crear no llama al servidor si falta el nombre', async () => {
    let llamadas = 0;
    usarFetch(async () => {
      llamadas++;
      return new Response('{}', { status: 200 });
    });
    await expect(crearEnlaceMapa({ nombre: ' ', mercado: 'houston', dias: 30 })).rejects.toThrow(/para quién/);
    expect(llamadas).toBe(0);
  });

  it('el link lleva el código después de #/mapa/', () => {
    expect(linkDeMapa('abc')).toMatch(/\/gestion\/#\/mapa\/abc$/);
  });
});
