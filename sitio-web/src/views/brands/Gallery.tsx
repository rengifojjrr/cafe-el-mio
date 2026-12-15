// Galería de fotos de la marca en su ficha (/marcas/<slug>), escritorio y celular. Hernandez: cuatro retratos
// del puro en la mano. Moreno: la lata negra de portada y las demás latas; como hay latas que no son
// referencias del catálogo, se aclara debajo que lo que se pide está en las tarjetas.
import type { T } from '@/lib/i18n';
import { brandPhotos } from './data';

export function BrandGallery({ brandKey, t }: { brandKey: string; t: T }) {
  const photos = brandPhotos(brandKey, t);
  if (!photos.length) return null;
  const portada = photos.length === 5;
  const cell = (i: number) =>
    portada ? (i === 0 ? 'col-span-2 md:row-span-2 aspect-[4/3] md:aspect-auto' : 'aspect-square') : 'aspect-[3/4]';
  return (
    <figure aria-label={t("Fotos de la marca")} className="pt-8" data-brand-gallery={brandKey}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {photos.map((f, i) => (
          <div className={`${cell(i)} overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest`} key={f.src}>
            <img
              alt={f.alt}
              className={`w-full h-full block ${f.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
              decoding="async"
              loading={i === 0 ? 'eager' : 'lazy'}
              src={f.src}
            />
          </div>
        ))}
      </div>
      {brandKey === 'moreno' ? (
        <figcaption className="mt-3 font-body-md text-body-md text-on-surface-variant">
          {t("Latas y empaques de la marca. Las referencias que se pueden pedir están abajo.")}
        </figcaption>
      ) : null}
    </figure>
  );
}
