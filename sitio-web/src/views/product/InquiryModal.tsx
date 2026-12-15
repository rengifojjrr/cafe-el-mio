'use client';
// Diálogo «Consultar este producto» (marcado del diseño de escritorio; el móvil usa el mismo). Se monta al
// abrir y se desmonta al cerrar: cada apertura es un formulario nuevo, vacío y sin errores, con su clave de
// idempotencia. Lleva la referencia precargada (solo lectura), atrapa el foco, se cierra con Escape, con
// la X, con «Cancelar» o tocando fuera, y devuelve el foco al botón que lo abrió.
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/providers';
import { fieldErrorText } from '@/components/shared';
import { useRequestForm } from '@/components/useRequestForm';
import { type Product, presentationOf } from '@/lib/products';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

const INPUT = 'w-full bg-surface-container-lowest border rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface focus:ring-0';
const OK_BORDER = 'border-outline-variant focus:border-primary';
const ERR_BORDER = 'border-error focus:border-error focus:outline-2 focus:outline-error focus:outline-offset-2';

export function InquiryModal({ p, prefix, onClose }: { p: Product; prefix: 'd' | 'm'; onClose: () => void }) {
  const { lang, t } = useI18n();
  const { state, submit, validateField } = useRequestForm('product');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const id = (s: string) => `${prefix}-${s}`;
  const data = { sku: p.sku, company, email, notes };
  const done = state.phase === 'done';
  const err = state.errors;

  // Al abrir: foco en el primer campo, Escape y Tab dentro del diálogo, sin desplazar la página de fondo.
  useEffect(() => {
    const raf = requestAnimationFrame(() => firstRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !boxRef.current) return;
      const items = [...boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (!boxRef.current.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Tras el envío correcto, el foco pasa al aviso con la referencia.
  const doneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const describe = (field: string) => (err[field] ? id(`inquiry-${field}-error`) : undefined);
  const fieldError = (field: string) =>
    err[field] ? (
      <p className="mt-1.5 flex items-center gap-1 font-body-md text-body-md text-error" id={id(`inquiry-${field}-error`)}>
        {" "}
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          {"error"}
        </span>
        {" "}
        <span>{fieldErrorText(err[field], t)}</span>
        {" "}
      </p>
    ) : null;
  const revalidate = (field: string, next: Record<string, unknown>) => {
    if (err[field]) validateField(next, field);
  };

  return (
<div aria-labelledby={id('modal-title')} aria-modal="true" className="fixed inset-0 z-50 bg-tertiary/50 flex items-center justify-center p-4" id={id('inquiry-modal')} role="dialog" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
{" "}
<div className="bg-surface-container-low border border-outline-variant rounded-lg w-full max-w-lg p-6 md:p-8 max-h-full overflow-y-auto" ref={boxRef}>
{" "}
<div className="flex items-start justify-between gap-4 pb-4 border-b border-outline-variant mb-6">
{" "}
<div>
{" "}
<span className="font-label-sm text-label-sm uppercase text-secondary block mb-1">
{t("Consulta Mayorista")}
</span>
{" "}
<h2 className="font-headline-sm text-headline-sm text-on-surface" id={id('modal-title')}>
{t("Solicitar cotización o disponibilidad")}
</h2>
{" "}
</div>
{" "}
<button aria-label={t("Cerrar")} className="text-on-surface-variant hover:text-primary p-1" id={id('close-modal-btn')} type="button" onClick={onClose}>
{" "}
<span className="material-symbols-outlined text-[22px]" data-icon="close">
{"close"}
</span>
{" "}
</button>
{" "}
</div>
{" "}
{done ? (
<div className="space-y-4" data-testid="inquiry-done" data-status={state.status ?? undefined} ref={doneRef} tabIndex={-1} role="status">
{" "}
<p className="flex items-center gap-2 font-title-md text-title-md text-primary">
{" "}
<span className="material-symbols-outlined text-[18px]" aria-hidden="true">
{"check_circle"}
</span>
{" "}
<span>{state.status === 'notified' ? t("Consulta enviada y notificada al equipo comercial.") : t("Consulta registrada.")}</span>
{" "}
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface">
{t("Referencia de su consulta:")}{" "}
<strong className="tabular-nums" data-testid="inquiry-ref">{state.ref}</strong>
</p>
{" "}
<p className="font-body-md text-body-md text-on-surface-variant">
{state.status === 'notified'
  ? t("El equipo ya recibió el aviso y responderá a {email}.", { email: email.trim() })
  : t("La consulta quedó guardada y el aviso al equipo está en cola de envío; responderemos a {email}.", { email: email.trim() })}
</p>
{" "}
<div>
{" "}
<label className="block font-label-sm text-label-sm uppercase text-on-surface-variant mb-1.5" htmlFor={id('inquiry-sku')}>
{t("Producto seleccionado")}
</label>
{" "}
<input className="w-full bg-surface-container border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface" id={id('inquiry-sku')} readOnly type="text" value={`${p.sku} — ${presentationOf(p, lang)}`} />
{" "}
</div>
{" "}
<div className="flex justify-end gap-3 pt-2">
{" "}
<button className="px-4 py-2.5 border border-outline-variant rounded-lg font-label-lg text-label-lg text-on-surface hover:bg-surface-container" id={id('done-close-btn')} type="button" onClick={onClose}>
{" "}
{t("Cerrar")}
{" "}
</button>
{" "}
</div>
{" "}
</div>
) : (
<form className="space-y-4" id={id('inquiry-form')} noValidate onSubmit={(e) => { e.preventDefault(); void submit(data); }} aria-busy={state.phase === 'submitting'}>
{" "}
<div>
{" "}
<label className="block font-label-sm text-label-sm uppercase text-on-surface-variant mb-1.5" htmlFor={id('inquiry-sku')}>
{t("Producto seleccionado")}
</label>
{" "}
<input className="w-full bg-surface-container border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface" id={id('inquiry-sku')} name="sku" readOnly type="text" value={`${p.sku} — ${presentationOf(p, lang)}`} />
{" "}
{fieldError('sku')}
</div>
{" "}
<div>
{" "}
<label className="block font-label-sm text-label-sm uppercase text-on-surface-variant mb-1.5" htmlFor={id('inquiry-company')}>
{t("Empresa / Comercio")}
</label>
{" "}
<input aria-describedby={describe('company')} aria-invalid={err.company ? true : undefined} autoComplete="organization" className={`${INPUT} ${err.company ? ERR_BORDER : OK_BORDER}`} id={id('inquiry-company')} maxLength={160} name="company" placeholder={t("Nombre de su tabaquería o distribuidora")} ref={firstRef} required type="text" value={company} onChange={(e) => { setCompany(e.target.value); revalidate('company', { ...data, company: e.target.value }); }} />
{" "}
{fieldError('company')}
</div>
{" "}
<div>
{" "}
<label className="block font-label-sm text-label-sm uppercase text-on-surface-variant mb-1.5" htmlFor={id('inquiry-email')}>
{t("Correo electrónico")}
</label>
{" "}
<input aria-describedby={describe('email')} aria-invalid={err.email ? true : undefined} autoComplete="email" className={`${INPUT} ${err.email ? ERR_BORDER : OK_BORDER}`} id={id('inquiry-email')} maxLength={160} name="email" placeholder={t("compras@empresa.com")} required type="email" value={email} onBlur={() => { if (email.trim() || err.email) validateField(data, 'email'); }} onChange={(e) => { setEmail(e.target.value); revalidate('email', { ...data, email: e.target.value }); }} />
{" "}
{fieldError('email')}
</div>
{" "}
<div>
{" "}
<label className="block font-label-sm text-label-sm uppercase text-on-surface-variant mb-1.5" htmlFor={id('inquiry-notes')}>
{t("Volumen estimado / Notas")}
</label>
{" "}
<textarea aria-describedby={describe('notes')} aria-invalid={err.notes ? true : undefined} className={`${INPUT} ${err.notes ? ERR_BORDER : OK_BORDER}`} id={id('inquiry-notes')} maxLength={2000} name="notes" placeholder={t("Indique cantidad de cajas o requerimientos de envío...")} rows={3} value={notes} onChange={(e) => { setNotes(e.target.value); revalidate('notes', { ...data, notes: e.target.value }); }}>
</textarea>
{" "}
{fieldError('notes')}
</div>
{" "}
{state.phase === 'error' && state.network ? (
<p className="flex items-center gap-1 font-body-md text-body-md text-error" role="alert">
{" "}
<span className="material-symbols-outlined text-[16px]" aria-hidden="true">
{"error"}
</span>
{" "}
<span>{t("No se pudo enviar la consulta. Revise su conexión e inténtelo de nuevo: no se registrará dos veces.")}</span>
{" "}
</p>
) : null}
{" "}
<div className="flex justify-end gap-3 pt-2">
{" "}
<button className="px-4 py-2.5 border border-outline-variant rounded-lg font-label-lg text-label-lg text-on-surface hover:bg-surface-container" id={id('cancel-modal-btn')} type="button" onClick={onClose}>
{" "}
{t("Cancelar")}
{" "}
</button>
{" "}
<button className="px-5 py-2.5 bg-primary-container hover:bg-primary-hover text-on-primary rounded-lg font-label-lg text-label-lg transition-colors disabled:opacity-60" disabled={state.phase === 'submitting'} type="submit">
{" "}
{state.phase === 'submitting' ? t("Enviando…") : t("Enviar consulta")}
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
</div>
  );
}

/** Abre y cierra el diálogo, y devuelve el foco al botón que lo abrió. */
export function useInquiry() {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  return {
    open,
    openerRef,
    show: () => setOpen(true),
    hide: () => {
      setOpen(false);
      requestAnimationFrame(() => openerRef.current?.focus());
    },
  };
}
