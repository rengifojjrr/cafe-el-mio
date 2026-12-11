// Qué es de verdad un archivo, por sus primeros bytes: no por su nombre ni por el tipo que dice traer.
// Un «foto.jpg» que por dentro es HTML, PHP o SVG no es una foto. Ver docs/SEGURIDAD.md, punto 12.

/** Lo único que acepta el depósito del programa (y lo único que la app sube). */
export type TipoDeArchivo = 'image/webp' | 'image/jpeg' | 'image/png' | 'application/pdf';

const empieza = (b: Uint8Array, firma: number[], desde = 0) => firma.every((x, i) => b[desde + i] === x);

/** El tipo real del archivo, o null si no es WebP, JPEG, PNG ni PDF. */
export async function tipoReal(blob: Blob): Promise<TipoDeArchivo | null> {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  if (empieza(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (empieza(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (empieza(b, [0x52, 0x49, 0x46, 0x46]) && empieza(b, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  if (empieza(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  return null;
}

/** ¿Es un PDF de verdad? (para los documentos que se eligen como PDF). */
export async function esPdf(blob: Blob): Promise<boolean> {
  return (await tipoReal(blob)) === 'application/pdf';
}
