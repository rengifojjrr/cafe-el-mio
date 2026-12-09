// Ronda 9: tiendas de otras ciudades y estados (West Palm Beach, New Jersey). El estado se elige de los
// 50 + DC, la ciudad se escribe libre (se arregla la mayúscula y no se duplica), el código postal es de
// 5 dígitos; lo ya guardado no cambia; una ciudad nueva entra «sin zona asignada»; los filtros y el PDF
// muestran «Ciudad, ST 12345». Todo con datos inventados.
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Store, User } from '../../src/data/types';
import { setDbPrefix } from '../../src/data';
import { openCoreRepo, openLineRepo } from '../../src/data/local/dexie';
import type { LineRepo } from '../../src/data/repo';
import { emisorPorEstado } from '../../src/domain/fiscal';
import {
  ESTADOS_EEUU,
  buscarEstados,
  ciudadesDelEstado,
  claveLugar,
  direccionDelLocal,
  direccionGuardada,
  enLugar,
  estadoDelLocal,
  etiquetaEstado,
  lugarCorto,
  lugarDelLocal,
  lugaresDeLocales,
  normalizarCiudad,
  puntoEnEEUU,
  separarCiudad,
} from '../../src/domain/lugares';
import type { Actor } from '../../src/domain/permissions';
import { filtrarVentas, opcionesDeLugar, resumenPorCobrar } from '../../src/domain/ventas-almacen';
import { invoicePdf } from '../../src/lib/invoice-pdf';
import { seedEverything } from '../../src/seed';
import { ValidationError, lineCtx } from '../../src/services/context';
import { invoiceDocument, quickSale, quickSaleStores } from '../../src/services/invoices';
import { lugaresConocidos, registerStore, updateStore, type StoreInput } from '../../src/services/stores';
import { ventasDelAlmacen } from '../../src/services/ventas-almacen';
import { Balances, WAREHOUSE } from '../../src/domain/ledger';

const NOW = new Date('2026-12-04T15:00:00Z');
const P = 'pruebas-ronda9-';
let repo: LineRepo;
let users: User[];
const actorOf = (u: User): Actor => ({ accountId: `tabaco:${u.id}`, userId: u.id, role: u.role, line: 'tabaco', storeId: u.storeId, name: u.name, readOnly: false });
const T = (u: User) => lineCtx('tabaco', actorOf(u), { repo, now: () => NOW });
const admin = () => users.find((u) => u.role === 'admin')!;
const unVendedor = () => users.find((u) => u.role === 'seller' && u.active !== false)!;

/** Una tienda nueva, con datos de ejemplo. */
const nueva = (cambios: Partial<StoreInput>): StoreInput => ({
  name: 'PRB Tienda',
  type: 'Tienda de puros',
  address: '100 Calle Prueba (dirección de ejemplo)',
  city: 'Ciudad Prueba',
  zoneId: '',
  lat: 26.71,
  lng: -80.06,
  managerName: '',
  phone: '',
  email: '',
  tobaccoPermit: { number: '', expiresOn: '2027-06-01' },
  ...cambios,
});

const inputDe = (s: Store, cambios: Partial<StoreInput> = {}): StoreInput => ({
  name: s.name,
  type: s.type,
  address: s.address,
  city: s.city,
  zoneId: s.zoneId,
  lat: s.lat,
  lng: s.lng,
  marketId: s.marketId,
  managerName: s.managerName,
  phone: s.phone,
  email: s.email,
  hours: s.hours,
  notes: s.notes,
  tobaccoPermit: s.tobaccoPermit ? { ...s.tobaccoPermit } : undefined,
  ...cambios,
});

/** El texto que dibuja la primera página del PDF (pdf-lib escribe cada línea como <hex> Tj). */
async function textoDelPdf(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const contents = doc.getPage(0).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => doc.context.lookup(ref)) : [contents];
  let ops = '';
  for (const s of streams) if (s instanceof PDFRawStream) ops += new TextDecoder('latin1').decode(decodePDFRawStream(s).decode());
  return [...ops.matchAll(/<([0-9A-Fa-f]*)>\s*Tj/g)].map((m) => {
    const hex = m[1]!;
    let out = '';
    for (let i = 0; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    return out;
  });
}

beforeAll(async () => {
  setDbPrefix(P);
  const repos = { tabaco: openLineRepo('tabaco', P), cafe: openLineRepo('cafe', P) };
  await seedEverything(openCoreRepo(P), repos, NOW);
  repo = repos.tabaco;
  users = await repo.users.all();
});

describe('los estados: los 50 y DC, Florida primero', () => {
  it('51 en la lista, Florida la primera y por defecto; la etiqueta es «Florida (FL)»', () => {
    expect(ESTADOS_EEUU).toHaveLength(51);
    expect(new Set(ESTADOS_EEUU.map((e) => e.code)).size).toBe(51);
    expect(ESTADOS_EEUU[0]!.code).toBe('FL');
    expect(ESTADOS_EEUU.some((e) => e.code === 'DC')).toBe(true);
    expect(etiquetaEstado('FL')).toBe('Florida (FL)');
    expect(etiquetaEstado('NJ')).toBe('New Jersey (NJ)');
    // Sin buscar: todos, Florida primero.
    expect(buscarEstados('')[0]!.code).toBe('FL');
    expect(buscarEstados('')).toHaveLength(51);
  });

  it('el buscador: por código («nj») primero, por nombre («new», «jersey»), sin tildes ni mayúsculas', () => {
    expect(buscarEstados('nj')[0]!.code).toBe('NJ');
    expect(buscarEstados('NJ')[0]!.code).toBe('NJ');
    const nuevos = buscarEstados('new').map((e) => e.code);
    expect(nuevos).toEqual(expect.arrayContaining(['NJ', 'NY', 'NH', 'NM']));
    expect(buscarEstados('jersey').map((e) => e.code)).toEqual(['NJ']);
    expect(buscarEstados('  florida ')[0]!.code).toBe('FL');
    expect(buscarEstados('zzz')).toEqual([]);
  });
});

describe('la ciudad: libre, con la mayúscula arreglada', () => {
  it('minúsculas y espacios de más → «West Palm Beach»', () => {
    expect(normalizarCiudad('  west   palm beach ')).toBe('West Palm Beach');
    expect(normalizarCiudad('NEWARK')).toBe('Newark');
    expect(normalizarCiudad('newark')).toBe('Newark');
  });

  it('respeta lo que ya trae mayúsculas mezcladas y las palabras cortas del medio', () => {
    expect(normalizarCiudad('McAllen')).toBe('McAllen');
    expect(normalizarCiudad('lauderdale-by-the-sea')).toBe('Lauderdale-by-the-Sea');
    expect(normalizarCiudad("o'fallon")).toBe("O'Fallon");
    expect(normalizarCiudad('the villages')).toBe('The Villages');
  });

  it('si ya existe con otra mayúscula, se usa la que ya estaba (no se duplica)', () => {
    expect(normalizarCiudad('west palm BEACH', ['West Palm Beach', 'Doral'])).toBe('West Palm Beach');
    expect(normalizarCiudad('doral', ['Doral, FL'])).toBe('Doral');
  });

  it('«Newark, NJ» se separa en ciudad y estado; «Doral» solo, no', () => {
    expect(separarCiudad('Newark, NJ')).toEqual({ ciudad: 'Newark', estado: 'NJ' });
    expect(separarCiudad('Pequeña Habana, Miami, FL')).toEqual({ ciudad: 'Pequeña Habana, Miami', estado: 'FL' });
    expect(separarCiudad('Doral')).toEqual({ ciudad: 'Doral' });
    // Dos letras que no son un estado no se toman como estado.
    expect(separarCiudad('Algo, ZZ')).toEqual({ ciudad: 'Algo, ZZ' });
  });
});

describe('el lugar de un local (lo guardado no cambia)', () => {
  it('el estado: el guardado; si no, el del final de la ciudad; si no, el del mercado; personas, vacío', () => {
    expect(estadoDelLocal({ city: 'Hialeah, FL' })).toBe('FL');
    expect(estadoDelLocal({ city: 'Doral' })).toBe('FL');
    expect(estadoDelLocal({ city: 'Houston', marketId: 'houston' })).toBe('TX');
    expect(estadoDelLocal({ city: 'Newark', state: 'NJ' })).toBe('NJ');
    expect(estadoDelLocal({ city: '', clase: 'persona' })).toBe('');
  });

  it('«Ciudad, ST 12345» en facturas; en listas, Florida sin «FL»; el contrato de un local viejo sale igual que antes', () => {
    expect(lugarDelLocal({ city: 'West Palm Beach', state: 'FL', zip: '33401' })).toBe('West Palm Beach, FL 33401');
    expect(lugarDelLocal({ city: 'Newark', state: 'NJ', zip: '07102' })).toBe('Newark, NJ 07102');
    expect(lugarDelLocal({ city: 'Hialeah, FL' })).toBe('Hialeah, FL');
    expect(lugarDelLocal({ city: '', clase: 'persona' })).toBe('');
    expect(lugarCorto({ city: 'West Palm Beach', state: 'FL' })).toBe('West Palm Beach');
    expect(lugarCorto({ city: 'Newark', state: 'NJ' })).toBe('Newark, NJ');
    expect(direccionGuardada({ city: 'Doral, FL', address: '1 Calle Prueba' })).toBe('1 Calle Prueba, Doral, FL');
    expect(direccionGuardada({ city: 'Newark', state: 'NJ', zip: '07102', address: '1 Calle Prueba' })).toBe('1 Calle Prueba, Newark, NJ 07102');
  });

  it('filtros: Newark de NJ no es la de otro estado; «Hialeah, FL» y «Hialeah» son la misma', () => {
    const locales = [{ city: 'Hialeah, FL' }, { city: 'Hialeah' }, { city: 'Newark', state: 'NJ' }, { city: 'Newark', state: 'DE' }, { city: 'Houston, TX' }];
    const { estados, ciudades } = lugaresDeLocales(locales);
    expect(estados[0]).toBe('FL');
    expect(estados).toEqual(['FL', 'DE', 'NJ', 'TX']);
    expect(ciudades.filter((c) => c.estado === 'FL').map((c) => c.ciudad)).toEqual(['Hialeah']);
    expect(locales.filter((s) => enLugar(s, { ciudad: claveLugar('FL', 'hialeah') }))).toHaveLength(2);
    expect(locales.filter((s) => enLugar(s, { ciudad: claveLugar('NJ', 'Newark') }))).toEqual([{ city: 'Newark', state: 'NJ' }]);
    expect(locales.filter((s) => enLugar(s, { estado: 'TX' }))).toHaveLength(1);
    expect(ciudadesDelEstado(locales, 'NJ')).toEqual(['Newark']);
  });

  it('el punto tiene que estar en EE. UU. (Alaska y Hawái también)', () => {
    expect(puntoEnEEUU(40.73, -74.17)).toBe(true); // Newark
    expect(puntoEnEEUU(26.71, -80.06)).toBe(true); // West Palm Beach
    expect(puntoEnEEUU(61.2, -149.9)).toBe(true); // Anchorage
    expect(puntoEnEEUU(21.3, -157.85)).toBe(true); // Honolulu
    expect(puntoEnEEUU(23.1, -82.36)).toBe(false); // La Habana
    expect(puntoEnEEUU(19.43, -99.13)).toBe(false); // Ciudad de México
  });
});

describe('ciudades viejas con el código postal pegado («Spring, TX 77373»)', () => {
  // Así vienen los locales de Houston cargados antes de la Ronda 9: sin estado ni código postal guardados.
  it('se separan ciudad, estado y código postal; dos letras que no son un estado, no', () => {
    expect(separarCiudad('Spring, TX 77373')).toEqual({ ciudad: 'Spring', estado: 'TX', zip: '77373' });
    expect(separarCiudad('The Woodlands, TX 77380-1234')).toEqual({ ciudad: 'The Woodlands', estado: 'TX', zip: '77380' });
    expect(separarCiudad('Houston, TX')).toEqual({ ciudad: 'Houston', estado: 'TX' });
    expect(separarCiudad('Algo, ZZ 12345')).toEqual({ ciudad: 'Algo, ZZ 12345' });
  });

  it('la dirección no repite el estado («…, TX 77077», no «…, TX 77077, TX»), aunque falte el mercado', () => {
    const viejo = { city: 'Houston, TX 77077', address: '1 Calle Prueba' };
    expect(lugarDelLocal(viejo)).toBe('Houston, TX 77077');
    expect(direccionDelLocal(viejo)).toBe('1 Calle Prueba, Houston, TX 77077');
    expect(estadoDelLocal({ city: 'Houston, TX 77077' })).toBe('TX');
    expect(lugarCorto(viejo)).toBe('Houston, TX');
    // El código postal guardado manda sobre el que venga en el texto.
    expect(lugarDelLocal({ city: 'Houston, TX 77077', zip: '77001' })).toBe('Houston, TX 77001');
    // El contrato de un local viejo sale igual que antes.
    expect(direccionGuardada(viejo)).toBe('1 Calle Prueba, Houston, TX 77077');
  });

  it('en los filtros, Houston con distintos códigos postales es una sola ciudad', () => {
    const locales = [{ city: 'Houston, TX 77077' }, { city: 'Houston, TX 77090' }, { city: 'Spring, TX 77373' }, { city: 'Houston, TX' }];
    expect(ciudadesDelEstado(locales, 'TX')).toEqual(['Houston', 'Spring']);
    expect(locales.filter((s) => enLugar(s, { ciudad: claveLugar('TX', 'Houston') }))).toHaveLength(3);
  });
});

describe('registrar y editar tiendas de otras ciudades y estados', () => {
  it('West Palm Beach, FL: ciudad nueva sin zona asignada; Administración elige el vendedor', async () => {
    const ctx = T(admin());
    const base = nueva({ name: 'PRB Puros West Palm', city: '  west   palm beach ', state: 'FL', zip: '33401', lat: 26.7153, lng: -80.0534 });
    // Sin zona y sin vendedor: se pide el vendedor (no falla por la ciudad).
    await expect(registerStore(ctx, base)).rejects.toThrow('Sin zona asignada: elige el vendedor responsable.');
    const s = await registerStore(ctx, { ...base, sellerId: unVendedor().id });
    expect(s.city).toBe('West Palm Beach');
    expect(s.state).toBe('FL');
    expect(s.zip).toBe('33401');
    expect(s.zoneId).toBe('');
    expect(s.marketId).toBe('miami');
    expect(lugarDelLocal(s)).toBe('West Palm Beach, FL 33401');
  });

  it('un vendedor registra en West Palm Beach con otra mayúscula: queda la misma ciudad, sin duplicar', async () => {
    const v = unVendedor();
    const s = await registerStore(T(v), nueva({ name: 'PRB Licorería West Palm', city: 'WEST PALM beach', state: 'FL', lat: 26.72, lng: -80.06 }));
    expect(s.city).toBe('West Palm Beach');
    expect(s.sellerId).toBe(v.id);
    expect(s.zip).toBeUndefined();
    const ciudades = ciudadesDelEstado(await lugaresConocidos(T(admin())), 'FL').filter((c) => c.toLowerCase().includes('palm'));
    expect(ciudades).toEqual(['West Palm Beach']);
  });

  it('Newark, NJ: punto lejos de Miami, sin zona; el permiso queda sin emisor inventado', async () => {
    const s = await registerStore(T(admin()), nueva({ name: 'PRB Smoke Shop Newark', city: 'newark', state: 'nj', zip: '07102', lat: 40.7357, lng: -74.1724, sellerId: unVendedor().id, tobaccoPermit: { number: 'NJ-PRB-0001', expiresOn: '2027-06-01' } }));
    expect(s.city).toBe('Newark');
    expect(s.state).toBe('NJ');
    expect(s.zip).toBe('07102');
    expect(s.zoneId).toBe('');
    expect(s.tobaccoPermit).toEqual({ number: 'NJ-PRB-0001', expiresOn: '2027-06-01' });
    expect(emisorPorEstado('NJ')).toBe('');
    expect(lugarCorto(s)).toBe('Newark, NJ');
    // Si se escribe quién lo emite, se guarda tal cual.
    const conEmisor = await updateStore(T(admin()), s.id, inputDe(s, { tobaccoPermit: { number: 'NJ-PRB-0001', expiresOn: '2027-06-01', issuer: 'Autoridad de ejemplo' } }));
    expect(conEmisor.tobaccoPermit?.issuer).toBe('Autoridad de ejemplo');
    expect(conEmisor.city).toBe('Newark');
  });

  it('«Newark, NJ» escrito en la ciudad pone el estado; si choca con el elegido, se dice', async () => {
    const s = await registerStore(T(admin()), nueva({ name: 'PRB Kiosco Newark', city: 'Newark, NJ', lat: 40.74, lng: -74.17, sellerId: unVendedor().id }));
    expect(s.city).toBe('Newark');
    expect(s.state).toBe('NJ');
    await expect(registerStore(T(admin()), nueva({ name: 'PRB Choque', city: 'Newark, NJ', state: 'FL', lat: 40.74, lng: -74.17, sellerId: unVendedor().id }))).rejects.toThrow(
      'La ciudad dice NJ pero el estado elegido es Florida (FL)',
    );
  });

  it('el código postal: 5 dígitos (no se revisa contra el estado); un estado que no existe, no', async () => {
    const v = { sellerId: unVendedor().id, lat: 26.7, lng: -80.06 };
    await expect(registerStore(T(admin()), nueva({ ...v, zip: '3340' }))).rejects.toThrow('El código postal tiene 5 dígitos.');
    await expect(registerStore(T(admin()), nueva({ ...v, zip: '33401-1234' }))).rejects.toThrow('El código postal tiene 5 dígitos.');
    await expect(registerStore(T(admin()), nueva({ ...v, state: 'XX' }))).rejects.toThrow('Elige el estado de la lista.');
    // Un ZIP de Nueva Jersey en Florida se acepta: no se revisa contra el estado.
    const s = await registerStore(T(admin()), nueva({ ...v, name: 'PRB ZIP Cruzado', state: 'FL', zip: '07102' }));
    expect(s.zip).toBe('07102');
  });

  it('fuera de EE. UU., no; con una zona de Miami, el punto en Newark tampoco (se sugiere «Sin zona asignada»)', async () => {
    await expect(registerStore(T(admin()), nueva({ sellerId: unVendedor().id, lat: 23.1, lng: -82.36 }))).rejects.toThrow('El punto queda fuera de Estados Unidos');
    await expect(registerStore(T(admin()), nueva({ zoneId: 't-zon_doral', state: 'NJ', city: 'Newark', lat: 40.74, lng: -74.17 }))).rejects.toThrow('deja «Sin zona asignada»');
    await expect(registerStore(T(admin()), nueva({ zoneId: 't-zon-que-no-existe', sellerId: unVendedor().id }))).rejects.toThrow(ValidationError);
  });

  it('una tienda de Doral se edita sin tocar su ciudad: queda exactamente igual, sin estado nuevo', async () => {
    const doral = (await repo.stores.all()).find((s) => !s.clase && s.city === 'Doral, FL' && s.zoneId)!;
    expect(doral).toBeTruthy();
    const antes = structuredClone(doral);
    const s = await updateStore(T(admin()), doral.id, inputDe(doral, { phone: '(305) 555-0199' }));
    expect(s.city).toBe('Doral, FL');
    expect(s.state).toBeUndefined();
    expect(s.zip).toBeUndefined();
    expect(s.zoneId).toBe(antes.zoneId);
    expect(s.marketId).toBe(antes.marketId);
    expect(s.tobaccoPermit).toEqual(antes.tobaccoPermit);
    expect(s.phone).toBe('(305) 555-0199');
    // Con el estado mandado igual y la ciudad sin tocar, la ciudad tampoco cambia.
    const s2 = await updateStore(T(admin()), doral.id, inputDe(s, { state: 'FL' }));
    expect(s2.city).toBe('Doral, FL');
    expect(s2.state).toBe('FL');
    expect(lugarDelLocal(s2)).toBe('Doral, FL');
  });

  it('si se cambia la ciudad de una tienda vieja, se arregla la mayúscula y se reconoce la que ya existe', async () => {
    const hialeah = (await repo.stores.all()).find((s) => !s.clase && s.city === 'Hialeah, FL' && s.zoneId)!;
    const s = await updateStore(T(admin()), hialeah.id, inputDe(hialeah, { city: '  doral ' }));
    expect(s.city).toBe('Doral');
    expect(estadoDelLocal(s)).toBe('FL');
    // Y vuelve a como estaba.
    const s2 = await updateStore(T(admin()), hialeah.id, inputDe(s, { city: 'hialeah' }));
    expect(s2.city).toBe('Hialeah');
  });
  it('si en la ciudad se escribe «spring, tx 77373», se guardan la ciudad, el estado y el código postal', async () => {
    const hialeah = (await repo.stores.all()).find((s) => !s.clase && s.city === 'Hialeah, FL' && s.zoneId)!;
    const s = await updateStore(T(admin()), hialeah.id, inputDe(hialeah, { city: 'spring, tx 77373' }));
    expect(s.city).toBe('Spring');
    expect(s.state).toBe('TX');
    expect(s.zip).toBe('77373');
    expect(lugarDelLocal(s)).toBe('Spring, TX 77373');
    // Un código postal escrito en su campo manda sobre el del texto.
    const s2 = await updateStore(T(admin()), hialeah.id, inputDe(s, { city: 'Spring, TX 77373 ', zip: '77379' }));
    expect(s2.zip).toBe('77379');
  });
});

describe('ventas del almacén, por cobrar y la factura con la tienda de Newark', () => {
  it('filtra por estado y ciudad; la factura y su PDF dicen «Newark, NJ 07102»', async () => {
    const ctx = T(admin());
    // Una tienda que ya compra en firme se muda (en la prueba) a Newark, NJ, sin zona.
    const qs = (await quickSaleStores(ctx, 'venta')).find((q) => !q.blocked && !q.store.clase)!;
    expect(qs).toBeTruthy();
    const movida = await updateStore(ctx, qs.store.id, inputDe(qs.store, { city: 'newark', state: 'NJ', zip: '07102', zoneId: '', lat: 40.7357, lng: -74.1724, sellerId: qs.store.sellerId }));
    expect(movida.city).toBe('Newark');
    expect(movida.state).toBe('NJ');
    const b = Balances.from(await repo.movements.all());
    const p = (await repo.products.all()).find((x) => x.active && x.kind === 'mazo' && b.qty(WAREHOUSE, x.id) >= 2)!;
    const { invoice } = await quickSale(ctx, { storeId: movida.id, items: [{ productId: p.id, pack: 'unidad', packQty: 1 }], payment: { method: 'cuenta' }, edadComprobada: true });

    const { ventas, porCobrar } = await ventasDelAlmacen(ctx);
    const v = ventas.find((x) => x.id === invoice.id)!;
    expect(v).toMatchObject({ estadoUS: 'NJ', ciudad: 'Newark', lugar: 'NJ|newark' });
    expect(filtrarVentas(ventas, { periodo: 'hoy', estadoUS: 'NJ' }, NOW).map((x) => x.id)).toEqual([invoice.id]);
    expect(filtrarVentas(ventas, { periodo: 'hoy', ciudad: 'NJ|newark' }, NOW).map((x) => x.id)).toEqual([invoice.id]);
    expect(filtrarVentas(ventas, { periodo: 'hoy', estadoUS: 'FL' }, NOW).map((x) => x.id)).not.toContain(invoice.id);

    // El lugar es el del cliente hoy: lo que esa tienda ya debía también sale en NJ.
    const nj = resumenPorCobrar(porCobrar, { estadoUS: 'NJ' });
    expect(nj.filas.map((r) => r.id)).toContain(invoice.id);
    expect(new Set(nj.filas.map((r) => r.clienteId))).toEqual(new Set([movida.id]));
    expect(nj.total).toBe(resumenPorCobrar(porCobrar, { clienteId: movida.id }).total);
    expect(resumenPorCobrar(porCobrar, { ciudad: 'NJ|newark' }).porCliente.map((c) => c.clienteId)).toEqual([movida.id]);
    expect(resumenPorCobrar(porCobrar, { estadoUS: 'FL' }).filas.map((r) => r.id)).not.toContain(invoice.id);
    const op = opcionesDeLugar(porCobrar);
    expect(op.estados[0]).toBe('FL');
    expect(op.estados).toContain('NJ');
    expect(op.ciudades).toContainEqual({ value: 'NJ|newark', label: 'Newark, NJ', estado: 'NJ' });

    const doc = await invoiceDocument(ctx, invoice.id);
    expect(lugarDelLocal(doc.store)).toBe('Newark, NJ 07102');
    const pdf = await invoicePdf({
      title: `Factura ${invoice.code}`,
      company: 'Empresa de ejemplo',
      warehouse: 'Almacén de ejemplo',
      issued: '4 dic 2026',
      due: '4 dic 2026',
      terms: doc.terms,
      store: { name: doc.store.name, address: doc.store.address, lugar: lugarDelLocal(doc.store), manager: doc.store.managerName, phone: doc.store.phone },
      lines: doc.lines.map((l) => ({ name: l.name, qty: l.qtyText, price: l.priceText, amount: String(l.amount) })),
      totals: [['Total', String(invoice.total)]],
      payment: doc.paymentText,
      notes: [],
    });
    const lineas = await textoDelPdf(pdf);
    expect(lineas).toContain('Newark, NJ 07102');
    expect(lineas).toContain(doc.store.address);
  });
});
