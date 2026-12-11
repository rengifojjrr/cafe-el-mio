#!/usr/bin/env node
// Revisa que no haya llaves secretas en el repositorio (que es público, igual que todo lo que se
// compila para el navegador). Falla (sale con 1) si encuentra alguna y dice DÓNDE, nunca el valor.
//
//   node app-gestion/scripts/revisar-secretos.mjs              archivos del repo (incluye gestion/, la compilación)
//   node app-gestion/scripts/revisar-secretos.mjs --historial  además, todo lo que se agregó en cualquier commit
//
// Lo corren: la prueba `tests/unit/revisar-secretos.test.ts`, el gancho `.githooks/pre-commit` y el
// flujo `.github/workflows/seguridad.yml` en cada subida. Ver docs/SEGURIDAD.md (puntos 4 y 5).
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Patrones de llaves reales (no la palabra «token» suelta: en esta app hay tokens de diseño e invitaciones). */
export const PATRONES = [
  { nombre: 'Supabase: llave secreta (sb_secret_)', re: /sb_secret_[A-Za-z0-9_-]{10,}/g },
  { nombre: 'JWT (posible service_role)', re: /eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/g, jwt: true },
  { nombre: 'Stripe: llave secreta', re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}/g },
  { nombre: 'Stripe: secreto de webhook', re: /\bwhsec_[A-Za-z0-9]{10,}/g },
  { nombre: 'Square: token de acceso', re: /\bEAAA[A-Za-z0-9_-]{40,}/g, noEnBase64: true },
  { nombre: 'Google: llave de API', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { nombre: 'Anthropic: llave de API', re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { nombre: 'OpenAI: llave de API', re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{40,}/g },
  { nombre: 'GitHub: token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g },
  { nombre: 'Slack: token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { nombre: 'Llave privada', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { nombre: 'Dirección con clave (usuario:clave@)', re: /\b(?:postgres(?:ql)?|mysql|smtps?|redis|amqps?|mongodb(?:\+srv)?):\/\/[^/\s:@"'`<>]+:([^/\s@"'`<>]{6,})@/g, url: true },
];

/** Archivos que se pueden poner en el repo aunque empiecen por .env (son plantillas sin valores). */
const PLANTILLAS_ENV = /(^|\/)\.env\.(example|sample|plantilla)$/;
/** Archivos .env que el repo debe ignorar siempre (se prueba con `git check-ignore`). */
export const ENV_QUE_DEBEN_IGNORARSE = ['.env', '.env.local', '.env.production', 'app-gestion/.env', 'app-gestion/.env.local', 'sitio-web/.env', 'sitio-web/.env.production.local', 'sitio-web/.env.production'];

const MAX_BYTES = 8 * 1024 * 1024;

function git(raiz, args, opciones = {}) {
  return execFileSync('git', args, { cwd: raiz, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, ...opciones });
}

function rolDelJwt(payloadB64) {
  try {
    const json = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    return typeof json?.role === 'string' ? json.role : null;
  } catch {
    return null;
  }
}

/** Devuelve los hallazgos de un texto: [{ nombre, linea }]. Nunca guarda el valor encontrado. */
export function buscarEnTexto(texto) {
  const hallazgos = [];
  for (const p of PATRONES) {
    p.re.lastIndex = 0;
    for (const m of texto.matchAll(p.re)) {
      if (p.jwt) {
        // Un JWT con role anon es la llave pública vieja de Supabase: se permite. Cualquier otro rol, no.
        const rol = rolDelJwt(m[1]);
        if (rol === 'anon') continue;
      }
      if (p.noEnBase64) {
        // Los datos en base64 (imágenes, fuentes) traen «EAAA…» por casualidad: se ignora si va pegado a más base64.
        const antes = texto.slice(Math.max(0, m.index - 1), m.index);
        if (/[A-Za-z0-9+/]/.test(antes)) continue;
      }
      if (p.url) {
        // Ejemplos de documentación como smtp://usuario:clave@servidor no son una clave real.
        if (/^(clave|password|pass|contrase(ñ|n)a|secret|xxx+|\*+|<[^>]*>|\$\{?[A-Z_]+\}?)$/i.test(m[1])) continue;
      }
      const linea = texto.slice(0, m.index).split('\n').length;
      hallazgos.push({ nombre: p.nombre, linea });
    }
  }
  return hallazgos;
}

/** Archivos del repo: los que están en git y los nuevos que no están ignorados (lo que se subiría). */
function archivosDelRepo(raiz) {
  return git(raiz, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0')
    .filter(Boolean);
}

export function revisarArchivos(raiz) {
  const hallazgos = [];
  for (const archivo of archivosDelRepo(raiz)) {
    const ruta = join(raiz, archivo);
    let tam;
    try {
      tam = statSync(ruta).size;
    } catch {
      continue; // borrado en el árbol de trabajo
    }
    if (tam > MAX_BYTES) continue;
    if (/(^|\/)\.env(\.|$)/.test(archivo.split('/').pop() ?? '') && !PLANTILLAS_ENV.test(archivo)) {
      hallazgos.push({ archivo, nombre: 'Archivo .env dentro del repo', linea: 0 });
    }
    const buf = readFileSync(ruta);
    if (buf.includes(0)) continue; // binario
    for (const h of buscarEnTexto(buf.toString('utf8'))) hallazgos.push({ archivo, ...h });
  }
  return hallazgos;
}

/** Revisa cada línea agregada en cualquier commit de cualquier rama. */
export function revisarHistorial(raiz) {
  const hallazgos = [];
  const salida = git(raiz, ['log', '--all', '-p', '--no-color', '--no-ext-diff', '--format=@@commit %H', '--diff-filter=AM', '-U0']);
  let commit = '';
  let archivo = '';
  const vistos = new Set();
  for (const linea of salida.split('\n')) {
    if (linea.startsWith('@@commit ')) {
      commit = linea.slice(9, 16);
      continue;
    }
    if (linea.startsWith('+++ b/')) {
      archivo = linea.slice(6);
      if (/(^|\/)\.env(\.|$)/.test(archivo.split('/').pop() ?? '') && !PLANTILLAS_ENV.test(archivo)) {
        hallazgos.push({ archivo, commit, nombre: 'Archivo .env subido alguna vez', linea: 0 });
      }
      continue;
    }
    if (!linea.startsWith('+') || linea.startsWith('+++')) continue;
    for (const h of buscarEnTexto(linea.slice(1))) {
      const clave = `${commit}|${archivo}|${h.nombre}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      hallazgos.push({ archivo, commit, nombre: h.nombre, linea: 0 });
    }
  }
  return hallazgos;
}

/** ¿El .gitignore deja fuera los .env? Se prueba con git, no leyendo el texto del .gitignore. */
export function revisarIgnorados(raiz) {
  const hallazgos = [];
  for (const archivo of ENV_QUE_DEBEN_IGNORARSE) {
    try {
      git(raiz, ['check-ignore', '-q', '--no-index', archivo], { stdio: 'ignore' });
    } catch {
      hallazgos.push({ archivo, nombre: 'El .gitignore no ignora este archivo .env', linea: 0 });
    }
  }
  return hallazgos;
}

export function revisar(raiz, { historial = false } = {}) {
  return [...revisarIgnorados(raiz), ...revisarArchivos(raiz), ...(historial ? revisarHistorial(raiz) : [])];
}

function formato(h) {
  const donde = [h.commit && `commit ${h.commit}`, h.archivo, h.linea ? `línea ${h.linea}` : ''].filter(Boolean).join(' · ');
  return `  ✗ ${h.nombre} — ${donde}`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const historial = process.argv.includes('--historial');
  const raiz = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  const hallazgos = revisar(raiz, { historial });
  if (hallazgos.length) {
    console.error(`Secretos: ${hallazgos.length} problema(s). Una llave que ya se subió hay que ROTARLA en su panel (borrarla del repo no basta).`);
    for (const h of hallazgos) console.error(formato(h));
    process.exit(1);
  }
  console.log(`Secretos: nada encontrado${historial ? ' (archivos e historial completo)' : ' (archivos del repo)'}.`);
}
