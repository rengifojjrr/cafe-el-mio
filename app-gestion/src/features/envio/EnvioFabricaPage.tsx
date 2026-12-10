// #/envio/<código>: la lista de empaque que llena la fábrica por su enlace (migración tabaco_11), sin entrar al
// programa. No ve nada más: ni productos, ni precios, ni clientes, ni otros envíos.
import { TimerOff, XCircle } from 'lucide-react';
import { useParams } from 'react-router';
import { useAsync } from '../../app/hooks';
import { guardarEnvio, verEnvio } from '../../services/envio-fabrica';
import { Button, Loading } from '../../ui/kit';
import { errorText } from '../../ui/toast';
import { Aviso, Formulario, Marco, useTemaTabaco } from './formulario';

export function EnvioFabricaPage() {
  const { token = '' } = useParams();
  const envio = useAsync(() => verEnvio(token), [token]);
  useTemaTabaco();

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
    const vencido = d?.estado === 'vencido';
    const Icon = vencido ? TimerOff : XCircle;
    return (
      <Aviso titulo={vencido ? 'Este enlace venció' : d?.estado === 'anulado' ? 'Este enlace ya no está activo' : 'Este enlace no vale'} icon={<Icon className="mx-auto h-8 w-8 text-warn" aria-hidden />}>
        <p className="mt-2 text-muted">Pídele uno nuevo a quien te lo mandó.</p>
      </Aviso>
    );
  }
  return (
    <Formulario
      fuente={{ clave: `tabaco-envio-borrador:${token.slice(0, 16)}`, guardar: (i) => guardarEnvio(token, i), donde: 'con este mismo enlace' }}
      codigo={d.codigo ?? ''}
      para={d.para ?? ''}
      abierta={d.abierta !== false}
      lista={d.lista ?? null}
    />
  );
}

