// npm run outbox:retry → reintenta los avisos pendientes (correo / Odoo CRM) llamando al sitio en marcha.
// Usa SITE_URL (por defecto http://localhost:3000) y ADMIN_TOKEN si está configurado (obligatorio en producción).
// Para un cron: */10 * * * * cd /ruta/al/sitio && npm run outbox:retry
const base = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
const headers = process.env.ADMIN_TOKEN ? { Authorization: `Bearer ${process.env.ADMIN_TOKEN}` } : {};
const res = await fetch(`${base}/api/outbox/retry`, { method: 'POST', headers });
const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`No se pudo reintentar (${res.status}):`, body);
  process.exit(1);
}
console.log(`Intentados: ${body.attempted} · enviados: ${body.sent} · aún pendientes: ${body.pending}`);
console.log('Cola:', body.summary);
