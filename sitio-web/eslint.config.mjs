// ESLint (flat config) con las reglas de Next.js. `npm run lint`.
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: ['node_modules/**', '.next*/**', 'design-reference/**', 'test-results/**', 'playwright-report/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  // Las vistas conservan el marcado <img> del diseño (recortes object-cover/contain exactos); las imágenes
  // ya son locales y livianas (webp), sin optimizador de imágenes.
  { rules: { '@next/next/no-img-element': 'off' } },
];

export default config;
