// Materias, turnos laborales y entregas
import { Router } from 'express';
import { query, registrarEvento } from '../db.js';
import { HORAS_POR_ESFUERZO } from '../services/planner.js';
import { leerICS } from '../services/ics.js';
import { lunesDe, desdeISO, fechaISO, sumarDias } from '../services/tiempo.js';
import { PALETA, importarItems, descargarICS, sincronizarUsuario, delSemestre } from '../services/calendario.js';
import { turnosDelDia, intervaloDeTurno } from '../services/planner.js';

const r = Router();
const HORA_RE = /^\d{2}:\d{2}(:\d{2})?$/;

// ---------- Materias ----------
r.get('/materias', async (req, res) => {
  const { rows } = await query('SELECT * FROM materias WHERE usuario_id=$1 ORDER BY nombre', [req.usuario.id]);
  res.json(rows);
});

r.post('/materias', async (req, res) => {
  const { nombre, color } = req.body || {};
  if (!nombre?.trim()) return res.status(400).json({ error: 'Escribe el nombre de la materia.' });
  const n = await query('SELECT COUNT(*)::int AS n FROM materias WHERE usuario_id=$1', [req.usuario.id]);
  const { rows } = await query('INSERT INTO materias(usuario_id, nombre, color) VALUES ($1,$2,$3) RETURNING *',
    [req.usuario.id, nombre.trim().slice(0, 120), color || PALETA[n.rows[0].n % PALETA.length]]);
  res.status(201).json(rows[0]);
});

// Versión 2: cargar varias materias de una vez (una por línea o separadas por coma)
r.post('/materias/lote', async (req, res) => {
  const fuente = Array.isArray(req.body?.nombres) ? req.body.nombres.join('\n') : String(req.body?.texto || '');
  const unicos = new Map();
  for (const x of fuente.split(/[\n,;]+/).map((y) => y.replace(/^[\s•\-*\d.)]+/, '').trim())) {
    if (x.length >= 2 && !unicos.has(x.toLowerCase())) unicos.set(x.toLowerCase(), x.slice(0, 120));
  }
  const nombres = [...unicos.values()].slice(0, 20);
  if (!nombres.length) return res.status(400).json({ error: 'Escribe al menos una materia.' });
  const existentes = (await query('SELECT nombre FROM materias WHERE usuario_id=$1', [req.usuario.id])).rows;
  const ya = new Set(existentes.map((m) => m.nombre.toLowerCase()));
  let n = existentes.length;
  const creadas = [];
  for (const nombre of nombres) {
    if (ya.has(nombre.toLowerCase())) continue;
    const { rows } = await query('INSERT INTO materias(usuario_id, nombre, color) VALUES ($1,$2,$3) RETURNING *',
      [req.usuario.id, nombre, PALETA[n++ % PALETA.length]]);
    creadas.push(rows[0]);
  }
  await registrarEvento(req.usuario.id, 'materias_lote', { creadas: creadas.length });
  res.status(201).json({ creadas: creadas.length, omitidas: nombres.length - creadas.length, materias: creadas });
});

r.put('/materias/:id', async (req, res) => {
  const { nombre, color } = req.body || {};
  const { rows } = await query(
    'UPDATE materias SET nombre=COALESCE($3,nombre), color=COALESCE($4,color) WHERE id=$1 AND usuario_id=$2 RETURNING *',
    [req.params.id, req.usuario.id, nombre?.trim() || null, color || null]);
  if (!rows.length) return res.status(404).json({ error: 'Materia no encontrada.' });
  res.json(rows[0]);
});

r.delete('/materias/:id', async (req, res) => {
  await query('DELETE FROM materias WHERE id=$1 AND usuario_id=$2', [req.params.id, req.usuario.id]);
  res.status(204).end();
});

// ---------- Turnos ----------
r.get('/turnos', async (req, res) => {
  const { rows } = await query('SELECT * FROM turnos WHERE usuario_id=$1 ORDER BY semana NULLS FIRST, dia_semana, hora_inicio',
    [req.usuario.id]);
  res.json(rows.map((t) => ({ ...t, semana: t.semana ? fechaISO(t.semana) : null,
    hora_inicio: String(t.hora_inicio).slice(0, 5), hora_fin: String(t.hora_fin).slice(0, 5) })));
});

r.post('/turnos', async (req, res) => {
  const { tipo = 'trabajo', dia_semana, hora_inicio, hora_fin, semana, descripcion } = req.body || {};
  if (!['trabajo', 'bloqueo'].includes(tipo)) return res.status(400).json({ error: 'Tipo de turno no válido.' });
  if (!(dia_semana >= 1 && dia_semana <= 7)) return res.status(400).json({ error: 'Elige el día.' });
  if (!HORA_RE.test(hora_inicio || '') || !HORA_RE.test(hora_fin || '')) return res.status(400).json({ error: 'Revisa las horas.' });
  if (hora_inicio === hora_fin) return res.status(400).json({ error: 'La hora de inicio y fin no pueden ser iguales.' });
  const sem = semana ? fechaISO(lunesDe(desdeISO(semana))) : null;
  const { rows } = await query(
    `INSERT INTO turnos(usuario_id, tipo, dia_semana, hora_inicio, hora_fin, semana, descripcion)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [req.usuario.id, tipo, dia_semana, hora_inicio, hora_fin, sem, descripcion?.slice(0, 120) || null]);
  await registrarEvento(req.usuario.id, 'turno_creado', { tipo, especifico: Boolean(sem) });
  res.status(201).json(rows[0]);
});

r.delete('/turnos/:id', async (req, res) => {
  await query('DELETE FROM turnos WHERE id=$1 AND usuario_id=$2', [req.params.id, req.usuario.id]);
  res.status(204).end();
});

// "Mi turno cambió esta semana": copia el horario habitual a una semana específica para editarlo
r.post('/turnos/semana', async (req, res) => {
  const { semana } = req.body || {};
  if (!semana) return res.status(400).json({ error: 'Indica la semana.' });
  const lunes = fechaISO(lunesDe(desdeISO(semana)));
  const ya = await query(`SELECT 1 FROM turnos WHERE usuario_id=$1 AND tipo='trabajo' AND semana=$2`, [req.usuario.id, lunes]);
  if (!ya.rowCount) {
    await query(
      `INSERT INTO turnos(usuario_id, tipo, dia_semana, hora_inicio, hora_fin, semana, descripcion)
       SELECT usuario_id, tipo, dia_semana, hora_inicio, hora_fin, $2, descripcion
       FROM turnos WHERE usuario_id=$1 AND tipo='trabajo' AND semana IS NULL`, [req.usuario.id, lunes]);
  }
  await registrarEvento(req.usuario.id, 'turno_cambiado', { semana: lunes });
  res.json({ semana: lunes });
});

r.delete('/turnos/semana/:fecha', async (req, res) => {
  const lunes = fechaISO(lunesDe(desdeISO(req.params.fecha)));
  await query('DELETE FROM turnos WHERE usuario_id=$1 AND semana=$2', [req.usuario.id, lunes]);
  res.status(204).end();
});

// ---------- Entregas ----------
function validarEntrega(b) {
  if (!b.titulo?.trim()) return 'Escribe el nombre de la entrega.';
  if (!b.fecha_limite || Number.isNaN(new Date(b.fecha_limite).getTime())) return 'Indica la fecha y hora de entrega.';
  if (b.esfuerzo && !HORAS_POR_ESFUERZO[b.esfuerzo]) return 'Esfuerzo no válido.';
  if (b.horas_estimadas !== undefined && b.horas_estimadas !== null && b.horas_estimadas !== '') {
    const h = Number(b.horas_estimadas);
    if (!(h >= 0.5 && h <= 60)) return 'Las horas deben estar entre 0,5 y 60.';
  }
  return null;
}

/** Versión 2: el estudiante puede ajustar las horas; si no lo hace, se usan las del esfuerzo. */
function horasDe(b) {
  const esfuerzo = b.esfuerzo || 'mediana';
  const porDefecto = HORAS_POR_ESFUERZO[esfuerzo];
  const h = Number(b.horas_estimadas);
  const horas = h >= 0.5 ? Math.round(h * 2) / 2 : porDefecto;
  return { esfuerzo, horas, ajustadas: horas !== porDefecto };
}

r.get('/entregas', async (req, res) => {
  const { rows } = await query(
    `SELECT e.*, m.nombre AS materia, m.color FROM entregas e LEFT JOIN materias m ON m.id=e.materia_id
     WHERE e.usuario_id=$1 ORDER BY e.estado DESC, e.fecha_limite`, [req.usuario.id]);
  res.json(rows);
});

r.post('/entregas', async (req, res) => {
  const b = req.body || {};
  const err = validarEntrega(b);
  if (err) return res.status(400).json({ error: err });
  const { esfuerzo, horas, ajustadas } = horasDe(b);
  const { rows } = await query(
    `INSERT INTO entregas(usuario_id, materia_id, titulo, tipo, fecha_limite, esfuerzo, horas_estimadas, horas_ajustadas)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [req.usuario.id, b.materia_id || null, b.titulo.trim().slice(0, 200), b.tipo || 'tarea', b.fecha_limite, esfuerzo, horas, ajustadas]);
  await registrarEvento(req.usuario.id, 'entrega_creada', { origen: 'manual', horas_ajustadas: ajustadas });
  res.status(201).json(rows[0]);
});

r.put('/entregas/:id', async (req, res) => {
  const b = req.body || {};
  const err = validarEntrega(b);
  if (err) return res.status(400).json({ error: err });
  const { esfuerzo, horas, ajustadas } = horasDe(b);
  const { rows } = await query(
    `UPDATE entregas SET materia_id=$3, titulo=$4, tipo=$5, fecha_limite=$6, esfuerzo=$7, horas_estimadas=$8, horas_ajustadas=$9
     WHERE id=$1 AND usuario_id=$2 RETURNING *`,
    [req.params.id, req.usuario.id, b.materia_id || null, b.titulo.trim().slice(0, 200), b.tipo || 'tarea',
      b.fecha_limite, esfuerzo, horas, ajustadas]);
  if (!rows.length) return res.status(404).json({ error: 'Entrega no encontrada.' });
  if (ajustadas) await registrarEvento(req.usuario.id, 'horas_ajustadas', { horas });
  res.json(rows[0]);
});

r.post('/entregas/:id/estado', async (req, res) => {
  const entregada = Boolean(req.body?.entregada);
  const { rows } = await query(
    `UPDATE entregas SET estado=$3, entregada_en=$4 WHERE id=$1 AND usuario_id=$2 RETURNING *`,
    [req.params.id, req.usuario.id, entregada ? 'entregada' : 'pendiente', entregada ? new Date() : null]);
  if (!rows.length) return res.status(404).json({ error: 'Entrega no encontrada.' });
  if (entregada) {
    await query(`DELETE FROM bloques_estudio WHERE entrega_id=$1 AND estado='pendiente' AND inicio >= NOW()`, [req.params.id]);
    const aTiempo = new Date(rows[0].entregada_en) <= new Date(rows[0].fecha_limite);
    await registrarEvento(req.usuario.id, 'entrega_entregada', { a_tiempo: aTiempo });
  }
  res.json(rows[0]);
});

r.delete('/entregas/:id', async (req, res) => {
  await query('DELETE FROM entregas WHERE id=$1 AND usuario_id=$2', [req.params.id, req.usuario.id]);
  res.status(204).end();
});

// ---------- Importación .ics ----------
r.post('/entregas/ics/previsualizar', async (req, res) => {
  const contenido = req.body?.contenido;
  if (!contenido || !contenido.includes('BEGIN:VCALENDAR')) {
    return res.status(400).json({ error: 'El archivo no parece un calendario .ics válido.' });
  }
  try {
    res.json({ items: leerICS(contenido) });
  } catch (e) {
    res.status(400).json({ error: 'No pudimos leer el calendario: ' + e.message });
  }
});

r.post('/entregas/ics/importar', async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 200) : [];
  const r2 = await importarItems(req.usuario.id, items);
  await registrarEvento(req.usuario.id, 'ics_importado', { creadas: r2.creadas });
  res.json(r2);
});

// ---------- Versión 2: calendario del aula virtual por enlace (se sincroniza solo) ----------
r.get('/calendario', async (req, res) => {
  const u = req.usuario;
  res.json({ url: u.ics_url, sincronizado_en: u.ics_sincronizado_en, error: u.ics_error });
});

r.post('/calendario', async (req, res) => {
  const enlace = String(req.body?.url || '').trim();
  let items;
  try {
    items = delSemestre(leerICS(await descargarICS(enlace)));
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  const limpio = enlace.replace(/^webcal:\/\//i, 'https://').slice(0, 600);
  await query('UPDATE usuarios SET ics_url=$2, ics_sincronizado_en=NOW(), ics_error=NULL WHERE id=$1', [req.usuario.id, limpio]);
  const r2 = await importarItems(req.usuario.id, items, { actualizar: true });
  await registrarEvento(req.usuario.id, 'calendario_conectado', { creadas: r2.creadas, materias: r2.materiasNuevas });
  res.json({ ...r2, encontradas: items.length });
});

r.post('/calendario/sincronizar', async (req, res) => {
  try {
    const r2 = await sincronizarUsuario(req.usuario.id);
    if (!r2) return res.status(400).json({ error: 'Primero conecta el enlace de tu calendario.' });
    await registrarEvento(req.usuario.id, 'calendario_sincronizado', { ...r2, automatico: false });
    res.json(r2);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

r.delete('/calendario', async (req, res) => {
  await query('UPDATE usuarios SET ics_url=NULL, ics_sincronizado_en=NULL, ics_error=NULL WHERE id=$1', [req.usuario.id]);
  res.status(204).end();
});

// ---------- Versión 2: franjas de la semana para el calendario de la página Horario ----------
r.get('/franjas', async (req, res) => {
  const { rows } = await query('SELECT * FROM turnos WHERE usuario_id=$1', [req.usuario.id]);
  const habitual = req.query.habitual === '1';
  const turnos = habitual ? rows.filter((t) => !t.semana) : rows;
  const lunes = lunesDe(req.query.semana ? desdeISO(String(req.query.semana)) : new Date());
  const franjas = [];
  for (let d = 0; d < 7; d++) {
    const dia = sumarDias(lunes, d);
    for (const t of turnosDelDia(turnos, dia)) franjas.push({ ...intervaloDeTurno(t, dia), especifico: Boolean(t.semana) });
  }
  res.json({ semana: fechaISO(lunes), franjas });
});

export default r;
