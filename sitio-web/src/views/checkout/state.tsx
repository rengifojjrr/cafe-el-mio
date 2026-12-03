'use client';
// Estado de la compra (/[lang]/checkout), compartido por la versión móvil y la de escritorio (se dibujan
// las dos): presupuesto del servidor (GET /api/checkout), datos de contacto y entrega, paso actual,
// validación (POST step:'validate') y confirmación (POST step:'confirm') con una clave de idempotencia
// por intento guardada en sessionStorage: recargar o hacer doble clic reutiliza la misma clave (un solo
// pedido); si cambian la cesta o los datos, es otro intento y lleva otra clave.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useCart, useI18n } from '@/components/providers';
import { newIdempotencyKey } from '@/components/shared';
import { type FieldError, type FieldErrors, checkoutSchema, validate } from '@/lib/forms';
import type { T } from '@/lib/i18n';
import { href } from '@/lib/paths';

export interface QuoteLine {
  sku: string;
  name: string;
  presentation: string;
  qty: number;
  unitCents: number;
  lineCents: number;
}

/** Lo que devuelve GET /api/checkout. */
export interface Quote {
  lines: QuoteLine[];
  units: number;
  subtotalCents: number;
  unavailable: string[];
  shippingCents: number;
  totalCents: number;
  allowedStates: string[];
  minAge: number;
  paymentAvailable: boolean;
  testMode: boolean;
  /** Pedido «por confirmar»: no se cobra en línea; el equipo confirma entrega y forma de pago. */
  manual: boolean;
}

export interface CheckoutValues {
  name: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  zip: string;
  dob: string;
  ageConfirm: boolean;
}
export type CheckoutField = keyof CheckoutValues;

export type Step = 'details' | 'review';
export type Phase = 'idle' | 'validating' | 'submitting' | 'redirecting';
export type Notice =
  | { kind: 'price_changed'; totalCents: number }
  | { kind: 'unavailable'; skus: string[] }
  | { kind: 'cart_empty' }
  | { kind: 'payment_unavailable' }
  | { kind: 'network' };

const EMPTY: CheckoutValues = { name: '', email: '', phone: '', line1: '', line2: '', city: '', state: '', zip: '', dob: '', ageConfirm: false };
export const FORM_STORE = 'tnc_checkout_form';
export const ATTEMPT_STORE = 'tnc_checkout_attempt';

function readStore<V>(k: string): V | null {
  try {
    const raw = window.sessionStorage.getItem(k);
    return raw ? (JSON.parse(raw) as V) : null;
  } catch {
    return null;
  }
}
function writeStore(k: string, v: unknown): void {
  try {
    window.sessionStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* sin almacenamiento (modo privado estricto): la clave vive en memoria */
  }
}

/** La clave del intento: la misma mientras no cambien la cesta ni los datos (recarga, doble clic). */
function attemptKey(fp: string, memory: { current: { key: string; fp: string } | null }): string {
  const saved = readStore<{ key: string; fp: string }>(ATTEMPT_STORE) ?? memory.current;
  if (saved && saved.fp === fp && /^[A-Za-z0-9_-]{16,80}$/.test(saved.key)) return saved.key;
  const next = { key: newIdempotencyKey(), fp };
  memory.current = next;
  writeStore(ATTEMPT_STORE, next);
  return next.key;
}

interface CheckoutApi {
  quote: Quote;
  values: CheckoutValues;
  errors: FieldErrors;
  step: Step;
  phase: Phase;
  notice: Notice | null;
  /** Enlace al canal de consulta (empresa#contacto con el tema «pedido» y el primer SKU). */
  inquiryHref: string;
  /** Presentación de un SKU en el idioma de la página (la cesta la trae en los dos). */
  presentationOf: (l: QuoteLine) => string;
  setValue: (f: CheckoutField, v: string | boolean) => void;
  blur: (f: CheckoutField) => void;
  toReview: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
  back: () => void;
  confirm: () => Promise<void>;
  canConfirm: boolean;
}

const Ctx = createContext<CheckoutApi | null>(null);

export function useCheckout(): CheckoutApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCheckout fuera de <CheckoutProvider>');
  return c;
}

function dataOf(v: CheckoutValues): Record<string, unknown> {
  return { ...v };
}

export function CheckoutProvider({ initialQuote, children }: { initialQuote: Quote; children: React.ReactNode }) {
  const { lang } = useI18n();
  const { cart } = useCart();
  const [quote, setQuote] = useState<Quote>(initialQuote);
  const [values, setValues] = useState<CheckoutValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [step, setStep] = useState<Step>('details');
  const [phase, setPhase] = useState<Phase>('idle');
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = useRef(false);
  const memoryKey = useRef<{ key: string; fp: string } | null>(null);
  const [ready, setReady] = useState(false);

  const toAccess = useCallback(() => {
    window.location.assign(`${href(lang, 'access')}?next=${encodeURIComponent(location.pathname + location.search)}`);
  }, [lang]);

  const loadQuote = useCallback(async (): Promise<Quote | null> => {
    try {
      const res = await fetch('/api/checkout', { cache: 'no-store' });
      if (!res.ok) return null;
      const q = (await res.json()) as Quote;
      setQuote(q);
      return q;
    } catch {
      return null;
    }
  }, []);

  // Al abrir: presupuesto vigente y los datos que el visitante ya escribió en esta pestaña.
  useEffect(() => {
    const saved = readStore<Partial<CheckoutValues>>(FORM_STORE);
    if (saved) setValues((v) => ({ ...v, ...saved, ageConfirm: saved.ageConfirm === true }));
    setReady(true);
    void loadQuote();
    // Volver atrás desde el pago (caché del navegador): el botón vuelve a estar disponible.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        busy.current = false;
        setPhase('idle');
        void loadQuote();
      }
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [loadQuote]);

  useEffect(() => {
    if (ready) writeStore(FORM_STORE, values);
  }, [values, ready]);

  const fieldError = useCallback((v: CheckoutValues, f: CheckoutField): FieldError | undefined => {
    const r = validate(checkoutSchema, dataOf(v));
    return r.ok ? undefined : r.errors[f];
  }, []);

  const setValue = useCallback(
    (f: CheckoutField, val: string | boolean) => {
      const next = { ...values, [f]: val } as CheckoutValues;
      setValues(next);
      if (errors[f] || f === 'ageConfirm' || f === 'state') {
        // Un error que ya se mostró se revisa al corregir el campo (el de destino lo decide el servidor).
        const e = fieldError(next, f);
        setErrors((prev) => {
          const out = { ...prev };
          if (e) out[f] = e;
          else delete out[f];
          return out;
        });
      }
      if (notice?.kind === 'network') setNotice(null);
    },
    [values, errors, fieldError, notice],
  );

  const blur = useCallback(
    (f: CheckoutField) => {
      const val = values[f];
      if (val === '' || val === false) return;
      if (errors[f] === 'destination' || errors[f] === 'underage') return;
      const e = fieldError(values, f);
      setErrors((prev) => {
        const out = { ...prev };
        if (e) out[f] = e;
        else delete out[f];
        return out;
      });
    },
    [values, errors, fieldError],
  );

  const focusFirstError = (form: HTMLElement | null) => {
    setTimeout(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 30);
  };

  const toReview = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (busy.current) return;
      const form = e.currentTarget;
      const v = validate(checkoutSchema, dataOf(values));
      if (!v.ok) {
        setErrors(v.errors);
        focusFirstError(form);
        return;
      }
      busy.current = true;
      setPhase('validating');
      setNotice(null);
      try {
        const res = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: 'validate', lang, data: dataOf(values) }),
        });
        const body = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string; errors?: FieldErrors; error?: string };
        if (res.status === 403 && body.error === 'age_required') return toAccess();
        if (res.ok && body.ok) {
          setErrors({});
          setStep('review');
          void loadQuote();
          window.scrollTo({ top: 0 });
          return;
        }
        if (body.errors) {
          setErrors(body.errors);
          focusFirstError(form);
        } else setNotice({ kind: 'network' });
      } catch {
        setNotice({ kind: 'network' });
      } finally {
        busy.current = false;
        setPhase('idle');
      }
    },
    [values, lang, loadQuote, toAccess],
  );

  const back = useCallback(() => {
    setStep('details');
    setNotice(null);
    window.scrollTo({ top: 0 });
  }, []);

  const confirm = useCallback(async () => {
    if (busy.current) return;
    if (!quote.lines.length) {
      setNotice({ kind: 'cart_empty' });
      return;
    }
    busy.current = true;
    setPhase('submitting');
    setNotice(null);
    const fp = JSON.stringify({ lines: quote.lines.map((l) => [l.sku, l.qty]), data: values, lang });
    const key = attemptKey(fp, memoryKey);
    let redirecting = false;
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: 'confirm', lang, idempotencyKey: key, data: dataOf(values), expectedTotalCents: quote.totalCents }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean; redirectUrl?: string; code?: string; errors?: FieldErrors; skus?: string[]; totalCents?: number; error?: string;
      };
      if (res.status === 403 && body.error === 'age_required') return toAccess();
      if (res.ok && body.ok && body.redirectUrl) {
        redirecting = true;
        setPhase('redirecting');
        window.location.assign(body.redirectUrl);
        return;
      }
      switch (body.code) {
        case 'price_changed': {
          const q = await loadQuote();
          setNotice({ kind: 'price_changed', totalCents: q?.totalCents ?? body.totalCents ?? quote.totalCents });
          break;
        }
        case 'unavailable':
          setNotice({ kind: 'unavailable', skus: body.skus ?? [] });
          void loadQuote();
          break;
        case 'cart_empty':
          setNotice({ kind: 'cart_empty' });
          void loadQuote();
          break;
        case 'destination':
        case 'underage':
        case 'validation':
          setErrors(body.errors ?? {});
          setStep('details');
          window.scrollTo({ top: 0 });
          break;
        case 'payment_unavailable':
        case 'pricing_unavailable':
          setNotice({ kind: 'payment_unavailable' });
          break;
        default:
          setNotice({ kind: 'network' });
      }
    } catch {
      setNotice({ kind: 'network' });
    } finally {
      if (!redirecting) {
        busy.current = false;
        setPhase('idle');
      }
    }
  }, [quote, values, lang, loadQuote, toAccess]);

  const firstSku = quote.lines[0]?.sku ?? quote.unavailable[0] ?? cart.lines[0]?.sku;
  const inquiryHref = `${href(lang, 'company', undefined, { topic: 'pedido', sku: firstSku })}#contacto`;

  const presentationOf = useCallback(
    (l: QuoteLine) => cart.lines.find((c) => c.sku === l.sku)?.product.presentation[lang] ?? l.presentation,
    [cart.lines, lang],
  );

  const canConfirm = phase === 'idle' && quote.paymentAvailable && quote.lines.length > 0 && quote.unavailable.length === 0;

  const api = useMemo<CheckoutApi>(
    () => ({ quote, values, errors, step, phase, notice, inquiryHref, presentationOf, setValue, blur, toReview, back, confirm, canConfirm }),
    [quote, values, errors, step, phase, notice, inquiryHref, presentationOf, setValue, blur, toReview, back, confirm, canConfirm],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** Texto de cada error de la compra (registro «usted», como los formularios del diseño). */
export function checkoutErrorText(f: CheckoutField, code: FieldError | undefined, value: string | boolean, t: T, minAge: number): string {
  if (!code) return '';
  const empty = value === '' || value === false;
  if (code === 'destination') return t('Por ahora no enviamos a ese estado.');
  if (code === 'underage') return t('La compra requiere tener {age} años o más.', { age: minAge });
  if (code === 'too_long') return t('El texto es demasiado largo.');
  if (f === 'ageConfirm') return t('Debe confirmar que tiene {age} años o más.', { age: minAge });
  if (f === 'state' && empty) return t('Seleccione un estado.');
  if (empty || code === 'required') return t('Este campo es obligatorio.');
  switch (f) {
    case 'email':
      return t('Ingrese un correo electrónico válido (ej. nombre@correo.com).');
    case 'phone':
      return t('Ingrese un teléfono válido (ej. +1 305 555 0192).');
    case 'zip':
      return t('Ingrese un código postal válido (5 dígitos).');
    case 'dob':
      return t('Ingrese una fecha de nacimiento válida.');
    default:
      return t('Revise este dato.');
  }
}
