import { useEffect, useState } from 'react';
import { api, fechaHora } from '../api.js';
import { Error } from './comunes.jsx';
import Icono from './Icono.jsx';

// Versión 2: conectar el calendario del aula virtual con un enlace. RutaU lo revisa cada 6 horas
// y trae solas las entregas nuevas y los cambios de fecha.
export default function ConectarCalendario({ onListo }) {
  const [info, setInfo] = useState(null);
  const [url, setUrl] = useState('');
  const [cargando, setCargando] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const leer = () => api('/calendario').then(setInfo).catch(() => setInfo({}));
  useEffect(() => { leer(); }, []);

  const resumen = (r) => {
    const partes = [`${r.creadas} entrega${r.creadas === 1 ? '' : 's'} nueva${r.creadas === 1 ? '' : 's'}`];
    if (r.materiasNuevas) partes.push(`${r.materiasNuevas} materia${r.materiasNuevas === 1 ? '' : 's'}`);
    if (r.actualizadas) partes.push(`${r.actualizadas} fecha${r.actualizadas === 1 ? '' : 's'} actualizada${r.actualizadas === 1 ? '' : 's'}`);
    return partes.join(', ');
  };

  const conectar = async (e) => {
    e.preventDefault();
    setCargando(true); setError(''); setMsg('');
    try {
      const r = await api('/calendario', { method: 'POST', body: { url } });
      setMsg(`¡Conectado! Trajimos ${resumen(r)}.`);
      setUrl('');
      leer();
      onListo?.(r);
    } catch (err) { setError(err.message); } finally { setCargando(false); }
  };
  const sincronizar = async () => {
    setCargando(true); setError(''); setMsg('');
    try {
      const r = await api('/calendario/sincronizar', { method: 'POST' });
      setMsg(r.creadas || r.actualizadas ? `Listo: ${resumen(r)}.` : 'Tu calendario ya estaba al día.');
      leer();
      onListo?.(r);
    } catch (err) { setError(err.message); leer(); } finally { setCargando(false); }
  };
  const desconectar = async () => {
    if (!window.confirm('¿Desconectar el calendario? Las entregas que ya trajiste se quedan.')) return;
    await api('/calendario', { method: 'DELETE' });
    setMsg(''); leer();
  };

  if (!info) return null;

  if (info.url) {
    return (
      <div>
        <div className="calendario-conectado">
          <Icono nombre="enlace" />
          <span><b>Calendario conectado.</b> {info.sincronizado_en ? `Última revisión: ${fechaHora(info.sincronizado_en)}.` : ''} Se revisa solo cada 6 horas.</span>
        </div>
        {info.error && <p className="error" style={{ marginTop: 8 }}>La última revisión falló: {info.error}</p>}
        <div className="acciones izquierda">
          <button className="btn btn-pequeno" onClick={sincronizar} disabled={cargando}><Icono nombre="recargar" size={16} /> {cargando ? 'Revisando…' : 'Revisar ahora'}</button>
          <button className="btn btn-texto" onClick={desconectar}>Desconectar</button>
        </div>
        {msg && <p className="aviso aviso-ok">{msg}</p>}
        <Error msg={error} />
      </div>
    );
  }

  return (
    <form className="formulario" onSubmit={conectar}>
      <p>Pega el enlace del calendario de tu aula virtual una sola vez. RutaU trae tus materias y entregas, y cada 6 horas revisa si hay nuevas o si cambió alguna fecha.</p>
      <ol className="pasos-ayuda">
        <li><b>Canvas</b> (aula virtual del Poli y otras): <i>Calendario → Fuente del calendario</i> → copia el enlace.</li>
        <li><b>Moodle</b>: <i>Calendario → Exportar calendario → Obtener URL del calendario</i>.</li>
        <li><b>Google Calendar</b>: <i>Configuración del calendario → Dirección secreta en formato iCal</i>.</li>
      </ol>
      <label>Enlace del calendario
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… o webcal://…" inputMode="url" required />
      </label>
      <Error msg={error} />
      {msg && <p className="aviso aviso-ok">{msg}</p>}
      <button className="btn btn-primario" disabled={cargando || !url.trim()}><Icono nombre="enlace" size={18} /> {cargando ? 'Conectando…' : 'Conectar calendario'}</button>
    </form>
  );
}
