import { useEffect, useState } from 'react';
import { evento, PLANES_PREMIUM } from '../api.js';
import { Modal } from './comunes.jsx';
import Icono from './Icono.jsx';

// Prueba de humo de la hipótesis H5, versión 2. En la versión 1 nadie hizo clic con $7.900 al mes,
// así que la oferta cambió: 30 días gratis, un plan por semestre más barato y la pregunta de qué función interesa.
const FUNCIONES = [
  ['whatsapp', 'Recordatorios por WhatsApp'],
  ['estadisticas', 'Estadísticas del semestre'],
  ['varias_semanas', 'Plan de varias semanas'],
  ['resumen_diario', 'Resumen diario de qué estudiar'],
];

export default function PremiumModal({ onClose }) {
  const [plan, setPlan] = useState('semestral');
  const [paso, setPaso] = useState('oferta');
  const [interes, setInteres] = useState('');
  useEffect(() => { evento('premium_vista', { version: 2 }); }, []);

  const quiero = () => {
    evento('premium_click', { version: 2, plan, precio: PLANES_PREMIUM[plan].precio });
    setPaso('gracias');
  };
  const elegir = (f) => {
    setInteres(f);
    evento('premium_interes', { version: 2, funcion: f });
  };

  return (
    <Modal titulo="RutaU Premium" onClose={onClose} ancho={480}>
      {paso === 'oferta' ? (
        <div className="premium">
          <p className="precio"><b>30 días gratis</b></p>
          <p className="tenue">Pruébalo un mes sin pagar. Después eliges si sigues y cómo pagar.</p>
          <div className="planes">
            {Object.entries(PLANES_PREMIUM).map(([k, p]) => (
              <button key={k} type="button" className={`plan ${plan === k ? 'activo' : ''}`} onClick={() => setPlan(k)}>
                {p.insignia && <span className="insignia">{p.insignia}</span>}
                <span>{p.nombre}</span>
                <b>${p.precio}</b>
                <small className="tenue">{p.detalle}</small>
              </button>
            ))}
          </div>
          <ul className="lista-check">
            <li><Icono nombre="checkin" size={16} /> Recordatorios por WhatsApp además del celular y el correo</li>
            <li><Icono nombre="checkin" size={16} /> Estadísticas de avance de todo el semestre</li>
            <li><Icono nombre="checkin" size={16} /> Plan de varias semanas para parciales y proyectos</li>
            <li><Icono nombre="checkin" size={16} /> Resumen cada mañana de qué estudiar hoy</li>
          </ul>
          <p className="tenue" style={{ fontSize: '.85rem' }}>Lo de hoy sigue siendo gratis: plan semanal, semáforo, avisos y calendario del aula virtual.</p>
          <button className="btn btn-primario ancho" onClick={quiero}><Icono nombre="estrella" size={18} /> Quiero mis 30 días gratis</button>
        </div>
      ) : (
        <div className="premium">
          <h4>¡Gracias! Te avisaremos cuando abramos la prueba gratis.</h4>
          <p>RutaU Premium todavía está en construcción y no se hizo ningún cobro. Tu respuesta nos ayuda a decidir qué construir primero.</p>
          <p><b>¿Qué función te interesa más?</b></p>
          <div className="chips-interes">
            {FUNCIONES.map(([k, t]) => <button key={k} type="button" className={interes === k ? 'activo' : ''} onClick={() => elegir(k)}>{t}</button>)}
          </div>
          <button className="btn ancho" onClick={onClose}>{interes ? 'Listo' : 'Volver'}</button>
        </div>
      )}
    </Modal>
  );
}
