import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, evento, DIAS_CORTOS, fechaHora } from '../api.js';
import FormTurno from '../components/FormTurno.jsx';
import FormEntrega from '../components/FormEntrega.jsx';
import ImportarICS from '../components/ImportarICS.jsx';
import ConectarCalendario from '../components/ConectarCalendario.jsx';
import Icono from '../components/Icono.jsx';
import Ayuda from '../components/Ayuda.jsx';

const PASOS = ['Tus materias', 'Tu horario de trabajo', 'Tus entregas'];

export default function Bienvenida() {
  const nav = useNavigate();
  const [paso, setPaso] = useState(0);
  const [materias, setMaterias] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [entregas, setEntregas] = useState([]);
  const [nombre, setNombre] = useState('');
  const [modoIcs, setModoIcs] = useState(false);
  const [carga, setCarga] = useState('aula'); // Versión 2: aula virtual (recomendado) o escribirlas

  const cargar = () => Promise.all([api('/materias'), api('/turnos'), api('/entregas')])
    .then(([m, t, e]) => { setMaterias(m); setTurnos(t.filter((x) => !x.semana)); setEntregas(e); });
  useEffect(() => { cargar(); }, []);

  // Versión 2: todas las materias de una vez (una por línea)
  const agregarMaterias = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    await api('/materias/lote', { method: 'POST', body: { texto: nombre } });
    setNombre('');
    cargar();
  };

  const terminar = async () => {
    await api('/plan/recalcular', { method: 'POST' });
    evento('onboarding_completo');
    nav('/semana');
  };

  const demo = async () => {
    await api('/demo/cargar', { method: 'POST' });
    nav('/semana');
  };

  return (
    <div className="bienvenida">
      <h1>Armemos tu primera semana</h1>
      <p className="tenue">Toma unos 5 minutos. Puedes cambiar todo después.</p>
      <ol className="pasos">
        {PASOS.map((p, i) => <li key={p} className={i === paso ? 'activo' : i < paso ? 'hecho' : ''}><span>{i + 1}</span>{p}</li>)}
      </ol>

      {paso === 0 && (
        <section className="tarjeta">
          <h3>¿Qué materias estás viendo este semestre?</h3>
          <div className="opciones-carga">
            <button type="button" className={`opcion-carga ${carga === 'aula' ? 'activa' : ''}`} onClick={() => setCarga('aula')}>
              <b><Icono nombre="enlace" size={18} /> Traerlas de mi aula virtual</b>
              <span className="tenue">Recomendado. Trae tus materias y tus entregas con fechas, y se actualiza solo.</span>
            </button>
            <button type="button" className={`opcion-carga ${carga === 'escribir' ? 'activa' : ''}`} onClick={() => setCarga('escribir')}>
              <b><Icono nombre="editar" size={18} /> Escribirlas</b>
              <span className="tenue">Escribe o pega todas tus materias de una vez, una por línea.</span>
            </button>
          </div>
          {carga === 'aula' && <ConectarCalendario onListo={cargar} />}
          {carga === 'escribir' && (
            <form onSubmit={agregarMaterias} className="formulario">
              <textarea className="textarea-materias" value={nombre} onChange={(e) => setNombre(e.target.value)}
                placeholder={'Cálculo I\nFundamentos de Programación\nInglés II'} />
              <button className="btn btn-primario" disabled={!nombre.trim()}><Icono nombre="mas_circulo" size={18} /> Agregar materias</button>
            </form>
          )}
          <div className="chips-materias">
            {materias.map((m) => <span key={m.id} className="chip-materia" style={{ '--c': m.color }}>{m.nombre}</span>)}
          </div>
          <div className="acciones">
            <button className="btn btn-texto" onClick={demo}>Prefiero ver un ejemplo</button>
            <button className="btn btn-primario" onClick={() => setPaso(1)} disabled={!materias.length}>Siguiente</button>
          </div>
        </section>
      )}

      {paso === 1 && (
        <section className="tarjeta">
          <h3>¿Cuándo trabajas? <Ayuda termino="habitual" /></h3>
          <p className="tenue">Agrega los turnos que se repiten cada semana. Si te cambian el turno alguna semana (turno rotativo), después lo ajustas en Horario con "Mi turno cambió".</p>
          <FormTurno onGuardado={cargar} />
          {turnos.length > 0 && (
            <ul className="lista-simple">
              {turnos.map((t) => (
                <li key={t.id}><b>{DIAS_CORTOS[t.dia_semana - 1]}</b> {t.hora_inicio} – {t.hora_fin} · {t.tipo === 'trabajo' ? 'Trabajo' : t.descripcion || 'Bloqueado'}</li>
              ))}
            </ul>
          )}
          <div className="acciones">
            <button className="btn" onClick={() => setPaso(0)}>Atrás</button>
            <button className="btn btn-primario" onClick={() => setPaso(2)} disabled={!turnos.some((t) => t.tipo === 'trabajo')}>Siguiente</button>
          </div>
        </section>
      )}

      {paso === 2 && (
        <section className="tarjeta">
          <h3>¿Qué tienes que entregar?</h3>
          {entregas.length > 0 && <p className="tenue">Ya tienes {entregas.length} entrega{entregas.length === 1 ? '' : 's'}. Puedes agregar las que falten o generar tu plan.</p>}
          <div className="segmentado">
            <button className={!modoIcs ? 'activo' : ''} onClick={() => setModoIcs(false)}>Escribirlas</button>
            <button className={modoIcs ? 'activo' : ''} onClick={() => setModoIcs(true)}>Traer de mi aula virtual</button>
          </div>
          {modoIcs
            ? <ImportarICS onListo={() => { setModoIcs(false); cargar(); }} />
            : <FormEntrega key={entregas.length} materias={materias} onGuardado={cargar} />}
          {entregas.length > 0 && (
            <ul className="lista-simple">
              {entregas.map((e) => <li key={e.id}><b>{e.titulo}</b> · {e.materia || 'Sin materia'} · {fechaHora(e.fecha_limite)}</li>)}
            </ul>
          )}
          <div className="acciones">
            <button className="btn" onClick={() => setPaso(1)}>Atrás</button>
            <button className="btn btn-coral" onClick={terminar} disabled={!entregas.length}><Icono nombre="rayo" size={18} /> Generar mi plan</button>
          </div>
        </section>
      )}
    </div>
  );
}
