// Un mes día por día: qué días pesaron más, qué se vendió cada uno y a quién, y quién compró más.
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useAsync } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import { countText } from '../../domain/products';
import { type DiaDeVenta, frasesDelMes, nombreDelMes, tramoDeSemana } from '../../domain/ventas-dia';
import { fmtMoney, fmtMoney0, fmtNumber } from '../../lib/money';
import { fmtMonth, nyDate } from '../../lib/time';
import { type Comprador, type VentasDelMes, ventasDelMes } from '../../services/ventas-dia';
import { DiasChart } from '../../ui/charts';
import { Button, Card, ErrorBox, Loading, Section } from '../../ui/kit';

/** Lo que dura cada día al repetir la semana. */
const PASO_MS = 1_300;
const COMPRADORES = 8;
const EN_EL_DIA = 5;

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** «martes 15 de diciembre». */
const diaLargo = (v: unknown) => nyDate(String(v)).toFormat("cccc d 'de' LLLL");

export function MesDiaPorDia({ marketId }: { marketId: string | null }) {
  const { ctx } = useLine();
  const [mes, setMes] = useState('');
  const { data, error } = useAsync(() => ventasDelMes(ctx, { mes: mes || undefined, marketId }), [ctx, mes, marketId]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading rows={2} />;
  return (
    <Section
      title="El mes, día por día"
      actions={
        <select className="input w-auto" aria-label="Mes" value={data.mes} onChange={(e) => setMes(e.target.value)}>
          {data.meses.map((m) => (
            <option key={m} value={m}>
              {mayuscula(fmtMonth(m))}
            </option>
          ))}
        </select>
      }
    >
      {/* Otro mes u otro mercado empieza de cero: su día más fuerte a la vista. */}
      <Mes key={`${data.mes}|${marketId}`} data={data} />
    </Section>
  );
}

function Mes({ data }: { data: VentasDelMes }) {
  const frase = useMemo(() => frasesDelMes(data.dias, data.mes), [data]);
  const mejor = useMemo(() => data.dias.reduce<DiaDeVenta | null>((a, d) => (d.monto > (a?.monto ?? 0) ? d : a), null), [data]);
  const [elegido, setElegido] = useState<string | null>(mejor?.dia ?? null);
  const [semana, setSemana] = useState<string[] | null>(null);

  // «Repetir la semana»: pasa por los días de la semana del día elegido, uno por uno.
  useEffect(() => {
    if (!semana) return;
    const i = semana.indexOf(elegido ?? '');
    const t = setTimeout(() => (i + 1 < semana.length ? setElegido(semana[i + 1]!) : setSemana(null)), PASO_MS);
    return () => clearTimeout(t);
  }, [semana, elegido]);

  const elegir = (dia: string) => {
    setSemana(null);
    setElegido(dia);
  };
  const repetir = () => {
    if (semana) return setSemana(null);
    const tramo = tramoDeSemana(elegido ?? data.dias.at(-1)!.dia, data.dias);
    if (!tramo.length) return;
    setSemana(tramo);
    setElegido(tramo[0]!);
  };

  if (!mejor) {
    return (
      <Card className="p-4">
        <p className="text-muted">{frase.titulo}.</p>
      </Card>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr] lg:grid-rows-[auto_1fr]">
      <Card className="p-4">
        <h3 className="text-lg leading-snug font-bold">{frase.titulo}</h3>
        <p className="tabular text-sm text-muted">
          {fmtMoney0(data.total)} · {countText(data.unidades, data.unidad)}
        </p>
        <div className="mt-3">
          <DiasChart data={data.dias} resaltados={frase.fuertes} elegido={elegido} onElegir={elegir} valueLabel="Ventas" label={`Ventas de cada día de ${nombreDelMes(data.mes)}`} xLabel={(v) => mayuscula(diaLargo(v))} />
        </div>
        <div className="mt-1 -mb-2 flex justify-end">
          <Button variant="ghost" className="text-sm" icon={semana ? Pause : Play} onClick={repetir}>
            {semana ? 'Parar' : 'Repetir la semana'}
          </Button>
        </div>
      </Card>
      {elegido ? <Dia data={data} dia={elegido} onElegir={elegir} /> : null}
      <Compradores data={data} />
    </div>
  );
}

/** Lo que se vendió un día y a quién. */
function Dia({ data, dia, onElegir }: { data: VentasDelMes; dia: string; onElegir: (dia: string) => void }) {
  const i = data.dias.findIndex((d) => d.dia === dia);
  const d = data.dias[i];
  const det = data.detalle[dia];
  if (!d) return null;
  return (
    <Card className="p-4 lg:sticky lg:top-24 lg:row-span-2 lg:self-start" aria-label={`Ventas del ${diaLargo(dia)}`}>
      <div className="flex items-center justify-between gap-1">
        <Button variant="ghost" icon={ChevronLeft} aria-label="Día anterior" disabled={i <= 0} onClick={() => onElegir(data.dias[i - 1]!.dia)} />
        <h3 className="text-center font-bold">{mayuscula(diaLargo(dia))}</h3>
        <Button variant="ghost" icon={ChevronRight} aria-label="Día siguiente" disabled={i >= data.dias.length - 1} onClick={() => onElegir(data.dias[i + 1]!.dia)} />
      </div>
      <p className="tabular text-center">
        <b className="text-xl">{fmtMoney0(d.monto)}</b>
        <span className="block text-sm text-muted">{d.ventas ? `${countText(d.unidades, data.unidad)} en ${d.ventas} ${d.ventas === 1 ? 'venta' : 'ventas'}` : 'Sin ventas'}</span>
      </p>
      {det ? (
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <Lista titulo="Qué se vendió" filas={det.productos.map((x) => ({ id: x.productId, nombre: x.nombre, unidades: x.unidades, monto: x.monto }))} />
          <Lista titulo="A quién" filas={det.clientes.map((x) => ({ id: x.storeId, nombre: x.nombre, unidades: x.unidades, monto: x.monto }))} />
        </div>
      ) : null}
    </Card>
  );
}

function Lista({ titulo, filas }: { titulo: string; filas: { id: string; nombre: string; unidades: number; monto: number }[] }) {
  const resto = filas.slice(EN_EL_DIA);
  return (
    <div className="min-w-0">
      <h4 className="text-sm font-semibold text-muted">{titulo}</h4>
      <ul className="mt-1 divide-y divide-line text-sm">
        {filas.slice(0, EN_EL_DIA).map((f) => (
          <li key={f.id} className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="min-w-0 truncate font-medium">{f.nombre}</span>
            <span className="tabular flex-none text-right">
              <span className="text-muted">{fmtNumber(f.unidades)} · </span>
              {fmtMoney0(f.monto)}
            </span>
          </li>
        ))}
        {resto.length ? (
          <li className="flex items-baseline justify-between gap-3 py-1.5 text-muted">
            <span>y {resto.length} más</span>
            <span className="tabular">{fmtMoney0(resto.reduce((a, f) => a + f.monto, 0))}</span>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function Compradores({ data }: { data: VentasDelMes }) {
  const { p } = useLine();
  const [todos, setTodos] = useState(false);
  const filas = todos ? data.compradores : data.compradores.slice(0, COMPRADORES);
  if (!filas.length && !data.mostrador) return null;
  const tope = Math.max(...data.compradores.map((c) => c.monto), 1);
  return (
    <div className="mt-3 min-w-0">
      <h3 className="mb-3 text-lg font-bold">Quién compró más en {nombreDelMes(data.mes)}</h3>
      <ol className="glass divide-y divide-line overflow-hidden">
        {filas.map((c, i) => (
          <Fila key={c.storeId} c={c} data={data} puesto={i + 1} ancho={c.monto / tope} to={c.clase === 'local' ? p(`locales/${c.storeId}`) : p('clientes')} />
        ))}
        {/* El mostrador vende a quien pasa: no es un cliente y no compite por el puesto. */}
        {data.mostrador ? <Fila c={data.mostrador} data={data} /> : null}
      </ol>
      {data.compradores.length > COMPRADORES ? (
        <Button variant="ghost" className="mt-2" onClick={() => setTodos((v) => !v)}>
          {todos ? 'Ver menos' : `Ver los ${data.compradores.length}`}
        </Button>
      ) : null}
    </div>
  );
}

function Fila({ c, data, puesto, ancho = 0, to }: { c: Comprador; data: VentasDelMes; puesto?: number; ancho?: number; to?: string }) {
  const cuerpo = (
    <>
      <span className="tabular w-6 flex-none text-center font-bold text-muted">{puesto ?? ''}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-semibold">{c.nombre}</span>
          <span className="tabular flex-none font-bold">{fmtMoney(c.monto)}</span>
        </span>
        {puesto ? (
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(1, ancho * 100)}%` }} />
          </span>
        ) : null}
        <span className="tabular mt-1 flex justify-between gap-3 text-sm text-muted">
          <span>
            {countText(c.unidades, data.unidad)} · {c.compras} {c.compras === 1 ? 'compra' : 'compras'}
          </span>
          <span>{Math.round(c.parte * 100)} % del mes</span>
        </span>
      </span>
    </>
  );
  return (
    <li>
      {to ? (
        <Link to={to} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
          {cuerpo}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3">{cuerpo}</div>
      )}
    </li>
  );
}
