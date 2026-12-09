// #/mapa/<código>: el mapa de los recorridos que Administración comparte con alguien de afuera.
// Solo mira: los locales por visitar de un mercado (nombre, tipo, dirección y punto), por zona y en
// orden. Sin entrar al programa, sin teléfonos, notas, vendedores ni nada de ventas.
import { Navigation, TimerOff, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { useAsync } from '../../app/hooks';
import { rutasDelMapa, type RutaDelMapa } from '../../domain/mapa-compartido';
import { fmtDate, fmtDateTime } from '../../lib/time';
import { verMapaCompartido } from '../../services/mapa-compartido';
import { LineMark } from '../../ui/brand';
import { Button, Loading, Tabs } from '../../ui/kit';
import { MapView, type MapMarker } from '../../ui/map';
import { errorText } from '../../ui/toast';

const TODAS = 'todas';

export function MapaCompartidoPage() {
  const { token = '' } = useParams();
  const mapa = useAsync(() => verMapaCompartido(token), [token]);
  const [zona, setZona] = useState(TODAS);

  useEffect(() => {
    document.documentElement.dataset.line = 'tabaco';
    return () => {
      delete document.documentElement.dataset.line;
    };
  }, []);

  const d = mapa.data;
  const rutas = useMemo(() => (d?.estado === 'vigente' && d.mercado ? rutasDelMapa(d.mercado, d.zonas ?? [], d.locales ?? []) : []), [d]);
  const actual = rutas.find((r) => r.zoneId === zona);
  const total = rutas.reduce((a, r) => a + r.paradas.length, 0);

  if (mapa.loading && !d) {
    return (
      <Marco>
        <Loading rows={4} />
      </Marco>
    );
  }
  if (mapa.error && !d) {
    return (
      <Aviso titulo="No se pudo abrir el mapa">
        <p className="mt-2 text-muted">{errorText(mapa.error)}</p>
        <Button className="mt-4" onClick={mapa.reload}>
          Probar otra vez
        </Button>
      </Aviso>
    );
  }
  if (!d || d.estado !== 'vigente' || !d.mercado) {
    const vencido = d?.estado === 'vencido';
    const Icon = vencido ? TimerOff : XCircle;
    return (
      <Aviso titulo={vencido ? 'Este enlace venció' : d?.estado === 'anulado' ? 'Este enlace ya no está activo' : 'Este enlace no vale'} icon={<Icon className="mx-auto h-8 w-8 text-warn" aria-hidden />}>
        <p className="mt-2 text-muted">Pídele uno nuevo a quien te lo mandó.</p>
      </Aviso>
    );
  }

  const mercado = d.mercado;
  return (
    <Marco ancho>
      <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <LineMark line="tabaco" />
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <h1 className="font-display text-2xl font-semibold lg:text-3xl">Rutas de {mercado.name}</h1>
          <p className="text-muted">
            {total === 1 ? '1 local por visitar' : `${total} locales por visitar`} en {rutas.length === 1 ? 'una zona' : `${rutas.length} zonas`}. Solo para ver: no se puede cambiar nada.
          </p>
        </div>
      </header>
      {rutas.length === 0 ? (
        <div className="glass p-6 text-center">
          <p className="font-semibold">Por ahora no hay locales por visitar en {mercado.name}.</p>
        </div>
      ) : (
        <>
          <div className="mb-4">
            <Tabs
              label="Zona"
              value={actual ? actual.zoneId : TODAS}
              onChange={setZona}
              options={[{ value: TODAS, label: 'Todas', count: total }, ...rutas.map((r) => ({ value: r.zoneId, label: r.zona, count: r.paradas.length }))]}
            />
          </div>
          {actual ? <Ruta r={actual} mercado={mercado.name} /> : <Todas rutas={rutas} onZona={setZona} />}
        </>
      )}
      <p className="mt-6 text-sm text-muted">
        {[
          `Los km son aproximados (en línea recta, por 1.3), saliendo del centro de ${mercado.name}`,
          d.generado_en ? `datos del ${fmtDateTime(d.generado_en)}` : '',
          d.vence_en ? `el enlace vale hasta el ${fmtDate(d.vence_en)}` : '',
        ]
          .filter(Boolean)
          .join('; ')}
        . Confirma en el lugar que el local siga abierto.
      </p>
    </Marco>
  );
}

function Marco({ children, ancho }: { children: ReactNode; ancho?: boolean }) {
  return <main className={`mx-auto min-h-dvh w-full p-4 lg:p-6 ${ancho ? 'max-w-6xl' : 'max-w-md'}`}>{children}</main>;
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

/** Todas las zonas en un mapa: tocar un punto abre su zona. */
function Todas({ rutas, onZona }: { rutas: RutaDelMapa[]; onZona: (z: string) => void }) {
  const zonaDe = useMemo(() => new Map(rutas.flatMap((r) => r.paradas.map((p) => [p.id, r.zoneId] as const))), [rutas]);
  const markers: MapMarker[] = useMemo(
    () => rutas.flatMap((r) => r.paradas.map((p) => ({ id: p.id, kind: 'store' as const, lat: p.lat, lng: p.lng, title: `${p.nombre} · ${r.zona}`, status: 'prospecto' as const, weight: 0.3 }))),
    [rutas],
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <MapView markers={markers} onMarkerClick={(id) => onZona(zonaDe.get(id) ?? TODAS)} className="h-[50vh] lg:h-[68vh]" fitKey="todas" label="Mapa de todos los locales por visitar" />
      <ul className="grid content-start gap-2" aria-label="Zonas">
        {rutas.map((r) => (
          <li key={r.zoneId}>
            <button type="button" className="glass flex w-full items-center justify-between gap-3 p-4 text-left" onClick={() => onZona(r.zoneId)}>
              <span className="min-w-0">
                <span className="block font-bold">{r.zona}</span>
                <span className="block text-sm text-muted">
                  {r.paradas.length === 1 ? '1 parada' : `${r.paradas.length} paradas`} · unos {r.km.toLocaleString('es-US')} km
                </span>
              </span>
              <span className="text-sm font-semibold text-accent">Ver ruta</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ruta({ r, mercado }: { r: RutaDelMapa; mercado: string }) {
  const markers: MapMarker[] = useMemo(
    () => r.paradas.map((p, i) => ({ id: p.id, kind: 'store' as const, lat: p.lat, lng: p.lng, title: `${i + 1}. ${p.nombre}`, status: 'prospecto' as const, weight: 0.45, label: String(i + 1) })),
    [r],
  );
  const line: [number, number][] = r.paradas.map((p) => [p.lat, p.lng]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid content-start gap-3">
        <MapView markers={markers} route={line.length > 1 ? line : undefined} className="h-[42vh] lg:h-[62vh]" fitKey={r.zoneId} label={`Mapa de la ruta de ${r.zona}`} />
        <div className="grid gap-2" aria-label="Abrir la ruta en Google Maps">
          {r.tramos.map((t) => (
            <a key={t.desde} className="btn btn-primary" href={t.url} target="_blank" rel="noopener noreferrer">
              <Navigation aria-hidden /> {r.tramos.length === 1 ? 'Abrir la ruta en Google Maps' : `Paradas ${t.desde} a ${t.hasta} en Google Maps`}
            </a>
          ))}
          <p className="text-sm text-muted">
            {r.paradas.length === 1 ? '1 parada' : `${r.paradas.length} paradas`} · unos {r.km.toLocaleString('es-US')} km saliendo del centro de {mercado}
            {r.tramos.length > 1 ? '. Google Maps abre hasta 4 paradas por vez: al terminar un tramo, abre el siguiente.' : '.'}
          </p>
        </div>
      </div>
      <ol className="grid content-start gap-2" aria-label={`Paradas de ${r.zona}`}>
        {r.paradas.map((p, i) => (
          <li key={p.id} className="glass p-4" aria-label={`Parada ${i + 1}: ${p.nombre}`}>
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-accent font-bold text-accent-ink tabular" aria-hidden>
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{p.nombre}</p>
                <p className="text-sm text-muted">{[p.tipo, p.direccion].filter(Boolean).join(' · ')}</p>
                <p className="text-sm text-muted">{p.kmDesdeAnterior.toLocaleString('es-US')} km en línea recta desde {i === 0 ? 'el centro' : 'la anterior'}</p>
              </div>
            </div>
            <a className="btn btn-secondary mt-3 w-full" href={p.comoLlegar} target="_blank" rel="noopener noreferrer">
              <Navigation aria-hidden /> Cómo llegar
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
