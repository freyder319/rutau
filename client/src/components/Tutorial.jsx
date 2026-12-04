import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Modal } from './comunes.jsx';
import Icono from './Icono.jsx';
import AvisosCelular from './AvisosCelular.jsx';

// Versión 2: tutorial de primer uso. Responde a lo que más costó en la validación:
// entender los términos (turno rotativo, semáforo, check-in) y saber por dónde empezar.
const PASOS = [
  {
    icono: 'rayo', titulo: 'Te damos la bienvenida a RutaU',
    texto: 'RutaU arma tu plan de estudio alrededor de tu trabajo y te avisa antes de que te atrases. Te mostramos lo básico en menos de un minuto.',
  },
  {
    icono: 'semana', titulo: 'Mi semana: tu plan',
    texto: 'Los bloques de colores son tus horas de estudio. RutaU los ubica solo en tu tiempo libre: nunca encima del trabajo ni en el descanso después del turno. Arriba verás qué hacer primero.',
  },
  {
    icono: 'horario', titulo: 'El semáforo',
    texto: 'Cada entrega tiene un color que te dice cómo vas:', semaforo: true,
  },
  {
    icono: 'recargar', titulo: 'Si te cambian el turno',
    texto: 'Registra en Horario tu horario habitual. Si una semana trabajas en otro horario (turno rotativo), toca "Mi turno cambió" y RutaU reorganiza solo esa semana.',
  },
  {
    icono: 'checkin', titulo: 'Check-in: cuéntanos cómo te fue',
    texto: 'Marca los bloques que cumpliste. Si no pudiste, no pasa nada: RutaU vuelve a repartir lo que falta. Y si el semáforo se pone en rojo, en Apoyos y bienestar encuentras a quién acudir.',
  },
  {
    icono: 'campana', titulo: 'Avisos a tiempo',
    texto: 'Te avisamos 72 y 24 horas antes de cada entrega en la campana, en tu correo confirmado y, si quieres, en tu celular.', push: true,
  },
];

export default function Tutorial({ onClose }) {
  const { setUsuario } = useAuth();
  const [i, setI] = useState(0);
  const p = PASOS[i];
  const ultimo = i === PASOS.length - 1;

  const cerrar = async (completo) => {
    try {
      const r = await api('/auth/tutorial', { method: 'POST', body: { completo, paso: i + 1 } });
      setUsuario(r.usuario);
    } catch { /* si falla, igual se cierra */ }
    onClose();
  };

  return (
    <Modal titulo={`Paso ${i + 1} de ${PASOS.length}`} onClose={() => cerrar(false)} ancho={440}>
      <div className="tutorial">
        <div className="tutorial-ilustracion"><Icono nombre={p.icono} size={34} /></div>
        <h3>{p.titulo}</h3>
        <p>{p.texto}</p>
        {p.semaforo && (
          <div className="tutorial-semaforo">
            <div><i style={{ background: 'var(--verde)' }} /><span><b>Verde:</b> vas al día.</span></div>
            <div><i style={{ background: 'var(--amarillo)' }} /><span><b>Amarillo:</b> tienes bloques sin cumplir o vence en menos de 24 h, pero todavía alcanzas.</span></div>
            <div><i style={{ background: 'var(--rojo)' }} /><span><b>Rojo:</b> lo que falta ya no cabe en tu tiempo libre. Mira las sugerencias.</span></div>
          </div>
        )}
        {p.push && <div style={{ margin: '12px 0' }}><AvisosCelular compacto /></div>}
        <div className="tutorial-puntos">{PASOS.map((_, k) => <span key={k} className={k === i ? 'activo' : ''} />)}</div>
        <div className="tutorial-acciones">
          {i > 0 ? <button className="btn" onClick={() => setI(i - 1)}>Atrás</button> : <button className="btn btn-texto" onClick={() => cerrar(false)}>Saltar</button>}
          {ultimo
            ? <button className="btn btn-coral" onClick={() => cerrar(true)}>¡Empezar!</button>
            : <button className="btn btn-primario" onClick={() => setI(i + 1)}>Siguiente</button>}
        </div>
      </div>
    </Modal>
  );
}
