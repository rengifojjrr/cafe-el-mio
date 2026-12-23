// Función de borde `tabaco-asistente` (ver nucleo.ts). Se publica sin la comprobación de sesión de la puerta: la
// sesión la comprueba la base en cada pregunta.
//
// La clave de la IA (Groq, plan gratis) es un secreto del proyecto: TABACO_GROQ_KEY si existe; si no, GROQ_API_KEY, la
// que ya usan los asistentes de las otras apps del dueño (23/12/2026: «deberíamos utilizarlo como ya está»). Comparten el
// cupo gratis: por eso hay tope de preguntas al día en la base.
import { crearAsistente, crearIaGroq } from './nucleo.ts';

const clave = Deno.env.get('TABACO_GROQ_KEY') || Deno.env.get('GROQ_API_KEY') || '';

Deno.serve(
  crearAsistente({
    base: Deno.env.get('SUPABASE_URL')!,
    llave: Deno.env.get('SUPABASE_ANON_KEY')!,
    guia: 'https://rengifojjrr.github.io/cafe-el-mio/gestion/asistente.json',
    origenes: ['https://rengifojjrr.github.io', 'http://localhost:5173', 'http://localhost:4173'],
    ia: clave.startsWith('gsk_') ? crearIaGroq(clave) : null,
  }),
);
