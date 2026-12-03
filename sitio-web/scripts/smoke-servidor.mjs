// Prueba de humo del sitio en modo servidor (SUPABASE_URL + llave pública): cesta → compra «por
// confirmar» → página del pedido → consulta referencia + correo → solicitud mayorista.
// Usa correos @example.com: el servidor los guarda como PRUEBA, no los pasa a la app y los borra al
// día siguiente. No cobra nada (no hay pasarela).
//
//   node scripts/smoke-servidor.mjs [http://localhost:3400]
const BASE = (process.argv[2] || process.env.SMOKE_URL || 'http://localhost:3400').replace(/\/$/, '');
const ORIGIN = new URL(BASE).origin;
const SKU = 'CIG-053';
const run = Math.random().toString(36).slice(2, 8);
const EMAIL = `prueba-${run}@example.com`;
const jar = new Map([['tnc_age', 'yes']]);
let failures = 0;

const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
function keep(res) {
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [kv] = c.split(';');
    const i = kv.indexOf('=');
    jar.set(kv.slice(0, i), kv.slice(i + 1));
  }
  return res;
}
async function call(path, { method = 'GET', body, form, cookies = true } = {}) {
  const headers = { Origin: ORIGIN };
  headers.Cookie = cookies ? cookieHeader() : 'tnc_age=yes';
  let payload;
  if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  } else if (form) {
    payload = new URLSearchParams(form);
  }
  return keep(await fetch(BASE + path, { method, headers, body: payload, redirect: 'manual' }));
}
function check(name, ok, detail = '') {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}
const key = () => `smoke-${run}-${Math.random().toString(36).slice(2, 14)}`;
const adult = { name: 'Prueba Humo', email: EMAIL, phone: '+1 305 555 0100', line1: '100 Test St', line2: '', city: 'Miami', state: 'FL', zip: '33101', ageConfirm: true };

const health = await (await call('/api/health')).json();
check('salud: modo servidor y servidor al alcance', health.backend === 'supabase' && health.ok === true, JSON.stringify(health.server));

let r = await call('/api/cart', { method: 'POST', body: { action: 'add', sku: SKU, qty: 2 } });
const cart = await r.json();
check('cesta: añadir 2 × ' + SKU, r.status === 200 && cart.lines?.[0]?.qty === 2 && jar.has('tnc_cart'), `${cart.units} u · ${cart.subtotalCents} ¢`);
r = await call('/api/cart', { method: 'POST', body: { action: 'add', sku: 'NO-EXISTE', qty: 1 } });
check('cesta: referencia inexistente → 404', r.status === 404);

const quote = await (await call('/api/checkout')).json();
check('compra: pedido «por confirmar» habilitado', quote.manual === true && quote.paymentAvailable === true && quote.testMode === false, `total ${quote.totalCents} ¢`);

r = await call('/api/checkout', { method: 'POST', body: { step: 'validate', lang: 'es', data: { ...adult, state: 'TX' } } });
check('compra: destino fuera de lo permitido', r.status === 422 && (await r.json()).code === 'destination');
r = await call('/api/checkout', { method: 'POST', body: { step: 'validate', lang: 'es', data: { ...adult, ageConfirm: false } } });
const noAge = await r.json();
check('compra: sin marcar «tengo 21+» → no pasa', r.status === 422 && noAge.code === 'validation' && noAge.errors?.ageConfirm === 'required');
r = await call('/api/checkout', { method: 'POST', body: { step: 'confirm', idempotencyKey: key(), lang: 'es', data: adult, expectedTotalCents: quote.totalCents + 100 } });
const changed = await r.json();
check('compra: total distinto al del servidor', r.status === 422 && changed.code === 'price_changed' && changed.totalCents === quote.totalCents);

const k = key();
r = await call('/api/checkout', { method: 'POST', body: { step: 'confirm', idempotencyKey: k, lang: 'es', data: adult, expectedTotalCents: quote.totalCents } });
const placed = await r.json();
const ref = placed.ref;
check('compra: pedido registrado', r.status === 200 && /^TEST-/.test(ref ?? '') && placed.existed === false, `${ref} → ${placed.redirectUrl}`);
check('compra: acceso guardado en este navegador', jar.has(`tnc_ord_${ref}`));
r = await call('/api/checkout', { method: 'POST', body: { step: 'confirm', idempotencyKey: k, lang: 'es', data: adult, expectedTotalCents: quote.totalCents } });
const again = await r.json();
check('compra: doble clic → el mismo pedido', again.ref === ref && again.existed === true);
const after = await (await call('/api/cart')).json();
check('compra: la cesta queda vacía', after.lines?.length === 0);

r = await call(placed.redirectUrl);
const html = await r.text();
check('pedido: se abre con la cookie', r.status === 200 && html.includes('data-status="manual-nuevo"') && html.includes(ref));
check('pedido: aviso de PRUEBA y sin botón de pago', html.includes('test-mode-banner') && !html.includes('order-pay'));
r = await call(placed.redirectUrl, { cookies: false });
check('pedido: sin acceso (solo la puerta de edad) → 404', r.status === 404, `HTTP ${r.status}`);

const ownCookie = jar.get(`tnc_ord_${ref}`);
jar.delete(`tnc_ord_${ref}`);
r = await call('/api/orders/lookup', { method: 'POST', form: { ref, email: 'otra@example.com', lang: 'es' } });
check('consulta: correo equivocado no abre', r.status === 303 && (r.headers.get('location') ?? '').includes('no-encontrado') && !jar.has(`tnc_ord_${ref}`));
r = await call('/api/orders/lookup', { method: 'POST', form: { ref: ref.toLowerCase(), email: EMAIL.toUpperCase(), lang: 'es' } });
check('consulta: referencia + correo abren el pedido', r.status === 303 && (r.headers.get('location') ?? '').includes(ref) && jar.has(`tnc_ord_${ref}`) && jar.get(`tnc_ord_${ref}`) !== ownCookie);
r = await call(placed.redirectUrl);
check('consulta: el nuevo acceso abre el pedido', r.status === 200);

r = await call('/api/orders/pay', { method: 'POST', form: { ref } });
check('pedido: «pagar» no cobra, vuelve al pedido', r.status === 303 && (r.headers.get('location') ?? '').includes(`/pedido/${ref}`));

const rk = key();
const wholesale = { company: 'Tienda Prueba', name: 'Prueba Humo', email: EMAIL, phone: '', businessType: 'Tienda', region: 'Miami, FL', interest: 'ambos', message: 'Prueba automática' };
r = await call('/api/requests', { method: 'POST', body: { kind: 'wholesale', idempotencyKey: rk, lang: 'es', data: wholesale } });
const req1 = await r.json();
check('solicitud mayorista registrada', r.status === 201 && /^TEST-|^SOL-/.test(req1.ref ?? ''), `${req1.ref} · ${req1.status}`);
r = await call('/api/requests', { method: 'POST', body: { kind: 'wholesale', idempotencyKey: rk, lang: 'es', data: wholesale } });
const req2 = await r.json();
check('solicitud: reintento → la misma', r.status === 200 && req2.ref === req1.ref && req2.created === false);
r = await call('/api/requests', { method: 'POST', body: { kind: 'product', idempotencyKey: key(), lang: 'en', data: { sku: 'CIG-999', company: 'T', email: EMAIL } } });
check('consulta de producto con SKU inexistente → 422', r.status === 422);

console.log(failures ? `\n${failures} comprobación(es) fallaron` : '\nTodo en orden');
process.exit(failures ? 1 : 0);
