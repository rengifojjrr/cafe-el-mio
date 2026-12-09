// El mapa compartido (migración tabaco_10). Administración crea un enlace de solo lectura para una
// persona y elige el mercado; quien lo abre ve los locales por visitar sin entrar al programa.
import { revisarEnlaceMapa, type EstadoEnlaceMapa, type MapaDelServidor } from '../domain/mapa-compartido';
import { PUBLIC_URL } from '../lib/assets';
import { rpc } from '../servidor/cliente';

export interface EnlaceMapa {
  id: string;
  nombre: string;
  mercado: string;
  creado_en: string;
  vence_en: string;
  anulado_en: string | null;
  vistas: number;
  visto_en: string | null;
  estado: Exclude<EstadoEnlaceMapa, 'no_existe'>;
}

export function linkDeMapa(token: string): string {
  return `${PUBLIC_URL}#/mapa/${token}`;
}

/** Quien abre el link: sin sesión. */
export function verMapaCompartido(token: string): Promise<MapaDelServidor> {
  return rpc<MapaDelServidor>('tabaco_mapa_ver', { p_token: token }, { anonimo: true });
}

export async function listarEnlacesMapa(): Promise<EnlaceMapa[]> {
  return (await rpc<EnlaceMapa[] | null>('tabaco_mapa_enlaces')) ?? [];
}

/** Crea el enlace. El código va en el link y no se vuelve a ver: hay que mandarlo ahora. */
export async function crearEnlaceMapa(input: { nombre: string; mercado: string; dias: number }): Promise<{ link: string; venceEn: string }> {
  const error = revisarEnlaceMapa(input);
  if (error) throw new Error(error);
  const r = await rpc<{ token: string; vence_en: string }>('tabaco_mapa_crear', { p_nombre: input.nombre.trim(), p_mercado: input.mercado, p_dias: input.dias });
  return { link: linkDeMapa(r.token), venceEn: r.vence_en };
}

export async function anularEnlaceMapa(id: string): Promise<void> {
  await rpc('tabaco_mapa_anular', { p_id: id });
}
