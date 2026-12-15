'use client';
// Vista móvil de la cesta (08), a partir del export design-reference/export/08._compra_y_cesta_m_vil/code.html:
// mismas tarjetas, resumen y clases. Las líneas salen de useCart() (la misma cesta del servidor que la
// cabecera y el escritorio); la foto es la local del producto o su tratamiento tipográfico.
 
import { useCart, useI18n } from '@/components/providers';
import { href } from '@/lib/paths';
import { formatAmount, formatUSD } from '@/lib/products';
import { Thumb, linePresentation } from './parts';

export const bodyClass = "bg-surface-container-low text-on-surface antialiased min-h-screen flex justify-center";

export default function CartMobile() {
  const { t, lang } = useI18n();
  const { cart, setQty, remove, busy } = useCart();
  const empty = cart.lines.length === 0;

  return (
<div className={bodyClass}>
{" "}
{" "}
<div className="w-full max-w-[390px] min-h-screen bg-surface-container-low flex flex-col">
{" "}
{" "}
<header className="tema-marino sticky top-0 z-20 bg-surface-container-low px-4 pt-4 pb-3">
{" "}
<div className="flex items-center justify-between">
{" "}
<a aria-label={t("Volver al catálogo")} className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 py-1" href={href(lang, 'catalog')}>
{" "}
<span className="material-symbols-outlined text-[20px]">
{"arrow_back"}
</span>
{" "}
<span className="font-label-lg text-label-lg">
{t("Catálogo")}
</span>
{" "}
</a>
{" "}
<a className="font-label-sm text-label-sm text-secondary uppercase" href={href(lang, 'home')}>
{t("Tobacco National Company")}
</a>
{" "}
</div>
{" "}
<div className="mt-3 pb-3 border-b-2 border-secondary flex items-baseline justify-between">
{" "}
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-primary">
{" "}
{t("Cesta (")}
<span className="tabular-nums" data-testid="cart-title-count" id="m-cart-total-qty">
{cart.units}
</span>
{")"}
{" "}
</h1>
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Pedido B2B")}
</span>
{" "}
</div>
{" "}
</header>
{" "}
{" "}
<main className="flex-1 px-4 pt-4 pb-8 flex flex-col gap-4">
{" "}
{" "}
{empty ? (
<section aria-label={t("Artículos en la cesta")} className="mt-2 bg-surface border border-outline-variant rounded-lg p-4" data-testid="cart-empty">
{" "}
<div className="pb-3 border-b border-outline-variant">
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface leading-tight">
{t("Su cesta está vacía")}
</h2>
{" "}
</div>
{" "}
<p className="py-3.5 font-body-md text-body-md text-on-surface-variant">
{t("Explore el catálogo y añada las referencias que desee para preparar su pedido.")}
</p>
{" "}
<a className="w-full bg-primary-container hover:bg-primary-hover text-on-primary font-label-lg text-label-lg py-3.5 px-5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 flex items-center justify-center gap-2" href={href(lang, 'catalog')}>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
<span>
{t("Volver al catálogo")}
</span>
{" "}
</a>
{" "}
</section>
) : (
<>
<section aria-label={t("Artículos en la cesta")} className="flex flex-col gap-3" id="m-cart-items-container">
{" "}
{cart.lines.map((l) => {
  const presentation = linePresentation(l.product, lang);
  return (
<article className="bg-surface border border-outline-variant rounded-lg p-3.5 flex gap-3.5" data-qty={l.qty} data-sku={l.sku} key={l.sku}>
{" "}
<a className="w-20 h-24 flex-shrink-0 bg-surface-container rounded border border-outline-variant overflow-hidden" href={href(lang, 'product', l.sku)} tabIndex={-1}>
{" "}
<Thumb alt={`${l.sku} · ${l.product.name} (${presentation})`} product={l.product} />
{" "}
</a>
{" "}
<div className="flex-1 min-w-0 flex flex-col justify-between">
{" "}
<div>
{" "}
<div className="flex items-start justify-between gap-2">
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase tracking-wider">
{l.sku}
</span>
{" "}
<button aria-label={t("Eliminar {sku}", { sku: l.sku })} className="remove-item text-on-surface-variant hover:text-error focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 -mr-1 -mt-1 p-1" onClick={() => !busy && remove(l.sku)} type="button">
{" "}
<span className="material-symbols-outlined text-[18px]">
{"delete_outline"}
</span>
{" "}
</button>
{" "}
</div>
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface mt-0.5 leading-tight">
<a className="hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'product', l.sku)}>
{l.product.name}
</a>
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{presentation}
</p>
{" "}
</div>
{" "}
<div className="mt-3 pt-2.5 border-t border-outline-variant flex items-center justify-between gap-2">
{" "}
{" "}
<div className="inline-flex items-center border border-outline-variant rounded bg-surface-container-low">
{" "}
<button aria-label={t("Disminuir cantidad de {sku}", { sku: l.sku })} className="qty-dec w-7 h-7 flex items-center justify-center text-on-surface hover:text-primary focus:outline-2 focus:outline-primary transition-colors disabled:opacity-40 disabled:pointer-events-none" disabled={l.qty <= 1} onClick={() => !busy && setQty(l.sku, l.qty - 1)} type="button">
{" "}
<span className="material-symbols-outlined text-[16px]">
{"remove"}
</span>
{" "}
</button>
{" "}
<span aria-live="polite" className="qty-val w-7 text-center font-label-lg text-label-lg text-on-surface tabular-nums">
{l.qty}
</span>
{" "}
<button aria-label={t("Aumentar cantidad de {sku}", { sku: l.sku })} className="qty-inc w-7 h-7 flex items-center justify-center text-on-surface hover:text-primary focus:outline-2 focus:outline-primary transition-colors" onClick={() => !busy && setQty(l.sku, l.qty + 1)} type="button">
{" "}
<span className="material-symbols-outlined text-[16px]">
{"add"}
</span>
{" "}
</button>
{" "}
</div>
{" "}
{" "}
<div className="text-right">
{" "}
<p className="font-label-sm text-label-sm text-on-surface-variant tabular-nums">
{" "}
{t("Qty")}
{" "}
<span className="item-qty-text">
{l.qty}
</span>
{" "}
{`× ${formatUSD(l.unitCents)}`}
{" "}
</p>
{" "}
<p className="font-title-md text-title-md text-on-surface tabular-nums">
{" "}
{"US$"}
<span className="item-total-text">
{formatAmount(l.lineCents)}
</span>
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
</div>
{" "}
</article>
  );
})}
{" "}
</section>
{" "}
{" "}
<section aria-label={t("Resumen del pedido")} className="mt-2 bg-surface border border-outline-variant rounded-lg p-4">
{" "}
<div className="flex items-center justify-between pb-3 border-b border-outline-variant">
{" "}
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Resumen de Compra")}
</span>
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase">
{t("USD")}
</span>
{" "}
</div>
{" "}
<div className="py-3.5 flex items-baseline justify-between">
{" "}
<div>
{" "}
<p className="font-title-md text-title-md text-on-surface">
{t("Subtotal: US$")}
<span className="tabular-nums" data-testid="cart-subtotal" id="m-cart-subtotal">
{formatAmount(cart.subtotalCents)}
</span>
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{t("(antes de impuestos y envío)")}
</p>
{" "}
</div>
{" "}
</div>
{" "}
<a className="w-full bg-primary-container hover:bg-primary-hover text-on-primary font-label-lg text-label-lg py-3.5 px-5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 flex items-center justify-center gap-2" href={href(lang, 'checkout')}>
{" "}
<span>
{t("Continuar al envío")}
</span>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
{" "}
</a>
{" "}
<div className="mt-3 pt-3 border-t border-outline-variant flex items-center justify-center gap-2 text-on-surface-variant">
{" "}
<span className="material-symbols-outlined text-[16px] text-secondary">
{"local_shipping"}
</span>
{" "}
<span className="font-label-sm text-label-sm">
{t("Despacho directo desde Doral, FL")}
</span>
{" "}
</div>
{" "}
</section>
</>
)}
{" "}
</main>
{" "}
</div>
{" "}
{" "}
</div>
  );
}
