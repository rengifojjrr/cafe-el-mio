// Pasarela del entorno de pago de prueba (vista derivada; no existe en producción). Se construye con
// las piezas de la cesta (08): cabecera y pie de escritorio, cabecera móvil y tarjeta de resumen.
// Un formulario nativo envía la sesión y el resultado (aprobar / rechazar) a /api/payments/sandbox/simulate,
// que emite el evento firmado al webhook: la página no marca nada como pagado por sí sola.
 
import { Responsive } from '@/components/Responsive';
import type { Lang, T } from '@/lib/i18n';
import { href } from '@/lib/paths';
import { formatUSD } from '@/lib/products';
import type { Order } from '@/server/orders';
import { CartFooterDesktop, CartHeaderDesktop } from '../cart/parts';

const BTN = "w-full bg-primary-container hover:bg-primary-hover text-surface-container-low font-label-lg text-label-lg py-3.5 px-5 rounded-lg flex items-center justify-center gap-2 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const BTN_ALT = "w-full border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-error hover:text-error font-label-lg text-label-lg py-3.5 px-5 rounded-lg flex items-center justify-center gap-2 focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";
const LINK = "inline-flex items-center gap-1.5 font-label-lg text-label-lg text-primary hover:underline focus:outline-2 focus:outline-primary focus:outline-offset-2 transition-colors duration-150";

interface Props {
  t: T;
  lang: Lang;
  order: Order;
  session: string;
}

function Card({ t, lang, order, session, prefix }: Props & { prefix: 'm' | 'd' }) {
  // El reintento (POST /api/orders/pay) abre una sesión nueva sin devolver el pedido a «pendiente»: la sesión
  // vigente sigue abierta mientras el pedido no esté pagado ni cancelado.
  const pending = order.status === 'pending_payment';
  return (
<div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6">
<div className="p-3.5 mb-5 bg-surface-container-low border border-secondary rounded flex items-start gap-3" data-testid="sandbox-banner" role="note">
<span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
{"science"}
</span>
<p className="font-label-lg text-label-lg text-on-surface">
{t("Entorno de pago de prueba — no se cobra dinero real")}
</p>
</div>
<div className="space-y-3 pb-5 border-b border-outline-variant">
<div className="flex items-baseline justify-between gap-4">
<span className="font-body-md text-body-md text-on-surface-variant">
{t("Pedido")}
</span>
<span className="font-label-lg text-label-lg text-on-surface tabular-nums" data-testid="sandbox-ref">
{order.ref}
</span>
</div>
<div className="flex items-baseline justify-between gap-4">
<span className="font-body-lg text-body-lg text-on-surface font-medium">
{t("Total:")}
</span>
<span className="font-headline-md text-headline-md text-on-surface tabular-nums" data-testid="sandbox-total">
{formatUSD(order.totalCents)}
</span>
</div>
</div>
{pending ? (
<form action="/api/payments/sandbox/simulate" className="mt-5 space-y-3" method="post">
<input name="session" type="hidden" value={session} />
<p className="font-body-md text-body-md text-on-surface-variant">
{t("Elija el resultado que devolverá la pasarela de prueba:")}
</p>
<button className={BTN} data-testid="sandbox-approve" id={`${prefix}-sandbox-approve`} name="outcome" type="submit" value="approve">
<span className="material-symbols-outlined text-[18px]">
{"check_circle"}
</span>
<span>
{t("Aprobar el pago de prueba")}
</span>
</button>
<button className={BTN_ALT} data-testid="sandbox-decline" id={`${prefix}-sandbox-decline`} name="outcome" type="submit" value="decline">
<span className="material-symbols-outlined text-[18px]">
{"cancel"}
</span>
<span>
{t("Rechazar el pago de prueba")}
</span>
</button>
</form>
) : (
<div className="mt-5 space-y-3">
<p className="font-body-md text-body-md text-on-surface-variant">
{order.status === 'paid' ? t("Este pedido ya está pagado.") : t("Este intento de pago ya se cerró.")}
</p>
<a className={LINK} href={href(lang, 'order', order.ref)}>
<span>
{t("Ver el pedido")}
</span>
<span className="material-symbols-outlined text-[18px]">
{"arrow_forward"}
</span>
</a>
</div>
)}
</div>
  );
}

export default function SandboxPay(props: Props) {
  const { t, lang } = props;
  const desktop = (
<div className="bg-surface-container-low text-on-surface font-body-md text-body-md antialiased min-h-screen flex flex-col">
<CartHeaderDesktop />
<main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-12">
<div className="pb-6 mb-8 border-b-2 border-secondary flex flex-col sm:flex-row sm:items-end justify-between gap-4">
<div>
<p className="font-label-sm text-label-sm text-secondary uppercase tracking-widest mb-1">
{t("Paso 3 de 3 · Pago")}
</p>
<h1 className="font-headline-lg text-headline-lg text-on-surface">
{t("Pago de prueba")}
</h1>
</div>
</div>
<div className="max-w-xl">
<Card {...props} prefix="d" />
</div>
</main>
<CartFooterDesktop />
</div>
  );
  const mobile = (
<div className="bg-surface-container-low text-on-surface antialiased min-h-screen flex justify-center">
<div className="w-full max-w-[390px] min-h-screen bg-surface-container-low flex flex-col">
<header className="tema-marino sticky top-0 z-20 bg-surface-container-low px-4 pt-4 pb-3">
<div className="flex items-center justify-end">
<a className="font-label-sm text-label-sm text-secondary uppercase" href={href(lang, 'home')}>
{t("Tobacco National Company")}
</a>
</div>
<div className="mt-3 pb-3 border-b-2 border-secondary flex items-baseline justify-between">
<h1 className="font-headline-lg-mobile text-headline-lg-mobile text-primary">
{t("Pago de prueba")}
</h1>
<span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
{t("Paso 3 de 3")}
</span>
</div>
</header>
<main className="flex-1 px-4 pt-4 pb-8 flex flex-col gap-4">
<Card {...props} prefix="m" />
</main>
</div>
</div>
  );
  return <Responsive mobile={mobile} desktop={desktop} />;
}
