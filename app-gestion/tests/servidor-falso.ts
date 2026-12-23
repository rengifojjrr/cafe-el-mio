// Un servidor de mentira para las pruebas: responde como el de verdad (Supabase con el esquema
// `tabaco`: tabaco_1 a tabaco_5 de supabase/migrations; lo de los vendedores, en
// servidor-falso-vendedor.ts) sin salir a internet. Lo usan
// las pruebas unitarias (en lugar de `fetch`) y las de punta a punta (con `page.route`).
// Las reglas que importan son las mismas: quién puede subir y bajar, todo-o-nada, la auditoría
// que solo se agrega, la bajada por tandas que no parte una transacción y el depósito privado.

import { NoVendedor, costear, paraVendedor, revisarVendedor } from './servidor-falso-vendedor';

export interface CuentaFalsa {
  rol: 'admin' | 'seller' | 'store' | 'direccion' | 'fabrica';
  usuario_app: string | null;
  tienda: string | null;
  nombre: string;
  activa: boolean;
}

interface UsuarioFalso {
  id: string;
  correo: string;
  clave: string;
  /** Cuenta creada por una invitación del programa (se le puede poner contraseña nueva). */
  programa: boolean;
  cuenta: CuentaFalsa | null;
  /** La última vez que entró con su contraseña (como lo anota el servidor de verdad). */
  ultimaEntrada?: string;
}

interface Fila {
  tabla: string;
  id: string;
  datos: Record<string, unknown>;
  borrado: boolean;
  tx: number;
  /** Quién la escribió (id del usuario del servidor). */
  autor?: string;
}

interface InvitacionFalsa {
  id: string;
  token: string;
  correo: string;
  nombre: string;
  rol: 'admin' | 'direccion' | 'seller' | 'fabrica';
  usuario_app: string | null;
  vence: number;
  usada: boolean;
  anulada: boolean;
}

/** Un enlace de la fábrica (migración tabaco_11). */
export interface EnlaceEnvioFalso {
  id: string;
  token: string;
  llegada: string;
  nombre: string;
  creado_en: string;
  vence: number;
  anulado_en: string | null;
  vistas: number;
  visto_en: string | null;
}
/** Lo que escribió la fábrica para una importación. */
export interface ListaFabricaFalsa {
  filas: Record<string, unknown>[];
  fecha_envio: string | null;
  nota: string | null;
  lista_en: string | null;
  guardada_en: string;
  usada_en: string | null;
  /** Quién la llenó (la cuenta de la fábrica o el nombre del enlace). */
  por: string | null;
}

interface EnlaceMapaFalso {
  id: string;
  token: string;
  nombre: string;
  mercado: string;
  creado_en: string;
  vence: number;
  anulado_en: string | null;
  vistas: number;
  visto_en: string | null;
}

export interface PedidoFalso {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | Uint8Array | null;
}

export interface RespuestaFalsa {
  status: number;
  headers: Record<string, string>;
  body: string | Uint8Array;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-expose-headers': '*',
};

function json(status: number, v: unknown): RespuestaFalsa {
  return { status, headers: { ...CORS, 'content-type': 'application/json' }, body: v === undefined ? '' : JSON.stringify(v) };
}

class NoSePuede extends Error {
  constructor(
    message: string,
    readonly code = '42501',
    readonly hint: string | null = null,
  ) {
    super(message);
  }
}

let contador = 0;
const nuevoId = (p: string) => `${p}-${++contador}-${Math.random().toString(36).slice(2, 8)}`;

export class ServidorFalso {
  usuarios = new Map<string, UsuarioFalso>();
  /** token de acceso → id de usuario */
  accesos = new Map<string, string>();
  /** token de renovación → id de usuario */
  renovaciones = new Map<string, string>();
  registros = new Map<string, Fila>();
  archivos = new Map<string, { tipo: string; bytes: Uint8Array }>();
  invitaciones: InvitacionFalsa[] = [];
  /** Los enlaces del mapa compartido (migración tabaco_10). */
  enlacesMapa: EnlaceMapaFalso[] = [];
  /** Los enlaces de la fábrica y lo que escribió (migración tabaco_11). */
  enlacesEnvio: EnlaceEnvioFalso[] = [];
  listasFabrica = new Map<string, ListaFabricaFalsa>();
  /** Lo que contesta `tabaco_capacidades`; `null`: la función no existe (un servidor de antes). */
  capacidades: Record<string, boolean> | null = null;
  /** Lo que contesta `tabaco_copias`: por defecto, una copia automática de hace 3 horas. */
  copias: { ultima: { hecha_en: string; motivo: string; registros: number } | null; guardadas: number; desde: string | null } = {
    ultima: { hecha_en: new Date(Date.now() - 3 * 3_600_000).toISOString(), motivo: 'diaria', registros: 0 },
    guardadas: 1,
    desde: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  };
  /** Lo que contesta el asistente (función `tabaco-asistente`); `null`: la IA no pudo. */
  asistente: Record<string, unknown> | null = null;
  preguntas: { turnos: { rol: string; texto: string }[]; fichas: string[]; pantalla: string | null }[] = [];
  private tx = 1000;
  /** Sin señal: toda llamada falla como si no hubiera internet. */
  sinSenal = false;
  /** Lo que se llamó (método y ruta), para revisar en las pruebas. */
  llamadas: string[] = [];
  /** Tamaño máximo de los datos de un registro (el de verdad: 1 MB). */
  maxDatos = 1_000_000;
  /** Lo que el Pwned Passwords de mentira da por filtrado (el de verdad: cientos de millones). */
  clavesFiltradas = new Set(['password123', '12345678', 'qwerty123']);

  agregarUsuario(correo: string, clave: string, cuenta: Omit<CuentaFalsa, 'activa'> | null, opts: { programa?: boolean } = {}): string {
    const id = nuevoId('usr');
    this.usuarios.set(correo.toLowerCase(), {
      id,
      correo: correo.toLowerCase(),
      clave,
      programa: opts.programa ?? false,
      cuenta: cuenta ? { ...cuenta, activa: true } : null,
    });
    return id;
  }

  usuarioPorId(id: string): UsuarioFalso | undefined {
    return [...this.usuarios.values()].find((u) => u.id === id);
  }

  /** Carga registros directo en el servidor (como si otro teléfono los hubiera subido). */
  sembrar(filas: { tabla: string; id: string; datos: Record<string, unknown> }[]): void {
    const tx = ++this.tx;
    for (const f of filas) this.registros.set(`${f.tabla}/${f.id}`, { tabla: f.tabla, id: f.id, datos: f.datos, borrado: false, tx });
  }

  /** Lo vivo del servidor: «tabla/id» → datos. */
  vivos(): Map<string, Record<string, unknown>> {
    const out = new Map<string, Record<string, unknown>>();
    for (const [k, f] of this.registros) if (!f.borrado) out.set(k, f.datos);
    return out;
  }

  /** Para las pruebas de punta a punta: un `fetch` que responde aquí. */
  fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init.headers as Record<string, string> | undefined) ?? {})) headers[k.toLowerCase()] = v;
    let body: string | Uint8Array | null = null;
    if (typeof init.body === 'string') body = init.body;
    else if (init.body instanceof Blob) body = new Uint8Array(await init.body.arrayBuffer());
    const r = await this.responder({ method: init.method ?? 'GET', url: input, headers, body });
    const payload = typeof r.body === 'string' ? r.body : r.body;
    return new Response(r.status === 204 ? null : (payload as BodyInit), { status: r.status, headers: r.headers });
  };

  /** Pwned Passwords: con los 5 primeros caracteres de la huella SHA-1, las filtradas que empiezan
   *  igual (sin esos 5) y una línea de relleno con 0, como el de verdad. */
  private async pwned(ruta: string): Promise<RespuestaFalsa> {
    const cabeceras = { 'access-control-allow-origin': '*', 'content-type': 'text/plain' };
    const m = /^\/range\/([0-9A-F]{5})$/.exec(ruta);
    if (!m) return { status: 400, headers: cabeceras, body: 'The hash prefix was not in a valid format' };
    const lineas: string[] = [];
    for (const c of this.clavesFiltradas) {
      const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(c));
      const h = Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
      if (h.startsWith(m[1]!)) lineas.push(`${h.slice(5)}:1000`);
    }
    lineas.push(`${'0'.repeat(35)}:0`);
    return { status: 200, headers: cabeceras, body: lineas.join('\r\n') };
  }

  async responder(p: PedidoFalso): Promise<RespuestaFalsa> {
    if (p.method === 'OPTIONS') return { status: 200, headers: CORS, body: '' };
    if (this.sinSenal) throw new Error('Sin señal');
    const url = new URL(p.url);
    this.llamadas.push(`${p.method} ${url.pathname}`);
    if (url.host === 'api.pwnedpasswords.com') return this.pwned(url.pathname);
    const texto = typeof p.body === 'string' ? p.body : '';
    try {
      if (url.pathname === '/auth/v1/token') return this.token(url.searchParams.get('grant_type'), texto ? (JSON.parse(texto) as Record<string, string>) : {});
      if (url.pathname === '/auth/v1/logout') {
        const t = (p.headers.authorization ?? '').replace(/^Bearer /, '');
        this.accesos.delete(t);
        return { status: 204, headers: CORS, body: '' };
      }
      const yo = this.quien(p.headers.authorization);
      if (yo === 'vencido') return json(401, { code: 'PGRST301', message: 'JWT expired', details: null, hint: null });
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        const fn = url.pathname.slice('/rest/v1/rpc/'.length);
        const args = texto ? (JSON.parse(texto) as Record<string, unknown>) : {};
        const r = this.rpc(fn, args, yo);
        return r === undefined ? { status: 204, headers: CORS, body: '' } : json(200, r);
      }
      if (url.pathname === '/functions/v1/tabaco-asistente') {
        if (!this.rol(yo)) return json(401, { ok: false, motivo: 'sesion' });
        this.preguntas.push(JSON.parse(texto) as (typeof this.preguntas)[number]);
        return json(200, this.asistente ?? { ok: false, motivo: 'ia' });
      }
      if (url.pathname.startsWith('/storage/v1/object/')) return this.deposito(p, url.pathname, yo);
      return json(404, { message: 'No existe' });
    } catch (e) {
      if (e instanceof NoSePuede) return json(e.code === '42501' ? (yo_es_anonimo(p) ? 401 : 403) : 400, { code: e.code, message: e.message, details: null, hint: e.hint });
      throw e;
    }
  }

  private token(grant: string | null, body: Record<string, string>): RespuestaFalsa {
    let usuario: UsuarioFalso | undefined;
    if (grant === 'password') {
      usuario = this.usuarios.get((body.email ?? '').toLowerCase());
      if (!usuario || usuario.clave !== body.password) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      usuario.ultimaEntrada = new Date().toISOString();
    } else if (grant === 'refresh_token') {
      const id = this.renovaciones.get(body.refresh_token ?? '');
      if (!id) return json(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
      this.renovaciones.delete(body.refresh_token ?? '');
      usuario = this.usuarioPorId(id);
    }
    if (!usuario) return json(400, { msg: 'unsupported_grant_type' });
    const access = nuevoId('acc');
    const refresh = nuevoId('ref');
    this.accesos.set(access, usuario.id);
    this.renovaciones.set(refresh, usuario.id);
    return json(200, {
      access_token: access,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: refresh,
      user: { id: usuario.id, email: usuario.correo },
    });
  }

  /** Vence todos los tokens de acceso (como si hubiera pasado una hora). */
  vencerAccesos(): void {
    this.accesos.clear();
  }

  private quien(auth: string | undefined): UsuarioFalso | null | 'vencido' {
    const t = (auth ?? '').replace(/^Bearer /, '');
    if (!t) return null;
    const id = this.accesos.get(t);
    if (!id) return 'vencido';
    return this.usuarioPorId(id) ?? null;
  }

  private rol(yo: UsuarioFalso | null): CuentaFalsa['rol'] | null {
    return yo?.cuenta?.activa ? yo.cuenta.rol : null;
  }

  /** Cada llamada a una función (y de quién), para comprobar qué pidió cada teléfono. */
  funciones: { fn: string; correo: string | null }[] = [];

  private rpc(fn: string, a: Record<string, unknown>, yo: UsuarioFalso | null): unknown {
    this.funciones.push({ fn, correo: yo?.correo ?? null });
    const anon = ['tabaco_invitacion_ver', 'tabaco_invitacion_aceptar', 'tabaco_mapa_ver', 'tabaco_envio_ver', 'tabaco_envio_guardar'];
    if (!yo && !anon.includes(fn)) throw new NoSePuede(`permission denied for function ${fn}`);
    switch (fn) {
      case 'tabaco_soy': {
        const c = yo?.cuenta;
        return c?.activa ? { rol: c.rol, usuario_app: c.usuario_app, tienda: c.tienda, nombre: c.nombre } : null;
      }
      case 'tabaco_traer':
        return this.traer(yo, Number(a.p_desde ?? 0), Number(a.p_limite ?? 1000));
      case 'tabaco_aplicar':
        return this.aplicar(yo, a.p_cambios);
      case 'tabaco_invitar':
        return this.invitar(yo, a);
      case 'tabaco_invitacion_ver':
        return this.verInvitacion(String(a.p_token ?? ''));
      case 'tabaco_invitacion_aceptar':
        return this.aceptar(String(a.p_token ?? ''), String(a.p_clave ?? ''));
      case 'tabaco_invitacion_enlazar':
        return this.enlazar(yo!, String(a.p_token ?? ''));
      case 'tabaco_cuentas':
        return this.cuentas(yo);
      case 'tabaco_cuenta_activa': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración cambia los accesos.');
        const u = this.usuarioPorId(String(a.p_usuario));
        if (!u?.cuenta) throw new NoSePuede('Esa cuenta no existe.', '22023');
        if (u.id === yo!.id && !a.p_activa) throw new NoSePuede('No puedes quitarte el acceso a ti mismo.', '22023');
        u.cuenta.activa = !!a.p_activa;
        return undefined;
      }
      case 'tabaco_copias': {
        const rol = this.rol(yo);
        if (rol !== 'admin' && rol !== 'direccion') throw new NoSePuede('No tienes cuenta en el programa de Tabaco');
        return this.copias;
      }
      case 'tabaco_invitacion_anular': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración anula invitaciones.');
        const i = this.invitaciones.find((x) => x.id === a.p_id);
        if (i && !i.usada) i.anulada = true;
        return undefined;
      }
      case 'tabaco_capacidades':
        if (!this.capacidades) throw new NoSePuede(`No existe la función ${fn}`, 'PGRST202');
        return this.capacidades;
      case 'tabaco_mapa_crear':
        return this.crearEnlaceMapa(yo, a);
      case 'tabaco_mapa_enlaces': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración comparte el mapa.');
        return this.enlacesMapa.map(({ token: _t, vence, ...e }) => ({ ...e, vence_en: new Date(vence).toISOString(), estado: this.estadoEnlace({ vence, anulado_en: e.anulado_en }) }));
      }
      case 'tabaco_mapa_anular': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración comparte el mapa.');
        const e = this.enlacesMapa.find((x) => x.id === a.p_id);
        if (e && !e.anulado_en) e.anulado_en = new Date().toISOString();
        return undefined;
      }
      case 'tabaco_mapa_ver':
        return this.verMapa(String(a.p_token ?? ''));
      case 'tabaco_envio_crear':
        return this.crearEnlaceEnvio(yo, a);
      case 'tabaco_envio_enlaces': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración ve los enlaces de la fábrica.');
        const llegada = String(a.p_llegada ?? '');
        const l = this.listasFabrica.get(llegada);
        return {
          enlaces: this.enlacesEnvio
            .filter((e) => e.llegada === llegada)
            .reverse()
            .map(({ token: _t, vence, llegada: _l, ...e }) => ({ ...e, vence_en: new Date(vence).toISOString(), estado: this.estadoEnlace({ vence, anulado_en: e.anulado_en }) })),
          lista: l ? { ...this.totalesFabrica(l.filas), guardada_en: l.guardada_en, lista_en: l.lista_en, usada_en: l.usada_en, fecha_envio: l.fecha_envio, por: l.por } : null,
        };
      }
      case 'tabaco_envio_anular': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración anula los enlaces de la fábrica.');
        const e = this.enlacesEnvio.find((x) => x.id === a.p_id);
        if (e && !e.anulado_en) e.anulado_en = new Date().toISOString();
        return undefined;
      }
      case 'tabaco_envio_lista': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración carga la lista de la fábrica.');
        return this.listasFabrica.get(String(a.p_llegada ?? '')) ?? null;
      }
      case 'tabaco_envio_usada': {
        if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración carga la lista de la fábrica.');
        const l = this.listasFabrica.get(String(a.p_llegada ?? ''));
        if (l) l.usada_en = new Date().toISOString();
        return undefined;
      }
      case 'tabaco_envio_ver':
        return this.verEnvio(String(a.p_token ?? ''));
      case 'tabaco_envio_guardar':
        return this.guardarEnvio(a);
      case 'tabaco_fabrica_envios': {
        if (this.rol(yo) !== 'fabrica') throw new NoSePuede('Esta pantalla es para la fábrica.');
        return [...this.registros.values()]
          .filter((f) => f.tabla === 'arrivals' && this.importacionDeLaFabrica(yo!, f.id) && this.abierta(f.datos))
          .sort((x, y) => String(x.datos.eta ?? '').localeCompare(String(y.datos.eta ?? '')) || String(x.datos.code).localeCompare(String(y.datos.code)))
          .map((f) => {
            const l = this.listasFabrica.get(f.id);
            return {
              llegada: f.id,
              codigo: f.datos.code,
              estado: f.datos.status,
              eta: f.datos.eta ?? null,
              lista: l ? { ...this.totalesFabrica(l.filas), guardada_en: l.guardada_en, lista_en: l.lista_en } : null,
            };
          });
      }
      case 'tabaco_fabrica_ver': {
        if (this.rol(yo) !== 'fabrica') throw new NoSePuede('Esta pantalla es para la fábrica.');
        const llegada = String(a.p_llegada ?? '');
        const d = this.importacionDeLaFabrica(yo!, llegada);
        if (!d) return { estado: 'no_existe' };
        const l = this.listasFabrica.get(llegada);
        return {
          estado: 'vigente',
          codigo: d.code,
          abierta: this.abierta(d),
          eta: d.eta ?? null,
          lista: l ? { filas: l.filas, fecha_envio: l.fecha_envio, nota: l.nota, lista_en: l.lista_en, guardada_en: l.guardada_en } : null,
        };
      }
      case 'tabaco_fabrica_guardar': {
        if (this.rol(yo) !== 'fabrica') throw new NoSePuede('Solo la fábrica guarda su lista de empaque aquí.');
        const llegada = String(a.p_llegada ?? '');
        if (!this.importacionDeLaFabrica(yo!, llegada)) throw new NoSePuede('Ese envío ya no está: vuelve a la lista de envíos.', '22023');
        return this.guardarLista(llegada, a, yo!.cuenta!.nombre);
      }
      default:
        throw new NoSePuede(`No existe la función ${fn}`, 'PGRST202');
    }
  }

  private buscar = (tabla: string, id: string): Fila | undefined => this.registros.get(`${tabla}/${id}`);

  // ---------- El mapa compartido (como tabaco_10) ----------
  private mercados(): { id: string; name: string; lat: number; lng: number }[] {
    const ms = this.buscar('settings', 'settings')?.datos.markets;
    return Array.isArray(ms) && ms.length ? (ms as { id: string; name: string; lat: number; lng: number }[]) : [{ id: 'miami', name: 'Miami', lat: 25.79, lng: -80.27 }];
  }

  private mercadoDe(propio: unknown, deZona: unknown): string {
    const ms = this.mercados();
    return (ms.find((m) => m.id === propio) ?? ms.find((m) => m.id === deZona) ?? ms[0]!).id;
  }

  private estadoEnlace(e: { vence: number; anulado_en: string | null }): 'vigente' | 'vencido' | 'anulado' {
    return e.anulado_en ? 'anulado' : e.vence <= Date.now() ? 'vencido' : 'vigente';
  }

  private crearEnlaceMapa(yo: UsuarioFalso | null, a: Record<string, unknown>) {
    if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración comparte el mapa.');
    const nombre = String(a.p_nombre ?? '').trim();
    const dias = Number(a.p_dias ?? 30);
    if (!nombre || nombre.length > 80) throw new NoSePuede('Escribe para quién es el enlace (hasta 80 letras).', '22023');
    if (!this.mercados().some((m) => m.id === a.p_mercado)) throw new NoSePuede('Ese mercado no existe.', '22023');
    if (!Number.isInteger(dias) || dias < 1 || dias > 365) throw new NoSePuede('El enlace vale entre 1 y 365 días.', '22023');
    const e: EnlaceMapaFalso = {
      id: nuevoId('map'),
      token: Array.from({ length: 48 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
      nombre,
      mercado: String(a.p_mercado),
      creado_en: new Date().toISOString(),
      vence: Date.now() + dias * 86_400_000,
      anulado_en: null,
      vistas: 0,
      visto_en: null,
    };
    this.enlacesMapa.push(e);
    return { id: e.id, token: e.token, vence_en: new Date(e.vence).toISOString() };
  }

  // ---------- El enlace de la fábrica (como tabaco_11) ----------
  private importacion(id: string): Record<string, unknown> | null {
    const f = this.buscar('arrivals', id);
    return f && !f.borrado && f.datos.kind === 'import' ? f.datos : null;
  }

  private abierta(d: Record<string, unknown>): boolean {
    return ['produccion', 'transito', 'aduana'].includes(String(d.status ?? ''));
  }

  private totalesFabrica(filas: Record<string, unknown>[]) {
    return {
      filas: filas.length,
      bultos: new Set(filas.map((f) => String(f.bulto).toUpperCase())).size,
      mazos: filas.reduce((s, f) => s + Number(f.mazos ?? 0), 0),
      tabacos: filas.reduce((s, f) => s + Number(f.tabacos ?? 0), 0),
    };
  }

  private crearEnlaceEnvio(yo: UsuarioFalso | null, a: Record<string, unknown>) {
    if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración crea el enlace para la fábrica.');
    const llegada = String(a.p_llegada ?? '');
    const d = this.importacion(llegada);
    if (!d) throw new NoSePuede('Esa importación no existe.', '22023');
    if (!this.abierta(d)) throw new NoSePuede('Esa importación ya se está recibiendo (o está cerrada): la lista ya no se cambia.', '22023');
    const nombre = String(a.p_nombre ?? '').trim();
    const dias = Number(a.p_dias ?? 30);
    if (!nombre || nombre.length > 80) throw new NoSePuede('Escribe para quién es el enlace.', '22023');
    if (!Number.isInteger(dias) || dias < 1 || dias > 365) throw new NoSePuede('El enlace vale entre 1 y 365 días.', '22023');
    const e: EnlaceEnvioFalso = {
      id: nuevoId('env'),
      token: Array.from({ length: 48 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
      llegada,
      nombre,
      creado_en: new Date().toISOString(),
      vence: Date.now() + dias * 86_400_000,
      anulado_en: null,
      vistas: 0,
      visto_en: null,
    };
    this.enlacesEnvio.push(e);
    return { id: e.id, token: e.token, vence_en: new Date(e.vence).toISOString() };
  }

  private verEnvio(token: string) {
    const e = this.enlacesEnvio.find((x) => x.token === token);
    if (!e) return { estado: 'no_existe' };
    const estado = this.estadoEnlace(e);
    if (estado !== 'vigente') return { estado };
    const d = this.importacion(e.llegada);
    if (!d) return { estado: 'no_existe' };
    e.vistas += 1;
    e.visto_en = new Date().toISOString();
    const l = this.listasFabrica.get(e.llegada);
    return {
      estado: 'vigente',
      codigo: d.code,
      para: e.nombre,
      abierta: this.abierta(d),
      vence_en: new Date(e.vence).toISOString(),
      lista: l ? { filas: l.filas, fecha_envio: l.fecha_envio, nota: l.nota, lista_en: l.lista_en, guardada_en: l.guardada_en } : null,
    };
  }

  /** La importación, si la cuenta de la fábrica la puede ver (las de su proveedor, si tiene uno). */
  private importacionDeLaFabrica(yo: UsuarioFalso, id: string): Record<string, unknown> | null {
    const d = this.importacion(id);
    const prov = (yo.cuenta?.usuario_app ?? '').trim().toLowerCase();
    if (!d || (prov && String(d.supplier ?? '').trim().toLowerCase() !== prov)) return null;
    return d;
  }

  private guardarEnvio(a: Record<string, unknown>) {
    const e = this.enlacesEnvio.find((x) => x.token === String(a.p_token ?? ''));
    if (!e || this.estadoEnlace(e) !== 'vigente') throw new NoSePuede('Este enlace ya no vale: pídele uno nuevo a quien te lo mandó.');
    if (!this.importacion(e.llegada)) throw new NoSePuede('Este enlace ya no vale: pídele uno nuevo a quien te lo mandó.');
    return this.guardarLista(e.llegada, a, e.nombre);
  }

  private guardarLista(llegada: string, a: Record<string, unknown>, por: string) {
    const d = this.importacion(llegada);
    if (!d) throw new NoSePuede('Ese envío ya no está.', '22023');
    if (!this.abierta(d)) throw new NoSePuede('En Miami ya están recibiendo este envío: la lista ya no se cambia.', '22023');
    const filas = a.p_filas as Record<string, unknown>[];
    if (!Array.isArray(filas)) throw new NoSePuede('La lista llegó mal: vuelve a intentarlo.', '22023');
    filas.forEach((f, i) => {
      for (const k of Object.keys(f)) if (!['bulto', 'nombre', 'medida', 'capa', 'mazos', 'tabacos', 'para'].includes(k)) throw new NoSePuede(`Fila ${i + 1}: no conozco «${k}».`, '22023');
      if (!String(f.bulto ?? '').trim()) throw new NoSePuede(`Fila ${i + 1}: falta el número de bulto.`, '22023');
      if (!Number.isInteger(f.mazos) || Number(f.mazos) < 1) throw new NoSePuede(`Fila ${i + 1}: los mazos van de 1 a 100,000, sin decimales.`, '22023');
    });
    if (a.p_lista && filas.length === 0) throw new NoSePuede('Escribe al menos un bulto antes de avisar que está lista.', '22023');
    const ahora = new Date().toISOString();
    const l: ListaFabricaFalsa = {
      filas: filas.map((f) => ({ ...f, bulto: String(f.bulto).trim() })),
      fecha_envio: (a.p_fecha_envio as string | null) ?? null,
      nota: (a.p_nota as string | null) ?? null,
      lista_en: a.p_lista ? ahora : null,
      guardada_en: ahora,
      usada_en: null,
      por,
    };
    this.listasFabrica.set(llegada, l);
    return { ...this.totalesFabrica(l.filas), guardada_en: l.guardada_en, lista_en: l.lista_en };
  }

  private verMapa(token: string) {
    const e = this.enlacesMapa.find((x) => x.token === token);
    if (!e) return { estado: 'no_existe' };
    const estado = this.estadoEnlace(e);
    if (estado !== 'vigente') return { estado };
    const vivos = [...this.registros.values()].filter((f) => !f.borrado);
    const zonas = vivos.filter((f) => f.tabla === 'zones' && this.mercadoDe(f.datos.marketId, null) === e.mercado).map((f) => ({ id: f.id, name: f.datos.name }));
    const locales = vivos
      .filter((f) => {
        const d = f.datos;
        if (f.tabla !== 'stores' || d.status !== 'prospecto' || d.clase || typeof d.lat !== 'number' || typeof d.lng !== 'number') return false;
        const visitas = (d.prospectVisits as { result: string }[] | undefined) ?? [];
        if ((visitas.at(-1)?.result ?? 'sin_encargado') !== 'sin_encargado') return false;
        return this.mercadoDe(d.marketId, this.buscar('zones', String(d.zoneId ?? ''))?.datos.marketId) === e.mercado;
      })
      .map((f) => {
        const d = f.datos;
        const fuera = (v: unknown) => (v === undefined || v === null ? undefined : v);
        return JSON.parse(JSON.stringify({ id: f.id, name: d.name, type: d.type, address: d.address, city: d.city, state: fuera(d.state), zip: fuera(d.zip), lat: d.lat, lng: d.lng, zoneId: d.zoneId })) as Record<string, unknown>;
      });
    e.vistas++;
    e.visto_en = new Date().toISOString();
    return { estado: 'vigente', mercado: this.mercados().find((m) => m.id === e.mercado), vence_en: new Date(e.vence).toISOString(), generado_en: new Date().toISOString(), zonas, locales };
  }

  /** El vendedor de la app de quien llama (o error si su cuenta no está ligada a uno). */
  private vendedor(yo: UsuarioFalso): string {
    const v = yo.cuenta?.usuario_app;
    if (!v) throw new NoSePuede('Tu cuenta de vendedor no está ligada a un vendedor de la app: pídele a Administración una invitación nueva.');
    return v;
  }

  private alcance(v: string): { locales: Set<string>; hilos: Set<string> } {
    const locales = new Set<string>();
    const hilos = new Set<string>();
    for (const f of this.registros.values()) {
      if (f.borrado) continue;
      if (f.tabla === 'stores' && f.datos.sellerId === v) locales.add(f.id);
      if (f.tabla === 'threads' && ((f.datos.participantIds as string[] | undefined) ?? []).includes(v)) hilos.add(f.id);
    }
    return { locales, hilos };
  }

  private traer(yo: UsuarioFalso | null, desde: number, limite: number) {
    const rol = this.rol(yo);
    if (!rol) throw new NoSePuede('No tienes cuenta en el programa de Tabaco');
    if (rol !== 'admin' && rol !== 'direccion' && rol !== 'seller') throw new NoSePuede('Por ahora el servidor del programa de Tabaco es para Administración, Dirección y vendedores');
    const hasta = this.tx + 1;
    const filas = [...this.registros.values()].filter((f) => f.tx >= desde && f.tx < hasta).sort((x, y) => x.tx - y.tx || x.tabla.localeCompare(y.tabla) || x.id.localeCompare(y.id));
    let corte = hasta;
    if (filas.length > limite) {
      corte = filas[limite]!.tx;
      if (corte === filas[0]!.tx) corte = filas.find((f) => f.tx > corte)?.tx ?? hasta;
    }
    const tanda = filas.filter((f) => f.tx < corte);
    if (rol === 'seller') {
      // Solo lo suyo y sin costos (ver servidor-falso-vendedor.ts).
      const v = this.vendedor(yo!);
      const { locales, hilos } = this.alcance(v);
      return {
        hasta: corte,
        mas: corte < hasta,
        registros: tanda.flatMap((f) => {
          const x = paraVendedor(f, v, locales, hilos, this.buscar);
          return x ? [{ tabla: f.tabla, id: f.id, datos: x.datos, borrado: x.borrado }] : [];
        }),
      };
    }
    return {
      hasta: corte,
      mas: corte < hasta,
      registros: tanda.map((f) => ({ tabla: f.tabla, id: f.id, datos: f.datos, borrado: f.borrado })),
    };
  }

  private aplicar(yo: UsuarioFalso | null, cambios: unknown): number {
    const rol = this.rol(yo);
    if (!rol) throw new NoSePuede('No tienes cuenta en el programa de Tabaco');
    if (rol !== 'admin' && rol !== 'seller') throw new NoSePuede('Dirección mira: no guarda en el servidor del programa de Tabaco');
    if (!Array.isArray(cambios)) throw new NoSePuede('Se esperaba una lista de cambios', 'P0001');
    if (cambios.length > 2000) throw new NoSePuede('Demasiados cambios juntos (máximo 2000)', 'P0001');
    // Todo o nada: primero se revisa todo.
    for (const c of cambios as Record<string, unknown>[]) {
      const tabla = String(c.tabla ?? '');
      if (!/^[A-Za-z]{2,40}$/.test(tabla)) throw new NoSePuede(`Tabla inválida: ${tabla}`, 'P0001');
      if (c.op === 'guardar') {
        if (typeof c.datos !== 'object' || c.datos === null || Array.isArray(c.datos)) throw new NoSePuede(`Datos inválidos en ${tabla}/${String(c.id)}`, 'P0001');
        if (JSON.stringify(c.datos).length > this.maxDatos) throw new NoSePuede(`Registro demasiado grande en ${tabla}/${String(c.id)} (las fotos y los PDF van al depósito, no aquí)`, 'P0001');
      } else if (c.op === 'borrar' || c.op === 'vaciar') {
        if (tabla === 'audit') throw new NoSePuede('La auditoría no se borra');
      } else throw new NoSePuede(`Operación inválida: ${String(c.op)}`, 'P0001');
    }
    const tx = ++this.tx;
    let n = 0;
    // Todo o nada también con las reglas del vendedor: si un cambio no entra, se vuelve atrás.
    const antes = rol === 'seller' ? new Map(this.registros) : null;
    const vendedor = rol === 'seller' ? this.vendedor(yo!) : null;
    const costear_: string[] = [];
    for (const c of cambios as { tabla: string; id: string; op: string; datos?: Record<string, unknown> }[]) {
      const k = `${c.tabla}/${c.id}`;
      if (vendedor) {
        try {
          revisarVendedor(vendedor, yo!.id, c, this.buscar);
        } catch (e) {
          this.registros = antes!;
          if (e instanceof NoVendedor) throw new NoSePuede(e.message, '22023');
          throw e;
        }
      }
      if (c.op === 'guardar') {
        if (c.tabla === 'audit' && this.registros.has(k)) continue;
        this.registros.set(k, { tabla: c.tabla, id: c.id, datos: JSON.parse(JSON.stringify(c.datos)) as Record<string, unknown>, borrado: false, tx, autor: yo!.id });
        if (vendedor && ['salesReports', 'invoices', 'returns'].includes(c.tabla)) costear_.push(k);
      } else if (c.op === 'borrar') {
        const f = this.registros.get(k);
        if (f && !f.borrado) this.registros.set(k, { ...f, datos: {}, borrado: true, tx });
      } else {
        for (const [kk, f] of this.registros) if (f.tabla === c.tabla && !f.borrado) this.registros.set(kk, { ...f, datos: {}, borrado: true, tx });
      }
      n += 1;
    }
    // Lo que vendió o devolvió un vendedor lleva el costo de cada lote (él no lo ve).
    for (const k of costear_) {
      const f = this.registros.get(k)!;
      this.registros.set(k, { ...f, datos: costear(f.tabla, f.datos, f.id, this.registros.values(), this.buscar) });
    }
    return n;
  }

  private invitar(yo: UsuarioFalso | null, a: Record<string, unknown>) {
    if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración invita al programa de Tabaco.');
    const correo = String(a.p_correo ?? '')
      .trim()
      .toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new NoSePuede('Ese correo no parece válido.', '22023');
    if (!String(a.p_nombre ?? '').trim()) throw new NoSePuede('Falta el nombre de la persona.', '22023');
    if (a.p_rol === 'seller') {
      const u = this.buscar('users', String(a.p_usuario_app ?? ''));
      if (!u || u.borrado || u.datos.role !== 'seller' || u.datos.active === false) {
        throw new NoSePuede('Elige el vendedor (tiene que estar dado de alta y activo en Usuarios, y sincronizado).', '22023');
      }
    }
    for (const i of this.invitaciones) if (i.correo === correo && !i.usada) i.anulada = true;
    const inv: InvitacionFalsa = {
      id: nuevoId('inv'),
      token: nuevoId('tok').replace(/-/g, '') + Math.random().toString(16).slice(2),
      correo,
      nombre: String(a.p_nombre).trim(),
      rol: a.p_rol === 'admin' ? 'admin' : a.p_rol === 'seller' ? 'seller' : a.p_rol === 'fabrica' ? 'fabrica' : 'direccion',
      usuario_app: (a.p_usuario_app as string | null) ?? null,
      vence: Date.now() + Number(a.p_dias ?? 7) * 86_400_000,
      usada: false,
      anulada: false,
    };
    this.invitaciones.push(inv);
    return { id: inv.id, token: inv.token, vence_en: new Date(inv.vence).toISOString() };
  }

  private estado(i: InvitacionFalsa): string {
    return i.anulada ? 'anulada' : i.usada ? 'usada' : i.vence < Date.now() ? 'vencida' : 'vigente';
  }

  private verInvitacion(token: string) {
    const i = this.invitaciones.find((x) => x.token === token);
    if (!i) return { estado: 'no_existe' };
    const u = this.usuarios.get(i.correo);
    return { estado: this.estado(i), nombre: i.nombre, rol: i.rol, correo: i.correo, vence_en: new Date(i.vence).toISOString(), cuenta: !u ? 'nueva' : u.programa ? 'tabaco' : 'otra' };
  }

  private darCuenta(u: UsuarioFalso, i: InvitacionFalsa): void {
    u.cuenta = { rol: i.rol, usuario_app: i.usuario_app ?? u.cuenta?.usuario_app ?? null, tienda: null, nombre: i.nombre, activa: true };
    i.usada = true;
  }

  private aceptar(token: string, clave: string) {
    const i = this.invitaciones.find((x) => x.token === token);
    if (!i || this.estado(i) !== 'vigente') throw new NoSePuede('Esa invitación ya no vale. Pide una nueva a Administración.');
    if (clave.length < 8) throw new NoSePuede('La contraseña necesita 8 caracteres por lo menos.', '22023');
    let u = this.usuarios.get(i.correo);
    if (!u) {
      this.agregarUsuario(i.correo, clave, null, { programa: true });
      u = this.usuarios.get(i.correo)!;
    } else if (u.programa) {
      u.clave = clave;
    } else throw new NoSePuede('Ya tienes una cuenta con ese correo: entra con tu contraseña de siempre.', '42501', 'cuenta_existente');
    this.darCuenta(u, i);
    return { correo: i.correo, rol: i.rol };
  }

  private enlazar(yo: UsuarioFalso, token: string) {
    const i = this.invitaciones.find((x) => x.token === token);
    if (!i || this.estado(i) !== 'vigente') throw new NoSePuede('Esa invitación ya no vale. Pide una nueva a Administración.');
    if (yo.correo !== i.correo) throw new NoSePuede(`Esta invitación es para ${i.correo}, no para la cuenta con la que entraste.`);
    this.darCuenta(yo, i);
    return { correo: i.correo, rol: i.rol };
  }

  private cuentas(yo: UsuarioFalso | null) {
    if (this.rol(yo) !== 'admin') throw new NoSePuede('Solo Administración ve las cuentas del programa de Tabaco.');
    return {
      cuentas: [...this.usuarios.values()]
        .filter((u) => u.cuenta)
        .map((u) => ({ usuario: u.id, nombre: u.cuenta!.nombre, rol: u.cuenta!.rol, correo: u.correo, activa: u.cuenta!.activa, usuario_app: u.cuenta!.usuario_app, yo: u.id === yo!.id, ultima_entrada: u.ultimaEntrada ?? null })),
      invitaciones: this.invitaciones
        .filter((i) => !i.usada && !i.anulada)
        .map((i) => ({ id: i.id, nombre: i.nombre, correo: i.correo, rol: i.rol, creada_en: new Date().toISOString(), vence_en: new Date(i.vence).toISOString(), estado: this.estado(i) })),
    };
  }

  /** ¿El vendedor ve ese archivo? Las plantillas y las fotos que le tocan. */
  private vendedorVe(yo: UsuarioFalso, ruta: string): boolean {
    if (ruta.startsWith('templates/')) return true;
    if (!ruta.startsWith('photos/')) return false;
    const f = this.buscar('photos', ruta.slice('photos/'.length));
    if (!f || f.borrado || !yo.cuenta?.usuario_app) return false;
    const { locales, hilos } = this.alcance(yo.cuenta.usuario_app);
    return paraVendedor(f, yo.cuenta.usuario_app, locales, hilos, this.buscar) !== null;
  }

  /** Una foto que ya está y la subió otro. */
  private ajena(yo: UsuarioFalso, id: string): boolean {
    const f = this.buscar('photos', id);
    return Boolean(f && !f.borrado && f.autor !== yo.id);
  }

  private deposito(p: PedidoFalso, path: string, yo: UsuarioFalso | null): RespuestaFalsa {
    const rol = this.rol(yo);
    const BUCKET = 'tabaco-archivos';
    if (p.method === 'GET' && path.startsWith(`/storage/v1/object/authenticated/${BUCKET}/`)) {
      const ruta = decodeURIComponent(path.slice(`/storage/v1/object/authenticated/${BUCKET}/`.length));
      if (rol !== 'admin' && rol !== 'direccion' && !(rol === 'seller' && this.vendedorVe(yo!, ruta))) {
        return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      }
      const f = this.archivos.get(ruta);
      if (!f) return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      return { status: 200, headers: { ...CORS, 'content-type': f.tipo }, body: f.bytes };
    }
    const rutaSube = p.method === 'POST' && path.startsWith(`/storage/v1/object/${BUCKET}/`) ? decodeURIComponent(path.slice(`/storage/v1/object/${BUCKET}/`.length)) : null;
    // Un vendedor sube solo sus fotos (nuevas o que subió él).
    const vendedorSube = rol === 'seller' && rutaSube !== null && rutaSube.startsWith('photos/') && !this.ajena(yo!, rutaSube.slice('photos/'.length));
    if (rol !== 'admin' && !vendedorSube) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
    if (rutaSube !== null) {
      const ruta = rutaSube;
      const tipo = p.headers['content-type'] ?? 'application/octet-stream';
      // Igual que el depósito real (migración tabaco_13): sin SVG, que puede llevar código.
      if (!['image/webp', 'image/jpeg', 'image/png', 'application/pdf'].includes(tipo)) {
        return json(400, { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${tipo} is not supported` });
      }
      const bytes = p.body instanceof Uint8Array ? p.body : new TextEncoder().encode(String(p.body ?? ''));
      if (bytes.length > 10 * 1024 * 1024) return json(400, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
      this.archivos.set(ruta, { tipo, bytes });
      return json(200, { Key: `${BUCKET}/${ruta}` });
    }
    if (p.method === 'DELETE' && path === `/storage/v1/object/${BUCKET}`) {
      const { prefixes } = JSON.parse(String(p.body ?? '{}')) as { prefixes?: string[] };
      for (const r of prefixes ?? []) this.archivos.delete(r);
      return json(200, []);
    }
    return json(404, { message: 'No existe' });
  }
}

function yo_es_anonimo(p: PedidoFalso): boolean {
  return !p.headers.authorization;
}
