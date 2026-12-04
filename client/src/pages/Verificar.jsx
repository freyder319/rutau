import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Logo } from '../components/Layout.jsx';

// Versión 2: página a la que llega el enlace del correo de confirmación.
export default function Verificar() {
  const [params] = useSearchParams();
  const { usuario, setUsuario } = useAuth();
  const [estado, setEstado] = useState({ cargando: true });

  useEffect(() => {
    api('/auth/verificar', { method: 'POST', body: { token: params.get('token') || '' } })
      .then((r) => {
        setEstado({ ok: true, correo: r.correo });
        if (usuario) setUsuario({ ...usuario, correo_verificado: true });
      })
      .catch((e) => setEstado({ error: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="acceso">
      <div className="acceso-tarjeta tarjeta">
        <Logo />
        {estado.cargando && <p>Confirmando tu correo…</p>}
        {estado.ok && (
          <>
            <h2>¡Correo confirmado!</h2>
            <p>Desde ahora te enviaremos a <b>{estado.correo}</b> los recordatorios de 72 y 24 horas antes de cada entrega.</p>
            <Link className="btn btn-primario ancho" to={usuario ? '/semana' : '/ingresar'}>{usuario ? 'Ir a mi semana' : 'Iniciar sesión'}</Link>
          </>
        )}
        {estado.error && (
          <>
            <h2>No pudimos confirmar tu correo</h2>
            <p className="error">{estado.error}</p>
            <Link className="btn ancho" to={usuario ? '/perfil' : '/ingresar'}>{usuario ? 'Ir a Mi perfil' : 'Iniciar sesión'}</Link>
          </>
        )}
      </div>
    </div>
  );
}
