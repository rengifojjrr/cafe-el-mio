// «Ayuda»: el botón de arriba. La hoja y la guía (Hoja.tsx, src/asistente/) se bajan al abrirla por primera vez y quedan
// guardadas para cuando no hay señal. La conversación vive aquí: sigue al cambiar de pantalla y se borra al salir.
import { CircleHelp } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { RolAyuda } from '../../asistente/conocimiento';
import { Button } from '../../ui/kit';
import type { Linea } from './Hoja';

const Hoja = lazy(() => import('./Hoja').then((m) => ({ default: m.Hoja })));

export function Asistente({ rol, pantalla = null, alIr }: { rol: RolAyuda; pantalla?: string | null; alIr?: (ruta: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [usada, setUsada] = useState(false);
  const [lineas, setLineas] = useState<Linea[]>([]);
  return (
    <>
      <Button
        variant="ghost"
        icon={CircleHelp}
        aria-label="Ayuda"
        data-testid="ayuda"
        onClick={() => {
          setUsada(true);
          setAbierto(true);
        }}
      />
      {usada ? (
        <Suspense fallback={null}>
          <Hoja rol={rol} pantalla={pantalla} alIr={alIr} abierto={abierto} cerrar={() => setAbierto(false)} lineas={lineas} setLineas={setLineas} />
        </Suspense>
      ) : null}
    </>
  );
}
