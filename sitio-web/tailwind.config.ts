import type { Config } from 'tailwindcss';
import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';
// La configuración del export (radios, espacios, fuentes y tamaños por token), sin cambios.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const exportConfig = require('./tailwind.theme.from-export.js');
// Los colores ya no son los del export: son los del logo de TNC (tailwind.paleta-tnc.js).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const paleta = require('./tailwind.paleta-tnc.js');

const config: Config = {
  darkMode: exportConfig.darkMode,
  content: ['./src/**/*.{ts,tsx}'],
  theme: { ...exportConfig.theme, extend: { ...exportConfig.theme.extend, colors: paleta.colores } },
  // Los mismos plugins que cargaba el CDN del export (?plugins=forms,container-queries), y las variables de la paleta.
  plugins: [forms, containerQueries, paleta.plugin],
};
export default config;
