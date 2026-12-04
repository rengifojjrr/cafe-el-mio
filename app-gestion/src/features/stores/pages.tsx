// Locales: la lista, «Registrar tienda» (OpenStreetMap o tocar el mapa) y la ficha del local
// con sus estados, contrato, consignación, entregas, visitas y cuentas.
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardPen,
  FileSignature,
  Footprints,
  MapPin,
  MessageCircle,
  Navigation,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  Search,
  Store as StoreIcon,
  Truck,
  XCircle,
  Zap,
} from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Store, StoreStatus } from '../../data/types';
import { permitState, supplyCheck } from '../../domain/compliance';
import { creditText } from '../../domain/invoices';
import { searchAddress, type GeoResult } from '../../lib/geocode';
import { fmtMoney } from '../../lib/money';
import { addDaysToDate, fmtAgo, fmtDate, fmtDateTime, toIsoDate } from '../../lib/time';
import { useAsync, useBackState } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import { contractsForStore, issueContract } from '../../services/contracts';
import { listMarkets } from '../../services/markets';
import { listDeliveries, listReorders, storeVisits } from '../../services/consignment';
import { openThread } from '../../services/messages';
import { listInvoices, type InvoiceView } from '../../services/invoices';
import { listSettlements } from '../../services/money';
import { priceListOptions } from '../../services/prices';
import {
  STORE_STATUS_LABEL,
  faltaParaFormalizar,
  getStorePhoto,
  listSellers,
  listStores,
  listZones,
  loadStoreForActor,
  lugaresConocidos,
  registerStore,
  setFacadePhoto,
  setStoreStatus,
  storeConsignment,
  storeDebt,
  transitionsFor,
  updateStore,
  type StoreView,
} from '../../services/stores';
import type { NewPhoto } from '../../lib/image';
import { directionsUrl, MapView } from '../../ui/map';
import {
  Button,
  Card,
  EmptyState,
  ErrorBox,
  KeyValue,
  LinkButton,
  Loading,
  NumberInput,
  PageHeader,
  Pill,
  Section,
  SelectInput,
  Sheet,
  Tabs,
  TextArea,
  TextInput,
} from '../../ui/kit';
import { HoursPicker } from '../../ui/hours';
import { PROSPECT_RESULT_LABEL } from '../../domain/recorridos';
import { RESULT_TONE, VisitaProspectoSheet } from './visita-prospecto';
import { PhotoPicker, useStoredPhoto } from '../../ui/media';
import { errorText, useAction, useToast } from '../../ui/toast';
import { PermitPill, StoreStatusPill } from '../common';
import { DeliveryCard, RequestDeliverySheet, ReportSalesSheet, ReturnSheet } from '../consignment/components';
import { PERMIT_ISSUERS, emisorPorEstado } from '../../domain/fiscal';
import { haversineKm } from '../../domain/routes';
import { ESTADO_POR_DEFECTO, ciudadesDelEstado, enLugar, estadoDelLocal, estadoPorCodigo, etiquetaEstado, lugarCorto, lugaresDeLocales } from '../../domain/lugares';
import { CiudadInput, EstadoPicker, ZipInput } from './lugar-inputs';
import { pointInMarket } from '../../domain/markets';
import { direccionDelLocal, lugarDelLocal } from '../../domain/lugares';
import { FiscalFormCard, ResaleCertPill, StoreFiscalSection, type FiscalFormValue } from '../red/fiscal';
import { InviteButton } from '../red/invite';
import { PreciosDelLocalCard } from './precios-local';
import { InvoiceItem, InvoiceSheet } from '../sales/invoices';

type Filter = 'todos' | 'activos' | 'proceso' | 'pausados';

// ---------- Lista ----------

export function StoresPage() {
  const { ctx, actor, p, config } = useLine();
  const { data, error, loading } = useAsync(() => listStores(ctx), [ctx]);
  // Se recuerdan al ir a un local y volver (en esta pestaña del navegador).
  const [filter, setFilter] = useBackState<Filter>(`locales-filtro:${ctx.actor.accountId}:${ctx.line}`, 'todos');
  const [q, setQ] = useBackState(`locales-q:${ctx.actor.accountId}:${ctx.line}`, '');
  const [seller, setSeller] = useBackState(`locales-vendedor:${ctx.actor.accountId}:${ctx.line}`, '');
  // Ronda 9 · Por estado y ciudad (las nuevas también).
  const [estadoF, setEstadoF] = useBackState(`locales-estado:${ctx.actor.accountId}:${ctx.line}`, '');
  const [ciudadF, setCiudadF] = useBackState(`locales-ciudad:${ctx.actor.accountId}:${ctx.line}`, '');
  const sellers = useMemo(() => [...new Set((data ?? []).map((s) => s.sellerName))].sort(), [data]);
  const lugares = useMemo(() => lugaresDeLocales((data ?? []).map((v) => v.store)), [data]);
  const ciudadesF = lugares.ciudades.filter((c) => !estadoF || c.estado === estadoF);
  const list = (data ?? []).filter((v) => {
    const st = v.store.status;
    if (filter === 'activos' && st !== 'activo') return false;
    if (filter === 'proceso' && !['prospecto', 'contrato_enviado', 'firmado'].includes(st)) return false;
    if (filter === 'pausados' && st !== 'pausado' && st !== 'cerrado') return false;
    if (seller && v.sellerName !== seller) return false;
    if (!enLugar(v.store, { estado: estadoF, ciudad: ciudadF })) return false;
    const term = q.trim().toLowerCase();
    return !term || `${v.store.name} ${v.store.city} ${lugarDelLocal(v.store)} ${v.store.type} ${v.store.managerName}`.toLowerCase().includes(term);
  });
  const count = (f: (s: StoreStatus) => boolean) => (data ?? []).filter((v) => f(v.store.status)).length;
  const canRegister = (actor.role === 'seller' || actor.role === 'admin') && !actor.readOnly;
  return (
    <>
      <PageHeader
        title={actor.role === 'seller' ? 'Mis locales' : 'Locales'}
        subtitle={actor.role === 'seller' ? 'Tus tiendas: inscríbelas, firma el contrato y colócales producto.' : `Las tiendas de ${config.name}, su estado, su consignación y lo que deben.`}
        actions={
          canRegister ? (
            <>
              <LinkButton to={p('recorridos')} big icon={Footprints}>
                Recorridos
              </LinkButton>
              <LinkButton to={p('locales/nuevo')} variant="primary" big icon={Plus}>
                Registrar tienda
              </LinkButton>
            </>
          ) : null
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tabs<Filter>
          label="Filtrar locales por estado"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'todos', label: 'Todos', count: data?.length },
            { value: 'activos', label: 'Activos', count: count((s) => s === 'activo') },
            { value: 'proceso', label: 'Por firmar o aprobar', count: count((s) => ['prospecto', 'contrato_enviado', 'firmado'].includes(s)) },
            { value: 'pausados', label: 'Pausados o cerrados', count: count((s) => s === 'pausado' || s === 'cerrado') },
          ]}
        />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">Buscar local</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-faint" aria-hidden />
          <input className="input pl-10" placeholder="Buscar por nombre, ciudad o encargado" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {lugares.estados.length ? (
          <>
            <select
              className="input min-w-0 flex-1 basis-40 sm:w-auto sm:flex-none"
              value={estadoF}
              onChange={(e) => {
                setEstadoF(e.target.value);
                if (e.target.value && !ciudadF.startsWith(`${e.target.value}|`)) setCiudadF('');
              }}
              aria-label="Filtrar por estado"
            >
              <option value="">Estado: todos</option>
              {lugares.estados.map((st) => (
                <option key={st} value={st}>
                  {etiquetaEstado(st)}
                </option>
              ))}
            </select>
            <select className="input min-w-0 flex-1 basis-40 sm:w-auto sm:flex-none" value={ciudadF} onChange={(e) => setCiudadF(e.target.value)} aria-label="Filtrar por ciudad">
              <option value="">Ciudad: todas</option>
              {ciudadesF.map((c) => (
                <option key={c.clave} value={c.clave}>
                  {c.estado === ESTADO_POR_DEFECTO ? c.ciudad : `${c.ciudad}, ${c.estado}`}
                </option>
              ))}
            </select>
          </>
        ) : null}
        {actor.role === 'admin' ? (
          <select className="input w-auto min-w-48" value={seller} onChange={(e) => setSeller(e.target.value)} aria-label="Filtrar por vendedor">
            <option value="">Todos los vendedores</option>
            {sellers.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : null}
      </div>
      {loading && !data ? <Loading rows={5} /> : null}
      {error ? <ErrorBox error={error} /> : null}
      {data && data.length === 0 ? (
        <EmptyState icon={StoreIcon} title="Aún no tienes tiendas" action={canRegister ? <LinkButton to={p('locales/nuevo')} variant="primary" icon={Plus}>Registrar tienda</LinkButton> : undefined}>
          Toca «Registrar tienda» para inscribir la primera.
        </EmptyState>
      ) : null}
      {data && data.length > 0 && list.length === 0 ? <p className="text-muted">Ningún local coincide con el filtro.</p> : null}
      <ul className="grid gap-2">
        {list.map((v) => (
          <li key={v.store.id}>
            <StoreRow v={v} />
          </li>
        ))}
      </ul>
    </>
  );
}

function StoreRow({ v }: { v: StoreView }) {
  const { p, actor, ctx } = useLine();
  const s = v.store;
  return (
    <Link
      to={p(`locales/${s.id}`)}
      className="glass grid gap-2 p-4 transition-colors hover:border-line-strong md:grid-cols-[minmax(0,1fr)_230px_250px_140px] md:items-center md:gap-4"
    >
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-bold text-ink">
          {s.name}
          {v.pendingOrders ? <Pill tone="accent">{v.pendingOrders} pedido{v.pendingOrders > 1 ? 's' : ''}</Pill> : null}
        </p>
        <p className="truncate text-sm text-muted" data-lugar={lugarCorto(s)}>
          {[s.type, lugarCorto(s), s.zoneId && v.zoneName !== lugarCorto(s) ? v.zoneName : null].filter(Boolean).join(' · ')}
          {actor.role === 'admin' ? ` · ${v.sellerName}` : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 md:justify-center">
        <StoreStatusPill status={s.status} />
        {!s.zoneId ? <Pill tone="warn">Sin zona asignada</Pill> : null}
        <PermitPill state={v.permit && v.permit !== 'vigente' ? v.permit : null} />
      </div>
      <div className="grid gap-0.5 text-sm md:text-right">
        {s.saleMode === 'firme' ? (
          <p>
            <span className="font-semibold text-accent">{creditText(s)}</span>
          </p>
        ) : (
          <p>
            <span className="text-muted">En consignación </span>
            <span className="font-semibold tabular">
              {v.consignmentUnits} u. · {fmtMoney(v.consignmentValue)}
            </span>
          </p>
        )}
        <p>
          <span className="text-muted">Debe </span>
          <span className={`font-semibold tabular ${v.overdue ? 'text-danger' : v.owedTotal > 0 ? 'text-ink' : 'text-muted'}`}>
            {fmtMoney(v.owedTotal)}
            {v.overdue ? ' · vencido' : ''}
          </span>
        </p>
      </div>
      <p className="text-sm text-muted md:text-right">{v.lastVisitAt ? `Visita ${fmtAgo(v.lastVisitAt, ctx.now())}` : 'Sin visitas'}</p>
    </Link>
  );
}

// ---------- Registrar / editar ----------

export function StoreFormPage() {
  const { id } = useParams();
  const { ctx, actor, p } = useLine();
  const existing = useAsync(() => (id ? loadStoreForActor(ctx, id) : Promise.resolve(undefined)), [ctx, id]);
  if (actor.role !== 'seller' && actor.role !== 'admin') {
    return <EmptyState icon={StoreIcon} title="Solo vendedores y administración registran tiendas" action={<LinkButton to={p()}>Ir al inicio</LinkButton>} />;
  }
  if (id && existing.loading && !existing.data) return <Loading rows={4} />;
  if (existing.error) return <ErrorBox error={existing.error} />;
  return <StoreForm key={existing.data?.id ?? 'nueva'} initial={existing.data} />;
}

interface StoreFormState {
  name: string;
  type: string;
  address: string;
  city: string;
  /** Ronda 9 · Estado («FL») y si se tocó (un local viejo sin estado no se reescribe si no se toca). */
  state: string;
  stateTocado: boolean;
  zip: string;
  zoneId: string;
  point: { lat: number; lng: number } | null;
  managerName: string;
  phone: string;
  email: string;
  hours: string;
  notes: string;
  sellerId: string;
  permitNumber: string;
  permitExpires: string;
  permitIssuer: string;
  /** Mercado (Miami, Houston…): las zonas y el mapa son los de ese mercado. */
  marketId: string;
  fiscal: FiscalFormValue;
  saleMode: 'consignacion' | 'firme';
  creditDays: number | '';
  onCredit: boolean;
  priceListId: string;
}

function StoreForm({ initial }: { initial?: Store }) {
  const { ctx, actor, config, p, line } = useLine();
  const nav = useNavigate();
  const { push } = useToast();
  const { run, busy } = useAction();
  const zones = useAsync(() => listZones(ctx), [ctx]);
  const sellers = useAsync(() => listSellers(ctx), [ctx]);
  const markets = useAsync(() => listMarkets(ctx), [ctx]);
  const lugares = useAsync(() => lugaresConocidos(ctx), [ctx]);
  const [photo, setPhoto] = useState<NewPhoto | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>();
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [f, setF] = useState<StoreFormState>(() => ({
    name: initial?.name ?? '',
    type: initial?.type ?? config.storeTypes[0]!,
    address: initial?.address ?? '',
    city: initial?.city ?? '',
    state: initial ? estadoDelLocal(initial) : ESTADO_POR_DEFECTO,
    stateTocado: false,
    zip: initial?.zip ?? '',
    zoneId: initial?.zoneId ?? '',
    point: initial ? { lat: initial.lat, lng: initial.lng } : null,
    managerName: initial?.managerName ?? '',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    hours: initial?.hours ?? '',
    notes: initial?.notes ?? '',
    // Vacío: el responsable de la zona. Un vendedor elegido a mano (excepción) se ve elegido.
    sellerId: initial?.sellerFijo ? initial.sellerId : '',
    permitNumber: initial?.tobaccoPermit?.number ?? '',
    permitExpires: initial?.tobaccoPermit?.expiresOn ?? addDaysToDate(toIsoDate(ctx.now()), 365),
    permitIssuer: initial?.tobaccoPermit?.issuer ?? '',
    marketId: initial?.marketId ?? '',
    fiscal: {
      taxId: initial?.taxId ?? '',
      resaleNumber: initial?.resaleCert?.number ?? '',
      resaleExpires: initial?.resaleCert?.expiresOn ?? addDaysToDate(toIsoDate(ctx.now()), 365),
    },
    saleMode: initial?.saleMode ?? 'consignacion',
    creditDays: initial?.creditDays || 15,
    onCredit: (initial?.creditDays ?? 0) > 0,
    priceListId: initial?.priceListId ?? '',
  }));
  const lists = useAsync(() => (actor.role === 'admin' ? priceListOptions(ctx) : Promise.resolve([])), [ctx, actor.role]);
  const set = <K extends keyof StoreFormState>(k: K, v: StoreFormState[K]) => setF((s) => ({ ...s, [k]: v }));
  // Un prospecto (por ejemplo, uno que se anota en un recorrido) se guarda con lo que se sepa: el encargado,
  // el teléfono y el permiso se piden antes del contrato.
  const prospecto = !initial || initial.status === 'prospecto';

  // Mercado: el elegido, o el de la zona, o el primero (Miami).
  const marketList = markets.data ?? [];
  const zoneMarket = (zoneId: string) => (zones.data ?? []).find((z) => z.id === zoneId)?.marketId ?? marketList[0]?.id ?? '';
  const marketId = f.marketId || (f.zoneId ? zoneMarket(f.zoneId) : marketList[0]?.id ?? '');
  const market = marketList.find((m) => m.id === marketId);
  const marketZones = (zones.data ?? []).filter((z) => !marketId || (z.marketId ?? marketList[0]?.id) === marketId);
  // El estado: en una tienda nueva, el del mercado (Houston → Texas) mientras no se elija otro.
  const estadoDelMercado = marketId === 'houston' ? 'TX' : ESTADO_POR_DEFECTO;
  const estado = !initial && !f.stateTocado ? estadoDelMercado : f.state;
  // Quién emite el permiso: lo escrito o, si no, el de su estado (Florida DBPR, Texas Comptroller; otro, vacío).
  const permitIssuer = f.permitIssuer || emisorPorEstado(estado);
  const conocidas = ciudadesDelEstado(lugares.data ?? [], estado);
  // El mapa: en su mercado si el estado es el del mercado; si no, en el medio del estado elegido.
  const centroEstado = estado !== estadoDelMercado ? estadoPorCodigo(estado) : undefined;
  // El responsable de la zona elegida (los locales de la zona son suyos, salvo excepciones).
  const zonaElegida = (zones.data ?? []).find((z) => z.id === f.zoneId);
  const responsableZona = (sellers.data ?? []).find((x) => x.id === zonaElegida?.sellerId);
  const sellerNameOf = (id: string) => (sellers.data ?? []).find((x) => x.id === id)?.name ?? 'el de ahora';

  // La zona más cercana, si queda a menos de 40 km; si no (otra ciudad o estado), sin zona asignada.
  const nearestZone = (pt: { lat: number; lng: number }) => {
    let best = '';
    let d = 40;
    for (const z of marketZones) {
      const dd = haversineKm(z, pt);
      if (dd < d) {
        d = dd;
        best = z.id;
      }
    }
    return best;
  };
  const choosePoint = (pt: { lat: number; lng: number }) => setF((s) => ({ ...s, point: pt, zoneId: s.zoneId || nearestZone(pt) }));

  const search = async () => {
    setSearching(true);
    try {
      const estadoBuscado = estadoPorCodigo(estado);
      const r = await searchAddress([f.address, f.city, [estadoBuscado?.name ?? '', f.zip].filter(Boolean).join(' ')].map((x) => x.trim()).filter(Boolean).join(', '));
      setResults(r);
      if (r.length === 0) push('info', 'No apareció. Toca el mapa para poner el punto de la tienda.');
    } catch (e) {
      push('error', errorText(e));
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const submit = () =>
    void run(async () => {
      if (!f.point) throw new Error('Ubica la tienda: busca la dirección o toca el mapa.');
      const input = {
        name: f.name,
        type: f.type,
        address: f.address,
        city: f.city,
        // Un local de antes sin estado guardado: si no se toca el estado, se queda así.
        state: initial && !initial.state && !f.stateTocado ? undefined : estado,
        zip: f.zip,
        zoneId: f.zoneId,
        lat: f.point.lat,
        lng: f.point.lng,
        managerName: f.managerName,
        phone: f.phone,
        email: f.email,
        hours: f.hours,
        notes: f.notes,
        sellerId: actor.role === 'admin' ? f.sellerId || undefined : undefined,
        tobaccoPermit: config.requiresTobaccoPermit ? { number: f.permitNumber, expiresOn: f.permitExpires, issuer: permitIssuer } : undefined,
        marketId: marketId || undefined,
        taxId: f.fiscal.taxId,
        resaleCert: f.fiscal.resaleNumber.trim() ? { number: f.fiscal.resaleNumber.trim(), expiresOn: f.fiscal.resaleExpires } : null,
        terms:
          actor.role === 'admin'
            ? { saleMode: f.saleMode, creditDays: f.saleMode === 'firme' && f.onCredit ? (f.creditDays === '' ? 0 : f.creditDays) : 0, priceListId: f.priceListId || undefined }
            : undefined,
      };
      const saved = initial ? await updateStore(ctx, initial.id, input) : await registerStore(ctx, input);
      if (photo) await setFacadePhoto(ctx, saved.id, photo);
      nav(p(`locales/${saved.id}`));
      return saved;
    }, initial ? 'Datos del local guardados.' : 'Tienda registrada como prospecto. Siguiente paso: el contrato.');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <PageHeader
        back={{ to: initial ? p(`locales/${initial.id}`) : p('locales'), label: initial ? initial.name : 'Locales' }}
        title={initial ? 'Editar local' : 'Registrar tienda'}
        subtitle={initial ? undefined : 'Queda como prospecto. Después se prepara y se firma el contrato aquí mismo.'}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="grid content-start gap-4 p-4 sm:p-5">
          <h2 className="font-bold">La tienda</h2>
          <TextInput label="Nombre de la tienda" value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="organization" required />
          <SelectInput label="Tipo" value={f.type} onChange={(e) => set('type', e.target.value)} options={config.storeTypes.map((t) => ({ value: t, label: t }))} />
          {marketList.length > 1 ? (
            <SelectInput
              label="Mercado"
              value={marketId}
              onChange={(e) => {
                const id = e.target.value;
                const m = marketList.find((x) => x.id === id);
                // Otro mercado: la zona y el punto tienen que ser de allá.
                setF((st) => ({
                  ...st,
                  marketId: id,
                  zoneId: zoneMarket(st.zoneId) === id ? st.zoneId : '',
                  point: st.point && m && pointInMarket(m, st.point.lat, st.point.lng) ? st.point : null,
                }));
              }}
              options={marketList.map((m) => ({ value: m.id, label: m.name }))}
            />
          ) : null}
          <TextInput label="Dirección" value={f.address} onChange={(e) => set('address', e.target.value)} placeholder="Número y calle" autoComplete="street-address" required />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <EstadoPicker value={estado} onChange={(code) => setF((st) => ({ ...st, state: code, stateTocado: true }))} />
            <ZipInput value={f.zip} onChange={(v) => set('zip', v)} />
          </div>
          <CiudadInput value={f.city} onChange={(v) => set('city', v)} estado={estado} conocidas={conocidas} original={initial?.city} />
          <Button icon={Search} onClick={() => void search()} busy={searching}>
            Buscar en el mapa
          </Button>
          {results && results.length > 0 ? (
            <ul className="grid gap-1.5" aria-label="Resultados de la búsqueda">
              {results.map((r) => (
                <li key={`${r.lat},${r.lng}`}>
                  <button
                    type="button"
                    className="w-full rounded-xl border border-line px-3 py-2 text-left text-sm hover:border-accent"
                    onClick={() => {
                      choosePoint({ lat: r.lat, lng: r.lng });
                      setF((st) => ({
                        ...st,
                        city: st.city || r.city || '',
                        zip: st.zip || r.zip || '',
                        // El buscador dice de qué estado es: si no coincide con el elegido, manda el del lugar.
                        ...(r.state && estadoPorCodigo(r.state) ? { state: r.state, stateTocado: true } : {}),
                      }));
                      setResults(null);
                    }}
                  >
                    {r.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div>
            <p className="field-label mb-1.5 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-accent" aria-hidden /> Punto en el mapa
            </p>
            <MapView
              key={`${marketId || 'mapa'}|${centroEstado?.code ?? ''}`}
              label="Mapa para ubicar la tienda: toca para poner el punto"
              className="h-64"
              markers={[]}
              center={f.point ? [f.point.lat, f.point.lng] : centroEstado ? [centroEstado.lat, centroEstado.lng] : market ? [market.lat, market.lng] : [25.79, -80.28]}
              zoom={f.point ? 15 : centroEstado ? 6 : (market?.zoom ?? 10)}
              pick={{ value: f.point, onPick: choosePoint }}
            />
            <p className="field-hint mt-1.5">{f.point ? `Punto elegido: ${f.point.lat}, ${f.point.lng}. Arrástralo o toca otro lugar para moverlo.` : 'Si la búsqueda no la encuentra, toca el mapa donde está la tienda.'}</p>
          </div>
          <SelectInput label="Zona" value={f.zoneId} onChange={(e) => set('zoneId', e.target.value)} options={[{ value: '', label: 'Sin zona asignada' }, ...marketZones.map((z) => ({ value: z.id, label: z.name }))]} />
          {!f.zoneId ? (
            <p className="flex items-start gap-2 text-sm text-warn" role="note" data-testid="sin-zona">
              <MapPin className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
              <span>
                Sin zona asignada{estado !== estadoDelMercado ? ` (${etiquetaEstado(estado)} no tiene zonas todavía)` : ''}: no sigue al responsable de una zona
                {actor.role === 'admin' ? ', elige el vendedor más abajo' : ''}. Si la tienda es de una zona que ya existe, elígela.
              </span>
            </p>
          ) : null}
        </Card>
        <div className="grid content-start gap-4">
          <Card className="grid gap-4 p-4 sm:p-5">
            <h2 className="font-bold">Encargado y contacto</h2>
            <TextInput label="Nombre del encargado" value={f.managerName} onChange={(e) => set('managerName', e.target.value)} autoComplete="name" required={!prospecto} hint={prospecto ? 'Si todavía no lo sabes, déjalo vacío: se pide antes del contrato.' : undefined} />
            <TextInput label="Teléfono" type="tel" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="(305) 555-0123" required={!prospecto} />
            <TextInput label="Correo" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} placeholder="opcional" />
            <HoursPicker value={f.hours} onChange={(text) => set('hours', text)} optional={prospecto} />
          </Card>
          {config.requiresTobaccoPermit ? (
            <Card className="grid gap-4 p-4 sm:p-5">
              <h2 className="font-bold">Permiso de venta de tabaco</h2>
              <p className="text-sm text-muted">En Florida lo otorga el DBPR; en Texas, el Comptroller; en otro estado, la autoridad de allá. Sin permiso vigente no se le puede consignar tabaco, y el local se compromete a vender solo a mayores de 21 años.</p>
              <TextInput label="Número del permiso" value={f.permitNumber} onChange={(e) => set('permitNumber', e.target.value)} required={!prospecto} hint={prospecto ? 'Si todavía no lo tienes, déjalo vacío: se pide antes del contrato.' : undefined} />
              <TextInput
                label="Quién lo emite"
                value={permitIssuer}
                onChange={(e) => set('permitIssuer', e.target.value)}
                list="emisores-permiso"
                maxLength={60}
                placeholder={permitIssuer ? undefined : 'La autoridad de ese estado'}
                hint={emisorPorEstado(estado) ? undefined : `En ${etiquetaEstado(estado)}, escribe quién lo emite (la app no lo sabe).`}
              />
              <datalist id="emisores-permiso">
                {PERMIT_ISSUERS.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
              <TextInput label="Vence el" type="date" value={f.permitExpires} onChange={(e) => set('permitExpires', e.target.value)} required={!prospecto} />
            </Card>
          ) : null}
          <FiscalFormCard value={f.fiscal} onChange={(v) => set('fiscal', v)} />
          {actor.role === 'admin' ? (
            <Card className="grid gap-4 p-4 sm:p-5">
              <h2 className="font-bold">Cómo compra</h2>
              <Tabs<'consignacion' | 'firme'>
                label="Cómo compra el local"
                value={f.saleMode}
                onChange={(v) => set('saleMode', v)}
                options={[
                  { value: 'consignacion', label: 'Consignación' },
                  { value: 'firme', label: 'Compra en firme (mayoreo)' },
                ]}
              />
              <p className="text-sm text-muted">
                {f.saleMode === 'firme'
                  ? 'Pide, recibe con firma y paga: cada entrega trae su factura y la mercancía pasa a ser del local.'
                  : 'La mercancía sigue siendo de la empresa hasta que se vende; paga lo vendido en cada liquidación.'}
              </p>
              {f.saleMode === 'firme' ? (
                <>
                  <Tabs<'contado' | 'credito'>
                    label="Cómo paga"
                    value={f.onCredit ? 'credito' : 'contado'}
                    onChange={(v) => set('onCredit', v === 'credito')}
                    options={[
                      { value: 'contado', label: 'De contado' },
                      { value: 'credito', label: 'A crédito' },
                    ]}
                  />
                  {f.onCredit ? (
                    <NumberInput label="Días de crédito" value={f.creditDays} onValue={(v) => set('creditDays', v)} min={1} max={120} step={1} hint="La factura vence a los N días de la entrega." />
                  ) : null}
                </>
              ) : null}
              <SelectInput
                label="Lista de precios"
                value={f.priceListId}
                onChange={(e) => set('priceListId', e.target.value)}
                options={[
                  { value: '', label: `La de la línea${lists.data?.find((l) => l.isDefault) ? ` (${lists.data.find((l) => l.isDefault)!.name})` : ''}` },
                  ...(lists.data ?? []).map((l) => ({ value: l.id, label: l.name })),
                ]}
                hint="Con estos precios se le factura lo que compra en firme (también en la venta rápida)."
              />
            </Card>
          ) : null}
          <Card className="grid gap-4 p-4 sm:p-5">
            <h2 className="font-bold">Fachada y notas</h2>
            <div className="flex flex-wrap items-center gap-3">
              {photoPreview ? <img src={photoPreview} alt="Foto de la fachada" className="h-20 w-28 rounded-xl object-cover" /> : null}
              <PhotoPicker
                label={photoPreview ? 'Cambiar foto' : 'Foto de la fachada'}
                onPhoto={(ph) => {
                  setPhoto(ph);
                  setPhotoPreview(URL.createObjectURL(ph.blob));
                }}
              />
            </div>
            {actor.role === 'admin' ? (
              <SelectInput
                label="Vendedor responsable"
                value={f.sellerId}
                onChange={(e) => set('sellerId', e.target.value)}
                hint={
                  responsableZona
                    ? 'Lo normal es el de la zona. Otro vendedor queda como excepción: no cambia si la zona cambia de responsable.'
                    : f.zoneId
                      ? 'Esta zona no tiene responsable: elige el vendedor (o dale uno en Usuarios → Zonas).'
                      : 'Sin zona asignada: elige el vendedor responsable.'
                }
                options={[
                  { value: '', label: responsableZona ? `El de la zona: ${responsableZona.name}` : initial ? `Como está: ${sellerNameOf(initial.sellerId)}` : 'Elige el vendedor' },
                  ...(sellers.data ?? []).filter((x) => x.id !== responsableZona?.id).map((x) => ({ value: x.id, label: x.name })),
                ]}
              />
            ) : null}
            <TextArea label="Notas" value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Lo que conviene saber de la tienda" />
          </Card>
        </div>
      </div>
      <div className="sticky bottom-[76px] z-20 mt-5 flex justify-end lg:bottom-4 lg:justify-start">
        <Button type="submit" variant="primary" big icon={initial ? CheckCircle2 : Plus} busy={busy} disabled={actor.readOnly}>
          {initial ? 'Guardar cambios' : line === 'tabaco' ? 'Registrar tienda' : 'Registrar tienda'}
        </Button>
      </div>
    </form>
  );
}

// ---------- Ficha del local ----------

type DetailTab = 'consignacion' | 'facturas' | 'entregas' | 'visitas' | 'cuentas';

export function StoreDetailPage() {
  const { id = '' } = useParams();
  const { ctx, actor, p, line, config } = useLine();
  const nav = useNavigate();
  const { run, busy } = useAction();
  const store = useAsync(() => loadStoreForActor(ctx, id), [ctx, id]);
  const contracts = useAsync(() => contractsForStore(ctx, id), [ctx, id]);
  const consignment = useAsync(() => storeConsignment(ctx, id), [ctx, id]);
  const deliveries = useAsync(() => listDeliveries(ctx, { storeId: id }), [ctx, id]);
  const visits = useAsync(() => storeVisits(ctx, id), [ctx, id]);
  const settlements = useAsync(() => listSettlements(ctx, { storeId: id }), [ctx, id]);
  const reorders = useAsync(() => listReorders(ctx, { storeId: id, open: true }), [ctx, id]);
  const debt = useAsync(() => storeDebt(ctx, id), [ctx, id]);
  const invoices = useAsync(() => listInvoices(ctx, { storeId: id }), [ctx, id]);
  const photo = useStoredPhoto(store.data?.facadePhotoId, () => getStorePhoto(ctx, id));
  const [tabPicked, setTab] = useState<DetailTab | null>(null);
  const [invDetail, setInvDetail] = useState<InvoiceView | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  const [statusSheet, setStatusSheet] = useState<StoreStatus | null>(null);
  const [visitaOpen, setVisitaOpen] = useState(false);

  if (store.loading && !store.data) return <Loading rows={5} />;
  if (store.error) return <ErrorBox error={store.error} />;
  const s = store.data;
  if (!s) return null;
  const now = ctx.now();
  const isAdmin = actor.role === 'admin';
  const isOwnerSeller = actor.role === 'seller' && s.sellerId === actor.userId;
  const canWork = (isAdmin || isOwnerSeller) && !actor.readOnly;
  const contract = contracts.data?.find((c) => c.status !== 'anulado');
  const permit = config.requiresTobaccoPermit ? permitState(s, now) : null;
  const check = supplyCheck(line, s, now);
  const firm = s.saleMode === 'firme';
  const falta = s.status === 'prospecto' || s.status === 'contrato_enviado' ? faltaParaFormalizar(ctx, s) : null;
  const tab: DetailTab = tabPicked ?? (firm ? 'facturas' : 'consignacion');
  const invList = invoices.data ?? [];
  const units = (consignment.data ?? []).reduce((a, c) => a + c.qty, 0);
  const owed = debt.data?.total ?? 0;
  const overdue = (debt.data?.overdue ?? 0) > 0;

  const prepareContract = () =>
    void run(async () => {
      const c = await issueContract(ctx, s.id);
      nav(p(`contratos/${c.id}`));
      return c;
    }, 'Contrato listo para firmar.');

  const writeToStore = () =>
    void run(async () => {
      const t = await openThread(ctx, { kind: 'store', storeId: s.id });
      nav(p(`mensajes/${t.id}`));
    });

  return (
    <>
      <PageHeader
        back={actor.role === 'store' ? undefined : { to: p('locales'), label: actor.role === 'seller' ? 'Mis locales' : 'Locales' }}
        title={s.name}
        subtitle={`${s.type} · ${direccionDelLocal(s)}`}
        actions={
          canWork ? (
            <>
              <LinkButton to={p(`locales/${s.id}/editar`)} icon={Pencil}>
                Editar
              </LinkButton>
              {s.status === 'activo' || s.status === 'pausado' ? <InviteButton target={{ kind: 'store', storeId: s.id }} name={s.name} /> : null}
            </>
          ) : null
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StoreStatusPill status={s.status} />
        <PermitPill state={permit} />
        {s.status !== 'prospecto' ? <ResaleCertPill store={s} /> : null}
        {contract ? <Pill tone={contract.status === 'firmado' ? 'ok' : 'warn'}>{contract.status === 'firmado' ? `Contrato v${contract.version} firmado` : `Contrato v${contract.version} por firmar`}</Pill> : null}
        {reorders.data?.length ? <Pill tone="accent">{reorders.data.length} pedido(s) en curso</Pill> : null}
      </div>

      {!check.ok && (s.status === 'activo' || s.status === 'firmado') ? (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-danger bg-danger-soft p-4" role="alert">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-none text-danger" aria-hidden />
          <p className="text-ink">{check.reason}</p>
        </div>
      ) : null}

      {falta && canWork ? (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-warn bg-warn-soft p-4" data-testid="falta-para-contrato">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-none text-warn" aria-hidden />
          <div>
            <p className="font-semibold text-ink">Antes del contrato falta {falta}.</p>
            <p className="mt-0.5 text-muted">Se anota en la visita: pídeselo al encargado y complétalo en «Editar».</p>
          </div>
        </div>
      ) : null}

      {/* Siguiente paso, grande y claro */}
      {canWork ? (
        <div className="mb-5 grid gap-2 sm:flex sm:flex-wrap">
          {s.status === 'prospecto' ? (
            <Button big icon={ClipboardPen} onClick={() => setVisitaOpen(true)}>
              Anotar visita
            </Button>
          ) : null}
          {s.status === 'prospecto' && !firm ? (
            <Button variant="primary" big icon={FileSignature} busy={busy} onClick={prepareContract}>
              Preparar contrato
            </Button>
          ) : null}
          {firm && isAdmin && transitionsFor(s).includes('activo') && (s.status === 'prospecto' || s.status === 'contrato_enviado') ? (
            <Button variant="primary" big icon={CheckCircle2} busy={busy} onClick={() => void run(() => setStoreStatus(ctx, s.id, 'activo', 'compra en firme'), `${s.name} quedó activo: ya puede comprar en firme.`)}>
              Aprobar para comprar en firme
            </Button>
          ) : null}
          {firm && !isAdmin && (s.status === 'prospecto' || s.status === 'contrato_enviado') ? (
            <p className="text-muted">Compra en firme: no firma contrato de consignación. Administración lo aprueba.</p>
          ) : null}
          {s.status === 'contrato_enviado' && contract ? (
            <LinkButton to={p(`contratos/${contract.id}`)} variant="primary" big icon={FileSignature}>
              Firmar contrato
            </LinkButton>
          ) : null}
          {s.status === 'activo' || s.status === 'firmado' ? (
            <>
              {s.status === 'activo' ? (
                <LinkButton to={p(`locales/${s.id}/visita`)} variant="primary" big icon={ClipboardCheck}>
                  Registrar visita
                </LinkButton>
              ) : null}
              <Button big icon={Truck} onClick={() => setRequestOpen(true)} disabled={!check.ok}>
                {firm ? 'Tomar pedido' : 'Pedir producto'}
              </Button>
              {isAdmin && s.status === 'activo' ? (
                <LinkButton to={`${p('venta-rapida')}?local=${s.id}`} big icon={Zap}>
                  Venta rápida
                </LinkButton>
              ) : null}
            </>
          ) : null}
          {isAdmin && s.status === 'firmado' ? (
            <Button variant="primary" big icon={CheckCircle2} busy={busy} onClick={() => void run(() => setStoreStatus(ctx, s.id, 'activo'), `${s.name} quedó activo.`)}>
              Aprobar local
            </Button>
          ) : null}
        </div>
      ) : null}
      {actor.role === 'store' && !actor.readOnly && s.status === 'activo' ? (
        <div className="mb-5 grid gap-2 sm:flex sm:flex-wrap">
          <LinkButton to={p('pedir')} variant="primary" big icon={Plus}>
            Pedir más producto
          </LinkButton>
          {firm ? null : (
            <Button big icon={ClipboardCheck} onClick={() => setSalesOpen(true)}>
              Reportar ventas
            </Button>
          )}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-4 sm:p-5">
          <KeyValue
            items={[
              ['Encargado', s.managerName || '—'],
              [
                'Teléfono',
                s.phone ? (
                  <a key="tel" href={`tel:${s.phone.replace(/[^0-9+]/g, '')}`} className="inline-flex items-center gap-1.5 underline">
                    <Phone className="h-4 w-4" aria-hidden />
                    {s.phone}
                  </a>
                ) : (
                  '—'
                ),
              ],
              ['Correo', s.email || '—'],
              ['Horario', s.hours || '—'],
              ...(config.requiresTobaccoPermit
                ? ([['Permiso de venta de tabaco', s.tobaccoPermit ? `${s.tobaccoPermit.number} · ${s.tobaccoPermit.issuer || emisorPorEstado(estadoDelLocal(s)) || 'emisor sin anotar'} · vence el ${fmtDate(s.tobaccoPermit.expiresOn)}` : 'Sin registrar']] as [string, string][])
                : []),
              ['Cómo compra', creditText(s)],
              // El Tax ID y el certificado de reventa están en «Datos fiscales y documentos», más abajo.
              ...(firm
                ? []
                : ([
                    [
                      'Contrato',
                      contract ? (
                        <Link key="ctr" to={p(`contratos/${contract.id}`)} className="underline">
                          {contract.status === 'firmado' ? `Firmado el ${fmtDate(contract.signedAt!)}` : 'Por firmar'} · ver
                        </Link>
                      ) : (
                        'Sin contrato'
                      ),
                    ],
                  ] as [string, ReactNode][])),
              ['Alta', fmtDate(s.createdAt)],
            ]}
          />
          {s.notes ? <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-ink">{s.notes}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <a className="btn btn-secondary" href={directionsUrl(s.lat, s.lng)} target="_blank" rel="noreferrer">
              <Navigation aria-hidden /> Cómo llegar
            </a>
            {(isAdmin || isOwnerSeller) && !actor.readOnly && s.status === 'activo' ? (
              <Button icon={MessageCircle} onClick={writeToStore}>
                Escribir al local
              </Button>
            ) : null}
          </div>
        </Card>
        <div className="grid gap-3">
          {photo ? <img src={photo} alt={`Fachada de ${s.name}`} className="h-40 w-full rounded-[20px] object-cover" /> : null}
          <MapView label={`Ubicación de ${s.name}`} className="h-56" markers={[{ id: s.id, lat: s.lat, lng: s.lng, kind: 'store', status: s.status, title: s.name, weight: 0.5 }]} center={[s.lat, s.lng]} zoom={15} />
        </div>
      </div>

      <div className="mt-4">
        <StoreFiscalSection store={s} canEdit={canWork} />
      </div>

      {(isAdmin || isOwnerSeller) && s.status !== 'cerrado' ? (
        <div className="mt-4">
          <PreciosDelLocalCard store={s} canEdit={canWork} />
        </div>
      ) : null}

      {s.prospectVisits?.length ? (
        <Card className="mt-4 p-4 sm:p-5">
          <h2 className="font-bold">Visitas de recorrido</h2>
          <ul className="mt-2 grid gap-2" aria-label="Visitas de recorrido">
            {[...s.prospectVisits].reverse().map((v) => (
              <li key={v.at} className="rounded-xl bg-surface-2 px-3 py-2">
                <p className="flex flex-wrap items-center gap-1.5 text-sm">
                  <Pill tone={RESULT_TONE[v.result]}>{PROSPECT_RESULT_LABEL[v.result]}</Pill>
                  <span className="text-muted">{fmtAgo(v.at, now)}</span>
                </p>
                {v.note ? <p className="mt-1 text-sm text-ink">{v.note}</p> : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {visitaOpen ? <VisitaProspectoSheet store={s} open onClose={() => setVisitaOpen(false)} /> : null}

      {s.status !== 'prospecto' ? (
        <>
          <div className="mt-6 mb-3 grid grid-cols-3 gap-3">
            {firm ? (
              <div className="glass p-3">
                <p className="text-sm text-muted">Facturas por pagar</p>
                <p className="glow text-xl font-bold tabular">{debt.data?.openInvoices ?? 0}</p>
              </div>
            ) : (
              <div className="glass p-3">
                <p className="text-sm text-muted">En consignación</p>
                <p className="glow text-xl font-bold tabular">{units} u.</p>
              </div>
            )}
            <div className="glass p-3">
              <p className="text-sm text-muted">Debe</p>
              <p className={`text-xl font-bold tabular ${overdue ? 'text-danger' : 'text-ink'}`}>{fmtMoney(owed)}</p>
              {debt.data && debt.data.unsettled > 0 ? <p className="text-xs text-muted tabular">{fmtMoney(debt.data.unsettled)} sin liquidar</p> : null}
            </div>
            <div className="glass p-3">
              <p className="text-sm text-muted">Última visita</p>
              <p className="text-base font-bold">{visits.data?.[0] ? fmtAgo(visits.data[0].at, now) : '—'}</p>
            </div>
          </div>
          <Tabs<DetailTab>
            label="Secciones del local"
            value={tab}
            onChange={setTab}
            options={[
              ...(firm ? [] : [{ value: 'consignacion' as const, label: 'Consignación' }]),
              ...(firm || invList.length ? [{ value: 'facturas' as const, label: 'Facturas', count: invList.length }] : []),
              { value: 'entregas', label: 'Entregas', count: deliveries.data?.length },
              { value: 'visitas', label: 'Visitas', count: visits.data?.length },
              ...(firm ? [] : [{ value: 'cuentas' as const, label: 'Cuentas' }]),
            ]}
          />
          <div className="mt-3">
            {tab === 'consignacion' ? (
              <>
                {consignment.data && consignment.data.length === 0 ? (
                  <EmptyState icon={Truck} title="Todavía no tiene producto en consignación">
                    {canWork ? 'Toca «Pedir producto» para colocarle su primera entrega.' : 'Cuando reciba su primera entrega aparecerá aquí.'}
                  </EmptyState>
                ) : null}
                <ul className="grid gap-2">
                  {(consignment.data ?? []).map((c) => (
                    <li key={c.productId} className="glass flex flex-wrap items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{c.name}</p>
                        <p className="text-sm text-muted">
                          {c.capas.length > 1
                            ? `${c.capas.map((k) => `${k.qty} a ${fmtMoney(k.unitPrice)}`).join(' · ')} · PVP ${fmtMoney(c.suggestedRetail)} · el local gana de ${fmtMoney(c.suggestedRetail - Math.max(...c.capas.map((k) => k.unitPrice)))} a ${fmtMoney(c.suggestedRetail - Math.min(...c.capas.map((k) => k.unitPrice)))}`
                            : `${fmtMoney(c.priceToStore)} al local · PVP ${fmtMoney(c.suggestedRetail)} · el local gana ${fmtMoney(c.storeEarning)}`}
                        </p>
                        {c.expiringQty > 0 && c.nextExpiry ? (
                          <p className="mt-1">
                            <Pill tone="warn">{c.expiringQty} vencen el {fmtDate(c.nextExpiry)}</Pill>
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold tabular">{c.qty} u.</p>
                        <p className="text-sm text-muted tabular">{fmtMoney(c.value)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {canWork && units > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="ghost" onClick={() => setReturnOpen(true)}>
                      Devolución o merma
                    </Button>
                    <Button variant="ghost" onClick={() => setSalesOpen(true)}>
                      Reportar ventas sin conteo
                    </Button>
                  </div>
                ) : null}
              </>
            ) : null}
            {tab === 'facturas' ? (
              <ul className="grid grid-cols-1 gap-2">
                {invList.length === 0 ? <p className="text-muted">Sin facturas todavía: nacen al recibir con firma lo que compra en firme.</p> : null}
                {invList.slice(0, 40).map((i) => (
                  <li key={i.id}>
                    <InvoiceItem inv={i} onOpen={() => setInvDetail(i)} />
                  </li>
                ))}
              </ul>
            ) : null}
            {tab === 'entregas' ? (
              <ul className="grid gap-2">
                {(deliveries.data ?? []).length === 0 ? <p className="text-muted">Sin entregas todavía.</p> : null}
                {(deliveries.data ?? []).map((d) => (
                  <li key={d.id}>
                    <DeliveryCard d={d} />
                  </li>
                ))}
              </ul>
            ) : null}
            {tab === 'visitas' ? (
              <ul className="grid gap-2">
                {(visits.data ?? []).length === 0 ? <p className="text-muted">Sin visitas todavía.</p> : null}
                {(visits.data ?? []).slice(0, 20).map((v) => {
                  const sold = v.counts.reduce((a, c) => a + (c.expected - c.counted), 0);
                  return (
                    <li key={v.id} className="glass p-3">
                      <p className="flex flex-wrap justify-between gap-2 font-semibold">
                        <span>{fmtDateTime(v.at)}</span>
                        <span className="tabular">{sold > 0 ? `${sold} vendidas por conteo` : 'Sin ventas'}</span>
                      </p>
                      {v.notes ? <p className="text-sm text-muted">{v.notes}</p> : null}
                      {v.geo ? <p className="text-xs text-faint">Con ubicación (±{v.geo.accuracy} m)</p> : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {tab === 'cuentas' ? (
              <ul className="grid gap-2">
                {(settlements.data ?? []).length === 0 ? <p className="text-muted">Sin liquidaciones todavía.</p> : null}
                {(settlements.data ?? []).map((x) => (
                  <li key={x.id} className="glass flex flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-semibold">
                        {x.code} · {fmtDate(x.issuedAt)}
                      </p>
                      <p className="text-sm text-muted">Vence el {fmtDate(x.dueOn)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold tabular">{fmtMoney(x.amount)}</p>
                      <Pill tone={x.status === 'pagada' ? 'ok' : x.overdue ? 'danger' : 'warn'}>{x.status === 'pagada' ? 'Pagada' : x.overdue ? `Vencida · debe ${fmtMoney(x.balance)}` : `Debe ${fmtMoney(x.balance)}`}</Pill>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </>
      ) : null}

      {isAdmin && !actor.readOnly ? (
        <Section title="Estado del local">
          <div className="flex flex-wrap gap-2">
            {s.status === 'activo' ? (
              <Button icon={PauseCircle} onClick={() => setStatusSheet('pausado')}>
                Pausar
              </Button>
            ) : null}
            {s.status === 'pausado' ? (
              <Button icon={PlayCircle} onClick={() => setStatusSheet('activo')}>
                Reactivar
              </Button>
            ) : null}
            {s.status !== 'cerrado' ? (
              <Button variant="danger" icon={XCircle} onClick={() => setStatusSheet('cerrado')}>
                Cerrar local
              </Button>
            ) : (
              <Button icon={PlayCircle} onClick={() => setStatusSheet('prospecto')}>
                Reabrir como prospecto
              </Button>
            )}
          </div>
          <ol className="mt-4 grid gap-1 text-sm text-muted">
            {s.statusHistory
              .slice()
              .reverse()
              .map((h) => (
                <li key={`${h.status}-${h.at}`}>
                  {fmtDateTime(h.at)} · {STORE_STATUS_LABEL[h.status]}
                </li>
              ))}
          </ol>
        </Section>
      ) : null}

      <StatusSheet store={s} target={statusSheet} onClose={() => setStatusSheet(null)} />
      <RequestDeliverySheet open={requestOpen} onClose={() => setRequestOpen(false)} store={s} />
      <InvoiceSheet invoice={invDetail} onClose={() => setInvDetail(null)} />
      <ReturnSheet open={returnOpen} onClose={() => setReturnOpen(false)} store={s} lines={consignment.data ?? []} />
      <ReportSalesSheet open={salesOpen} onClose={() => setSalesOpen(false)} store={s} lines={consignment.data ?? []} />
    </>
  );
}

function StatusSheet({ store, target, onClose }: { store: Store; target: StoreStatus | null; onClose: () => void }) {
  const { ctx } = useLine();
  const { run, busy } = useAction();
  const [note, setNote] = useState('');
  return (
    <Sheet open={target !== null} onClose={onClose} title={target ? `${STORE_STATUS_LABEL[target]}: ${store.name}` : ''}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!target) return;
          void run(async () => {
            await setStoreStatus(ctx, store.id, target, note);
            setNote('');
            onClose();
          }, 'Estado actualizado.');
        }}
      >
        <p className="text-muted">
          {target === 'cerrado'
            ? 'Para cerrar un local primero hay que registrar como devolución todo lo que tenga en consignación.'
            : target === 'pausado'
              ? 'Un local pausado no recibe entregas hasta que se reactive.'
              : 'El cambio queda en la auditoría.'}
        </p>
        <TextInput label="Motivo (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" variant={target === 'cerrado' ? 'danger' : 'primary'} busy={busy}>
          Confirmar
        </Button>
      </form>
    </Sheet>
  );
}
