'use client';
// Vista de escritorio de «Para Mayoristas y Solicitud» (06), a partir del export
// design-reference/export/06._para_mayoristas_y_solicitud_escritorio/code.html: mismo DOM y clases,
// con enlaces reales, contacto de SITE y el formulario conectado a /api/requests (useWholesaleForm).
/* eslint-disable */
import { CartCount, LangLink } from '@/components/shared';
import { useCart, useI18n } from '@/components/providers';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { type Interest, type WholesaleField, useWholesaleForm, wholesaleErrorText } from './form';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col";

const INPUT = "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-0 focus:outline-2 focus:outline-primary focus:outline-offset-2";
const INPUT_ERR = "w-full bg-surface-container-lowest border border-error rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-error focus:ring-0 focus:outline-2 focus:outline-error focus:outline-offset-2";
const SELECT = "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface focus:border-primary focus:ring-0 focus:outline-2 focus:outline-primary focus:outline-offset-2";
const SELECT_ERR = "w-full bg-surface-container-lowest border border-error rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface focus:border-error focus:ring-0 focus:outline-2 focus:outline-error focus:outline-offset-2";

const NAV = "font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const FOOT = "font-label-sm text-label-sm text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";

/** Tipos de negocio del diseño de escritorio (el valor que recibe el equipo comercial va en español). */
const BUSINESS_TYPES = ["Tienda de puros", "Tabaquería", "Cigar Lounge", "Distribuidor"] as const;

export default function WholesaleDesktop() {
  const { t, lang } = useI18n();
  const f = useWholesaleForm();
  const { cart } = useCart();
  const other = lang === 'es' ? 'en' : 'es';

  const field = (k: WholesaleField) => ({
    id: `d-${k}`,
    name: k,
    value: f.values[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => f.setValue(k, e.target.value),
    onBlur: () => f.blur(k),
    'aria-invalid': f.error(k) ? (true as const) : undefined,
    'aria-describedby': f.error(k) ? `d-${k}-error` : undefined,
  });
  const err = (k: WholesaleField) =>
    f.error(k) ? (
      <p className="mt-1.5 flex items-center gap-1 font-body-md text-body-md text-error" id={`d-${k}-error`}>
        {" "}
        <span className="material-symbols-outlined text-[16px]">
          {"error"}
        </span>
        {" "}
        <span>
          {wholesaleErrorText(k, f.error(k), t, 'd')}
        </span>
        {" "}
      </p>
    ) : null;
  const interestOption = (value: Exclude<Interest, ''>, label: string) => {
    const checked = f.values.interest === value;
    const invalid = Boolean(f.error('interest'));
    return (
      <label className={checked ? "flex items-center gap-2.5 border border-primary-container bg-surface-container-low rounded-lg px-3.5 py-2.5 cursor-pointer" : `flex items-center gap-2.5 border ${invalid ? 'border-error' : 'border-outline-variant'} rounded-lg px-3.5 py-2.5 cursor-pointer hover:border-primary transition-colors duration-150`}>
        {" "}
        <input
          className="text-primary-container border-on-surface focus:ring-primary"
          name="interest"
          type="radio"
          value={value}
          checked={checked}
          onChange={() => f.setValue('interest', value)}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? 'd-interest-error' : undefined}
        />
        {" "}
        <span className={checked ? "font-body-md text-body-md text-on-surface font-medium" : "font-body-md text-body-md text-on-surface"}>
          {label}
        </span>
        {" "}
      </label>
    );
  };

  return (
<div className={bodyClass}>
{" "}
{" "}
<header className="tema-marino bg-surface sticky top-0 z-30 w-full">
{" "}
<div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-20">
{" "}
<div className="flex items-center gap-10">
{" "}
<a className="font-headline-md text-headline-md font-bold tracking-tight text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</a>
{" "}
<nav aria-label={t("Navegación principal")} className="hidden md:flex items-center gap-7">
{" "}
<a className={NAV} href={href(lang, 'catalog')}>
{t("Catalog")}
</a>
{" "}
<a className={NAV} href={href(lang, 'brands')}>
{t("Brands")}
</a>
{" "}
<a aria-current="page" className="font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
{t("Wholesale")}
</a>
{" "}
<a className={NAV} href={href(lang, 'company')}>
{t("Company")}
</a>
{" "}
<a className={NAV} href={contactHref(lang)}>
{t("Contact")}
</a>
{" "}
</nav>
{" "}
</div>
{" "}
<div className="flex items-center gap-5">
{" "}
<LangLink to={other} ariaLabel={t("Cambiar idioma")} className="hidden sm:inline-flex font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150">
{t("ES / EN")}
</LangLink>
{" "}
<a className="hidden sm:inline-flex font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
{t("Account")}
</a>
{" "}
<div className="flex items-center gap-3">
{" "}
<a aria-label={t("Buscar")} className="p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
{" "}
<span className="material-symbols-outlined text-[20px]">
{"search"}
</span>
{" "}
</a>
{" "}
<a aria-label={t("Cesta")} className="relative p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
{" "}
<span className="material-symbols-outlined text-[20px]">
{"shopping_cart"}
</span>
{" "}
<CartCount className={`absolute -top-0.5 -right-0.5 bg-primary-container text-on-primary font-label-sm text-label-sm w-4 h-4 rounded-full flex items-center justify-center tabular-nums${cart.units ? '' : ' hidden'}`} />
</a>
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
<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-12 lg:py-16">
{" "}
<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
{" "}
{" "}
<section className="lg:col-span-5 space-y-8">
{" "}
<div className="space-y-4">
{" "}
<p className="font-label-sm text-label-sm uppercase text-secondary tracking-widest">
{" "}
{t("Programa Mayorista B2B")}
{" "}
</p>
{" "}
<h1 className="font-display-lg text-display-lg text-on-surface">
{" "}
{t("Para Mayoristas y Solicitud")}
{" "}
</h1>
{" "}
<div className="w-16 border-b-2 border-secondary">
</div>
{" "}
<p className="font-body-lg text-body-lg text-on-surface-variant pt-2">
{" "}
{t("Tobacco National Company abastece a tiendas de puros, tabaquerías, cigar lounges y distribuidores autorizados con")}
{" "}
<strong className="font-semibold text-on-surface">
{t("mazos y puros premium hechos a mano en Nicaragua")}
</strong>
{t(", respaldados por inventario constante en Doral, Florida.")}
{" "}
</p>
{" "}
</div>
{" "}
{" "}
<div className="border-t border-outline-variant">
{" "}
<div className="py-4 border-b border-outline-variant flex items-start gap-3">
{" "}
<span className="material-symbols-outlined text-secondary text-[20px] mt-0.5">
{"inventory_2"}
</span>
{" "}
<div>
{" "}
<h2 className="font-title-md text-title-md text-on-surface">
{t("Mazos y Puros Premium")}
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{" "}
{t("Selecciones en mazos y cajas de presentación para vitrinas comerciales y humidores de lounge.")}
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
<div className="py-4 border-b border-outline-variant flex items-start gap-3">
{" "}
<span className="material-symbols-outlined text-secondary text-[20px] mt-0.5">
{"local_shipping"}
</span>
{" "}
<div>
{" "}
<h2 className="font-title-md text-title-md text-on-surface">
{t("Despacho desde Doral, FL")}
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{" "}
{t("Logística directa para pedidos recurrentes, reposición semanal y envíos nacionales e internacionales.")}
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
<div className="py-4 border-b border-outline-variant flex items-start gap-3">
{" "}
<span className="material-symbols-outlined text-secondary text-[20px] mt-0.5">
{"verified"}
</span>
{" "}
<div>
{" "}
<h2 className="font-title-md text-title-md text-on-surface">
{t("Atención Comercial Directa")}
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{" "}
{t("Asesoría personalizada en vitolas, mezclas y rotación de inventario según el perfil de su clientela.")}
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
</div>
{" "}
{" "}
<div className="bg-surface border border-outline-variant rounded-lg p-6 space-y-4">
{" "}
<p className="font-label-sm text-label-sm uppercase text-secondary">
{" "}
{t("Contacto Directo")}
{" "}
</p>
{" "}
<div className="space-y-2.5 font-body-md text-body-md text-on-surface">
{" "}
<div className="flex items-start gap-3">
{" "}
<span className="material-symbols-outlined text-on-surface-variant text-[18px] mt-0.5">
{"location_on"}
</span>
{" "}
<a className="hover:text-primary transition-colors duration-150" href={SITE.mapHref} rel="noopener noreferrer" target="_blank">
{`${SITE.street}, ${SITE.city}, ${SITE.region} ${SITE.zip}`}
</a>
{" "}
</div>
{" "}
<div className="flex items-center gap-3">
{" "}
<span className="material-symbols-outlined text-on-surface-variant text-[18px]">
{"call"}
</span>
{" "}
<a className="hover:text-primary transition-colors duration-150" href={SITE.phoneHref}>
{SITE.phoneDisplay}
</a>
{" "}
</div>
{" "}
<div className="flex items-center gap-3">
{" "}
<span className="material-symbols-outlined text-on-surface-variant text-[18px]">
{"mail"}
</span>
{" "}
<a className="hover:text-primary transition-colors duration-150" href={SITE.emailHref}>
{SITE.email}
</a>
{" "}
</div>
{" "}
</div>
{" "}
<div className="pt-3 border-t border-outline-variant">
{" "}
<a className="inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary-container hover:text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={`${href(lang, 'company', undefined, { topic: 'personalizacion' })}#contacto`}>
{" "}
<span>
{t("Consultar personalización")}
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
</div>
{" "}
</section>
{" "}
{" "}
<section className="lg:col-span-7" id="d-solicitud-form">
{" "}
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 md:p-8 lg:p-10">
{" "}
<div className="border-b border-outline-variant pb-5 mb-6">
{" "}
<p className="font-label-sm text-label-sm uppercase text-secondary">
{" "}
{t("Registro Comercial")}
{" "}
</p>
{" "}
<h2 className="font-headline-md text-headline-md text-on-surface mt-1">
{" "}
{t("Solicitar cuenta mayorista")}
{" "}
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{" "}
{t("Complete los datos de su negocio. Los campos marcados con")}
{" "}
<span className="text-error font-semibold">
{"*"}
</span>
{" "}
{t("son obligatorios.")}
{" "}
</p>
{" "}
</div>
{" "}
{f.done ? (
<div className="space-y-5" data-status={f.state.status ?? undefined} data-testid="wholesale-success">
{" "}
<div aria-live="polite" className="border border-secondary bg-surface rounded-lg p-4 flex items-start gap-3" id="d-form-success" role="status">
{" "}
<span className="material-symbols-outlined text-secondary text-[20px] mt-0.5 shrink-0">
{f.state.status === 'notified' ? "check_circle" : "schedule"}
</span>
{" "}
<div>
{" "}
<p className="font-label-lg text-label-lg text-on-surface">
{f.state.status === 'notified' ? t("Solicitud recibida") : t("Solicitud registrada")}
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{t("Referencia:")}
{" "}
<span className="font-medium text-on-surface tabular-nums" data-testid="request-ref">
{f.state.ref}
</span>
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{f.state.status === 'notified'
  ? t("Su solicitud quedó registrada y nuestro equipo comercial ya fue notificado. Revisará su información y se pondrá en contacto con usted.")
  : t("Su solicitud quedó registrada. El aviso a nuestro equipo comercial está pendiente y se enviará automáticamente; no es necesario volver a enviarla.")}
</p>
{" "}
</div>
{" "}
</div>
{" "}
<div className="pt-2">
{" "}
<button className="inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary-container hover:text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" onClick={f.newForm} type="button">
{" "}
<span>
{t("Enviar otra solicitud")}
</span>
{" "}
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
{" "}
</button>
{" "}
</div>
{" "}
</div>
) : (
<form className="space-y-5" method="post" noValidate onSubmit={f.onSubmit}>
{" "}
<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="d-name">
{" "}
{t("Nombre")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</label>
{" "}
<input className={f.error('name') ? INPUT_ERR : INPUT} {...field('name')} autoComplete="name" placeholder={t("Ej. Carlos Mendoza")} required type="text" />
{" "}
{err('name')}
</div>
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="d-company">
{" "}
{t("Empresa")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</label>
{" "}
<input className={f.error('company') ? INPUT_ERR : INPUT} {...field('company')} autoComplete="organization" placeholder={t("Nombre comercial o razón social")} required type="text" />
{" "}
{err('company')}
</div>
{" "}
</div>
{" "}
<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="d-businessType">
{" "}
{t("Tipo de negocio")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</label>
{" "}
<select className={f.error('businessType') ? SELECT_ERR : SELECT} {...field('businessType')} required>
{" "}
<option disabled value="">
{t("Seleccionar categoría")}
</option>
{" "}
{BUSINESS_TYPES.map((b) => (
<option key={b} value={b}>
{t(b)}
</option>
))}
{" "}
</select>
{" "}
{err('businessType')}
</div>
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="d-email">
{" "}
{t("Email comercial")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</label>
{" "}
<input className={f.error('email') ? INPUT_ERR : INPUT} {...field('email')} autoComplete="email" placeholder={t("Ej. compras@empresa.com")} required type="email" />
{" "}
{err('email')}
</div>
{" "}
</div>
{" "}
<div className="grid grid-cols-1 md:grid-cols-2 gap-5">
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="d-region">
{" "}
{t("Estado / País")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</label>
{" "}
<input className={f.error('region') ? INPUT_ERR : INPUT} {...field('region')} placeholder={t("Ej. Florida, EE. UU.")} required type="text" />
{" "}
{err('region')}
</div>
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="d-phone">
{" "}
{t("Teléfono")}
{" "}
<span className="font-body-md text-on-surface-variant font-normal">
{t("(Opcional)")}
</span>
{" "}
</label>
{" "}
<input className={f.error('phone') ? INPUT_ERR : INPUT} {...field('phone')} autoComplete="tel" placeholder={t("+1 (000) 000-0000")} type="tel" />
{" "}
{err('phone')}
</div>
{" "}
</div>
{" "}
{" "}
<div>
{" "}
<span className="block font-label-lg text-label-lg text-on-surface mb-2" id="d-interest-label">
{" "}
{t("Línea de interés")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</span>
{" "}
<div aria-describedby={f.error('interest') ? 'd-interest-error' : undefined} aria-labelledby="d-interest-label" aria-required="true" className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup">
{" "}
{interestOption('mazos', t("Mazos"))}
{" "}
{interestOption('premium', t("Puros premium"))}
{" "}
{interestOption('ambos', t("Ambos"))}
{" "}
</div>
{" "}
{err('interest')}
</div>
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="d-message">
{" "}
{t("Mensaje")}
{" "}
<span className="font-body-md text-on-surface-variant font-normal">
{t("(Opcional)")}
</span>
{" "}
</label>
{" "}
<textarea className={f.error('message') ? INPUT_ERR : INPUT} {...field('message')} placeholder={t("Indique volumen estimado, marcas de interés o comentarios adicionales.")} rows={3}>
</textarea>
{" "}
{err('message')}
</div>
{" "}
{" "}
<div className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex items-start gap-3">
{" "}
<span className="material-symbols-outlined text-secondary text-[20px] mt-0.5">
{"info"}
</span>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant">
{" "}
{t("Todas las solicitudes de cuenta mayorista son revisadas manualmente por nuestro equipo comercial. El envío de este formulario no otorga crédito ni descuentos automáticos.")}
{" "}
</p>
{" "}
</div>
{" "}
{f.state.phase === 'error' && f.state.network ? (
<div className="border border-error bg-surface rounded-lg p-4 flex items-start gap-3" role="alert">
{" "}
<span className="material-symbols-outlined text-error text-[20px] mt-0.5 shrink-0">
{"error"}
</span>
{" "}
<p className="font-body-md text-body-md text-error">
{t("No pudimos enviar la solicitud. Revise su conexión e inténtelo de nuevo; no se registrará dos veces.")}
</p>
{" "}
</div>
) : null}
{" "}
<div className="pt-2">
{" "}
<button aria-busy={f.submitting || undefined} className="w-full sm:w-auto bg-primary-container hover:bg-primary-hover text-surface-container-low font-label-lg text-label-lg px-6 py-3 rounded-lg focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 disabled:cursor-wait" disabled={f.submitting} type="submit">
{" "}
{f.submitting ? t("Enviando…") : t("Enviar solicitud")}
{" "}
</button>
{" "}
</div>
{" "}
</form>
)}
{" "}
</div>
{" "}
</section>
{" "}
</div>
{" "}
</main>
{" "}
{" "}
<footer className="tema-marino bg-surface-container-low border-t border-outline-variant mt-auto">
{" "}
<div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10">
{" "}
<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-8 border-b border-outline-variant">
{" "}
<a className="font-headline-sm text-headline-sm text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</a>
{" "}
<nav aria-label={t("Navegación del pie")} className="flex flex-wrap gap-x-6 gap-y-2">
{" "}
<a className={FOOT} href={href(lang, 'catalog')}>
{t("Catalog")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'brands')}>
{t("Brands")}
</a>
{" "}
<a aria-current="page" className="font-label-sm text-label-sm text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
{t("Wholesale")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'company')}>
{t("Company")}
</a>
{" "}
<a className={FOOT} href={contactHref(lang)}>
{t("Contact")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'privacy')}>
{t("Privacy Policy")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'terms')}>
{t("Terms of Service")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'cookies')}>
{t("Cookie Policy")}
</a>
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
{t("© TOBACCO NATIONAL & COMPANY LLC • Doral, FL • Phone & Email Support")}
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
</footer>
{" "}
</div>
  );
}
