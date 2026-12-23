// La vitrina del Inicio: lo que más se vende, dibujado a escala, y cuánto queda de cada uno.
// Lo agotado sale como silueta vacía. Toca uno y se abre su ficha.
import { Link } from 'react-router';
import { useAsync, useMediaQuery } from '../../app/hooks';
import { useLine } from '../../app/line-context';
import { type FilaVitrina, porDibujo, textoDeDias } from '../../domain/vitrina';
import { fmtNumber } from '../../lib/money';
import { vitrina } from '../../services/vitrina';
import { LinkButton, Section } from '../../ui/kit';
import { PilaDeTabacos } from '../../ui/tabaco-de-pie';

export function Vitrina() {
  const { ctx, p } = useLine();
  const { data } = useAsync(() => vitrina(ctx), [ctx]);
  const ancho = useMediaQuery('(min-width: 640px)');
  if (!data?.length) return null;
  // En el teléfono, dos filas de cuatro; el resto está en el almacén.
  const filas = ancho ? data : data.slice(0, 8);
  const cada = porDibujo(filas.map((f) => f.quedan));
  // Todos a la misma escala: el más largo llena el alto.
  const pxPerIn = (ancho ? 168 : 118) / Math.max(...filas.map((f) => f.lengthIn));
  return (
    <Section title="Lo que más se vende" actions={<LinkButton to={p('almacen')} variant="ghost">Ver almacén</LinkButton>}>
      <div className="hero-producto px-2 pt-5 pb-4 sm:px-4">
        <ul className="grid grid-cols-4 gap-y-5 sm:grid-cols-6 xl:grid-cols-12">
          {filas.map((f) => (
            <li key={f.productId} className="min-w-0">
              <Tabaco f={f} cada={cada} pxPerIn={pxPerIn} to={p(`catalogo/${f.productId}`)} />
            </li>
          ))}
        </ul>
        <p className="mt-4 text-center text-xs text-hero-tenue">
          {cada > 1 ? `Cada tabaco dibujado: hasta ${fmtNumber(cada)}. ` : ''}Días que da, al ritmo del último mes.
        </p>
      </div>
    </Section>
  );
}

function Tabaco({ f, cada, pxPerIn, to }: { f: FilaVitrina; cada: number; pxPerIn: number; to: string }) {
  const dias = textoDeDias(f);
  const agotado = f.estado === 'agotado';
  const etiqueta = [f.nombre, f.medida, f.capa].filter(Boolean).join(' ');
  return (
    <Link to={to} className="group block rounded-lg text-center" aria-label={`${etiqueta}: ${agotado ? 'se acabó' : `quedan ${f.quedanTexto}, para ${dias}`}`} data-estado={f.estado}>
      <span className="flex h-[126px] items-end justify-center border-b-[5px] border-brand sm:h-[178px]">
        <span className="transition-transform group-hover:-translate-y-0.5">
          <PilaDeTabacos {...f} cuantos={Math.ceil(f.quedan / cada)} pxPerIn={pxPerIn} />
        </span>
      </span>
      {/* Las cifras, primero: quedan alineadas aunque un nombre ocupe dos renglones. */}
      <span className={`tabular mt-2 block text-sm leading-tight font-bold ${f.estado === 'bien' ? 'text-hero-tinta' : 'text-anilla'}`}>{dias}</span>
      <span className="tabular block text-xs text-hero-tenue">{agotado ? '\u00a0' : f.quedanTexto}</span>
      <span className="mt-1.5 block px-1 text-[13px] leading-tight font-semibold text-hero-tinta">
        {f.nombre} <span className="tabular whitespace-nowrap">{f.medida}</span>
      </span>
      {f.capa ? <span className="block text-xs text-hero-tenue">{f.capa}</span> : null}
    </Link>
  );
}
