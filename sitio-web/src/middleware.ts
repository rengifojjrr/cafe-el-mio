// Antes de cada página:
// 1) Direcciones de la tienda anterior en Odoo (/es/shop, fichas /es/shop/<slug>-<id>, /es/inventary,
//    /es/premium-brands, /es/contactus…) → su destino nuevo, con el mapa ID → SKU guardado de aquella tienda.
//    No llama a Odoo: así los enlaces viejos (Google, favoritos, mensajes) siguen funcionando sin él.
// 2) Segmentos por idioma: /es/catalogo se sirve desde la carpeta interna /es/catalog; el segmento del
//    otro idioma redirige al canónico (/es/catalog → /es/catalogo, /en/catalogo → /en/catalog).
// 3) Acceso 21+ (src/lib/age.ts): sin la confirmación de esta sesión, las rutas de compra llevan a /<lang>/acceso
//    con la ruta pedida para volver a ella; las demás se sirven con el aviso encima (Google ve el contenido).
// 0) Dominios de marca sin web propia (src/lib/hosts.ts) → la tienda.
// 4) Política de contenido (CSP) con un nonce nuevo por página: solo corren los scripts que Next firma con
//    él; un script metido en un dato (XSS) no corre. Ver docs/SEGURIDAD.md, punto 11.
import { type NextRequest, NextResponse } from 'next/server';
import productMap from '../data/odoo-snapshot/product-map.json';
import { SEGMENTS, href, internalSegment } from './lib/paths';
import type { Lang } from './lib/i18n';
import { AGE_COOKIE, AGE_GATE_HEADER, PATH_HEADER, ageGate } from './lib/age';
import { hostRedirect } from './lib/hosts';

export { AGE_COOKIE };
const ODOO_ID_TO_SKU = new Map((productMap as { sku: string; odooId: number }[]).map((p) => [p.odooId, p.sku]));
const ODOO_CATEGORY: Record<string, string> = { 'bundles-2': 'mazos', 'cigarros-premium-1': 'premium' };

/**
 * La política de cada página. Estilos en línea sí (los usan React y Next para tamaños y posiciones, y no
 * ejecutan código); scripts solo con el nonce. En desarrollo Next necesita eval para recargar en caliente.
 * Si un día se cobra en línea (Stripe, Square), su dominio se agrega aquí (script-src, frame-src y connect-src).
 */
export function contentSecurityPolicy(nonce: string, dev = process.env.NODE_ENV === 'development'): string {
  return [
    "default-src 'self'",
    // Sin 'strict-dynamic' (lo que sugiere la guía de Next): con él, un script que arme otro con
    // createElement lo hace correr aunque no lleve el nonce. Next carga sus trozos desde 'self'.
    `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? ' ws:' : ''}`,
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

function preferredLang(req: NextRequest): Lang {
  const c = req.cookies.get('tnc_lang')?.value;
  if (c === 'es' || c === 'en') return c;
  return /^en\b/i.test(req.headers.get('accept-language') ?? '') ? 'en' : 'es';
}

function redirect(req: NextRequest, to: string, status = 308): NextResponse {
  return NextResponse.redirect(new URL(to, req.url), status);
}

/** Rutas de la tienda anterior (Odoo) → destino nuevo (null si no es una ruta antigua). */
export function legacyTarget(path: string, search: URLSearchParams, fallbackLang: Lang): string | null {
  const m = /^\/(?:(es|en)(?:_[A-Z]{2})?\/)?(.*)$/.exec(path);
  if (!m) return null;
  const lang = (m[1] as Lang | undefined) ?? fallbackLang;
  const rest = m[2]!.replace(/\/$/, '');
  if (rest === 'shop' || rest === 'inventary' || /^shop\/page\/\d+$/.test(rest)) {
    const q = search.get('search');
    return href(lang, 'catalog', undefined, { q: q ?? undefined });
  }
  let x = /^shop\/category\/([\w-]+)(?:\/page\/\d+)?$/.exec(rest);
  if (x) return href(lang, 'catalog', undefined, { cat: ODOO_CATEGORY[x[1]!] });
  if (rest === 'shop/cart' || rest === 'shop/checkout' || rest === 'shop/payment') return href(lang, 'cart');
  x = /^shop\/(?:product\/)?[\w-]*?-?(\d+)$/.exec(rest);
  if (x) {
    const sku = ODOO_ID_TO_SKU.get(Number(x[1]));
    return sku ? href(lang, 'product', sku) : href(lang, 'catalog');
  }
  if (rest === 'premium-brands') return href(lang, 'brands');
  if (rest === 'contactus' || rest === 'contactus-thank-you') return `${href(lang, 'company')}#contacto`;
  if (rest === 'aboutus') return href(lang, 'company');
  if (rest === 'my' || rest.startsWith('my/') || rest === 'web/login') return href(lang, 'account');
  if (rest === 'privacy' && !m[1]) return href(lang, 'privacy');
  return null;
}

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  // Dominios de marca sin web propia (hfcigars.com) → la tienda; 307 porque es provisional.
  const other = hostRedirect(req.headers.get('host'), pathname, req.nextUrl.search, preferredLang(req));
  if (other) return NextResponse.redirect(other, 307);

  // Raíz → idioma del visitante.
  if (pathname === '/') return redirect(req, `/${preferredLang(req)}`, 307);

  const legacy = legacyTarget(pathname, searchParams, preferredLang(req));
  if (legacy) return redirect(req, legacy);

  const parts = pathname.split('/');
  const lang = parts[1];
  if (lang !== 'es' && lang !== 'en') {
    // Cualquier otra ruta sin idioma → la misma en el idioma del visitante (si no existe, su 404).
    return redirect(req, `/${preferredLang(req)}${pathname}${req.nextUrl.search}`, 307);
  }

  // Segmento público → carpeta interna.
  const seg = parts[2];
  let internal: string | null = null;
  if (seg) {
    internal = internalSegment(seg);
    if (internal && SEGMENTS[internal]![lang] !== seg) {
      parts[2] = SEGMENTS[internal]![lang];
      return redirect(req, `${parts.join('/')}${req.nextUrl.search}`);
    }
    // Las carpetas internas no se publican con su nombre si el idioma usa otro (evita duplicados).
  }

  // Acceso 21+.
  const age = req.cookies.get(AGE_COOKIE)?.value;
  const gate = ageGate(internal, age);
  if (gate === 'redirect') {
    const next = `${pathname}${req.nextUrl.search}`;
    const to = new URL(href(lang, 'access'), req.url);
    if (age === 'no') to.searchParams.set('denied', '1');
    else to.searchParams.set('next', next);
    const res = NextResponse.redirect(to, 307);
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }

  // Next toma el nonce de la cabecera de la petición y firma con él sus propios scripts.
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.delete(AGE_GATE_HEADER);
  headers.delete(PATH_HEADER);
  if (gate) {
    headers.set(AGE_GATE_HEADER, gate);
    headers.set(PATH_HEADER, `${pathname}${req.nextUrl.search}`);
  }
  headers.set('Content-Security-Policy', csp);
  const res =
    internal && seg !== internal
      ? NextResponse.rewrite(new URL(`${['', lang, internal, ...parts.slice(3)].join('/')}${req.nextUrl.search}`, req.url), { request: { headers } })
      : NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', csp);
  if (req.cookies.get('tnc_lang')?.value !== lang) res.cookies.set('tnc_lang', lang, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 });
  return res;
}

export const config = {
  // Ni la API ni los archivos estáticos pasan por aquí.
  matcher: ['/((?!api/|_next/|img/|fonts/|favicon|icon|apple-icon|robots.txt|sitemap.xml|google[0-9a-f]+\\.html|.*\\.(?:png|jpg|jpeg|webp|svg|ico|woff2?|css|js|txt|xml)$).*)'],
};
