'use client';
// Compra en escritorio (vista derivada: no hay pantalla de compra en el export). Se construye con las
// piezas ya visibles: cabecera, título, tabla y resumen de la cesta (08) y los campos del formulario
// mayorista de escritorio (06). Paso 1: contacto, entrega y edad; paso 2: revisión y confirmación;
// paso 3: el pago (entorno de prueba u Odoo) al que redirige el servidor.
 
import { useI18n } from '@/components/providers';
import { US_STATES } from '@/lib/forms';
import { href } from '@/lib/paths';
import { formatUSD } from '@/lib/products';
import { useCart } from '@/components/providers';
import { CartFooterDesktop, CartHeaderDesktop, Thumb } from '../cart/parts';
import { type CheckoutField, checkoutErrorText, useCheckout } from './state';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col";

const INPUT = "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-0 focus:outline-2 focus:outline-primary focus:outline-offset-2";
const INPUT_ERR = "w-full bg-surface-container-lowest border border-error rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-error focus:ring-0 focus:outline-2 focus:outline-error focus:outline-offset-2";
const LABEL = "block font-label-lg text-label-lg text-on-surface mb-1.5";
const BTN = "w-full bg-primary-container hover:bg-primary text-surface-container-low font-label-lg text-label-lg py-3.5 px-5 rounded-lg flex items-center justify-center gap-2 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed";
const LINK = "inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";

export default function CheckoutDesktop() {
  const { t, lang } = useI18n();
  const { cart } = useCart();
  const c = useCheckout();
  const q = c.quote;
  const empty = q.lines.length === 0 && q.unavailable.length === 0;
  const stepN = c.step === 'details' ? 1 : 2;

  const field = (k: Exclude<CheckoutField, 'ageConfirm'>) => ({
    id: `d-co-${k}`,
    name: k,
    value: c.values[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => c.setValue(k, e.target.value),
    onBlur: () => c.blur(k),
    className: c.errors[k] ? INPUT_ERR : INPUT,
    'aria-invalid': c.errors[k] ? (true as const) : undefined,
    'aria-describedby': c.errors[k] ? `d-co-${k}-error` : undefined,
  });
  const err = (k: CheckoutField) =>
    c.errors[k] ? (
      <p className="mt-1.5 flex items-center gap-1 font-body-md text-body-md text-error" data-error-for={k} id={`d-co-${k}-error`}>
        {" "}
        <span className="material-symbols-outlined text-[16px]">
          {"error"}
        </span>
        {" "}
        <span>
          {checkoutErrorText(k, c.errors[k], c.values[k], t, q.minAge)}
        </span>
        {" "}
      </p>
    ) : null;
  const req = (
    <span className="text-error">
      {"*"}
    </span>
  );
  const opt = (
    <span className="font-body-md text-on-surface-variant font-normal">
      {t("(Opcional)")}
    </span>
  );
  const allowed = q.allowedStates.map((s) => US_STATES.find(([code]) => code === s)?.[1] ?? s).join(', ');

  return (
<div className={bodyClass}>
<CartHeaderDesktop />
<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-12">
<div className="pb-6 mb-8 border-b-2 border-secondary flex flex-col sm:flex-row sm:items-end justify-between gap-4">
<div>
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest mb-1" data-step={c.step}>
{stepN === 1 ? t("Paso 1 de 3 · Contacto y entrega") : t("Paso 2 de 3 · Revisión")}
</p>
<h1 className="font-headline-lg text-headline-lg text-on-surface">
{t("Compra")}
</h1>
</div>
<a className={LINK} href={href(lang, 'cart')}>
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
{t("Volver a la cesta")}
</a>
</div>

{q.testMode ? (
<div className="mb-6 p-3.5 bg-surface-container-low border border-secondary rounded flex items-start gap-3" data-testid="test-mode-banner" role="note">
<span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
{"science"}
</span>
<p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
<strong className="font-label-lg text-label-lg text-on-surface">
{t("MODO DE PRUEBA — no se cobra nada")}
</strong>
{" "}
{t("El pago se simula en el entorno de prueba: no se usa ninguna tarjeta ni se mueve dinero real.")}
</p>
</div>
) : null}

{!empty && (!q.paymentAvailable || c.notice?.kind === 'payment_unavailable') ? (
<div className="mb-6 p-3.5 bg-surface-container-lowest border border-error rounded flex items-start gap-3" data-testid="payment-unavailable" role="alert">
<span className="material-symbols-outlined text-error text-[20px] shrink-0 mt-0.5">
{"error"}
</span>
<div className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
<p className="font-label-lg text-label-lg text-on-surface">
{t("El pago en línea no está disponible en este momento.")}
</p>
<p>
{t("Su cesta y sus datos se conservan. Puede enviarnos el pedido como consulta y nuestro equipo le responderá.")}
</p>
<a className={`${LINK} mt-2`} href={c.inquiryHref}>
<span>
{t("Consultar el pedido")}
</span>
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
</a>
</div>
</div>
) : null}

{c.notice && c.notice.kind !== 'payment_unavailable' ? (
<div className="mb-6 p-3.5 bg-surface-container-lowest border border-error rounded flex items-start gap-3" data-notice={c.notice.kind} role="alert">
<span className="material-symbols-outlined text-error text-[20px] shrink-0 mt-0.5">
{c.notice.kind === 'price_changed' ? "sell" : "error"}
</span>
<div className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
{c.notice.kind === 'price_changed' ? (
<p>
<span className="font-label-lg text-label-lg text-on-surface">
{t("El precio de su pedido cambió.")}
</span>
{" "}
{t("Nuevo total: {total}. Revise el resumen y confirme de nuevo.", { total: formatUSD(c.notice.totalCents) })}
</p>
) : c.notice.kind === 'unavailable' ? (
<>
<p>
<span className="font-label-lg text-label-lg text-on-surface">
{t("Algunas referencias ya no están disponibles:")}
</span>
{" "}
<span className="tabular-nums" data-testid="unavailable-skus">
{c.notice.skus.join(', ')}
</span>
</p>
<a className={`${LINK} mt-2`} href={href(lang, 'cart')}>
{t("Revisar la cesta")}
</a>
</>
) : c.notice.kind === 'cart_empty' ? (
<>
<p className="font-label-lg text-label-lg text-on-surface">
{t("Su cesta está vacía.")}
</p>
<a className={`${LINK} mt-2`} href={href(lang, 'catalog')}>
{t("Volver al catálogo")}
</a>
</>
) : (
<p>
{t("No pudimos completar la operación. Inténtelo de nuevo; no se creará un pedido duplicado.")}
</p>
)}
</div>
</div>
) : null}

{empty ? (
<section className="max-w-xl" data-testid="checkout-empty">
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
<h2 className="font-headline-sm text-headline-sm text-on-surface pb-3 border-b border-outline-variant mb-5">
{t("Su cesta está vacía")}
</h2>
<p className="font-body-md text-body-md text-on-surface-variant mb-5">
{t("Explore el catálogo y añada las referencias que desee para preparar su pedido.")}
</p>
<a className={BTN} href={href(lang, 'catalog')}>
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
<span>
{t("Volver al catálogo")}
</span>
</a>
</div>
</section>
) : (
<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
<section aria-label={c.step === 'details' ? t("Contacto y entrega") : t("Revisión del pedido")} className="lg:col-span-8">
{c.step === 'details' ? (
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 md:p-8 lg:p-10">
<div className="border-b border-outline-variant pb-5 mb-6">
<p className="font-label-sm text-label-sm uppercase text-secondary">
{t("Contacto y entrega")}
</p>
<h2 className="font-headline-md text-headline-md text-on-surface mt-1">
{t("Datos del comprador")}
</h2>
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{t("Los campos marcados con")}
{" "}
<span className="text-error font-semibold">
{"*"}
</span>
{" "}
{t("son obligatorios.")}
</p>
</div>
<form className="space-y-5" method="post" noValidate onSubmit={c.toReview}>
<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
<div>
<label className={LABEL} htmlFor="d-co-name">
{t("Nombre completo")}
{" "}
{req}
</label>
<input {...field('name')} autoComplete="name" required type="text" />
{err('name')}
</div>
<div>
<label className={LABEL} htmlFor="d-co-email">
{t("Correo electrónico")}
{" "}
{req}
</label>
<input {...field('email')} autoComplete="email" required type="email" />
{err('email')}
</div>
</div>
<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
<div>
<label className={LABEL} htmlFor="d-co-phone">
{t("Teléfono")}
{" "}
{opt}
</label>
<input {...field('phone')} autoComplete="tel" placeholder={t("+1 (000) 000-0000")} type="tel" />
{err('phone')}
</div>
</div>

<div className="pt-5 border-t border-outline-variant">
<p className="font-label-sm text-label-sm uppercase text-secondary">
{t("Dirección de entrega")}
</p>
</div>
<div>
<label className={LABEL} htmlFor="d-co-line1">
{t("Dirección")}
{" "}
{req}
</label>
<input {...field('line1')} autoComplete="address-line1" placeholder={t("Calle y número")} required type="text" />
{err('line1')}
</div>
<div>
<label className={LABEL} htmlFor="d-co-line2">
{t("Apartamento, suite, etc.")}
{" "}
{opt}
</label>
<input {...field('line2')} autoComplete="address-line2" type="text" />
{err('line2')}
</div>
<div className="grid grid-cols-1 md:grid-cols-3 gap-5">
<div>
<label className={LABEL} htmlFor="d-co-city">
{t("Ciudad")}
{" "}
{req}
</label>
<input {...field('city')} autoComplete="address-level2" required type="text" />
{err('city')}
</div>
<div>
<label className={LABEL} htmlFor="d-co-state">
{t("Estado")}
{" "}
{req}
</label>
<select {...field('state')} autoComplete="address-level1" required>
<option disabled value="">
{t("Seleccione un estado")}
</option>
{US_STATES.map(([code, name]) => (
<option key={code} value={code}>
{name}
</option>
))}
</select>
{err('state')}
</div>
<div>
<label className={LABEL} htmlFor="d-co-zip">
{t("Código postal")}
{" "}
{req}
</label>
<input {...field('zip')} autoComplete="postal-code" inputMode="numeric" placeholder={t("Ej. 33172")} required type="text" />
{err('zip')}
</div>
</div>
<div className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex items-start gap-3">
<span className="material-symbols-outlined text-secondary text-[20px] mt-0.5">
{"local_shipping"}
</span>
<p className="font-body-md text-body-md text-on-surface-variant">
{t("Por ahora enviamos a: {states}.", { states: allowed })}
</p>
</div>

<div className="pt-5 border-t border-outline-variant">
<p className="font-label-sm text-label-sm uppercase text-secondary">
{t("Edad")}
</p>
</div>
<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
<div>
<label className={LABEL} htmlFor="d-co-dob">
{t("Fecha de nacimiento")}
{" "}
{req}
</label>
<input {...field('dob')} autoComplete="bday" required type="date" />
{err('dob')}
</div>
</div>
<div>
<label className="flex items-start gap-2.5 cursor-pointer" htmlFor="d-co-ageConfirm">
<input
  aria-describedby={c.errors.ageConfirm ? 'd-co-ageConfirm-error' : undefined}
  aria-invalid={c.errors.ageConfirm ? true : undefined}
  checked={c.values.ageConfirm}
  className="mt-0.5 rounded text-primary-container border-on-surface focus:ring-primary"
  id="d-co-ageConfirm"
  name="ageConfirm"
  onChange={(e) => c.setValue('ageConfirm', e.target.checked)}
  required
  type="checkbox"
/>
<span className="font-body-md text-body-md text-on-surface">
{t("Confirmo que tengo {age} años o más.", { age: q.minAge })}
{" "}
{req}
</span>
</label>
{err('ageConfirm')}
</div>
<div className="pt-2">
<button aria-busy={c.phase === 'validating' || undefined} className="w-full sm:w-auto bg-primary-container hover:bg-primary text-surface-container-low font-label-lg text-label-lg px-6 py-3 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 disabled:cursor-wait" disabled={c.phase !== 'idle'} type="submit">
{c.phase === 'validating' ? t("Comprobando…") : t("Continuar a la revisión")}
</button>
</div>
</form>
</div>
) : (
<>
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
{q.lines.map((l) => {
  const p = cart.lines.find((x) => x.sku === l.sku)?.product;
  const presentation = c.presentationOf(l);
  return (
<tr data-qty={l.qty} data-sku={l.sku} key={l.sku}>
<td className="py-5 px-5">
<div className="flex items-center gap-4">
{p ? (
<div className="w-24 h-16 shrink-0 bg-surface-container border border-outline-variant rounded overflow-hidden">
<Thumb alt={`${l.sku} · ${l.name} (${presentation})`} product={p} />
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
{presentation}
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
  );
})}
</tbody>
</table>
</div>
</div>
<div className="mt-5 bg-surface border border-outline-variant rounded-lg p-6 space-y-4">
<div className="flex items-center justify-between gap-4">
<p className="font-label-sm text-label-sm uppercase text-secondary">
{t("Entrega")}
</p>
<button className={LINK} onClick={c.back} type="button">
<span className="material-symbols-outlined text-[18px]">
{"edit"}
</span>
<span>
{t("Editar datos")}
</span>
</button>
</div>
<div className="space-y-2.5 font-body-md text-body-md text-on-surface" data-testid="review-address">
<div className="flex items-start gap-3">
<span className="material-symbols-outlined text-on-surface-variant text-[18px] mt-0.5">
{"person"}
</span>
<span>
{c.values.name}
{" · "}
{c.values.email}
{c.values.phone ? ` · ${c.values.phone}` : ''}
</span>
</div>
<div className="flex items-start gap-3">
<span className="material-symbols-outlined text-on-surface-variant text-[18px] mt-0.5">
{"location_on"}
</span>
<span>
{[c.values.line1, c.values.line2].filter(Boolean).join(', ')}
{", "}
{`${c.values.city}, ${c.values.state.toUpperCase()} ${c.values.zip}`}
</span>
</div>
</div>
</div>
<div className="mt-5 flex items-center justify-between">
<a className={LINK} href={href(lang, 'cart')}>
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
{t("Volver a la cesta")}
</a>
</div>
</>
)}
</section>

<aside aria-label={t("Resumen del pedido")} className="lg:col-span-4">
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
<h2 className="font-headline-sm text-headline-sm text-on-surface pb-3 border-b border-outline-variant mb-5">
{t("Resumen del Pedido")}
</h2>
<div className="space-y-3 pb-5 border-b border-outline-variant">
<div className="flex items-baseline justify-between">
<span className="font-body-md text-body-md text-on-surface-variant">
{t("Subtotal ({n})", { n: q.units })}
</span>
<span className="font-body-md text-body-md text-on-surface tabular-nums" data-testid="checkout-subtotal">
{formatUSD(q.subtotalCents)}
</span>
</div>
<div className="flex items-baseline justify-between">
<span className="font-body-md text-body-md text-on-surface-variant">
{t("Envío")}
</span>
<span className="font-body-md text-body-md text-on-surface tabular-nums" data-testid="checkout-shipping">
{formatUSD(q.shippingCents)}
</span>
</div>
<div className="flex items-baseline justify-between pt-1">
<span className="font-body-lg text-body-lg text-on-surface font-medium">
{t("Total:")}
</span>
<span className="font-headline-md text-headline-md text-on-surface tabular-nums" data-testid="checkout-total">
{formatUSD(q.totalCents)}
</span>
</div>
</div>
<div className="my-5 p-3.5 bg-surface-container-low border border-outline-variant rounded flex items-start gap-3">
<span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
{"verified_user"}
</span>
<p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
{c.step === 'details'
  ? t("Verificamos la edad y el destino antes de confirmar. El importe final lo calcula el servidor con los precios vigentes.")
  : q.manual
    ? t("No se cobra nada en línea. Al confirmar, el pedido queda registrado y nuestro equipo le contacta para confirmar la entrega y la forma de pago.")
    : q.testMode
      ? t("Al confirmar, el pedido se registra y pasa al entorno de pago de prueba. No se cobra nada.")
      : t("Al confirmar, el pedido se registra y pasa al pago seguro.")}
</p>
</div>
{c.step === 'review' ? (
<button aria-busy={c.phase === 'submitting' || c.phase === 'redirecting' || undefined} className={BTN} data-testid="confirm-order" disabled={!c.canConfirm} onClick={() => void c.confirm()} type="button">
<span>
{c.phase === 'submitting' || c.phase === 'redirecting' ? t("Confirmando…") : c.notice?.kind === 'price_changed' ? t("Confirmar con el nuevo total") : q.manual ? t("Confirmar pedido") : t("Confirmar y pagar")}
</span>
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
</button>
) : null}
</div>
</aside>
</div>
)}
</main>
<CartFooterDesktop />
</div>
  );
}
