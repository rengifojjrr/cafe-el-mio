// Cualquier ruta que no existe dentro de /es o /en: 404 con el aspecto del sitio (../not-found.tsx).
import { notFound } from 'next/navigation';

export default function CatchAll() {
  notFound();
}
