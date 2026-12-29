// Almacén → «Por medida»: cuánto hay hoy de cada medida, para exportarlo (Excel o PDF) e
// imprimirlo. Son las mismas existencias de la pestaña Existencias, solo que agrupadas. Sin costos.
import { FileSpreadsheet, FileText, Printer, Ruler } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAsync } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import { COLUMNAS_MEDIDA, existenciasPorMedida, filasReporte, filasSeguras, filasTotal, marcasDe, posicionesTotal, totalTexto } from '../../domain/existencias-medida';
import { unitNames } from '../../domain/products';
import { fmtDateTime } from '../../lib/time';
import { getWarehouse, stockSummary } from '../../services/inventory';
import { Button, EmptyState, ErrorBox, Loading, PageHeader, SelectInput, Tabs } from '../../ui/kit';
import { useAction } from '../../ui/toast';
import { RoleGate } from '../common';
import { csvName, downloadCsv } from '../money/shared';

const TITULO = 'Existencias por medida';
const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function MedidasPage() {
  return (
    <RoleGate roles={['admin']} message="El almacén lo lleva administración. La disponibilidad está en el catálogo.">
      <Medidas />
    </RoleGate>
  );
}

function Medidas() {
  const { ctx, line, config, p } = useLine();
  const { run, busy } = useAction();
  const stock = useAsync(() => stockSummary(ctx), [ctx]);
  const wh = useAsync(() => getWarehouse(ctx), [ctx]);
  const [vista, setVista] = useState<'detalle' | 'resumen'>('detalle');
  const [marca, setMarca] = useState('');
  const [conCero, setConCero] = useState(false);
  const marcas = useMemo(() => marcasDe(stock.data?.products ?? []), [stock.data]);
  const r = useMemo(() => (stock.data ? existenciasPorMedida(stock.data.products, stock.data.lines, { marca, conCero }) : null), [stock.data, marca, conCero]);

  if (stock.loading && !stock.data) return <Loading rows={5} />;
  if (stock.error) return <ErrorBox error={stock.error} />;
  if (!r) return null;

  const detalle = vista === 'detalle';
  const almacen = wh.data?.name ?? 'Almacén';
  const cuando = fmtDateTime(ctx.now());
  const filtros = [marca ? `Marca: ${marca}` : '', conCero ? 'Con los que están en cero' : '', detalle ? '' : 'Solo totales por medida'].filter(Boolean);
  const encabezado = `${config.companyName} · ${almacen} · ${cuando}`;
  const archivo = csvName(line, 'existencias-por-medida', ctx.now()).replace(/\.csv$/, '');
  const vacio = r.grupos.length === 0;

  const exportarCsv = () => downloadCsv(`${archivo}.csv`, [[TITULO], ...filasSeguras([[encabezado], ...(filtros.length ? [[filtros.join(' · ')]] : [])]), [], [...COLUMNAS_MEDIDA], ...filasSeguras(filasReporte(r, detalle)), [], ...filasTotal(r)]);
  const exportarPdf = () =>
    run(async () => {
      const { tablePdf } = await import('../../lib/report-pdf');
      const texto = (filas: (string | number)[][]) => filas.map((f) => f.map((v) => (typeof v === 'number' ? num.format(v) : v)));
      const totales = texto(filasTotal(r));
      const cuerpo = texto(filasReporte(r, detalle));
      const negritas = detalle ? posicionesTotal(r, true) : new Set<number>();
      totales.slice(0, -1).forEach((_, i) => negritas.add(cuerpo.length + i));
      const bytes = await tablePdf({
        title: TITULO,
        subtitle: [encabezado, ...(filtros.length ? [filtros.join(' · ')] : [])],
        columns: [
          { label: COLUMNAS_MEDIDA[0], width: 9 },
          { label: COLUMNAS_MEDIDA[1], width: 30 },
          { label: COLUMNAS_MEDIDA[2], width: 14 },
          { label: COLUMNAS_MEDIDA[3], width: 9 },
          { label: COLUMNAS_MEDIDA[4], width: 10, align: 'right' },
          { label: COLUMNAS_MEDIDA[5], width: 10, align: 'right' },
          { label: COLUMNAS_MEDIDA[6], width: 10, align: 'right' },
        ],
        rows: [...cuerpo, ...totales.slice(0, -1)],
        negritas,
        ...(totales.length ? { totals: totales.at(-1)! } : {}),
        footnote: '«Apartado» es lo preparado para entregas que todavía no se firman: sigue en el almacén.',
      });
      const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${archivo}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, 'PDF descargado.');

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={TITULO}
          back={{ to: p('almacen'), label: 'Almacén' }}
          subtitle={vacio ? 'Lo que hay hoy en el almacén, agrupado por medida.' : `Hoy hay ${totalTexto(r.totales)} en ${r.grupos.length} medida${r.grupos.length === 1 ? '' : 's'}.`}
          actions={
            <>
              <Button icon={FileSpreadsheet} onClick={exportarCsv} disabled={vacio}>
                Excel (CSV)
              </Button>
              <Button icon={FileText} onClick={() => void exportarPdf()} busy={busy} disabled={vacio}>
                PDF
              </Button>
              <Button variant="primary" icon={Printer} onClick={() => window.print()} disabled={vacio}>
                Imprimir
              </Button>
            </>
          }
        />
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Tabs<'detalle' | 'resumen'>
            label="Qué se ve"
            value={vista}
            onChange={setVista}
            options={[
              { value: 'detalle', label: 'Con productos' },
              { value: 'resumen', label: 'Solo totales' },
            ]}
          />
          {marcas.length > 1 ? (
            <div className="w-full sm:w-64">
              <SelectInput label="Marca" value={marca} onChange={(e) => setMarca(e.target.value)} options={[{ value: '', label: 'Todas' }, ...marcas.map((m) => ({ value: m, label: m }))]} />
            </div>
          ) : null}
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
            <input type="checkbox" className="h-5 w-5" checked={conCero} onChange={(e) => setConCero(e.target.checked)} />
            Incluir los que están en cero
          </label>
        </div>
      </div>
      {vacio ? (
        <EmptyState icon={Ruler} title="No hay existencias que mostrar">
          {marca ? 'Prueba con otra marca o incluye los que están en cero.' : 'Cuando entre mercancía al almacén, aparece aquí por medida.'}
        </EmptyState>
      ) : (
        <article className="print-sheet hoja-carta mx-auto max-w-[96ch] overflow-x-auto rounded-[20px] bg-papel px-4 py-6 text-papel-tinta sm:px-6">
          <h2 className="font-display text-2xl font-semibold">{TITULO}</h2>
          <p className="mt-1 text-sm text-papel-suave">{encabezado}</p>
          {filtros.length ? <p className="text-sm text-papel-suave">{filtros.join(' · ')}</p> : null}
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b border-papel-tinta text-left">
                <th className="py-1.5 pr-2">{detalle ? 'Medida y producto' : 'Medida'}</th>
                <th className="py-1.5 pr-2">Unidad</th>
                <th className="py-1.5 pl-2 text-right">En almacén</th>
                <th className="py-1.5 pl-2 text-right max-sm:hidden print:table-cell">Apartado</th>
                <th className="py-1.5 pl-2 text-right">Disponible</th>
              </tr>
            </thead>
            {r.grupos.map((g) => (
              <tbody key={g.medida}>
                {g.totales.map((t, i) => (
                  <tr key={t.unidad} className="border-b border-papel-linea font-bold">
                    <th scope="row" className={`${detalle ? 'pt-3' : 'pt-1.5'} pr-2 pb-1.5 text-left`}>
                      {i === 0 ? g.medida : ''}
                    </th>
                    <Cifras unidad={t.unidad} almacen={t.almacen} apartado={t.apartado} disponible={t.disponible} alto={detalle} />
                  </tr>
                ))}
                {detalle
                  ? g.filas.map((f) => (
                      <tr key={f.productId} className="border-b border-papel-linea">
                        <td className="py-1 pr-2 pl-4">
                          {f.nombre} <span className="text-papel-suave max-sm:hidden print:inline">{f.sku}</span>
                        </td>
                        <Cifras unidad={f.unidad} almacen={f.almacen} apartado={f.apartado} disponible={f.disponible} />
                      </tr>
                    ))
                  : null}
              </tbody>
            ))}
            <tbody>
              {r.totales.map((t, i) => (
                <tr key={t.unidad} className="border-t border-papel-tinta font-bold">
                  <th scope="row" className="py-2 pr-2 text-left">
                    {i === 0 ? 'Total general' : ''}
                  </th>
                  <Cifras unidad={t.unidad} almacen={t.almacen} apartado={t.apartado} disponible={t.disponible} />
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-xs text-papel-suave">«Apartado» es lo preparado para entregas que todavía no se firman: sigue en el almacén.</p>
        </article>
      )}
    </>
  );
}

function Cifras({ unidad, almacen, apartado, disponible, alto }: { unidad: string; almacen: number; apartado: number; disponible: number; alto?: boolean }) {
  const c = `${alto ? 'pt-3 pb-1.5' : 'py-1'} pl-2 text-right tabular`;
  return (
    <>
      <td className={`${alto ? 'pt-3 pb-1.5' : 'py-1'} pr-2`}>{unitNames(unidad).many}</td>
      <td className={c}>{num.format(almacen)}</td>
      <td className={`${c} max-sm:hidden print:table-cell`}>{num.format(apartado)}</td>
      <td className={c}>{num.format(disponible)}</td>
    </>
  );
}
