// Capturas de referencia del export de Stitch, renderizado tal cual (Tailwind CDN, Google Fonts e
// imágenes remotas de Stitch), ANTES de tocar nada. Escritorio a 1440, 1024 y 768 px; móvil a 390 y
// 320 px. Página entera, escala 1, mismo navegador que las capturas finales.
// Uso: node scripts/capture-reference.mjs  (necesita red; las capturas quedan en design-reference/screenshots)
import { chromium } from 'playwright';
import { mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve('design-reference/export/stitch_tobacco_national_company_web');
const out = resolve('design-reference/screenshots');
mkdirSync(out, { recursive: true });
const pages = readdirSync(root).filter((d) => /^\d\d\./.test(d));
const browser = await chromium.launch();
for (const dir of pages) {
  const mobile = dir.includes('m_vil');
  const widths = mobile ? [390, 320] : [1440, 1024, 768];
  for (const width of widths) {
    const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    // Las extensiones de Chrome que dejó el export no existen aquí: se cortan.
    await page.route(/^chrome-extension:/, (r) => r.abort());
    await page.goto('file://' + join(root, dir, 'code.html'), { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(out, `${dir}@${width}.png`), fullPage: true });
    await ctx.close();
    process.stdout.write(`${dir}@${width} `);
  }
}
await browser.close();
console.log('\nlisto');
