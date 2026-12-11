// Punto 11 de docs/SEGURIDAD.md: cada página de la tienda sale con una política de contenido (CSP) que solo
// deja correr los scripts que la propia página firmó con un número de un solo uso (nonce), nunca un script
// metido en un dato ni uno en línea sin ese número.
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { middleware } from '@/middleware';

const pedir = (path: string) => middleware(new NextRequest(`http://localhost${path}`, { headers: { cookie: 'tnc_age=yes; tnc_lang=es' } }));

function directivas(csp: string | null): Map<string, string[]> {
  expect(csp).toBeTruthy();
  return new Map(csp!.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k!, v]));
}

describe('política de contenido de la tienda', () => {
  for (const path of ['/es', '/es/catalogo', '/es/catalogo/CIG-053', '/en/catalogo']) {
    it(`${path}: scripts solo con su nonce, nada en línea ni eval`, () => {
      const res = pedir(path);
      if (res.status >= 300 && res.status < 400) return; // una redirección no lleva página
      const d = directivas(res.headers.get('content-security-policy'));
      const script = d.get('script-src')!;
      // Exactamente: lo propio y lo firmado con el nonce. Ni 'unsafe-inline', ni eval, ni 'strict-dynamic'
      // (con él correría un script armado con createElement sin el nonce).
      expect(script).toHaveLength(2);
      expect(script[0]).toBe("'self'");
      expect(script[1]).toMatch(/^'nonce-[A-Za-z0-9+/=]{16,}'$/);
      expect(d.get('object-src')).toEqual(["'none'"]);
      expect(d.get('base-uri')).toEqual(["'self'"]);
      expect(d.get('frame-ancestors')).toEqual(["'self'"]);
      expect(d.get('form-action')).toEqual(["'self'"]);
      // Next lee el nonce de la cabecera de la petición para firmar sus propios scripts.
      const nonce = script.find((x) => x.startsWith("'nonce-"))!.slice(7, -1);
      expect(res.headers.get('x-middleware-request-x-nonce')).toBe(nonce);
      expect(res.headers.get('x-middleware-request-content-security-policy')).toBe(res.headers.get('content-security-policy'));
    });
  }

  it('cada página lleva un nonce distinto', () => {
    const a = pedir('/es').headers.get('content-security-policy');
    const b = pedir('/es').headers.get('content-security-policy');
    expect(a).not.toBe(b);
  });
});
