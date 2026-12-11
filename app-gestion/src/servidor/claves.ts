// ¿La contraseña nueva ya salió en alguna filtración conocida? Se pregunta a Pwned Passwords
// (haveibeenpwned.com) sin mandar la contraseña: viajan solo los 5 primeros caracteres de su huella
// SHA-1, el servicio devuelve las huellas filtradas que empiezan igual y la comparación se hace aquí.
//
// Por qué aquí y no en Supabase Auth: las contraseñas del programa no pasan por Supabase Auth (las
// guarda `tabaco_invitacion_aceptar`), así que su ajuste de «contraseñas filtradas» no las cubriría
// aunque el plan del proyecto lo tuviera (en el gratis no está).
//
// Si no hay red o el servicio no contesta, se deja pasar (`null`): la regla de los 8 caracteres la
// pone el servidor igual, y quien se salte esta revisión a propósito solo debilita su propia cuenta.
import { fetchAfuera } from './cliente';

export const PWNED_PASSWORDS = 'https://api.pwnedpasswords.com';

async function huellaSha1(texto: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

async function consultar(clave: string): Promise<boolean | null> {
  const huella = await huellaSha1(clave);
  const r = await fetchAfuera(`${PWNED_PASSWORDS}/range/${huella.slice(0, 5)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) return null;
  const resto = huella.slice(5);
  for (const linea of (await r.text()).split('\n')) {
    const [sufijo, veces] = linea.trim().split(':');
    // Las líneas con 0 son relleno del servicio, no contraseñas filtradas.
    if (sufijo === resto) return Number(veces) > 0;
  }
  return false;
}

/** `true`: salió en filtraciones; `false`: no; `null`: no se pudo saber (sin red, servicio caído o lento). */
export async function claveFiltrada(clave: string, esperaMs = 4000): Promise<boolean | null> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tarde = new Promise<null>((listo) => {
    reloj = setTimeout(() => listo(null), esperaMs);
  });
  try {
    return await Promise.race([consultar(clave).catch(() => null), tarde]);
  } finally {
    clearTimeout(reloj);
  }
}
