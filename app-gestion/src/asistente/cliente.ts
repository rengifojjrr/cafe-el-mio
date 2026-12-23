// Preguntarle al asistente. Con señal contesta la función del servidor (tabaco-asistente), que no ve datos de la
// empresa; sin señal, sin cupo o si la IA no puede, contesta la guía que trae la app: nadie se queda sin respuesta.
import { funcionDeBorde, SinConexion } from '../servidor/cliente';
import { buscar, MINIMO_CON_IA } from './buscar';
import { fichasDe } from './conocimiento';

export interface Turno {
  rol: 'yo' | 'bot';
  texto: string;
}
export interface Respuesta {
  texto: string;
  /** La ruta del menú a la que conviene ir («» = Inicio), o `null`. */
  ir: string | null;
  /** Una aclaración chica debajo de la respuesta. */
  nota?: string;
}

export const MAX_PREGUNTA = 600;
const MAX_TURNOS = 11;
const PLAZO_MS = 45_000;

/** Lo que dice la guía de la app, sin servidor. */
export function deLaGuia(rol: string, pregunta: string): Respuesta {
  const [f] = buscar(fichasDe(rol), pregunta, 1);
  if (f) return { texto: f.texto, ir: f.ir };
  return {
    texto: `No encontré eso en la guía. Prueba con otras palabras, por ejemplo el nombre de la pantalla o del botón.${rol === 'admin' ? '' : ' Si no, pregúntale a Administración.'}`,
    ir: null,
  };
}

const NOTAS: Record<string, string> = {
  tope: 'Ya hiciste muchas preguntas por hoy: esto lo dice la guía de la app. Mañana vuelve el asistente.',
  lleno: 'El asistente ya contestó todas las que podía por hoy: esto lo dice la guía de la app.',
};

export async function preguntar(rol: string, conversacion: Turno[], pantalla: string | null): Promise<Respuesta> {
  const pregunta = conversacion.at(-1)?.texto ?? '';
  let turnos = conversacion.slice(-MAX_TURNOS);
  while (turnos.length && turnos[0]!.rol !== 'yo') turnos = turnos.slice(1);
  // «¿Y después?» sola no dice nada: se busca también con la pregunta de antes.
  const antes = conversacion.filter((t) => t.rol === 'yo').at(-2)?.texto ?? '';
  const mias = fichasDe(rol);
  const fichas = [...new Set([...buscar(mias, pregunta, 4, MINIMO_CON_IA), ...buscar(mias, `${antes} ${pregunta}`, 2, MINIMO_CON_IA)].map((f) => f.id))].slice(0, 5);
  let nota = 'El asistente no pudo contestar ahora: esto lo dice la guía de la app.';
  try {
    const r = await funcionDeBorde<{ ok?: boolean; texto?: unknown; ir?: unknown; motivo?: string; restantes?: unknown }>(
      'tabaco-asistente',
      { turnos: turnos.map(({ rol: r2, texto }) => ({ rol: r2, texto: texto.slice(0, r2 === 'yo' ? MAX_PREGUNTA : 3000) })), fichas, pantalla },
      PLAZO_MS,
    );
    if (r.ok && typeof r.texto === 'string' && r.texto) {
      const n = r.restantes;
      return {
        texto: r.texto,
        ir: typeof r.ir === 'string' ? r.ir : null,
        ...(typeof n === 'number' && n <= 5 ? { nota: n === 1 ? 'Te queda 1 pregunta hoy.' : `Te quedan ${n} preguntas hoy.` } : {}),
      };
    }
    nota = NOTAS[r.motivo ?? ''] ?? nota;
  } catch (e) {
    if (e instanceof SinConexion) nota = 'Estás sin señal: esto lo dice la guía de la app.';
  }
  return { ...deLaGuia(rol, pregunta), nota };
}
