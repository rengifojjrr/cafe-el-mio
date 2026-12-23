import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { PUBLICADO } from './src/asistente/conocimiento';
import { SERVIDOR } from './src/servidor/config';

// La app se publica en GitHub Pages bajo /cafe-el-mio/gestion/.
// El service worker vive en esa carpeta, así que su alcance nunca llega a la web de marca.
const BASE = '/cafe-el-mio/gestion/';

// Política de contenido (CSP) de la app compilada: solo corren los scripts de la propia app (nada en línea,
// nada de eval), y solo se habla con el servidor del programa y con OpenStreetMap. Si alguien lograra meter
// HTML con código en un dato, el navegador no lo ejecuta (docs/SEGURIDAD.md, punto 11). Los estilos en
// línea sí se permiten: Leaflet y React los usan para posiciones y tamaños, y no ejecutan código.
// GitHub Pages no deja poner cabeceras, por eso va como <meta> (y por eso no lleva frame-ancestors).
// Solo al compilar: el servidor de desarrollo de Vite usa scripts en línea.
const SERVIDOR_WSS = SERVIDOR.url.replace(/^https:/, 'wss:');
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self' data:",
  // blob: son archivos que arma la propia app (un CSV, un PDF) y a veces se leen con fetch.
  `connect-src 'self' blob: ${SERVIDOR.url} ${SERVIDOR_WSS} https://nominatim.openstreetmap.org https://api.pwnedpasswords.com`,
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function politicaDeContenido(): Plugin {
  return {
    name: 'politica-de-contenido',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
  };
}

// Lo que sabe el asistente, publicado junto a la app: la función del servidor lo lee de ahí. Así, al publicar una
// pantalla nueva con su explicación, el asistente ya la conoce sin tocar el servidor.
function guiaDelAsistente(): Plugin {
  return {
    name: 'guia-del-asistente',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'asistente.json', source: JSON.stringify(PUBLICADO) });
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [
    politicaDeContenido(),
    guiaDelAsistente(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      base: BASE,
      scope: BASE,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: BASE,
        name: 'Grupo Miami · Tabaco',
        short_name: 'Tabaco GM',
        description: 'Distribución de tabaco: consignación, venta en firme, cobros y contabilidad.',
        lang: 'es',
        dir: 'ltr',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'any',
        background_color: '#0B0D10',
        theme_color: '#0B0D10',
        categories: ['business', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La versión nueva entra apenas se descarga (y la página se recarga sola). Sin esto, con el
        // registro a mano (injectRegister: false) se quedaba «en espera» hasta cerrar todas las
        // pestañas de la app: quien la tenía abierta seguía en la versión vieja aunque recargara.
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,woff2,webp,png,svg}'],
        // El worker de pdf.js pesa más de 1 MB: no va en la precarga, se guarda la primera vez que se usa.
        globIgnores: ['**/pdf.worker*'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${BASE}index.html`,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/assets/pdf.worker'),
            handler: 'CacheFirst',
            options: { cacheName: 'pdf-worker', expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 60 } },
          },
          {
            // El mapa usa solo OpenStreetMap (CARTO empezó a pedir clave). 7 días, como pide su política de uso.
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\/.*/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'teselas-osm', expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 7 } },
          },
        ],
      },
    }),
  ],
  build: {
    outDir: '../gestion',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    sourcemap: false,
  },
  server: { port: 5173 },
  preview: { port: 4173 },
});
