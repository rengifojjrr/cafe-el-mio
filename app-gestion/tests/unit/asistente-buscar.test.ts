// Buscar en la guía de la app: preguntas como las escribe la gente, y la ficha que las contesta.
import { describe, expect, it } from 'vitest';
import { buscar, MINIMO_CON_IA } from '../../src/asistente/buscar';
import { fichasDe } from '../../src/asistente/conocimiento';
import { EJEMPLOS } from '../../src/features/ayuda/Hoja';

const paraLaIa = (rol: string, q: string) => buscar(fichasDe(rol), q, 5, MINIMO_CON_IA).map((f) => f.id);
const primera = (rol: string, q: string, n = 3) => buscar(fichasDe(rol), q, n).map((f) => f.id);

describe('buscar en la guía', () => {
  it.each([
    ['se me olvido la contraseña', 'entrar'],
    ['cómo invito a un vendedor nuevo', 'usuarios'],
    ['dónde anoto que un cliente me pagó', 'cobros'],
    ['vendí algo en el almacén, qué hago', 'venta-rapida'],
    ['me equivoqué en una venta, la quiero borrar', 'ventas-almacen'],
    ['llegó la mercancía de nicaragua', 'recibir-bultos'],
    ['cuanto inventario tengo', 'almacen'],
    ['hacer inventario fisico', 'contar'],
    ['no tengo internet', 'servidor'],
    ['cómo pago las comisiones', 'comisiones-admin'],
    ['qué hago cada día', 'rutina-admin'],
    ['reporte para la contadora', 'contabilidad'],
    ['pegar un pedido de whatsapp', 'pedido-telefono'],
    ['imprimir etiquetas', 'etiquetas'],
    ['cambiar el precio a una tienda', 'precios-local'],
    ['cómo hago un contrato', 'contrato'],
    ['subir productos de excel', 'importar-productos'],
    ['quién anuló la factura', 'auditoria'],
  ])('Administración: «%s» → %s', (q, id) => expect(primera('admin', q)).toContain(id));

  it.each([
    ['cuánto gano', 'comisiones-vendedor'],
    ['cómo registro una visita', 'visita'],
    ['no veo ningún local', 'que-no-ve'],
    ['quiero registrar una tienda', 'registrar-tienda'],
    ['el local me pagó', 'pagos-vendedor'],
  ])('vendedor: «%s» → %s', (q, id) => expect(primera('seller', q)).toContain(id));

  // Como lo dice la gente cuando tiene el problema delante (la primera fue una respuesta equivocada en vivo, 23/12).
  it.each([
    ['un local no me ha pagado, qué hago', 'no-paga'],
    ['no me quieren pagar', 'no-paga'],
    ['un cliente se fue sin pagar', 'no-paga'],
    ['local atrasado con el pago', 'no-paga'],
    ['pago vencido', 'no-paga'],
    ['quién me debe', 'cobros'],
    ['se dañó una caja en el almacén', 'almacen'],
    ['se me acabó un producto', 'se-acabo'],
    ['queda poco de un tabaco', 'se-acabo'],
    ['no hay más mazos', 'se-acabo'],
    ['el local quiere más tabaco', 'pedido-telefono'],
    ['cómo cambio un precio', 'precio-base'],
    ['cómo registro un pago', 'cobros'],
    ['se fue un vendedor', 'usuarios'],
    ['el camión sale mañana', 'repartos'],
    ['cuánto gané este mes', 'contabilidad'],
    ['se me perdió el teléfono', 'entrar'],
    ['no me sale un local en el mapa', 'mapa'],
    ['what should I do every week?', 'rutina-admin'],
    ['daily tasks', 'rutina-admin'],
    ['a store owes me money', 'cobros'],
    ['I lost my phone', 'entrar'],
    ['how do I add a new product', 'producto-nuevo'],
  ])('Administración, con sus palabras: «%s» → %s entre las dos primeras', (q, id) => expect(buscar(fichasDe('admin'), q, 2, MINIMO_CON_IA).map((f) => f.id)).toContain(id));

  // Con la IA van más fichas y más flojas: ella descarta. Nombres propios, inglés y palabras sueltas incluidos.
  it.each([
    ['cambiar la comision de andres', 'comisiones-reglas'],
    ['un local no quiere más', 'ficha-local'],
    ['cerrar un local', 'ficha-local'],
    ['la pistola no lee', 'problemas'],
    ['qué significa liquidación', 'cobros'],
    ['agregar un tabaco nuevo', 'producto-nuevo'],
    ['cómo borro un producto', 'producto-nuevo'],
    ['how do I register a sale', 'venta-rapida'],
    ['el cliente devolvió unos mazos', 'devolucion'],
    ['me deben mucho', 'cobros'],
    ['quiero vender a crédito', 'venta-rapida'],
    ['how do I print labels', 'etiquetas'],
  ])('para la IA: «%s» → %s', (q, id) => expect(paraLaIa('admin', q)).toContain(id));

  it.each([
    ['¿Qué día se vendió más?', 'reportes'],
    ['¿Quién compró más este mes?', 'reportes'],
    ['¿Para cuántos días me queda de cada tabaco?', 'centro-mando'],
    ['¿Qué tengo que hacer cada día?', 'rutina-admin'],
  ])('las ventas por día no le quitan el sitio a la rutina: «%s» → %s', (q, id) => expect(primera('admin', q, 1)[0]).toBe(id));

  it('los ejemplos de la hoja se contestan también sin señal', () => {
    const espera: Record<string, string[]> = {
      admin: ['rutina-admin', 'venta-rapida', 'cobros', 'usuarios', 'no-tocar'],
      direccion: ['direccion', 'direccion', 'cobros', 'reportes'],
      seller: ['rutina-vendedor', 'visita', 'pedir-producto', 'comisiones-vendedor', 'registrar-tienda'],
      store: ['ve-el-local', 'entrar'],
      fabrica: ['fabrica', 'fabrica', 'fabrica'],
    };
    const da = Object.fromEntries(Object.entries(EJEMPLOS).map(([rol, qs]) => [rol, qs.map((q) => primera(rol, q, 1)[0])]));
    expect(da).toEqual(espera);
  });

  it('la fábrica encuentra lo suyo', () => expect(primera('fabrica', 'cómo subo el excel de la lista')[0]).toBe('fabrica'));
  it('lo que no tiene que ver no trae nada', () => {
    for (const q of ['receta de arepas', 'quién ganó el mundial', '', '???', 'de la que el']) expect(primera('admin', q), q).toEqual([]);
  });
});
