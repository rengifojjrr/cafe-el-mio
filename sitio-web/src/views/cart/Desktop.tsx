'use client';
// Vista de escritorio de la cesta (08), a partir del export
// design-reference/export/08._compra_y_cesta_escritorio/code.html: misma tabla, resumen y clases.
// Las líneas salen de useCart() (cesta del servidor, compartida por cabecera, catálogo, ficha y móvil);
// los textos de cada línea son los datos del producto (SKU, nombre, presentación), sin descripciones
// de ejemplo. Una cesta nueva está vacía: entonces se muestra el estado vacío con las mismas piezas.
 
import { useCart, useI18n } from '@/components/providers';
import { href } from '@/lib/paths';
import { formatUSD } from '@/lib/products';
import { CartFooterDesktop, CartHeaderDesktop, Thumb, linePresentation } from './parts';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col";

export default function CartDesktop() {
  const { t, lang } = useI18n();
  const { cart, setQty, remove, busy } = useCart();
  const empty = cart.lines.length === 0;

  return (
<div className={bodyClass}>
{" "}
{" "}
<CartHeaderDesktop />
{" "}
{" "}
<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-12">
{" "}
{" "}
<div className="pb-6 mb-8 border-b-2 border-secondary flex flex-col sm:flex-row sm:items-end justify-between gap-4">
{" "}
<div>
{" "}
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest mb-1">
{t("Orden Mayorista B2B")}
</p>
{" "}
<h1 className="font-headline-lg text-headline-lg text-on-surface">
{" "}
{t("Cesta (")}
<span data-testid="cart-title-count" id="d-header-cart-count">
{cart.units}
</span>
{")"}
{" "}
</h1>
{" "}
</div>
{" "}
<a className="inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'catalog')}>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
{t("Seguir explorando")}
{" "}
</a>
{" "}
</div>
{" "}
{" "}
{empty ? (
<section aria-label={t("Artículos en la cesta")} className="max-w-xl" data-testid="cart-empty">
{" "}
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface pb-3 border-b border-outline-variant mb-5">
{" "}
{t("Su cesta está vacía")}
{" "}
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mb-5">
{" "}
{t("Explore el catálogo y añada las referencias que desee para preparar su pedido.")}
{" "}
</p>
{" "}
<a className="w-full bg-primary-container hover:bg-primary text-surface-container-low font-label-lg text-label-lg py-3.5 px-5 rounded-lg flex items-center justify-center gap-2 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'catalog')}>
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
</div>
{" "}
</section>
) : (
<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
{" "}
{" "}
<section aria-label={t("Artículos en la cesta")} className="lg:col-span-8">
{" "}
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
{" "}
<div className="overflow-x-auto">
{" "}
<table className="w-full text-left border-collapse">
<thead>
<tr className="border-b-2 border-secondary bg-surface-container-low">
<th className="py-3.5 px-5 font-label-sm text-label-sm uppercase text-on-surface" scope="col">
{t("Producto")}
</th>
<th className="py-3.5 px-4 font-label-sm text-label-sm uppercase text-on-surface" scope="col">
{t("Precio Unit.")}
</th>
<th className="py-3.5 px-4 font-label-sm text-label-sm uppercase text-on-surface" scope="col">
{t("Cantidad")}
</th>
<th className="py-3.5 px-4 font-label-sm text-label-sm uppercase text-on-surface text-right" scope="col">
{t("Total")}
</th>
<th className="py-3.5 px-4 font-label-sm text-label-sm uppercase text-on-surface text-right" scope="col">
{" "}
<span className="sr-only">
{t("Eliminar")}
</span>
</th>
</tr>
</thead>
<tbody className="divide-y divide-outline-variant" id="d-cart-items-body">
{cart.lines.map((l) => {
  const presentation = linePresentation(l.product, lang);
  return (
<tr className="cart-item-row transition-colors duration-150 hover:bg-surface-container-low/60" data-qty={l.qty} data-sku={l.sku} key={l.sku}>
<td className="py-5 px-5">
{" "}
<div className="flex items-center gap-4">
{" "}
<a className="w-24 h-16 shrink-0 bg-surface-container border border-outline-variant rounded overflow-hidden" href={href(lang, 'product', l.sku)} tabIndex={-1}>
{" "}
<Thumb alt={`${l.sku} · ${l.product.name} (${presentation})`} product={l.product} />
{" "}
</a>
{" "}
<div>
{" "}
<span className="font-label-sm text-label-sm text-secondary uppercase tracking-wider block mb-0.5">
{l.sku}
</span>
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface leading-snug">
<a className="hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'product', l.sku)}>
{l.product.name}
</a>
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant">
{presentation}
</p>
{" "}
</div>
{" "}
</div>
</td>
<td className="py-5 px-4 font-body-md text-body-md text-on-surface tabular-nums whitespace-nowrap">
{" "}
{formatUSD(l.unitCents)}
</td>
<td className="py-5 px-4">
{" "}
<div className="inline-flex items-center border border-outline-variant rounded bg-surface-container-lowest">
{" "}
<button aria-label={t("Disminuir cantidad de {sku}", { sku: l.sku })} className="qty-decrease px-2.5 py-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container-low focus:outline-2 focus:outline-primary transition-colors disabled:opacity-40 disabled:pointer-events-none" disabled={l.qty <= 1} onClick={() => !busy && setQty(l.sku, l.qty - 1)} type="button">
{" "}
<span className="material-symbols-outlined text-[16px] block">
{"remove"}
</span>
{" "}
</button>
{" "}
<span aria-live="polite" className="qty-value px-3 py-1 font-label-lg text-label-lg text-on-surface tabular-nums min-w-[2.25rem] text-center">
{l.qty}
</span>
{" "}
<button aria-label={t("Aumentar cantidad de {sku}", { sku: l.sku })} className="qty-increase px-2.5 py-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container-low focus:outline-2 focus:outline-primary transition-colors" onClick={() => !busy && setQty(l.sku, l.qty + 1)} type="button">
{" "}
<span className="material-symbols-outlined text-[16px] block">
{"add"}
</span>
{" "}
</button>
{" "}
</div>
</td>
<td className="py-5 px-4 font-label-lg text-label-lg text-on-surface text-right tabular-nums whitespace-nowrap row-total">
{" "}
{formatUSD(l.lineCents)}
</td>
<td className="py-5 px-4 text-right">
{" "}
<button aria-label={t("Eliminar {sku}", { sku: l.sku })} className="remove-item p-1.5 text-on-surface-variant hover:text-error focus:outline-2 focus:outline-primary rounded transition-colors" onClick={() => !busy && remove(l.sku)} type="button">
{" "}
<span className="material-symbols-outlined text-[20px]">
{"delete"}
</span>
{" "}
</button>
</td>
</tr>
  );
})}
</tbody>
</table>
{" "}
</div>
{" "}
</div>
{" "}
{" "}
<div className="mt-5 flex items-center justify-between">
{" "}
<a className="inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" href={href(lang, 'catalog')}>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
{t("Seguir explorando")}
{" "}
</a>
{" "}
</div>
{" "}
</section>
{" "}
{" "}
<aside aria-label={t("Resumen del pedido")} className="lg:col-span-4">
{" "}
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface pb-3 border-b border-outline-variant mb-5">
{" "}
{t("Resumen del Pedido")}
{" "}
</h2>
{" "}
<div className="space-y-3 pb-5 border-b border-outline-variant">
{" "}
<div className="flex items-baseline justify-between">
{" "}
<span className="font-body-lg text-body-lg text-on-surface font-medium">
{t("Subtotal:")}
</span>
{" "}
<span className="font-headline-md text-headline-md text-on-surface tabular-nums" data-testid="cart-subtotal" id="d-summary-subtotal">
{formatUSD(cart.subtotalCents)}
</span>
{" "}
</div>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant">
{" "}
{t("antes de impuestos y envío")}
{" "}
</p>
{" "}
</div>
{" "}
{" "}
<div className="my-5 p-3.5 bg-surface-container-low border border-outline-variant rounded flex items-start gap-3">
{" "}
<span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
{"verified_user"}
</span>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
{" "}
{t("La edad y el destino de envío se verifican al comprar; en producción, el pedido y el pago se confirman a través de")}
{" "}
<span className="font-medium text-on-surface">
{t("Odoo")}
</span>
{"."}
{" "}
</p>
{" "}
</div>
{" "}
{" "}
<a className="w-full bg-primary-container hover:bg-primary text-surface-container-low font-label-lg text-label-lg py-3.5 px-5 rounded-lg flex items-center justify-center gap-2 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'checkout')}>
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
</div>
{" "}
</aside>
{" "}
</div>
)}
{" "}
</main>
{" "}
{" "}
<CartFooterDesktop />
{" "}
{" "}
{" "}
</div>
  );
}
