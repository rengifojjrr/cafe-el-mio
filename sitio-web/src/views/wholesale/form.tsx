'use client';
// Estado compartido del formulario mayorista: las dos versiones (móvil y escritorio) se dibujan en la
// misma página, así que comparten valores, errores y envío (una sola solicitud por formulario).
// El formulario abre vacío y sin error; el rojo del correo aparece al enviar o al salir del campo.
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { FieldError } from '@/lib/forms';
import type { T } from '@/lib/i18n';
import { type RequestFormState, useRequestForm } from '@/components/useRequestForm';

export type Interest = '' | 'mazos' | 'premium' | 'ambos';

export interface WholesaleValues {
  name: string;
  company: string;
  businessType: string;
  email: string;
  region: string;
  phone: string;
  interest: Interest;
  message: string;
}

export type WholesaleField = keyof WholesaleValues;

const EMPTY: WholesaleValues = { name: '', company: '', businessType: '', email: '', region: '', phone: '', interest: '', message: '' };

/** Lo que se envía: la línea de interés vacía no se manda (el esquema la exige y marca el error). */
function toData(v: WholesaleValues): Record<string, unknown> {
  const { interest, ...rest } = v;
  return interest ? { ...rest, interest } : rest;
}

interface WholesaleApi {
  values: WholesaleValues;
  state: RequestFormState;
  submitting: boolean;
  done: boolean;
  error: (f: WholesaleField) => FieldError | undefined;
  setValue: (f: WholesaleField, value: string) => void;
  blur: (f: WholesaleField) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
  newForm: () => void;
}

const Ctx = createContext<WholesaleApi | null>(null);

export function useWholesaleForm(): WholesaleApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useWholesaleForm fuera de <WholesaleFormProvider>');
  return c;
}

export function WholesaleFormProvider({ children }: { children: React.ReactNode }) {
  const { state, submit, reset, validateField } = useRequestForm('wholesale');
  const [values, setValues] = useState<WholesaleValues>(EMPTY);
  const busy = useRef(false);

  const setValue = useCallback(
    (f: WholesaleField, value: string) => {
      const next = { ...values, [f]: value } as WholesaleValues;
      setValues(next);
      // Si el campo ya estaba en rojo, se revalida al corregirlo (como el diseño al escribir el correo).
      if (state.errors[f] || f === 'interest') validateField(toData(next), f);
    },
    [values, state.errors, validateField],
  );

  const blur = useCallback(
    (f: WholesaleField) => {
      // Al salir del campo: solo se valida lo escrito (un campo vacío no se marca hasta enviar).
      if (values[f] !== '' || state.errors[f]) validateField(toData(values), f);
    },
    [values, state.errors, validateField],
  );

  const onSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (busy.current) return;
      const form = e.currentTarget;
      busy.current = true;
      try {
        const ok = await submit(toData(values));
        if (!ok) {
          // El primer campo en rojo del formulario que se envió recibe el foco.
          setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 30);
        }
      } finally {
        busy.current = false;
      }
    },
    [submit, values],
  );

  const newForm = useCallback(() => {
    reset();
    setValues(EMPTY);
  }, [reset]);

  const api = useMemo<WholesaleApi>(
    () => ({
      values,
      state,
      submitting: state.phase === 'submitting',
      done: state.phase === 'done' && Boolean(state.ref),
      error: (f) => state.errors[f],
      setValue,
      blur,
      onSubmit,
      newForm,
    }),
    [values, state, setValue, blur, onSubmit, newForm],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** Texto de cada error en el registro del diseño (usted). El del correo es el del diseño de cada versión. */
export function wholesaleErrorText(f: WholesaleField, code: FieldError | undefined, t: T, variant: 'd' | 'm'): string {
  if (!code) return '';
  if (f === 'email' && code !== 'required' && code !== 'too_long')
    return variant === 'd'
      ? t('Ingrese un correo comercial válido (ej. compras@empresa.com).')
      : t('Ingrese un correo electrónico comercial válido (ej. compras@empresa.com).');
  if (f === 'interest') return t('Seleccione una línea de interés.');
  if (f === 'phone' && code === 'invalid') return t('Ingrese un teléfono válido (ej. +1 305 555 0192).');
  if (code === 'too_long') return t('El texto es demasiado largo.');
  if (code === 'required') return t('Este campo es obligatorio.');
  return t('Revise este dato.');
}
