// Usuarios y zonas, ajustes de la línea (con la plantilla del contrato) y auditoría.
// Solo administración: los demás roles ven un aviso, y los servicios también se niegan.
import { Lock, MapPin, Pencil, Power, Save, ScrollText, Search, Store, UserPlus, Users } from 'lucide-react';
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useAsync } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import { ROLE_LABEL } from '../../app/nav';
import type { AuditEntry, CommissionRule, LineSettings, ProductCommissionRule, Store as StoreRecord, User, Zone } from '../../data/types';
import { DIAS_PENDIENTE_POR_DEFECTO } from '../../domain/estado-pago';
import { cambiosAlAsignar } from '../../domain/equipo';
import { ReglaPrecioSettings } from './precio-medida';
import { CONTRACT_DISCLAIMER, CONTRACT_VARIABLES, annexText, parseContract, renderTemplate, type ContractBlock } from '../../domain/contract';
import { addDaysToDate, fmtDate, fmtDateTime, toIsoDate } from '../../lib/time';
import { asignarResponsable, listAudit, listUsers, readSettings, saveSettings, saveUser, saveZone, setUserActive } from '../../services/admin';
import { listProducts, type ProductView } from '../../services/catalog';
import { renameWarehouse } from '../../services/inventory';
import { listStores, listZones } from '../../services/stores';
import { Button, Card, EmptyState, ErrorBox, Field, Loading, NumberInput, PageHeader, Pill, Section, SelectInput, Sheet, TextInput } from '../../ui/kit';
import { MapView, type MapMarker } from '../../ui/map';
import { useAction } from '../../ui/toast';
import type { Market } from '../../data/types';
import { marketName, marketsOf } from '../../domain/markets';
import { listMarkets } from '../../services/markets';
import { CommissionSchemeSettings, SellerCommissionText, SellerSchemeButton } from '../red/commission';
import { InviteButton } from '../red/invite';
import { MarketSelect, MarketsSettings, RouteCostSettings } from '../red/markets';
import { DataPanel } from '../data/DataPanel';
import { AccesosCard } from '../acceso/AccesosCard';
import { FirmSalesSettings } from '../sales/price-lists';

function AdminOnly({ children }: { children: ReactNode }) {
  const { actor } = useLine();
  if (actor.role !== 'admin') {
    return (
      <EmptyState icon={Lock} title="Solo administración">
        Esta pantalla es de la oficina de la línea. Con tu cuenta no se puede abrir.
      </EmptyState>
    );
  }
  return <>{children}</>;
}

/** Convierte lo escrito en un número (vacío o inválido llega como NaN y lo rechaza la validación). */
function num(v: number | ''): number {
  return v === '' ? Number.NaN : v;
}

// ---------------------------------------------------------------------------
// Usuarios y zonas
// ---------------------------------------------------------------------------

export function UsersPage() {
  return (
    <AdminOnly>
      <UsersInner />
    </AdminOnly>
  );
}

function UsersInner() {
  const { ctx, actor, config } = useLine();
  const users = useAsync(() => listUsers(ctx), [ctx]);
  const zones = useAsync(() => listZones(ctx), [ctx]);
  const stores = useAsync(() => listStores(ctx), [ctx]);
  const markets = useAsync(() => listMarkets(ctx), [ctx]);
  const lineSettings = useAsync(() => readSettings(ctx), [ctx]);
  const { run, busy } = useAction();
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [zoneEditing, setZoneEditing] = useState<Zone | 'new' | null>(null);
  const canWrite = !actor.readOnly;

  if (users.loading && !users.data) return <Loading rows={5} />;
  if (users.error) return <ErrorBox error={users.error} />;

  const list = users.data ?? [];
  // Las zonas que cubre: las que lo tienen de responsable.
  const zonasDe = (u: User) => {
    const nombres = (zones.data ?? []).filter((z) => z.sellerId === u.id).map((z) => z.name);
    return nombres.length ? nombres.join(', ') : 'Sin zonas';
  };
  const marketList = markets.data ?? [];
  const sellerMarket = (u: User) => (marketList.length > 1 ? ` · ${marketName(marketList, u.marketId ?? zones.data?.find((z) => z.id === u.zoneId)?.marketId)}` : '');
  const storeName = (id?: string) => stores.data?.find((s) => s.store.id === id)?.store.name ?? 'Local';
  const admins = list.filter((u) => u.role === 'admin');
  const sellers = list.filter((u) => u.role === 'seller');
  const storeUsers = list.filter((u) => u.role === 'store');

  const toggle = (u: User) =>
    void run(() => setUserActive(ctx, u.id, !u.active), u.active ? `${u.name} quedó inactivo.` : `${u.name} quedó activo.`);

  return (
    <>
      <PageHeader
        title="Usuarios"
        subtitle={`Quién usa la app de ${config.name}: administración, vendedores y locales.`}
        actions={
          canWrite ? (
            <Button variant="primary" icon={UserPlus} onClick={() => setEditing('new')}>
              Alta de vendedor
            </Button>
          ) : undefined
        }
      />

      <AccesosCard />

      <Section title={`Vendedores (${sellers.length})`}>
        {sellers.length === 0 ? (
          <EmptyState icon={Users} title="Aún no hay vendedores">
            Toca «Alta de vendedor» para dar de alta al primero, con su zona y su comisión.
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sellers.map((u) => (
              <Card key={u.id} as="li" className="p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-accent-soft font-bold text-accent" aria-hidden>
                    {u.name
                      .split(' ')
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join('')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-ink">{u.name}</h3>
                      {u.active ? <Pill tone="ok">Activo</Pill> : <Pill>Inactivo</Pill>}
                    </div>
                    <p className="text-sm text-muted">
                      <MapPin className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                      {zonasDe(u)}
                      {sellerMarket(u)}
                    </p>
                    <SellerCommissionText user={u} lineScheme={lineSettings.data?.commissionScheme} />
                    <p className="mt-1 truncate text-sm text-muted">
                      {[u.email, u.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
                    </p>
                  </div>
                </div>
                {canWrite ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button icon={Pencil} onClick={() => setEditing(u)}>
                      Editar
                    </Button>
                    <Button variant="ghost" icon={Power} busy={busy} onClick={() => toggle(u)}>
                      {u.active ? 'Desactivar' : 'Activar'}
                    </Button>
                    <SellerSchemeButton user={u} lineScheme={lineSettings.data?.commissionScheme} />
                    {u.active ? <InviteButton target={{ kind: 'seller', userId: u.id }} name={u.name} /> : null}
                  </div>
                ) : null}
              </Card>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`Administración (${admins.length})`}>
        <Card as="div" className="overflow-hidden">
          <ul>
            {admins.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    {u.name}
                    {u.id === actor.userId && !actor.readOnly ? <span className="text-muted"> (tú)</span> : null}
                  </p>
                  <p className="truncate text-sm text-muted">{[u.email, u.phone].filter(Boolean).join(' · ')}</p>
                </div>
                {u.active ? <Pill tone="ok">Activo</Pill> : <Pill>Inactivo</Pill>}
                {canWrite ? (
                  <Button variant="ghost" icon={Pencil} onClick={() => setEditing(u)} aria-label={`Editar a ${u.name}`} />
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      <Section title={`Cuentas de locales (${storeUsers.length})`}>
        <p className="-mt-1 mb-3 max-w-[64ch] text-sm text-muted">
          Se crean solas cuando administración aprueba un local. El encargado entra con ella para ver su consignación, sus cuentas y pedir más.
        </p>
        {storeUsers.length === 0 ? (
          <EmptyState icon={Store} title="Todavía no hay locales aprobados">
            Cuando apruebes un local en «Locales», aparecerá aquí su cuenta.
          </EmptyState>
        ) : (
          <Card as="div" className="overflow-hidden">
            <ul>
              {storeUsers.map((u) => (
                <li key={u.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                  <Store className="h-5 w-5 flex-none text-accent" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{storeName(u.storeId)}</p>
                    <p className="truncate text-sm text-muted">
                      {u.name}
                      {u.email ? ` · ${u.email}` : ''}
                    </p>
                  </div>
                  {u.active ? <Pill tone="ok">Activa</Pill> : <Pill>Inactiva</Pill>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Section>

      <Section
        title={`Zonas (${zones.data?.length ?? 0})`}
        actions={
          canWrite ? (
            <Button icon={MapPin} onClick={() => setZoneEditing('new')}>
              Agregar zona
            </Button>
          ) : undefined
        }
      >
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[...(zones.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((z) => {
            const responsable = sellers.find((s) => s.id === z.sellerId);
            return (
              <li key={z.id}>
                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => setZoneEditing(z)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-2 text-left hover:border-accent disabled:cursor-default disabled:hover:border-line"
                >
                  <MapPin className="h-5 w-5 flex-none text-accent" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{z.name}</span>
                    <span className={`block text-sm ${responsable ? 'text-muted' : 'text-warn'}`}>{responsable ? responsable.name : 'Sin responsable'}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      <UserSheet
        key={editing === 'new' ? 'new' : (editing?.id ?? 'none')}
        editing={editing}
        zones={zones.data ?? []}
        markets={marketList}
        stores={(stores.data ?? []).map((v) => v.store)}
        users={list}
        onClose={() => setEditing(null)}
      />
      <ZoneSheet
        key={zoneEditing === 'new' ? 'new-zone' : (zoneEditing?.id ?? 'no-zone')}
        editing={zoneEditing}
        zones={zones.data ?? []}
        markets={marketList}
        sellers={sellers}
        onClose={() => setZoneEditing(null)}
      />
    </>
  );
}

function UserSheet({
  editing,
  zones,
  markets,
  stores,
  users,
  onClose,
}: {
  editing: User | 'new' | null;
  zones: Zone[];
  markets: Market[];
  stores: StoreRecord[];
  users: User[];
  onClose: () => void;
}) {
  const { ctx } = useLine();
  const { run, busy } = useAction();
  const user = editing && editing !== 'new' ? editing : null;
  const role: 'admin' | 'seller' = user?.role === 'admin' ? 'admin' : 'seller';
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const firstMarket = markets[0]?.id ?? '';
  const zoneMarket = (id: string) => zones.find((z) => z.id === id)?.marketId ?? firstMarket;
  // Las zonas de las que es responsable (antes había una sola: `zoneId`).
  const suyas = user ? zones.filter((z) => z.sellerId === user.id).map((z) => z.id) : [];
  const [zoneIds, setZoneIds] = useState<string[]>(suyas.length ? suyas : user?.zoneId ? [user.zoneId] : []);
  const [marketId, setMarketId] = useState(user?.marketId ?? (zoneIds[0] ? zoneMarket(zoneIds[0]) : firstMarket));
  const marketZones = (markets.length > 1 ? zones.filter((z) => (z.marketId ?? firstMarket) === marketId) : [...zones]).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const nombre = (id?: string) => users.find((u) => u.id === id)?.name ?? 'otro vendedor';
  const cambios = role === 'seller' ? cambiosAlAsignar(zones, stores, user?.id ?? '', zoneIds) : { gana: [], deja: [] };
  const toggleZona = (id: string) => setZoneIds((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  // Los vendedores nuevos ganan la diferencia sobre el precio base (lo que cobran por encima).
  const [override, setOverride] = useState<'none' | CommissionRule['type']>(user ? (user.commissionOverride?.type ?? 'none') : 'diferencia');
  const [value, setValue] = useState<number | ''>(user?.commissionOverride?.value ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const saved = await run(
      () =>
        saveUser(ctx, {
          id: user?.id,
          role,
          name,
          email,
          phone,
          zoneIds: role === 'seller' ? zoneIds : undefined,
          marketId: role === 'seller' && markets.length > 1 ? marketId || undefined : undefined,
          commissionOverride:
            role !== 'seller' || override === 'none' ? undefined : override === 'diferencia' ? { type: 'diferencia', value: 0 } : { type: override, value: num(value) },
          active: user?.active ?? true,
        }),
      user ? 'Cambios guardados.' : 'Vendedor dado de alta.',
    );
    if (saved) onClose();
  };

  return (
    <Sheet open={editing !== null} onClose={onClose} title={user ? `Editar a ${user.name}` : 'Alta de vendedor'}>
      <form noValidate className="grid gap-4" onSubmit={(e) => void submit(e)}>
        <TextInput label="Nombre completo" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Correo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="nombre@example.com" />
          <TextInput label="Teléfono" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="(305) 555-0100" />
        </div>
        {role === 'seller' ? (
          <>
            <MarketSelect
              markets={markets}
              all={false}
              value={marketId}
              onChange={(id) => {
                setMarketId(id);
                setZoneIds((xs) => xs.filter((x) => zoneMarket(x) === id));
              }}
            />
            <fieldset className="grid gap-1">
              <legend className="field-label mb-1.5">Zonas de las que es responsable</legend>
              <p className="mb-1 text-sm text-muted">Los locales de esas zonas son suyos (salvo los que asignes a mano a otro).</p>
              {marketZones.length === 0 ? <p className="text-sm text-warn">No hay zonas en este mercado: agrégalas abajo, en «Zonas».</p> : null}
              {marketZones.map((z) => {
                const deOtro = z.sellerId && z.sellerId !== user?.id;
                return (
                  <label key={z.id} className="flex min-h-12 items-center gap-3 rounded-xl px-1">
                    <input type="checkbox" className="h-5 w-5 flex-none accent-[var(--accent)]" checked={zoneIds.includes(z.id)} onChange={() => toggleZona(z.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{z.name}</span>
                      <span className="block text-sm text-muted">{deOtro ? `Hoy de ${nombre(z.sellerId)}` : z.sellerId ? 'Suya' : 'Sin responsable'}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
            {cambios.gana.length || cambios.deja.length ? (
              <div className="rounded-xl bg-surface-2 px-3 py-2 text-sm" aria-live="polite" data-testid="cambios-zonas">
                <p className="font-semibold text-ink">Al guardar:</p>
                <ul className="mt-1 grid gap-0.5">
                  {cambios.gana.map((c) => (
                    <li key={c.zone.id}>
                      {c.zone.name}
                      {c.de ? ` deja de ser de ${nombre(c.de)}` : ''}
                      {c.locales ? ` · ${c.locales === 1 ? 'pasa 1 local' : `pasan ${c.locales} locales`}` : ' · sin locales que pasar'}
                    </li>
                  ))}
                  {cambios.deja.map((z) => (
                    <li key={z.id}>{z.name} queda sin responsable (sus locales siguen como están)</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <SelectInput
              label="Comisión"
              value={override}
              onChange={(e) => setOverride(e.target.value as typeof override)}
              hint={
                override === 'diferencia'
                  ? 'Le pone el precio a cada local y gana lo que cobre por encima del precio base de cada producto. Nunca menos que el base.'
                  : 'Una comisión especial reemplaza la de todos los productos para este vendedor.'
              }
              options={[
                { value: 'diferencia', label: 'La diferencia sobre el precio base' },
                { value: 'none', label: 'Según cada producto' },
                { value: 'percent', label: 'Especial: % de lo que paga el local' },
                { value: 'fixed', label: 'Especial: monto fijo por unidad' },
              ]}
            />
            {override === 'percent' || override === 'fixed' ? (
              <NumberInput
                label={override === 'percent' ? 'Porcentaje' : 'Monto por unidad (USD)'}
                value={value}
                onValue={setValue}
                min={0}
                max={override === 'percent' ? 50 : undefined}
                step={override === 'percent' ? 0.5 : 0.05}
              />
            ) : null}
          </>
        ) : null}
        <Button type="submit" variant="primary" icon={Save} busy={busy}>
          {user ? 'Guardar cambios' : 'Dar de alta'}
        </Button>
      </form>
    </Sheet>
  );
}

function ZoneSheet({ editing, zones, markets, sellers, onClose }: { editing: Zone | 'new' | null; zones: Zone[]; markets: Market[]; sellers: User[]; onClose: () => void }) {
  const { ctx } = useLine();
  const { run, busy } = useAction();
  const zone = editing && editing !== 'new' ? editing : null;
  const [marketId, setMarketId] = useState(zone?.marketId ?? markets[0]?.id ?? '');
  const [responsable, setResponsable] = useState(zone?.sellerId ?? '');
  const sellerMarket = (u: User) => u.marketId ?? zones.find((z) => z.id === u.zoneId)?.marketId ?? markets[0]?.id;
  const candidatos = sellers.filter((u) => u.active && (markets.length < 2 || !sellerMarket(u) || sellerMarket(u) === marketId));
  const market = markets.find((m) => m.id === marketId);
  const [name, setName] = useState(zone?.name ?? '');
  const [lat, setLat] = useState<number | ''>(zone?.lat ?? '');
  const [lng, setLng] = useState<number | ''>(zone?.lng ?? '');

  const markers: MapMarker[] = useMemo(
    () =>
      zones
        .filter((z) => z.id !== zone?.id)
        .map((z) => ({
          id: z.id,
          lat: z.lat,
          lng: z.lng,
          kind: 'seller' as const,
          title: z.name,
          label: z.name
            .split(' ')
            .map((w) => w[0])
            .slice(0, 2)
            .join(''),
        })),
    [zones, zone?.id],
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const saved = await run(async () => {
      const z = await saveZone(ctx, { id: zone?.id, name, lat: num(lat), lng: num(lng), marketId: marketId || undefined });
      if ((zone?.sellerId ?? '') !== responsable) await asignarResponsable(ctx, z.id, responsable || null);
      return z;
    }, zone ? 'Zona guardada.' : 'Zona agregada.');
    if (saved) onClose();
  };

  return (
    <Sheet open={editing !== null} onClose={onClose} title={zone ? `Zona ${zone.name}` : 'Agregar zona'} wide>
      <form noValidate className="grid gap-4" onSubmit={(e) => void submit(e)}>
        <TextInput label="Nombre de la zona" value={name} onChange={(e) => setName(e.target.value)} placeholder="Little River" required />
        <MarketSelect markets={markets} all={false} value={marketId} onChange={setMarketId} />
        <SelectInput
          label="Vendedor responsable"
          value={responsable}
          onChange={(e) => setResponsable(e.target.value)}
          hint="Los locales de la zona pasan a él (salvo los asignados a mano a otro)."
          options={[{ value: '', label: 'Sin responsable' }, ...candidatos.map((u) => ({ value: u.id, label: u.name }))]}
        />
        <div>
          <p className="field-label mb-1.5">Centro de la zona</p>
          <p className="mb-2 text-sm text-muted">Toca el mapa para poner el punto. Las otras zonas aparecen con sus iniciales.</p>
          {editing !== null ? (
            <MapView
              label="Mapa para elegir el centro de la zona"
              className="h-64"
              markers={markers.filter((mk) => markets.length < 2 || (zones.find((z) => z.id === mk.id)?.marketId ?? markets[0]?.id) === marketId)}
              center={market ? [market.lat, market.lng] : undefined}
              zoom={market?.zoom}
              fitKey={`zonas-${marketId}-${markers.length}`}
              pick={{
                value: lat !== '' && lng !== '' ? { lat, lng } : null,
                onPick: (pt) => {
                  setLat(pt.lat);
                  setLng(pt.lng);
                },
              }}
            />
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <NumberInput label="Latitud" value={lat} onValue={setLat} step={0.0001} />
          <NumberInput label="Longitud" value={lng} onValue={setLng} step={0.0001} />
        </div>
        <Button type="submit" variant="primary" icon={Save} busy={busy}>
          {zone ? 'Guardar zona' : 'Agregar zona'}
        </Button>
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Ajustes de la línea
// ---------------------------------------------------------------------------

export function SettingsPage() {
  return (
    <AdminOnly>
      <SettingsInner />
    </AdminOnly>
  );
}

function SettingsInner() {
  const { ctx, line } = useLine();
  const settings = useAsync(() => readSettings(ctx), [ctx]);
  const products = useAsync(() => listProducts(ctx), [ctx]);
  if (settings.loading && !settings.data) return <Loading rows={5} />;
  if (settings.error) return <ErrorBox error={settings.error} />;
  if (!settings.data) return null;
  return (
    <>
      <SettingsForm settings={settings.data} products={products.data ?? []} />
      {/* Ronda 6: el precio por mazo según la medida (se guarda sola). */}
      {line === 'tabaco' ? <ReglaPrecioSettings /> : null}
      {/* Ronda 3: cada sección se guarda sola. */}
      <CommissionSchemeSettings scheme={settings.data.commissionScheme} />
      <MarketsSettings markets={marketsOf(settings.data)} />
      <RouteCostSettings value={settings.data.routeCostPerKm} />
      {/* Ronda 3 · venta en firme y precios */}
      <FirmSalesSettings />
    </>
  );
}

function SettingsForm({ settings, products }: { settings: LineSettings; products: ProductView[] }) {
  const { ctx, actor, config, line } = useLine();
  const { run, busy } = useAction();
  const templateId = useId();
  const taRef = useRef<HTMLTextAreaElement>(null);

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [warehouseName, setWarehouseName] = useState(settings.warehouseName);
  const [settlementEveryDays, setSettlementEveryDays] = useState<number | ''>(settings.settlementEveryDays);
  const [paymentTermsDays, setPaymentTermsDays] = useState<number | ''>(settings.paymentTermsDays);
  const [diasPendiente, setDiasPendiente] = useState<number | ''>(settings.diasPendiente ?? DIAS_PENDIENTE_POR_DEFECTO);
  const [payableOn, setPayableOn] = useState<LineSettings['commissionPayableOn']>(settings.commissionPayableOn);
  const [ruleType, setRuleType] = useState<ProductCommissionRule['type']>(settings.defaultSellerCommission.type);
  const [ruleValue, setRuleValue] = useState<number | ''>(settings.defaultSellerCommission.value);
  const [defaultLowStock, setDefaultLowStock] = useState<number | ''>(settings.defaultLowStock);
  const [expiryWarningDays, setExpiryWarningDays] = useState<number | ''>(settings.expiryWarningDays);
  const [noRotationDays, setNoRotationDays] = useState<number | ''>(settings.noRotationDays);
  const [contractTermMonths, setContractTermMonths] = useState<number | ''>(settings.contractTermMonths);
  const [terminationNoticeDays, setTerminationNoticeDays] = useState<number | ''>(settings.terminationNoticeDays);
  const [template, setTemplate] = useState(settings.contractTemplate);

  const templateChanged = template !== settings.contractTemplate;
  const isCafe = config.inbound === 'roast';

  const insertVar = (key: string) => {
    const token = `{{${key}}}`;
    const ta = taRef.current;
    const start = ta?.selectionStart ?? template.length;
    const end = ta?.selectionEnd ?? template.length;
    setTemplate(template.slice(0, start) + token + template.slice(end));
    requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      const pos = start + token.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const preview = useMemo(() => {
    const today = new Date();
    const sample = products.slice(0, 3).map((v) => ({
      productId: v.product.id,
      name: v.product.name,
      sku: v.product.sku,
      priceToStore: v.product.priceToStore,
      suggestedRetail: v.product.suggestedRetail,
      storeEarning: v.storeEarning,
    }));
    const vars: Record<string, string> = {
      'contrato.version': '1',
      fecha: fmtDate(today),
      'empresa.nombre': companyName || settings.companyName,
      'empresa.representante': 'Vendedor de ejemplo',
      'local.nombre': 'Tienda de ejemplo',
      'local.tipo': (config.storeTypes[0] ?? 'tienda').toLowerCase(),
      'local.direccion': '123 Calle Muestra (dirección de ejemplo), Miami, FL',
      'local.encargado': 'Encargado de ejemplo',
      'local.telefono': '(305) 555-0100',
      'local.correo': 'tienda@example.com',
      'liquidacion.dias': String(settlementEveryDays),
      'pago.dias': String(paymentTermsDays),
      'vigencia.meses': String(contractTermMonths),
      'aviso.dias': String(terminationNoticeDays),
      'anexo.productos': annexText(sample, config.unitName.one),
    };
    if (line === 'tabaco') {
      vars['permiso.numero'] = 'TP-DEMO-00000';
      vars['permiso.vence'] = fmtDate(addDaysToDate(toIsoDate(today), 365));
    }
    const r = renderTemplate(template, vars);
    return { blocks: parseContract(r.text), missing: r.missing };
  }, [template, companyName, settings.companyName, settlementEveryDays, paymentTermsDays, contractTermMonths, terminationNoticeDays, products, config, line]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await run(async () => {
      await saveSettings(ctx, {
        companyName,
        settlementEveryDays: num(settlementEveryDays),
        paymentTermsDays: num(paymentTermsDays),
        diasPendiente: num(diasPendiente),
        commissionPayableOn: payableOn,
        defaultSellerCommission: { type: ruleType, value: num(ruleValue) },
        defaultLowStock: num(defaultLowStock),
        expiryWarningDays: num(expiryWarningDays),
        noRotationDays: num(noRotationDays),
        contractTermMonths: num(contractTermMonths),
        terminationNoticeDays: num(terminationNoticeDays),
        contractTemplate: template,
      });
      if (warehouseName.trim() !== settings.warehouseName) await renameWarehouse(ctx, warehouseName);
    }, 'Ajustes guardados.');
  };

  return (
    <form noValidate onSubmit={(e) => void submit(e)}>
      <PageHeader
        title="Ajustes"
        subtitle={`Reglas de ${config.name}: liquidaciones, comisiones, avisos y la plantilla del contrato.`}
        actions={
          <Button type="submit" variant="primary" icon={Save} busy={busy} disabled={actor.readOnly}>
            Guardar ajustes
          </Button>
        }
      />
      <DataPanel />
      <fieldset disabled={actor.readOnly} className="m-0 min-w-0 border-0 p-0">
        <Section title="Empresa y almacén">
          <Card className="grid gap-4 p-5 md:grid-cols-2">
            <TextInput label="Razón social" value={companyName} onChange={(e) => setCompanyName(e.target.value)} hint="Aparece en el contrato como «la Empresa»." />
            <TextInput label="Nombre del almacén" value={warehouseName} onChange={(e) => setWarehouseName(e.target.value)} hint="Se ve en el catálogo y en el mapa." />
          </Card>
        </Section>

        <Section title="Liquidaciones y cobros">
          <Card className="grid gap-4 p-5 md:grid-cols-2">
            <NumberInput label="Liquidar cada (días)" value={settlementEveryDays} onValue={setSettlementEveryDays} min={7} max={60} step={1} hint="Lo vendido se liquida con esta frecuencia." />
            <NumberInput label="Días para pagar cada liquidación" value={paymentTermsDays} onValue={setPaymentTermsDays} min={0} max={60} step={1} hint="Pasado este plazo, el saldo queda vencido." />
            <NumberInput
              label="Días para pagar una venta pendiente"
              value={diasPendiente}
              onValue={setDiasPendiente}
              min={1}
              max={120}
              step={1}
              hint="Al vender, «Pendiente de pago» propone este plazo (a un local con días de crédito, los suyos). Se puede cambiar en cada venta."
            />
          </Card>
        </Section>

        <Section title="Comisiones de los vendedores">
          <Card className="grid gap-4 p-5 md:grid-cols-2">
            <SelectInput
              label="La comisión se puede pagar"
              value={payableOn}
              onChange={(e) => setPayableOn(e.target.value as LineSettings['commissionPayableOn'])}
              hint="Al cobrar es lo más prudente: el vendedor cobra cuando el local ya pagó."
              options={[
                { value: 'cobro', label: 'Cuando el local paga la liquidación' },
                { value: 'venta', label: 'En cuanto se reporta la venta' },
              ]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectInput
                label="Comisión por defecto"
                value={ruleType}
                onChange={(e) => setRuleType(e.target.value as ProductCommissionRule['type'])}
                hint="Se propone al crear productos nuevos."
                options={[
                  { value: 'percent', label: '% de lo que paga el local' },
                  { value: 'fixed', label: 'Monto fijo por unidad' },
                ]}
              />
              <NumberInput
                label={ruleType === 'percent' ? 'Porcentaje' : 'USD por unidad'}
                value={ruleValue}
                onValue={setRuleValue}
                min={0}
                max={ruleType === 'percent' ? 50 : undefined}
                step={ruleType === 'percent' ? 0.5 : 0.05}
              />
            </div>
          </Card>
        </Section>

        <Section title="Umbrales y avisos">
          <Card className="grid gap-4 p-5 md:grid-cols-3">
            <NumberInput label="Stock bajo por defecto (unidades)" value={defaultLowStock} onValue={setDefaultLowStock} min={0} step={1} hint="Cada producto puede tener el suyo." />
            {isCafe ? (
              <NumberInput label="Avisar café por vencer con (días)" value={expiryWarningDays} onValue={setExpiryWarningDays} min={1} max={180} step={1} hint="Lotes en almacén que vencen antes de este plazo." />
            ) : null}
            <NumberInput label="Días sin ventas para «no rota»" value={noRotationDays} onValue={setNoRotationDays} min={7} max={120} step={1} hint="Locales con producto y sin ventas en ese tiempo." />
          </Card>
        </Section>

        <Section title="Contrato de consignación">
          <Card className="grid gap-4 p-5 md:grid-cols-2">
            <NumberInput label="Vigencia (meses)" value={contractTermMonths} onValue={setContractTermMonths} min={1} max={60} step={1} />
            <NumberInput label="Aviso para terminarlo (días)" value={terminationNoticeDays} onValue={setTerminationNoticeDays} min={0} max={120} step={1} />
          </Card>

          <Card className="mt-4 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-ink">Plantilla</h3>
              <Pill tone="accent">Versión {settings.contractTemplateVersion}</Pill>
              {templateChanged ? <Pill tone="warn">Cambios sin guardar: será la versión {settings.contractTemplateVersion + 1}</Pill> : null}
            </div>
            <p className="mt-1 max-w-[70ch] text-sm text-muted">
              Los contratos nuevos salen con la plantilla guardada. Los que ya están firmados no cambian. Al principio de la línea, «#» marca el título, «##» cada sección y «-» las viñetas, seguidos de un espacio. Tiene que conservar el aviso: «{CONTRACT_DISCLAIMER}»
            </p>
            <p className="mt-4 mb-2 text-sm font-semibold text-ink">Toca una variable para ponerla donde está el cursor</p>
            <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-wrap lg:overflow-visible">
              {Object.entries(CONTRACT_VARIABLES).map(([key, desc]) => (
                <button
                  key={key}
                  type="button"
                  title={desc}
                  onClick={() => insertVar(key)}
                  className="flex min-h-12 flex-none flex-col justify-center rounded-xl border border-line bg-surface-2 px-3 py-1 text-left hover:border-accent"
                >
                  <span className="text-sm font-semibold whitespace-nowrap text-accent">{`{{${key}}}`}</span>
                  <span className="text-xs whitespace-nowrap text-muted">{desc}</span>
                </button>
              ))}
            </div>
            <div className="mt-3">
              <Field label="Texto de la plantilla" htmlFor={templateId} hint="Las variables entre llaves dobles se llenan con los datos del local al emitir cada contrato.">
                <textarea
                  id={templateId}
                  ref={taRef}
                  className="input min-h-[420px] font-mono text-sm leading-relaxed"
                  value={template}
                  spellCheck={false}
                  onChange={(e) => setTemplate(e.target.value)}
                />
              </Field>
            </div>
          </Card>

          <Card className="mt-4 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-ink">Vista previa con datos de ejemplo</h3>
              {preview.missing.length ? (
                <Pill tone="danger">Variables que no existen: {preview.missing.map((m) => `{{${m}}}`).join(', ')}</Pill>
              ) : (
                <Pill tone="ok">Todas las variables tienen valor</Pill>
              )}
            </div>
            <article className="mt-4 max-h-[560px] overflow-y-auto rounded-2xl border border-papel-linea bg-papel p-5 text-papel-tinta sm:p-8" aria-label="Vista previa del contrato">
              <ContractBlocks blocks={preview.blocks} />
            </article>
          </Card>
        </Section>

        <div className="mt-6 flex justify-end">
          <Button type="submit" variant="primary" big icon={Save} busy={busy} disabled={actor.readOnly}>
            Guardar ajustes
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function ContractBlocks({ blocks }: { blocks: ContractBlock[] }) {
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = (key: string) => {
    if (bullets.length) {
      out.push(
        <ul key={`ul-${key}`} className="my-2 list-disc space-y-1 pl-5">
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  blocks.forEach((b, i) => {
    if (b.kind === 'bullet') {
      bullets.push(b.text);
      return;
    }
    flush(String(i));
    if (b.kind === 'title') out.push(<h4 key={i} className="font-display text-2xl leading-tight font-semibold">{b.text}</h4>);
    else if (b.kind === 'heading') out.push(<h5 key={i} className="mt-5 mb-1 font-bold">{b.text}</h5>);
    else if (b.kind === 'note') out.push(<p key={i} className="my-3 rounded-xl border border-papel-linea px-3 py-2 text-sm font-semibold">{b.text}</p>);
    else out.push(<p key={i} className="my-2 leading-relaxed">{b.text}</p>);
  });
  flush('end');
  return <>{out}</>;
}

// ---------------------------------------------------------------------------
// Auditoría
// ---------------------------------------------------------------------------

export function AuditPage() {
  return (
    <AdminOnly>
      <AuditInner />
    </AdminOnly>
  );
}

function roleLabel(role: AuditEntry['role']): string {
  return role === 'sistema' ? 'Sistema' : ROLE_LABEL[role];
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

function AuditInner() {
  const { ctx } = useLine();
  const list = useAsync(() => listAudit(ctx, 500), [ctx]);
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const term = normalize(q.trim());
    const all = list.data ?? [];
    if (!term) return all;
    return all.filter((e) => normalize(`${e.actorName} ${roleLabel(e.role)} ${e.action} ${e.summary}`).includes(term));
  }, [list.data, q]);

  return (
    <>
      <PageHeader title="Auditoría" subtitle="Quién hizo qué y cuándo en esta línea. Solo se agrega: nadie puede editar ni borrar entradas." />
      <div className="max-w-md">
        <Field label="Buscar" htmlFor="buscar-auditoria" hint={list.data ? `${filtered.length} de ${list.data.length} entradas (las más recientes primero).` : undefined}>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-faint" aria-hidden />
            <input
              id="buscar-auditoria"
              className="input pl-10"
              type="search"
              placeholder="Persona, acción o local"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </Field>
      </div>

      <Section title="Registro">
        {list.loading && !list.data ? (
          <Loading rows={5} />
        ) : list.error ? (
          <ErrorBox error={list.error} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={ScrollText} title={q ? 'Nada coincide con la búsqueda' : 'Todavía no hay entradas'}>
            {q ? 'Prueba con otro nombre o palabra.' : 'Cada cambio que se haga en la línea queda anotado aquí.'}
          </EmptyState>
        ) : (
          <>
            <Card as="div" className="hidden overflow-x-auto md:block">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Quién</th>
                    <th scope="col">Rol</th>
                    <th scope="col">Acción</th>
                    <th scope="col">Resumen</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => (
                    <tr key={e.seq ?? e.id}>
                      <td className="whitespace-nowrap text-muted tabular">{fmtDateTime(e.at)}</td>
                      <td className="font-semibold whitespace-nowrap">{e.actorName}</td>
                      <td className="whitespace-nowrap text-muted">{roleLabel(e.role)}</td>
                      <td>
                        <span className="pill">{e.action}</span>
                      </td>
                      <td className="min-w-[18rem]">{e.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card as="div" className="overflow-hidden md:hidden">
              <ul>
                {filtered.map((e) => (
                  <li key={e.seq ?? e.id} className="border-b border-line px-4 py-3 last:border-b-0">
                    <p className="text-ink">{e.summary}</p>
                    <p className="mt-1 text-sm text-muted">
                      {e.actorName} · {roleLabel(e.role)}
                    </p>
                    <p className="text-xs text-muted tabular">
                      {fmtDateTime(e.at)} · {e.action}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </Section>
    </>
  );
}
