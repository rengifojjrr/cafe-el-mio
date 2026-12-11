// Puntos 4 y 5 de docs/SEGURIDAD.md: ninguna llave secreta en el repo (público) ni en su historial,
// y los .env siempre ignorados. Las llaves falsas de estas pruebas se arman en tiempo de ejecución
// para que este archivo no dispare el propio escáner.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error — módulo .mjs sin tipos
import { buscarEnTexto, revisar } from '../../scripts/revisar-secretos.mjs';

type Hallazgo = { archivo?: string; commit?: string; nombre: string; linea: number };

const RAIZ = resolve(__dirname, '../../..');
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: 'supabase', ref: 'zzprueba', role })}.${'x'.repeat(43)}`;
const FALSAS = {
  stripe: ['sk', 'live', 'Z'.repeat(24)].join('_'),
  supabase: ['sb', 'secret', 'Q'.repeat(32)].join('_'),
  anthropic: ['sk', 'ant', 'api03', 'W'.repeat(40)].join('-'),
  google: 'AI' + 'za' + 'B'.repeat(35),
  github: 'gh' + 'p_' + 'C'.repeat(36),
};
const LLAVE_PRIVADA = ['-----BEGIN RSA', 'PRIVATE KEY-----'].join(' ');
const URL_CON_CLAVE = 'postgres' + '://admin:' + 'zzUnaClaveDePrueba' + '@db.example.com/postgres';

const temporales: string[] = [];
function repoDePrueba(archivos: Record<string, string>, gitignore = '.env*\n!.env.example\n'): string {
  const dir = mkdtempSync(join(tmpdir(), 'zz-secretos-'));
  temporales.push(dir);
  const g = (...a: string[]) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });
  g('init', '-q');
  g('config', 'user.email', 'prueba@example.com');
  g('config', 'user.name', 'Prueba');
  writeFileSync(join(dir, '.gitignore'), gitignore);
  for (const [ruta, texto] of Object.entries(archivos)) {
    mkdirSync(join(dir, ruta, '..'), { recursive: true });
    writeFileSync(join(dir, ruta), texto);
  }
  g('add', '-A');
  g('commit', '-qm', 'inicio');
  return dir;
}
afterEach(() => {
  for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('escáner de secretos', () => {
  it('el repo real no tiene secretos y su .gitignore deja fuera los .env', () => {
    const hallazgos: Hallazgo[] = revisar(RAIZ);
    expect(hallazgos.map((h) => `${h.nombre} · ${h.archivo}`)).toEqual([]);
  });

  it('el historial completo del repo real está limpio', () => {
    const hallazgos: Hallazgo[] = revisar(RAIZ, { historial: true });
    expect(hallazgos.map((h) => `${h.nombre} · ${h.archivo} · ${h.commit ?? ''}`)).toEqual([]);
  });

  it('encuentra cada tipo de llave y dice archivo y línea, sin copiar el valor', () => {
    const dir = repoDePrueba({
      'src/a.ts': `const x = 1;\nconst k = '${FALSAS.stripe}';\n`,
      'gestion/assets/app.js': `var s="${FALSAS.supabase}";var r="${jwt('service_role')}";`,
      'docs/notas.md': `${FALSAS.anthropic}\n${FALSAS.google}\n${FALSAS.github}\n${LLAVE_PRIVADA}\n`,
      'sitio-web/config.ts': `const url = '${URL_CON_CLAVE}';`,
    });
    const hallazgos: Hallazgo[] = revisar(dir);
    const resumen = hallazgos.map((h) => `${h.archivo}:${h.linea} ${h.nombre}`);
    expect(resumen).toContain('src/a.ts:2 Stripe: llave secreta');
    expect(resumen).toContain('gestion/assets/app.js:1 Supabase: llave secreta (sb_secret_)');
    expect(resumen).toContain('gestion/assets/app.js:1 JWT (posible service_role)');
    expect(resumen).toContain('docs/notas.md:1 Anthropic: llave de API');
    expect(resumen).toContain('docs/notas.md:2 Google: llave de API');
    expect(resumen).toContain('docs/notas.md:3 GitHub: token');
    expect(resumen).toContain('docs/notas.md:4 Llave privada');
    expect(resumen).toContain('sitio-web/config.ts:1 Dirección con clave (usuario:clave@)');
    const texto = JSON.stringify(hallazgos);
    for (const v of Object.values(FALSAS)) expect(texto).not.toContain(v);
  });

  it('deja pasar la llave pública de Supabase, el JWT anon, base64 de imágenes y ejemplos de documentación', () => {
    const publica = ['sb', 'publishable', 'P'.repeat(30)].join('_');
    expect(buscarEnTexto(`llave: '${publica}'`)).toEqual([]);
    expect(buscarEnTexto(`apikey="${jwt('anon')}"`)).toEqual([]);
    expect(buscarEnTexto(`data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAA${'A'.repeat(60)}`)).toEqual([]);
    expect(buscarEnTexto('# smtp://usuario:clave@servidor:587')).toEqual([]);
    expect(buscarEnTexto('design token: --color-token-primary; invitación token')).toEqual([]);
  });

  it('un .gitignore sin .env* falla, y un .env dentro del repo también', () => {
    const dir = repoDePrueba({ 'sitio-web/.env.example': 'SITE_URL=\n' }, 'node_modules/\n');
    const sinIgnorar: Hallazgo[] = revisar(dir);
    expect(sinIgnorar.some((h) => h.nombre === 'El .gitignore no ignora este archivo .env' && h.archivo === '.env')).toBe(true);
    expect(sinIgnorar.some((h) => h.archivo === 'sitio-web/.env.example')).toBe(false);

    const conEnv = repoDePrueba({ 'app-gestion/.env.production': 'X=1\n' }, 'node_modules/\n');
    expect(revisar(conEnv).some((h: Hallazgo) => h.nombre === 'Archivo .env dentro del repo' && h.archivo === 'app-gestion/.env.production')).toBe(true);
  });

  it('una llave borrada en un commit posterior sigue apareciendo en el historial (hay que rotarla)', () => {
    const dir = repoDePrueba({ 'config.js': `k='${FALSAS.stripe}'\n` });
    writeFileSync(join(dir, 'config.js'), "k=process.env.K\n");
    execFileSync('git', ['commit', '-qam', 'quita la llave'], { cwd: dir, stdio: 'ignore' });
    expect(revisar(dir)).toEqual([]);
    const enHistorial: Hallazgo[] = revisar(dir, { historial: true });
    expect(enHistorial).toHaveLength(1);
    expect(enHistorial[0]).toMatchObject({ archivo: 'config.js', nombre: 'Stripe: llave secreta' });
    expect(enHistorial[0]?.commit).toMatch(/^[0-9a-f]{7}$/);
  });
});
