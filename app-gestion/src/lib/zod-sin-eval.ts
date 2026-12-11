// Zod, para validar más rápido, prueba si puede armar funciones con `new Function` (eval). La política de
// contenido de la app no lo deja (docs/SEGURIDAD.md, punto 11) y cada prueba quedaba como un bloqueo en el
// navegador. Se le dice que no lo intente. Tiene que cargarse antes que cualquier esquema: es lo primero
// que importa main.tsx.
import { z } from 'zod';

z.config({ jitless: true });
