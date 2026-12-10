// Ronda 8 · Lo que el servidor ya sabe hacer. Una migración nueva se aplica solo cuando el dueño lo
// dice; mientras tanto la app no ofrece lo que el servidor todavía rechazaría (por ejemplo, que un
// vendedor anote el pago de sus ventas: lo trae la migración tabaco_9).
import { useEffect, useState } from 'react';
import { alCambiarSesion, rpc, sesionActual } from './cliente';
import { conectado } from './sincronizar';

export interface Capacidades {
  /** Un vendedor anota el pago de sus ventas (migración tabaco_9). */
  pagosDeVendedor: boolean;
  /** Enlaces de solo lectura con el mapa de los recorridos (migración tabaco_10). */
  mapaCompartido: boolean;
  /** Enlace para que la fábrica llene la lista de empaque (migración tabaco_11). */
  envioFabrica: boolean;
  /** La fábrica entra con su cuenta (migración tabaco_12). */
  cuentaFabrica: boolean;
}

const NINGUNA: Capacidades = { pagosDeVendedor: false, mapaCompartido: false, envioFabrica: false, cuentaFabrica: false };

let cache: Promise<Capacidades> | null = null;
// Otra cuenta, otra respuesta.
alCambiarSesion(() => {
  cache = null;
});

/** Lo que dice el servidor (una vez por sesión). Si la función no existe todavía, nada. */
export function capacidades(): Promise<Capacidades> {
  if (!conectado() || !sesionActual()) return Promise.resolve(NINGUNA);
  cache ??= rpc<Partial<Capacidades> | null>('tabaco_capacidades')
    .then((c) => ({ ...NINGUNA, ...(c ?? {}) }))
    .catch(() => {
      // Sin la función (o sin señal): se vuelve a preguntar la próxima vez.
      cache = null;
      return NINGUNA;
    });
  return cache;
}

/**
 * ¿Un vendedor puede anotar pagos desde este teléfono? Sin servidor (todo en el teléfono), sí; con
 * servidor, solo si el servidor ya lo acepta. `null` mientras se pregunta.
 */
export function usePagosDeVendedor(activo: boolean): boolean | null {
  const [ok, setOk] = useState<boolean | null>(activo ? null : false);
  useEffect(() => {
    if (!activo) {
      setOk(false);
      return;
    }
    if (!conectado()) {
      setOk(true);
      return;
    }
    let vivo = true;
    void capacidades().then((c) => {
      if (vivo) setOk(c.pagosDeVendedor);
    });
    return () => {
      vivo = false;
    };
  }, [activo]);
  return ok;
}

/** ¿El servidor ya hace enlaces del mapa para compartir? Sin servidor, no (el enlace vive allá). */
export function useMapaCompartido(activo: boolean): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!activo || !conectado()) {
      setOk(false);
      return;
    }
    let vivo = true;
    void capacidades().then((c) => {
      if (vivo) setOk(c.mapaCompartido);
    });
    return () => {
      vivo = false;
    };
  }, [activo]);
  return ok;
}

/** ¿El servidor ya hace el enlace de la fábrica? Sin servidor, no (la lista la escribe la fábrica allá). */
export function useEnvioFabrica(activo: boolean): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!activo || !conectado()) {
      setOk(false);
      return;
    }
    let vivo = true;
    void capacidades().then((c) => {
      if (vivo) setOk(c.envioFabrica);
    });
    return () => {
      vivo = false;
    };
  }, [activo]);
  return ok;
}

/** ¿El servidor ya acepta cuentas de la fábrica? Sin servidor, no. */
export function useCuentaFabrica(activo: boolean): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!activo || !conectado()) {
      setOk(false);
      return;
    }
    let vivo = true;
    void capacidades().then((c) => {
      if (vivo) setOk(c.cuentaFabrica);
    });
    return () => {
      vivo = false;
    };
  }, [activo]);
  return ok;
}
