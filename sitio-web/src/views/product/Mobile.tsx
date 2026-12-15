'use client';
// Ficha de producto, móvil (diseño 04 móvil, CIG-067), plantilla de las 64 referencias. Parte de
// design-reference/export/04._ficha_cig_067_dual_edition_m_vil/code.html. Los tres relacionados ficticios
// del diseño (imágenes generadas) se sustituyen por referencias reales con su ficha y su botón de cesta.
// El botón de menú abre el panel lateral del diseño 05 móvil; la consulta usa el diálogo del escritorio.
// Los id llevan el prefijo m-.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCart, useI18n } from '@/components/providers';
import { AddToCartButton, CartCount } from '@/components/shared';
import { type Product, formatUSD, imageAltOf, imageFitOf } from '@/lib/products';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { MobileDrawer, useDrawer } from '../brands/Drawer';
import { InquiryModal, useInquiry } from './InquiryModal';
import { brandLine, cartErrorText, categoryLabel, specRows, titleOf, trTerms, useQty } from './parts';

export const bodyClass = "bg-background text-on-background font-body-md text-body-md antialiased selection:bg-primary-container selection:text-on-primary";

const FOOT = "hover:text-primary transition-colors";

export default function ProductMobile({ p, related }: { p: Product; related: Product[] }) {
  const { lang, t } = useI18n();
  const { add, busy, error } = useCart();
  const q = useQty();
  const inquiry = useInquiry();
  const drawer = useDrawer();
  const [result, setResult] = useState<{ ok: boolean; qty: number; at: number } | null>(null);
  const [showAdded, setShowAdded] = useState(false);

  // El botón muestra «Añadido a la cesta» un momento (como el diseño) y vuelve a su texto.
  useEffect(() => {
    if (!showAdded) return;
    const h = setTimeout(() => setShowAdded(false), 1400);
    return () => clearTimeout(h);
  }, [showAdded, result]);

  const onAdd = async () => {
    const qty = q.qty;
    const ok = await add(p.sku, qty);
    setResult({ ok, qty, at: Date.now() });
    setShowAdded(ok);
  };

  return (
<div className={bodyClass}>
{" "}
{" "}
<div className="max-w-[390px] mx-auto min-h-screen flex flex-col bg-background">
{" "}
{" "}
<header className="tema-marino sticky top-0 z-30 bg-surface-container-low w-full">
{" "}
<div className="flex justify-between items-center px-4 py-3">
{" "}
<div className="flex items-center gap-3">
{" "}
<button aria-controls="m-side-drawer" aria-expanded={drawer.open} aria-label={t("Abrir menú")} className="p-1 text-on-surface hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" id="m-menu-open-btn" ref={drawer.buttonRef} type="button" onClick={drawer.show}>
{" "}
<span className="material-symbols-outlined text-[22px]">
{"menu"}
</span>
{" "}
</button>
{" "}
<Link className="font-headline-sm text-headline-sm text-primary font-bold tracking-tight leading-none" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</Link>
{" "}
</div>
{" "}
<div className="flex items-center gap-3">
{" "}
<Link aria-label={t("Buscar")} className="p-1 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
{" "}
<span className="material-symbols-outlined text-[20px]">
{"search"}
</span>
{" "}
</Link>
{" "}
<Link aria-label={t("Cesta")} className="relative p-1 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
{" "}
<span className="material-symbols-outlined text-[20px]">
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
<MobileDrawer active="catalog" onClose={drawer.hide} open={drawer.open} />
{" "}
<main className="flex-1 px-4 pt-4 pb-space-xl">
{" "}
{" "}
<nav aria-label={t("Breadcrumb")} className="mb-4">
{" "}
<ol className="flex items-center flex-wrap gap-1.5 font-label-sm text-label-sm text-on-surface-variant">
{" "}
<li>
<Link className="hover:text-primary transition-colors" href={href(lang, 'catalog')}>
{t("Catálogo")}
</Link>
</li>
{" "}
<li aria-hidden="true" className="text-outline">
{"/"}
</li>
{" "}
<li>
<Link className="hover:text-primary transition-colors" href={href(lang, 'catalog', undefined, { cat: p.category })}>
{categoryLabel(p.category, t)}
</Link>
</li>
{" "}
<li aria-hidden="true" className="text-outline">
{"/"}
</li>
{" "}
<li aria-current="page" className="text-primary font-semibold">
{p.sku}
</li>
{" "}
</ol>
{" "}
</nav>
{" "}
{" "}
<div className="w-full bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden mb-5">
{" "}
{p.image ? (
<img alt={imageAltOf(p, lang)} className={`w-full aspect-[3/2] ${imageFitOf(p)} block`} src={p.image} />
) : (
<div className="w-full aspect-[3/2] bg-surface-container flex flex-col items-center justify-center p-6 text-center" data-typographic="true">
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
{" "}
<section className="mb-5">
{" "}
<div className="flex items-center justify-between gap-2 mb-1.5">
{" "}
<span className="font-label-lg text-label-lg text-secondary tracking-wide">
{" "}
{brandLine(p, t)}
{" "}
</span>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant border border-outline-variant rounded px-2 py-0.5 bg-surface-container-low tabular-nums" data-testid="product-sku">
{" "}
{`SKU: ${p.sku}`}
{" "}
</span>
{" "}
</div>
{" "}
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-3">
{" "}
{titleOf(p, lang)}
{" "}
</h1>
{" "}
<div className="pb-4 border-b border-secondary">
{" "}
<p className="font-title-md text-title-md text-on-surface tabular-nums">
{" "}
{formatUSD(p.priceCents)}
{" "}
<span className="font-body-md text-body-md text-on-surface-variant font-normal">
{t("por presentación")}
</span>
{" "}
</p>
{" "}
</div>
{" "}
</section>
{" "}
{" "}
<section aria-label={t("Especificaciones del producto")} className="mb-6">
{" "}
<dl className="divide-y divide-outline-variant border-b border-outline-variant">
{specRows(p, lang, t).map((r) => (
<div className="py-3 flex justify-between items-baseline gap-4" key={r.label}>
{" "}
<dt className="font-label-sm text-label-sm text-on-surface-variant uppercase shrink-0">
{r.label}
</dt>
{" "}
<dd className={`font-body-md text-body-md text-on-surface text-right font-medium${r.num ? ' tabular-nums' : ''}`}>
{r.value}
</dd>
{" "}
</div>
))}
</dl>
{" "}
</section>
{" "}
{" "}
<section aria-label={t("Opciones de compra")} className="space-y-3 mb-space-xl">
{" "}
<div className="flex items-center justify-between border border-outline-variant rounded-lg bg-surface-container-lowest px-3 py-2">
{" "}
<span className="font-label-lg text-label-lg text-on-surface" id="m-qty-label">
{t("Cantidad")}
</span>
{" "}
<div aria-labelledby="m-qty-label" className="flex items-center gap-4" role="group">
{" "}
<button aria-controls="m-qty-value" aria-label={t("Disminuir cantidad")} className="w-8 h-8 flex items-center justify-center rounded border border-outline-variant text-on-surface hover:border-primary hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors disabled:opacity-40" disabled={!q.canDec} id="m-qty-minus" type="button" onClick={q.dec}>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"remove"}
</span>
{" "}
</button>
{" "}
<span aria-live="polite" className="font-title-md text-title-md text-on-surface w-6 text-center tabular-nums" id="m-qty-value">
{q.qty}
</span>
{" "}
<button aria-controls="m-qty-value" aria-label={t("Aumentar cantidad")} className="w-8 h-8 flex items-center justify-center rounded border border-outline-variant text-on-surface hover:border-primary hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors disabled:opacity-40" disabled={!q.canInc} id="m-qty-plus" type="button" onClick={q.inc}>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"add"}
</span>
{" "}
</button>
{" "}
</div>
{" "}
</div>
{" "}
<button className="w-full bg-primary-container hover:bg-primary-hover text-on-primary font-label-lg text-label-lg py-3.5 px-5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 flex items-center justify-center gap-2 disabled:opacity-60" data-sku={p.sku} data-state={showAdded ? 'added' : busy ? 'busy' : 'idle'} disabled={busy} id="m-add-to-cart-btn" type="button" onClick={onAdd}>
{" "}
<span className="material-symbols-outlined text-[18px]">
{showAdded ? "check" : "shopping_bag"}
</span>
{" "}
<span>
{showAdded ? t("Añadido a la cesta") : t("Añadir a la cesta")}
</span>
{" "}
</button>
{" "}
<p aria-live="polite" className={result ? 'font-body-md text-body-md text-center ' + (result.ok ? 'text-primary' : 'text-error') : 'sr-only'} id="m-cart-feedback" role="status">
{result?.ok ? (
<>
{t("Añadido a la cesta:")} <strong>{result.qty}</strong> {`× ${p.sku}`} · <Link className="underline" href={href(lang, 'cart')}>{t("Ver cesta")}</Link>
</>
) : result ? cartErrorText(error, t) : null}
</p>
{" "}
<button className="w-full bg-transparent border border-tertiary text-tertiary hover:bg-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" id="m-inquire-btn" ref={inquiry.openerRef} type="button" onClick={inquiry.show}>
{" "}
{t("Consultar este producto")}
{" "}
</button>
{" "}
</section>
{" "}
{" "}
<section aria-label={t("Productos relacionados")} className="pt-6 border-t border-outline-variant">
{" "}
<div className="flex items-baseline justify-between mb-4">
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface">
{t("Productos relacionados")}
</h2>
{" "}
<Link className="font-label-sm text-label-sm text-primary hover:underline" href={href(lang, 'catalog')}>
{t("Ver catálogo")}
</Link>
{" "}
</div>
{" "}
<div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4">
{related.map((r) => (
<article className="relative flex-none w-44 bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden hover:border-primary transition-colors" data-related-sku={r.sku} key={r.sku}>
{" "}
{r.image ? (
<img alt={imageAltOf(r, lang)} className={`w-full aspect-[3/2] ${imageFitOf(r)} block`} src={r.image} />
) : (
<div className="w-full aspect-[3/2] bg-surface-container flex flex-col items-center justify-center p-3 text-center">
{" "}
<span className="font-headline-md text-headline-md text-primary tracking-tight tabular-nums">
{r.typo.big}
</span>
{" "}
<span className="font-label-sm text-[10px] text-secondary uppercase tracking-widest">
{trTerms(r.typo.small, t)}
</span>
{" "}
</div>
)}
{" "}
<div className="p-3">
{" "}
<p className="font-label-sm text-label-sm text-secondary mb-0.5">
{brandLine(r, t)}
</p>
{" "}
<h3 className="font-headline-sm text-[17px] leading-snug text-on-surface mb-1 line-clamp-2">
<Link className="after:absolute after:inset-0 focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'product', r.sku)}>
{r.name}
</Link>
</h3>
{" "}
<div className="flex items-center justify-between gap-2">
{" "}
<p className="font-body-md text-body-md text-on-surface font-semibold tabular-nums">
{formatUSD(r.priceCents)}
</p>
{" "}
<AddToCartButton addedLabel={<span className="material-symbols-outlined text-[16px]">{"check"}</span>} ariaLabel={t("Añadir {sku} a la cesta", { sku: r.sku })} className="relative z-10 p-1.5 rounded bg-primary-container text-on-primary hover:bg-primary-hover transition-colors duration-150" sku={r.sku}>
{" "}
<span className="material-symbols-outlined text-[16px]">
{"add_shopping_cart"}
</span>
{" "}
</AddToCartButton>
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
{" "}
</main>
{" "}
{" "}
<footer className="tema-marino bg-surface-container-low border-t border-outline-variant w-full px-4 py-8 mt-auto">
{" "}
<div className="mb-4">
{" "}
<p className="font-headline-sm text-headline-sm text-primary mb-1">
{t("Tobacco National Company")}
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant">
{" "}
{`© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • `}{t("Phone & Email Support")}
{" "}
</p>
{" "}
</div>
{" "}
<div className="flex flex-wrap gap-x-4 gap-y-2 font-label-sm text-label-sm text-on-surface-variant">
{" "}
<Link className={FOOT} href={href(lang, 'catalog')}>
{t("Catalog")}
</Link>
{" "}
<Link className={FOOT} href={href(lang, 'brands')}>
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
</footer>
{" "}
</div>
{" "}
{inquiry.open ? <InquiryModal onClose={inquiry.hide} p={p} prefix="m" /> : null}
{" "}
</div>
  );
}
