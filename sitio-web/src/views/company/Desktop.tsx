'use client';
// Pantalla 07 (empresa y contacto), escritorio. Parte del export
// design-reference/export/07._empresa_y_contacto_escritorio/code.html con datos y comportamiento:
// datos de contacto de SITE, mapa como enlace, formulario de contacto real y preguntas desplegables.
import { useState } from 'react';
import { useI18n } from '@/components/providers';
import { SITE, addressLine } from '@/lib/site';
import { CompanyFooterDesktop, CompanyHeaderDesktop, desktopBodyClass } from './chrome';
import { type ContactField, type ContactPrefill, contactErrorText, useContactForm } from './contactForm';
import { ContactAnchor } from './ContactAnchor';

export const bodyClass = desktopBodyClass;

const field = 'w-full bg-surface-container-low border rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant focus:ring-0 focus:outline-none';
const fieldOk = `${field} border-outline-variant focus:border-primary`;
const fieldBad = `${field} border-error focus:border-error`;

export default function CompanyDesktop({ prefill }: { prefill: ContactPrefill }) {
  const { lang, t } = useI18n();
  const f = useContactForm({ topic: prefill.topic || 'producto', sku: prefill.sku, name: '', email: '', message: '' });
  const { errors } = f.state;
  const [faq, setFaq] = useState<boolean[]>([true, false]);
  const toggle = (i: number) => setFaq((s) => s.map((v, j) => (j === i ? !v : v)));

  const err = (k: ContactField) =>
    errors[k] ? (
      <p className="mt-1.5 flex items-center gap-1 font-body-md text-body-md text-error" id={`d-${k}-error`}>
        <span aria-hidden="true" className="material-symbols-outlined text-[16px]">{'error'}</span>
        <span>{contactErrorText(errors[k], t)}</span>
      </p>
    ) : null;
  const bind = (k: ContactField) => ({
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `d-${k}-error` : undefined,
    className: errors[k] ? fieldBad : fieldOk,
    onBlur: f.blur(k),
    onChange: f.change(k),
    value: f.data[k],
  });

  const done = f.state.phase === 'done';
  const failed = f.state.phase === 'error' && f.state.network;

  return (
<div className={bodyClass}>
<ContactAnchor />
<CompanyHeaderDesktop active="company" />
<main className="max-w-7xl mx-auto px-4 md:px-8 py-space-xl">
<section className="pb-space-xl border-b border-outline-variant" id="d-empresa">
<div className="mb-space-lg">
<p className="font-label-sm text-label-sm uppercase text-secondary mb-space-xs">
{t("Institucional • B2B Wholesale")}
</p>
<h1 className="font-display-lg text-display-lg text-on-surface pb-3 border-b-2 border-secondary inline-block">
{t("Empresa")}
</h1>
</div>
<div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-start mt-space-lg">
<div className="lg:col-span-7 flex flex-col justify-between space-y-6">
<div className="space-y-4">
<h2 className="font-headline-md text-headline-md text-primary">
{t("Distribución mayorista de puros nicaragüenses hechos a mano")}
</h2>
<p className="font-body-lg text-body-lg text-on-surface leading-relaxed">
{t("Tobacco National Company abastece a estancos, distribuidores comerciales, clubes privados y equipos de compras de hospitalidad con selecciones elaboradas artesanalmente en Nicaragua. Nuestro catálogo prioriza la consistencia de liga, el añejamiento controlado y la transparencia comercial en cada referencia.")}
</p>
<p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
{t("Desde nuestra sede comercial en Doral, Florida, coordinamos la logística de importación, el almacenamiento climatizado y el despacho directo a cuentas mayoristas verificadas. Cada mazo, pack y caja responde a estándares estrictos de manufactura tradicional de tripa larga.")}
</p>
</div>
<div className="grid grid-cols-1 sm:grid-cols-3 border border-outline-variant rounded-lg bg-surface-container-lowest divide-y sm:divide-y-0 sm:divide-x divide-outline-variant">
<div className="p-4">
<p className="font-label-sm text-label-sm uppercase text-secondary">{t("Origen")}</p>
<p className="font-title-md text-title-md text-on-surface mt-1">{t("Nicaragua")}</p>
<p className="font-body-md text-body-md text-on-surface-variant mt-1">{t("Hecho a mano, tripa larga")}</p>
</div>
<div className="p-4">
<p className="font-label-sm text-label-sm uppercase text-secondary">{t("Modelo Comercial")}</p>
<p className="font-title-md text-title-md text-on-surface mt-1">{t("Distribución B2B")}</p>
<p className="font-body-md text-body-md text-on-surface-variant mt-1">{t("Mazos, packs y cajas")}</p>
</div>
<div className="p-4">
<p className="font-label-sm text-label-sm uppercase text-secondary">{t("Sede Operativa")}</p>
<p className="font-title-md text-title-md text-on-surface mt-1">{`${SITE.city}, ${SITE.region}`}</p>
<p className="font-body-md text-body-md text-on-surface-variant mt-1">{t("Logística y soporte comercial")}</p>
</div>
</div>
</div>
<div className="lg:col-span-5">
<figure className="border border-outline-variant rounded-lg bg-surface-container-lowest overflow-hidden">
<img alt={t("Artesanía tabacalera nicaragüense de Tobacco National Company")} className="w-full aspect-[4/3] object-cover block" src="/img/stitch/oficio-artesanal.webp" />
<figcaption className="px-4 py-3 border-t border-outline-variant flex justify-between items-center bg-surface-container-lowest">
<span className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t("Manufactura Artesanal")}</span>
<span className="font-body-md text-body-md text-on-surface-variant">{t("Origen Nicaragua")}</span>
</figcaption>
</figure>
</div>
</div>
</section>
<section className="pt-space-xl" data-contact-section="desktop" id="contacto">
<div className="mb-space-lg">
<p className="font-label-sm text-label-sm uppercase text-secondary mb-space-xs">
{t("Atención Comercial y Pedidos")}
</p>
<h2 className="font-headline-lg text-headline-lg text-on-surface pb-3 border-b-2 border-secondary inline-block">
{t("Contacto")}
</h2>
</div>
<div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-start mt-space-md">
<div className="lg:col-span-5 space-y-6">
<div className="border border-outline-variant rounded-lg bg-surface-container-lowest p-6 space-y-6">
<div>
<p className="font-label-sm text-label-sm uppercase text-secondary mb-2">{t("Sede Comercial")}</p>
<h3 className="font-headline-sm text-headline-sm text-on-surface">{SITE.legalName}</h3>
</div>
<div className="space-y-4 border-t border-outline-variant pt-4">
<div className="flex items-start gap-3">
<span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{"location_on"}</span>
<div>
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t("Dirección")}</p>
<p className="font-body-md text-body-md text-on-surface mt-0.5">{addressLine(lang)}</p>
</div>
</div>
<div className="flex items-start gap-3">
<span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{"call"}</span>
<div>
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t("Teléfono")}</p>
<a className="font-body-md text-body-md text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 mt-0.5 inline-block" href={SITE.phoneHref}>
{SITE.phoneDisplay}
</a>
</div>
</div>
<div className="flex items-start gap-3">
<span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{"mail"}</span>
<div>
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t("Correo Electrónico")}</p>
<a className="font-body-md text-body-md text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 mt-0.5 inline-block break-all" href={SITE.emailHref}>
{SITE.email}
</a>
</div>
</div>
</div>
<div className="border-t border-outline-variant pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
<p className="font-body-md text-body-md text-on-surface-variant">
{t("Soporte telefónico y por correo para cuentas B2B.")}
</p>
<a className="inline-flex items-center justify-center gap-2 border border-on-surface text-on-surface px-4 py-2.5 rounded-lg font-label-lg text-label-lg hover:bg-surface-container transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 shrink-0" href={SITE.mapHref} rel="noopener noreferrer" target="_blank">
<span aria-hidden="true" className="material-symbols-outlined text-[18px]">{"map"}</span>
<span>{t("Ver en mapa")}</span>
</a>
</div>
</div>
</div>
<div className="lg:col-span-7 space-y-8">
<div className="border border-outline-variant rounded-lg bg-surface-container-lowest p-6 md:p-8">
<h3 className="font-headline-sm text-headline-sm text-on-surface mb-1">
{t("Formulario de consulta comercial")}
</h3>
<p className="font-body-md text-body-md text-on-surface-variant mb-6">
{t("Seleccione el motivo de su consulta para dirigir su solicitud al equipo correspondiente.")}
</p>
<form ref={f.formRef} aria-busy={f.state.phase === 'submitting'} className="space-y-4" id="d-contact-form" method="post" noValidate onSubmit={f.onSubmit}>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
<div>
<label className="block font-label-sm text-label-sm uppercase text-on-surface mb-1.5" htmlFor="d-topic">{t("Tema de consulta")}</label>
<select id="d-topic" name="topic" required {...bind('topic')}>
<option value="producto">{t("Producto")}</option>
<option value="cuenta-mayorista">{t("Cuenta mayorista")}</option>
<option value="personalizacion">{t("Personalización")}</option>
<option value="pedido">{t("Pedido existente")}</option>
<option value="general">{t("Consulta general")}</option>
</select>
{err('topic')}
</div>
<div>
<label className="block font-label-sm text-label-sm uppercase text-on-surface mb-1.5" htmlFor="d-sku">{t("SKU o referencia (opcional)")}</label>
<input autoComplete="off" id="d-sku" maxLength={20} name="sku" placeholder={t("Ej. CIG-053")} type="text" {...bind('sku')} />
{err('sku')}
</div>
</div>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
<div>
<label className="block font-label-sm text-label-sm uppercase text-on-surface mb-1.5" htmlFor="d-name">{t("Nombre y empresa")}</label>
<input autoComplete="name" id="d-name" maxLength={160} name="name" placeholder={t("Nombre completo / Razón social")} required type="text" {...bind('name')} />
{err('name')}
</div>
<div>
<label className="block font-label-sm text-label-sm uppercase text-on-surface mb-1.5" htmlFor="d-email">{t("Correo electrónico")}</label>
<input autoComplete="email" id="d-email" maxLength={160} name="email" placeholder={t("compras@empresa.com")} required type="email" {...bind('email')} />
{err('email')}
</div>
</div>
<div>
<label className="block font-label-sm text-label-sm uppercase text-on-surface mb-1.5" htmlFor="d-message">{t("Mensaje")}</label>
<textarea id="d-message" maxLength={2000} name="message" placeholder={t("Indique cantidades estimadas, vitolas de interés o detalles de su solicitud...")} required rows={4} {...bind('message')} />
{err('message')}
</div>
<div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
{done ? (
<button className="bg-primary-container text-surface-container-low hover:bg-primary-hover px-5 py-3 rounded-lg font-label-lg text-label-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2" onClick={f.again} type="button">
{t("Enviar otra consulta")}
</button>
) : (
<button className="bg-primary-container text-surface-container-low hover:bg-primary-hover px-5 py-3 rounded-lg font-label-lg text-label-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2 disabled:opacity-60" disabled={f.state.phase === 'submitting'} type="submit">
{f.state.phase === 'submitting' ? t("Enviando…") : t("Enviar consulta")}
</button>
)}
<span aria-live="polite" className={`${done || failed ? 'flex' : 'hidden'} items-center gap-2 font-body-md text-body-md ${failed ? 'text-error' : 'text-primary'}`} data-status={done ? (f.state.status ?? undefined) : failed ? 'network' : undefined} id="d-form-status" role="status">
{done ? (
<>
<span aria-hidden="true" className="material-symbols-outlined text-[18px]">{"check_circle"}</span>
<span>
{f.state.status === 'notified'
  ? t("Consulta registrada y enviada al equipo comercial. Referencia: {ref}.", { ref: f.state.ref ?? '' })
  : t("Consulta registrada con la referencia {ref}. El aviso al equipo comercial quedó en cola y se enviará automáticamente.", { ref: f.state.ref ?? '' })}
</span>
</>
) : failed ? (
<>
<span aria-hidden="true" className="material-symbols-outlined text-[18px]">{"error"}</span>
<span>{t("No se pudo enviar la consulta. Revise su conexión e inténtelo de nuevo.")}</span>
</>
) : null}
</span>
</div>
</form>
</div>
<div className="border border-outline-variant rounded-lg bg-surface-container-lowest p-6 md:p-8">
<h3 className="font-headline-sm text-headline-sm text-on-surface mb-4 pb-3 border-b border-outline-variant">
{t("Preguntas frecuentes")}
</h3>
<div className="divide-y divide-outline-variant">
<div className="py-3">
<button aria-controls="d-faq-0" aria-expanded={faq[0]} className="faq-toggle w-full flex justify-between items-center text-left gap-4 py-1 focus:outline-2 focus:outline-primary focus:outline-offset-2" id="d-faq-btn-0" onClick={() => toggle(0)} type="button">
<span className="font-title-md text-title-md text-on-surface">{t("¿Cómo distinguir entre mazos (bundles) y packs?")}</span>
<span aria-hidden="true" className={`material-symbols-outlined text-on-surface-variant transition-transform duration-150${faq[0] ? ' rotate-180' : ''}`}>{"expand_more"}</span>
</button>
<div aria-labelledby="d-faq-btn-0" className={`faq-content mt-2 pr-6${faq[0] ? '' : ' hidden'}`} id="d-faq-0" role="region">
<p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
{t("Los")}{" "}
<strong>{t("mazos (bundles)")}</strong>{" "}
{t("agrupan puros en presentaciones de mayor volumen envueltos en celofán o papel protector sin caja de madera, optimizando el costo por unidad para venta directa. Los")}{" "}
<strong>{t("packs")}</strong>{" "}
{t("corresponden a formatos fraccionados o estuches de menor conteo (por ejemplo, 5 o 10 unidades) diseñados para exhibición en mostrador o rotación rápida.")}
</p>
</div>
</div>
<div className="py-3">
<button aria-controls="d-faq-1" aria-expanded={faq[1]} className="faq-toggle w-full flex justify-between items-center text-left gap-4 py-1 focus:outline-2 focus:outline-primary focus:outline-offset-2" id="d-faq-btn-1" onClick={() => toggle(1)} type="button">
<span className="font-title-md text-title-md text-on-surface">{t("¿Cómo consultar por un SKU específico?")}</span>
<span aria-hidden="true" className={`material-symbols-outlined text-on-surface-variant transition-transform duration-150${faq[1] ? ' rotate-180' : ''}`}>{"expand_more"}</span>
</button>
<div aria-labelledby="d-faq-btn-1" className={`faq-content mt-2 pr-6${faq[1] ? '' : ' hidden'}`} id="d-faq-1" role="region">
<p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
{t("Ubique el código SKU en la ficha del producto o en la tabla comercial del catálogo. Seleccione")}{" "}
<strong>{t("\"Producto\"")}</strong>{" "}
{t("en el selector de tema del formulario superior, ingrese el código exacto en el campo")}{" "}
<strong>{t("\"SKU o referencia\"")}</strong>{" "}
{t("e indique el volumen deseado para recibir disponibilidad actualizada y tarifa mayorista.")}
</p>
</div>
</div>
</div>
</div>
</div>
</div>
</section>
</main>
<CompanyFooterDesktop active="company" />
</div>
  );
}
