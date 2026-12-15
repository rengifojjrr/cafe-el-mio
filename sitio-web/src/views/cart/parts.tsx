'use client';
// Piezas de la pantalla 08 (cesta) que reutilizan las vistas derivadas de la compra (compra, pago de
// prueba, pedido): la cabecera y el pie de escritorio del diseño de la cesta, ya con enlaces reales, y la
// miniatura de una línea (foto local del producto o su tratamiento tipográfico, como en el catálogo).
 
import { useEffect } from 'react';
import { CartCount, LangLink } from '@/components/shared';
import { useCart, useI18n } from '@/components/providers';
import type { Lang } from '@/lib/i18n';
import { contactHref, href, searchHref } from '@/lib/paths';
import { SITE } from '@/lib/site';
import { imageFitOf } from '@/lib/products';
import type { CartLine } from '@/server/cart';

const NAV = "font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const FOOT = "font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";

/** Mantiene el título de la pestaña («Cesta (N) — …») al cambiar la cesta sin recargar. */
export function CartTitleSync() {
  const { t } = useI18n();
  const { cart } = useCart();
  useEffect(() => {
    document.title = t('Cesta ({n}) — Tobacco National Company', { n: cart.units });
  }, [cart.units, t]);
  return null;
}

/** Presentación de una línea en el idioma de la página (la ficha de la cesta trae las dos). */
export function linePresentation(p: Pick<CartLine['product'], 'presentation'>, lang: Lang): string {
  return p.presentation[lang];
}

/** Miniatura de una línea: la foto local o, si no hay, el tratamiento tipográfico del diseño. */
export function Thumb({ product, alt }: { product: Pick<CartLine['product'], 'image' | 'typo'> & { imageSource?: CartLine['product']['imageSource'] }; alt: string }) {
  if (product.image) return <img alt={alt} className={`w-full h-full ${imageFitOf(product)}`} src={product.image} />;
  return (
    <div aria-label={alt} className="w-full h-full flex flex-col items-center justify-center text-center px-1" role="img">
      <span className="font-title-md text-title-md text-primary tabular-nums leading-none">
        {product.typo.big}
      </span>
      <span className="font-label-sm text-label-sm text-secondary uppercase mt-1 leading-tight">
        {product.typo.small}
      </span>
    </div>
  );
}

/** Cabecera de escritorio de la pantalla 08 (cesta). */
export function CartHeaderDesktop() {
  const { t, lang } = useI18n();
  return (
<header className="tema-marino bg-surface dark:bg-inverse-surface w-full sticky top-0 z-30">
{" "}
<div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-20">
{" "}
<div className="flex items-center gap-10">
{" "}
<a className="font-headline-md text-headline-md text-primary dark:text-inverse-primary font-bold tracking-tight focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</a>
{" "}
<nav aria-label={t("Navegación principal")} className="hidden md:flex items-center gap-7">
{" "}
<a className={NAV} href={href(lang, 'catalog')}>
{t("Catalog")}
</a>
{" "}
<a className={NAV} href={href(lang, 'brands')}>
{t("Brands")}
</a>
{" "}
<a className={NAV} href={href(lang, 'wholesale')}>
{t("Wholesale")}
</a>
{" "}
<a className={NAV} href={href(lang, 'company')}>
{t("Company")}
</a>
{" "}
<a className={NAV} href={contactHref(lang)}>
{t("Contact")}
</a>
{" "}
</nav>
{" "}
</div>
{" "}
<div className="flex items-center gap-5">
{" "}
<a className="hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'account')}>
{t("Account")}
</a>
{" "}
<LangLink to={lang === 'es' ? 'en' : 'es'} ariaLabel={t("Cambiar idioma")} className="hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150">
{t("ES / EN")}
</LangLink>
{" "}
<div className="flex items-center gap-3 pl-2">
{" "}
<a aria-label={t("Buscar")} className="p-1.5 text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={searchHref(lang)}>
{" "}
<span className="material-symbols-outlined text-[22px]">
{"search"}
</span>
{" "}
</a>
{" "}
<a aria-label={t("Cesta")} className="relative p-1.5 text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150" href={href(lang, 'cart')}>
{" "}
<span className="material-symbols-outlined text-[22px]">
{"shopping_cart"}
</span>
{" "}
<CartCount className="absolute -top-0.5 -right-0.5 bg-primary-container text-on-primary font-label-sm text-label-sm w-4 h-4 rounded-full flex items-center justify-center tabular-nums" />
{" "}
</a>
{" "}
</div>
{" "}
</div>
{" "}
</div>
{" "}
</header>
  );
}

/** Pie de escritorio de la pantalla 08 (cesta). */
export function CartFooterDesktop() {
  const { t, lang } = useI18n();
  return (
<footer className="tema-marino bg-surface-container-low dark:bg-inverse-surface border-t border-outline-variant dark:border-outline mt-auto">
{" "}
<div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10">
{" "}
<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-8 border-b border-outline-variant">
{" "}
<a className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary" href={href(lang, 'home')}>
{" "}
{t("Tobacco National Company")}
{" "}
</a>
{" "}
<nav aria-label={t("Navegación del pie")} className="flex flex-wrap gap-x-6 gap-y-2">
{" "}
<a className={FOOT} href={href(lang, 'catalog')}>
{t("Catalog")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'brands')}>
{t("Brands")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'wholesale')}>
{t("Wholesale")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'company')}>
{t("Company")}
</a>
{" "}
<a className={FOOT} href={contactHref(lang)}>
{t("Contact")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'privacy')}>
{t("Privacy Policy")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'terms')}>
{t("Terms of Service")}
</a>
{" "}
<a className={FOOT} href={href(lang, 'cookies')}>
{t("Cookie Policy")}
</a>
{" "}
<a className={FOOT} href={SITE.teamAppUrl} rel="nofollow">
{t("Acceso del equipo")}
</a>
{" "}
</nav>
{" "}
</div>
{" "}
<div className="pt-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
{" "}
<p className="font-body-md text-body-md text-on-surface-variant dark:text-surface-variant">
{" "}
{t("© TOBACCO NATIONAL & COMPANY LLC • Doral, FL • Phone & Email Support")}
{" "}
</p>
{" "}
</div>
{" "}
</div>
{" "}
</footer>
  );
}
