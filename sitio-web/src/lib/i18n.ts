// Idiomas: las claves son el texto en español del diseño; EN las traduce (src/i18n/*.ts). Algunos
// textos que el diseño dejó en inglés dentro de páginas ES se corrigen con ES_FIX. Un texto sin
// traducción sale tal cual y la prueba de cobertura (tests/unit/i18n.test.ts) falla.
import { EN, ES_FIX } from '@/i18n/en';

export const LANGS = ['es', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export type T = (es: string, vars?: Record<string, string | number>) => string;

export function isLang(x: unknown): x is Lang {
  return x === 'es' || x === 'en';
}

export function makeT(lang: Lang): T {
  return (es, vars) => {
    let out = lang === 'en' ? (EN[es] ?? es) : (ES_FIX[es] ?? es);
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
    return out;
  };
}
