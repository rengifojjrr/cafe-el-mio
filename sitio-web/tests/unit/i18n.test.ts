// Cobertura de idiomas: todo texto t("…") del sitio tiene su versión en inglés, y las páginas ES no
// dejan textos del diseño en inglés sin corregir.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN } from '@/i18n/en';
import account from '@/i18n/account';
import brands from '@/i18n/brands';
import cart from '@/i18n/cart';
import catalog from '@/i18n/catalog';
import checkout from '@/i18n/checkout';
import common from '@/i18n/common';
import company from '@/i18n/company';
import gate from '@/i18n/gate';
import home from '@/i18n/home';
import legal from '@/i18n/legal';
import product from '@/i18n/product';
import wholesale from '@/i18n/wholesale';

const AREAS = { common, gate, home, catalog, product, brands, wholesale, company, cart, checkout, account, legal };

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return p.includes(`${join('src', 'views', 'raw')}`) ? [] : files(p);
    return /\.(tsx?|mts)$/.test(f) ? [p] : [];
  });
}

function keys(): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of [...files('src/app'), ...files('src/views'), ...files('src/components')]) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) out.set(JSON.parse(`"${m[1]}"`), f);
    for (const m of s.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) out.set(m[1]!.replace(/\\'/g, "'"), f);
  }
  return out;
}

describe('traducciones', () => {
  it('cada texto tiene inglés', () => {
    const missing = [...keys()].filter(([k]) => /\p{L}/u.test(k) && EN[k] === undefined).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('ninguna área pisa la traducción de otra con un valor distinto', () => {
    const seen = new Map<string, { area: string; value: string }>();
    const clashes: string[] = [];
    for (const [area, dict] of Object.entries(AREAS)) {
      for (const lang of ['en', 'es'] as const) {
        for (const [k, v] of Object.entries(dict[lang])) {
          const id = `${lang}:${k}`;
          const prev = seen.get(id);
          if (prev && prev.value !== v) clashes.push(`${id} → ${prev.area}: «${prev.value}» / ${area}: «${v}»`);
          else if (!prev) seen.set(id, { area, value: v });
        }
      }
    }
    expect(clashes).toEqual([]);
  });

  it('no dice que el tabaco viene solo de Estelí y Jalapa (pedido de Miguel, 14/12: son muchos más lugares)', () => {
    const textos = [
      ...[...keys()].map(([k, f]) => `${f}: ${k}`),
      ...Object.entries(AREAS).flatMap(([area, d]) => [...Object.entries(d.es), ...Object.entries(d.en)].map(([k, v]) => `${area}: ${k} → ${v}`)),
    ];
    expect(textos.filter((t) => /jalapa/i.test(t))).toEqual([]);
    expect(EN['Cada puro es torcido a mano en Nicaragua con tabacos seleccionados de distintos orígenes, garantizando tiro uniforme, combustión pareja y abastecimiento constante para su negocio.']).toMatch(/several origins/);
  });
});
