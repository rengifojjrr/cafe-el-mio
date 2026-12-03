// Utilidades de las rutas de API: JSON, mismo origen (CSRF), cookie de la cesta.
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { CART_COOKIE, isCartId, newCartId } from './cart';
import { config } from './config';

export function json(body: unknown, status = 200, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

/** Rechaza envíos desde otro sitio (el navegador manda Origin en los POST). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // formularios nativos de algunos navegadores antiguos y llamadas del propio servidor
  try {
    const o = new URL(origin);
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    return o.host === host;
  } catch {
    return false;
  }
}

export async function readJson(req: Request, max = 32_000): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.length > max) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const cookieBase = { path: '/', sameSite: 'lax' as const, httpOnly: true, secure: config.isProd };

/** El id de la cesta de este navegador (o null si aún no tiene). */
export async function currentCartId(): Promise<string | null> {
  const v = (await cookies()).get(CART_COOKIE)?.value;
  return isCartId(v) ? v : null;
}

/** El id de la cesta, creando la cookie si hace falta (sesión del navegador: 30 días). */
export async function ensureCartId(): Promise<string> {
  const jar = await cookies();
  const v = jar.get(CART_COOKIE)?.value;
  if (isCartId(v)) return v;
  const id = newCartId();
  jar.set(CART_COOKIE, id, { ...cookieBase, maxAge: 60 * 60 * 24 * 30 });
  return id;
}

export function isLangParam(v: unknown): v is 'es' | 'en' {
  return v === 'es' || v === 'en';
}

export function idempotencyKey(v: unknown): string | null {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{16,80}$/.test(v) ? v : null;
}
