// «Ventas del almacén» (ronda 7): el registro detallado de lo vendido con «Venta rápida», a un local,
// a una persona o en el mostrador. Filtros por periodo, cliente, producto, vendedor y forma de pago;
// totales y resumen por producto; exportar a CSV y PDF. Tocar una venta abre su detalle con la
// factura o recibo. Nada de lo vendido se edita aquí: anular deja rastro (quién, cuándo y por qué).
// Administración ve todas; un vendedor, las de sus locales.
import { Ban, FileSpreadsheet, FileText, ReceiptText, SlidersHorizontal, X, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAsync, useBackState } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import type { PaymentMethod } from '../../data/types';
import { CLASE_LABEL } from '../../domain/clientes';
import {
  COLUMNAS_CSV,
  type FiltroVentas,
  type FormaDePago,
  type Periodo,
  type VentaAlmacen,
  conMedida,
  filasCsv,
  filtrarVentas,
  rangoDelPeriodo,
  resumenPorProducto,
  totalesVentas,
} from '../../domain/ventas-almacen';
import { fmtMoney, fmtNumber } from '../../lib/money';
import { fmtDate, fmtDateTime, fmtTime } from '../../lib/time';
import type { InvoiceView } from '../../services/invoices';
import { PAYMENT_METHOD_LABEL } from '../../services/money';
import { anularVenta, ventasDelAlmacen } from '../../services/ventas-almacen';
import { Button, Card, EmptyState, ErrorBox, LinkButton, Loading, PageHeader, Pill, Section, SelectInput, Sheet, Stat, Tabs, TextArea, TextInput } from '../../ui/kit';
import { useAction } from '../../ui/toast';
import { RoleGate } from '../common';
import { TableWrap, csvName, downloadCsv } from '../money/shared';
import { InvoiceSheet } from './invoices';

export function VentasAlmacenPage() {
  return (
    <RoleGate roles={['admin', 'seller']} message="Las ventas del almacén las ven Administración y los vendedores (las de sus locales).">
      <VentasAlmacen />
    </RoleGate>
  );
}

// Cortas para que las cuatro entren en el teléfono; las fechas exactas se leen debajo.
const PERIODOS: { value: Periodo; label: string }[] = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
  { value: 'rango', label: 'Fechas' },
];

const POR_PAGINA = 30;

function VentasAlmacen() {
  const { ctx, actor, line, p, config } = useLine();
  const data = useAsync(() => ventasDelAlmacen(ctx), [ctx]);
  const [f, setF] = useBackState<FiltroVentas>(`ventas-almacen:${actor.accountId}`, { periodo: 'mes' });
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const [abiertaId, setAbiertaId] = useState<string | null>(null);
  // Cliente, producto, vendedor y forma de pago van plegados (en el teléfono ocupan media pantalla).
  const [masFiltros, setMasFiltros] = useState(() => Boolean(f.clienteId || f.productId || f.vendedorId || f.pago || f.anuladas));
  const [anular, setAnular] = useState<InvoiceView | null>(null);
  const { run, busy } = useAction();
  const esVendedor = actor.role === 'seller';

  const ventas = data.data?.ventas;
  const lista = useMemo(() => filtrarVentas(ventas ?? [], f, ctx.now()), [ventas, f, ctx]);
  const totales = useMemo(() => totalesVentas(lista), [lista]);
  const porProducto = useMemo(() => resumenPorProducto(lista, f.productId), [lista, f.productId]);
  const opciones = useMemo(() => opcionesDeFiltro(ventas ?? []), [ventas]);

  if (data.error) return <ErrorBox error={data.error} />;
  if (data.loading && !data.data) return <Loading rows={4} />;
  const { facturas, puedeAnular } = data.data!;
  const abierta = abiertaId ? (facturas.get(abiertaId) ?? null) : null;
  const rango = rangoDelPeriodo(f, ctx.now());
  const periodoTexto = rango.desde ? (rango.desde === rango.hasta ? fmtDate(rango.desde) : `${fmtDate(rango.desde)} al ${fmtDate(rango.hasta)}`) : `hasta el ${fmtDate(rango.hasta)}`;
  const cambiar = (patch: Partial<FiltroVentas>) => {
    setF((prev) => ({ ...prev, ...patch }));
    setMostrar(POR_PAGINA);
  };
  const activos = [f.clienteId, f.productId, f.vendedorId, f.pago, f.anuladas].filter(Boolean).length;
  const conFiltros = activos > 0;
  const filtrosTexto = [
    f.clienteId ? `Cliente: ${opciones.clientes.find((o) => o.value === f.clienteId)?.label ?? ''}` : '',
    f.productId ? `Producto: ${opciones.productos.find((o) => o.value === f.productId)?.label ?? ''}` : '',
    f.vendedorId ? `Vendió: ${opciones.vendedores.find((o) => o.value === f.vendedorId)?.label ?? ''}` : '',
    f.pago ? `Pago: ${f.pago === 'cuenta' ? 'A cuenta' : PAYMENT_METHOD_LABEL[f.pago]}` : '',
  ].filter(Boolean);

  const titulo = 'Ventas del almacén';
  const nombreArchivo = csvName(line, 'ventas-almacen', ctx.now()).replace(/\.csv$/, '');
  const exportarCsv = () =>
    downloadCsv(`${nombreArchivo}.csv`, [
      [`${titulo} · ${config.name}`],
      [`Periodo: ${periodoTexto}`, ...filtrosTexto],
      [],
      [...COLUMNAS_CSV],
      ...filasCsv(lista, { fecha: (at) => fmtDate(at), hora: (at) => fmtTime(at), clase: (c) => CLASE_LABEL[c] }),
      [],
      ['Ventas', totales.ventas, 'Unidades', totales.unidades, 'Descuentos', totales.descuento.toFixed(2), 'Total vendido', totales.total.toFixed(2), 'Ticket promedio', totales.ticket.toFixed(2)],
      ...(totales.anuladas ? [[`Anuladas en la lista (no cuentan en los totales): ${totales.anuladas}`]] : []),
      [],
      ['Resumen por producto'],
      ['Producto', 'Medida', 'Unidades', 'Ventas', 'Importe'],
      ...porProducto.map((r) => [r.nombre, r.medida, r.unidades, r.ventas, r.importe.toFixed(2)]),
    ]);
  const exportarPdf = () =>
    run(async () => {
      const { tablePdf } = await import('../../lib/report-pdf');
      const bytes = await tablePdf({
        title: titulo,
        subtitle: [`${config.name} · periodo: ${periodoTexto}${filtrosTexto.length ? ` · ${filtrosTexto.join(' · ')}` : ''}`, `Generado el ${fmtDateTime(ctx.now())}`],
        columns: [
          { label: 'Fecha', width: 7 },
          { label: 'Hora', width: 5 },
          { label: 'Venta', width: 6 },
          { label: 'Cliente', width: 13 },
          { label: 'Vendió', width: 9 },
          { label: 'Producto', width: 15 },
          { label: 'Medida', width: 6 },
          { label: 'Cantidad', width: 10 },
          { label: 'Precio', width: 6, align: 'right' },
          { label: 'Desc.', width: 5, align: 'right' },
          { label: 'Importe', width: 7, align: 'right' },
          { label: 'Pago', width: 11 },
        ],
        rows: lista.flatMap((v) =>
          v.lineas.map((l, k) => [
            k ? '' : fmtDate(v.at),
            k ? '' : fmtTime(v.at),
            k ? '' : `${v.code}${v.anulada ? ' (anulada)' : ''}`,
            k ? '' : v.cliente,
            k ? '' : v.vendedor,
            l.nombre,
            l.medida,
            l.cantidad,
            fmtMoney(l.precioUnitario),
            l.descuento ? fmtMoney(l.descuento) : '',
            fmtMoney(l.importe),
            k ? '' : v.pago,
          ]),
        ),
        totals: ['Total', '', `${fmtNumber(totales.ventas)} ventas`, '', '', '', '', `${fmtNumber(totales.unidades)} u.`, '', totales.descuento ? fmtMoney(totales.descuento) : '', fmtMoney(totales.total), `Ticket ${fmtMoney(totales.ticket)}`],
        anexo: {
          title: 'Resumen por producto',
          columns: [
            { label: 'Producto', width: 30 },
            { label: 'Medida', width: 10 },
            { label: 'Unidades', width: 10, align: 'right' },
            { label: 'Ventas', width: 10, align: 'right' },
            { label: 'Importe', width: 12, align: 'right' },
          ],
          rows: porProducto.map((r) => [r.nombre, r.medida, fmtNumber(r.unidades), fmtNumber(r.ventas), fmtMoney(r.importe)]),
          totals: ['Total', '', fmtNumber(totales.unidades), fmtNumber(totales.ventas), fmtMoney(totales.total)],
        },
        footnote: `Ventas hechas con «Venta rápida» en el almacén (a locales, personas y en el mostrador). Importes sin impuesto; el total de cada venta lo incluye si se cobró. ${totales.anuladas ? `Las ventas anuladas salen marcadas y no cuentan en los totales (${totales.anuladas}). ` : 'Las ventas anuladas no cuentan en los totales. '}Descuento: lo rebajado por el precio «desde N cajas» (las ventas de antes de diciembre de 2026 no lo anotaban).`,
      });
      const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${nombreArchivo}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, 'PDF descargado.');

  return (
    <>
      <PageHeader
        title={titulo}
        subtitle={esVendedor ? 'Lo que tus locales compraron en el almacén con «Venta rápida».' : 'Cada venta hecha en el almacén con «Venta rápida»: a locales, a personas y en el mostrador. Toca una para ver su detalle y su recibo.'}
        actions={
          !esVendedor && !actor.readOnly ? (
            <LinkButton to={p('venta-rapida')} icon={Zap}>
              Venta rápida
            </LinkButton>
          ) : null
        }
      />

      <Card className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-3 p-4" aria-label="Filtros de las ventas">
        <Tabs<Periodo> label="Periodo" value={f.periodo} onChange={(periodo) => cambiar({ periodo })} options={PERIODOS} />
        {f.periodo === 'rango' ? (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 sm:max-w-md [&_input]:min-w-0">
            <TextInput label="Desde" type="date" value={f.desde ?? ''} onChange={(e) => cambiar({ desde: e.target.value as FiltroVentas['desde'] })} />
            <TextInput label="Hasta" type="date" value={f.hasta ?? ''} onChange={(e) => cambiar({ hasta: e.target.value as FiltroVentas['hasta'] })} />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" icon={SlidersHorizontal} aria-expanded={masFiltros} onClick={() => setMasFiltros((v) => !v)}>
            {masFiltros ? 'Menos filtros' : 'Más filtros'}
            {activos ? ` (${activos})` : ''}
          </Button>
          {conFiltros ? (
            <Button variant="ghost" icon={X} onClick={() => cambiar({ clienteId: '', productId: '', vendedorId: '', pago: '', anuladas: false })}>
              Quitar filtros
            </Button>
          ) : null}
        </div>
        {masFiltros ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3" role="group" aria-label="Más filtros de las ventas">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SelectInput label="Cliente" value={f.clienteId ?? ''} onChange={(e) => cambiar({ clienteId: e.target.value })} options={[{ value: '', label: 'Todos' }, ...opciones.clientes]} />
              <SelectInput label="Producto" value={f.productId ?? ''} onChange={(e) => cambiar({ productId: e.target.value })} options={[{ value: '', label: 'Todos' }, ...opciones.productos]} />
              <SelectInput label="Vendedor" value={f.vendedorId ?? ''} onChange={(e) => cambiar({ vendedorId: e.target.value })} options={[{ value: '', label: 'Todos' }, ...opciones.vendedores]} />
              <SelectInput
                label="Forma de pago"
                value={f.pago ?? ''}
                onChange={(e) => cambiar({ pago: e.target.value as FormaDePago | '' })}
                options={[{ value: '', label: 'Todas' }, ...opciones.pagos]}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={Boolean(f.anuladas)} onChange={(e) => cambiar({ anuladas: e.target.checked })} />
              Mostrar también las anuladas
            </label>
          </div>
        ) : null}
      </Card>

      <p className="mb-3 text-sm text-muted" data-testid="periodo-ventas">
        {periodoTexto}
        {filtrosTexto.length ? ` · ${filtrosTexto.join(' · ')}` : ''}
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="totales-ventas">
        <Stat label="Ventas" value={totales.ventas} tone="ink" hint={totales.anuladas ? `${totales.anuladas} anulada${totales.anuladas === 1 ? '' : 's'} (no cuentan)` : undefined} />
        <Stat label="Unidades" value={totales.unidades} tone="ink" />
        <Stat label="Total vendido" value={totales.total} format="money" hint={totales.descuento ? `Descuentos: ${fmtMoney(totales.descuento)}` : undefined} />
        <Stat label="Ticket promedio" value={totales.ticket} format="money" tone="ink" />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={FileSpreadsheet} onClick={exportarCsv} disabled={!lista.length}>
          Exportar CSV
        </Button>
        <Button icon={FileText} onClick={() => void exportarPdf()} busy={busy} disabled={!lista.length}>
          Exportar PDF
        </Button>
      </div>

      <Section title={`Ventas (${fmtNumber(lista.length)})`}>
        {lista.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No hay ventas con estos filtros">
            {ventas?.length ? 'Prueba con otro periodo o quita los filtros.' : esVendedor ? 'Cuando un local tuyo compre en el almacén, aquí sale la venta.' : 'Cuando se venda algo con «Venta rápida», aquí sale con su detalle.'}
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Ventas del almacén">
            {lista.slice(0, mostrar).map((v) => (
              <li key={v.id}>
                <VentaFila v={v} onOpen={() => setAbiertaId(v.id)} />
              </li>
            ))}
          </ul>
        )}
        {lista.length > mostrar ? (
          <div className="mt-3">
            <Button variant="ghost" onClick={() => setMostrar((n) => n + POR_PAGINA)}>
              Ver {fmtNumber(Math.min(POR_PAGINA, lista.length - mostrar))} más
            </Button>
          </div>
        ) : null}
      </Section>

      {porProducto.length ? (
        <Section title="Resumen por producto">
          <TableWrap label="Resumen por producto" min={420}>
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col" className="num">
                  Unidades
                </th>
                <th scope="col" className="num">
                  Ventas
                </th>
                <th scope="col" className="num">
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {porProducto.map((r) => (
                <tr key={r.productId}>
                  <td className="font-semibold">{conMedida(r.nombre, r.medida)}</td>
                  <td className="num">{fmtNumber(r.unidades)}</td>
                  <td className="num">{fmtNumber(r.ventas)}</td>
                  <td className="num font-bold">{fmtMoney(r.importe)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Section>
      ) : null}

      <InvoiceSheet invoice={abierta} onClose={() => setAbiertaId(null)} onAnular={puedeAnular ? (inv) => setAnular(inv) : undefined} />
      <AnularSheet
        venta={anular}
        onClose={() => setAnular(null)}
        onHecho={() => {
          setAnular(null);
          setAbiertaId(null);
        }}
      />
    </>
  );
}

/** Una venta: cuándo, a quién, quién la hizo, cada producto con su medida, cantidad, precio y descuento, el total y cómo se pagó. */
function VentaFila({ v, onOpen }: { v: VentaAlmacen; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`glass grid w-full grid-cols-[minmax(0,1fr)] gap-2 p-4 text-left transition-colors hover:border-line-strong ${v.anulada ? 'opacity-70' : ''}`}
      aria-label={`Ver la venta ${v.code} a ${v.cliente}${v.anulada ? ' (anulada)' : ''}`}
      data-venta={v.code}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0">
          <span className="block font-bold">
            {v.cliente}
            {v.clase !== 'local' ? <span className="font-normal text-muted"> · {CLASE_LABEL[v.clase]}</span> : null}
          </span>
          <span className="block text-sm text-muted">
            {fmtDateTime(v.at)} · {v.code}
          </span>
        </span>
        <span className={`tabular text-lg font-bold ${v.anulada ? 'line-through' : ''}`}>{fmtMoney(v.total)}</span>
      </span>
      <span className="grid gap-1 border-t border-line pt-2 text-sm">
        {v.lineas.map((l, i) => (
          <span key={`${l.productId}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0">
              <span className="font-semibold">{conMedida(l.nombre, l.medida)}</span>
              <span className="block text-muted">
                {l.cantidad} × {fmtMoney(l.precioUnitario)} por {l.por}
                {l.descuento ? <span className="text-ok"> · descuento {fmtMoney(l.descuento)}</span> : null}
              </span>
            </span>
            <span className="tabular">{fmtMoney(l.importe)}</span>
          </span>
        ))}
      </span>
      <span className="flex flex-wrap items-center gap-2 text-sm">
        {v.anulada ? <Pill tone="danger">Anulada</Pill> : v.saldo > 0 ? <Pill tone="warn">Por cobrar</Pill> : <Pill tone="ok">Pagada</Pill>}
        <span className="text-muted">
          Vendió {v.vendedor} · {v.pago}
        </span>
      </span>
      {v.anulada ? (
        <span className="text-sm text-danger">
          Anulada el {fmtDateTime(v.anulada.at)} por {v.anulada.byName}: {v.anulada.motivo}
        </span>
      ) : null}
    </button>
  );
}

/** Las opciones de los filtros, sacadas de las ventas que hay (de todas las fechas). */
function opcionesDeFiltro(ventas: readonly VentaAlmacen[]) {
  const clientes = new Map<string, { value: string; label: string; group: string }>();
  const productos = new Map<string, { value: string; label: string }>();
  const vendedores = new Map<string, { value: string; label: string }>();
  const pagos = new Set<FormaDePago>();
  for (const v of ventas) {
    clientes.set(v.clienteId, { value: v.clienteId, label: v.cliente, group: v.clase === 'local' ? 'Locales' : v.clase === 'persona' ? 'Personas' : 'Almacén' });
    vendedores.set(v.vendedorId, { value: v.vendedorId, label: v.vendedor });
    for (const l of v.lineas) productos.set(l.productId, { value: l.productId, label: conMedida(l.nombre, l.medida) });
    if (!v.formas.length) pagos.add('cuenta');
    for (const m of v.formas) pagos.add(m);
  }
  const porNombre = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, 'es');
  const orden: FormaDePago[] = ['efectivo', 'tarjeta', 'zelle', 'transferencia', 'cheque', 'cuenta'];
  return {
    clientes: [...clientes.values()].sort((a, b) => a.group.localeCompare(b.group, 'es') || porNombre(a, b)),
    productos: [...productos.values()].sort(porNombre),
    vendedores: [...vendedores.values()].sort(porNombre),
    pagos: orden.filter((m) => pagos.has(m)).map((m) => ({ value: m, label: m === 'cuenta' ? 'A cuenta (sin pagar)' : PAYMENT_METHOD_LABEL[m as PaymentMethod] })),
  };
}

/** Anular una venta: pide el motivo y explica qué pasa. Nada se borra. */
function AnularSheet({ venta, onClose, onHecho }: { venta: InvoiceView | null; onClose: () => void; onHecho: () => void }) {
  const { ctx } = useLine();
  const { run, busy } = useAction();
  const [motivo, setMotivo] = useState('');
  const v = venta;
  return (
    <Sheet open={Boolean(v)} onClose={onClose} title={v ? `Anular la venta ${v.code}` : 'Anular venta'}>
      {v ? (
        <form
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await anularVenta(ctx, v.id, { motivo });
              setMotivo('');
              onHecho();
            }, `Venta ${v.code} anulada.`);
          }}
        >
          <p className="rounded-2xl border border-line bg-surface-2 p-3 text-sm text-muted">
            La venta no se borra: queda en el registro, marcada como anulada, con tu nombre, la fecha y el motivo. Lo vendido vuelve al almacén y deja de contar en ventas, saldos y cobros.
            {v.paid > 0 ? ` Queda anotado que se le devolvieron ${fmtMoney(v.paid)} (la app no mueve dinero).` : ''}
          </p>
          <TextArea label="¿Por qué se anula?" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={200} placeholder="Por ejemplo: se registró dos veces" required />
          <Button type="submit" variant="danger" icon={Ban} busy={busy} disabled={motivo.trim().length < 5}>
            Anular venta
          </Button>
        </form>
      ) : null}
    </Sheet>
  );
}
