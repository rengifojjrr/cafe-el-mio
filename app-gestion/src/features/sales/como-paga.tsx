// Ronda 8 · «¿Cómo paga?»: la pregunta antes de confirmar una venta rápida, un pedido por teléfono o un
// pedido pegado. «Pagado ahora»: cómo pagó (queda el pago anotado). «Pendiente de pago»: el día en que
// promete pagar (se propone con los días de Ajustes o los de crédito del local), una nota corta y, si
// quiere, un abono ahora («Pago parcial · debe X»). La app no cobra: solo anota.
import { Banknote, Clock, CreditCard, HandCoins, Landmark, Wallet } from 'lucide-react';
import type { IsoDate, PaymentMethod, Store } from '../../data/types';
import { fmtMoney, round2 } from '../../lib/money';
import { daysBetween, fmtDate } from '../../lib/time';
import { useAsync } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import { needsReference, venceSugeridoPara } from '../../services/invoices';
import { PAYMENT_METHOD_LABEL } from '../../services/money';
import { NumberInput, TextInput } from '../../ui/kit';

export interface ElegirCobro {
  modo: 'ahora' | 'pendiente';
  /** «Pagado ahora»: cómo pagó. */
  metodo: PaymentMethod;
  /** Número de confirmación o de cheque (del pago o del abono). */
  referencia: string;
  /** «Pendiente»: el día en que promete pagar (vacío: el que se propone). */
  vence: string;
  nota: string;
  /** «Pendiente»: lo que deja ahora (vacío o 0: nada). */
  abono: number | '';
  metodoAbono: PaymentMethod;
}

export const cobroInicial: ElegirCobro = { modo: 'ahora', metodo: 'efectivo', referencia: '', vence: '', nota: '', abono: '', metodoAbono: 'efectivo' };

/**
 * Un pedido (teléfono o pegado) arranca en «Pendiente de pago»: todavía no se entregó, y así nada queda pagado
 * por no tocar la pregunta (un local a crédito seguiría debiendo). Al mostrador se cobra en el momento igual.
 */
export const cobroInicialPedido: ElegirCobro = { ...cobroInicial, modo: 'pendiente' };

/** ¿Se puede confirmar? Falta la referencia de un Zelle, una transferencia o un cheque; el abono tiene que ser menos que el total. */
export function cobroListo(c: ElegirCobro, total: number | null): boolean {
  if (c.modo === 'ahora') return !needsReference(c.metodo) || c.referencia.trim().length >= 2;
  const abono = c.abono === '' ? 0 : c.abono;
  if (abono < 0) return false;
  if (abono === 0) return true;
  if (total !== null && abono >= total - 0.004) return false;
  return !needsReference(c.metodoAbono) || c.referencia.trim().length >= 2;
}

/** El día que se propone para pagar si queda pendiente (con el cliente elegido). */
export function useVenceSugerido(store: Pick<Store, 'id' | 'saleMode' | 'creditDays'> | undefined): IsoDate | '' {
  const { ctx } = useLine();
  const r = useAsync(() => venceSugeridoPara(ctx, store), [ctx, store?.id, store?.saleMode, store?.creditDays]);
  return r.data ?? '';
}

const METODOS: { value: PaymentMethod; label: string; icon: typeof Wallet }[] = [
  { value: 'efectivo', label: 'Efectivo', icon: Wallet },
  { value: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
  { value: 'zelle', label: 'Zelle', icon: HandCoins },
  { value: 'transferencia', label: 'Transferencia', icon: Landmark },
  { value: 'cheque', label: 'Cheque', icon: Banknote },
];

function Metodos({ value, onChange, label }: { value: PaymentMethod; onChange: (m: PaymentMethod) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {METODOS.map((o) => (
        <button key={o.value} type="button" className={`btn min-w-0 px-2 ${value === o.value ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          <o.icon aria-hidden />
          <span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function Referencia({ metodo, value, onChange }: { metodo: PaymentMethod; value: string; onChange: (v: string) => void }) {
  if (metodo === 'tarjeta') return <p className="text-sm text-muted">Se cobra aparte, en el datáfono. Aquí solo se anota; nunca escribas el número de la tarjeta.</p>;
  if (!needsReference(metodo)) return null;
  return (
    <TextInput
      label={metodo === 'cheque' ? 'Número de cheque' : metodo === 'zelle' ? 'Número de confirmación de Zelle' : 'Número de confirmación'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete="off"
      maxLength={60}
    />
  );
}

/**
 * «¿Cómo paga?». `mostrador`: solo «Pagado ahora» (al mostrador no se le fía). `alEntregar`: es un
 * pedido (el pago queda anotado cuando se entrega). `total`: para el abono (null si todavía no se sabe).
 */
export function ComoPaga({
  value: c,
  onChange,
  total,
  mostrador,
  venceSugerido,
  hoy,
  alEntregar,
}: {
  value: ElegirCobro;
  onChange: (c: ElegirCobro) => void;
  total: number | null;
  mostrador?: boolean;
  venceSugerido: IsoDate | '';
  hoy: IsoDate;
  alEntregar?: boolean;
}) {
  const set = (patch: Partial<ElegirCobro>) => onChange({ ...c, ...patch });
  const modo = mostrador ? 'ahora' : c.modo;
  const vence = (c.vence || venceSugerido) as IsoDate | '';
  const abono = c.abono === '' ? 0 : c.abono;
  const dias = vence ? daysBetween(hoy, vence) : null;
  return (
    <fieldset className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3" data-testid="como-paga">
      <legend className="field-label mb-1.5">¿Cómo paga?</legend>
      <div role="group" aria-label="¿Cómo paga?" className="grid grid-cols-2 gap-2">
        <button type="button" className={`btn ${modo === 'ahora' ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={modo === 'ahora'} onClick={() => set({ modo: 'ahora', referencia: '' })}>
          <Wallet aria-hidden /> Pagado ahora
        </button>
        <button
          type="button"
          className={`btn ${modo === 'pendiente' ? 'btn-primary' : 'btn-secondary'}`}
          aria-pressed={modo === 'pendiente'}
          disabled={mostrador}
          onClick={() => set({ modo: 'pendiente', referencia: '' })}
        >
          <Clock aria-hidden /> Pendiente de pago
        </button>
      </div>
      {mostrador ? <p className="text-sm text-muted">En el mostrador se cobra en el momento: no se deja pendiente.</p> : null}

      {modo === 'ahora' ? (
        <>
          <Metodos label="Cómo pagó" value={c.metodo} onChange={(metodo) => set({ metodo })} />
          <Referencia metodo={c.metodo} value={c.referencia} onChange={(referencia) => set({ referencia })} />
          {alEntregar ? <p className="text-sm text-muted">El pago queda anotado en la factura cuando se entrega el pedido.</p> : null}
        </>
      ) : (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 [&_input]:min-w-0">
            <TextInput
              label="¿Qué día paga?"
              type="date"
              value={vence}
              min={hoy}
              onChange={(e) => set({ vence: e.target.value })}
              hint={vence && dias !== null ? `${dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`}: el ${fmtDate(vence)}. Si no paga para ese día, sale «Vencida».` : 'El día en que promete pagar.'}
            />
            <TextInput label="Nota (opcional)" value={c.nota} onChange={(e) => set({ nota: e.target.value })} maxLength={120} placeholder="Por ejemplo: pasa el viernes" autoComplete="off" />
          </div>
          <NumberInput
            label="Abono ahora (opcional)"
            value={c.abono}
            onValue={(v) => set({ abono: v })}
            min={0}
            step={0.01}
            max={total !== null ? Math.max(0, round2(total - 0.01)) : undefined}
            hint={
              abono > 0 && total !== null
                ? abono >= total - 0.004
                  ? 'Si paga todo, elige «Pagado ahora».'
                  : `Queda «Pago parcial · debe ${fmtMoney(round2(total - abono))}».`
                : 'Si deja algo ahora, escríbelo: el resto queda pendiente.'
            }
          />
          {abono > 0 ? (
            <>
              <Metodos label="Cómo deja el abono" value={c.metodoAbono} onChange={(metodoAbono) => set({ metodoAbono })} />
              <Referencia metodo={c.metodoAbono} value={c.referencia} onChange={(referencia) => set({ referencia })} />
            </>
          ) : null}
          {alEntregar ? <p className="text-sm text-muted">La venta nace al entregar el pedido: ahí queda pendiente hasta ese día{abono > 0 ? ', con el abono anotado' : ''}.</p> : null}
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {modo === 'ahora' ? `Pagado ahora con ${PAYMENT_METHOD_LABEL[c.metodo].toLowerCase()}` : `Pendiente de pago${vence ? ` hasta el ${fmtDate(vence)}` : ''}`}
      </p>
    </fieldset>
  );
}

/** Lo que va al servicio de pedidos (`createPhoneOrder`). */
export function cobroDelPedido(c: ElegirCobro, venceSugerido: IsoDate | '') {
  if (c.modo === 'ahora') return { modo: 'ahora' as const, metodo: c.metodo, referencia: c.referencia };
  const abono = c.abono === '' ? 0 : c.abono;
  return {
    modo: 'pendiente' as const,
    vence: c.vence || venceSugerido,
    nota: c.nota,
    abono,
    ...(abono > 0 ? { metodo: c.metodoAbono, referencia: c.referencia } : {}),
  };
}

