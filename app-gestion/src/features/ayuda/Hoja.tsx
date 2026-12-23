// La hoja de «Ayuda» (se baja la primera vez que se abre): se pregunta cómo se usa la app. Contesta el asistente del servidor o, sin
// señal, la guía de la app (src/asistente/). No ve datos de la empresa ni cambia nada: explica y lleva a la pantalla.
import { ArrowRight, SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NAV } from '../../app/nav';
import { MAX_PREGUNTA, preguntar, type Respuesta, type Turno } from '../../asistente/cliente';
import type { RolAyuda } from '../../asistente/conocimiento';
import { Button, Sheet } from '../../ui/kit';

export const EJEMPLOS: Record<RolAyuda, string[]> = {
  admin: ['¿Qué tengo que hacer cada día?', '¿Cómo registro una venta en el almacén?', '¿Cómo anoto que un local me pagó?', '¿Cómo invito a un vendedor?', '¿Qué no debo tocar?'],
  direccion: ['¿Qué ve Dirección?', '¿Cómo entro al detalle de Tabaco?', '¿Dónde veo lo que se debe?', '¿Dónde está lo más vendido?'],
  seller: ['¿Qué hago cada día?', '¿Cómo registro una visita?', '¿Cómo pido producto para un local?', '¿Cuánto gano y cuándo cobro?', '¿Cómo registro una tienda nueva?'],
  store: ['¿Qué ve la cuenta de un local?', '¿Cómo entro si olvidé mi contraseña?'],
  fabrica: ['¿Cómo lleno la lista de empaque?', '¿Puedo subir mi Excel?', 'No me aparece un envío'],
};

export type Linea = Turno & Pick<Respuesta, 'nota'> & { ir?: string | null };

/** El nombre de la pantalla a la que lleva, solo si está en el menú de esa persona. */
function nombreDe(rol: RolAyuda, ir: string | null | undefined): string | null {
  if (ir === null || ir === undefined || rol === 'fabrica') return null;
  return NAV[rol === 'direccion' ? 'admin' : rol].find((i) => i.path === ir)?.label ?? null;
}

export interface HojaProps {
  rol: RolAyuda;
  pantalla: string | null;
  alIr?: (ruta: string) => void;
  abierto: boolean;
  cerrar: () => void;
  lineas: Linea[];
  setLineas: (l: Linea[]) => void;
}

export function Hoja({ rol, pantalla, alIr, abierto, cerrar, lineas, setLineas }: HojaProps) {
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const ultima = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    // La última pregunta queda arriba: la respuesta se lee desde el principio aunque sea larga.
    if (abierto && lineas.length) ultima.current?.scrollIntoView({ block: 'start' });
  }, [abierto, lineas]);

  const mandar = async (q: string) => {
    const limpio = q.trim().slice(0, MAX_PREGUNTA);
    if (!limpio || pensando) return;
    const conversacion: Linea[] = [...lineas, { rol: 'yo', texto: limpio }];
    setLineas(conversacion);
    setTexto('');
    setPensando(true);
    const r = await preguntar(rol, conversacion, pantalla);
    setLineas([...conversacion, { rol: 'bot', ...r }]);
    setPensando(false);
  };

  // En la computadora se escribe de una vez; en el teléfono no se abre el teclado encima de los ejemplos.
  const deUna = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

  return (
    <Sheet open={abierto} onClose={cerrar} title="¿En qué te ayudo?">
      <div {...(deUna ? {} : { 'data-autofocus': true })} tabIndex={-1} className="outline-none">
        <p className="text-muted">Pregúntame cómo se hace algo, dónde está o qué no tocar. No veo los datos de la empresa ni cambio nada.</p>
      </div>
      <div role="log" aria-live="polite" aria-label="Conversación con el asistente" className="mt-4 grid gap-3">
        {lineas.map((l, i) => {
          const nombre = l.rol === 'bot' && alIr ? nombreDe(rol, l.ir) : null;
          return l.rol === 'yo' ? (
            <p key={i} ref={i >= lineas.length - 2 ? ultima : undefined} className="scroll-mt-5 ml-8 justify-self-end rounded-2xl rounded-br-md bg-accent-soft px-4 py-2.5 whitespace-pre-line wrap-anywhere text-ink">
              {l.texto}
            </p>
          ) : (
            <div key={i} className="mr-4 grid justify-items-start gap-2" data-testid="respuesta">
              <p className="rounded-2xl rounded-bl-md border border-line bg-surface-2 px-4 py-3 whitespace-pre-line wrap-anywhere text-ink">{l.texto}</p>
              {l.nota ? <p className="px-1 text-sm text-muted">{l.nota}</p> : null}
              {nombre ? (
                <Button
                  icon={ArrowRight}
                  onClick={() => {
                    cerrar();
                    alIr!(l.ir!);
                  }}
                >
                  Ir a {nombre}
                </Button>
              ) : null}
            </div>
          );
        })}
        {pensando ? <p className="mr-4 justify-self-start rounded-2xl rounded-bl-md border border-line bg-surface-2 px-4 py-3 text-muted">Buscando…</p> : null}
      </div>
      {lineas.length === 0 ? (
        <ul className="mt-1 grid gap-2">
          {EJEMPLOS[rol].map((e) => (
            <li key={e}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center rounded-2xl border border-line bg-surface-2 px-4 py-2 text-left font-semibold hover:border-accent"
                onClick={() => void mandar(e)}
              >
                {e}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="sticky -bottom-5 -mx-5 mt-4 -mb-5 border-t border-line bg-surface px-5 pt-3 pb-5"
        onSubmit={(e) => {
          e.preventDefault();
          void mandar(texto);
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            className="input min-h-12 flex-1 resize-none"
            rows={texto.length > 60 ? 3 : 1}
            maxLength={MAX_PREGUNTA}
            aria-label="Tu pregunta"
            placeholder="Escribe tu pregunta"
            value={texto}
            {...(deUna ? { 'data-autofocus': true } : {})}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void mandar(texto);
              }
            }}
          />
          <Button type="submit" variant="primary" icon={SendHorizontal} disabled={!texto.trim() || pensando} aria-label="Preguntar" />
        </div>
        <p className="mt-2 text-sm text-muted">Es una IA y puede equivocarse. No escribas contraseñas ni números de tarjeta.</p>
      </form>
    </Sheet>
  );
}
