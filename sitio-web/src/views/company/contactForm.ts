'use client';
// Estado del formulario de contacto (pantalla 07), compartido por el escritorio y el móvil: datos
// controlados, validación al salir del campo y al enviar (mismas reglas que el servidor), envío con
// useRequestForm('contact') y «nueva consulta» tras el éxito.
import { useCallback, useRef, useState } from 'react';
import type { FieldError } from '@/lib/forms';
import type { T } from '@/lib/i18n';
import { useRequestForm } from '@/components/useRequestForm';

export type ContactField = 'topic' | 'sku' | 'name' | 'email' | 'message';
export type ContactData = Record<ContactField, string>;

export type { ContactPrefill } from './topics';

/** Texto de error de cada campo, en el registro formal del formulario de contacto. */
export function contactErrorText(code: FieldError | undefined, t: T): string {
  switch (code) {
    case 'required':
      return t('Complete este campo.');
    case 'email':
      return t('Ingrese un correo electrónico válido (ej. compras@empresa.com).');
    case 'too_long':
      return t('El texto es demasiado largo.');
    case undefined:
      return '';
    default:
      return t('Revise este dato.');
  }
}

export function useContactForm(initial: ContactData) {
  const { state, submit, reset, validateField } = useRequestForm('contact');
  const [data, setData] = useState<ContactData>(initial);
  const formRef = useRef<HTMLFormElement>(null);

  const change = useCallback(
    (field: ContactField) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const next = { ...data, [field]: e.target.value };
      setData(next);
      // Un campo en rojo se vuelve a comprobar mientras se corrige.
      if (state.errors[field]) validateField(next, field);
    },
    [data, state.errors, validateField],
  );

  const blur = useCallback(
    (field: ContactField) => () => {
      if (data[field].trim() || state.errors[field]) validateField(data, field);
    },
    [data, state.errors, validateField],
  );

  const onSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const ok = await submit(data);
      if (!ok) {
        // El foco va al primer campo con error (lectores de pantalla y teclado).
        requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      }
    },
    [data, submit],
  );

  /** Formulario nuevo tras una consulta enviada: vacío (conserva el tema) y con otra clave. */
  const again = useCallback(() => {
    reset();
    setData({ topic: data.topic, sku: '', name: '', email: '', message: '' });
  }, [reset, data.topic]);

  return { state, data, change, blur, onSubmit, again, formRef };
}
