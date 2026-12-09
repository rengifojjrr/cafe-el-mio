// Administración comparte el mapa de los recorridos con alguien de afuera: un enlace de solo lectura
// por persona, con vencimiento, que se puede anular. Quien lo abre ve los locales por visitar de un
// mercado (nombre, tipo, dirección y punto en el mapa), sin entrar al programa.
import { Copy, Link2, MessageCircle, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAsync } from '../../app/hooks';
import { DIAS_ENLACE_MAPA } from '../../domain/mapa-compartido';
import { whatsappUrl } from '../../domain/invitation';
import { fmtDate, fmtDateTime } from '../../lib/time';
import { anularEnlaceMapa, crearEnlaceMapa, listarEnlacesMapa, type EnlaceMapa } from '../../services/mapa-compartido';
import { Button, ErrorBox, Loading, Pill, SelectInput, Sheet, TextInput } from '../../ui/kit';
import { errorText, useAction, useToast } from '../../ui/toast';

const ESTADO: Record<EnlaceMapa['estado'], { label: string; tone: 'ok' | 'warn' | 'danger' }> = {
  vigente: { label: 'Activo', tone: 'ok' },
  vencido: { label: 'Venció', tone: 'warn' },
  anulado: { label: 'Anulado', tone: 'danger' },
};

export function CompartirMapaSheet({ open, onClose, mercados }: { open: boolean; onClose: () => void; mercados: { id: string; name: string }[] }) {
  const { push } = useToast();
  const { run, busy: anulando } = useAction();
  const [tick, setTick] = useState(0);
  const enlaces = useAsync(() => (open ? listarEnlacesMapa() : Promise.resolve([])), [open, tick]);
  const [nombre, setNombre] = useState('');
  const [mercado, setMercado] = useState(mercados[0]?.id ?? '');
  const [dias, setDias] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<{ link: string; venceEn: string; nombre: string; mercado: string } | null>(null);

  useEffect(() => {
    if (!open) {
      setHecho(null);
      setError(null);
    }
  }, [open]);
  useEffect(() => {
    if (!mercados.some((m) => m.id === mercado)) setMercado(mercados[0]?.id ?? '');
  }, [mercados, mercado]);

  const nombreMercado = (id: string) => mercados.find((m) => m.id === id)?.name ?? id;

  const crear = async () => {
    setError(null);
    setBusy(true);
    try {
      const r = await crearEnlaceMapa({ nombre, mercado, dias });
      setHecho({ ...r, nombre: nombre.trim(), mercado: nombreMercado(mercado) });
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

  const mensaje = hecho ? `Hola ${hecho.nombre}: aquí están las rutas de ${hecho.mercado} en el mapa (solo para ver): ${hecho.link} (vale hasta el ${fmtDate(hecho.venceEn)}).` : '';
  const lista = enlaces.data ?? [];

  return (
    <Sheet open={open} onClose={onClose} title="Compartir el mapa">
      {hecho ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Enlace listo para mandar">
          <p className="text-ink">
            Listo. Manda este link a <b>{hecho.nombre}</b>: vale hasta el {fmtDate(hecho.venceEn)}. No se vuelve a mostrar; si lo pierdes, anúlalo y crea otro.
          </p>
          <label className="grid gap-1.5">
            <span className="field-label">Link del mapa</span>
            <input className="input text-sm" readOnly value={hecho.link} onFocus={(e) => e.currentTarget.select()} aria-label="Link del mapa" />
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
            Quien tenga el link ve, sin entrar al programa, los locales <b>por visitar</b> del mercado: nombre, tipo, dirección y su punto en el mapa, por zona y en orden. No ve
            teléfonos, notas, vendedores, clientes ni ventas. Se ve lo de hoy: si agregas o visitas locales, el mapa cambia solo.
          </p>
          <TextInput label="¿Para quién es?" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" hint="Para saber a quién se lo mandaste y anularlo si hace falta." required />
          {mercados.length > 1 ? <SelectInput label="Mercado" value={mercado} onChange={(e) => setMercado(e.target.value)} options={mercados.map((m) => ({ value: m.id, label: m.name }))} /> : null}
          <SelectInput
            label="El link vale"
            value={String(dias)}
            onChange={(e) => setDias(Number(e.target.value))}
            options={DIAS_ENLACE_MAPA.map((d) => ({ value: String(d), label: d === 365 ? '1 año' : `${d} días` }))}
          />
          {error ? (
            <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 font-semibold text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" icon={Link2} busy={busy} disabled={!mercado}>
            Crear link
          </Button>
        </form>
      )}
      <div className="mt-6">
        <p className="mb-2 font-semibold text-ink">Links creados</p>
        {enlaces.error ? <ErrorBox error={enlaces.error} /> : null}
        {enlaces.loading && !enlaces.data ? <Loading rows={2} /> : null}
        {enlaces.data && lista.length === 0 ? <p className="text-sm text-muted">Todavía no hay ninguno.</p> : null}
        {lista.length ? (
          <ul className="grid gap-2" aria-label="Links del mapa">
            {lista.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3">
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block font-bold text-ink">{e.nombre}</span>
                  <span className="block text-sm text-muted">
                    {nombreMercado(e.mercado)} · {e.estado === 'vigente' ? `vale hasta el ${fmtDate(e.vence_en)}` : e.estado === 'anulado' ? `anulado el ${fmtDate(e.anulado_en ?? e.vence_en)}` : `venció el ${fmtDate(e.vence_en)}`}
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
                        await anularEnlaceMapa(e.id);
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
