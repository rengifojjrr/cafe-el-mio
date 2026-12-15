// Fotos (pedido de Miguel, 14/12/2026): fuera las del diseño que mostraban cajas de otras marcas («La Aurora
// 1887», «Habana Reserve», «Artisan Cigars»…), en su lugar las fotos reales de la marca; las placas de 88 y 90
// puntos no se publican hasta que Miguel diga de dónde salen.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeT } from '@/lib/i18n';
import type { Product } from '@/lib/products';
import seed from '../../db/seed-products.json';
import fuentes from '../../data/odoo-snapshot/photo-source.json';
import { brandPhotos } from '@/views/brands/data';

const productos = seed as unknown as Product[];
const porSku = new Map(productos.map((p) => [p.sku, p]));

function archivos(dir: string, re: RegExp): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p, re) : re.test(f) ? [p] : [];
  });
}

/** Ancho y alto de un WebP (VP8, VP8L o VP8X) leyendo su cabecera. */
function medidas(ruta: string): [number, number] {
  const b = readFileSync(ruta);
  const tipo = b.toString('ascii', 12, 16);
  if (tipo === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (tipo === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (tipo === 'VP8L') {
    const n = b.readUInt32LE(21);
    return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)];
  }
  throw new Error(`${ruta}: no es WebP (${tipo})`);
}

describe('fotos de la tienda', () => {
  it('cada imagen que pide el sitio existe en public/', () => {
    const textos = [...archivos('src', /\.tsx?$/), 'db/seed-products.json'].map((f) => readFileSync(f, 'utf8')).join('\n');
    const rutas = new Set([...textos.matchAll(/\/img\/[\w./-]+\.(?:webp|png|jpg)/g)].map((m) => m[0]));
    expect(rutas.size).toBeGreaterThan(40);
    expect([...rutas].filter((r) => !existsSync(`public${r}`))).toEqual([]);
  });

  it('ya no están las fotos del diseño con cajas de otras marcas', () => {
    const viejas = ['products/CIG-067.webp', 'products/CIG-068.webp', 'products/CIG-069.webp', 'products/CIG-072.webp', 'products/CIG0-070.webp', 'stitch/cajas-portada.webp', 'stitch/oficio-artesanal.webp'];
    expect(viejas.filter((f) => existsSync(`public/img/${f}`))).toEqual([]);
  });

  it('los puros premium usan las fotos de la marca, enteras y con texto alternativo que las describe', () => {
    for (const sku of ['CIG-067', 'CIG-068', 'CIG-069', 'CIG-072']) {
      const p = porSku.get(sku)!;
      expect(p.imageSource, sku).toBe('marca');
      expect((fuentes as Record<string, string>)[sku], sku).toBe('marca');
      expect(p.image, sku).toMatch(new RegExp(`^/img/products/${sku}-[a-z0-9-]+\\.webp$`));
      expect(p.imageAlt?.es, sku).toBeTruthy();
      expect(p.imageAlt?.en, sku).toBeTruthy();
      expect(p.imageAlt!.es, sku).not.toBe(p.imageAlt!.en);
    }
    // La caja negra: la etiqueta no dice «Maduro», así que el texto no lo afirma.
    expect(porSku.get('CIG-069')!.imageAlt!.es).not.toMatch(/maduro/i);
    // No hay foto sola del empaque HF de 5: tarjeta tipográfica hasta que Miguel mande una.
    const hf5 = porSku.get('CIG0-070')!;
    expect([hf5.image, hf5.imageSource, (fuentes as Record<string, string>)['CIG0-070']]).toEqual([null, 'tipografico', 'sin-foto']);
    // El mazo del diseño (sin marca) se queda.
    expect(porSku.get('CIG-053')!.image).toBe('/img/stitch/mazo.webp');
  });

  it('las fichas de Hernandez y Moreno tienen su galería con textos en los dos idiomas', () => {
    const es = makeT('es');
    const en = makeT('en');
    expect(brandPhotos('hernandez', es).map((f) => f.src)).toEqual([1, 2, 3, 4].map((i) => `/img/marcas/hernandez-puro-en-mano-${i}.webp`));
    expect(brandPhotos('moreno', es)).toHaveLength(5);
    for (const key of ['hernandez', 'moreno']) {
      const [fes, fen] = [brandPhotos(key, es), brandPhotos(key, en)];
      fes.forEach((f, i) => {
        expect(existsSync(`public${f.src}`), f.src).toBe(true);
        expect(f.alt).not.toBe(fen[i]!.alt); // traducido
      });
    }
    expect(brandPhotos('dual-edition', es)).toEqual([]);
  });

  it('las fotos nuevas son WebP de 1600 px o menos', () => {
    const nuevas = [...archivos('public/img/marcas', /\.webp$/), ...archivos('public/img/fotos', /\.webp$/), ...productos.filter((p) => p.imageSource === 'marca').map((p) => `public${p.image}`)];
    expect(nuevas.length).toBe(15);
    for (const f of nuevas) {
      const [w, h] = medidas(f);
      expect(Math.max(w, h), f).toBeLessThanOrEqual(1600);
      expect(Math.min(w, h), f).toBeGreaterThan(400);
    }
  });

  it('no se publican las placas de 88 y 90 puntos', () => {
    expect(archivos('public', /./).filter((f) => /placa|puntos|cigar.?journal|88|90/i.test(f.replace(/CIG0?-\d+/g, '')))).toEqual([]);
    const src = archivos('src', /\.tsx?$/).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(src).not.toMatch(/cigar journal|88 puntos|90 puntos|88 points|90 points/i);
  });
});
