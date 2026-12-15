// Piezas del pedido (vista derivada de la cesta 08): estado con su acción (continuar / reintentar el
// pago con un formulario nativo a /api/orders/pay: mismo pedido, sin duplicados), aviso de prueba y
// aviso de pago no disponible. Componentes de servidor: reciben t.
 
import type { Lang, T } from '@/lib/i18n';
import { href } from '@/lib/paths';
import type { Order, OrderLine } from '@/server/orders';

export interface ViewLine extends OrderLine {
  /** Foto local o tratamiento tipográfico del producto (null si ya no está en el catálogo). */
  product: { image: string | null; typo: { big: string; small: string } } | null;
}

export interface OrderViewProps {
  t: T;
  lang: Lang;
  order: Order;
  lines: ViewLine[];
  /** Token del enlace (?t=) cuando el acceso no viene de la cookie: el reintento lo necesita. */
  linkToken: string | null;
  /** El reintento anterior no pudo abrir el pago (?pago=no-disponible). */
  payUnavailable: boolean;
  inquiryHref: string;
}

const BTN = "w-full sm:w-auto bg-primary-container hover:bg-primary-hover text-surface-container-low font-label-lg text-label-lg py-3 px-6 rounded-lg inline-flex items-center justify-center gap-2 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const LINK = "inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";

export function statusLabel(s: Order['status'], t: T): string {
  switch (s) {
    case 'paid':
      return t('Pagado');
    case 'payment_failed':
      return t('Pago rechazado');
    case 'cancelled':
      return t('Cancelado');
    default:
      return t('Pendiente de pago');
  }
}

export function TestNotice({ t }: { t: T }) {
  return (
<div className="p-3.5 bg-surface-container-low border border-secondary rounded flex items-start gap-3" data-testid="test-mode-banner" role="note">
<span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
{"science"}
</span>
<p className="font-body-md text-body-md text-on-surface-variant">
<strong className="font-label-lg text-label-lg text-on-surface">
{t("PEDIDO DE PRUEBA — no se cobró dinero real")}
</strong>
</p>
</div>
  );
}

export function PayUnavailableNotice({ t, inquiryHref }: { t: T; inquiryHref: string }) {
  return (
<div className="p-3.5 bg-surface-container-lowest border border-error rounded flex items-start gap-3" data-testid="payment-unavailable" role="alert">
<span className="material-symbols-outlined text-error text-[20px] shrink-0 mt-0.5">
{"error"}
</span>
<div className="font-body-md text-body-md text-on-surface-variant">
<p className="font-label-lg text-label-lg text-on-surface">
{t("El pago en línea no está disponible en este momento.")}
</p>
<p>
{t("Su pedido se conserva. Puede reintentar más tarde o consultarlo con nuestro equipo.")}
</p>
<a className={`${LINK} mt-2`} href={inquiryHref}>
<span>
{t("Consultar el pedido")}
</span>
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
</a>
</div>
</div>
  );
}

/** Pedido «por confirmar» (sin pago en línea): lo que el equipo marcó en la app de gestión. */
export function manualStatus(order: Order, t: T): { label: string; body: string; icon: string } {
  switch (order.teamStatus) {
    case 'en_curso':
      return { label: t('Pedido confirmado'), body: t('Nuestro equipo confirmó su pedido y está coordinando la entrega y el pago con usted.'), icon: 'local_shipping' };
    case 'resuelto':
      return { label: t('Pedido entregado'), body: t('Este pedido figura como entregado. Gracias por su compra.'), icon: 'check_circle' };
    case 'descartado':
      return { label: t('Pedido cancelado'), body: t('Este pedido fue cancelado. Si cree que es un error, consúltelo con nuestro equipo.'), icon: 'block' };
    default:
      return {
        label: t('Pedido recibido · por confirmar'),
        body: t('No se cobró nada en línea. Nuestro equipo le contactará en {email} para confirmar la entrega y la forma de pago.', { email: order.customer.email }),
        icon: 'schedule',
      };
  }
}

function ManualStatusCard({ t, lang, order, inquiryHref }: OrderViewProps) {
  const m = manualStatus(order, t);
  const ts = order.teamStatus ?? 'nuevo';
  return (
<div className={`bg-surface-container-lowest border ${ts === 'resuelto' ? 'border-secondary' : 'border-outline-variant'} rounded-lg p-4 md:p-6 flex items-start gap-3`} data-status={`manual-${ts}`} data-testid="order-status">
<span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
{m.icon}
</span>
<div className="flex-1 space-y-1">
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant">
{t("Estado del pedido")}
</p>
<p className="font-headline-sm text-headline-sm text-on-surface" data-testid="order-status-label">
{m.label}
</p>
<p className="font-body-md text-body-md text-on-surface-variant">
{m.body}
</p>
{ts === 'resuelto' ? (
<a className={`${LINK} pt-2`} href={href(lang, 'catalog')}>
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
{t("Seguir explorando")}
</a>
) : (
<a className={`${LINK} pt-2`} href={inquiryHref}>
{t("Consultar el pedido")}
</a>
)}
</div>
</div>
  );
}

/** Estado del pedido y su acción. */
export function StatusCard(props: OrderViewProps & { prefix: 'm' | 'd' }) {
  if (props.order.paymentProvider === 'manual') return <ManualStatusCard {...props} />;
  const { t, lang, order, linkToken, inquiryHref, prefix } = props;
  const s = order.status;
  const icon = s === 'paid' ? 'check_circle' : s === 'payment_failed' ? 'error' : s === 'cancelled' ? 'block' : 'schedule';
  return (
<div className={`bg-surface-container-lowest border ${s === 'payment_failed' ? 'border-error' : s === 'paid' ? 'border-secondary' : 'border-outline-variant'} rounded-lg p-4 md:p-6 flex items-start gap-3`} data-status={s} data-testid="order-status">
<span className={`material-symbols-outlined ${s === 'payment_failed' ? 'text-error' : 'text-secondary'} text-[20px] shrink-0 mt-0.5`}>
{icon}
</span>
<div className="flex-1 space-y-1">
<p className="font-label-sm text-label-sm uppercase text-on-surface-variant">
{t("Estado del pedido")}
</p>
<p className={`font-headline-sm text-headline-sm ${s === 'payment_failed' ? 'text-error' : 'text-on-surface'}`} data-testid="order-status-label">
{statusLabel(s, t)}
</p>
<p className="font-body-md text-body-md text-on-surface-variant">
{s === 'paid'
  ? t("Pago confirmado. Gracias por su compra; la confirmación se envía a {email}.", { email: order.customer.email })
  : s === 'payment_failed'
    ? t("El pago fue rechazado. Puede reintentarlo: se usa este mismo pedido, no se crea otro.")
    : s === 'cancelled'
      ? t("Este pedido fue cancelado.")
      : t("Su pedido está registrado y pendiente de pago.")}
</p>
{s === 'pending_payment' || s === 'payment_failed' ? (
<form action="/api/orders/pay" className="pt-3" method="post">
<input name="ref" type="hidden" value={order.ref} />
{linkToken ? <input name="t" type="hidden" value={linkToken} /> : null}
<button className={BTN} data-testid="order-pay" id={`${prefix}-order-pay`} type="submit">
<span>
{s === 'payment_failed' ? t("Reintentar el pago") : t("Continuar al pago")}
</span>
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
</button>
</form>
) : s === 'cancelled' ? (
<a className={`${LINK} pt-2`} href={inquiryHref}>
{t("Consultar el pedido")}
</a>
) : (
<a className={`${LINK} pt-2`} href={href(lang, 'catalog')}>
<span className="material-symbols-outlined text-[18px]">
{"arrow_back"}
</span>
{" "}
{t("Seguir explorando")}
</a>
)}
</div>
</div>
  );
}
