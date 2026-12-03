// Páginas derivadas del aspecto de la pantalla 07 (empresa y contacto): políticas, cuenta y 404.
// Misma cabecera, pie, tipografía y bloques; el contenido llega ya dibujado para cada versión.
import { Responsive } from '@/components/Responsive';
import { CompanyFooterDesktop, CompanyFooterMobile, CompanyHeaderDesktop, CompanyHeaderMobile, type NavKey, desktopBodyClass, mobileBodyClass } from '@/views/company/chrome';

export type Variant = 'd' | 'm';

/** Clases de los bloques de la pantalla 07 que usan estas páginas (escritorio d, móvil m). */
export const ui = {
  card: { d: 'border border-outline-variant rounded-lg bg-surface-container-lowest p-6 md:p-8', m: 'border border-outline-variant rounded-lg bg-surface-container-lowest p-4' },
  cardTitle: { d: 'font-headline-sm text-headline-sm text-on-surface mb-4 pb-3 border-b border-outline-variant', m: 'font-headline-sm text-headline-sm text-on-surface mb-3 pb-2 border-b border-outline-variant' },
  h3: 'font-title-md text-title-md text-on-surface',
  p: 'font-body-md text-body-md text-on-surface-variant leading-relaxed',
  label: { d: 'block font-label-sm text-label-sm uppercase text-on-surface mb-1.5', m: 'block font-label-sm text-label-sm text-on-surface uppercase mb-1.5' },
  input: {
    d: 'w-full bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0 focus:outline-none',
    m: 'w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-0 focus:outline-2 focus:outline-primary focus:outline-offset-2',
  },
  button: {
    d: 'inline-flex items-center justify-center gap-2 bg-primary-container text-surface-container-low hover:bg-primary px-5 py-3 rounded-lg font-label-lg text-label-lg transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2',
    m: 'w-full inline-flex items-center justify-center gap-2 bg-primary-container text-surface-container-low font-label-lg text-label-lg py-3 px-5 rounded-lg hover:bg-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150',
  },
  outline: {
    d: 'inline-flex items-center justify-center gap-2 border border-on-surface text-on-surface px-4 py-2.5 rounded-lg font-label-lg text-label-lg hover:bg-surface-container transition-colors duration-150 focus:outline-2 focus:outline-primary focus:outline-offset-2',
    m: 'inline-flex items-center justify-center gap-2 border border-on-surface text-on-surface font-label-lg text-label-lg px-4 py-2 rounded-lg hover:bg-surface-container-high focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150',
  },
  link: 'text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 break-all',
  notice: 'font-body-md text-body-md text-primary bg-surface-container-lowest border border-secondary rounded-lg p-3',
};

export function LegalLayout({
  eyebrow, title, intro, active = null, desktop, mobile,
}: { eyebrow: string; title: string; intro?: string; active?: NavKey | null; desktop: React.ReactNode; mobile: React.ReactNode }) {
  return (
    <Responsive
      mobile={
        <div className={mobileBodyClass}>
          <CompanyHeaderMobile active={null} />
          <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-8">
            <section className="pb-6 border-b border-secondary">
              <p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest">{eyebrow}</p>
              <h1 className="font-display-lg-mobile text-display-lg-mobile md:font-display-lg md:text-display-lg text-on-surface mt-2">{title}</h1>
              {intro ? <p className="font-body-md text-body-md text-on-surface-variant mt-2">{intro}</p> : null}
            </section>
            <div className="pt-8 pb-10 space-y-6">{mobile}</div>
          </main>
          <CompanyFooterMobile active={active} />
        </div>
      }
      desktop={
        <div className={desktopBodyClass}>
          <CompanyHeaderDesktop active={null} />
          <main className="max-w-7xl mx-auto px-4 md:px-8 py-space-xl">
            <section>
              <div className="mb-space-lg">
                <p className="font-label-sm text-label-sm uppercase text-secondary mb-space-xs">{eyebrow}</p>
                <h1 className="font-display-lg text-display-lg text-on-surface pb-3 border-b-2 border-secondary inline-block">{title}</h1>
                {intro ? <p className="font-body-lg text-body-lg text-on-surface-variant mt-space-md max-w-3xl">{intro}</p> : null}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-start mt-space-lg">{desktop}</div>
            </section>
          </main>
          <CompanyFooterDesktop active={active} />
        </div>
      }
    />
  );
}
