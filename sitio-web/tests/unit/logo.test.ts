// El logo de TNC (paquete de Miguel, 14/12/2026) en lugar del sello viejo: cabeceras, menú, aviso 21+,
// pestaña, pantalla de inicio y vista previa al compartir.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}
const fuentes = archivos('src').map((f) => ({ f, s: readFileSync(f, 'utf8') }));

describe('logo de TNC', () => {
  it('ya no queda el sello viejo', () => {
    expect(existsSync('public/img/brand/sello.webp')).toBe(false);
    expect(fuentes.filter(({ s }) => s.includes('sello.webp')).map(({ f }) => f)).toEqual([]);
  });

  it('cada imagen de marca que se pide existe', () => {
    const rutas = new Set(fuentes.flatMap(({ s }) => [...s.matchAll(/\/img\/brand\/[\w.-]+/g)].map((m) => m[0])));
    expect(rutas.size).toBeGreaterThan(5);
    for (const r of rutas) expect(existsSync(`public${r}`), r).toBe(true);
  });

  it('las cabeceras, el menú y el aviso 21+ usan el emblema con su nombre como texto alternativo', () => {
    const usos = fuentes.flatMap(({ f, s }) => [...s.matchAll(/<img[^>]*tnc-emblema[^>]*>/g)].map((m) => ({ f, tag: m[0] })));
    expect(new Set(usos.map((u) => u.f.replace(/^src\/views\//, '')))).toEqual(
      new Set(['catalog/Desktop.tsx', 'gate/Desktop.tsx', 'gate/Mobile.tsx', 'home/Desktop.tsx', 'home/Mobile.tsx']),
    );
    for (const u of usos) expect(u.tag, u.f).toContain('alt={t("Tobacco National Company")}');
  });

  it('pestaña, inicio del teléfono y vista previa al compartir llevan el logo', () => {
    const layout = readFileSync('src/app/[lang]/layout.tsx', 'utf8');
    expect(layout).toContain("'/favicon.ico'");
    expect(layout).toContain("apple: { url: '/img/brand/tnc-apple-icon.png'");
    expect(layout).toContain("url: '/img/brand/tnc-compartir.jpg', width: 1200, height: 630");
    expect(layout).toContain('metadataBase: new URL(config.siteUrl)');
    expect(existsSync('public/favicon.ico')).toBe(true);
  });
});
