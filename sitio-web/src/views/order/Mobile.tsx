// Pedido en móvil (vista derivada): cabecera, título y tarjetas de la cesta móvil (08) con el estado
// del pedido, sus líneas, totales y la dirección de entrega.
 
import { href } from '@/lib/paths';
import { formatUSD } from '@/lib/products';
import { Thumb } from '../cart/parts';
import { type OrderViewProps, PayUnavailableNotice, StatusCard, TestNotice } from './parts';

const CARD = "bg-surface border border-outline-variant rounded-lg p-4";

export default function OrderMobile(props: OrderViewProps) {
  const { t, lang, order, lines, payUnavailable, inquiryHref } = props;
  const sh = order.shipping;
  return (
<div className="bg-surface-container-low text-on-surface antialiased min-h-screen flex justify-center">
<div className="w-full max-w-[390px] min-h-screen bg-surface-container-low flex flex-col">
<header className="tema-marino sticky top-0 z-20 bg-surface-container-low px-4 pt-4 pb-3">
<div className="flex items-center justify-between">
<a aria-label={t("Volver al catálogo")} className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 py-1" href={href(lang, 'catalog')}>
<span className="material-symbols-outlined text-[20px]">
{"arrow_back"}
</span>
<span className="font-label-lg text-label-lg">
{t("Catálogo")}
</span>
</a>
<a className="font-label-sm text-label-sm text-secondary uppercase" href={href(lang, 'home')}>
{t("Tobacco National Company")}
</a>
</div>
<div className="mt-3 pb-3 border-b-2 border-secondary flex items-baseline justify-between gap-3">
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-primary">
{t("Pedido")}
</h1>
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase tabular-nums">
{order.ref}
</span>
</div>
</header>
<main className="flex-1 px-4 pt-4 pb-8 flex flex-col gap-4">
{order.env === 'test' ? <TestNotice t={t} /> : null}
{payUnavailable && order.status !== 'paid' ? <PayUnavailableNotice inquiryHref={inquiryHref} t={t} /> : null}
<StatusCard {...props} prefix="m" />
<section aria-label={t("Artículos del pedido")} className="flex flex-col gap-3">
{lines.map((l) => (
<article className="bg-surface border border-outline-variant rounded-lg p-3.5 flex gap-3.5" data-qty={l.qty} data-sku={l.sku} key={l.sku}>
{l.product ? (
<div className="w-20 h-24 flex-shrink-0 bg-surface-container rounded border border-outline-variant overflow-hidden">
<Thumb alt={`${l.sku} · ${l.name} (${l.presentation})`} product={l.product} />
</div>
) : null}
<div className="flex-1 min-w-0 flex flex-col justify-between">
<div>
<span className="font-label-sm text-label-sm text-secondary uppercase tracking-wider">
{l.sku}
</span>
<h2 className="font-headline-sm text-headline-sm text-on-surface mt-0.5 leading-tight">
{l.name}
</h2>
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{l.presentation}
</p>
</div>
<div className="mt-3 pt-2.5 border-t border-outline-variant text-right">
<p className="font-label-sm text-label-sm text-on-surface-variant tabular-nums">
{t("Qty")}
{" "}
{l.qty}
{" "}
{`× ${formatUSD(l.unitCents)}`}
</p>
<p className="font-title-md text-title-md text-on-surface tabular-nums">
{formatUSD(l.lineCents)}
</p>
</div>
</div>
</article>
))}
</section>
<section aria-label={t("Resumen del pedido")} className={`mt-2 ${CARD}`}>
<div className="flex items-center justify-between pb-3 border-b border-outline-variant">
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Resumen de Compra")}
</span>
<span className="font-label-sm text-label-sm text-secondary uppercase">
{t("USD")}
</span>
</div>
<div className="py-3.5 space-y-1.5">
<div className="flex items-baseline justify-between font-body-md text-body-md text-on-surface-variant">
<span>
{t("Subtotal ({n})", { n: order.units })}
</span>
<span className="tabular-nums text-on-surface">
{formatUSD(order.subtotalCents)}
</span>
</div>
<div className="flex items-baseline justify-between font-body-md text-body-md text-on-surface-variant">
<span>
{t("Envío")}
</span>
<span className="tabular-nums text-on-surface">
{formatUSD(order.shippingCents)}
</span>
</div>
{order.taxCents ? (
<div className="flex items-baseline justify-between font-body-md text-body-md text-on-surface-variant">
<span>
{t("Impuestos")}
</span>
<span className="tabular-nums text-on-surface">
{formatUSD(order.taxCents)}
</span>
</div>
) : null}
<p className="pt-1.5 font-title-md text-title-md text-on-surface">
{t("Total:")}
{" "}
<span className="tabular-nums">
{formatUSD(order.totalCents)}
</span>
</p>
</div>
</section>
<section aria-label={t("Dirección de entrega")} className={CARD}>
<p className="pb-3 border-b border-outline-variant font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Dirección de entrega")}
</p>
<div className="pt-3 font-body-md text-body-md text-on-surface space-y-1">
<p>
{order.customer.name}
</p>
<p className="text-on-surface-variant">
{[sh.line1, sh.line2].filter(Boolean).join(', ')}
{", "}
{`${sh.city}, ${sh.state} ${sh.zip}`}
</p>
<p className="text-on-surface-variant break-all">
{order.customer.email}
</p>
</div>
</section>
</main>
</div>
</div>
  );
}
