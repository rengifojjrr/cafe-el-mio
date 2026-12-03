// «Web» (Administración): los pedidos de la tienda en línea y las solicitudes del sitio (mayoristas,
// consulta de producto y contacto). Los escribe el servidor y bajan con la sincronización; aquí se
// filtran por tipo y estado y se atienden: cambiar el estado (el cliente lo ve en la web con las
// mismas palabras), la nota interna y el historial. Dirección los mira en solo lectura.
import { Building2, Globe, Mail, MapPin, PackageSearch, Phone, Search, ShieldAlert, ShieldCheck, ShoppingCart, type LucideIcon } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAsync, useBackState } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import type { WebRequest, WebRequestKind, WebRequestStatus } from '../../data/types';
import {
  type FiltroWeb,
  KIND_LABEL,
  KIND_SHORT,
  WEB_KINDS,
  WEB_STATUSES,
  campoLabel,
  campoValor,
  contarWeb,
  filtrarWeb,
  mailtoHref,
  nextStatus,
  quien,
  statusAction,
  statusFilterLabel,
  statusLabel,
  statusOptions,
  telHref,
} from '../../domain/web';
import { fmtMoney, fmtNumber } from '../../lib/money';
import { fmtDateTime } from '../../lib/time';
import { type WebRequestView, cambiarEstado, guardarNota, listarWeb, marcarAvisosLeidos, verSolicitud } from '../../services/web';
import { Button, Card, EmptyState, ErrorBox, Loading, PageHeader, Pill, Section, Sheet, Tabs, TextArea, TextInput } from '../../ui/kit';
import { useAction } from '../../ui/toast';
import { RoleGate } from '../common';

const SOLO_ADMIN = 'Los pedidos y las solicitudes que llegan del sitio web los ve Administración.';

const KIND_ICON: Record<WebRequestKind, LucideIcon> = {
  pedido: ShoppingCart,
  mayorista: Building2,
  producto: PackageSearch,
  contacto: Mail,
};

const STATUS_TONE: Record<WebRequestStatus, 'accent' | 'info' | 'ok' | undefined> = {
  nuevo: 'accent',
  en_curso: 'info',
  resuelto: 'ok',
  descartado: undefined,
};

function WebStatusPill({ kind, status }: { kind: WebRequestKind; status: WebRequestStatus }) {
  return (
    <Pill tone={STATUS_TONE[status]} dot>
      {statusLabel(kind, status)}
    </Pill>
  );
}

// ---------------------------------------------------------------------------
// La lista
// ---------------------------------------------------------------------------

export function WebPage() {
  return (
    <RoleGate roles={['admin']} message={SOLO_ADMIN}>
      <WebList />
    </RoleGate>
  );
}

const POR_PAGINA = 30;

function WebList() {
  const { ctx, actor } = useLine();
  const data = useAsync(() => listarWeb(ctx), [ctx]);
  const [f, setF] = useBackState<FiltroWeb>(`web:${actor.accountId}`, {});
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const todo = data.data;
  const lista = useMemo(() => filtrarWeb(todo ?? [], f), [todo, f]);
  // Los números de cada filtro cuentan con los otros filtros puestos.
  const porTipo = useMemo(() => contarWeb(filtrarWeb(todo ?? [], { ...f, kind: '' })).kind, [todo, f]);
  const porEstado = useMemo(() => contarWeb(filtrarWeb(todo ?? [], { ...f, status: '' })).status, [todo, f]);
  const nuevos = useMemo(() => (todo ?? []).filter((w) => w.status === 'nuevo').length, [todo]);

  if (data.error) return <ErrorBox error={data.error} />;
  if (data.loading && !todo) return <Loading rows={4} />;
  const cambiar = (patch: Partial<FiltroWeb>) => {
    setF((prev) => ({ ...prev, ...patch }));
    setMostrar(POR_PAGINA);
  };
  const kind = f.kind ?? '';
  const conFiltros = Boolean(f.kind || f.status || f.q?.trim());

  return (
    <>
      <PageHeader
        title="Web"
        subtitle="Pedidos de la tienda en línea y solicitudes del sitio: mayoristas, consultas de producto y contacto. Toca uno para atenderlo."
        actions={
          nuevos ? (
            <span data-testid="web-nuevos">
              <Pill tone="accent" dot>
                {nuevos === 1 ? '1 nuevo' : `${fmtNumber(nuevos)} nuevos`}
              </Pill>
            </span>
          ) : null
        }
      />

      <Card className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-3 p-4" aria-label="Filtros de la web">
        <div className="sm:max-w-md">
          <TextInput label="Buscar" type="search" value={f.q ?? ''} onChange={(e) => cambiar({ q: e.target.value })} placeholder="Referencia, nombre, empresa, correo o teléfono" />
        </div>
        <div className="scroll-x -mx-1 flex gap-2 px-1" role="group" aria-label="Tipo">
          <button type="button" className="chip" aria-pressed={!kind} onClick={() => cambiar({ kind: '' })}>
            Todo
          </button>
          {WEB_KINDS.map((k) => {
            const Icon = KIND_ICON[k];
            return (
              <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => cambiar({ kind: kind === k ? '' : k })}>
                <Icon className="h-4 w-4" aria-hidden />
                {KIND_SHORT[k]}
                <span className="chip-count tabular">{porTipo[k]}</span>
              </button>
            );
          })}
        </div>
        <Tabs<WebRequestStatus | ''>
          label="Estado"
          value={f.status ?? ''}
          onChange={(status) => cambiar({ status })}
          options={[{ value: '', label: 'Todos' }, ...WEB_STATUSES.map((s) => ({ value: s, label: statusFilterLabel(s, kind), count: porEstado[s] }))]}
        />
      </Card>

      <Section title={`${conFiltros ? 'Con estos filtros' : 'Todo'} (${fmtNumber(lista.length)})`}>
        {lista.length === 0 ? (
          todo?.length ? (
            <EmptyState icon={Search} title="Nada con estos filtros">
              Prueba con otro tipo u otro estado, o borra la búsqueda.
            </EmptyState>
          ) : (
            <EmptyState icon={Globe} title="Todavía no llegó nada de la web">
              Cuando alguien haga un pedido en la tienda en línea o mande un formulario del sitio, aparece aquí y te llega un aviso.
            </EmptyState>
          )
        ) : (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2" aria-label="Pedidos y solicitudes de la web">
            {lista.slice(0, mostrar).map((w) => (
              <li key={w.id} className="min-w-0">
                <WebRow w={w} />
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
    </>
  );
}

/** Una fila: tipo, referencia, quién (empresa o nombre), total si es pedido, fecha y estado. */
function WebRow({ w }: { w: WebRequest }) {
  const { p } = useLine();
  const Icon = KIND_ICON[w.kind];
  const nombre = quien(w);
  return (
    <Link
      to={p(`web/${w.id}`)}
      className={`glass flex h-full min-w-0 items-start gap-3 p-4 transition-colors hover:border-line-strong ${w.status === 'descartado' ? 'opacity-75' : ''}`}
      data-web={w.ref}
      aria-label={`${KIND_LABEL[w.kind]} ${w.ref} de ${nombre}: ${statusLabel(w.kind, w.status)}`}
    >
      <span className={`grid h-10 w-10 flex-none place-items-center rounded-xl ${w.status === 'nuevo' ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-muted'}`}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="min-w-0 font-bold text-ink wrap-anywhere">{nombre}</span>
          {w.kind === 'pedido' && w.total !== undefined ? <span className="tabular flex-none font-bold text-ink">{fmtMoney(w.total)}</span> : null}
        </span>
        <span className="text-sm text-muted wrap-anywhere">
          {KIND_LABEL[w.kind]} · <span className="tabular">{w.ref}</span>
          {w.kind === 'pedido' && w.units ? ` · ${fmtNumber(w.units)} u.` : ''}
        </span>
        {w.kind !== 'pedido' && w.message.trim() ? <span className="line-clamp-2 text-sm text-ink wrap-anywhere">{w.message}</span> : null}
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <WebStatusPill kind={w.kind} status={w.status} />
          <span className="text-muted">{w.createdAt ? fmtDateTime(w.createdAt) : 'Sin fecha'}</span>
        </span>
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// El detalle
// ---------------------------------------------------------------------------

export function WebDetailPage() {
  return (
    <RoleGate roles={['admin']} message={SOLO_ADMIN}>
      <WebDetail />
    </RoleGate>
  );
}

function WebDetail() {
  const { id = '' } = useParams();
  const { ctx, p } = useLine();
  const data = useAsync(() => verSolicitud(ctx, id), [ctx, id]);
  // Al abrirlo, sus avisos de la campana quedan leídos (una vez; con «ver como…» no cambia nada).
  useEffect(() => {
    void marcarAvisosLeidos(ctx, id).catch(() => undefined);
  }, [ctx, id]);
  if (data.error) {
    return (
      <>
        <PageHeader back={{ to: p('web'), label: 'Web' }} title="Web" />
        <ErrorBox error={data.error} />
      </>
    );
  }
  if (!data.data) return <Loading rows={4} />;
  // La clave: después de guardar, la nota toma lo guardado.
  return <WebDetailView key={`${data.data.id}|${data.data.note ?? ''}`} w={data.data} />;
}

const TITULO: Record<WebRequestKind, string> = { pedido: 'Pedido', mayorista: 'Mayorista', producto: 'Consulta', contacto: 'Contacto' };

function WebDetailView({ w }: { w: WebRequestView }) {
  const { p } = useLine();
  const Icon = KIND_ICON[w.kind];
  const campos = Object.entries(w.fields);
  return (
    <>
      <PageHeader
        back={{ to: p('web'), label: 'Web' }}
        title={`${TITULO[w.kind]} ${w.ref}`}
        subtitle={
          <>
            <span className="wrap-anywhere">{w.quien}</span> · {KIND_LABEL[w.kind].toLowerCase()} · llegó el {w.createdAt ? fmtDateTime(w.createdAt) : '—'}
          </>
        }
        actions={<WebStatusPill kind={w.kind} status={w.status} />}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 content-start gap-4">
          <Contacto w={w} />
          {w.kind === 'pedido' ? <PedidoWeb w={w} /> : null}
          {w.message.trim() || w.sku || campos.length ? (
            <Card className="grid min-w-0 gap-3 p-4" aria-label={w.kind === 'pedido' ? 'Notas del cliente' : 'Lo que pide'}>
              <h2 className="flex items-center gap-2 font-bold text-ink">
                <Icon className="h-5 w-5 text-accent" aria-hidden />
                {w.kind === 'pedido' ? 'Notas del cliente' : 'Lo que pide'}
              </h2>
              {w.sku ? (
                <p className="text-sm">
                  <span className="text-muted">Producto: </span>
                  {w.productos[w.sku] ? (
                    <Link to={p(`catalogo/${w.productos[w.sku]!.id}`)} className="font-semibold text-accent underline wrap-anywhere">
                      {w.productos[w.sku]!.name} ({w.sku})
                    </Link>
                  ) : (
                    <span className="tabular font-semibold">{w.sku}</span>
                  )}
                </p>
              ) : null}
              {w.message.trim() ? <p className="whitespace-pre-line text-ink wrap-anywhere" data-testid="web-mensaje">{w.message}</p> : w.kind !== 'pedido' ? <p className="text-sm text-muted">Sin mensaje.</p> : null}
              {campos.length ? (
                <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-line pt-3 sm:grid-cols-2">
                  {campos.map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-sm text-muted">{campoLabel(k)}</dt>
                      <dd className="mt-0.5 font-medium text-ink wrap-anywhere">{campoValor(k, v)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </Card>
          ) : null}
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <Estado w={w} />
          <NotaInterna w={w} />
          <Historial w={w} />
        </div>
      </div>
    </>
  );
}

function Contacto({ w }: { w: WebRequestView }) {
  const mail = mailtoHref(w.email);
  const tel = telHref(w.phone);
  const filas: [string, ReactNode][] = [
    ...(w.name.trim() ? [['Nombre', w.name] as [string, ReactNode]] : []),
    ...(w.company.trim() ? [['Empresa', w.company] as [string, ReactNode]] : []),
    [
      'Correo',
      mail ? (
        <a href={mail} className="text-accent underline wrap-anywhere">
          {w.email}
        </a>
      ) : (
        w.email || '—'
      ),
    ],
    [
      'Teléfono',
      tel ? (
        <a href={tel} className="tabular text-accent underline">
          {w.phone}
        </a>
      ) : (
        w.phone || '—'
      ),
    ],
    ['Idioma de la web', w.lang === 'en' ? 'Inglés' : 'Español'],
  ];
  return (
    <Card className="grid min-w-0 gap-3 p-4" aria-label="Contacto">
      <h2 className="font-bold text-ink">Contacto</h2>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {filas.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="mt-0.5 font-medium text-ink wrap-anywhere">{v}</dd>
          </div>
        ))}
      </dl>
      {mail || tel ? (
        <div className="flex flex-wrap gap-2">
          {mail ? (
            <a href={mail} className="btn btn-secondary">
              <Mail aria-hidden /> Escribir
            </a>
          ) : null}
          {tel ? (
            <a href={tel} className="btn btn-secondary">
              <Phone aria-hidden /> Llamar
            </a>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function PedidoWeb({ w }: { w: WebRequestView }) {
  const { p } = useLine();
  const lines = w.lines ?? [];
  const units = w.units ?? lines.reduce((a, l) => a + l.qty, 0);
  const total = w.total ?? Math.round(lines.reduce((a, l) => a + l.lineTotal, 0) * 100) / 100;
  const s = w.shipping;
  const ciudad = s ? [s.city, [s.state, s.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
  return (
    <Card className="grid min-w-0 gap-3 p-4" aria-label="Pedido">
      <h2 className="flex items-center gap-2 font-bold text-ink">
        <ShoppingCart className="h-5 w-5 text-accent" aria-hidden /> Pedido
      </h2>
      {lines.length ? (
        <ul className="grid gap-2" aria-label="Productos del pedido">
          {lines.map((l, i) => {
            const prod = w.productos[l.sku];
            return (
              <li key={`${l.sku}-${i}`} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-line pb-2 last:border-b-0">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink wrap-anywhere">
                    {prod ? (
                      <Link to={p(`catalogo/${prod.id}`)} className="underline">
                        {l.name || prod.name}
                      </Link>
                    ) : (
                      l.name || l.sku
                    )}
                  </span>
                  <span className="block text-sm text-muted wrap-anywhere">
                    {[l.presentation, l.sku].filter(Boolean).join(' · ')}
                  </span>
                  <span className="block text-sm text-muted tabular">
                    {fmtNumber(l.qty)} × {fmtMoney(l.unitPrice)}
                  </span>
                </span>
                <span className="tabular flex-none font-semibold text-ink">{fmtMoney(l.lineTotal)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">El pedido llegó sin productos.</p>
      )}
      <p className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
        <span className="text-muted">
          Total · {fmtNumber(units)} {units === 1 ? 'unidad' : 'unidades'}
        </span>
        <span className="tabular text-xl font-bold text-ink" data-testid="web-total">
          {fmtMoney(total)}
        </span>
      </p>
      <div className="grid gap-1 rounded-2xl border border-line bg-surface-2 p-3 text-sm">
        <p className="flex items-center gap-2 font-semibold text-ink">
          <MapPin className="h-4 w-4 text-accent" aria-hidden /> Entrega
        </p>
        {s && (s.line1 || s.city) ? (
          <address className="not-italic text-ink wrap-anywhere">
            {s.line1}
            {s.line2 ? (
              <>
                <br />
                {s.line2}
              </>
            ) : null}
            {ciudad ? (
              <>
                <br />
                {ciudad}
              </>
            ) : null}
          </address>
        ) : (
          <p className="text-muted">Sin dirección de entrega.</p>
        )}
      </div>
      {w.ageChecked ? (
        <p className="flex items-start gap-2 text-sm text-ok">
          <ShieldCheck className="h-5 w-5 flex-none" aria-hidden />
          <span>
            <span className="font-semibold">21+ comprobado</span>: declaró tener 21 años o más y su fecha de nacimiento lo confirma. Igual se pide la identificación al entregar.
          </span>
        </p>
      ) : (
        <p className="flex items-start gap-2 text-sm text-warn">
          <ShieldAlert className="h-5 w-5 flex-none" aria-hidden />
          <span>
            <span className="font-semibold">21+ sin comprobar</span>: pide la identificación antes de entregar.
          </span>
        </p>
      )}
    </Card>
  );
}

function Estado({ w }: { w: WebRequestView }) {
  const { ctx, actor } = useLine();
  const { run, busy } = useAction();
  const [confirmar, setConfirmar] = useState(false);
  const siguiente = nextStatus(w.status);
  const pasar = (to: WebRequestStatus) => void run(() => cambiarEstado(ctx, w.id, to), `${w.ref}: ${statusLabel(w.kind, to)}.`);
  return (
    <Card className="grid min-w-0 gap-3 p-4" aria-label="Estado">
      <h2 className="font-bold text-ink">Estado</h2>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <WebStatusPill kind={w.kind} status={w.status} />
        <span>{w.kind === 'pedido' ? 'Así lo ve el cliente en la página de su pedido.' : 'Solo lo ve el equipo: el sitio no le muestra el estado al cliente.'}</span>
      </p>
      {actor.readOnly ? (
        <p className="text-sm text-muted">Solo mirar: aquí no se cambia nada.</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2" role="group" aria-label="Cambiar el estado">
          {statusOptions(w.status).map((to) => (
            <Button
              key={to}
              variant={to === siguiente ? 'primary' : to === 'descartado' ? 'danger' : to === 'nuevo' ? 'ghost' : 'secondary'}
              busy={busy}
              onClick={() => (to === 'descartado' ? setConfirmar(true) : pasar(to))}
              className="w-full justify-center"
            >
              {statusAction(w.kind, to)}
            </Button>
          ))}
        </div>
      )}
      <Sheet open={confirmar} onClose={() => setConfirmar(false)} title={w.kind === 'pedido' ? `¿Cancelar el pedido ${w.ref}?` : `¿Descartar ${w.ref}?`}>
        <div className="grid gap-4">
          <p className="text-muted">
            {w.kind === 'pedido' ? `El cliente lo verá como «${statusLabel(w.kind, 'descartado')}» en la página de su pedido. ` : ''}Queda en el historial con tu nombre y se puede volver atrás.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              busy={busy}
              onClick={() => {
                setConfirmar(false);
                pasar('descartado');
              }}
            >
              {statusAction(w.kind, 'descartado')}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmar(false)}>
              No, dejarlo como está
            </Button>
          </div>
        </div>
      </Sheet>
    </Card>
  );
}

function NotaInterna({ w }: { w: WebRequestView }) {
  const { ctx, actor } = useLine();
  const { run, busy } = useAction();
  const [nota, setNota] = useState(w.note ?? '');
  const cambio = nota.trim() !== (w.note ?? '');
  if (actor.readOnly) {
    return (
      <Card className="grid min-w-0 gap-2 p-4" aria-label="Nota interna">
        <h2 className="font-bold text-ink">Nota interna</h2>
        <p className={`whitespace-pre-line wrap-anywhere ${w.note ? 'text-ink' : 'text-sm text-muted'}`}>{w.note || 'Sin nota.'}</p>
      </Card>
    );
  }
  return (
    <Card className="min-w-0 p-4" aria-label="Nota interna">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => guardarNota(ctx, w.id, nota), nota.trim() ? 'Nota guardada.' : 'Nota borrada.');
        }}
      >
        <TextArea label="Nota interna" hint="Solo la ve el equipo, nunca el cliente." value={nota} onChange={(e) => setNota(e.target.value)} rows={3} maxLength={2000} placeholder="Por ejemplo: lo llamé, entrega el martes" />
        <Button type="submit" variant="primary" busy={busy} disabled={!cambio} className="justify-self-start">
          Guardar nota
        </Button>
      </form>
    </Card>
  );
}

function Historial({ w }: { w: WebRequestView }) {
  return (
    <Card className="grid min-w-0 gap-3 p-4" aria-label="Historial">
      <h2 className="font-bold text-ink">Historial</h2>
      {w.historyView.length ? (
        <ol className="grid gap-2">
          {w.historyView.map((h, i) => (
            <li key={`${h.at}-${i}`} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
              <WebStatusPill kind={w.kind} status={h.status} />
              <span className="min-w-0 text-muted wrap-anywhere">
                {fmtDateTime(h.at)} · {h.byName}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">Sin cambios anotados.</p>
      )}
    </Card>
  );
}
