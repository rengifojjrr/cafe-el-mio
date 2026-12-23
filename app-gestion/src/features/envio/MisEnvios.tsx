// #/fabrica: lo que ve la cuenta de la fábrica (migración tabaco_12). Entra con su correo y su contraseña
// y ve solo las importaciones abiertas (de su proveedor, si Administración la ató a uno): el código, el
// estado y la fecha estimada. En cada una llena su lista de empaque con el mismo formulario del enlace.
// No baja nada más del programa: ni productos, ni precios, ni clientes.
import { ArrowLeft, ClipboardList, LogIn, LogOut, PackageOpen, RefreshCw, XCircle } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useAsync } from '../../app/hooks';
import { fmtDate, fmtDateTime } from '../../lib/time';
import { cerrarSesion } from '../../services/acceso';
import { type EnvioDeLaFabrica, guardarMiEnvio, misEnvios, verMiEnvio } from '../../services/envio-fabrica';
import { LineMark } from '../../ui/brand';
import { Button, ErrorBox, Loading, Pill } from '../../ui/kit';
import { errorText, useToast } from '../../ui/toast';
import { useSesionServidor } from '../acceso/hooks';
import { Aviso, Formulario, Marco, useTemaTabaco } from './formulario';
import { Asistente } from '../ayuda/Asistente';

const ESTADO: Record<string, string> = { produccion: 'En producción', transito: 'En tránsito', aduana: 'En aduana' };
const num = (n: number) => n.toLocaleString('es-US');

function SinSesion() {
  const nav = useNavigate();
  return (
    <Aviso titulo="Entra con tu cuenta">
      <p className="mt-2 text-muted">Para ver los envíos entra con tu correo y tu contraseña.</p>
      <Button variant="primary" className="mt-4" icon={LogIn} onClick={() => nav('/')}>
        Entrar
      </Button>
    </Aviso>
  );
}

function resumen(e: EnvioDeLaFabrica): string {
  const l = e.lista;
  if (!l) return 'Todavía sin lista.';
  const cuanto = `${num(l.bultos)} ${l.bultos === 1 ? 'bulto' : 'bultos'} · ${num(l.mazos)} mazos${l.tabacos ? ` · ${num(l.tabacos)} tabacos` : ''}`;
  return l.lista_en ? `Avisaste a Miami el ${fmtDateTime(l.lista_en)}: ${cuanto}.` : `Guardada a medias el ${fmtDateTime(l.guardada_en)}: ${cuanto}.`;
}

export function MisEnviosPage() {
  useTemaTabaco();
  const nav = useNavigate();
  const { push } = useToast();
  const sesion = useSesionServidor();
  const esFabrica = sesion?.cuenta?.rol === 'fabrica';
  const envios = useAsync(() => (esFabrica ? misEnvios() : Promise.resolve(null)), [esFabrica, sesion?.usuario.id]);
  if (!sesion) return <SinSesion />;
  if (!esFabrica) return <Navigate to="/" replace />;

  const salir = async () => {
    try {
      await cerrarSesion();
      nav('/', { replace: true });
    } catch (e) {
      push('error', errorText(e));
    }
  };
  const lista = envios.data ?? [];

  return (
    <Marco>
      {/* La marca y «Cerrar sesión» arriba, y el título debajo a todo el ancho: en el teléfono no cabían en una fila. */}
      <header className="mb-5">
        <div className="flex items-center justify-between gap-3">
          <LineMark line="tabaco" />
          <div className="ml-auto flex items-center gap-1">
            <Asistente rol="fabrica" />
            <Button variant="ghost" icon={LogOut} onClick={() => void salir()}>
              Cerrar sesión
            </Button>
          </div>
        </div>
        <h1 className="mt-4 font-display text-2xl font-semibold">Envíos a Miami</h1>
        <p className="text-muted">
          Hola {sesion.cuenta?.nombre || sesion.usuario.correo}: aquí llenas la lista de empaque de cada envío.
        </p>
      </header>

      {envios.error && !envios.data ? <ErrorBox error={envios.error} /> : null}
      {envios.loading && !envios.data ? <Loading rows={3} /> : null}
      {envios.data && lista.length === 0 ? (
        <div className="glass grid place-items-center gap-2 p-6 text-center">
          <PackageOpen className="h-8 w-8 text-muted" aria-hidden />
          <p className="text-muted">Ahora no hay envíos abiertos. Cuando Miami prepare uno, aparece aquí.</p>
        </div>
      ) : null}
      {lista.length ? (
        <ul className="grid gap-3" aria-label="Envíos">
          {lista.map((e) => (
            <li key={e.llegada} className="glass flex flex-wrap items-center gap-3 p-4" aria-label={`Envío ${e.codigo}`}>
              <span className="min-w-0 flex-1 basis-64">
                <span className="block font-bold text-ink">Envío {e.codigo}</span>
                <span className="block text-sm text-muted">
                  {ESTADO[e.estado] ?? e.estado}
                  {e.eta ? ` · llega el ${fmtDate(e.eta)}` : ''}
                </span>
                <span className="block text-sm text-ink">{resumen(e)}</span>
              </span>
              {e.lista?.lista_en ? <Pill tone="ok">Enviada</Pill> : e.lista ? <Pill tone="warn">A medias</Pill> : <Pill tone="info">Por llenar</Pill>}
              <Button variant={e.lista?.lista_en ? 'ghost' : 'primary'} icon={ClipboardList} onClick={() => nav(`/fabrica/${encodeURIComponent(e.llegada)}`)}>
                {e.lista ? 'Ver y corregir' : 'Llenar la lista'}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4">
        <Button variant="ghost" icon={RefreshCw} busy={envios.loading} onClick={envios.reload}>
          Actualizar
        </Button>
      </div>
    </Marco>
  );
}

export function MiEnvioPage() {
  useTemaTabaco();
  const { llegada = '' } = useParams();
  const nav = useNavigate();
  const sesion = useSesionServidor();
  const esFabrica = sesion?.cuenta?.rol === 'fabrica';
  const envio = useAsync(() => (esFabrica ? verMiEnvio(llegada) : Promise.resolve(null)), [llegada, esFabrica, sesion?.usuario.id]);
  if (!sesion) return <SinSesion />;
  if (!esFabrica) return <Navigate to="/" replace />;

  const volver = (
    <Button variant="ghost" className="mb-3" icon={ArrowLeft} onClick={() => nav('/fabrica')}>
      Mis envíos
    </Button>
  );
  const d = envio.data;
  if (envio.loading && !d) {
    return (
      <Marco>
        <Loading rows={4} />
      </Marco>
    );
  }
  if (envio.error && !d) {
    return (
      <Aviso titulo="No se pudo abrir la lista">
        <p className="mt-2 text-muted">{errorText(envio.error)}</p>
        <Button className="mt-4" onClick={envio.reload}>
          Probar otra vez
        </Button>
      </Aviso>
    );
  }
  if (!d || d.estado !== 'vigente') {
    return (
      <Aviso titulo="Este envío ya no está" icon={<XCircle className="mx-auto h-8 w-8 text-warn" aria-hidden />}>
        <p className="mt-2 text-muted">Vuelve a tus envíos: ahí están los que siguen abiertos.</p>
        <Button className="mt-4" icon={ArrowLeft} onClick={() => nav('/fabrica')}>
          Mis envíos
        </Button>
      </Aviso>
    );
  }
  return (
    <Formulario
      key={llegada}
      fuente={{
        clave: `tabaco-envio-borrador:cuenta:${sesion.usuario.id.slice(0, 8)}:${llegada.slice(0, 40)}`,
        guardar: (i) => guardarMiEnvio(llegada, i),
        donde: 'desde tu cuenta',
      }}
      codigo={d.codigo ?? ''}
      para={d.eta ? `llega el ${fmtDate(d.eta)}` : ''}
      abierta={d.abierta !== false}
      lista={d.lista ?? null}
      arriba={volver}
    />
  );
}
