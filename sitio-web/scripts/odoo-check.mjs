// npm run odoo:check → comprueba la conexión con Odoo sin escribir nada.
// Sin ODOO_API_KEY: versión del servidor y que la API JSON-2 existe (debe responder 401 sin clave).
// Con ODOO_URL + ODOO_API_KEY (+ ODOO_DB): lee las 64 referencias por su código (SKU) y compara precios
// con la semilla verificada. Solo lectura.
import { readFileSync } from 'node:fs';

const url = (process.env.ODOO_URL || '').replace(/\/$/, '');
if (!url) {
  console.error('Falta ODOO_URL (p. ej. https://www.tobacconationalcompany.com).');
  process.exit(1);
}
const v = await fetch(`${url}/web/version`).then((r) => r.json()).catch((e) => ({ error: String(e) }));
console.log('Versión de Odoo:', v.version ?? v);
const probe = await fetch(`${url}/json/2/product.product/search_read`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
console.log(`API JSON-2 sin clave → ${probe.status} ${probe.status === 401 ? '(existe y exige clave: correcto)' : ''}`);
if (!process.env.ODOO_API_KEY) {
  console.log('Sin ODOO_API_KEY: no se leen datos. Configúrala para validar productos y precios.');
  process.exit(0);
}
const seed = JSON.parse(readFileSync('db/seed-products.json', 'utf8'));
const headers = { 'Content-Type': 'application/json', Authorization: `bearer ${process.env.ODOO_API_KEY}` };
if (process.env.ODOO_DB) headers['X-Odoo-Database'] = process.env.ODOO_DB;
const res = await fetch(`${url}/json/2/product.product/search_read`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ domain: [['default_code', 'in', seed.map((p) => p.sku)]], fields: ['id', 'default_code', 'lst_price', 'active', 'sale_ok'], context: { active_test: false } }),
});
const rows = await res.json();
if (!res.ok) {
  console.error(`Odoo respondió ${res.status}:`, rows);
  process.exit(1);
}
const by = new Map(rows.map((r) => [r.default_code, r]));
let diffs = 0;
for (const p of seed) {
  const o = by.get(p.sku);
  if (!o) {
    console.log(`  ${p.sku}: no está en Odoo con ese código`);
    diffs++;
  } else if (Math.round(o.lst_price * 100) !== p.priceCents || !o.active || !o.sale_ok) {
    console.log(`  ${p.sku}: Odoo US$${o.lst_price} (activo ${o.active}, vendible ${o.sale_ok}) · semilla US$${p.priceCents / 100}`);
    diffs++;
  }
}
console.log(`${rows.length} referencias leídas de Odoo; ${diffs} diferencias con la semilla.`);
