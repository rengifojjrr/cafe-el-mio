// Pedido en escritorio (vista derivada): cabecera, título, tabla y resumen de la cesta (08) con el
// estado del pedido, sus líneas, totales y la dirección de entrega.
 
import { href } from '@/lib/paths';
import { formatUSD } from '@/lib/products';
import { CartFooterDesktop, CartHeaderDesktop, Thumb } from '../cart/parts';
import { type OrderViewProps, PayUnavailableNotice, StatusCard, TestNotice } from './parts';

export default function OrderDesktop(props: OrderViewProps) {
  const { t, lang, order, lines, payUnavailable, inquiryHref } = props;
  const sh = order.shipping;
  return (
<div className="bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col">
<CartHeaderDesktop />
<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-12">
<div className="pb-6 mb-8 border-b-2 border-secondary flex flex-col sm:flex-row sm:items-end justify-between gap-4">
<div>
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest mb-1">
{t("Pedido")}
</p>
<h1 className="font-headline-lg text-headline-lg text-on-surface tabular-nums" data-testid="order-ref">
{order.ref}
</h1>
</div>
<a className="inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'catalog')}>
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
{t("Seguir explorando")}
</a>
</div>
<div className="space-y-4 mb-8">
{order.env === 'test' ? <TestNotice t={t} /> : null}
{payUnavailable && order.status !== 'paid' ? <PayUnavailableNotice inquiryHref={inquiryHref} t={t} /> : null}
<StatusCard {...props} prefix="d" />
</div>
<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
<section aria-label={t("Artículos del pedido")} className="lg:col-span-8">
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
<div className="overflow-x-auto">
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
</tr>
</thead>
<tbody className="divide-y divide-outline-variant">
{lines.map((l) => (
<tr data-qty={l.qty} data-sku={l.sku} key={l.sku}>
<td className="py-5 px-5">
<div className="flex items-center gap-4">
{l.product ? (
<div className="w-24 h-16 shrink-0 bg-surface-container border border-outline-variant rounded overflow-hidden">
<Thumb alt={`${l.sku} · ${l.name} (${l.presentation})`} product={l.product} />
</div>
) : null}
<div>
<span className="font-label-sm text-label-sm text-secondary uppercase tracking-wider block mb-0.5">
{l.sku}
</span>
<h2 className="font-headline-sm text-headline-sm text-on-surface leading-snug">
{l.name}
</h2>
<p className="font-body-md text-body-md text-on-surface-variant">
{l.presentation}
</p>
</div>
</div>
</td>
<td className="py-5 px-4 font-body-md text-body-md text-on-surface tabular-nums whitespace-nowrap">
{formatUSD(l.unitCents)}
</td>
<td className="py-5 px-4 font-label-lg text-label-lg text-on-surface tabular-nums">
{l.qty}
</td>
<td className="py-5 px-4 font-label-lg text-label-lg text-on-surface text-right tabular-nums whitespace-nowrap">
{formatUSD(l.lineCents)}
</td>
</tr>
))}
</tbody>
</table>
</div>
</div>
</section>
<aside aria-label={t("Resumen del pedido")} className="lg:col-span-4 space-y-5">
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
<h2 className="font-headline-sm text-headline-sm text-on-surface pb-3 border-b border-outline-variant mb-5">
{t("Resumen del Pedido")}
</h2>
<div className="space-y-3">
<div className="flex items-baseline justify-between">
<span className="font-body-md text-body-md text-on-surface-variant">
{t("Subtotal ({n})", { n: order.units })}
</span>
<span className="font-body-md text-body-md text-on-surface tabular-nums">
{formatUSD(order.subtotalCents)}
</span>
</div>
<div className="flex items-baseline justify-between">
<span className="font-body-md text-body-md text-on-surface-variant">
{t("Envío")}
</span>
<span className="font-body-md text-body-md text-on-surface tabular-nums">
{formatUSD(order.shippingCents)}
</span>
</div>
{order.taxCents ? (
<div className="flex items-baseline justify-between">
<span className="font-body-md text-body-md text-on-surface-variant">
{t("Impuestos")}
</span>
<span className="font-body-md text-body-md text-on-surface tabular-nums">
{formatUSD(order.taxCents)}
</span>
</div>
) : null}
<div className="flex items-baseline justify-between pt-3 border-t border-outline-variant">
<span className="font-body-lg text-body-lg text-on-surface font-medium">
{t("Total:")}
</span>
<span className="font-headline-md text-headline-md text-on-surface tabular-nums" data-testid="order-total">
{formatUSD(order.totalCents)}
</span>
</div>
</div>
</div>
<div className="bg-surface border border-outline-variant rounded-lg p-6 space-y-4">
<p className="font-label-sm text-label-sm uppercase text-secondary">
{t("Dirección de entrega")}
</p>
<div className="space-y-2.5 font-body-md text-body-md text-on-surface" data-testid="order-address">
<div className="flex items-start gap-3">
<span className="material-symbols-outlined text-on-surface-variant text-[18px] mt-0.5">
{"person"}
</span>
<span>
{order.customer.name}
</span>
</div>
<div className="flex items-start gap-3">
<span className="material-symbols-outlined text-on-surface-variant text-[18px] mt-0.5">
{"location_on"}
</span>
<span>
{[sh.line1, sh.line2].filter(Boolean).join(', ')}
<br />
{`${sh.city}, ${sh.state} ${sh.zip}`}
</span>
</div>
<div className="flex items-start gap-3">
<span className="material-symbols-outlined text-on-surface-variant text-[18px] mt-0.5">
{"mail"}
</span>
<span className="break-all">
{order.customer.email}
</span>
</div>
</div>
</div>
</aside>
</div>
</main>
<CartFooterDesktop />
</div>
  );
}
