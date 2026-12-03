'use client';
// Envío de una solicitud (mayoristas, consulta de producto, contacto) con validación en el navegador
// (las mismas reglas que el servidor), una clave de idempotencia por formulario (un doble clic o un
// reintento tras un corte no crea dos solicitudes) y el estado registrada / notificada.
import { useCallback, useState } from 'react';
import { type FieldErrors, REQUEST_SCHEMAS, type RequestKind, validate } from '@/lib/forms';
import { useI18n } from './providers';
import { newIdempotencyKey } from './shared';

export type RequestPhase = 'idle' | 'submitting' | 'done' | 'error';

export interface RequestFormState {
  phase: RequestPhase;
  errors: FieldErrors;
  /** Referencia de la solicitud guardada. */
  ref: string | null;
  /** registered = guardada, el aviso al equipo quedó en cola; notified = guardada y avisada. */
  status: 'registered' | 'notified' | null;
  /** true si no hubo respuesta del servidor (se puede reintentar sin duplicar). */
  network: boolean;
}

const INITIAL: RequestFormState = { phase: 'idle', errors: {}, ref: null, status: null, network: false };

export function useRequestForm(kind: RequestKind) {
  const { lang } = useI18n();
  const [key, setKey] = useState(newIdempotencyKey);
  const [state, setState] = useState<RequestFormState>(INITIAL);

  /** Valida un campo suelto (al salir del campo), sin enviar. */
  const validateField = useCallback(
    (data: Record<string, unknown>, field: string) => {
      const v = validate(REQUEST_SCHEMAS[kind], data);
      setState((s) => {
        const errors = { ...s.errors };
        if (!v.ok && v.errors[field]) errors[field] = v.errors[field]!;
        else delete errors[field];
        return { ...s, errors };
      });
    },
    [kind],
  );

  const submit = useCallback(
    async (data: Record<string, unknown>): Promise<boolean> => {
      if (state.phase === 'submitting') return false;
      const v = validate(REQUEST_SCHEMAS[kind], data);
      if (!v.ok) {
        setState({ ...INITIAL, phase: 'error', errors: v.errors });
        return false;
      }
      setState((s) => ({ ...s, phase: 'submitting', network: false }));
      try {
        const res = await fetch('/api/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, idempotencyKey: key, lang, data: v.data }),
        });
        const body = (await res.json()) as { ok: boolean; ref?: string; status?: 'registered' | 'notified'; errors?: FieldErrors };
        if (res.ok && body.ok && body.ref) {
          setState({ phase: 'done', errors: {}, ref: body.ref, status: body.status ?? 'registered', network: false });
          return true;
        }
        setState({ ...INITIAL, phase: 'error', errors: body.errors ?? {}, network: !body.errors });
        return false;
      } catch {
        setState({ ...INITIAL, phase: 'error', network: true });
        return false;
      }
    },
    [kind, key, lang, state.phase],
  );

  /** Formulario nuevo: vacío, sin errores y con otra clave. */
  const reset = useCallback(() => {
    setKey(newIdempotencyKey());
    setState(INITIAL);
  }, []);

  return { state, submit, reset, validateField };
}
