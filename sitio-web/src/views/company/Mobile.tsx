'use client';
// Pantalla 07 (empresa y contacto), móvil. Parte del export
// design-reference/export/07._empresa_y_contacto_m_vil/code.html con datos y comportamiento: menú
// lateral, datos de SITE, mapa como enlace, formulario de contacto real y preguntas desplegables.
import { useState } from 'react';
import { useI18n } from '@/components/providers';
import { SITE } from '@/lib/site';
import { CompanyFooterMobile, CompanyHeaderMobile, mobileBodyClass } from './chrome';
import { type ContactField, type ContactPrefill, contactErrorText, useContactForm } from './contactForm';

export const bodyClass = mobileBodyClass;

/** Temas del selector móvil (su lista difiere de la del escritorio en el diseño). */
const MOBILE_TOPICS = ['cuenta-mayorista', 'producto', 'personalizacion', 'logistica', 'pedido'];

const field = 'w-full bg-surface-container-lowest border rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface focus:ring-0 focus:outline-2 focus:outline-primary focus:outline-offset-2';
const fieldOk = `${field} border-outline-variant focus:border-primary`;
const fieldBad = `${field} border-error focus:border-error`;
const ph = ' placeholder:text-on-surface-variant/60';

export default function CompanyMobile({ prefill }: { prefill: ContactPrefill }) {
  const { t } = useI18n();
  // Sin campo SKU en el móvil: el SKU recibido va al principio del mensaje (y se envía también como sku).
  const topic = MOBILE_TOPICS.includes(prefill.topic) ? prefill.topic : prefill.sku ? 'producto' : '';
  const f = useContactForm({ topic, sku: prefill.sku, name: '', email: '', message: prefill.sku ? `${t('SKU: {sku}', { sku: prefill.sku })}\n` : '' });
  const { errors } = f.state;
  const [faq, setFaq] = useState<boolean[]>([false, false, false]);
  const toggle = (i: number) => setFaq((s) => s.map((v, j) => (j === i ? !v : v)));

  const err = (k: ContactField) =>
    errors[k] ? (
      <div className="flex items-start gap-1.5 mt-1.5 text-error" id={`m-${k}-error`}>
        <span aria-hidden="true" className="material-symbols-outlined text-[16px] leading-5 shrink-0">{'error'}</span>
        <p className="font-body-md text-body-md">{contactErrorText(errors[k], t)}</p>
      </div>
    ) : null;
  const bind = (k: ContactField, extra = '') => ({
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `m-${k}-error` : undefined,
    className: (errors[k] ? fieldBad : fieldOk) + extra,
    onBlur: f.blur(k),
    onChange: f.change(k),
    value: f.data[k],
  });

  const done = f.state.phase === 'done';
  const failed = f.state.phase === 'error' && f.state.network;
  const faqs = [
    {
      q: t("¿Cuál es el pedido mínimo para cuentas mayoristas?"),
      a: t("Trabajamos con pedidos iniciales flexibles según línea de producto y formato (cajas o mazos). Contáctenos con su licencia comercial para recibir la tabla de mínimos vigente."),
    },
    {
      q: t("¿Realizan envíos desde Doral, Florida a todo EE. UU.?"),
      a: t("Todos los despachos se preparan en nuestro almacén climatizado en {address}, con empaque protector para preservar la humedad. Consúltenos los estados de destino disponibles para su cuenta.", { address: `${SITE.street}, ${SITE.city}, ${SITE.region} ${SITE.zip}` }),
    },
    {
      q: t("¿Qué documentación se requiere para abrir una cuenta B2B?"),
      a: t("Se solicita certificado de reventa (Resale Certificate), licencia estatal de tabaco vigente y datos de facturación comercial."),
    },
  ];

  return (
<div className={bodyClass}>
<CompanyHeaderMobile active="contact" />
<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-8">
<section className="pb-6 border-b border-secondary">
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest">{t("B2B Wholesale & Distribution")}</p>
<h1 className="font-display-lg-mobile text-display-lg-mobile md:font-display-lg md:text-display-lg text-on-surface mt-2">
{t("Empresa y Contacto")}
</h1>
<p className="font-body-md text-body-md text-on-surface-variant mt-2">
{t("Atención directa para estancos, distribuidores mayoristas y cuentas de hospitalidad desde nuestro centro logístico en Doral, Florida.")}
</p>
</section>
<section aria-labelledby="m-empresa-heading" className="pt-8 pb-10 border-b border-outline-variant">
<div className="flex items-baseline justify-between border-b border-secondary pb-2 mb-5">
<h2 className="font-headline-lg-mobile text-headline-lg-mobile md:font-headline-lg md:text-headline-lg text-on-surface" id="m-empresa-heading">
{t("Empresa")}
</h2>
<span className="font-label-sm text-label-sm text-secondary uppercase">{t("Est. Nicaragua & FL")}</span>
</div>
<figure className="border border-outline-variant rounded-lg overflow-hidden bg-surface-container-lowest">
<img alt={t("Artesanía tabacalera de Tobacco National Company")} className="w-full aspect-[4/3] object-cover block" height="517" src="/img/stitch/oficio-artesanal.webp" width="690" />
<figcaption className="px-4 py-2.5 border-t border-outline-variant bg-surface-container-low font-label-sm text-label-sm text-on-surface-variant">
{t("Selección manual de capa y tripa — Producción nicaragüense para el mercado mayorista.")}
</figcaption>
</figure>
<div className="mt-5 space-y-3 font-body-md text-body-md text-on-surface">
<p>
<strong className="font-semibold text-primary">{t("Tobacco National Company")}</strong>{" "}
{t("suministra puros nicaragüenses hechos a mano, mazos comerciales y selecciones de marca propia a compradores profesionales en Estados Unidos y mercados internacionales.")}
</p>
<p className="text-on-surface-variant">
{t("Operamos con inventario climatizado en Doral, FL para garantizar rotación constante, despacho ágil y trazabilidad por lote en cada caja o mazo.")}
</p>
</div>
<dl className="mt-6 grid grid-cols-2 gap-3">
<div className="border border-outline-variant rounded-lg p-3 bg-surface-container-lowest">
<dt className="font-label-sm text-label-sm text-on-surface-variant uppercase">{t("Origen")}</dt>
<dd className="font-title-md text-title-md text-on-surface mt-1">{t("Nicaragua")}</dd>
</div>
<div className="border border-outline-variant rounded-lg p-3 bg-surface-container-lowest">
<dt className="font-label-sm text-label-sm text-on-surface-variant uppercase">{t("Centro Logístico")}</dt>
<dd className="font-title-md text-title-md text-on-surface mt-1">{`${SITE.city}, ${SITE.region}`}</dd>
</div>
</dl>
</section>
<section aria-labelledby="m-contacto-heading" className="pt-8 pb-10 border-b border-outline-variant scroll-mt-16" data-contact-section="mobile" id="m-contacto">
<div className="flex items-baseline justify-between border-b border-secondary pb-2 mb-5">
<h2 className="font-headline-lg-mobile text-headline-lg-mobile md:font-headline-lg md:text-headline-lg text-on-surface" id="m-contacto-heading">
{t("Contacto")}
</h2>
<span className="font-label-sm text-label-sm text-secondary uppercase">{t("Doral, Florida")}</span>
</div>
<div className="border border-outline-variant rounded-lg bg-surface-container-lowest divide-y divide-outline-variant">
<div className="p-4 flex items-start gap-3">
<span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{"location_on"}</span>
<div className="flex-1">
<p className="font-label-sm text-label-sm text-on-surface-variant uppercase">{t("Dirección Comercial")}</p>
<p className="font-body-lg text-body-lg text-on-surface mt-1">
{SITE.street}
<br />
{`${SITE.city}, ${SITE.region} ${SITE.zip}`}
</p>
<a className="inline-flex items-center gap-2 mt-3 border border-on-surface text-on-surface font-label-lg text-label-lg px-4 py-2 rounded-lg hover:bg-surface-container-high focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={SITE.mapHref} rel="noopener noreferrer" target="_blank">
<span aria-hidden="true" className="material-symbols-outlined text-base">{"map"}</span>
<span>{t("Ver en mapa")}</span>
</a>
</div>
</div>
<div className="p-4 flex items-start gap-3">
<span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{"call"}</span>
<div>
<p className="font-label-sm text-label-sm text-on-surface-variant uppercase">{t("Teléfono")}</p>
<a className="inline-block font-body-lg text-body-lg text-primary font-semibold underline decoration-outline-variant underline-offset-4 hover:text-primary-container focus:outline-2 focus:outline-primary focus:outline-offset-2 mt-1" href={SITE.phoneHref}>
{SITE.phoneDisplay}
</a>
</div>
</div>
<div className="p-4 flex items-start gap-3">
<span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{"mail"}</span>
<div className="min-w-0">
<p className="font-label-sm text-label-sm text-on-surface-variant uppercase">{t("Correo Electrónico")}</p>
<a className="inline-block font-body-md text-body-md text-primary font-semibold underline decoration-outline-variant underline-offset-4 hover:text-primary-container focus:outline-2 focus:outline-primary focus:outline-offset-2 mt-1 break-all" href={SITE.emailHref}>
{SITE.email}
</a>
</div>
</div>
</div>
<div className="mt-8">
<h3 className="font-headline-sm text-headline-sm text-on-surface">
{t("Solicitar Información Comercial")}
</h3>
<p className="font-body-md text-body-md text-on-surface-variant mt-1">
{t("Seleccione el motivo de su consulta para dirigir su solicitud al equipo correspondiente.")}
</p>
<form ref={f.formRef} aria-busy={f.state.phase === 'submitting'} className="mt-5 space-y-4" id="m-b2b-contact-form" method="post" noValidate onSubmit={f.onSubmit}>
<div>
<label className="block font-label-sm text-label-sm text-on-surface uppercase mb-1.5" htmlFor="m-topic">{t("Tema de consulta")}</label>
<select id="m-topic" name="topic" required {...bind('topic')}>
<option disabled value="">{t("Seleccione una opción...")}</option>
<option value="cuenta-mayorista">{t("Apertura de Cuenta Mayorista")}</option>
<option value="producto">{t("Lista de Precios y Catálogo B2B")}</option>
<option value="personalizacion">{t("Producción / Marca Privada")}</option>
<option value="logistica">{t("Envíos y Logística (Doral, FL)")}</option>
<option value="pedido">{t("Soporte a Clientes Activos")}</option>
</select>
{err('topic')}
</div>
<div>
<label className="block font-label-sm text-label-sm text-on-surface uppercase mb-1.5" htmlFor="m-company">{t("Empresa / Estanco")}</label>
<input autoComplete="organization" id="m-company" maxLength={160} name="company" placeholder={t("Ej. Casa del Habano / Distribuidora")} required type="text" {...bind('name', ph)} aria-describedby={errors.name ? 'm-name-error' : undefined} />
{err('name')}
</div>
<div>
<label className="block font-label-sm text-label-sm text-on-surface uppercase mb-1.5" htmlFor="m-email">{t("Correo Electrónico")}</label>
<input autoComplete="email" id="m-email" maxLength={160} name="email" placeholder={t("compras@suempresa.com")} required type="email" {...bind('email', ph)} />
{err('email')}
</div>
<div>
<label className="block font-label-sm text-label-sm text-on-surface uppercase mb-1.5" htmlFor="m-message">{t("Mensaje")}</label>
<textarea id="m-message" maxLength={2000} name="message" placeholder={t("Indique volumen estimado, vitolas de interés o consulta logística...")} required rows={4} {...bind('message', ph)} />
{err('message')}
</div>
{done ? (
<button className="w-full bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg hover:bg-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" onClick={f.again} type="button">
{t("Enviar otra consulta")}
</button>
) : (
<button className="w-full bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg hover:bg-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150 disabled:opacity-60" disabled={f.state.phase === 'submitting'} type="submit">
{f.state.phase === 'submitting' ? t("Enviando…") : t("Enviar Consulta")}
</button>
)}
<p aria-live="polite" className={`${done || failed ? '' : 'hidden '}font-body-md text-body-md ${failed ? 'text-error border-error' : 'text-primary border-secondary'} bg-surface-container-lowest border rounded-lg p-3`} data-status={done ? (f.state.status ?? undefined) : failed ? 'network' : undefined} id="m-form-feedback" role="status">
{done
  ? f.state.status === 'notified'
    ? t("Consulta registrada y enviada al equipo comercial. Referencia: {ref}.", { ref: f.state.ref ?? '' })
    : t("Consulta registrada con la referencia {ref}. El aviso al equipo comercial quedó en cola y se enviará automáticamente.", { ref: f.state.ref ?? '' })
  : failed
    ? t("No se pudo enviar la consulta. Revise su conexión e inténtelo de nuevo.")
    : null}
</p>
</form>
</div>
</section>
<section aria-labelledby="m-faq-heading" className="pt-8 pb-6">
<div className="flex items-baseline justify-between border-b border-secondary pb-2 mb-5">
<h2 className="font-headline-lg-mobile text-headline-lg-mobile md:font-headline-lg md:text-headline-lg text-on-surface" id="m-faq-heading">
{t("Preguntas Frecuentes")}
</h2>
<span className="font-label-sm text-label-sm text-secondary uppercase">{t("FAQ B2B")}</span>
</div>
<div className="border border-outline-variant rounded-lg bg-surface-container-lowest divide-y divide-outline-variant" id="m-faq-accordion">
{faqs.map((item, i) => (
<div className="faq-item" key={i}>
<button aria-controls={`m-faq-${i}`} aria-expanded={faq[i]} className="faq-trigger w-full flex items-center justify-between gap-3 p-4 text-left font-title-md text-title-md text-on-surface hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2" id={`m-faq-btn-${i}`} onClick={() => toggle(i)} type="button">
<span>{item.q}</span>
<span aria-hidden="true" className={`material-symbols-outlined faq-icon text-on-surface-variant transition-transform duration-150${faq[i] ? ' rotate-180' : ''}`}>{"expand_more"}</span>
</button>
<div aria-labelledby={`m-faq-btn-${i}`} className={`faq-panel${faq[i] ? '' : ' hidden'} px-4 pb-4 font-body-md text-body-md text-on-surface-variant`} id={`m-faq-${i}`} role="region">
{item.a}
</div>
</div>
))}
</div>
</section>
</main>
<CompanyFooterMobile active="contact" />
</div>
  );
}
