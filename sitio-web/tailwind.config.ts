import type { Config } from 'tailwindcss';
import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';
// La configuración del export (colores, radios, espacios, fuentes y tamaños por token), sin cambios.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const exportConfig = require('./tailwind.theme.from-export.js');

const config: Config = {
  darkMode: exportConfig.darkMode,
  content: ['./src/**/*.{ts,tsx}'],
  theme: exportConfig.theme,
  // Los mismos plugins que cargaba el CDN del export (?plugins=forms,container-queries).
  plugins: [forms, containerQueries],
};
export default config;
