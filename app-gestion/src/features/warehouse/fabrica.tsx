// Ronda 11 · El enlace de la fábrica en una importación: Administración crea un enlace para quien empaca
// en la fábrica (sin cuenta), se lo manda por WhatsApp, y cuando la fábrica escribe la lista la carga aquí
// con «Usar esta lista» (cada producto se reconoce como con el Excel). Necesita la migración tabaco_11.
import { Copy, Factory, Link2, MessageCircle, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAsync } from '../../app/hooks';
import type { Arrival } from '../../data/types';
import { DIAS_ENLACE_ENVIO } from '../../domain/envio-fabrica';
import { whatsappUrl } from '../../domain/invitation';
import { fmtDate, fmtDateTime } from '../../lib/time';
import { useEnvioFabrica } from '../../servidor/capacidades';
import { LISTA_USADA, anularEnlaceEnvio, crearEnlaceEnvio, enlacesDeEnvio, listaDeLaFabrica, type EnlaceEnvio, type ListaFabrica } from '../../services/envio-fabrica';
import { Button, Card, ErrorBox, Loading, Pill, SelectInput, Sheet, TextInput } from '../../ui/kit';
import { errorText, useAction, useToast } from '../../ui/toast';

const ESTADO: Record<EnlaceEnvio['estado'], { label: string; tone: 'ok' | 'warn' | 'danger' }> = {
  vigente: { label: 'Activo', tone: 'ok' },
  vencido: { label: 'Venció', tone: 'warn' },
  anulado: { label: 'Anulado', tone: 'danger' },
};
const num = (n: number) => n.toLocaleString('es-US');

/** La tarjeta de la fábrica en la importación (nada si el servidor todavía no tiene la migración 11). */
export function FabricaCard({ arrival, onUsar }: { arrival: Arrival; onUsar: (lista: ListaFabrica) => void }) {
  const ok = useEnvioFabrica(true);
  const { push } = useToast();
  const [tick, setTick] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const info = useAsync(() => (ok ? enlacesDeEnvio(arrival.id) : Promise.resolve(null)), [ok, arrival.id, tick]);
  // Lo que escribe la fábrica llega solo: se vuelve a preguntar al volver a la pestaña y cada minuto.
  useEffect(() => {
    if (!ok) return;
    const otra = () => {
      if (document.visibilityState === 'visible') setTick((t) => t + 1);
    };
    document.addEventListener('visibilitychange', otra);
    window.addEventListener(LISTA_USADA, otra);
    const cada = window.setInterval(otra, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', otra);
      window.removeEventListener(LISTA_USADA, otra);
      window.clearInterval(cada);
    };
  }, [ok]);
  if (!ok) return null;
  const lista = info.data?.lista ?? null;
  const vivos = (info.data?.enlaces ?? []).filter((e) => e.estado === 'vigente').length;
  const usada = Boolean(lista?.usada_en && lista.usada_en >= lista.guardada_en);

  const usar = async () => {
    setCargando(true);
    try {
      const l = await listaDeLaFabrica(arrival.id);
      if (!l?.filas.length) throw new Error('La fábrica todavía no ha escrito ningún bulto.');
      onUsar(l);
    } catch (e) {
      push('error', errorText(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <Card className="mb-3 grid gap-3 p-4" aria-label="Lista de la fábrica">
      {info.error ? <ErrorBox error={info.error} /> : null}
      {lista ? (
        <div className="grid gap-1">
          <p className="font-semibold text-ink">
            {lista.lista_en ? 'La fábrica mandó la lista' : 'La fábrica está llenando la lista'}: {lista.bultos === 1 ? '1 bulto' : `${lista.bultos} bultos`} · {num(lista.mazos)} mazos
            {lista.tabacos ? ` · ${num(lista.tabacos)} tabacos` : ''}
          </p>
          <p className="text-sm text-muted">
            {lista.lista_en ? `Marcada lista el ${fmtDateTime(lista.lista_en)}` : `Guardada a medias el ${fmtDateTime(lista.guardada_en)}`}
            {lista.por ? ` por ${lista.por}` : ''}
            {lista.fecha_envio ? ` · salió de la fábrica el ${fmtDate(lista.fecha_envio)}` : ''}
            {usada ? ` · ya la cargaste el ${fmtDateTime(lista.usada_en!)}` : ''}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted">
          <Factory className="mr-1 inline h-4 w-4" aria-hidden />
          Que la fábrica escriba la lista de empaque: con su cuenta (invítala en Usuarios como «Fábrica») o con un enlace sin contraseña. La llena bulto por bulto o sube su Excel, y aquí la cargas de un toque.
          {vivos ? ` Hay ${vivos === 1 ? '1 enlace activo' : `${vivos} enlaces activos`}; todavía no ha escrito nada.` : ''}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {lista && lista.filas > 0 ? (
          <Button variant={usada ? 'secondary' : 'primary'} icon={Factory} busy={cargando} onClick={() => void usar()}>
            {usada ? 'Cargarla otra vez' : 'Usar esta lista'}
          </Button>
        ) : null}
        <Button icon={Link2} onClick={() => setAbierto(true)}>
          Enlace para la fábrica
        </Button>
      </div>
      <EnlaceFabricaSheet
        open={abierto}
        arrival={arrival}
        onClose={() => {
          setAbierto(false);
          setTick((t) => t + 1);
        }}
      />
    </Card>
  );
}

function EnlaceFabricaSheet({ open, onClose, arrival }: { open: boolean; onClose: () => void; arrival: Arrival }) {
  const { push } = useToast();
  const { run, busy: anulando } = useAction();
  const [tick, setTick] = useState(0);
  const enlaces = useAsync(() => (open ? enlacesDeEnvio(arrival.id).then((r) => r.enlaces) : Promise.resolve([])), [open, arrival.id, tick]);
  const [nombre, setNombre] = useState('');
  const [dias, setDias] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<{ link: string; venceEn: string; nombre: string } | null>(null);

  useEffect(() => {
    if (!open) {
      setHecho(null);
      setError(null);
    }
  }, [open]);

  const crear = async () => {
    setError(null);
    setBusy(true);
    try {
      const r = await crearEnlaceEnvio({ llegada: arrival.id, nombre, dias });
      setHecho({ ...r, nombre: nombre.trim() });
      setNombre('');
      setTick((t) => t + 1);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(hecho?.link ?? '');
      push('ok', 'Link copiado.');
    } catch {
      push('info', 'Mantén el dedo sobre el link para copiarlo.');
    }
  };

  const mensaje = hecho
    ? `Hola ${hecho.nombre}: aquí puedes llenar la lista de empaque del envío ${arrival.code} (bulto por bulto, o subiendo el Excel de siempre): ${hecho.link} (vale hasta el ${fmtDate(hecho.venceEn)}).`
    : '';
  const lista = enlaces.data ?? [];

  return (
    <Sheet open={open} onClose={onClose} title="Enlace para la fábrica">
      {hecho ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Enlace listo para mandar">
          <p className="text-ink">
            Listo. Manda este link a <b>{hecho.nombre}</b>: vale hasta el {fmtDate(hecho.venceEn)}. No se vuelve a mostrar; si lo pierdes, anúlalo y crea otro.
          </p>
          <label className="grid gap-1.5">
            <span className="field-label">Link de la fábrica</span>
            <input className="input text-sm" readOnly value={hecho.link} onFocus={(e) => e.currentTarget.select()} aria-label="Link de la fábrica" />
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button icon={Copy} onClick={() => void copiar()}>
              Copiar link
            </Button>
            <a className="btn btn-primary" href={whatsappUrl(mensaje)} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden /> Mandar por WhatsApp
            </a>
          </div>
          <Button variant="ghost" onClick={() => setHecho(null)}>
            Listo
          </Button>
        </div>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void crear();
          }}
        >
          <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink">
            Quien tenga el link escribe la lista de empaque de <b>{arrival.code}</b> sin entrar al programa: bulto, nombre, medida, capa, mazos, tabacos y para quién (o sube su Excel). Solo ve el
            código del envío y su propia lista: ni productos, ni precios, ni costos, ni clientes. La puede corregir hasta que empieces a confirmar bultos.
          </p>
          <TextInput label="¿Para quién es?" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" hint="Quien empaca en la fábrica." required />
          <SelectInput label="El link vale" value={String(dias)} onChange={(e) => setDias(Number(e.target.value))} options={DIAS_ENLACE_ENVIO.map((d) => ({ value: String(d), label: `${d} días` }))} />
          {error ? (
            <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 font-semibold text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" icon={Link2} busy={busy}>
            Crear link
          </Button>
        </form>
      )}
      <div className="mt-6">
        <p className="mb-2 font-semibold text-ink">Links de este envío</p>
        {enlaces.error ? <ErrorBox error={enlaces.error} /> : null}
        {enlaces.loading && !enlaces.data ? <Loading rows={2} /> : null}
        {enlaces.data && lista.length === 0 ? <p className="text-sm text-muted">Todavía no hay ninguno.</p> : null}
        {lista.length ? (
          <ul className="grid gap-2" aria-label="Links de la fábrica">
            {lista.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3">
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block font-bold text-ink">{e.nombre}</span>
                  <span className="block text-sm text-muted">
                    {e.estado === 'vigente' ? `vale hasta el ${fmtDate(e.vence_en)}` : e.estado === 'anulado' ? `anulado el ${fmtDate(e.anulado_en ?? e.vence_en)}` : `venció el ${fmtDate(e.vence_en)}`}
                    {' · '}
                    {e.vistas === 0 ? 'nadie lo ha abierto' : `abierto ${e.vistas === 1 ? '1 vez' : `${e.vistas} veces`}${e.visto_en ? `, la última el ${fmtDateTime(e.visto_en)}` : ''}`}
                  </span>
                </span>
                <Pill tone={ESTADO[e.estado].tone}>{ESTADO[e.estado].label}</Pill>
                {e.estado === 'vigente' ? (
                  <Button
                    variant="ghost"
                    icon={XCircle}
                    busy={anulando}
                    onClick={() =>
                      void run(async () => {
                        await anularEnlaceEnvio(e.id);
                        setTick((t) => t + 1);
                      }, 'Link anulado: ya no abre.')
                    }
                  >
                    Anular
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Sheet>
  );
}
