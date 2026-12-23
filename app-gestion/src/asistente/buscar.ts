// Busca en la guía de la app las fichas que contestan una pregunta. Sin red y sin IA: con esto la app contesta sin
// señal, y con señal elige qué fichas lleva la pregunta (la guía entera no cabe en una IA gratuita).
import type { Ficha } from './conocimiento';

/** Cuánto de la pregunta tiene que aparecer en la ficha para contestar con ella tal cual. Con menos, no viene a cuento. */
export const MINIMO = 0.5;
/** Para darle material a la IA basta con que se parezca un poco: ella descarta lo que no toca. */
export const MINIMO_CON_IA = 0.15;

const VACIAS = new Set(
  (
    'a al algo ahi ante asi aun aunque cada como con cual cuales cuando de del desde donde dos el ella ellos en entre era es esa ese eso esta este esto ' +
    'estos fue ha hace hacer hago haces han hay la las le les lo los mas me mi mis mucho muy nada ni no nos o otra otro para pero poco por porque ' +
    'puede puedo que quien quiero se sea ser si sin sobre solo son soy su sus tambien tan te tengo tiene todo tu tus un una uno unos ya yo ver veo ' +
    'quisiera necesito puedes podria favor hola gracias app aplicacion programa pantalla boton funciona sirve toca toco dice estan estoy debo significa quiere quieren ' +
    'the an and are as at be by can do does for from get have how in is it its of on or so that then there this to what when where which who why will with you your'
  ).split(' '),
);

/** Lo que la gente dice y cómo lo dice la guía. */
const OTRA_FORMA: Record<string, string> = {
  clave: 'contrasena', password: 'contrasena', olvide: 'olvidada', olvido: 'olvidada', internet: 'senal', conexion: 'senal', wifi: 'senal',
  offline: 'senal', tienda: 'local', tiendas: 'local', negocio: 'local', bodega: 'local', licoreria: 'local', mercancia: 'importacion',
  contenedor: 'importacion', cargamento: 'importacion', envio: 'importacion', llego: 'llegar', llega: 'llegar', nicaragua: 'fabrica', inventario: 'contar', existencia: 'almacen', stock: 'almacen',
  pido: 'pedir', pide: 'pedir', piden: 'pedir', vendi: 'venta', vender: 'venta', vendo: 'venta', compra: 'venta', borrar: 'anular', borro: 'anular', eliminar: 'anular', equivoque: 'anular',
  error: 'anular', cancelar: 'anular', anulo: 'anular', cobrar: 'pago', cobro: 'pago', pagaron: 'pago', pagan: 'pago', abono: 'pago', deuda: 'debe', deben: 'debe', fiado: 'pendiente', credito: 'pendiente',
  acabo: 'agotado', acabaron: 'agotado', pagado: 'pago', pagar: 'pago', gano: 'comision', ganar: 'comision', ganancia: 'comision', ganancias: 'comision', porcentaje: 'comision', empleado: 'vendedor', trabajador: 'vendedor',
  contador: 'contadora', impuesto: 'contadora', impuestos: 'contadora', taxes: 'contadora', respaldo: 'copia', backup: 'copia', camion: 'reparto',
  chofer: 'reparto', escanear: 'escanear', escaner: 'escanear', pistola: 'escanear', mensaje: 'mensajes', chat: 'mensajes', licencia: 'permiso',
  lee: 'escanear', leer: 'escanear', agregar: 'crear', anadir: 'crear', meter: 'crear', cerrar: 'cierra', quitar: 'desactivar',
  sale: 'venta', sales: 'venta', sell: 'venta', register: 'registrar', payment: 'pago', paid: 'pago', pay: 'pago', store: 'local', stores: 'local', visit: 'visita',
  week: 'semana', weekly: 'semana', day: 'dia', daily: 'dia', month: 'mes', monthly: 'mes', tasks: 'rutina', owes: 'debe', owe: 'debe', phone: 'telefono', lost: 'perdio',
  order: 'pedido', orders: 'pedido', delivery: 'entrega', price: 'precio', prices: 'precio', seller: 'vendedor', commission: 'comision', contract: 'contrato',
  count: 'contar', inventory: 'contar', warehouse: 'almacen', print: 'imprimir', labels: 'etiquetas', product: 'producto', products: 'producto', add: 'crear', new: 'nuevo',
  customer: 'cliente', invite: 'invitar', user: 'usuarios', report: 'reporte', shipment: 'importacion', receive: 'recibir', sign: 'firmar', delete: 'anular',
  roto: 'merma', danado: 'merma', perdido: 'merma', devolver: 'devolucion', devolvio: 'devolucion', firmar: 'firmar', firma: 'firmar',
  celular: 'telefono', movil: 'telefono', iphone: 'telefono', android: 'telefono', oscuro: 'oscuro', dia: 'dia', diario: 'dia', rutina: 'dia',
};

/** Dos palabras vacías que juntas sí dicen algo. */
const FRASES: [RegExp, string][] = [[/\b(no (me |nos )?(hay|quedan?)|quedan? (muy )?poc[oa]s?)\b/g, ' agotado ']];

const llano = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Las palabras que importan, reducidas a su raíz: «¿Cómo registro?» y «registrar» son la misma. */
export function raices(s: string): string[] {
  const sal: string[] = [];
  for (const p of FRASES.reduce((t, [de, a]) => t.replace(de, a), llano(s)).split(/[^a-z0-9]+/)) {
    if (p.length < 2 || VACIAS.has(p)) continue;
    const es = OTRA_FORMA[p] ?? p;
    const uno = (es.length > 4 ? es.replace(/es$|s$/, '') : es).replace(/z$/, 'c');
    // «armo», «arma» y «armar» son la misma.
    const r = uno.replace(/(?<=.{3})(ar|er|ir|[aeo])$/, '');
    sal.push(r.length > 5 ? r.slice(0, 5) : r);
  }
  return sal;
}

/** Las fichas que mejor contestan (BM25; el tema cuenta más). Vacío si nada se parece. */
export function buscar(fichas: Ficha[], pregunta: string, cuantas = 4, minimo = MINIMO): Ficha[] {
  const q = [...new Set(raices(pregunta))];
  if (!q.length || !fichas.length) return [];
  const bolsas = fichas.map((f) => {
    const n = new Map<string, number>();
    for (const r of raices(f.texto)) n.set(r, (n.get(r) ?? 0) + 1);
    for (const r of raices(`${f.tema} ${f.claves ?? ''}`)) n.set(r, (n.get(r) ?? 0) + 4);
    return n;
  });
  const largos = bolsas.map((b) => [...b.values()].reduce((a, x) => a + x, 0));
  const medio = largos.reduce((a, x) => a + x, 0) / largos.length;
  // Lo que no está en ninguna ficha pesa como lo más raro: así «receta de arepas» no se contesta con cualquier cosa.
  const peso = new Map(
    q.map((r) => {
      const con = Math.max(1, bolsas.filter((b) => b.has(r)).length);
      return [r, Math.log(1 + (bolsas.length - con + 0.5) / (con + 0.5))];
    }),
  );
  const todo = q.reduce((a, r) => a + peso.get(r)!, 0);
  return fichas
    .map((f, i) => {
      const b = bolsas[i]!;
      let cubre = 0;
      let nota = 0;
      for (const r of q) {
        const veces = b.get(r) ?? 0;
        if (veces) cubre += peso.get(r)!;
        nota += peso.get(r)! * ((veces * 2.2) / (veces + 1.2 * (0.25 + 0.75 * (largos[i]! / medio))));
      }
      return { f, cubre: cubre / todo, nota };
    })
    .filter((x) => x.cubre >= minimo)
    .sort((a, b) => b.nota - a.nota)
    .slice(0, cuantas)
    .map((x) => x.f);
}
