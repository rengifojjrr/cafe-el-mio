// Piezas del acceso 21+ que comparten escritorio y móvil: los enlaces legales del estado neutral
// (lo único que se ofrece, junto con el contacto, a quien responde «No»).
import type { Lang, T } from '@/lib/i18n';
import { href } from '@/lib/paths';

const link = "font-label-sm text-label-sm text-on-surface-variant hover:text-primary focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";

export function GateLegalLinks({ t, lang, className }: { t: T; lang: Lang; className: string }) {
  return (
    <nav aria-label={t("Información legal")} className={className}>
      <a className={link} href={href(lang, 'privacy')}>{t("Privacy Policy")}</a>
      <a className={link} href={href(lang, 'terms')}>{t("Terms of Service")}</a>
      <a className={link} href={href(lang, 'cookies')}>{t("Cookie Policy")}</a>
    </nav>
  );
}
