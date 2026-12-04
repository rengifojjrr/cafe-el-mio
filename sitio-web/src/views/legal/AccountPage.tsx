// Cuenta (/[lang]/cuenta) con el aspecto de la pantalla 07: «consultar un pedido» con referencia y correo
// (formulario nativo a /api/orders/lookup, funciona sin JavaScript) y la atención a clientes. Los clientes
// no tienen usuario ni contraseña: su pedido se consulta con la referencia y el correo. Al final, la entrada del equipo a la
// app de gestión (SITE.teamAppUrl).
import { type Lang, makeT } from '@/lib/i18n';
import { SITE } from '@/lib/site';
import { LegalLayout, type Variant, ui } from './Layout';

export function AccountPage({ lang, notFoundLookup }: { lang: Lang; notFoundLookup: boolean }) {
  const t = makeT(lang);

  const help = (v: Variant) => (
    <div className={ui.card[v]}>
      <h2 className={ui.cardTitle[v]}>{t('Atención a clientes')}</h2>
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{'call'}</span>
          <div>
            <p className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t('Teléfono')}</p>
            <a className={`font-body-md text-body-md mt-0.5 inline-block ${ui.link}`} href={SITE.phoneHref}>{SITE.phoneDisplay}</a>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="material-symbols-outlined text-primary mt-0.5">{'mail'}</span>
          <div className="min-w-0">
            <p className="font-label-sm text-label-sm uppercase text-on-surface-variant">{t('Correo Electrónico')}</p>
            <a className={`font-body-md text-body-md mt-0.5 inline-block ${ui.link}`} href={SITE.emailHref}>{SITE.email}</a>
          </div>
        </div>
      </div>
    </div>
  );

  const team = (v: Variant) => (
    <div className={ui.card[v]} data-team-app="">
      <h2 className={ui.cardTitle[v]}>{t('Equipo de la empresa')}</h2>
      <p className={`${ui.p} mb-5`}>{t('¿Trabaja con nosotros? Entre a la app de gestión con su correo y su contraseña. Si aún no tiene cuenta, pida una invitación a Administración.')}</p>
      <a className={ui.outline[v]} href={SITE.teamAppUrl} rel="nofollow">
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">{'login'}</span>
        <span>{t('Abrir la app de gestión')}</span>
      </a>
    </div>
  );

  const lookup = (v: Variant) => (
    <div className={ui.card[v]} id={`${v}-consulta`}>
      <h2 className={ui.cardTitle[v]}>{t('Consultar un pedido')}</h2>
      <p className={`${ui.p} mb-5`}>{t('Indique la referencia de su pedido y el correo electrónico con el que lo realizó.')}</p>
      {notFoundLookup ? (
        <p className={`${ui.notice} mb-5`} data-lookup="not-found" role="status">
          {t('No encontramos un pedido con esa referencia y ese correo. Revise los datos e inténtelo de nuevo, o escríbanos a')}{' '}
          <a className={ui.link} href={SITE.emailHref}>{SITE.email}</a>.
        </p>
      ) : null}
      <form action="/api/orders/lookup" className="space-y-4" method="post">
        <input name="lang" type="hidden" value={lang} />
        <div className={v === 'd' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : 'space-y-4'}>
          <div>
            <label className={ui.label[v]} htmlFor={`${v}-order-ref`}>{t('Referencia del pedido')}</label>
            <input autoCapitalize="characters" autoComplete="off" className={ui.input[v]} id={`${v}-order-ref`} maxLength={40} name="ref" placeholder={t('Ej. TNC-XXXXXX')} required spellCheck={false} type="text" />
          </div>
          <div>
            <label className={ui.label[v]} htmlFor={`${v}-order-email`}>{t('Correo electrónico')}</label>
            <input autoComplete="email" className={ui.input[v]} id={`${v}-order-email`} maxLength={160} name="email" placeholder={t('compras@empresa.com')} required type="email" />
          </div>
        </div>
        <div className="pt-2">
          <button className={ui.button[v]} type="submit">
            {t('Consultar pedido')}
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <LegalLayout
      desktop={
        <>
          <div className="lg:col-span-5 space-y-6">
            {help('d')}
            {team('d')}
          </div>
          <div className="lg:col-span-7 space-y-8">{lookup('d')}</div>
        </>
      }
      eyebrow={t('Clientes y pedidos')}
      mobile={
        <>
          {lookup('m')}
          {help('m')}
          {team('m')}
        </>
      }
      title={t('Cuenta')}
    />
  );
}
