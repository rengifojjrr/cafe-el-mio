// Compara capturas de la app con las de referencia del export (design-reference/screenshots).
// Mismo navegador, escala 1, mismo ancho y página entera. pixelmatch sobre el área común; guarda la
// imagen de diferencias y un informe JSON (porcentaje distinto, alto de cada una).
//
//   node scripts/visual-compare.mjs <base-url> final [vista...]
//   Las páginas reales en el estado de la referencia (ver ESTADOS). Resultado en visual-report/final/ (informe.json, capturas y diferencias).
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const [base = 'http://localhost:3000', modo = 'final', ...solo] = process.argv.slice(2);
const DIRS = {
  gate: '01._acceso_21', home: '02._inicio_es', catalog: '03._cat_logo_y_b_squeda', product: '04._ficha_cig_067_dual_edition',
  brands: '05._marcas_y_colecciones', wholesale: '06._para_mayoristas_y_solicitud', company: '07._empresa_y_contacto', cart: '08._compra_y_cesta',
};
const ANCHOS = { desktop: [1440, 1024, 768], mobile: [390, 320] };
const out = `visual-report/${modo}`;
mkdirSync(out, { recursive: true });

function ruta(vista) {
  const [k] = vista.split('-');
  return { gate: '/es/acceso', home: '/es', catalog: '/es/catalogo', product: '/es/catalogo/CIG-067', brands: '/es/marcas', wholesale: '/es/mayoristas', company: '/es/empresa', cart: '/es/cesta' }[k];
}

const browser = await chromium.launch();
const informe = [];
for (const [k, dir] of Object.entries(DIRS)) {
  for (const kind of ['desktop', 'mobile']) {
    const vista = `${k}-${kind}`;
    if (solo.length && !solo.includes(vista) && !solo.includes(k)) continue;
    for (const ancho of ANCHOS[kind]) {
      const refFile = `design-reference/screenshots/${dir}_${kind === 'mobile' ? 'm_vil' : 'escritorio'}@${ancho}.png`;
      if (!existsSync(refFile)) continue;
      const ctx = await browser.newContext({ viewport: { width: ancho, height: kind === 'mobile' ? 844 : 900 }, deviceScaleFactor: 1 });
      // Estado de la referencia en la app final: edad confirmada y, en la cesta, 2 × CIG-053 + 1 × CIG-067.
      if (modo === 'final') await ctx.addCookies([{ name: 'tnc_age', value: 'yes', url: base }]);
      const page = await ctx.newPage();
      if (modo === 'final' && k === 'cart') {
        await page.request.post(`${base}/api/cart`, { data: { action: 'set', sku: 'CIG-053', qty: 2 } });
        await page.request.post(`${base}/api/cart`, { data: { action: 'set', sku: 'CIG-067', qty: 1 } });
      }
      await page.goto(base + ruta(vista), { waitUntil: 'networkidle' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
      });
      await page.waitForTimeout(500);
      const file = `${out}/${vista}@${ancho}.png`;
      await page.screenshot({ path: file, fullPage: true });
      await ctx.close();
      const a = PNG.sync.read(readFileSync(refFile));
      const b = PNG.sync.read(readFileSync(file));
      const w = Math.min(a.width, b.width);
      const h = Math.min(a.height, b.height);
      const crop = (img) => {
        const o = new PNG({ width: w, height: h });
        PNG.bitblt(img, o, 0, 0, w, h, 0, 0);
        return o;
      };
      const ca = crop(a), cb = crop(b);
      const diff = new PNG({ width: w, height: h });
      const n = pixelmatch(ca.data, cb.data, diff.data, w, h, { threshold: 0.1 });
      writeFileSync(`${out}/${vista}@${ancho}.diff.png`, PNG.sync.write(diff));
      const r = { vista, ancho, distintos: +(100 * n / (w * h)).toFixed(2), altoRef: a.height, altoApp: b.height };
      informe.push(r);
      console.log(JSON.stringify(r));
    }
  }
}
await browser.close();
writeFileSync(`${out}/informe.json`, JSON.stringify(informe, null, 1));
