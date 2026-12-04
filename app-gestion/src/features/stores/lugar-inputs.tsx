// Ronda 9 · Estado, ciudad y código postal de un local. El estado se elige de la lista (los 50 y DC, con
// buscador; Florida primero); la ciudad se escribe libre, con las que ya se usan en ese estado como
// sugerencia; el código postal, 5 dígitos si se sabe.
import { Check, ChevronDown, MapPinned, Search } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { buscarEstados, claveCiudad, etiquetaEstado, normalizarCiudad, separarCiudad, zipValido } from '../../domain/lugares';
import { Sheet, TextInput } from '../../ui/kit';

export function EstadoPicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const id = useId();
  const lista = useMemo(() => buscarEstados(q), [q]);
  const elegir = (code: string) => {
    onChange(code);
    setOpen(false);
    setQ('');
  };
  return (
    <div className="grid min-w-0 gap-1.5">
      <span className="field-label" id={`${id}-l`}>
        Estado
      </span>
      <button
        type="button"
        className="input flex min-w-0 items-center justify-between gap-2 text-left"
        aria-labelledby={`${id}-l ${id}-v`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        data-testid="elegir-estado"
      >
        <span id={`${id}-v`} className="truncate">
          {value ? etiquetaEstado(value) : 'Elige el estado'}
        </span>
        <ChevronDown className="h-4 w-4 flex-none text-faint" aria-hidden />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Elegir estado">
        <label className="relative block">
          <span className="sr-only">Buscar estado</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-faint" aria-hidden />
          <input
            className="input pl-10"
            placeholder="Buscar: «New Jersey» o «NJ»"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && lista[0]) {
                e.preventDefault();
                elegir(lista[0].code);
              }
            }}
            autoComplete="off"
            data-autofocus
            aria-label="Buscar estado"
          />
        </label>
        <ul className="mt-3 grid max-h-[55vh] gap-1 overflow-y-auto" aria-label="Estados">
          {lista.map((e) => (
            <li key={e.code}>
              <button
                type="button"
                className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left ${e.code === value ? 'border-accent text-ink' : 'border-line hover:border-line-strong'}`}
                aria-pressed={e.code === value}
                onClick={() => elegir(e.code)}
              >
                <span className="truncate">
                  {e.name} ({e.code})
                </span>
                {e.code === value ? <Check className="h-4 w-4 flex-none text-accent" aria-hidden /> : null}
              </button>
            </li>
          ))}
          {lista.length === 0 ? <li className="text-sm text-muted">Ningún estado se llama así.</li> : null}
        </ul>
      </Sheet>
    </div>
  );
}

/**
 * La ciudad, libre. Debajo, las que ya se usan en ese estado (tocar una la pone). Si lo escrito se va a
 * guardar distinto («west palm beach» → «West Palm Beach», o la que ya existe), se dice antes de guardar.
 */
export function CiudadInput({
  value,
  onChange,
  estado,
  conocidas,
  original,
}: {
  value: string;
  onChange: (v: string) => void;
  estado: string;
  /** Las ciudades que ya se usan en el estado elegido. */
  conocidas: readonly string[];
  /** Al editar: la ciudad como estaba (si no se toca, se queda igual). */
  original?: string;
}) {
  const t = claveCiudad(value);
  const sugeridas = conocidas.filter((c) => claveCiudad(c) !== t && (!t || claveCiudad(c).includes(t))).slice(0, 8);
  const sinTocar = original !== undefined && value.trim() === original.trim();
  const { ciudad } = separarCiudad(value);
  const guardada = sinTocar || !value.trim() ? '' : normalizarCiudad(ciudad, conocidas);
  const yaExiste = guardada && conocidas.some((c) => claveCiudad(c) === claveCiudad(guardada));
  const hint = !guardada
    ? 'Escribe la ciudad aunque no esté en la lista (por ejemplo, West Palm Beach o Newark).'
    : guardada !== value.trim()
      ? yaExiste
        ? `Ya existe: se guarda como «${guardada}».`
        : `Se guarda como «${guardada}».`
      : yaExiste
        ? undefined
        : `Ciudad nueva en ${etiquetaEstado(estado)}.`;
  return (
    <div className="grid min-w-0 gap-2">
      <TextInput label="Ciudad" value={value} onChange={(e) => onChange(e.target.value)} placeholder="West Palm Beach" autoComplete="address-level2" required hint={hint} maxLength={60} />
      {sugeridas.length ? (
        <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label={`Ya se usan en ${etiquetaEstado(estado)}`}>
          {sugeridas.map((c) => (
            <button key={c} type="button" className="btn btn-secondary min-h-0 max-w-full px-3 py-1.5 text-sm" onClick={() => onChange(c)}>
              <MapPinned className="h-4 w-4" aria-hidden />
              <span className="truncate">{c}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ZipInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const mal = value !== '' && !zipValido(value);
  return (
    <TextInput
      label="Código postal"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 5))}
      inputMode="numeric"
      autoComplete="postal-code"
      placeholder="33401"
      maxLength={5}
      hint={mal ? undefined : 'Opcional. 5 dígitos.'}
      error={mal ? 'El código postal tiene 5 dígitos.' : undefined}
    />
  );
}
