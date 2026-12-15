'use client';
// Cabecera y pie de la pantalla 07 (empresa y contacto), con enlaces reales. Los reutilizan la propia
// página de empresa y las páginas derivadas de su aspecto (políticas, cuenta, 404). Clases del diseño.
import { CartCount, LangLink } from '@/components/shared';
import { useI18n } from '@/components/providers';
import { SITE } from '@/lib/site';
import type { Lang, T } from '@/lib/i18n';
import { contactHref, href, searchHref } from '@/lib/paths';
import { useDrawer } from './useDrawer';

export type NavKey = 'catalog' | 'brands' | 'wholesale' | 'company' | 'contact' | 'privacy' | 'terms' | 'cookies';

export const desktopBodyClass = 'bg-surface-container-low text-on-surface font-body-md text-body-md antialiased selection:bg-primary-fixed selection:text-on-primary-fixed';
export const mobileBodyClass = 'bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col';

const otherLang = (lang: Lang): Lang => (lang === 'es' ? 'en' : 'es');

function mainLinks(lang: Lang, t: T): { key: NavKey; href: string; label: string; icon: string }[] {
  return [
    { key: 'catalog', href: href(lang, 'catalog'), label: t('Catalog'), icon: 'inventory_2' },
    { key: 'brands', href: href(lang, 'brands'), label: t('Brands'), icon: 'workspace_premium' },
    { key: 'wholesale', href: href(lang, 'wholesale'), label: t('Wholesale'), icon: 'storefront' },
    { key: 'company', href: href(lang, 'company'), label: t('Company'), icon: 'business' },
    { key: 'contact', href: contactHref(lang), label: t('Contact'), icon: 'mail' },
  ];
}

function footerLinks(lang: Lang, t: T): { key: NavKey; href: string; label: string }[] {
  return [
    ...mainLinks(lang, t),
    { key: 'privacy', href: href(lang, 'privacy'), label: t('Privacy Policy') },
    { key: 'terms', href: href(lang, 'terms'), label: t('Terms of Service') },
    { key: 'cookies', href: href(lang, 'cookies'), label: t('Cookie Policy') },
  ];
}

/** «© TOBACCO NATIONAL & COMPANY LLC • Doral, FL • …» con los datos de SITE. */
export function copyrightLine(t: T): string {
  return `© ${SITE.legalName} • ${SITE.city}, ${SITE.region} • ${t('Phone & Email Support')}`;
}

const focus = 'focus:outline-2 focus:outline-primary focus:outline-offset-2';

// ───────────────────────── Escritorio ─────────────────────────

export function CompanyHeaderDesktop({ active }: { active?: NavKey | null }) {
  const { lang, t } = useI18n();
  return (
    <header className="tema-marino bg-surface dark:bg-inverse-surface border-b border-outline-variant dark:border-outline w-full">
      <div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-20">
        <a className={`font-headline-md text-headline-md text-primary dark:text-inverse-primary font-bold tracking-tight ${focus} transition-colors duration-150`} href={href(lang, 'home')}>
          {t('Tobacco National Company')}
        </a>
        <nav aria-label={t('Primary Navigation')} className="hidden md:flex items-center gap-8">
          {mainLinks(lang, t).map((l) => (
            <a
              key={l.key}
              aria-current={active === l.key ? 'page' : undefined}
              className={
                active === l.key
                  ? `font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 dark:border-inverse-primary dark:text-inverse-primary ${focus} transition-colors duration-150`
                  : `font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`
              }
              href={l.href}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-5">
          <a className={`hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`} href={href(lang, 'account')}>
            {t('Account')}
          </a>
          <LangLink to={otherLang(lang)} ariaLabel={t('Cambiar idioma')} className={`hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`}>
            {t('ES / EN')}
          </LangLink>
          <div className="flex items-center gap-3 pl-2 border-l border-outline-variant">
            <a aria-label={t('Search')} className={`text-on-surface-variant hover:text-primary ${focus} transition-colors duration-150 flex items-center`} href={searchHref(lang)}>
              <span aria-hidden="true" className="material-symbols-outlined">{'search'}</span>
            </a>
            <a aria-label={t('Shopping Cart')} className={`text-on-surface-variant hover:text-primary ${focus} transition-colors duration-150 flex items-center`} href={href(lang, 'cart')}>
              <span aria-hidden="true" className="material-symbols-outlined">{'shopping_cart'}</span>
              <CartCount empty={null} className="font-label-sm text-label-sm tabular-nums text-primary" />
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}

export function CompanyFooterDesktop({ active }: { active?: NavKey | null }) {
  const { lang, t } = useI18n();
  return (
    <footer className="tema-marino bg-surface-container-low dark:bg-inverse-surface border-t border-outline-variant dark:border-outline mt-space-xl">
      <div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-2">
          <p className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary">{t('Tobacco National Company')}</p>
          <p className="font-body-md text-body-md text-on-surface-variant dark:text-surface-variant">{copyrightLine(t)}</p>
        </div>
        <nav aria-label={t('Footer Navigation')} className="flex flex-wrap gap-x-6 gap-y-2">
          {footerLinks(lang, t).map((l) => (
            <a
              key={l.key}
              aria-current={active === l.key ? 'page' : undefined}
              className={
                active === l.key
                  ? `font-label-sm text-label-sm text-primary dark:text-inverse-primary ${focus} transition-colors duration-150`
                  : `font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`
              }
              href={l.href}
            >
              {l.label}
            </a>
          ))}
          <a
            className={`font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`}
            href={SITE.teamAppUrl}
            rel="nofollow"
          >
            {t('Acceso del equipo')}
          </a>
        </nav>
      </div>
    </footer>
  );
}

// ───────────────────────── Móvil ─────────────────────────

export function CompanyHeaderMobile({ active }: { active?: NavKey | null }) {
  const { lang, t } = useI18n();
  const d = useDrawer();
  const links = mainLinks(lang, t);
  return (
    <>
      <header className="tema-marino bg-surface dark:bg-inverse-surface border-b border-outline-variant dark:border-outline sticky top-0 z-40">
        <div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 md:px-8 h-16">
          <div className="flex items-center gap-3">
            <button
              ref={d.openBtn}
              aria-controls="m-mobile-drawer"
              aria-expanded={d.open}
              aria-label={t('Open navigation menu')}
              className={`md:hidden p-1.5 -ml-1.5 text-primary dark:text-inverse-primary hover:text-secondary ${focus} transition-colors duration-150`}
              id="m-menu-open-btn"
              onClick={d.show}
              type="button"
            >
              <span aria-hidden="true" className="material-symbols-outlined">{'menu'}</span>
            </button>
            <a className="font-headline-sm text-headline-sm md:font-headline-md md:text-headline-md text-primary dark:text-inverse-primary tracking-tight" href={href(lang, 'home')}>
              {t('Tobacco National Company')}
            </a>
          </div>
          <nav aria-label={t('Primary Navigation')} className="hidden md:flex items-center gap-6">
            {links.map((l) => (
              <a
                key={l.key}
                aria-current={active === l.key ? 'page' : undefined}
                className={
                  active === l.key
                    ? `font-label-lg text-label-lg border-b-2 border-primary text-primary pb-1 dark:border-inverse-primary dark:text-inverse-primary ${focus} transition-colors duration-150`
                    : `font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`
                }
                href={l.href}
              >
                {l.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <LangLink to={otherLang(lang)} ariaLabel={t('Cambiar idioma')} className="hidden sm:inline-block font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant">
              {t('ES / EN')}
            </LangLink>
            <a className={`hidden sm:inline-block font-label-lg text-label-lg text-primary dark:text-inverse-primary hover:text-secondary ${focus} transition-colors duration-150`} href={href(lang, 'account')}>
              {t('Account')}
            </a>
            <a aria-label={t('search')} className={`p-1.5 text-on-surface-variant hover:text-primary dark:text-surface-variant dark:hover:text-inverse-primary ${focus} transition-colors duration-150`} href={searchHref(lang)}>
              <span aria-hidden="true" className="material-symbols-outlined">{'search'}</span>
            </a>
            <a aria-label={t('shopping_cart')} className={`relative p-1.5 text-on-surface-variant hover:text-primary dark:text-surface-variant dark:hover:text-inverse-primary ${focus} transition-colors duration-150`} href={href(lang, 'cart')}>
              <span aria-hidden="true" className="material-symbols-outlined">{'shopping_cart'}</span>
              <CartCount empty={null} className="absolute -top-0.5 -right-1 font-label-sm text-label-sm tabular-nums text-primary" />
            </a>
          </div>
        </div>
      </header>
      <div aria-hidden="true" className={`fixed inset-0 bg-on-surface/40 z-50 transition-opacity duration-150${d.open ? '' : ' hidden'}`} id="m-mobile-drawer-backdrop" onClick={d.hide} />
      <aside
        ref={d.panel}
        aria-label={t('Mobile Navigation Drawer')}
        className={`fixed top-0 left-0 h-full w-72 bg-surface dark:bg-inverse-surface border-r border-outline-variant dark:border-outline z-50 ${d.open ? 'translate-x-0' : '-translate-x-full'} transition-transform duration-200 flex flex-col justify-between p-6`}
        id="m-mobile-drawer"
        inert={!d.open}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a')) d.hide();
        }}
      >
        <div>
          <div className="flex items-start justify-between pb-6 border-b border-outline-variant">
            <div>
              <p className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary">{t('Tobacco National Company')}</p>
              <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">{t('B2B Wholesale Catalog')}</p>
            </div>
            <button ref={d.closeBtn} aria-label={t('Close navigation menu')} className={`p-1 text-on-surface-variant hover:text-primary ${focus}`} id="m-menu-close-btn" onClick={d.hide} type="button">
              <span aria-hidden="true" className="material-symbols-outlined">{'close'}</span>
            </button>
          </div>
          <nav aria-label={t('Drawer Navigation')} className="mt-6 flex flex-col gap-4">
            {links.map((l) => (
              <a
                key={l.key}
                aria-current={active === l.key ? 'page' : undefined}
                className={
                  active === l.key
                    ? `flex items-center gap-3 font-label-lg text-label-lg text-primary font-bold dark:text-inverse-primary ${focus} transition-colors duration-150`
                    : `flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`
                }
                href={l.href}
              >
                <span aria-hidden="true" className="material-symbols-outlined">{l.icon}</span>
                <span>{l.label}</span>
              </a>
            ))}
          </nav>
          <div className="mt-8 pt-6 border-t border-outline-variant">
            <a className={`block w-full text-center bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg hover:bg-primary-hover ${focus} transition-colors duration-150`} href={href(lang, 'wholesale')}>
              {t('Wholesale Application')}
            </a>
          </div>
        </div>
        <div className="pt-6 border-t border-outline-variant flex flex-col gap-3">
          <a className={`flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant hover:text-primary ${focus}`} href={href(lang, 'account')}>
            <span aria-hidden="true" className="material-symbols-outlined">{'person'}</span>
            <span>{t('Account')}</span>
          </a>
          <LangLink to={otherLang(lang)} ariaLabel={t('Cambiar idioma')} className={`flex items-center gap-3 font-label-lg text-label-lg text-on-surface-variant hover:text-primary ${focus} text-left`}>
            <span aria-hidden="true" className="material-symbols-outlined">{'language'}</span>
            <span>{t('ES / EN')}</span>
          </LangLink>
        </div>
      </aside>
    </>
  );
}

export function CompanyFooterMobile({ active }: { active?: NavKey | null }) {
  const { lang, t } = useI18n();
  return (
    <footer className="tema-marino bg-surface-container-low dark:bg-inverse-surface border-t border-outline-variant dark:border-outline mt-auto">
      <div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-10">
        <div className="flex flex-col gap-6">
          <div>
            <p className="font-headline-sm text-headline-sm text-primary dark:text-inverse-primary">{t('Tobacco National Company')}</p>
            <p className="font-body-md text-body-md text-on-surface-variant dark:text-surface-variant mt-1">{copyrightLine(t)}</p>
          </div>
          <nav aria-label={t('Footer Navigation')} className="flex flex-wrap gap-x-5 gap-y-2">
            {footerLinks(lang, t).map((l) => (
              <a
                key={l.key}
                aria-current={active === l.key ? 'page' : undefined}
                className={
                  active === l.key
                    ? `font-label-sm text-label-sm text-primary dark:text-inverse-primary hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`
                    : `font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`
                }
                href={l.href}
              >
                {l.label}
              </a>
            ))}
            <a
              className={`font-label-sm text-label-sm text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-inverse-primary ${focus} transition-colors duration-150`}
              href={SITE.teamAppUrl}
              rel="nofollow"
            >
              {t('Acceso del equipo')}
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
