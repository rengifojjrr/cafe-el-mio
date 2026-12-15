'use client';
// Marcas y colecciones, móvil (diseño 05 móvil). Parte de design-reference/export/05._marcas_y_colecciones_m_vil/code.html
// con las referencias reales de cada marca. También dibuja la página de una marca (/marcas/<slug>) con el
// mismo encabezado, sección y tarjetas. Menú lateral del diseño (abrir, cerrar, Escape). Prefijo de id: m-.
import Link from 'next/link';
import { CartCount } from '@/components/shared';
import { useI18n } from '@/components/providers';
import { type Product, formatUSD, imageAltOf, imageFitOf, presentationOf } from '@/lib/products';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { cardTag, categoryLabel, trTerms } from '../product/parts';
import { type BrandSection, type BrandsMode, pad2, sectionId, shownProducts } from './data';
import { sectionTitle, skuCount } from './Desktop';
import { MobileDrawer, useDrawer } from './Drawer';
import { BrandGallery } from './Gallery';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased selection:bg-primary selection:text-on-primary";

const FOOT = "font-label-sm text-label-sm text-on-surface-variant hover:text-primary transition-colors duration-150";
const STRETCH = "after:absolute after:inset-0 focus:outline-2 focus:outline-primary focus:outline-offset-2";

export default function BrandsMobile({ sections, mode }: { sections: BrandSection[]; mode: BrandsMode }) {
  const { lang, t } = useI18n();
  const drawer = useDrawer();
  const current = mode.kind === 'detail' ? sections.find((s) => s.brand.slug === mode.slug) : undefined;
  const visible = current ? [current] : sections;
  const productHref = (p: Product) => href(lang, 'product', p.sku);

  // Tarjeta con foto (las dos primeras de la marca en 4:3, el resto en 3:2, como el diseño).
  const photoCard = (p: Product, i: number) => (
<article className="relative bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden" data-sku={p.sku} key={p.sku}>
{" "}
<div className={`w-full ${i < 2 ? 'aspect-[4/3]' : 'aspect-[3/2]'} bg-surface-container border-b border-outline-variant`}>
{" "}
{p.image ? (
<img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p)}`} src={p.image} />
) : (
<div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
{" "}
<span className="font-headline-lg text-headline-lg text-primary tracking-tight tabular-nums">
{p.typo.big}
</span>
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase mt-1 tracking-widest">
{trTerms(p.typo.small, t)}
</span>
{" "}
</div>
)}
{" "}
</div>
{" "}
<div className="p-4">
{" "}
<div className="flex items-center justify-between gap-2">
{" "}
<span className="font-label-sm text-label-sm uppercase text-secondary">
{p.sku}
</span>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant px-2 py-0.5 border border-outline-variant rounded">
{p.wrapper ? `${t("Capa")} ${trTerms(p.wrapper, t)}` : cardTag(p, t)}
</span>
{" "}
</div>
{" "}
<h3 className="font-headline-sm text-headline-sm text-on-surface mt-1.5">
<Link className={STRETCH} href={productHref(p)}>{p.name}</Link>
</h3>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{presentationOf(p, lang)}
</p>
{" "}
</div>
{" "}
</article>
  );

  // Tarjeta tipográfica (referencia sin foto: CIG-071 «HF · 25», en Puros premium).
  const typoCard = (p: Product) => (
<article className="relative bg-surface border border-outline-variant rounded-lg p-4" data-sku={p.sku} data-typographic="true" key={p.sku}>
{" "}
<div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
{" "}
<span className="font-label-sm text-label-sm uppercase text-secondary">
{p.sku}
</span>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant">
{cardTag(p, t)}
</span>
{" "}
</div>
{" "}
<h3 className="font-headline-sm text-headline-sm text-on-surface mt-3">
<Link className={STRETCH} href={productHref(p)}>{p.typo.big}</Link>
</h3>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{" "}
{`${p.name} · ${presentationOf(p, lang)} · ${categoryLabel(p.category, t)}`}
{" "}
</p>
{" "}
</article>
  );

  const card = (p: Product, i: number) => (p.image ? photoCard(p, i) : typoCard(p));

  const sectionHead = (s: BrandSection, kicker: string, count: boolean) => (
<div className="flex items-baseline justify-between mb-4">
{" "}
<div>
{" "}
<p className="font-label-sm text-label-sm uppercase text-secondary">
{kicker}
</p>
{" "}
<h2 className="font-headline-md text-headline-md text-on-surface mt-0.5">
{mode.kind === 'index' ? <Link href={href(lang, 'brand', s.brand.slug)}>{sectionTitle(s, t)}</Link> : sectionTitle(s, t)}
</h2>
{" "}
</div>
{" "}
{count ? (
<Link className="font-label-sm text-label-sm text-on-surface-variant shrink-0" data-brand-cta={s.brand.slug} href={mode.kind === 'index' ? href(lang, 'brand', s.brand.slug) : href(lang, 'catalog', undefined, { brand: s.brand.key })}>
{skuCount(s.products.length, t)}
</Link>
) : null}
{" "}
</div>
  );

  const section = (s: BrandSection, last: boolean) => {
    const shown = shownProducts(s, mode);
    const cls = last ? 'pt-8' : 'pt-8 pb-10 border-b border-outline-variant';

    if (s.brand.kind === 'collection') {
      return (
<section className={cls} id={sectionId(s.brand, 'm')} key={s.brand.slug}>
{" "}
<div className="mb-4">
{" "}
<p className="font-label-sm text-label-sm uppercase text-secondary">
{t("Colaboración Especial")}
</p>
{" "}
<h2 className="font-headline-md text-headline-md text-on-surface mt-0.5">
{mode.kind === 'index' ? <Link href={href(lang, 'brand', s.brand.slug)}>{sectionTitle(s, t)}</Link> : sectionTitle(s, t)}
</h2>
{" "}
</div>
{" "}
<div className="flex flex-col gap-5">
{shown.map((p) => (
<article className="bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden" data-sku={p.sku} key={p.sku}>
{" "}
<div className="w-full aspect-[3/2] bg-surface-container border-b border-outline-variant">
{" "}
{p.image ? <img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p)}`} src={p.image} /> : null}
{" "}
</div>
{" "}
<div className="p-4">
{" "}
<div className="flex items-center justify-between gap-2">
{" "}
<span className="font-label-sm text-label-sm uppercase text-secondary">
{s.brand.name}
</span>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant px-2 py-0.5 border border-outline-variant rounded">
{cardTag(p, t)}
</span>
{" "}
</div>
{" "}
<h3 className="font-headline-sm text-headline-sm text-on-surface mt-1.5">
{p.pieces && p.vitola && p.measure ? t("Selección conjunta de {n} puros {vitola} {measure}", { n: p.pieces, vitola: trTerms(p.vitola, t), measure: p.measure }) : p.name}
</h3>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{" "}
{p.collection === 'dual-edition' ? t("Edición colaborativa que reúne ambas casas en formato Toro 6 × 52 para catas comerciales y hospitalidad.") : p.presentation[lang]}
{" "}
</p>
{" "}
<div className="mt-4 pt-3 border-t border-outline-variant flex items-center justify-between">
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant">
{p.vitola && p.measure ? `${t("Formato:")} ${trTerms(p.vitola, t)} ${p.measure}` : `${p.sku} · ${formatUSD(p.priceCents)}`}
</span>
{" "}
<Link className="font-label-lg text-label-lg text-primary underline underline-offset-4 hover:text-primary-container" href={productHref(p)}>
{t("Ver ficha")}
</Link>
{" "}
</div>
{" "}
</div>
{" "}
</article>
))}
</div>
{" "}
</section>
      );
    }

    return (
<section className={cls} id={sectionId(s.brand, 'm')} key={s.brand.slug}>
{" "}
{sectionHead(s, s.brand.key === 'moreno' ? t("Línea Tradicional") : t("Colección {n}", { n: pad2(s.index) }), true)}
{mode.kind === 'detail' ? <div className="-mt-4 mb-6"><BrandGallery brandKey={s.brand.key} t={t} /></div> : null}
{" "}
{shown.length === 1 ? card(shown[0]!, 2) : (
<div className="flex flex-col gap-5">
{" "}
{shown.map(card)}
{" "}
</div>
)}
{" "}
</section>
    );
  };

  return (
<div className={bodyClass}>
{" "}
{" "}
<header className="tema-marino sticky top-0 z-30 w-full bg-surface border-b border-outline-variant">
{" "}
<div className="flex justify-between items-center w-full max-w-[390px] mx-auto px-4 py-3.5">
{" "}
<div className="flex items-center gap-3">
{" "}
<button aria-controls="m-side-drawer" aria-expanded={drawer.open} aria-label={t("Abrir menú")} className="p-1 -ml-1 text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" id="m-menu-open-btn" ref={drawer.buttonRef} type="button" onClick={drawer.show}>
{" "}
<span className="material-symbols-outlined">
{"menu"}
</span>
{" "}
</button>
{" "}
<Link className="font-headline-sm text-headline-sm text-primary font-bold tracking-tight" href={href(lang, 'home')}>
{t("Tobacco National Company")}
</Link>
{" "}
</div>
{" "}
<div className="flex items-center gap-3">
{" "}
<Link aria-label={t("Buscar")} className="p-1 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
{" "}
<span className="material-symbols-outlined">
{"search"}
</span>
{" "}
</Link>
{" "}
<Link aria-label={t("Carrito")} className="relative p-1 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
{" "}
<span className="material-symbols-outlined">
{"shopping_cart"}
</span>
{" "}
<CartCount className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-primary-container text-on-primary font-label-sm text-[10px] flex items-center justify-center tabular-nums" empty={null} />
{" "}
</Link>
{" "}
</div>
{" "}
</div>
{" "}
</header>
{" "}
{" "}
<MobileDrawer active="brands" onClose={drawer.hide} open={drawer.open} />
{" "}
{" "}
<main className="w-full max-w-[390px] mx-auto px-4 pt-6 pb-12">
{" "}
{" "}
<section className="pb-6 border-b-2 border-secondary">
{" "}
<p className="font-label-sm text-label-sm uppercase text-secondary mb-2">
{current ? (
<>
<Link className="hover:text-primary transition-colors" href={href(lang, 'brands')}>{t("Marcas y colecciones")}</Link>
{` · ${t("Colección {n}", { n: pad2(current.index) })}`}
</>
) : t("Directorio Editorial B2B")}
</p>
{" "}
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">
{current ? sectionTitle(current, t) : t("Marcas y colecciones")}
</h1>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-2">
{" "}
{current
  ? current.products.length === 1
    ? t("1 referencia en catálogo, disponible para distribución mayorista, estancos especializados y programas de hospitalidad.")
    : t("{n} referencias en catálogo, disponibles para distribución mayorista, estancos especializados y programas de hospitalidad.", { n: current.products.length })
  : t("Selección oficial de casas productoras y colecciones disponibles para distribución mayorista y cuentas comerciales.")}
{" "}
</p>
{" "}
</section>
{" "}
{" "}
{visible.map((s, i) => section(s, i === visible.length - 1))}
{" "}
</main>
{" "}
{" "}
<footer className="tema-marino w-full bg-surface-container-low border-t border-outline-variant">
{" "}
<div className="w-full max-w-[390px] mx-auto px-4 py-10">
{" "}
<p className="font-headline-sm text-headline-sm text-primary">
{t("Tobacco National Company")}
</p>
{" "}
<div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
{" "}
<Link className={FOOT} href={href(lang, 'catalog')}>
{t("Catalog")}
</Link>
{" "}
<Link className="font-label-sm text-label-sm text-primary font-bold hover:text-primary transition-colors duration-150" href={href(lang, 'brands')}>
{t("Brands")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'wholesale')}>
{t("Wholesale")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'company')}>
{t("Company")}
</Link>
{" "}
<Link className={FOOT} href={contactHref(lang)}>
{t("Contact")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'privacy')}>
{t("Privacy Policy")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'terms')}>
{t("Terms of Service")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'cookies')}>
{t("Cookie Policy")}
</Link>
{" "}
<a className={FOOT} href={SITE.teamAppUrl} rel="nofollow">
{t("Acceso del equipo")}
</a>
{" "}
</div>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-6 pt-6 border-t border-outline-variant">
{" "}
{`© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • `}{t("Phone & Email Support")}
{" "}
</p>
{" "}
</div>
{" "}
</footer>
{" "}
{" "}
</div>
  );
}
