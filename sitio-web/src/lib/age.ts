// Acceso 21+. Las páginas para ver (inicio, catálogo, fichas, marcas, empresa, mayoristas) ya no redirigen: se sirven
// con el aviso 21+ ENCIMA (src/components/AgeOverlay.tsx), así el contenido está en la página y Google lo indexa,
// pero nadie lo usa sin responder. Las de compra (cesta, compra, pedido, cuenta, pago de prueba) siguen llevando al
// acceso, y la API de la cesta y de la compra lo vuelve a exigir en el servidor (403 sin la galleta).
export const AGE_COOKIE = 'tnc_age';
/** Cabeceras que pone el middleware en la petición para el layout (las que traiga el cliente se borran antes). */
export const AGE_GATE_HEADER = 'x-tnc-age-gate';
export const PATH_HEADER = 'x-tnc-path';

/** Páginas que se ven sin confirmar la edad: el propio acceso y las políticas. */
export const UNGATED = new Set(['access', 'privacy', 'terms', 'cookies']);
/** Rutas de compra: sin la confirmación, al acceso (carpetas internas). */
export const AGE_REDIRECT = new Set(['cart', 'checkout', 'order', 'account', 'sandbox-pay']);

export type AgeGate = 'redirect' | 'overlay' | 'denied' | null;

/** Qué hacer con una página según su carpeta interna (null = inicio u otra ruta) y la respuesta guardada. */
export function ageGate(internal: string | null, age: string | undefined): AgeGate {
  if (age === 'yes') return null;
  if (internal && UNGATED.has(internal)) return null;
  if (internal && AGE_REDIRECT.has(internal)) return 'redirect';
  return age === 'no' ? 'denied' : 'overlay';
}
