'use client';
// Contexto del navegador: idioma (con su t) y cesta compartida por cabecera, catálogo, ficha y cesta.
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { type Lang, makeT, type T } from '@/lib/i18n';
import { href } from '@/lib/paths';
import type { Cart } from '@/server/cart';

const I18nCtx = createContext<{ lang: Lang; t: T }>({ lang: 'es', t: makeT('es') });

export function useI18n() {
  return useContext(I18nCtx);
}

export type CartError = 'unknown_sku' | 'unavailable' | 'bad_qty' | 'age_required' | 'network';

interface CartApi {
  cart: Cart;
  busy: boolean;
  error: CartError | null;
  /** Último SKU añadido (para el aviso «Añadido a la cesta»). */
  lastAdded: { sku: string; qty: number; at: number } | null;
  add: (sku: string, qty?: number) => Promise<boolean>;
  setQty: (sku: string, qty: number) => Promise<boolean>;
  remove: (sku: string) => Promise<boolean>;
  clear: () => Promise<boolean>;
}

const CartCtx = createContext<CartApi | null>(null);

export function useCart(): CartApi {
  const c = useContext(CartCtx);
  if (!c) throw new Error('useCart fuera de <Providers>');
  return c;
}

export function Providers({ lang, initialCart, children }: { lang: Lang; initialCart: Cart; children: React.ReactNode }) {
  const t = useMemo(() => makeT(lang), [lang]);
  const [cart, setCart] = useState<Cart>(initialCart);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CartError | null>(null);
  const [lastAdded, setLastAdded] = useState<CartApi['lastAdded']>(null);

  const call = useCallback(
    async (body: Record<string, unknown>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch('/api/cart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = (await res.json()) as Cart & { error?: CartError };
        if (!res.ok) {
          setError(data.error ?? 'network');
          if (data.error === 'age_required') window.location.assign(`${href(lang, 'access')}?next=${encodeURIComponent(location.pathname + location.search)}`);
          return false;
        }
        setCart(data);
        return true;
      } catch {
        setError('network');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [lang],
  );

  const api = useMemo<CartApi>(
    () => ({
      cart, busy, error, lastAdded,
      add: async (sku, qty = 1) => {
        const ok = await call({ action: 'add', sku, qty });
        if (ok) setLastAdded({ sku, qty, at: Date.now() });
        return ok;
      },
      setQty: (sku, qty) => call({ action: 'set', sku, qty }),
      remove: (sku) => call({ action: 'remove', sku }),
      clear: () => call({ action: 'clear' }),
    }),
    [cart, busy, error, lastAdded, call],
  );

  return (
    <I18nCtx.Provider value={{ lang, t }}>
      <CartCtx.Provider value={api}>{children}</CartCtx.Provider>
    </I18nCtx.Provider>
  );
}
