'use client';
// Ficha de producto, escritorio (diseño 04, CIG-067), plantilla de las 64 referencias. Parte de
// design-reference/export/04._ficha_cig_067_dual_edition_escritorio/code.html con los datos de la ficha:
// foto verificada o tratamiento tipográfico, presentación, medida, precio, cantidad, cesta, relacionados y
// el diálogo de consulta. Los id llevan el prefijo d- (el móvil se dibuja en la misma página).
import Link from 'next/link';
import { useState } from 'react';
import { useCart, useI18n } from '@/components/providers';
import { AddToCartButton, CartCount, LangLink } from '@/components/shared';
import { type Product, formatUSD, imageAltOf, imageFitOf } from '@/lib/products';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { InquiryModal, useInquiry } from './InquiryModal';
import { brandLine, cartErrorText, categoryLabel, measureShort, photoCaption, specRows, titleOf, trTerms, useQty } from './parts';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col";

const NAV = "font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const NAV_ACTIVE = "font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 dark:border-inverse-primary dark:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const FOOT = "font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary transition-colors duration-150";

export default function ProductDesktop({ p, related }: { p: Product; related: Product[] }) {
  const { lang, t } = useI18n();
  const { add, busy, error } = useCart();
  const q = useQty();
  const inquiry = useInquiry();
  const [feedback, setFeedback] = useState<{ ok: boolean; qty: number; at: number } | null>(null);
  const other = lang === 'es' ? 'en' : 'es';

  const onAdd = async () => {
    const qty = q.qty;
    q.normalize();
    const ok = await add(p.sku, qty);
    setFeedback({ ok, qty, at: Date.now() });
  };

  return (
<div className={bodyClass}>
{" "}
{" "}
<header className="tema-marino bg-surface dark:bg-inverse-surface border-b border-outline-variant dark:border-outline w-full sticky top-0 z-30">
{" "}
<div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-16">
{" "}
<div className="flex items-center gap-10">
{" "}
<Link className="font-headline-md text-headline-md text-primary dark:text-inverse-primary tracking-tight" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</Link>
{" "}
<nav aria-label={t("Main Navigation")} className="hidden md:flex items-center gap-7">
{" "}
<Link className={NAV_ACTIVE} href={href(lang, 'catalog')}>
{t("Catalog")}
</Link>
{" "}
<Link className={NAV} href={href(lang, 'brands')}>
{t("Brands")}
</Link>
{" "}
<Link className={NAV} href={href(lang, 'wholesale')}>
{t("Wholesale")}
</Link>
{" "}
<Link className={NAV} href={href(lang, 'company')}>
{t("Company")}
</Link>
{" "}
<Link className={NAV} href={contactHref(lang)}>
{t("Contact")}
</Link>
{" "}
</nav>
{" "}
</div>
{" "}
<div className="flex items-center gap-5">
{" "}
<LangLink ariaLabel={other === 'en' ? 'English' : 'Español'} className="hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" to={other}>
{t("ES / EN")}
</LangLink>
{" "}
<Link className="hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
{t("Account")}
</Link>
{" "}
<div className="flex items-center gap-3 pl-2 border-l border-outline-variant">
{" "}
<Link aria-label={t("Search")} className="p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
{" "}
<span className="material-symbols-outlined text-[20px]" data-icon="search">
{"search"}
</span>
{" "}
</Link>
{" "}
<Link aria-label={t("Shopping Cart")} className="relative p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
{" "}
<span className="material-symbols-outlined text-[20px]" data-icon="shopping_cart">
{"shopping_cart"}
</span>
{" "}
<CartCount className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-primary-container text-on-primary font-label-sm text-label-sm flex items-center justify-center" empty={null} />
{" "}
</Link>
{" "}
</div>
{" "}
</div>
{" "}
</div>
{" "}
</header>
{" "}
{" "}
<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-10">
{" "}
{" "}
<nav aria-label={t("Breadcrumb")} className="mb-8 pb-4 border-b border-outline-variant">
{" "}
<ol className="flex flex-wrap items-center gap-2 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
{" "}
<li>
<Link className="hover:text-primary transition-colors" href={href(lang, 'home')}>
{t("Inicio")}
</Link>
</li>
{" "}
<li aria-hidden="true" className="text-outline">
{"/"}
</li>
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
<section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
{" "}
{" "}
<div className="lg:col-span-7">
{" "}
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
{" "}
<div className="aspect-[3/2] w-full bg-surface-container-lowest flex items-center justify-center p-4 md:p-8">
{" "}
{p.image ? (
<img alt={imageAltOf(p, lang)} className={`w-full h-full ${imageFitOf(p, 'object-contain')}`} src={p.image} />
) : (
<div className="w-full h-full bg-surface-container flex flex-col items-center justify-center p-6 text-center" data-typographic="true">
{" "}
<span className="font-display-lg text-display-lg text-primary tracking-tight tabular-nums">
{p.typo.big}
</span>
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase mt-2 tracking-widest">
{trTerms(p.typo.small, t)}
</span>
{" "}
</div>
)}
{" "}
</div>
{" "}
<div className="border-t border-outline-variant px-5 py-3 bg-surface-container-low flex items-center justify-between">
{" "}
<span className="font-label-sm text-label-sm uppercase text-on-surface-variant">
{photoCaption(p, lang, t)}
</span>
{" "}
<span className="font-label-sm text-label-sm uppercase text-secondary tabular-nums">
{measureShort(p, t)}
</span>
{" "}
</div>
{" "}
</div>
{" "}
</div>
{" "}
{" "}
<div className="lg:col-span-5 flex flex-col">
{" "}
{" "}
<div className="flex items-center justify-between gap-4 mb-3">
{" "}
<span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary">
{" "}
{brandLine(p, t)}
{" "}
</span>
{" "}
<span className="inline-flex items-center px-2.5 py-1 rounded border border-outline-variant bg-surface-container-lowest font-label-sm text-label-sm uppercase text-on-surface tabular-nums" data-testid="product-sku">
{" "}
{p.sku}
{" "}
</span>
{" "}
</div>
{" "}
{" "}
<h1 className="font-headline-lg text-headline-lg text-on-surface mb-4">
{" "}
{titleOf(p, lang)}
{" "}
</h1>
{" "}
{" "}
<div className="w-16 h-0.5 bg-secondary mb-5">
</div>
{" "}
{" "}
<div className="mb-6">
{" "}
<p className="font-headline-md text-headline-md text-tertiary tabular-nums">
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
{" "}
<div className="border-t border-b border-outline-variant mb-8">
{" "}
<table className="w-full text-left border-collapse">
<tbody className="divide-y divide-outline-variant">
{specRows(p, lang, t).map((r) => (
<tr key={r.label}>
<th className="py-3 pr-4 font-label-sm text-label-sm uppercase text-on-surface-variant w-2/5" scope="row">
{r.label}
</th>
<td className={`py-3 font-body-md text-body-md text-on-surface font-medium${r.num ? ' tabular-nums' : ''}`}>
{r.value}
</td>
</tr>
))}
</tbody>
</table>
{" "}
</div>
{" "}
{" "}
<div className="space-y-4">
{" "}
<div className="flex items-center gap-4">
{" "}
<label className="font-label-sm text-label-sm uppercase text-on-surface-variant" htmlFor="d-qty-input">
{" "}
{t("Cantidad")}
{" "}
</label>
{" "}
<div className="inline-flex items-center border border-outline-variant rounded-lg bg-surface-container-lowest">
{" "}
<button aria-controls="d-qty-input" aria-label={t("Disminuir cantidad")} className="px-3.5 py-2.5 text-on-surface hover:bg-surface-container transition-colors focus:outline-2 focus:outline-primary disabled:opacity-40" disabled={!q.canDec} id="d-qty-minus" type="button" onClick={q.dec}>
{" "}
{"−"}
{" "}
</button>
{" "}
<input className="w-12 text-center border-0 bg-transparent font-body-md text-body-md text-on-surface tabular-nums focus:ring-0 p-0" id="d-qty-input" inputMode="numeric" max={999} min={1} type="number" value={q.text} onBlur={q.normalize} onChange={(e) => q.setText(e.target.value)} />
{" "}
<button aria-controls="d-qty-input" aria-label={t("Aumentar cantidad")} className="px-3.5 py-2.5 text-on-surface hover:bg-surface-container transition-colors focus:outline-2 focus:outline-primary disabled:opacity-40" disabled={!q.canInc} id="d-qty-plus" type="button" onClick={q.inc}>
{" "}
{"+"}
{" "}
</button>
{" "}
</div>
{" "}
</div>
{" "}
<div className="flex flex-col sm:flex-row gap-3 pt-2">
{" "}
<button className="flex-1 bg-primary-container hover:bg-primary-hover text-on-primary font-label-lg text-label-lg px-5 py-3 rounded-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 text-center disabled:opacity-60" data-sku={p.sku} disabled={busy} id="d-add-to-cart-btn" type="button" onClick={onAdd}>
{" "}
{t("Añadir a la cesta")}
{" "}
</button>
{" "}
<button className="flex-1 bg-transparent border border-tertiary text-tertiary hover:bg-surface-container font-label-lg text-label-lg px-5 py-3 rounded-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 text-center" id="d-inquire-btn" ref={inquiry.openerRef} type="button" onClick={inquiry.show}>
{" "}
{t("Consultar este producto")}
{" "}
</button>
{" "}
</div>
{" "}
{" "}
<div aria-live="polite" className={feedback ? 'border border-outline-variant bg-surface-container-lowest px-4 py-3 rounded-lg flex items-center justify-between gap-3' : 'hidden'} data-state={feedback ? (feedback.ok ? 'added' : 'error') : 'idle'} id="d-cart-feedback" role="status">
{feedback?.ok ? (
<>
{" "}
<span className="font-body-md text-body-md text-primary">
{t("Añadido a la cesta:")}
{" "}
<strong id="d-feedback-qty">
{feedback.qty}
</strong>
{" "}
{`× ${p.sku}`}
</span>
{" "}
<Link className="font-label-lg text-label-lg text-primary underline" href={href(lang, 'cart')}>
{t("Ver cesta")}
</Link>
{" "}
</>
) : feedback ? (
<span className="font-body-md text-body-md text-error">
{cartErrorText(error, t)}
</span>
) : null}
</div>
{" "}
</div>
{" "}
</div>
{" "}
</section>
{" "}
{" "}
<section className="mt-16 pt-10 border-t border-outline-variant">
{" "}
<div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
{" "}
<div>
{" "}
<span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary block mb-1">
{t("Selección Mayorista")}
</span>
{" "}
<h2 className="font-headline-md text-headline-md text-on-surface">
{t("Alternativas reales en catálogo")}
</h2>
{" "}
</div>
{" "}
<Link className="font-label-lg text-label-lg text-primary hover:underline" href={href(lang, 'catalog')}>
{t("Ver catálogo completo →")}
</Link>
{" "}
</div>
{" "}
<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
{related.map((r, i) => (
<article className="group relative bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden flex flex-col hover:border-primary transition-colors duration-150" data-related-sku={r.sku} key={r.sku}>
{" "}
<div className={`${i === 0 ? 'aspect-[4/3]' : 'aspect-[3/2]'} w-full bg-surface-container-lowest border-b border-outline-variant p-4 flex items-center justify-center`}>
{" "}
{r.image ? (
<img alt={imageAltOf(r, lang)} className={`w-full h-full ${imageFitOf(r, 'object-contain')}`} src={r.image} />
) : (
<div className="w-full h-full bg-surface-container flex flex-col items-center justify-center p-6 text-center">
{" "}
<span className="font-headline-lg text-headline-lg text-primary tabular-nums">
{r.typo.big}
</span>
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase mt-1 tracking-widest">
{trTerms(r.typo.small, t)}
</span>
{" "}
</div>
)}
{" "}
</div>
{" "}
<div className="p-5 flex-1 flex flex-col justify-between">
{" "}
<div>
{" "}
<div className="flex items-center justify-between gap-2 mb-2">
{" "}
<span className="font-label-sm text-label-sm uppercase text-secondary">
{brandLine(r, t)}
</span>
{" "}
<span className="font-label-sm text-label-sm uppercase text-on-surface-variant tabular-nums">
{r.sku}
</span>
{" "}
</div>
{" "}
<h3 className="font-headline-sm text-headline-sm text-on-surface group-hover:text-primary transition-colors">
{" "}
<Link className="after:absolute after:inset-0 focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'product', r.sku)}>
{r.name}
</Link>
{" "}
</h3>
{" "}
</div>
{" "}
<div className="mt-4 pt-3 border-t border-outline-variant flex items-center justify-between gap-3">
{" "}
<span aria-hidden="true" className="font-label-lg text-label-lg text-primary">
{" "}
{t("Ver ficha →")}
{" "}
</span>
{" "}
<AddToCartButton addedLabel={t("Añadido")} ariaLabel={t("Añadir {sku} a la cesta", { sku: r.sku })} className="relative z-10 add-to-cart bg-primary-container hover:bg-primary-hover text-on-primary font-label-lg text-label-lg px-3.5 py-2 rounded-lg transition-colors duration-150" sku={r.sku}>
{" "}
{t("Añadir")}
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
<footer className="tema-marino bg-surface-container-low dark:bg-inverse-surface border-t border-outline-variant dark:border-outline w-full mt-16">
{" "}
<div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10">
{" "}
<div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-outline-variant">
{" "}
<div>
{" "}
<span className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary block">
{t("Tobacco National Company")}
</span>
{" "}
</div>
{" "}
<nav aria-label={t("Footer Navigation")} className="flex flex-wrap gap-x-6 gap-y-2">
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
</nav>
{" "}
</div>
{" "}
<div className="pt-6">
{" "}
<p className="font-body-md text-body-md text-on-surface-variant">
{" "}
{`© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • `}{t("Phone & Email Support")}
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
</footer>
{" "}
{" "}
{inquiry.open ? <InquiryModal onClose={inquiry.hide} p={p} prefix="d" /> : null}
{" "}
{" "}
</div>
  );
}
