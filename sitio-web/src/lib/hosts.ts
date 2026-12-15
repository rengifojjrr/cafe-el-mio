// Dominios de la casa que todavía no tienen web propia: llevan a la tienda (la dirección principal).
// hfcigars.com abre la página de su marca hasta que Hernandez Family Cigars tenga su web; cualquier otra
// ruta pasa igual a la tienda. Así no hay dos copias de la tienda en buscadores ni dos cestas por dominio.
// (tabacaleradelavega.com ya lo manda Vercel a www con un 308; tobacconationalcompany.com sin www, también.)
import { href } from './paths';
import type { Lang } from './i18n';

export const MAIN_ORIGIN = 'https://www.tobacconationalcompany.com';

/** Portada de cada dominio de marca → la ficha de la marca en la tienda. */
const BRAND_HOSTS: Record<string, string> = {
  'hfcigars.com': 'hernandez-family-cigars',
  'www.hfcigars.com': 'hernandez-family-cigars',
};

/** Adónde mandar una visita a un dominio de marca (null: es la tienda y se sirve aquí). */
export function hostRedirect(host: string | null, pathname: string, search: string, lang: Lang): string | null {
  const h = (host ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  const brand = BRAND_HOSTS[h];
  if (!brand) return null;
  if (pathname === '/' || pathname === '') return `${MAIN_ORIGIN}${href(lang, 'brand', brand)}`;
  return `${MAIN_ORIGIN}${pathname}${search}`;
}
