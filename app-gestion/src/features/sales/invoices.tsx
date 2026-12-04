// Facturas de venta en firme: su estado de pago, la fila de una lista, el detalle con el PDF (factura
// o recibo), compartirlo (WhatsApp, correo o el menú del teléfono), registrar un pago y anular un pago
// mal anotado (solo el apunte: la app no cobra ni mueve dinero).
import { Ban, Download, FileText, HandCoins, Mail, MessageCircle, Share2, Undo2 } from 'lucide-react';
import { CLASE_LABEL } from '../../domain/clientes';
import { lugarDelLocal } from '../../domain/lugares';
import { type ReactNode, useEffect, useState } from 'react';
import type { Payment, PaymentMethod } from '../../data/types';
import { ESTADO_PAGO_LABEL, ESTADO_PAGO_TONO, type EstadoPago, revisarFechaDePago, textoEstadoPago } from '../../domain/estado-pago';
import { type InvoicePdfData, downloadPdf, invoicePdf, mailtoLink, pdfFileName, sharePdf, whatsappLink } from '../../lib/invoice-pdf';
import { fmtMoney } from '../../lib/money';
import { fmtDate, fmtDateTime, toIsoDate } from '../../lib/time';
import { useAsync } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import { usePagosDeVendedor } from '../../servidor/capacidades';
import {
  INVOICE_ORIGIN_LABEL,
  type InvoiceDocument,
  type InvoiceView,
  anularPago,
  getInvoice,
  invoiceDocument,
  needsReference,
  puedeAnularPago,
  puedeRegistrarPago,
  recordInvoicePayment,
} from '../../services/invoices';
import { PAYMENT_METHOD_LABEL } from '../../services/money';
import { Button, Money, NumberInput, Pill, SelectInput, Sheet, TextArea, TextInput } from '../../ui/kit';
import { errorText, useAction, useToast } from '../../ui/toast';
import { Facts, METHOD_OPTIONS } from '../money/shared';

/** El estado de pago: Pagada (verde), Pendiente de pago y Pago parcial (ámbar), Vencida (rojo), Anulada (gris). */
export function EstadoPagoPill({ estado }: { estado: EstadoPago }) {
  return <Pill tone={ESTADO_PAGO_TONO[estado]}>{ESTADO_PAGO_LABEL[estado]}</Pill>;
}

export function InvoiceStatusPill({ inv }: { inv: Pick<InvoiceView, 'estado'> }) {
  return <EstadoPagoPill estado={inv.estado} />;
}

/** «paga el 11 dic 2026», «venció el 4 dic 2026», «pagada», «anulada». */
function cuandoPaga(inv: Pick<InvoiceView, 'estado' | 'vence'>): string {
  if (inv.estado === 'anulada') return 'anulada';
  if (inv.estado === 'pagada') return 'pagada';
  return inv.estado === 'vencida' ? `venció el ${fmtDate(inv.vence)}` : `paga el ${fmtDate(inv.vence)}`;
}

/**
 * ¿Este usuario puede registrar el pago de esta venta desde aquí? Administración, de todas; un vendedor,
 * de las suyas, y si el teléfono está conectado al servidor, solo cuando el servidor ya lo acepta.
 */
export function usePuedePagar(inv: Pick<InvoiceView, 'sellerId' | 'anulada' | 'balance'> | null): boolean {
  const { actor, line } = useLine();
  const propia = Boolean(inv) && !actor.readOnly && inv!.balance > 0 && puedeRegistrarPago(actor, line, inv!);
  const servidor = usePagosDeVendedor(propia && actor.role === 'seller');
  if (!propia) return false;
  return actor.role === 'seller' ? servidor === true : true;
}

/** Una factura en una lista: toca para ver el detalle; «Registrar pago» si se puede. */
export function InvoiceItem({ inv, showStore, onOpen, onPay }: { inv: InvoiceView; showStore?: boolean; onOpen: () => void; onPay?: () => void }) {
  return (
    <div className="glass grid grid-cols-[minmax(0,1fr)] gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center" data-invoice={inv.code}>
      <button type="button" className="min-w-0 text-left" onClick={onOpen} aria-label={`Ver factura ${inv.code}${showStore ? ` de ${inv.storeName}` : ''}`}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{showStore ? inv.storeName : `Factura ${inv.code}`}</span>
          <InvoiceStatusPill inv={inv} />
          {inv.clase !== 'local' ? <Pill tone="info">{CLASE_LABEL[inv.clase]}</Pill> : null}
          {inv.withoutResaleCert && inv.clase === 'local' ? <Pill tone="warn">Sin certificado de reventa</Pill> : null}
        </span>
        <span className="mt-0.5 block text-sm text-muted">
          {showStore ? `${inv.code} · ` : ''}
          {fmtDate(inv.issuedAt)} · {cuandoPaga(inv)} · {INVOICE_ORIGIN_LABEL[inv.origin]}
        </span>
      </button>
      <div className="flex items-baseline justify-between gap-2 sm:block sm:text-right">
        <span className="text-sm text-muted sm:order-2 sm:block">{inv.balance > 0 ? (inv.paid > 0 ? `debe, de ${fmtMoney(inv.total)}` : 'debe') : 'total'}</span>
        <span className="tabular block text-lg font-bold">
          <Money value={inv.balance > 0 ? inv.balance : inv.total} />
        </span>
      </div>
      {onPay && inv.balance > 0 ? (
        <Button icon={HandCoins} onClick={onPay}>
          Registrar pago
        </Button>
      ) : null}
    </div>
  );
}

/** Los datos del PDF a partir de la factura (en palabras de tienda). */
export function pdfData(doc: InvoiceDocument, line: string): InvoicePdfData {
  const inv = doc.invoice;
  const totals: [string, string][] = [['Subtotal', fmtMoney(inv.subtotal)]];
  if (inv.tax > 0) totals.push([`Impuesto de venta (${inv.taxPercent} %)`, fmtMoney(inv.tax)]);
  totals.push(['Total', fmtMoney(inv.total)]);
  if (inv.paid > 0) totals.push(['Pagado', fmtMoney(inv.paid)]);
  if (!inv.anulada) totals.push(['Saldo', inv.balance > 0 ? fmtMoney(inv.balance) : 'PAGADA']);
  const cert = doc.store.resaleCert;
  const local = !doc.store.clase;
  const notes = local
    ? [
        inv.withoutResaleCert
          ? 'El local no tenía certificado de reventa vigente al facturar: pedirle el nuevo.'
          : `Compra para reventa: certificado de reventa ${cert?.number ?? ''} vigente.`,
      ]
    : [doc.store.clase === 'almacen' ? 'Venta de mostrador en el almacén.' : 'Venta a nombre de una persona.'];
  if (line === 'tabaco') {
    notes.push(
      local
        ? 'Venta entre empresas. El local vende tabaco solo a mayores de 21 años, con identificación.'
        : inv.edadComprobada
          ? 'Se comprobó con su identificación que tiene 21 años o más.'
          : 'Venta solo a mayores de 21 años, con identificación.',
    );
  }
  if (inv.cobro?.nota && inv.balance > 0) notes.unshift(`Nota del cobro: ${inv.cobro.nota}`);
  if (inv.anulada) {
    notes.unshift(
      `ANULADA el ${fmtDate(inv.anulada.at)} por ${inv.anulada.byName}: ${inv.anulada.motivo}.${inv.anulada.devuelto > 0 ? ` Se devolvieron ${fmtMoney(inv.anulada.devuelto)}.` : ''} No vale como factura ni como recibo.`,
    );
  }
  return {
    title: `${inv.anulada ? 'Factura anulada' : inv.balance > 0 ? 'Factura' : 'Factura y recibo'} ${inv.code}`,
    company: doc.companyName,
    warehouse: doc.warehouseName,
    issued: fmtDate(inv.issuedAt),
    due: fmtDate(inv.vence),
    dueText:
      inv.estado === 'pagada'
        ? `Pagada${inv.paidAt ? ` el ${fmtDate(inv.paidAt)}` : ''}`
        : inv.estado === 'anulada'
          ? 'Anulada'
          : inv.estado === 'vencida'
            ? `Venció el ${fmtDate(inv.vence)}`
            : `Paga el ${fmtDate(inv.vence)}`,
    terms: doc.terms,
    store: { name: doc.store.name, address: doc.store.address.trim(),
      lugar: lugarDelLocal(doc.store), manager: doc.store.managerName, phone: doc.store.phone, taxId: doc.store.taxId },
    lines: doc.lines.map((l) => ({ name: l.name, qty: l.qtyText, price: l.priceText, amount: fmtMoney(l.amount) })),
    totals,
    payment: doc.paymentText,
    notes,
  };
}

/** «Factura en PDF» y «Compartir»: con el menú del teléfono si deja mandar archivos; si no, WhatsApp y correo. */
export function InvoiceDocButtons({ invoiceId, code }: { invoiceId: string; code: string }) {
  const { ctx, line } = useLine();
  const { push } = useToast();
  const [busy, setBusy] = useState<'pdf' | 'share' | null>(null);
  const [fallback, setFallback] = useState<{ text: string; subject: string; email: string } | null>(null);

  const build = async () => {
    const doc = await invoiceDocument(ctx, invoiceId);
    const bytes = await invoicePdf(pdfData(doc, line));
    const inv = doc.invoice;
    const text = `${doc.companyName}: factura ${inv.code} para ${doc.store.name}. Total ${fmtMoney(inv.total)}. ${doc.paymentText}.`;
    return { doc, bytes, name: pdfFileName(inv.code, doc.store.name), text };
  };
  const run = async (kind: 'pdf' | 'share') => {
    setBusy(kind);
    try {
      const b = await build();
      if (kind === 'pdf') {
        downloadPdf(b.bytes, b.name);
        push('ok', `Factura ${code} lista en PDF.`);
      } else if (!(await sharePdf(b.bytes, b.name, b.text))) {
        // Sin menú para compartir archivos: se descarga y se ofrece WhatsApp o correo.
        downloadPdf(b.bytes, b.name);
        setFallback({ text: b.text, subject: `Factura ${b.doc.invoice.code} · ${b.doc.companyName}`, email: b.doc.store.email });
      }
    } catch (e) {
      push('error', errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button icon={FileText} busy={busy === 'pdf'} onClick={() => void run('pdf')}>
          Factura en PDF
        </Button>
        <Button variant="ghost" icon={Share2} busy={busy === 'share'} onClick={() => void run('share')}>
          Compartir
        </Button>
      </div>
      {fallback ? (
        <div className="grid gap-2 rounded-2xl border border-line bg-surface-2 p-3 text-sm">
          <p className="flex items-center gap-2 text-muted">
            <Download className="h-4 w-4 flex-none" aria-hidden /> El PDF se descargó. Mándalo por WhatsApp o por correo y adjúntalo.
          </p>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-secondary" href={whatsappLink(fallback.text)} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden /> WhatsApp
            </a>
            <a className="btn btn-secondary" href={mailtoLink(fallback.email, fallback.subject, fallback.text)}>
              <Mail aria-hidden /> Correo
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * El detalle de una venta. Arriba, el estado y cuánto debe, y el botón grande «Registrar pago» (se ve
 * sin bajar en el teléfono); después los pagos registrados (con quién los anotó y los anulados,
 * tachados), lo que se llevó, los datos, el PDF y «Anular venta» (ventas del almacén). Se vuelve a leer
 * sola cuando algo cambia (un pago nuevo, un pago anulado).
 */
export function InvoiceSheet({ invoice, onClose, onAnular }: { invoice: InvoiceView | null; onClose: () => void; onAnular?: (inv: InvoiceView) => void }) {
  const { ctx, actor, line } = useLine();
  const id = invoice?.id ?? null;
  const fresca = useAsync(() => (id ? getInvoice(ctx, id) : Promise.resolve(null)), [ctx, id]);
  const inv = invoice && fresca.data?.id === invoice.id ? fresca.data : invoice;
  const puedePagar = usePuedePagar(inv);
  const puedeAnular = puedeAnularPago(actor, line) && !actor.readOnly;
  const [pagando, setPagando] = useState<InvoiceView | null>(null);
  const [anulando, setAnulando] = useState<Payment | null>(null);
  const now = ctx.now();
  return (
    <Sheet open={Boolean(inv)} onClose={onClose} title={inv ? `Factura ${inv.code}` : 'Factura'} wide>
      {inv ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-2xl border border-line bg-surface-2 p-4" data-testid="estado-pago">
            <div className="flex flex-wrap items-center gap-2">
              <InvoiceStatusPill inv={inv} />
              <span className="text-sm text-muted">{inv.storeName}</span>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-ink">{textoEstadoPago(inv, now)}</span>
              <span className="tabular text-sm text-muted">
                Total {fmtMoney(inv.total)}
                {inv.paid > 0 ? ` · pagó ${fmtMoney(inv.paid)}` : ''}
              </span>
            </div>
            {inv.balance > 0 ? (
              <p className="tabular text-2xl font-bold text-ink" data-testid="saldo">
                Debe {fmtMoney(inv.balance)}
              </p>
            ) : null}
            {inv.cobro?.nota && inv.balance > 0 ? <p className="text-sm text-muted">Nota del cobro: {inv.cobro.nota}</p> : null}
            {puedePagar ? (
              <Button variant="primary" big icon={HandCoins} onClick={() => setPagando(inv)} className="w-full sm:w-auto sm:justify-self-start">
                Registrar pago
              </Button>
            ) : null}
          </div>
          {inv.anulada ? (
            <div className="rounded-2xl border border-line p-3 text-sm" role="note" data-testid="anulacion">
              <p className="font-bold text-ink">
                Anulada el {fmtDateTime(inv.anulada.at)} por {inv.anulada.byName}
              </p>
              <p className="mt-1 text-ink">Motivo: {inv.anulada.motivo}</p>
              <p className="mt-1 text-muted">
                Lo vendido volvió al almacén.{inv.anulada.devuelto > 0 ? ` Se anotó que se devolvieron ${fmtMoney(inv.anulada.devuelto)}.` : ''} No cuenta en ventas, saldos ni cobros.
              </p>
            </div>
          ) : null}
          <section aria-label="Pagos registrados">
            <h3 className="mb-2 font-bold">Pagos registrados</h3>
            {inv.payments.length === 0 && inv.pagosAnulados.length === 0 ? (
              <p className="text-muted">Todavía no hay pagos registrados.</p>
            ) : (
              <ul className="grid gap-2">
                {inv.payments.map((p) => (
                  <PagoFila key={p.id} p={p} onAnular={puedeAnular && !inv.anulada ? () => setAnulando(p) : undefined} />
                ))}
                {inv.pagosAnulados.map((p) => (
                  <PagoFila key={p.id} p={p} />
                ))}
              </ul>
            )}
          </section>
          <div>
            <h3 className="mb-2 font-bold">Lo que se llevó</h3>
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {inv.lines.map((l, i) => (
                <li key={`${l.productId}-${l.pack}`} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-semibold">{l.name}</span>
                    <span className="tabular block text-sm text-muted">
                      {inv.qtyTexts[i]} × {fmtMoney(l.unitPrice)}
                    </span>
                  </span>
                  <span className="tabular font-bold">{fmtMoney(l.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill>{INVOICE_ORIGIN_LABEL[inv.origin]}</Pill>
            {inv.withoutResaleCert && inv.clase === 'local' ? <Pill tone="warn">Sin certificado de reventa</Pill> : null}
            {inv.edadComprobada ? <Pill tone="ok">Edad comprobada (21+)</Pill> : null}
          </div>
          <Facts
            items={[
              [inv.clase === 'local' ? 'Local' : CLASE_LABEL[inv.clase], inv.storeName],
              ...(inv.note ? ([['Nota', inv.note]] as [string, ReactNode][]) : []),
              ['Vendedor', inv.sellerName],
              ['Emitida', fmtDate(inv.issuedAt)],
              [inv.estado === 'vencida' ? 'Venció' : 'Paga el', fmtDate(inv.vence)],
              ['Subtotal', <Money key="s" value={inv.subtotal} />],
              ...(inv.tax > 0 ? ([[`Impuesto (${inv.taxPercent} %)`, <Money key="t" value={inv.tax} />]] as [string, ReactNode][]) : []),
              ['Total', <Money key="tt" value={inv.total} className="font-bold" />],
              ['Pagado', <Money key="p" value={inv.paid} />],
              ['Saldo', <Money key="b" value={inv.balance} className={inv.balance > 0 ? 'font-bold text-ink' : ''} />],
            ]}
          />
          <InvoiceDocButtons invoiceId={inv.id} code={inv.code} />
          {onAnular && !inv.anulada && inv.origin === 'venta_rapida' ? (
            <Button variant="danger" icon={Ban} onClick={() => onAnular(inv)} className="justify-self-start">
              Anular venta
            </Button>
          ) : null}
        </div>
      ) : null}
      <InvoicePaymentSheet invoice={pagando} onClose={() => setPagando(null)} />
      <AnularPagoSheet pago={anulando} code={inv?.code ?? ''} onClose={() => setAnulando(null)} />
    </Sheet>
  );
}

/** Un pago en la lista: el día, el monto, cómo pagó y quién lo registró. Uno anulado sale tachado, con el motivo. */
function PagoFila({ p, onAnular }: { p: Payment; onAnular?: () => void }) {
  const anulado = p.anulado;
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-2xl border border-line px-4 py-3 ${anulado ? 'opacity-75' : 'bg-surface-2'}`} data-pago={p.id} data-anulado={anulado ? 'si' : undefined}>
      <span className="min-w-0">
        <span className={`block font-semibold ${anulado ? 'line-through' : ''}`}>
          {fmtDate(p.at)} · {PAYMENT_METHOD_LABEL[p.method]}
        </span>
        <span className="block text-sm text-muted">
          Registró {p.recordedByName ?? '—'}
          {p.reference ? ` · Ref. ${p.reference}` : ''}
          {p.nota ? ` · ${p.nota}` : ''}
        </span>
        {anulado ? (
          <span className="block text-sm text-ink">
            Anulado el {fmtDateTime(anulado.at)} por {anulado.byName}: {anulado.motivo}
          </span>
        ) : null}
      </span>
      <span className="grid justify-items-end gap-1">
        <Money value={p.amount} className={`font-bold ${anulado ? 'line-through' : ''}`} />
        {anulado ? <Pill>Anulado</Pill> : null}
        {onAnular ? (
          <Button variant="ghost" icon={Undo2} onClick={onAnular} aria-label={`Anular el pago de ${fmtMoney(p.amount)} del ${fmtDate(p.at)}`}>
            Anular
          </Button>
        ) : null}
      </span>
    </li>
  );
}

/**
 * Registrar un pago de una venta: el monto (lo que debe; menos es un abono), cómo pagó, el día (hoy) y
 * una nota. Solo el apunte: la app no cobra, no se conecta a bancos y no mueve dinero.
 */
export function InvoicePaymentSheet({ invoice, onClose }: { invoice: InvoiceView | null; onClose: () => void }) {
  const { ctx } = useLine();
  const { run, busy } = useAction();
  const [amount, setAmount] = useState<number | ''>('');
  const [method, setMethod] = useState<PaymentMethod>('efectivo');
  const [reference, setReference] = useState('');
  const [fecha, setFecha] = useState('');
  const [nota, setNota] = useState('');
  const hoy = toIsoDate(ctx.now());

  useEffect(() => {
    if (invoice) {
      setAmount(invoice.balance);
      setMethod('efectivo');
      setReference('');
      setFecha(hoy);
      setNota('');
    }
  }, [invoice, hoy]);

  const inv = invoice;
  const monto = amount === '' ? 0 : amount;
  const abono = Boolean(inv) && monto > 0 && monto < (inv?.balance ?? 0) - 0.004;
  const fechaMala = inv && fecha ? revisarFechaDePago(fecha, inv.issuedAt, ctx.now()) : null;
  return (
    <Sheet open={Boolean(inv)} onClose={onClose} title={inv ? `Registrar pago · ${inv.code}` : 'Registrar pago'}>
      {inv ? (
        <form
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              async () => {
                const pago = await recordInvoicePayment(ctx, inv.id, { amount: monto, method, reference, fecha, nota });
                onClose();
                return pago;
              },
              (pago) => {
                const queda = Math.max(0, Math.round((inv.balance - pago.amount) * 100) / 100);
                return queda > 0 ? `Pago registrado en ${inv.code} (abono de ${fmtMoney(pago.amount)}): debe ${fmtMoney(queda)}.` : `Pago registrado en ${inv.code}: quedó pagada.`;
              },
            );
          }}
        >
          <Facts
            items={[
              ['Venta', `${inv.code} · ${inv.storeName}`],
              ['Debe', <Money key="b" value={inv.balance} className="font-bold" />],
            ]}
          />
          <NumberInput
            label="Monto pagado (USD)"
            value={amount}
            onValue={setAmount}
            min={0.01}
            step={0.01}
            max={inv.balance}
            required
            hint={abono ? `Es un abono: queda debiendo ${fmtMoney(inv.balance - monto)}.` : 'Lo que debe. Si paga menos, es un abono.'}
          />
          <SelectInput label="Cómo pagó" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={METHOD_OPTIONS} />
          <TextInput label="Día del pago" type="date" value={fecha} max={hoy} min={toIsoDate(inv.issuedAt)} onChange={(e) => setFecha(e.target.value)} required error={fechaMala ?? undefined} />
          {needsReference(method) || method === 'tarjeta' ? (
            <TextInput
              label="Referencia"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={method === 'cheque' ? 'Número de cheque' : method === 'tarjeta' ? 'Opcional' : 'Número de confirmación'}
              hint={method === 'tarjeta' ? 'Se cobra aparte, en el datáfono. Nunca escribas el número de la tarjeta.' : 'Número de cheque o de confirmación.'}
              autoComplete="off"
            />
          ) : null}
          <TextInput label="Nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={120} placeholder="Por ejemplo: pagó su hermano" autoComplete="off" />
          <p className="text-sm text-muted">Aquí solo se anota el pago que ya hizo. La app no cobra, no se conecta a bancos y no mueve dinero.</p>
          <Button type="submit" variant="primary" big icon={HandCoins} busy={busy} disabled={Boolean(fechaMala) || monto <= 0}>
            Guardar pago
          </Button>
        </form>
      ) : null}
    </Sheet>
  );
}

/** Anular un pago mal anotado: pide el motivo. No se borra: queda tachado, con quién, cuándo y por qué. */
function AnularPagoSheet({ pago, code, onClose }: { pago: Payment | null; code: string; onClose: () => void }) {
  const { ctx } = useLine();
  const { run, busy } = useAction();
  const [motivo, setMotivo] = useState('');
  useEffect(() => {
    if (pago) setMotivo('');
  }, [pago]);
  return (
    <Sheet open={Boolean(pago)} onClose={onClose} title="Anular pago">
      {pago ? (
        <form
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await anularPago(ctx, pago.id, { motivo });
              onClose();
            }, `Pago anulado en ${code}.`);
          }}
        >
          <p className="rounded-2xl border border-line bg-surface-2 p-3 text-sm text-muted">
            El pago de {fmtMoney(pago.amount)} ({PAYMENT_METHOD_LABEL[pago.method].toLowerCase()}, {fmtDate(pago.at)}) no se borra: queda en la lista, tachado, con tu nombre, la fecha y el motivo. Deja de contar y la venta vuelve a deber ese monto.
          </p>
          <TextArea label="¿Por qué se anula?" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={200} placeholder="Por ejemplo: se anotó dos veces" required />
          <Button type="submit" variant="danger" icon={Undo2} busy={busy} disabled={motivo.trim().length < 5}>
            Anular pago
          </Button>
        </form>
      ) : null}
    </Sheet>
  );
}
