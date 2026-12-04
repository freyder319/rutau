import { useEffect, useRef, useState } from 'react';
import { evento } from '../api.js';
import Icono from './Icono.jsx';

// Versión 2: explicación corta de un término ("¿qué significa?") para que nadie se quede con la duda.
export const TERMINOS = {
  semaforo: {
    titulo: 'Semáforo',
    texto: 'Verde: vas al día. Amarillo: tienes bloques sin cumplir o la entrega vence en menos de 24 horas, pero todavía alcanzas. Rojo: las horas que faltan ya no caben en tu tiempo libre antes de la fecha límite.',
  },
  bloque: {
    titulo: 'Bloque de estudio',
    texto: 'Es un rato de tu tiempo libre (máximo 2 horas seguidas) que RutaU reservó para avanzar en una entrega. Cuando lo cumplas, márcalo.',
  },
  rotativo: {
    titulo: 'Turno rotativo',
    texto: 'Es cuando tu horario de trabajo cambia de una semana a otra. Si esta semana trabajas en un horario distinto al habitual, usa "Mi turno cambió" y RutaU reorganiza solo esa semana.',
  },
  checkin: {
    titulo: 'Check-in',
    texto: 'Es un repaso rápido de la semana: marcas qué bloques cumpliste y cuáles no. Con eso RutaU vuelve a repartir lo que te falta.',
  },
  habitual: {
    titulo: 'Horario habitual',
    texto: 'Son los turnos que se repiten todas las semanas. RutaU nunca pone bloques de estudio encima de ellos ni en los 30 minutos de descanso después.',
  },
  esfuerzo: {
    titulo: 'Horas de la entrega',
    texto: 'Es el tiempo total que crees que necesitas. Pequeña ≈ 2 h, mediana ≈ 4 h y grande ≈ 8 h, pero puedes poner el número exacto.',
  },
  apoyos: {
    titulo: 'Apoyos y bienestar',
    texto: 'Lugares a los que puedes acudir cuando el semáforo se pone en rojo: bienestar de tu universidad, prórrogas con el docente, monitorías y financiación.',
  },
};

export default function Ayuda({ termino }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  const t = TERMINOS[termino];
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);
  if (!t) return null;
  const abrir = () => { if (!abierto) evento('ayuda_abierta', { termino }); setAbierto(!abierto); };
  return (
    <span className="ayuda" ref={ref}>
      <button type="button" onClick={abrir} aria-label={`¿Qué es ${t.titulo}?`} aria-expanded={abierto}>
        <Icono nombre="ayuda" size={17} />
      </button>
      {abierto && <span className="ayuda-globo" role="tooltip"><b>{t.titulo}</b>{t.texto}</span>}
    </span>
  );
}
