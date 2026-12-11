// Punto 12 de docs/SEGURIDAD.md: al depósito solo sube lo que de verdad es WebP, JPEG, PNG o PDF, mirando
// los bytes del archivo y no su nombre ni el tipo que dice traer. Un .php, .html o .svg renombrado a .jpg
// no sale del teléfono, y lo que sube va con su tipo real.
import { afterEach, describe, expect, it } from 'vitest';
import { esPdf, tipoReal } from '../../src/lib/archivos';
import { ErrorServidor, subirArchivo, usarFetch } from '../../src/servidor/cliente';
import { SERVIDOR } from '../../src/servidor/config';

const bytes = (...partes: (number[] | string)[]) =>
  new Uint8Array(partes.flatMap((p) => (typeof p === 'string' ? [...new TextEncoder().encode(p)] : p)));
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0, 0, 0, 13], 'IHDR');
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0, 0, 16], 'JFIF');
const WEBP = bytes('RIFF', [36, 0, 0, 0], 'WEBPVP8 ');
const PDF = bytes('%PDF-1.7\n%âãÏÓ\n');
const DISFRAZADOS = {
  'foto.php renombrada a .jpg': bytes('<?php system($_GET["c"]); ?>'),
  'pagina.html renombrada a .jpg': bytes('<!doctype html><script>alert(1)</script>'),
  'dibujo.svg renombrado a .jpg': bytes('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
  'HTML que empieza con espacios': bytes('   <html><body><img src=x onerror=alert(1)></body></html>'),
  'vacío': bytes(''),
  'RIFF que no es WebP (un WAV)': bytes('RIFF', [36, 0, 0, 0], 'WAVEfmt '),
};

describe('el tipo real de un archivo', () => {
  it('reconoce WebP, JPEG, PNG y PDF por sus bytes, aunque digan otra cosa', async () => {
    expect(await tipoReal(new Blob([PNG], { type: 'image/jpeg' }))).toBe('image/png');
    expect(await tipoReal(new Blob([JPEG], { type: 'text/html' }))).toBe('image/jpeg');
    expect(await tipoReal(new Blob([WEBP]))).toBe('image/webp');
    expect(await tipoReal(new Blob([PDF], { type: 'image/png' }))).toBe('application/pdf');
    expect(await esPdf(new Blob([PDF]))).toBe(true);
  });

  it.each(Object.entries(DISFRAZADOS))('%s: no es nada que se suba', async (_nombre, contenido) => {
    expect(await tipoReal(new Blob([contenido], { type: 'image/jpeg' }))).toBeNull();
    expect(await esPdf(new Blob([contenido], { type: 'application/pdf' }))).toBe(false);
  });
});

describe('subir al depósito', () => {
  const pedidos: { url: string; tipo: string | null }[] = [];
  const fetchFalso = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    pedidos.push({ url: String(url), tipo: h.get('content-type') });
    return new Response(JSON.stringify({ Key: 'ok' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  afterEach(() => {
    usarFetch(null);
    pedidos.length = 0;
  });

  it.each(Object.entries(DISFRAZADOS))('%s con tipo image/jpeg: no sale del teléfono (415)', async (_nombre, contenido) => {
    usarFetch(fetchFalso);
    const e = await subirArchivo('photos/t-pho_x', new Blob([contenido], { type: 'image/jpeg' })).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorServidor);
    expect((e as ErrorServidor).status).toBe(415);
    expect(pedidos.filter((p) => p.url.includes('/storage/'))).toEqual([]);
  });

  it('lo que sí es foto o PDF sube con su tipo real (no con el que dice traer)', async () => {
    usarFetch(fetchFalso);
    // Una sesión de prueba guardada en este «teléfono» (el depósito pide cuenta).
    const sesion = { servidor: SERVIDOR.url, access_token: 'token-de-prueba', refresh_token: 'r', expires_at: Date.now() / 1000 + 3600, usuario: { id: 'zz-u' } };
    const guardado = new Map([['tabaco-servidor-sesion', JSON.stringify(sesion)]]);
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
      removeItem: (k: string) => void guardado.delete(k),
    };
    await subirArchivo('photos/t-pho_png', new Blob([PNG], { type: 'image/jpeg' }));
    await subirArchivo('templates/t-tpl_1', new Blob([PDF]));
    expect(pedidos.filter((p) => p.url.includes('/storage/')).map((p) => p.tipo)).toEqual(['image/png', 'application/pdf']);
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });
});
