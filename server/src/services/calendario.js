// Importación y sincronización del calendario del aula virtual (Canvas, Moodle, Google Calendar).
// En la versión 2 el estudiante pega el enlace del calendario una sola vez y RutaU lo actualiza solo.
import dns from 'node:dns/promises';
import net from 'node:net';
import { query, registrarEvento } from '../db.js';
import { HORAS_POR_ESFUERZO } from './planner.js';
import { leerICS } from './ics.js';

export const PALETA = ['#1E9BD7', '#E07A5F', '#2A9D8F', '#8E7CC3', '#F4A261', '#264653', '#E76F51', '#6A994E'];
const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Crea las entregas nuevas y, si `actualizar` es verdadero, mueve la fecha de las que ya existían
 * y siguen pendientes cuando el docente la cambió en el aula virtual.
 */
const HORIZONTE_DIAS = 150; // solo lo que vence en el semestre en curso (unos 5 meses)

/** Deja solo las actividades que vencen dentro del semestre, para no llenar el plan con eventos lejanos. */
export const delSemestre = (items, ahora = new Date()) =>
  items.filter((it) => new Date(it.fecha_limite) <= new Date(ahora.getTime() + HORIZONTE_DIAS * 864e5)).slice(0, 150);

export async function importarItems(uid, items, { actualizar = false } = {}) {
  const materias = Object.fromEntries((await query('SELECT id, nombre FROM materias WHERE usuario_id=$1', [uid]))
    .rows.map((m) => [m.nombre.toLowerCase(), m.id]));
  let creadas = 0;
  let actualizadas = 0;
  let materiasNuevas = 0;
  for (const it of items.slice(0, 300)) {
    if (!it?.titulo?.trim() || !it.fecha_limite || Number.isNaN(new Date(it.fecha_limite).getTime())) continue;
    const uidIcs = String(it.uid || `${it.titulo}-${it.fecha_limite}`).slice(0, 255);
    const dup = await query('SELECT id, fecha_limite, estado FROM entregas WHERE usuario_id=$1 AND uid_ics=$2', [uid, uidIcs]);
    if (dup.rowCount) {
      const e = dup.rows[0];
      if (actualizar && e.estado === 'pendiente' && new Date(e.fecha_limite).getTime() !== new Date(it.fecha_limite).getTime()) {
        await query('UPDATE entregas SET fecha_limite=$2 WHERE id=$1', [e.id, it.fecha_limite]);
        actualizadas++;
      }
      continue;
    }
    let materiaId = null;
    if (it.materia) {
      const k = it.materia.toLowerCase();
      if (!materias[k]) {
        const n = Object.keys(materias).length;
        const m = await query('INSERT INTO materias(usuario_id, nombre, color) VALUES ($1,$2,$3) RETURNING id',
          [uid, it.materia.slice(0, 120), PALETA[n % PALETA.length]]);
        materias[k] = m.rows[0].id;
        materiasNuevas++;
      }
      materiaId = materias[k];
    }
    const esfuerzo = HORAS_POR_ESFUERZO[it.esfuerzo] ? it.esfuerzo : 'mediana';
    await query(
      `INSERT INTO entregas(usuario_id, materia_id, titulo, tipo, fecha_limite, esfuerzo, horas_estimadas, origen, uid_ics)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'ics',$8)`,
      [uid, materiaId, it.titulo.slice(0, 200), it.tipo || 'tarea', it.fecha_limite, esfuerzo, HORAS_POR_ESFUERZO[esfuerzo], uidIcs]);
    creadas++;
  }
  return { creadas, actualizadas, materiasNuevas };
}

// ---------- Descarga segura del calendario ----------
function ipPrivada(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const x = ip.toLowerCase();
  return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80')
    || (x.startsWith('::ffff:') && ipPrivada(x.slice(7)));
}

/** Valida el enlace: solo https y solo servidores públicos (evita que se use RutaU para leer redes internas). */
export async function validarURL(texto) {
  let url;
  try {
    url = new URL(String(texto || '').trim().replace(/^webcal:\/\//i, 'https://'));
  } catch {
    throw new Error('El enlace no es válido.');
  }
  if (url.protocol !== 'https:') throw new Error('El enlace debe empezar por https:// o webcal://');
  if (url.username || url.password) throw new Error('El enlace no es válido.');
  if (process.env.ICS_PERMITIR_PRIVADAS === 'true') return url; // solo para pruebas locales
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const ips = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (!ips.length) throw new Error('No encontramos ese servidor. Revisa el enlace.');
  if (ips.some((d) => ipPrivada(d.address))) throw new Error('Ese enlace no está permitido.');
  return url;
}

/** Descarga el calendario (máximo 2 MB, 15 s, hasta 3 redirecciones validadas). */
export async function descargarICS(texto, { fetcher = fetch } = {}) {
  let url = await validarURL(texto);
  for (let i = 0; i < 4; i++) {
    let r;
    try {
      r = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { Accept: 'text/calendar, */*' } });
    } catch {
      throw new Error('No pudimos descargar el calendario. Revisa que el enlace esté completo y vuelve a intentarlo.');
    }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      url = await validarURL(new URL(r.headers.get('location'), url).toString());
      continue;
    }
    if (!r.ok) throw new Error(`El aula virtual respondió con un error (${r.status}). Revisa que el enlace siga vigente.`);
    const largo = Number(r.headers.get('content-length') || 0);
    if (largo > MAX_BYTES) throw new Error('El calendario es demasiado grande.');
    const txt = await r.text();
    if (txt.length > MAX_BYTES) throw new Error('El calendario es demasiado grande.');
    if (!txt.includes('BEGIN:VCALENDAR')) throw new Error('El enlace no devolvió un calendario (.ics).');
    return txt;
  }
  throw new Error('Demasiadas redirecciones.');
}

/** Sincroniza el calendario guardado de un usuario. */
export async function sincronizarUsuario(uid, { fetcher } = {}) {
  const { rows } = await query('SELECT ics_url FROM usuarios WHERE id=$1', [uid]);
  const enlace = rows[0]?.ics_url;
  if (!enlace) return null;
  try {
    const items = delSemestre(leerICS(await descargarICS(enlace, { fetcher })));
    const r = await importarItems(uid, items, { actualizar: true });
    await query('UPDATE usuarios SET ics_sincronizado_en=NOW(), ics_error=NULL WHERE id=$1', [uid]);
    return r;
  } catch (e) {
    await query('UPDATE usuarios SET ics_error=$2 WHERE id=$1', [uid, e.message.slice(0, 300)]);
    throw e;
  }
}

/** Sincronización automática de todos los calendarios (se ejecuta cada 6 horas). */
export async function sincronizarTodos() {
  const { rows } = await query('SELECT id FROM usuarios WHERE ics_url IS NOT NULL');
  let total = 0;
  for (const u of rows) {
    try {
      const r = await sincronizarUsuario(u.id);
      if (r && (r.creadas || r.actualizadas)) {
        total += r.creadas + r.actualizadas;
        await registrarEvento(u.id, 'calendario_sincronizado', { ...r, automatico: true });
      }
    } catch { /* el error queda guardado en ics_error */ }
  }
  return total;
}
