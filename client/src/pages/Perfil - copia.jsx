import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api, evento } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Error } from '../components/comunes.jsx';
import { temaGuardado, guardarTema } from '../tema.js';
import AvisosCelular from '../components/AvisosCelular.jsx';
import ConectarCalendario from '../components/ConectarCalendario.jsx';
import Tutorial from '../components/Tutorial.jsx';
import Icono from '../components/Icono.jsx';

export default function Perfil() {
  const { usuario, setUsuario, salir, correoActivo } = useAuth();
  const [tema, setTema] = useState(temaGuardado());
  const [tutorial, setTutorial] = useState(false);
  const elegirTema = (t) => { setTema(t); guardarTema(t); evento('tema_cambiado', { tema: t, desde: 'perfil' }); };
  const reenviar = async () => {
    setError('');
    try { await api('/auth/verificacion/reenviar', { method: 'POST' }); setMsg('Te enviamos el correo de confirmación. Revisa también spam.'); }
    catch (err) { setError(err.message); }
  };
  const nav = useNavigate();
  const [f, setF] = useState({
    nombre: usuario.nombre, institucion: usuario.institucion || '', programa: usuario.programa || '',
    semestre: usuario.semestre || '', recordatorios_correo: usuario.recordatorios_correo,
  });
  const [msg, setMsg] = useState('');
  // El resultado del recordatorio de prueba se muestra junto al botón (antes salía arriba y no se veía)
  const [prueba, setPrueba] = useState({ estado: '', texto: '' });
  const [error, setError] = useState('');

  const guardar = async (e) => {
    e.preventDefault(); setError('');
    try {
      const r = await api('/auth/preferencias', { method: 'PUT', body: { ...f, semestre: Number(f.semestre) || null } });
      setUsuario(r.usuario); setMsg('Datos guardados.');
    } catch (err) { setError(err.message); }
  };
  const enviarPrueba = async () => {
    setPrueba({ estado: 'enviando', texto: '' });
    try {
      const r = await api('/notificaciones/prueba', { method: 'POST' });
      if (!r.ok) return setPrueba({ estado: 'sin_entregas', texto: r.motivo });
      const canales = ['la campana', r.push ? 'tu celular' : null, r.correo ? 'tu correo' : null].filter(Boolean);
      setPrueba({ estado: 'ok', texto: `Listo: te enviamos un recordatorio de prueba a ${canales.join(', ').replace(/, ([^,]*)$/, ' y $1')}.` });
    } catch (err) {
      setPrueba({ estado: 'error', texto: err.message });
    }
  };

  const demo = async () => {
    if (!window.confirm('Esto reemplaza tus materias, turnos y entregas por datos de ejemplo. ¿Continuar?')) return;
    await api('/demo/cargar', { method: 'POST' });
    nav('/semana');
  };

  return (
    <div className="pagina">
      <div className="cabecera-pagina"><div><h1>Mi perfil</h1>
        <p className="tenue">{usuario.correo}
          {!usuario.es_invitado && (usuario.correo_verificado
            ? <span className="chip chip-verde" style={{ marginLeft: 8 }}><span className="punto" />Correo confirmado</span>
            : <span className="chip chip-amarillo" style={{ marginLeft: 8 }}><span className="punto" />Sin confirmar</span>)}
        </p></div></div>
      {msg && <div className="aviso aviso-ok">{msg}</div>}
      <div className="dos-columnas">
        <section className="tarjeta">
          <h3>Tus datos</h3>
          <form className="formulario" onSubmit={guardar}>
            <label>Nombre<input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></label>
            <label>Institución<input value={f.institucion} onChange={(e) => setF({ ...f, institucion: e.target.value })} /></label>
            <div className="fila-2">
              <label>Programa<input value={f.programa} onChange={(e) => setF({ ...f, programa: e.target.value })} /></label>
              <label>Semestre<input type="number" min="1" max="12" value={f.semestre} onChange={(e) => setF({ ...f, semestre: e.target.value })} /></label>
            </div>
            <label className="check">
              <input type="checkbox" checked={f.recordatorios_correo} onChange={(e) => setF({ ...f, recordatorios_correo: e.target.checked })} />
              <span>Quiero recibir los recordatorios de 72 y 24 horas también por correo.</span>
            </label>
            {!usuario.es_invitado && !usuario.correo_verificado && correoActivo && (
              <p className="tenue">Los recordatorios por correo llegan cuando confirmas tu correo. <button type="button" className="btn btn-texto" onClick={reenviar}>Reenviar correo de confirmación</button></p>
            )}
            <Error msg={error} />
            <button className="btn btn-primario">Guardar</button>
          </form>
        </section>
        <section className="tarjeta">
          <h3>Avisos en el celular <span className="etiqueta-nueva">Nuevo</span></h3>
          <p className="tenue">Recibe los recordatorios de 72 y 24 horas como notificación, aunque no tengas RutaU abierta.</p>
          <AvisosCelular />
        </section>
        <section className="tarjeta">
          <h3>Calendario del aula virtual <span className="etiqueta-nueva">Nuevo</span></h3>
          <ConectarCalendario />
        </section>
        <section className="tarjeta">
          <h3>Apariencia <span className="etiqueta-nueva">Nuevo</span></h3>
          <div className="opciones-tema segmentado">
            <button className={tema === 'claro' ? 'activo' : ''} onClick={() => elegirTema('claro')}><Icono nombre="sol" size={16} /> Claro</button>
            <button className={tema === 'oscuro' ? 'activo' : ''} onClick={() => elegirTema('oscuro')}><Icono nombre="luna" size={16} /> Oscuro</button>
            <button className={tema === 'auto' ? 'activo' : ''} onClick={() => elegirTema('auto')}>Automático</button>
          </div>
          <p className="tenue" style={{ marginTop: 8 }}>Automático usa el mismo modo que tu celular o computador.</p>
        </section>
        <section className="tarjeta">
          <h3>Herramientas</h3>
          <p className="tenue">Envía un recordatorio de prueba de tu entrega más próxima para ver cómo llegan los avisos.</p>
          <button className="btn" onClick={enviarPrueba} disabled={prueba.estado === 'enviando'}>
            {prueba.estado === 'enviando' ? 'Enviando…' : 'Enviar recordatorio de prueba'}
          </button>
          {prueba.estado === 'ok' && <p className="aviso aviso-ok" style={{ marginTop: 10 }}>{prueba.texto}</p>}
          {prueba.estado === 'sin_entregas' && (
            <p className="aviso aviso-checkin" style={{ marginTop: 10 }}>
              Para probar el aviso necesitas al menos una entrega pendiente. <Link to="/entregas">Agrega una entrega</Link> y vuelve a intentarlo.
            </p>
          )}
          {prueba.estado === 'error' && <p className="error" style={{ marginTop: 10 }}>{prueba.texto}</p>}
          <hr />
          <p className="tenue">¿Quieres repasar cómo funciona RutaU?</p>
          <button className="btn" onClick={() => { evento('tutorial_abierto', { desde: 'perfil' }); setTutorial(true); }}><Icono nombre="libro" size={18} /> Ver tutorial</button>
          <hr />
          <p className="tenue">¿Quieres ver cómo funciona RutaU con un semestre de ejemplo?</p>
          <button className="btn" onClick={demo}>Cargar datos de ejemplo</button>
          <hr />
          <button className="btn btn-texto" onClick={() => { salir(); nav('/'); }}>Cerrar sesión</button>
        </section>
      </div>
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
    </div>
  );
}
