// #/envio/<código>: la lista de empaque que llena la fábrica (migración tabaco_11). Sin entrar al
// programa: quien empaca escribe bulto por bulto lo que mete en cada uno (nombre, medida, capa, mazos,
// tabacos y para quién), o sube su Excel de siempre, la guarda a medias y la marca lista para Miami.
// No ve nada más del programa: ni productos, ni precios, ni clientes, ni otros envíos.
import { CheckCircle2, FileSpreadsheet, Plus, Save, Send, TimerOff, Trash2, XCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { useAsync } from '../../app/hooks';
import { filasDesdeHoja, revisarFilaFabrica, totalesFabrica, type FilaFabrica } from '../../domain/envio-fabrica';
import { readSheetRows } from '../../lib/sheets';
import { fmtDate, fmtDateTime } from '../../lib/time';
import { guardarEnvio, verEnvio, type ListaFabrica } from '../../services/envio-fabrica';
import { LineMark } from '../../ui/brand';
import { Button, Loading, TextArea, TextInput } from '../../ui/kit';
import { errorText, useToast } from '../../ui/toast';

interface FilaEdit {
  key: number;
  nombre: string;
  medida: string;
  capa: string;
  mazos: number | '';
  tabacos: number | '';
  para: string;
}
interface BultoEdit {
  key: number;
  numero: string;
  filas: FilaEdit[];
}
interface Borrador {
  at: string;
  fecha: string;
  nota: string;
  bultos: BultoEdit[];
}

let llave = 0;
const nueva = () => ++llave;
const filaVacia = (para = ''): FilaEdit => ({ key: nueva(), nombre: '', medida: '', capa: '', mazos: '', tabacos: '', para });
const CAPAS = ['Habano', 'Maduro', 'Connecticut', 'Corojo', 'Natural', 'Oscuro', 'Doble capa'];
const num = (n: number) => n.toLocaleString('es-US');

function aBultos(filas: readonly FilaFabrica[]): BultoEdit[] {
  const out: BultoEdit[] = [];
  for (const f of filas) {
    let b = out.find((x) => x.numero.trim().toUpperCase() === f.bulto.trim().toUpperCase());
    if (!b) {
      b = { key: nueva(), numero: f.bulto, filas: [] };
      out.push(b);
    }
    b.filas.push({ key: nueva(), nombre: f.nombre ?? '', medida: f.medida ?? '', capa: f.capa ?? '', mazos: f.mazos, tabacos: f.tabacos ?? '', para: f.para ?? '' });
  }
  return out;
}

/** Las filas para guardar: una fila sin nada escrito no cuenta. */
function aFilas(bultos: readonly BultoEdit[]): FilaFabrica[] {
  return bultos.flatMap((b) =>
    b.filas
      .filter((f) => f.nombre.trim() || f.medida.trim() || f.capa.trim() || f.mazos !== '' || f.tabacos !== '')
      .map((f) => ({
        bulto: b.numero,
        nombre: f.nombre,
        medida: f.medida,
        capa: f.capa,
        mazos: f.mazos === '' ? 0 : f.mazos,
        ...(f.tabacos === '' ? {} : { tabacos: f.tabacos }),
        para: f.para,
      })),
  );
}

const siguiente = (bultos: readonly BultoEdit[]) => {
  const ns = bultos.map((b) => Number.parseInt(b.numero, 10)).filter(Number.isFinite);
  return String(ns.length ? Math.max(...ns) + 1 : 1);
};

export function EnvioFabricaPage() {
  const { token = '' } = useParams();
  const envio = useAsync(() => verEnvio(token), [token]);

  useEffect(() => {
    document.documentElement.dataset.line = 'tabaco';
    return () => {
      delete document.documentElement.dataset.line;
    };
  }, []);

  const d = envio.data;
  if (envio.loading && !d) {
    return (
      <Marco>
        <Loading rows={4} />
      </Marco>
    );
  }
  if (envio.error && !d) {
    return (
      <Aviso titulo="No se pudo abrir la lista">
        <p className="mt-2 text-muted">{errorText(envio.error)}</p>
        <Button className="mt-4" onClick={envio.reload}>
          Probar otra vez
        </Button>
      </Aviso>
    );
  }
  if (!d || d.estado !== 'vigente') {
    const vencido = d?.estado === 'vencido';
    const Icon = vencido ? TimerOff : XCircle;
    return (
      <Aviso titulo={vencido ? 'Este enlace venció' : d?.estado === 'anulado' ? 'Este enlace ya no está activo' : 'Este enlace no vale'} icon={<Icon className="mx-auto h-8 w-8 text-warn" aria-hidden />}>
        <p className="mt-2 text-muted">Pídele uno nuevo a quien te lo mandó.</p>
      </Aviso>
    );
  }
  return <Formulario token={token} codigo={d.codigo ?? ''} para={d.para ?? ''} abierta={d.abierta !== false} lista={d.lista ?? null} />;
}

function Formulario({ token, codigo, para, abierta, lista }: { token: string; codigo: string; para: string; abierta: boolean; lista: ListaFabrica | null }) {
  const { push } = useToast();
  const claveBorrador = `tabaco-envio-borrador:${token.slice(0, 16)}`;
  const borradorGuardado = useMemo<Borrador | null>(() => {
    if (!abierta) return null;
    try {
      const b = JSON.parse(localStorage.getItem(claveBorrador) ?? 'null') as Borrador | null;
      return b && Array.isArray(b.bultos) && (!lista || b.at > lista.guardada_en) ? b : null;
    } catch {
      return null;
    }
  }, [abierta, claveBorrador, lista]);
  const [bultos, setBultos] = useState<BultoEdit[]>(() => borradorGuardado?.bultos ?? (lista?.filas.length ? aBultos(lista.filas) : [{ key: nueva(), numero: '1', filas: [filaVacia()] }]));
  const [fecha, setFecha] = useState(borradorGuardado?.fecha ?? lista?.fecha_envio ?? '');
  const [nota, setNota] = useState(borradorGuardado?.nota ?? lista?.nota ?? '');
  const [estado, setEstado] = useState<{ guardada: string | null; lista: string | null }>({ guardada: lista?.guardada_en ?? null, lista: lista?.lista_en ?? null });
  const [cambios, setCambios] = useState(Boolean(borradorGuardado));
  const [busy, setBusy] = useState<'guardar' | 'lista' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [pendiente, setPendiente] = useState<{ filas: FilaFabrica[]; fechaEnvio?: string; saltadas: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Lo escrito se queda en este teléfono hasta que se guarda (si se va la señal, no se pierde).
  useEffect(() => {
    if (!abierta || !cambios) return;
    try {
      localStorage.setItem(claveBorrador, JSON.stringify({ at: new Date().toISOString(), fecha, nota, bultos } satisfies Borrador));
    } catch {
      /* sin espacio: se guarda al tocar «Guardar» */
    }
  }, [abierta, cambios, claveBorrador, fecha, nota, bultos]);

  const filas = useMemo(() => aFilas(bultos), [bultos]);
  const t = useMemo(() => totalesFabrica(filas), [filas]);
  const clientes = useMemo(() => [...new Set(filas.map((f) => (f.para ?? '').trim()).filter(Boolean))], [filas]);

  const cambiar = (fn: (b: BultoEdit[]) => BultoEdit[]) => {
    setBultos(fn);
    setCambios(true);
    setError(null);
  };
  const cambiarFila = (bk: number, fk: number, patch: Partial<FilaEdit>) =>
    cambiar((bs) => bs.map((b) => (b.key === bk ? { ...b, filas: b.filas.map((f) => (f.key === fk ? { ...f, ...patch } : f)) } : b)));

  const usarExcel = (r: { filas: FilaFabrica[]; fechaEnvio?: string; saltadas: number }) => {
    cambiar(() => aBultos(r.filas));
    if (r.fechaEnvio) setFecha(r.fechaEnvio);
    setPendiente(null);
    const tt = totalesFabrica(r.filas);
    push('ok', `Leí ${tt.bultos} bultos · ${num(tt.mazos)} mazos${tt.tabacos ? ` · ${num(tt.tabacos)} tabacos` : ''}.${r.saltadas ? ` Salté ${r.saltadas} filas sin mazos o sin nombre.` : ''} Revísala y toca «Guardar».`);
  };

  const onFile = async (f: File) => {
    setLeyendo(true);
    try {
      const r = filasDesdeHoja(await readSheetRows(f));
      if (r.faltan.length) throw new Error(`No encontré en el Excel ${r.faltan.join(', ')}. Las columnas tienen que decir Bulto, Nombre o Medida, Capa y Mazos.`);
      if (!r.filas.length) throw new Error('No encontré filas con bulto y mazos en el Excel.');
      if (filas.length) setPendiente(r);
      else usarExcel(r);
    } catch (e) {
      push('error', errorText(e));
    } finally {
      setLeyendo(false);
    }
  };

  const guardar = async (marcarLista: boolean) => {
    setError(null);
    for (const [i, f] of filas.entries()) {
      const e = revisarFilaFabrica(f, i + 1);
      if (e) {
        setError(`${e} (bulto ${f.bulto || 'sin número'})`);
        return;
      }
    }
    const sinNumero = bultos.find((b) => b.filas.length && !b.numero.trim());
    if (sinNumero) {
      setError('Hay un bulto sin número.');
      return;
    }
    setBusy(marcarLista ? 'lista' : 'guardar');
    try {
      const r = await guardarEnvio(token, { filas, ...(fecha ? { fechaEnvio: fecha } : {}), nota, lista: marcarLista });
      setEstado({ guardada: r.guardada_en, lista: r.lista_en });
      setCambios(false);
      try {
        localStorage.removeItem(claveBorrador);
      } catch {
        /* nada */
      }
      push('ok', marcarLista ? 'Listo: Miami ya puede ver la lista.' : 'Guardada. Puedes seguir más tarde con este mismo enlace.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Marco>
      <header className="mb-4 flex items-start gap-3">
        <LineMark line="tabaco" />
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold">Lista de empaque</h1>
          <p className="text-muted">
            Envío <b className="text-ink">{codigo}</b>
            {para ? ` · ${para}` : ''}
          </p>
        </div>
      </header>

      {!abierta ? (
        <p role="status" className="mb-4 rounded-xl bg-info-soft px-3 py-2 font-semibold text-ink">
          En Miami ya están recibiendo este envío: la lista ya no se cambia.
        </p>
      ) : (
        <p className="mb-4 rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink">
          Escribe lo que va en cada bulto, como en tu Excel, o súbelo tal cual. Guárdala cuando quieras y toca <b>«Listo: avisar a Miami»</b> cuando esté completa. Hasta que Miami empiece a recibir, la puedes corregir con este mismo enlace.
        </p>
      )}
      {borradorGuardado ? <p className="mb-4 rounded-xl bg-warn-soft px-3 py-2 text-sm text-ink">Tenías cambios sin guardar en este teléfono: siguen aquí.</p> : null}

      {abierta ? (
        <div className="mb-4 grid gap-3">
          <Button icon={FileSpreadsheet} busy={leyendo} onClick={() => fileRef.current?.click()}>
            Subir el Excel
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="envio-excel"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void onFile(f);
            }}
          />
          {pendiente ? (
            <div role="alertdialog" aria-label="Cambiar la lista por el Excel" className="grid gap-2 rounded-2xl border border-line bg-surface-2 p-3">
              <p className="text-ink">
                El Excel trae {totalesFabrica(pendiente.filas).bultos} bultos. ¿Cambio lo que ya escribiste por lo del Excel?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="primary" onClick={() => usarExcel(pendiente)}>
                  Usar el Excel
                </Button>
                <Button variant="ghost" onClick={() => setPendiente(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : null}
          <TextInput label="Salió de la fábrica el" type="date" value={fecha} onChange={(e) => (setFecha(e.target.value), setCambios(true))} />
        </div>
      ) : fecha ? (
        <p className="mb-4 text-muted">Salió de la fábrica el {fmtDate(fecha)}.</p>
      ) : null}

      <datalist id="capas-envio">
        {CAPAS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="clientes-envio">
        {clientes.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <ol className="grid gap-3" aria-label="Bultos">
        {bultos.map((b, bi) => (
          <li key={b.key} className="glass grid gap-3 p-3" aria-label={`Bulto ${b.numero || 'sin número'}`}>
            <div className="flex items-end gap-2">
              <label className="grid w-28 gap-1">
                <span className="field-label">Bulto</span>
                <input
                  className="input tabular"
                  inputMode="numeric"
                  value={b.numero}
                  readOnly={!abierta}
                  aria-label={`Número del bulto ${bi + 1}`}
                  onChange={(e) => cambiar((bs) => bs.map((x) => (x.key === b.key ? { ...x, numero: e.target.value } : x)))}
                />
              </label>
              <span className="pb-3 text-sm text-muted">
                {b.filas.reduce((s, f) => s + (f.mazos === '' ? 0 : f.mazos), 0)} mazos
              </span>
              {abierta && bultos.length > 1 ? (
                <Button variant="ghost" icon={Trash2} className="ml-auto" aria-label={`Quitar el bulto ${b.numero}`} onClick={() => cambiar((bs) => bs.filter((x) => x.key !== b.key))}>
                  Quitar
                </Button>
              ) : null}
            </div>
            <ul className="grid gap-3">
              {b.filas.map((f, fi) => {
                const quien = `bulto ${b.numero || bi + 1}, fila ${fi + 1}`;
                return (
                  <li key={f.key} className="grid grid-cols-2 gap-2 rounded-xl border border-line p-2 sm:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_minmax(0,1.4fr)_auto]">
                    <Celda label="Nombre" className="col-span-2 sm:col-span-1">
                      <input className="input" value={f.nombre} readOnly={!abierta} maxLength={80} aria-label={`Nombre (${quien})`} placeholder="ej. Toro" onChange={(e) => cambiarFila(b.key, f.key, { nombre: e.target.value })} />
                    </Celda>
                    <Celda label="Medida">
                      <input className="input" value={f.medida} readOnly={!abierta} maxLength={30} aria-label={`Medida (${quien})`} placeholder="ej. 6*52" onChange={(e) => cambiarFila(b.key, f.key, { medida: e.target.value })} />
                    </Celda>
                    <Celda label="Capa">
                      <input className="input" value={f.capa} readOnly={!abierta} maxLength={30} list="capas-envio" aria-label={`Capa (${quien})`} placeholder="ej. Habano" onChange={(e) => cambiarFila(b.key, f.key, { capa: e.target.value })} />
                    </Celda>
                    <Celda label="Mazos">
                      <input
                        className="input tabular"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        value={f.mazos}
                        readOnly={!abierta}
                        aria-label={`Mazos (${quien})`}
                        onChange={(e) => cambiarFila(b.key, f.key, { mazos: e.target.value === '' ? '' : Number(e.target.value) })}
                      />
                    </Celda>
                    <Celda label="Tabacos">
                      <input
                        className="input tabular"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        value={f.tabacos}
                        readOnly={!abierta}
                        aria-label={`Tabacos en total (${quien})`}
                        onChange={(e) => cambiarFila(b.key, f.key, { tabacos: e.target.value === '' ? '' : Number(e.target.value) })}
                      />
                    </Celda>
                    <Celda label="Para" className="col-span-2 sm:col-span-1">
                      <input className="input" value={f.para} readOnly={!abierta} maxLength={80} list="clientes-envio" aria-label={`Para quién (${quien})`} placeholder="ej. Cliente" onChange={(e) => cambiarFila(b.key, f.key, { para: e.target.value })} />
                    </Celda>
                    {abierta && b.filas.length > 1 ? (
                      <button
                        type="button"
                        className="btn btn-ghost col-span-2 self-end sm:col-span-1"
                        aria-label={`Quitar la fila (${quien})`}
                        onClick={() => cambiar((bs) => bs.map((x) => (x.key === b.key ? { ...x, filas: x.filas.filter((y) => y.key !== f.key) } : x)))}
                      >
                        <Trash2 aria-hidden />
                      </button>
                    ) : (
                      <span className="hidden w-11 sm:block" aria-hidden />
                    )}
                  </li>
                );
              })}
            </ul>
            {abierta ? (
              <Button
                variant="ghost"
                icon={Plus}
                onClick={() => cambiar((bs) => bs.map((x) => (x.key === b.key ? { ...x, filas: [...x.filas, filaVacia(x.filas.at(-1)?.para ?? '')] } : x)))}
              >
                Otro tabaco en el bulto {b.numero}
              </Button>
            ) : null}
          </li>
        ))}
      </ol>

      {abierta ? (
        <Button className="mt-3 w-full" icon={Plus} onClick={() => cambiar((bs) => [...bs, { key: nueva(), numero: siguiente(bs), filas: [filaVacia(bs.at(-1)?.filas.at(-1)?.para ?? '')] }])}>
          Agregar el bulto {siguiente(bultos)}
        </Button>
      ) : null}

      <section aria-label="Totales" className="glass mt-4 grid gap-1 p-4">
        <p className="font-semibold text-ink">
          {t.bultos === 1 ? '1 bulto' : `${t.bultos} bultos`} · {num(t.mazos)} mazos{t.tabacos ? ` · ${num(t.tabacos)} tabacos` : ''}
        </p>
        {t.porCliente.length > 1 ? (
          <ul className="text-sm text-muted">
            {t.porCliente.map((c) => (
              <li key={c.para}>
                {c.para}: {c.bultos === 1 ? '1 bulto' : `${c.bultos} bultos`} · {num(c.mazos)} mazos{c.tabacos ? ` · ${num(c.tabacos)} tabacos` : ''}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-sm text-muted">
          {estado.lista ? (
            <>
              <CheckCircle2 className="mr-1 inline h-4 w-4 text-ok" aria-hidden />
              Lista para Miami desde el {fmtDateTime(estado.lista)}.
            </>
          ) : estado.guardada ? (
            `Guardada el ${fmtDateTime(estado.guardada)} (todavía sin avisar a Miami).`
          ) : (
            'Todavía sin guardar.'
          )}
          {cambios && abierta ? ' Tienes cambios sin guardar.' : ''}
        </p>
      </section>

      {abierta ? (
        <div className="mt-4 grid gap-3">
          <TextArea label="Nota para Miami (opcional)" value={nota} maxLength={500} rows={2} onChange={(e) => (setNota(e.target.value), setCambios(true))} />
          {error ? (
            <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 font-semibold text-danger">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button icon={Save} busy={busy === 'guardar'} disabled={busy !== null} onClick={() => void guardar(false)}>
              Guardar
            </Button>
            <Button variant="primary" icon={Send} busy={busy === 'lista'} disabled={busy !== null || filas.length === 0} onClick={() => void guardar(true)}>
              Listo: avisar a Miami
            </Button>
          </div>
        </div>
      ) : nota ? (
        <p className="mt-4 text-muted">Nota: {nota}</p>
      ) : null}
    </Marco>
  );
}

function Celda({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`grid min-w-0 gap-1 ${className}`}>
      <span className="field-label text-xs" aria-hidden>
        {label}
      </span>
      {children}
    </div>
  );
}

function Marco({ children }: { children: ReactNode }) {
  return <main className="mx-auto min-h-dvh w-full max-w-5xl p-4 lg:p-6">{children}</main>;
}

function Aviso({ titulo, icon, children }: { titulo: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid min-h-dvh max-w-md place-items-center p-4">
      <div className="glass w-full p-6 text-center">
        <div className="mb-4 flex justify-center">
          <LineMark line="tabaco" />
        </div>
        {icon}
        <h1 className="mt-2 font-display text-2xl font-semibold">{titulo}</h1>
        {children}
      </div>
    </div>
  );
}
