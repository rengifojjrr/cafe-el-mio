// «Ventas del almacén» (ronda 7): el registro detallado de lo vendido con «Venta rápida», a un local,
// a una persona o en el mostrador. Filtros por periodo, estado de pago, cliente, producto, vendedor y
// forma de pago; totales (con lo que falta cobrar) y resumen por producto; exportar a CSV y PDF. Tocar
// una venta abre su detalle con la factura o recibo y «Registrar pago». Nada de lo vendido se edita
// aquí: anular deja rastro (quién, cuándo y por qué). Ronda 8: «Por cobrar», todo lo que se debe, de
// lo más viejo a lo más nuevo, con su total y lo de cada cliente. Administración ve todas; un
// vendedor, las de sus locales.
import { Ban, FileSpreadsheet, FileText, HandCoins, ReceiptText, SlidersHorizontal, X, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAsync, useBackState } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import type { PaymentMethod } from '../../data/types';
import { CLASE_LABEL } from '../../domain/clientes';
import { etiquetaEstado } from '../../domain/lugares';
import { ESTADO_PAGO_LABEL, debe } from '../../domain/estado-pago';
import {
  COLUMNAS_CSV,
  COLUMNAS_POR_COBRAR,
  FILTRO_ESTADO,
  type FilaPorCobrar,
  type FiltroVentas,
  type FormaDePago,
  type Periodo,
  type VentaAlmacen,
  conMedida,
  filasCsv,
  filasCsvPorCobrar,
  filtrarVentas,
  rangoDelPeriodo,
  opcionesDeLugar,
  resumenPorCobrar,
  resumenPorProducto,
  totalesVentas,
} from '../../domain/ventas-almacen';
import { fmtMoney, fmtNumber } from '../../lib/money';
import { fmtDate, fmtDateTime, fmtTime } from '../../lib/time';
import type { InvoiceView } from '../../services/invoices';
import { PAYMENT_METHOD_LABEL } from '../../services/money';
import { anularVenta, ventasDelAlmacen } from '../../services/ventas-almacen';
import { Button, Card, EmptyState, ErrorBox, LinkButton, Loading, PageHeader, Section, SelectInput, Sheet, Stat, Tabs, TextArea, TextInput } from '../../ui/kit';
import { useAction } from '../../ui/toast';
import { RoleGate } from '../common';
import { TableWrap, csvName, downloadCsv } from '../money/shared';
import { EstadoPagoPill, InvoiceSheet } from './invoices';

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
  const [masFiltros, setMasFiltros] = useState(() => Boolean(f.clienteId || f.productId || f.vendedorId || f.pago || f.anuladas || f.estadoUS || f.ciudad));
  const [anular, setAnular] = useState<InvoiceView | null>(null);
  const { run, busy } = useAction();
  const esVendedor = actor.role === 'seller';
  const [vista, setVista] = useBackState<'ventas' | 'cobrar'>(`ventas-almacen-vista:${actor.accountId}`, 'ventas');

  const ventas = data.data?.ventas;
  const lista = useMemo(() => filtrarVentas(ventas ?? [], f, ctx.now()), [ventas, f, ctx]);
  const totales = useMemo(() => totalesVentas(lista), [lista]);
  const porProducto = useMemo(() => resumenPorProducto(lista, f.productId), [lista, f.productId]);
  const opciones = useMemo(() => opcionesDeFiltro(ventas ?? []), [ventas]);
  const lugares = useMemo(() => opcionesDeLugar(ventas ?? []), [ventas]);
  const deudas = useMemo(() => resumenPorCobrar(data.data?.porCobrar ?? []), [data.data]);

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
  const activos = [f.clienteId, f.productId, f.vendedorId, f.pago, f.anuladas, f.estadoUS, f.ciudad].filter(Boolean).length;
  const conFiltros = activos > 0;
  const filtrosTexto = [
    f.clienteId ? `Cliente: ${opciones.clientes.find((o) => o.value === f.clienteId)?.label ?? ''}` : '',
    f.productId ? `Producto: ${opciones.productos.find((o) => o.value === f.productId)?.label ?? ''}` : '',
    f.vendedorId ? `Vendió: ${opciones.vendedores.find((o) => o.value === f.vendedorId)?.label ?? ''}` : '',
    f.pago ? `Pago: ${f.pago === 'cuenta' ? 'sin pagos' : PAYMENT_METHOD_LABEL[f.pago]}` : '',
    f.estado ? `Estado: ${FILTRO_ESTADO.find((o) => o.value === f.estado)?.label ?? ''}` : '',
    f.estadoUS ? `En ${etiquetaEstado(f.estadoUS)}` : '',
    f.ciudad ? `Ciudad: ${lugares.ciudades.find((o) => o.value === f.ciudad)?.label ?? ''}` : '',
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
      ['Ventas', totales.ventas, 'Unidades', totales.unidades, 'Descuentos', totales.descuento.toFixed(2), 'Total vendido', totales.total.toFixed(2), 'Ticket promedio', totales.ticket.toFixed(2), 'Por cobrar', totales.porCobrar.toFixed(2)],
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
            k ? '' : `${ESTADO_PAGO_LABEL[v.estado]}${v.saldo > 0 && !v.anulada ? ` · debe ${fmtMoney(v.saldo)}` : ''} · ${v.pago}`,
          ]),
        ),
        totals: ['Total', '', `${fmtNumber(totales.ventas)} ventas`, '', '', '', '', `${fmtNumber(totales.unidades)} u.`, '', totales.descuento ? fmtMoney(totales.descuento) : '', fmtMoney(totales.total), totales.porCobrar ? `Debe ${fmtMoney(totales.porCobrar)}` : `Ticket ${fmtMoney(totales.ticket)}`],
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

  const nombreCobrar = csvName(line, 'por-cobrar', ctx.now()).replace(/\.csv$/, '');
  // Lo que se exporta es lo que se ve (con el filtro de estado y ciudad, si hay).
  const exportarCobrarCsv = (d: ResumenCobrar = deudas, donde = '') =>
    downloadCsv(`${nombreCobrar}.csv`, [
      [`Por cobrar · ${config.name}${donde ? ` · ${donde}` : ''}`],
      [`Al ${fmtDate(ctx.now())}: ventas en firme que todavía deben, de la más vieja a la más nueva.`],
      [],
      [...COLUMNAS_POR_COBRAR],
      ...filasCsvPorCobrar(d.filas, { fecha: (d) => fmtDate(d), clase: (c) => CLASE_LABEL[c] }),
      [],
      ['Total por cobrar', d.total.toFixed(2), 'Vencido', d.vencido.toFixed(2), 'Ventas', d.filas.length],
      [],
      ['Por cliente'],
      ['Cliente', 'Tipo de cliente', 'Ventas', 'Debe', 'Vencido', 'Desde'],
      ...d.porCliente.map((c) => [c.cliente, CLASE_LABEL[c.clase], c.ventas, c.saldo.toFixed(2), c.vencido.toFixed(2), fmtDate(c.desde)]),
    ]);
  const exportarCobrarPdf = (d: ResumenCobrar = deudas, donde = '') =>
    run(async () => {
      const { tablePdf } = await import('../../lib/report-pdf');
      const bytes = await tablePdf({
        title: 'Por cobrar',
        subtitle: [`${config.name}${donde ? ` · ${donde}` : ''} · al ${fmtDate(ctx.now())}`, `Generado el ${fmtDateTime(ctx.now())}`],
        columns: [
          { label: 'Cliente', width: 16 },
          { label: 'Venta', width: 7 },
          { label: 'Origen', width: 10 },
          { label: 'Fecha', width: 8 },
          { label: 'Días', width: 5, align: 'right' },
          { label: 'Total', width: 8, align: 'right' },
          { label: 'Pagado', width: 8, align: 'right' },
          { label: 'Debe', width: 8, align: 'right' },
          { label: 'Paga el', width: 8 },
          { label: 'Estado', width: 12 },
        ],
        rows: d.filas.map((r) => [
          r.cliente,
          r.code,
          r.origen,
          fmtDate(r.at),
          fmtNumber(r.dias),
          fmtMoney(r.total),
          fmtMoney(r.pagado),
          fmtMoney(r.saldo),
          fmtDate(r.vence),
          r.estado === 'vencida' ? `Vencida (${r.diasVencida} d)` : ESTADO_PAGO_LABEL[r.estado],
        ]),
        totals: ['Total', `${fmtNumber(d.filas.length)} ventas`, '', '', '', '', '', fmtMoney(d.total), '', d.vencido ? `Vencido ${fmtMoney(d.vencido)}` : ''],
        anexo: {
          title: 'Por cliente',
          columns: [
            { label: 'Cliente', width: 30 },
            { label: 'Ventas', width: 10, align: 'right' },
            { label: 'Debe', width: 12, align: 'right' },
            { label: 'Vencido', width: 12, align: 'right' },
            { label: 'Desde', width: 12 },
          ],
          rows: d.porCliente.map((c) => [c.cliente, fmtNumber(c.ventas), fmtMoney(c.saldo), c.vencido ? fmtMoney(c.vencido) : '', fmtDate(c.desde)]),
          totals: ['Total', fmtNumber(d.filas.length), fmtMoney(d.total), d.vencido ? fmtMoney(d.vencido) : '', ''],
        },
        footnote: 'Ventas en firme (venta rápida en el almacén y pedidos entregados) que todavía deben. Vencida: ya pasó el día en que prometió pagar. La app no cobra: solo anota lo que se registró.',
      });
      const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${nombreCobrar}.pdf`;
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

      <div className="mb-4">
        <Tabs<'ventas' | 'cobrar'>
          label="Qué ver"
          value={vista}
          onChange={setVista}
          options={[
            { value: 'ventas', label: 'Ventas' },
            { value: 'cobrar', label: 'Por cobrar', count: deudas.filas.length },
          ]}
        />
      </div>

      {vista === 'cobrar' ? (
        <PorCobrar deudas={deudas} onOpen={(id) => setAbiertaId(id)} onCsv={exportarCobrarCsv} onPdf={(d, donde) => void exportarCobrarPdf(d, donde)} busy={busy} esVendedor={esVendedor} />
      ) : (
        <>
          <Card className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-3 p-4" aria-label="Filtros de las ventas">
            <Tabs<Periodo> label="Periodo" value={f.periodo} onChange={(periodo) => cambiar({ periodo })} options={PERIODOS} />
            {f.periodo === 'rango' ? (
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 sm:max-w-md [&_input]:min-w-0">
                <TextInput label="Desde" type="date" value={f.desde ?? ''} onChange={(e) => cambiar({ desde: e.target.value as FiltroVentas['desde'] })} />
                <TextInput label="Hasta" type="date" value={f.hasta ?? ''} onChange={(e) => cambiar({ hasta: e.target.value as FiltroVentas['hasta'] })} />
              </div>
            ) : null}
            <div className="sm:max-w-sm">
              <SelectInput label="Estado de pago" value={f.estado ?? ''} onChange={(e) => cambiar({ estado: e.target.value as FiltroVentas['estado'] })} options={FILTRO_ESTADO} />
            </div>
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
                  <SelectInput
                    label="Estado (EE. UU.)"
                    value={f.estadoUS ?? ''}
                    onChange={(e) => cambiar({ estadoUS: e.target.value, ...(e.target.value && f.ciudad && !f.ciudad.startsWith(`${e.target.value}|`) ? { ciudad: '' } : {}) })}
                    options={[{ value: '', label: 'Todos' }, ...lugares.estados.map((st) => ({ value: st, label: etiquetaEstado(st) }))]}
                  />
                  <SelectInput
                    label="Ciudad"
                    value={f.ciudad ?? ''}
                    onChange={(e) => cambiar({ ciudad: e.target.value })}
                    options={[{ value: '', label: 'Todas' }, ...lugares.ciudades.filter((c) => !f.estadoUS || c.estado === f.estadoUS)]}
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
            <div className="col-span-2 lg:col-span-4" data-testid="por-cobrar-filtro">
              <Stat
                label="Por cobrar de estas ventas"
                value={totales.porCobrar}
                format="money"
                tone={totales.vencido > 0 ? 'danger' : totales.porCobrar > 0 ? 'warn' : 'ink'}
                hint={totales.conSaldo ? `${totales.conSaldo} ${totales.conSaldo === 1 ? 'venta debe' : 'ventas deben'}${totales.vencido ? ` · vencido ${fmtMoney(totales.vencido)}` : ''}` : 'Nada por cobrar'}
              />
            </div>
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
        </>
      )}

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
        <EstadoPagoPill estado={v.estado} />
        {debe(v.estado) ? (
          <span className={`tabular font-semibold ${v.estado === 'vencida' ? 'text-danger' : 'text-ink'}`}>
            debe {fmtMoney(v.saldo)} · {v.estado === 'vencida' ? `venció el ${fmtDate(v.vence)}` : `paga el ${fmtDate(v.vence)}`}
          </span>
        ) : null}
        <span className="text-muted">
          Vendió {v.vendedor} · {v.pago}
        </span>
      </span>
      {v.notaCobro && debe(v.estado) ? <span className="text-sm text-muted">Nota del cobro: {v.notaCobro}</span> : null}
      {v.anulada ? (
        <span className="text-sm text-danger">
          Anulada el {fmtDateTime(v.anulada.at)} por {v.anulada.byName}: {v.anulada.motivo}
        </span>
      ) : null}
    </button>
  );
}

/**
 * «Por cobrar»: todo lo que se debe (de todas las fechas), de la venta más vieja a la más nueva, con el
 * total y lo de cada cliente. Tocar una venta abre su detalle, con «Registrar pago».
 */
type ResumenCobrar = ReturnType<typeof resumenPorCobrar>;

function PorCobrar({
  deudas,
  onOpen,
  onCsv,
  onPdf,
  busy,
  esVendedor,
}: {
  deudas: ReturnType<typeof resumenPorCobrar>;
  onOpen: (id: string) => void;
  onCsv: (d: ResumenCobrar, donde: string) => void;
  onPdf: (d: ResumenCobrar, donde: string) => void;
  busy: boolean;
  esVendedor: boolean;
}) {
  const [clienteId, setClienteId] = useState('');
  // Ronda 9 · Por estado y ciudad del cliente.
  const [estadoUS, setEstadoUS] = useState('');
  const [ciudad, setCiudad] = useState('');
  const lugares = opcionesDeLugar(deudas.filas);
  const enLugar = estadoUS || ciudad ? resumenPorCobrar(deudas.filas, { estadoUS, ciudad }) : deudas;
  const vista = clienteId ? resumenPorCobrar(enLugar.filas, { clienteId }) : enLugar;
  const donde = [estadoUS ? etiquetaEstado(estadoUS) : '', ciudad ? (lugares.ciudades.find((c) => c.value === ciudad)?.label ?? '') : ''].filter(Boolean).join(' · ');
  if (!deudas.filas.length) {
    return (
      <EmptyState icon={HandCoins} title="Nadie debe nada">
        {esVendedor ? 'Cuando una venta de tus locales quede pendiente de pago, sale aquí.' : 'Cuando una venta quede pendiente de pago (o con un abono), sale aquí hasta que se registre el pago.'}
      </EmptyState>
    );
  }
  return (
    <>
      {lugares.estados.length > 1 || lugares.ciudades.length > 1 ? (
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:max-w-xl" role="group" aria-label="Filtrar lo que se debe por lugar">
          <SelectInput
            label="Estado (EE. UU.)"
            value={estadoUS}
            onChange={(e) => {
              setEstadoUS(e.target.value);
              if (e.target.value && ciudad && !ciudad.startsWith(`${e.target.value}|`)) setCiudad('');
              setClienteId('');
            }}
            options={[{ value: '', label: 'Todos' }, ...lugares.estados.map((st) => ({ value: st, label: etiquetaEstado(st) }))]}
          />
          <SelectInput
            label="Ciudad"
            value={ciudad}
            onChange={(e) => {
              setCiudad(e.target.value);
              setClienteId('');
            }}
            options={[{ value: '', label: 'Todas' }, ...lugares.ciudades.filter((c) => !estadoUS || c.estado === estadoUS)]}
          />
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="totales-por-cobrar">
        <Stat label="Total por cobrar" value={vista.total} format="money" tone={vista.vencido > 0 ? 'danger' : 'warn'} hint={`${vista.filas.length} ${vista.filas.length === 1 ? 'venta' : 'ventas'}`} />
        <Stat label="Vencido" value={vista.vencido} format="money" tone={vista.vencido > 0 ? 'danger' : 'ink'} hint="Ya pasó el día en que prometió pagar" />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={FileSpreadsheet} onClick={() => onCsv(enLugar, donde)}>
          Exportar CSV
        </Button>
        <Button icon={FileText} onClick={() => onPdf(enLugar, donde)} busy={busy}>
          Exportar PDF
        </Button>
      </div>

      <Section title="Por cliente">
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Deuda por cliente">
          {enLugar.porCliente.map((c) => (
            <li key={c.clienteId}>
              <button
                type="button"
                className={`glass flex w-full items-center justify-between gap-3 p-3 text-left hover:border-line-strong ${clienteId === c.clienteId ? 'border-accent' : ''}`}
                aria-pressed={clienteId === c.clienteId}
                onClick={() => setClienteId(clienteId === c.clienteId ? '' : c.clienteId)}
                data-deudor={c.clienteId}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{c.cliente}</span>
                  <span className="block text-sm text-muted">
                    {c.ventas} {c.ventas === 1 ? 'venta' : 'ventas'} · desde el {fmtDate(c.desde)}
                  </span>
                </span>
                <span className="flex-none text-right">
                  <span className="tabular block font-bold">debe {fmtMoney(c.saldo)}</span>
                  {c.vencido ? <span className="tabular block text-sm text-danger">vencido {fmtMoney(c.vencido)}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title={clienteId ? `Lo que debe ${vista.porCliente[0]?.cliente ?? ''}` : 'De la más vieja a la más nueva'}
        actions={
          clienteId ? (
            <Button variant="ghost" icon={X} onClick={() => setClienteId('')}>
              Ver todos
            </Button>
          ) : null
        }
      >
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Por cobrar">
          {vista.filas.map((r) => (
            <li key={r.id}>
              <FilaCobrar r={r} onOpen={() => onOpen(r.id)} />
            </li>
          ))}
        </ul>
        <p className="tabular mt-3 text-right font-bold" data-testid="total-por-cobrar">
          Total: {fmtMoney(vista.total)}
        </p>
      </Section>
    </>
  );
}

function FilaCobrar({ r, onOpen }: { r: FilaPorCobrar; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="glass grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3 text-left hover:border-line-strong"
      aria-label={`Ver la venta ${r.code} de ${r.cliente}: debe ${fmtMoney(r.saldo)}`}
      data-cobrar={r.code}
    >
      <span className="min-w-0">
        <span className="block truncate font-semibold">{r.cliente}</span>
        <span className="block text-sm text-muted">
          {r.code} · {fmtDate(r.at)} · {r.dias === 0 ? 'hoy' : r.dias === 1 ? 'hace 1 día' : `hace ${r.dias} días`} · {r.origen}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          <EstadoPagoPill estado={r.estado} />
          <span className={r.estado === 'vencida' ? 'text-danger' : 'text-muted'}>{r.estado === 'vencida' ? `venció el ${fmtDate(r.vence)}` : `paga el ${fmtDate(r.vence)}`}</span>
        </span>
        {r.nota ? <span className="block text-sm text-muted">{r.nota}</span> : null}
      </span>
      <span className="text-right">
        <span className="tabular block text-lg font-bold">{fmtMoney(r.saldo)}</span>
        {r.pagado > 0 ? <span className="tabular block text-xs text-muted">de {fmtMoney(r.total)}</span> : null}
      </span>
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
    pagos: orden.filter((m) => pagos.has(m)).map((m) => ({ value: m, label: m === 'cuenta' ? 'Sin pagos todavía' : PAYMENT_METHOD_LABEL[m as PaymentMethod] })),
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
