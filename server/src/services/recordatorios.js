import { query } from '../db.js';
import { HORA } from './tiempo.js';
import { enviarCorreo, plantillaHTML, correoConfigurado } from './correo.js';
import { enviarPush } from './push.js';

export { correoConfigurado, enviarCorreo };

const fmt = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota',
});

async function notificar(usuarioId, titulo, mensaje, tipo = 'recordatorio') {
  await query('INSERT INTO notificaciones(usuario_id, titulo, mensaje, tipo) VALUES ($1,$2,$3,$4)',
    [usuarioId, titulo, mensaje, tipo]);
}

export function mensajeEntrega(e, tipo) {
  const cuando = fmt.format(new Date(e.fecha_limite)).replace(/\.$/, '');
  const materia = e.materia ? ` (${e.materia})` : '';
  const anticipacion = tipo === '24h' ? 'menos de 24 horas' : tipo === '72h' ? 'menos de 72 horas' : 'pocos días';
  return {
    titulo: `Vence en ${anticipacion}: ${e.titulo}`,
    mensaje: `Tu entrega "${e.titulo}"${materia} vence el ${cuando}. Revisa tu plan en RutaU y marca tus bloques de estudio cuando los cumplas.`,
  };
}

async function registrarCanal(e, tipo, canal) {
  await query(
    `INSERT INTO recordatorios(usuario_id, entrega_id, tipo, canal) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
    [e.usuario_id, e.id, tipo, canal]);
}

/** Envía un aviso por los tres canales: campana de la app, celular (Web Push) y correo verificado. */
async function avisar(e, tipo, titulo, mensaje, tipoNotif = 'recordatorio') {
  await notificar(e.usuario_id, titulo, mensaje, tipoNotif);
  const push = await enviarPush(e.usuario_id, { titulo, mensaje, url: '/entregas', etiqueta: `entrega-${e.id}-${tipo}` });
  if (push && tipo !== 'prueba') await registrarCanal(e, tipo, 'push');
  let correo = false;
  // Solo se escribe a correos verificados: así nadie recibe avisos por una cuenta que no creó
  if (e.recordatorios_correo && !e.es_invitado && e.correo_verificado_en) {
    const url = `${process.env.APP_URL || ''}/entregas`;
    correo = await enviarCorreo(e.correo, `RutaU · ${titulo}`, `${mensaje}\n\nEntra a RutaU: ${url}`,
      plantillaHTML(titulo, [mensaje], { texto: 'Ver mi plan', url }));
    if (correo && tipo !== 'prueba') await registrarCanal(e, tipo, 'correo');
  }
  return { push, correo };
}

const SELECT_ENTREGA = `SELECT e.*, m.nombre AS materia, u.correo, u.recordatorios_correo, u.es_invitado, u.correo_verificado_en
  FROM entregas e JOIN usuarios u ON u.id = e.usuario_id LEFT JOIN materias m ON m.id = e.materia_id`;

/** Revisa las entregas que vencen pronto y envía los recordatorios de 72 h y 24 h una sola vez. */
export async function procesarRecordatorios(ahora = new Date(), usuarioId = null) {
  const params = [ahora, new Date(ahora.getTime() + 72 * HORA)];
  let filtro = '';
  if (usuarioId) { params.push(usuarioId); filtro = 'AND e.usuario_id = $3'; }
  const { rows } = await query(
    `${SELECT_ENTREGA} WHERE e.estado = 'pendiente' AND e.fecha_limite > $1 AND e.fecha_limite <= $2 ${filtro}`, params);
  let enviados = 0;
  for (const e of rows) {
    const restante = (new Date(e.fecha_limite) - ahora) / HORA;
    const tipo = restante <= 24 ? '24h' : '72h';
    // La fila del canal "app" es la marca de que el recordatorio ya se procesó
    const app = await query(
      `INSERT INTO recordatorios(usuario_id, entrega_id, tipo, canal) VALUES ($1,$2,$3,'app')
       ON CONFLICT DO NOTHING RETURNING id`, [e.usuario_id, e.id, tipo]);
    if (!app.rowCount) continue;
    const { titulo, mensaje } = mensajeEntrega(e, tipo);
    await avisar(e, tipo, titulo, mensaje);
    enviados++;
  }
  return enviados;
}

/** Recordatorio de prueba para que la persona vea cómo llegan los avisos. */
export async function recordatorioPrueba(usuarioId) {
  const { rows } = await query(
    `${SELECT_ENTREGA} WHERE e.usuario_id = $1 AND e.estado = 'pendiente' AND e.fecha_limite > NOW()
     ORDER BY e.fecha_limite LIMIT 1`, [usuarioId]);
  if (!rows.length) return { ok: false, motivo: 'No tienes entregas pendientes.' };
  const e = rows[0];
  const { titulo, mensaje } = mensajeEntrega(e, 'prueba');
  const r = await avisar(e, 'prueba', `Prueba · ${titulo}`, mensaje, 'prueba');
  return { ok: true, ...r };
}
