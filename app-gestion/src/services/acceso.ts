// Entrar al programa con el servidor: correo y contraseña e invitaciones. Lo de Administración
// (quién tiene acceso, invitar) está en acceso-admin.ts, que solo se baja en Usuarios.
// Entran Administración, Dirección y los vendedores (cada uno con lo suyo) y la fábrica (solo sus listas de
// empaque: no baja nada del programa); los locales, después.
import { getCoreRepo } from '../data';
import { PROGRAM_LINE } from '../lines/programa';
import { type Cuenta, anotarCuenta, entrar, rpc, salir, sesionActual } from '../servidor/cliente';
import { claveFiltrada } from '../servidor/claves';
import { type Conexion, type Diferencias, conectar, conectado, prepararParaCuenta, resolver, sincronizar } from '../servidor/sincronizar';
import { ensureSeeded, enterAs, findAccount, leave } from './session';

export type { Diferencias };

export type Entrada = { tipo: 'adentro'; destino: string } | { tipo: 'decidir'; diferencias: Diferencias };

/** La cuenta de la app de una cuenta del servidor: Dirección, el vendedor, o la Administración de esa persona. */
async function cuentaAppDe(c: Cuenta): Promise<string> {
  if (c.rol === 'direccion') return 'direccion';
  // Un vendedor entra siempre como él: nunca como Administración.
  if (c.rol === 'seller') {
    if (!c.usuario_app) throw new Error('Tu cuenta de vendedor no está ligada a un vendedor: pídele a Administración una invitación nueva.');
    return `${PROGRAM_LINE}:${c.usuario_app}`;
  }
  const usuario = c.usuario_app ?? 't-usr_admin';
  const principal = (await getCoreRepo().directory.all()).find((a) => a.line === PROGRAM_LINE && a.userId === usuario);
  if (principal) return principal.id;
  const id = `${PROGRAM_LINE}:${usuario}`;
  // Si esa persona todavía no está en este teléfono, entra como la Administración principal.
  return (await findAccount(id)) ? id : `${PROGRAM_LINE}:admin`;
}

/** Lo que pasa después de que el servidor aceptó el correo y la contraseña. */
async function despuesDeEntrar(): Promise<Entrada> {
  let cuenta: Cuenta | null;
  try {
    cuenta = await rpc<Cuenta | null>('tabaco_soy');
  } catch (e) {
    await salir();
    throw e;
  }
  if (!cuenta) {
    await salir();
    throw new Error('Ese correo no tiene acceso al programa de Tabaco. Pídele una invitación a Administración.');
  }
  if (cuenta.rol === 'store') {
    await salir();
    throw new Error('Tu cuenta es de un local: todavía no entra al servidor (llega en la próxima etapa).');
  }
  if (cuenta.rol === 'fabrica') return entrarComoFabrica(cuenta);
  await ensureSeeded();
  try {
    // Si este teléfono era de otra persona, lo suyo se borra antes de seguir (o no se deja entrar).
    await prepararParaCuenta(sesionActual()!.usuario.id, cuenta.rol);
    anotarCuenta(cuenta, await cuentaAppDe(cuenta));
  } catch (e) {
    await salir();
    throw e;
  }
  if (!conectado()) {
    const c: Conexion = await conectar();
    if (c.tipo === 'decidir') return c;
  } else {
    void sincronizar();
  }
  return terminar();
}

/** La fábrica no baja nada del programa: va a sus envíos. Si este teléfono tenía datos de otra cuenta, se borran antes. */
async function entrarComoFabrica(cuenta: Cuenta): Promise<Entrada> {
  try {
    await prepararParaCuenta(sesionActual()!.usuario.id, cuenta.rol);
    // Ninguna cuenta del programa queda abierta en este teléfono.
    await leave();
    anotarCuenta(cuenta, CUENTA_FABRICA);
  } catch (e) {
    await salir();
    throw e;
  }
  return { tipo: 'adentro', destino: '/fabrica' };
}

/** La cuenta de la app que se anota para la fábrica (no hay usuario del programa detrás). */
export const CUENTA_FABRICA = 'fabrica';

async function terminar(): Promise<Entrada> {
  const s = sesionActual();
  if (!s?.cuenta) throw new Error('Tu sesión se cerró: vuelve a entrar.');
  // Después de bajar del servidor, la persona ya puede estar en este teléfono.
  anotarCuenta(s.cuenta, await cuentaAppDe(s.cuenta));
  const acc = await enterAs(sesionActual()!.cuentaApp!);
  return { tipo: 'adentro', destino: acc.role === 'direccion' ? '/direccion' : `/${acc.line}` };
}

/** Entra con correo y contraseña. */
export async function entrarConCorreo(correo: string, clave: string): Promise<Entrada> {
  await entrar(correo, clave);
  return despuesDeEntrar();
}

/** La primera vez, si este teléfono y el servidor tenían datos distintos: lo que eligió la persona. */
export async function decidirConexion(eleccion: 'servidor' | 'equipo'): Promise<Entrada> {
  await resolver(eleccion);
  return terminar();
}

/** Si ya había entrado en este teléfono: sigue a su pantalla. */
export async function seguir(): Promise<Entrada> {
  const s = sesionActual();
  if (!s?.cuenta) throw new Error('Entra con tu correo y tu contraseña.');
  if (s.cuenta.rol === 'fabrica') return { tipo: 'adentro', destino: '/fabrica' };
  if (!conectado()) return despuesDeEntrar();
  void sincronizar();
  return terminar();
}

/** Cierra la sesión: antes intenta subir lo pendiente. */
export async function cerrarSesion(): Promise<void> {
  await sincronizar().catch(() => undefined);
  await salir();
  await leave();
}

// ---------- Invitaciones (las abre quien todavía no tiene cuenta) ----------

export interface InvitacionServidor {
  estado: 'vigente' | 'vencida' | 'usada' | 'anulada' | 'no_existe';
  nombre?: string;
  rol?: 'admin' | 'direccion' | 'seller' | 'fabrica';
  correo?: string;
  vence_en?: string;
  /** `nueva`: crea su contraseña; `tabaco`: ya tenía cuenta del programa (pone una nueva); `otra`: ya tenía cuenta en el servidor (entra con la suya). */
  cuenta?: 'nueva' | 'tabaco' | 'otra';
}

export function verInvitacion(token: string): Promise<InvitacionServidor> {
  return rpc<InvitacionServidor>('tabaco_invitacion_ver', { p_token: token }, { anonimo: true });
}

export const CLAVE_FILTRADA = 'Esa contraseña ya salió en filtraciones de otras páginas: es de las primeras que se prueban para entrar. Elige otra.';

/** Acepta la invitación poniendo una contraseña, y entra. Una contraseña filtrada ni llega al servidor. */
export async function aceptarInvitacion(token: string, clave: string): Promise<Entrada> {
  if ((await claveFiltrada(clave)) === true) throw new Error(CLAVE_FILTRADA);
  const r = await rpc<{ correo: string }>('tabaco_invitacion_aceptar', { p_token: token, p_clave: clave }, { anonimo: true });
  await entrar(r.correo, clave);
  return despuesDeEntrar();
}

/** Quien ya tenía cuenta en el servidor: entra con su contraseña y la invitación se le enlaza. */
export async function enlazarInvitacion(token: string, correo: string, clave: string): Promise<Entrada> {
  await entrar(correo, clave);
  try {
    await rpc('tabaco_invitacion_enlazar', { p_token: token });
  } catch (e) {
    await salir();
    throw e;
  }
  return despuesDeEntrar();
}
