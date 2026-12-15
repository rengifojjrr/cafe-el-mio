// El aviso 21+ encima de la página (no la sustituye): el mismo diseño y el mismo formulario que /<lang>/acceso, que
// vuelve a esta misma ruta al responder. El contenido de debajo queda inerte (sin foco ni clics) hasta responder.
import { Responsive } from '@/components/Responsive';
import { makeT, type Lang } from '@/lib/i18n';
import { safeNext } from '@/lib/paths';
import GateDesktop from '@/views/gate/Desktop';
import GateMobile from '@/views/gate/Mobile';

export function AgeOverlay({ lang, path, denied }: { lang: Lang; path: string | null; denied: boolean }) {
  const t = makeT(lang);
  const next = safeNext(path, lang);
  return (
    <div id="age-overlay" className="fixed inset-0 z-[1000] overflow-y-auto overscroll-contain" data-testid="age-overlay">
      <Responsive
        mobile={<GateMobile t={t} lang={lang} next={next} denied={denied} />}
        desktop={<GateDesktop t={t} lang={lang} next={next} denied={denied} />}
      />
    </div>
  );
}
