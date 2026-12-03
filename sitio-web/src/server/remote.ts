// El servidor del programa (Supabase): cestas, pedidos y solicitudes del sitio viven en su esquema
// `tabaco_web` y entran a la app de gestión como registros `webRequests` con un aviso a cada
// administrador. Se llama a sus funciones con la llave pública del proyecto (no hay llaves secretas):
// las reglas (precios, edad, destino, acceso a cada pedido) las pone el servidor. Ver
// app-gestion/supabase/migrations/tabaco_6_sitio_web.sql en el repositorio de la app.
import { config } from './config';

export class RemoteError extends Error {}

/** Llama a una función pública del servidor. Lanza RemoteError si no responde o responde con error. */
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { url, key } = config.supabase;
  let res: Response;
  try {
    res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(args),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    throw new RemoteError(`${fn}: ${(e as Error).message}`);
  }
  if (!res.ok) throw new RemoteError(`${fn}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

export interface ServerSettings {
  allowedStates: string[];
  minAge: number;
  shippingCents: number;
  /** El equipo puede cerrar los pedidos desde el servidor (la cesta se conserva y se ofrece la consulta). */
  ordersOpen: boolean;
  /** Precio vigente (centavos) de cada referencia activa: el mismo con el que el servidor calcula el pedido. */
  prices: Record<string, number>;
}

const g = globalThis as unknown as { __tncServerSettings?: { at: number; v: ServerSettings } };

/** Ajustes de la compra en el servidor (un minuto en memoria). null si nunca respondió. */
export async function serverSettings(): Promise<ServerSettings | null> {
  const c = g.__tncServerSettings;
  if (c && Date.now() - c.at < 60_000) return c.v;
  try {
    const v = await rpc<ServerSettings>('tabaco_web_ajustes', {});
    g.__tncServerSettings = { at: Date.now(), v };
    return v;
  } catch (e) {
    console.error('[servidor] ajustes:', (e as Error).message);
    return c?.v ?? null;
  }
}
