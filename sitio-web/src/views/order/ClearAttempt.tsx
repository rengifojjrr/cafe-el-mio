'use client';
// Pedido pagado: el intento de compra terminó. Se olvida su clave de idempotencia y los datos guardados
// en esta pestaña, para que una compra nueva con la misma cesta sea otro pedido.
import { useEffect } from 'react';
import { ATTEMPT_STORE, FORM_STORE } from '../checkout/state';

export default function ClearAttempt() {
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(ATTEMPT_STORE);
      window.sessionStorage.removeItem(FORM_STORE);
    } catch {
      /* sin almacenamiento */
    }
  }, []);
  return null;
}
