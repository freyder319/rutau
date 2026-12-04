import { useEffect, useState } from 'react';
import { estadoPush, activarPush, desactivarPush, pushSoportado, esIOS, instalada } from '../push.js';
import Icono from './Icono.jsx';

// Versión 2: activar o desactivar los avisos en este celular (Web Push).
export default function AvisosCelular({ compacto = false, onCambio }) {
  const [estado, setEstado] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const leer = () => estadoPush().then(setEstado).catch(() => setEstado({ soportado: false }));
  useEffect(() => { leer(); }, []);

  const activar = async () => {
    setTrabajando(true); setError(''); setMsg('');
    try {
      await activarPush();
      setMsg('¡Listo! Te enviamos una notificación de prueba a este dispositivo.');
      onCambio?.(true);
    } catch (e) { setError(e.message); } finally { setTrabajando(false); leer(); }
  };
  const desactivar = async () => {
    setTrabajando(true);
    await desactivarPush().catch(() => {});
    setTrabajando(false); setMsg('Desactivaste los avisos en este dispositivo.'); leer(); onCambio?.(false);
  };

  if (!estado) return null;
  const iosSinInstalar = esIOS() && !instalada();

  if (!pushSoportado() || iosSinInstalar) {
    return (
      <div className="tenue">
        {iosSinInstalar
          ? <>En iPhone, los avisos funcionan cuando instalas RutaU: toca <b>Compartir</b> → <b>Agregar a inicio</b> y abre RutaU desde ese ícono.</>
          : 'Este navegador no permite notificaciones. Prueba con Chrome en Android o en el computador. Igual verás los avisos en la campana.'}
      </div>
    );
  }

  return (
    <div>
      {!compacto && (
        <p className="estado-push"><span className={`punto ${estado.activo ? 'on' : ''}`} />
          {estado.activo ? 'Avisos activados en este dispositivo' : 'Avisos desactivados en este dispositivo'}</p>
      )}
      {estado.permiso === 'denied' && !estado.activo ? (
        <p className="tenue">Bloqueaste las notificaciones para RutaU. Actívalas desde el candado de la barra de direcciones o en los ajustes del navegador.</p>
      ) : estado.activo ? (
        !compacto && <button className="btn" onClick={desactivar} disabled={trabajando}>Desactivar en este dispositivo</button>
      ) : (
        <button className="btn btn-primario" onClick={activar} disabled={trabajando}>
          <Icono nombre="celular" size={18} /> {trabajando ? 'Activando…' : 'Activar avisos en este celular'}
        </button>
      )}
      {msg && <p className="aviso aviso-ok" style={{ marginTop: 10 }}>{msg}</p>}
      {error && <p className="error" style={{ marginTop: 10 }}>{error}</p>}
    </div>
  );
}
