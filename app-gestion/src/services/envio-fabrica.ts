// La lista de empaque que llena la fábrica. Dos caminos: el enlace (migración tabaco_11), que Administración
// crea desde una importación, o la cuenta de la fábrica con correo y contraseña (migración tabaco_12), que ve
// las importaciones abiertas. Miami la carga en la importación (reconociendo cada producto, como con el Excel).
import { revisarFilaFabrica, limpiarFila, type FilaFabrica } from '../domain/envio-fabrica';
import { PUBLIC_URL } from '../lib/assets';
import { rpc } from '../servidor/cliente';

export type EstadoEnlaceEnvio = 'vigente' | 'vencido' | 'anulado';

export interface EnlaceEnvio {
  id: string;
  nombre: string;
  creado_en: string;
  vence_en: string;
  anulado_en: string | null;
  vistas: number;
  visto_en: string | null;
  estado: EstadoEnlaceEnvio;
}

export interface ResumenListaFabrica {
  filas: number;
  bultos: number;
  mazos: number;
  tabacos: number;
  guardada_en: string;
  lista_en: string | null;
  usada_en: string | null;
  fecha_envio: string | null;
  /** Quién la llenó: la cuenta de la fábrica o el nombre del enlace (migración tabaco_12). */
  por?: string | null;
}

export interface ListaFabrica {
  filas: FilaFabrica[];
  fecha_envio: string | null;
  nota: string | null;
  lista_en: string | null;
  guardada_en: string;
  usada_en?: string | null;
  por?: string | null;
}

/** Lo que ve la fábrica al abrir su enlace. */
export interface EnvioDelServidor {
  estado: EstadoEnlaceEnvio | 'no_existe';
  codigo?: string;
  para?: string;
  abierta?: boolean;
  vence_en?: string;
  lista?: ListaFabrica | null;
}

export function linkDeEnvio(token: string): string {
  return `${PUBLIC_URL}#/envio/${token}`;
}

// ---------- Administración ----------

export async function enlacesDeEnvio(llegada: string): Promise<{ enlaces: EnlaceEnvio[]; lista: ResumenListaFabrica | null }> {
  const r = await rpc<{ enlaces: EnlaceEnvio[] | null; lista: ResumenListaFabrica | null } | null>('tabaco_envio_enlaces', { p_llegada: llegada });
  return { enlaces: r?.enlaces ?? [], lista: r?.lista ?? null };
}

/** Crea el enlace. El código va en el link y no se vuelve a ver: hay que mandarlo ahora. */
export async function crearEnlaceEnvio(input: { llegada: string; nombre: string; dias: number }): Promise<{ link: string; venceEn: string }> {
  const nombre = input.nombre.trim();
  if (!nombre) throw new Error('Escribe para quién es el enlace.');
  if (nombre.length > 80) throw new Error('El nombre es muy largo (hasta 80 letras).');
  if (!Number.isInteger(input.dias) || input.dias < 1 || input.dias > 365) throw new Error('El enlace vale entre 1 y 365 días.');
  const r = await rpc<{ token: string; vence_en: string }>('tabaco_envio_crear', { p_llegada: input.llegada, p_nombre: nombre, p_dias: input.dias });
  return { link: linkDeEnvio(r.token), venceEn: r.vence_en };
}

export async function anularEnlaceEnvio(id: string): Promise<void> {
  await rpc('tabaco_envio_anular', { p_id: id });
}

export async function listaDeLaFabrica(llegada: string): Promise<ListaFabrica | null> {
  return (await rpc<ListaFabrica | null>('tabaco_envio_lista', { p_llegada: llegada })) ?? null;
}

/** Ya se cargó en la importación (la tarjeta deja de ofrecerla como nueva). */
export async function marcarListaUsada(llegada: string): Promise<void> {
  await rpc('tabaco_envio_usada', { p_llegada: llegada });
  window.dispatchEvent(new Event(LISTA_USADA));
}

/** Se avisa cuando una lista de la fábrica se carga (la tarjeta vuelve a preguntar). */
export const LISTA_USADA = 'tabaco-lista-fabrica-usada';

// ---------- La fábrica por su enlace (sin cuenta) ----------

export function verEnvio(token: string): Promise<EnvioDelServidor> {
  return rpc<EnvioDelServidor>('tabaco_envio_ver', { p_token: token }, { anonimo: true });
}

/** Lo que se guarda: revisado aquí antes de mandarlo (el servidor lo vuelve a revisar). */
export interface EnvioAGuardar {
  filas: FilaFabrica[];
  fechaEnvio?: string;
  nota?: string;
  lista: boolean;
}
export type EnvioGuardado = { bultos: number; mazos: number; tabacos: number; guardada_en: string; lista_en: string | null };

function argsDeGuardar(input: EnvioAGuardar) {
  const filas = input.filas.map(limpiarFila);
  for (const [i, f] of filas.entries()) {
    const e = revisarFilaFabrica(f, i + 1);
    if (e) throw new Error(e);
  }
  if (input.lista && filas.length === 0) throw new Error('Escribe al menos un bulto antes de avisar que está lista.');
  return { p_filas: filas, p_fecha_envio: input.fechaEnvio || null, p_nota: input.nota?.trim() || null, p_lista: input.lista };
}

export async function guardarEnvio(token: string, input: EnvioAGuardar): Promise<EnvioGuardado> {
  return rpc('tabaco_envio_guardar', { p_token: token, ...argsDeGuardar(input) }, { anonimo: true });
}

// ---------- La fábrica con su cuenta ----------

export type EstadoImportacion = 'produccion' | 'transito' | 'aduana';

/** Un envío que la fábrica puede llenar. */
export interface EnvioDeLaFabrica {
  llegada: string;
  codigo: string;
  estado: EstadoImportacion;
  eta: string | null;
  lista: { filas: number; bultos: number; mazos: number; tabacos: number; guardada_en: string; lista_en: string | null } | null;
}

/** Lo que ve la cuenta de la fábrica de un envío. */
export interface MiEnvio {
  estado: 'vigente' | 'no_existe';
  codigo?: string;
  abierta?: boolean;
  eta?: string | null;
  lista?: ListaFabrica | null;
}

export async function misEnvios(): Promise<EnvioDeLaFabrica[]> {
  return (await rpc<EnvioDeLaFabrica[] | null>('tabaco_fabrica_envios')) ?? [];
}

export function verMiEnvio(llegada: string): Promise<MiEnvio> {
  return rpc<MiEnvio>('tabaco_fabrica_ver', { p_llegada: llegada });
}

export async function guardarMiEnvio(llegada: string, input: EnvioAGuardar): Promise<EnvioGuardado> {
  return rpc('tabaco_fabrica_guardar', { p_llegada: llegada, ...argsDeGuardar(input) });
}
