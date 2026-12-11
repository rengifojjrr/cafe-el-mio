// Contraseñas filtradas: la contraseña nueva se compara con las de Pwned Passwords sin mandarla.
// Viajan solo los 5 primeros caracteres de su huella SHA-1 y la comparación se hace aquí. Sin red o
// si el servicio no contesta, se deja pasar (null): la regla de los 8 caracteres la pone el servidor.
import { afterEach, describe, expect, it } from 'vitest';
import { claveFiltrada, PWNED_PASSWORDS } from '../../src/servidor/claves';
import { usarFetch } from '../../src/servidor/cliente';

async function sha1(t: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Un Pwned Passwords de mentira: anota lo que se le pide y contesta con estas líneas. */
function servicio(lineas: (prefijo: string) => string[]) {
  const pedidos: { url: string; init?: RequestInit }[] = [];
  usarFetch(async (url, init) => {
    pedidos.push({ url, init });
    const prefijo = url.slice(`${PWNED_PASSWORDS}/range/`.length);
    return new Response(lineas(prefijo).join('\r\n'), { status: 200 });
  });
  return pedidos;
}

afterEach(() => usarFetch(null));

describe('contraseñas filtradas', () => {
  it('una contraseña filtrada se reconoce, y la contraseña no sale de aquí', async () => {
    const h = await sha1('password123');
    const pedidos = servicio((p) => (p === h.slice(0, 5) ? ['0018A45C4D1DEF81644B54AB7F969B88D65:3', `${h.slice(5)}:251682`] : []));
    expect(await claveFiltrada('password123')).toBe(true);
    expect(pedidos).toHaveLength(1);
    // Solo los 5 primeros caracteres de la huella, sin cuerpo, sin cookies y sin decir de qué página viene.
    expect(pedidos[0]!.url).toBe(`${PWNED_PASSWORDS}/range/${h.slice(0, 5)}`);
    expect(pedidos[0]!.init?.body).toBeUndefined();
    expect(pedidos[0]!.init?.credentials).toBe('omit');
    expect(pedidos[0]!.init?.referrerPolicy).toBe('no-referrer');
    expect(pedidos[0]!.url.split('/range/')[1]).toMatch(/^[0-9A-F]{5}$/);
  });

  it('una contraseña que no está en la lista pasa', async () => {
    servicio(() => ['0018A45C4D1DEF81644B54AB7F969B88D65:3', '00D4F6E8FA6EECAD2A3AA415EEC418D38EC:2']);
    expect(await claveFiltrada('una frase larga que nadie usó 7731')).toBe(false);
  });

  it('las líneas de relleno (con 0 veces) no cuentan como filtradas', async () => {
    const h = await sha1('rellenada-por-el-servicio');
    servicio(() => [`${h.slice(5)}:0`]);
    expect(await claveFiltrada('rellenada-por-el-servicio')).toBe(false);
  });

  it('sin red, con el servicio caído o tardando, deja pasar (no frena una invitación)', async () => {
    usarFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await claveFiltrada('password123')).toBeNull();

    usarFetch(async () => new Response('', { status: 503 }));
    expect(await claveFiltrada('password123')).toBeNull();

    // Un servicio que nunca contesta (y que ni siquiera hace caso a la señal de cancelar).
    usarFetch(() => new Promise<Response>(() => {}));
    expect(await claveFiltrada('password123', 20)).toBeNull();
  });
});
