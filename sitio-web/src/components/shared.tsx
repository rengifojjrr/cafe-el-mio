'use client';
// Piezas con comportamiento que comparten las vistas. No traen estilos propios: cada vista les pasa
// las clases exactas de su diseño (className) y su contenido (children).
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { FieldError } from '@/lib/forms';
import type { Lang, T } from '@/lib/i18n';
import { switchLangPath } from '@/lib/paths';
import { useCart, useI18n } from './providers';

/** Número de unidades en la cesta (el mismo en todas las cabeceras). */
export function CartCount({ className, empty }: { className?: string; empty?: React.ReactNode }) {
  const { cart } = useCart();
  if (cart.units === 0 && empty !== undefined) return <>{empty}</>;
  return (
    <span className={className} data-testid="cart-count">
      {cart.units}
    </span>
  );
}

/** Botón «Añadir»: añade qty del SKU (si ya está, acumula). data-state = idle | busy | added | error. */
export function AddToCartButton({
  sku, qty = 1, className, children, addedLabel, ariaLabel, id, onAdded,
}: { sku: string; qty?: number; className?: string; children: React.ReactNode; addedLabel?: React.ReactNode; ariaLabel?: string; id?: string; onAdded?: () => void }) {
  const { add } = useCart();
  const [state, setState] = useState<'idle' | 'busy' | 'added' | 'error'>('idle');
  useEffect(() => {
    if (state !== 'added' && state !== 'error') return;
    const h = setTimeout(() => setState('idle'), 1800);
    return () => clearTimeout(h);
  }, [state]);
  return (
    <button
      id={id}
      type="button"
      className={className}
      aria-label={ariaLabel}
      data-state={state}
      data-sku={sku}
      disabled={state === 'busy'}
      onClick={async () => {
        setState('busy');
        const ok = await add(sku, qty);
        setState(ok ? 'added' : 'error');
        if (ok) onAdded?.();
      }}
    >
      {state === 'added' && addedLabel ? addedLabel : children}
    </button>
  );
}

/** Enlace a la misma página en el otro idioma: conserva producto, filtros (consulta) y ancla. */
export function LangLink({ to, className, children, ariaLabel }: { to: Lang; className?: string; children: React.ReactNode; ariaLabel?: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [hash, setHash] = useState('');
  useEffect(() => setHash(window.location.hash), [pathname]);
  const qs = search.toString();
  const target = switchLangPath(`${pathname}${qs ? `?${qs}` : ''}${hash}`, to);
  return (
    <a href={target} hrefLang={to} lang={to} className={className} aria-label={ariaLabel} data-lang-link={to}>
      {children}
    </a>
  );
}

/** Mensaje por defecto de cada error de campo (las vistas pueden usar el texto exacto de su diseño). */
export function fieldErrorText(code: FieldError | undefined, t: T): string {
  switch (code) {
    case 'required':
      return t('Este campo es obligatorio.');
    case 'email':
      return t('Introduce un correo electrónico válido (ej. compras@empresa.com).');
    case 'too_long':
      return t('El texto es demasiado largo.');
    case 'underage':
      return t('La compra requiere ser mayor de {age} años.', { age: 21 });
    case 'destination':
      return t('Por ahora no enviamos a ese estado.');
    case 'invalid':
      return t('Revisa este dato.');
    default:
      return '';
  }
}

export function newIdempotencyKey(): string {
  return (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').padEnd(24, '0');
}

export function useLang() {
  return useI18n().lang;
}
