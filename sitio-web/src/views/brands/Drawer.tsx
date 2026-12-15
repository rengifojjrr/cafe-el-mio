'use client';
// Menú lateral del móvil (marcado del diseño 05 móvil). Lo usan también las fichas de producto, cuyo
// diseño móvil tiene el botón de menú pero no dibujaba el panel. Se abre con el botón de menú, se cierra
// con la X, tocando el fondo o con Escape; mientras está cerrado es inerte (no recibe foco).
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/providers';
import { LangLink } from '@/components/shared';
import { contactHref, href } from '@/lib/paths';

export type NavKey = 'catalog' | 'brands' | 'wholesale' | 'company' | 'contact';

const FOCUSABLE = 'a[href],button:not([disabled])';
const ITEM = 'flex items-center gap-3 font-label-lg text-label-lg hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150';

export function useDrawer() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return {
    open,
    buttonRef,
    show: () => setOpen(true),
    hide: () => {
      setOpen(false);
      requestAnimationFrame(() => buttonRef.current?.focus());
    },
  };
}

export function MobileDrawer({ open, onClose, active }: { open: boolean; onClose: () => void; active: NavKey }) {
  const { lang, t } = useI18n();
  const asideRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !asideRef.current) return;
      const items = [...asideRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (!asideRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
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
  }, [open]);

  const links: { key: NavKey; to: string; icon: string; label: string }[] = [
    { key: 'catalog', to: href(lang, 'catalog'), icon: 'inventory_2', label: t('Catalog') },
    { key: 'brands', to: href(lang, 'brands'), icon: 'workspace_premium', label: t('Brands') },
    { key: 'wholesale', to: href(lang, 'wholesale'), icon: 'storefront', label: t('Wholesale') },
    { key: 'company', to: href(lang, 'company'), icon: 'business', label: t('Company') },
    { key: 'contact', to: contactHref(lang), icon: 'mail', label: t('Contact') },
  ];
  const other = lang === 'es' ? 'en' : 'es';

  return (
<>
<div aria-hidden="true" className={`fixed inset-0 z-40 bg-on-surface/30${open ? '' : ' hidden'}`} id="m-drawer-backdrop" onClick={onClose}>
</div>
{" "}
<aside aria-hidden={!open} aria-label={t("Navegación principal")} className={`fixed top-0 left-0 z-50 h-full w-72 bg-surface border-r border-outline-variant transform ${open ? 'translate-x-0' : '-translate-x-full'} transition-transform duration-200 ease-out`} id="m-side-drawer" inert={!open} ref={asideRef}>
{" "}
<div className="flex flex-col justify-between h-full w-72 p-6">
{" "}
<div>
{" "}
<div className="flex items-start justify-between pb-6 border-b border-outline-variant">
{" "}
<div>
{" "}
<p className="font-headline-sm text-headline-sm text-primary">
{t("Tobacco National Company")}
</p>
{" "}
<p className="font-label-sm text-label-sm text-on-surface-variant mt-1">
{t("B2B Wholesale Catalog")}
</p>
{" "}
</div>
{" "}
<button aria-label={t("Cerrar menú")} className="p-1 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2" id="m-menu-close-btn" ref={closeBtnRef} type="button" onClick={onClose}>
{" "}
<span className="material-symbols-outlined">
{"close"}
</span>
{" "}
</button>
{" "}
</div>
{" "}
<nav className="mt-6 flex flex-col gap-4">
{links.map((l) => (
<Link aria-current={l.key === active ? 'page' : undefined} className={`${ITEM} ${l.key === active ? 'text-primary font-bold' : 'text-on-surface-variant'}`} href={l.to} key={l.key} onClick={onClose}>
{" "}
<span className="material-symbols-outlined" style={l.key === active ? { fontVariationSettings: "'FILL' 1" } : undefined}>
{l.icon}
</span>
{" "}
<span>
{l.label}
</span>
{" "}
</Link>
))}
</nav>
{" "}
<div className="mt-8">
{" "}
<Link className="block w-full text-center bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-4 rounded-lg hover:bg-primary-hover transition-colors duration-150" href={href(lang, 'wholesale')} onClick={onClose}>
{" "}
{t("Wholesale Application")}
{" "}
</Link>
{" "}
</div>
{" "}
</div>
{" "}
<div className="pt-6 border-t border-outline-variant flex flex-col gap-3">
{" "}
<Link className="flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-150" href={href(lang, 'account')} onClick={onClose}>
{" "}
<span className="material-symbols-outlined">
{"person"}
</span>
{" "}
<span>
{t("Account")}
</span>
{" "}
</Link>
{" "}
<LangLink ariaLabel={other === 'en' ? 'English' : 'Español'} className="flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-150" to={other}>
{" "}
<span className="material-symbols-outlined">
{"language"}
</span>
{" "}
<span>
{t("ES / EN")}
</span>
{" "}
</LangLink>
{" "}
</div>
{" "}
</div>
{" "}
</aside>
</>
  );
}
