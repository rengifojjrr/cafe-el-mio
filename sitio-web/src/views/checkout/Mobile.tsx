'use client';
// Compra en móvil (vista derivada). Se construye con las piezas de la cesta móvil (08: cabecera con
// «volver», título con línea dorada, tarjetas de línea y resumen) y los campos del formulario mayorista
// móvil (06). Mismo estado que el escritorio (useCheckout).
 
import { useCart, useI18n } from '@/components/providers';
import { US_STATES } from '@/lib/forms';
import { href } from '@/lib/paths';
import { formatUSD } from '@/lib/products';
import { Thumb } from '../cart/parts';
import { type CheckoutField, checkoutErrorText, useCheckout } from './state';

export const bodyClass = "bg-surface-container-low text-on-surface antialiased min-h-screen flex justify-center";

const INPUT = "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150";
const INPUT_ERR = "w-full bg-surface-container-lowest border border-error rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150";
const LABEL = "block font-label-lg text-label-lg text-on-surface mb-1.5";
const BTN = "w-full bg-primary-container hover:bg-primary text-on-primary font-label-lg text-label-lg py-3.5 px-5 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed";
const LINK = "inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const CARD = "bg-surface border border-outline-variant rounded-lg p-4";

export default function CheckoutMobile() {
  const { t, lang } = useI18n();
  const { cart } = useCart();
  const c = useCheckout();
  const q = c.quote;
  const empty = q.lines.length === 0 && q.unavailable.length === 0;

  const field = (k: Exclude<CheckoutField, 'ageConfirm'>) => ({
    id: `m-co-${k}`,
    name: k,
    value: c.values[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => c.setValue(k, e.target.value),
    onBlur: () => c.blur(k),
    className: c.errors[k] ? INPUT_ERR : INPUT,
    'aria-invalid': c.errors[k] ? (true as const) : undefined,
    'aria-describedby': c.errors[k] ? `m-co-${k}-error` : undefined,
  });
  const err = (k: CheckoutField) =>
    c.errors[k] ? (
      <div className="flex items-start gap-1.5 mt-1.5 text-error" data-error-for={k} id={`m-co-${k}-error`}>
        <span className="material-symbols-outlined text-[16px] leading-5 shrink-0">
          {"error"}
        </span>
        <p className="font-body-md text-body-md">
          {checkoutErrorText(k, c.errors[k], c.values[k], t, q.minAge)}
        </p>
      </div>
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
<div className="w-full max-w-[390px] min-h-screen bg-surface-container-low flex flex-col">
<header className="sticky top-0 z-20 bg-surface-container-low px-4 pt-4 pb-3">
<div className="flex items-center justify-between">
<a aria-label={t("Volver a la cesta")} className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 py-1" href={href(lang, 'cart')}>
<span className="material-symbols-outlined text-[20px]">
{"arrow_back"}
</span>
<span className="font-label-lg text-label-lg">
{t("Cesta")}
</span>
</a>
<a className="font-label-sm text-label-sm text-secondary uppercase" href={href(lang, 'home')}>
{t("Tobacco National Company")}
</a>
</div>
<div className="mt-3 pb-3 border-b-2 border-secondary flex items-baseline justify-between">
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-primary">
{t("Compra")}
</h1>
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase" data-step={c.step}>
{c.step === 'details' ? t("Paso 1 de 3") : t("Paso 2 de 3")}
</span>
</div>
</header>

<main className="flex-1 px-4 pt-4 pb-8 flex flex-col gap-4">
{q.testMode ? (
<div className="p-3.5 bg-surface border border-secondary rounded-lg flex items-start gap-2.5" data-testid="test-mode-banner" role="note">
<span className="material-symbols-outlined text-secondary shrink-0">
{"science"}
</span>
<p className="font-body-md text-body-md text-on-surface-variant">
<strong className="block font-label-lg text-label-lg text-on-surface">
{t("MODO DE PRUEBA — no se cobra nada")}
</strong>
{t("El pago se simula en el entorno de prueba: no se usa ninguna tarjeta ni se mueve dinero real.")}
</p>
</div>
) : null}

{!empty && (!q.paymentAvailable || c.notice?.kind === 'payment_unavailable') ? (
<div className="p-3.5 bg-surface border border-error rounded-lg flex items-start gap-2.5" data-testid="payment-unavailable" role="alert">
<span className="material-symbols-outlined text-error shrink-0">
{"error"}
</span>
<div className="font-body-md text-body-md text-on-surface-variant">
<p className="font-label-lg text-label-lg text-on-surface">
{t("El pago en línea no está disponible en este momento.")}
</p>
<p className="mt-0.5">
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
<div className="p-3.5 bg-surface border border-error rounded-lg flex items-start gap-2.5" data-notice={c.notice.kind} role="alert">
<span className="material-symbols-outlined text-error shrink-0">
{c.notice.kind === 'price_changed' ? "sell" : "error"}
</span>
<div className="font-body-md text-body-md text-on-surface-variant">
{c.notice.kind === 'price_changed' ? (
<p>
<span className="block font-label-lg text-label-lg text-on-surface">
{t("El precio de su pedido cambió.")}
</span>
{t("Nuevo total: {total}. Revise el resumen y confirme de nuevo.", { total: formatUSD(c.notice.totalCents) })}
</p>
) : c.notice.kind === 'unavailable' ? (
<>
<p>
<span className="block font-label-lg text-label-lg text-on-surface">
{t("Algunas referencias ya no están disponibles:")}
</span>
<span className="tabular-nums">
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
<section className={`mt-2 ${CARD}`} data-testid="checkout-empty">
<div className="pb-3 border-b border-outline-variant">
<h2 className="font-headline-sm text-headline-sm text-on-surface leading-tight">
{t("Su cesta está vacía")}
</h2>
</div>
<p className="py-3.5 font-body-md text-body-md text-on-surface-variant">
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
</section>
) : c.step === 'details' ? (
<section aria-label={t("Contacto y entrega")} className={CARD}>
<div className="pb-3 mb-4 border-b border-outline-variant">
<h2 className="font-headline-sm text-headline-sm text-on-surface leading-tight">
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
<form className="space-y-4" method="post" noValidate onSubmit={c.toReview}>
<div>
<label className={LABEL} htmlFor="m-co-name">
{t("Nombre completo")}
{" "}
{req}
</label>
<input {...field('name')} autoComplete="name" required type="text" />
{err('name')}
</div>
<div>
<label className={LABEL} htmlFor="m-co-email">
{t("Correo electrónico")}
{" "}
{req}
</label>
<input {...field('email')} autoComplete="email" required type="email" />
{err('email')}
</div>
<div>
<label className={LABEL} htmlFor="m-co-phone">
{t("Teléfono")}
{" "}
{opt}
</label>
<input {...field('phone')} autoComplete="tel" placeholder={t("+1 (305) 555-0192")} type="tel" />
{err('phone')}
</div>
<p className="pt-4 border-t border-outline-variant font-label-sm text-label-sm uppercase text-secondary">
{t("Dirección de entrega")}
</p>
<div>
<label className={LABEL} htmlFor="m-co-line1">
{t("Dirección")}
{" "}
{req}
</label>
<input {...field('line1')} autoComplete="address-line1" placeholder={t("Calle y número")} required type="text" />
{err('line1')}
</div>
<div>
<label className={LABEL} htmlFor="m-co-line2">
{t("Apartamento, suite, etc.")}
{" "}
{opt}
</label>
<input {...field('line2')} autoComplete="address-line2" type="text" />
{err('line2')}
</div>
<div>
<label className={LABEL} htmlFor="m-co-city">
{t("Ciudad")}
{" "}
{req}
</label>
<input {...field('city')} autoComplete="address-level2" required type="text" />
{err('city')}
</div>
<div className="grid grid-cols-2 gap-3">
<div>
<label className={LABEL} htmlFor="m-co-state">
{t("Estado")}
{" "}
{req}
</label>
<select {...field('state')} autoComplete="address-level1" required>
<option disabled value="">
{t("Seleccione")}
</option>
{US_STATES.map(([code, name]) => (
<option key={code} value={code}>
{name}
</option>
))}
</select>
</div>
<div>
<label className={LABEL} htmlFor="m-co-zip">
{t("Código postal")}
{" "}
{req}
</label>
<input {...field('zip')} autoComplete="postal-code" inputMode="numeric" placeholder={t("Ej. 33172")} required type="text" />
</div>
</div>
{err('state')}
{err('zip')}
<div className="flex items-start gap-2 text-on-surface-variant">
<span className="material-symbols-outlined text-[16px] text-secondary leading-5">
{"local_shipping"}
</span>
<p className="font-label-sm text-label-sm">
{t("Por ahora enviamos a: {states}.", { states: allowed })}
</p>
</div>
<p className="pt-4 border-t border-outline-variant font-label-sm text-label-sm uppercase text-secondary">
{t("Edad")}
</p>
<div>
<label className={LABEL} htmlFor="m-co-dob">
{t("Fecha de nacimiento")}
{" "}
{req}
</label>
<input {...field('dob')} autoComplete="bday" required type="date" />
{err('dob')}
</div>
<div>
<label className="flex items-start gap-2.5 cursor-pointer" htmlFor="m-co-ageConfirm">
<input
  aria-describedby={c.errors.ageConfirm ? 'm-co-ageConfirm-error' : undefined}
  aria-invalid={c.errors.ageConfirm ? true : undefined}
  checked={c.values.ageConfirm}
  className="mt-0.5 rounded text-primary-container border-on-surface focus:ring-primary"
  id="m-co-ageConfirm"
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
<button aria-busy={c.phase === 'validating' || undefined} className="w-full bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg hover:bg-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 disabled:cursor-wait" disabled={c.phase !== 'idle'} type="submit">
{c.phase === 'validating' ? t("Comprobando…") : t("Continuar a la revisión")}
</button>
</div>
</form>
</section>
) : (
<>
<section aria-label={t("Revisión del pedido")} className="flex flex-col gap-3">
{q.lines.map((l) => {
  const p = cart.lines.find((x) => x.sku === l.sku)?.product;
  const presentation = c.presentationOf(l);
  return (
<article className="bg-surface border border-outline-variant rounded-lg p-3.5 flex gap-3.5" data-qty={l.qty} data-sku={l.sku} key={l.sku}>
{p ? (
<div className="w-20 h-24 flex-shrink-0 bg-surface-container rounded border border-outline-variant overflow-hidden">
<Thumb alt={`${l.sku} · ${l.name} (${presentation})`} product={p} />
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
{presentation}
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
  );
})}
</section>
<section aria-label={t("Entrega")} className={CARD}>
<div className="flex items-center justify-between pb-3 border-b border-outline-variant">
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Entrega")}
</span>
<button className="font-label-sm text-label-sm text-primary uppercase hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2" onClick={c.back} type="button">
{t("Editar datos")}
</button>
</div>
<div className="pt-3 font-body-md text-body-md text-on-surface space-y-1" data-testid="review-address">
<p>
{c.values.name}
</p>
<p className="text-on-surface-variant">
{c.values.email}
{c.values.phone ? ` · ${c.values.phone}` : ''}
</p>
<p className="text-on-surface-variant">
{[c.values.line1, c.values.line2].filter(Boolean).join(', ')}
{", "}
{`${c.values.city}, ${c.values.state.toUpperCase()} ${c.values.zip}`}
</p>
</div>
</section>
</>
)}

{!empty ? (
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
{t("Subtotal ({n})", { n: q.units })}
</span>
<span className="tabular-nums text-on-surface" data-testid="checkout-subtotal">
{formatUSD(q.subtotalCents)}
</span>
</div>
<div className="flex items-baseline justify-between font-body-md text-body-md text-on-surface-variant">
<span>
{t("Envío")}
</span>
<span className="tabular-nums text-on-surface" data-testid="checkout-shipping">
{formatUSD(q.shippingCents)}
</span>
</div>
<p className="pt-1.5 font-title-md text-title-md text-on-surface">
{t("Total:")}
{" "}
<span className="tabular-nums" data-testid="checkout-total">
{formatUSD(q.totalCents)}
</span>
</p>
</div>
{c.step === 'review' && q.manual ? (
<p className="mb-4 font-body-md text-body-md text-on-surface-variant" data-testid="manual-order-note">
{t("No se cobra nada en línea. Al confirmar, el pedido queda registrado y nuestro equipo le contacta para confirmar la entrega y la forma de pago.")}
</p>
) : null}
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
<div className="mt-3 pt-3 border-t border-outline-variant flex items-center justify-center gap-2 text-on-surface-variant">
<span className="material-symbols-outlined text-[16px] text-secondary">
{"local_shipping"}
</span>
<span className="font-label-sm text-label-sm">
{t("Despacho directo desde Doral, FL")}
</span>
</div>
</section>
) : null}
</main>
</div>
</div>
  );
}
