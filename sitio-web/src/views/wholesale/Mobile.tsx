'use client';
// Vista móvil de «Para Mayoristas» (06), a partir del export
// design-reference/export/06._para_mayoristas_y_solicitud_m_vil/code.html: mismo DOM y clases, con el
// menú lateral, los enlaces reales y el formulario conectado a /api/requests (useWholesaleForm).
// Cambios de datos: teléfono opcional, ninguna línea de interés marcada de inicio, sin correo de ejemplo
// ni error fijo, y las cifras no confirmadas (pedido mínimo, plazo de despacho) sustituidas por datos ciertos.
/* eslint-disable */
import { useEffect, useState } from 'react';
import { CartCount, LangLink } from '@/components/shared';
import { useCart, useI18n } from '@/components/providers';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { type Interest, type WholesaleField, useWholesaleForm, wholesaleErrorText } from './form';

export const bodyClass = "bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col";

const INPUT = "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150";
const INPUT_ERR = "w-full bg-surface-container-lowest border border-error rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150";
const SELECT = "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150";
const SELECT_ERR = "w-full bg-surface-container-lowest border border-error rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface focus:border-primary focus:ring-0 focus:outline-none transition-colors duration-150";

const NAV = "font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const DRAWER_LINK = "flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const FOOT = "font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";

/** Tipos de negocio del diseño móvil (el valor que recibe el equipo comercial va en español). */
const BUSINESS_TYPES = ["Estanco / Tabaquería", "Distribuidor mayorista", "Hospitality / Lounge / Hotel", "Duty Free / Travel Retail", "Otro"] as const;

export default function WholesaleMobile() {
  const { t, lang } = useI18n();
  const f = useWholesaleForm();
  const { cart } = useCart();
  const other = lang === 'es' ? 'en' : 'es';
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const field = (k: WholesaleField) => ({
    id: `m-${k}`,
    name: k,
    value: f.values[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => f.setValue(k, e.target.value),
    onBlur: () => f.blur(k),
    'aria-invalid': f.error(k) ? (true as const) : undefined,
    'aria-describedby': f.error(k) ? `m-${k}-error` : undefined,
  });
  const err = (k: WholesaleField) =>
    f.error(k) ? (
      <div className="flex items-start gap-1.5 mt-1.5 text-error" id={`m-${k}-error`}>
        {" "}
        <span className="material-symbols-outlined text-[16px] leading-5 shrink-0">
          {"error"}
        </span>
        {" "}
        <p className="font-body-md text-body-md">
          {" "}
          {wholesaleErrorText(k, f.error(k), t, 'm')}
          {" "}
        </p>
        {" "}
      </div>
    ) : null;
  const interestOption = (value: Exclude<Interest, ''>, label: string) => {
    const invalid = Boolean(f.error('interest'));
    return (
      <label className="cursor-pointer">
        {" "}
        <input
          className="peer sr-only"
          name="interest"
          type="radio"
          value={value}
          checked={f.values.interest === value}
          onChange={() => f.setValue('interest', value)}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? 'm-interest-error' : undefined}
        />
        {" "}
        <div className={`border ${invalid ? 'border-error' : 'border-outline-variant'} bg-surface-container-lowest rounded-lg py-2.5 px-2 text-center font-label-lg text-label-lg text-on-surface peer-checked:bg-primary-container peer-checked:text-surface-container-low peer-checked:border-primary-container peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-primary peer-focus-visible:outline-offset-2 transition-colors duration-150`}>
          {" "}
          {label}
          {" "}
        </div>
        {" "}
      </label>
    );
  };

  return (
<div className={bodyClass}>
{" "}
{" "}
<header className="tema-marino bg-surface dark:bg-inverse-surface border-b border-outline-variant dark:border-outline sticky top-0 z-30">
{" "}
<div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-16">
{" "}
<div className="flex items-center gap-3">
{" "}
<button aria-controls="m-mobile-drawer" aria-expanded={menu} aria-label={t("Abrir menú")} className="md:hidden p-1.5 -ml-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" id="m-menu-open-btn" onClick={() => setMenu(true)} type="button">
{" "}
<span className="material-symbols-outlined">
{"menu"}
</span>
{" "}
</button>
{" "}
<a className="font-headline-sm text-headline-sm md:font-headline-md md:text-headline-md text-primary dark:text-inverse-primary tracking-tight" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</a>
{" "}
</div>
{" "}
{" "}
<nav aria-label={t("Navegación principal")} className="hidden md:flex items-center gap-6">
{" "}
<a className={NAV} href={href(lang, 'catalog')}>
{t("Catalog")}
</a>
{" "}
<a className={NAV} href={href(lang, 'brands')}>
{t("Brands")}
</a>
{" "}
<a aria-current="page" className="font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 dark:border-inverse-primary dark:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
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
{" "}
<div className="flex items-center gap-3">
{" "}
<a className="hidden md:inline-block font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
{t("Account")}
</a>
{" "}
<LangLink to={other} ariaLabel={t("Cambiar idioma")} className="hidden md:inline-block font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150">
{t("ES / EN")}
</LangLink>
{" "}
<a aria-label={t("Buscar")} className="p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
{" "}
<span className="material-symbols-outlined">
{"search"}
</span>
{" "}
</a>
{" "}
<a aria-label={t("Cesta")} className="relative p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
{" "}
<span className="material-symbols-outlined">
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
</header>
{" "}
{" "}
<div aria-hidden="true" className={`fixed inset-0 bg-on-surface/40 z-40 ${menu ? '' : 'hidden '}md:hidden`} id="m-mobile-drawer-backdrop" onClick={() => setMenu(false)}>
</div>
{" "}
<aside aria-hidden={!menu} aria-label={t("Menú lateral")} className={`fixed inset-y-0 left-0 z-50 bg-surface dark:bg-inverse-surface border-r border-outline-variant dark:border-outline transform ${menu ? '' : '-translate-x-full '}transition-transform duration-200 md:hidden`} id="m-mobile-drawer" inert={!menu}>
{" "}
<div className="flex flex-col justify-between h-full w-72 p-6">
{" "}
<div>
{" "}
<div className="flex items-start justify-between pb-5 border-b border-outline-variant">
{" "}
<div>
{" "}
<p className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary">
{t("Tobacco National Company")}
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
{t("B2B Wholesale Catalog")}
</p>
{" "}
</div>
{" "}
<button aria-label={t("Cerrar menú")} className="p-1 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2" id="m-menu-close-btn" onClick={() => setMenu(false)} type="button">
{" "}
<span className="material-symbols-outlined">
{"close"}
</span>
{" "}
</button>
{" "}
</div>
{" "}
<nav aria-label={t("Menú")} className="mt-6 flex flex-col gap-4">
{" "}
<a className={DRAWER_LINK} href={href(lang, 'catalog')}>
{" "}
<span className="material-symbols-outlined">
{"inventory_2"}
</span>
{" "}
<span>
{t("Catalog")}
</span>
{" "}
</a>
{" "}
<a className={DRAWER_LINK} href={href(lang, 'brands')}>
{" "}
<span className="material-symbols-outlined">
{"workspace_premium"}
</span>
{" "}
<span>
{t("Brands")}
</span>
{" "}
</a>
{" "}
<a aria-current="page" className="flex items-center gap-3 font-label-lg text-label-lg text-primary font-bold dark:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')} onClick={() => setMenu(false)}>
{" "}
<span className="material-symbols-outlined">
{"storefront"}
</span>
{" "}
<span>
{t("Wholesale")}
</span>
{" "}
</a>
{" "}
<a className={DRAWER_LINK} href={href(lang, 'company')}>
{" "}
<span className="material-symbols-outlined">
{"business"}
</span>
{" "}
<span>
{t("Company")}
</span>
{" "}
</a>
{" "}
<a className={DRAWER_LINK} href={contactHref(lang)}>
{" "}
<span className="material-symbols-outlined">
{"mail"}
</span>
{" "}
<span>
{t("Contact")}
</span>
{" "}
</a>
{" "}
</nav>
{" "}
<div className="mt-6 pt-6 border-t border-outline-variant">
{" "}
<a className="block w-full text-center bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-4 rounded-lg hover:bg-primary-hover focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href="#m-solicitud-form" onClick={() => setMenu(false)}>
{" "}
{t("Wholesale Application")}
{" "}
</a>
{" "}
</div>
{" "}
</div>
{" "}
<div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
{" "}
<a className="flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
{" "}
<span className="material-symbols-outlined">
{"person"}
</span>
{" "}
<span>
{t("Account")}
</span>
{" "}
</a>
{" "}
<LangLink to={other} ariaLabel={t("Cambiar idioma")} className="flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150">
{" "}
<span className="material-symbols-outlined">
{"language"}
</span>
{" "}
<span>
{t("ES / EN")}
</span>
{" "}
</LangLink>
{" "}
</div>
{" "}
</div>
{" "}
</aside>
{" "}
{" "}
<main className="flex-1 w-full max-w-md mx-auto px-4 py-6">
{" "}
{" "}
<section className="pb-6 border-b-2 border-secondary">
{" "}
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest mb-2">
{" "}
{t("Distribución Directa B2B • Doral, FL")}
{" "}
</p>
{" "}
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-3">
{" "}
{t("Para Mayoristas")}
{" "}
</h1>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
{" "}
{t("Suministro directo de puros nicaragüenses hechos a mano, mazos seleccionados y líneas premium para estancos, distribuidores y hospitalidad. Condiciones comerciales transparentes y despacho ágil desde nuestro centro logístico.")}
{" "}
</p>
{" "}
{" "}
<div className="grid grid-cols-2 gap-3 mt-5">
{" "}
<div className="bg-surface border border-outline-variant rounded-lg p-3">
{" "}
<p className="font-label-sm text-label-sm text-on-surface-variant">
{t("LÍNEAS")}
</p>
{" "}
<p className="font-title-md text-title-md text-on-surface mt-0.5 tabular-nums">
{t("Mazos y premium")}
</p>
{" "}
</div>
{" "}
<div className="bg-surface border border-outline-variant rounded-lg p-3">
{" "}
<p className="font-label-sm text-label-sm text-on-surface-variant">
{t("DESPACHO B2B")}
</p>
{" "}
<p className="font-title-md text-title-md text-on-surface mt-0.5 tabular-nums">
{t("Doral, FL")}
</p>
{" "}
</div>
{" "}
</div>
{" "}
</section>
{" "}
{" "}
<section className="pt-6" id="m-solicitud-form">
{" "}
<div className="mb-5">
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface">
{" "}
{t("Solicitar cuenta mayorista")}
{" "}
</h2>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{" "}
{t("Complete el formulario para recibir nuestra lista de precios vigente y asignar un ejecutivo comercial.")}
{" "}
</p>
{" "}
</div>
{" "}
{f.done ? (
<div className="space-y-4" data-status={f.state.status ?? undefined} data-testid="wholesale-success">
{" "}
<div aria-live="polite" className="border border-secondary bg-surface rounded-lg p-3.5 flex items-start gap-2.5" id="m-form-success" role="status">
{" "}
<span className="material-symbols-outlined text-secondary shrink-0">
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
<p className="font-body-md text-body-md text-on-surface-variant mt-0.5" data-status={f.state.status ?? undefined}>
{" "}
{f.state.status === 'notified'
  ? t("Su solicitud quedó registrada y nuestro equipo comercial ya fue notificado. Revisará su información y se pondrá en contacto con usted.")
  : t("Su solicitud quedó registrada. El aviso a nuestro equipo comercial está pendiente y se enviará automáticamente; no es necesario volver a enviarla.")}
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
<div className="pt-2">
{" "}
<button className="w-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label-lg text-label-lg py-3 px-5 rounded-lg hover:border-primary hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" onClick={f.newForm} type="button">
{" "}
{t("Enviar otra solicitud")}
{" "}
</button>
{" "}
</div>
{" "}
</div>
) : (
<form className="space-y-4" id="m-wholesale-form" method="post" noValidate onSubmit={f.onSubmit}>
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="m-name">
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
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="m-company">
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
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="m-businessType">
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
{t("Seleccione una opción")}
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
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="m-email">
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
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="m-region">
{" "}
{t("Estado / País")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</label>
{" "}
<input className={f.error('region') ? INPUT_ERR : INPUT} {...field('region')} placeholder={t("Ej. Florida, Estados Unidos")} required type="text" />
{" "}
{err('region')}
</div>
{" "}
{" "}
<fieldset aria-describedby={f.error('interest') ? 'm-interest-error' : undefined}>
{" "}
<legend className="block font-label-lg text-label-lg text-on-surface mb-2">
{" "}
{t("Línea de interés")}
{" "}
<span className="text-error">
{"*"}
</span>
{" "}
</legend>
{" "}
<div className="grid grid-cols-3 gap-2">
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
</fieldset>
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="m-phone">
{" "}
{t("Teléfono")}
{" "}
<span className="font-body-md text-on-surface-variant font-normal">
{t("(Opcional)")}
</span>
{" "}
</label>
{" "}
<input className={f.error('phone') ? INPUT_ERR : INPUT} {...field('phone')} autoComplete="tel" placeholder={t("+1 (305) 555-0192")} type="tel" />
{" "}
{err('phone')}
</div>
{" "}
{" "}
<div>
{" "}
<label className="block font-label-lg text-label-lg text-on-surface mb-1.5" htmlFor="m-message">
{" "}
{t("Mensaje")}
{" "}
</label>
{" "}
<textarea className={f.error('message') ? INPUT_ERR : INPUT} {...field('message')} placeholder={t("Indique volumen estimado mensual, vitolas de interés o requerimientos de envío...")} rows={3}>
</textarea>
{" "}
{err('message')}
</div>
{" "}
{f.state.phase === 'error' && f.state.network ? (
<div className="border border-error bg-surface rounded-lg p-3.5 flex items-start gap-2.5" role="alert">
{" "}
<span className="material-symbols-outlined text-error shrink-0">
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
{" "}
<div className="pt-2">
{" "}
<button aria-busy={f.submitting || undefined} className="w-full bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg hover:bg-primary-hover focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 disabled:cursor-wait" disabled={f.submitting} type="submit">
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
</section>
{" "}
</main>
{" "}
{" "}
<footer className="tema-marino bg-surface-container-low dark:bg-inverse-surface border-t border-outline-variant dark:border-outline mt-8">
{" "}
<div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10">
{" "}
<div className="flex flex-col md:flex-row md:justify-between md:items-start gap-6">
{" "}
<div>
{" "}
<p className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary">
{" "}
<a href={href(lang, 'home')}>
{t("Tobacco National Company")}
</a>
{" "}
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant dark:text-surface-variant mt-2">
{" "}
{t("© TOBACCO NATIONAL & COMPANY LLC • Doral, FL • Phone & Email Support")}
{" "}
</p>
{" "}
</div>
{" "}
<nav aria-label={t("Navegación del pie")} className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2.5">
{" "}
<a className={FOOT} href={href(lang, 'catalog')}>
{t("Catalog")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'brands')}>
{t("Brands")}
</a>
{" "}
<a aria-current="page" className="font-label-sm text-label-sm text-primary dark:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'wholesale')}>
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
</div>
{" "}
</footer>
{" "}
{" "}
</div>
  );
}
