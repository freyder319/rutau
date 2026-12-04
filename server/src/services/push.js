// Notificaciones en el celular (Web Push). Funcionan en Android con Chrome, en el computador
// y en iPhone (iOS 16.4 o superior) cuando RutaU está instalada en la pantalla de inicio.
import webpush from 'web-push';
import { query } from '../db.js';

let claves = null;

/** Obtiene las claves VAPID: de las variables de entorno o, si no existen, las genera una vez y las guarda. */
export async function iniciarPush() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    claves = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else {
    const { rows } = await query(`SELECT valor FROM configuracion WHERE clave = 'vapid'`);
    if (rows.length) {
      claves = JSON.parse(rows[0].valor);
    } else {
      claves = webpush.generateVAPIDKeys();
      await query(`INSERT INTO configuracion(clave, valor) VALUES ('vapid', $1) ON CONFLICT (clave) DO NOTHING`,
        [JSON.stringify(claves)]);
      const { rows: r2 } = await query(`SELECT valor FROM configuracion WHERE clave = 'vapid'`);
      claves = JSON.parse(r2[0].valor);
    }
  }
  const contacto = process.env.VAPID_SUBJECT || `mailto:${(process.env.ADMIN_EMAILS || 'equipo@rutau.app').split(',')[0].trim()}`;
  webpush.setVapidDetails(contacto.startsWith('mailto:') || contacto.startsWith('https:') ? contacto : `mailto:${contacto}`,
    claves.publicKey, claves.privateKey);
  return claves.publicKey;
}

export const clavePublica = () => claves?.publicKey || null;

export async function guardarSuscripcion(usuarioId, sub, dispositivo) {
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) throw new Error('Suscripción no válida.');
  if (!/^https:\/\//.test(sub.endpoint)) throw new Error('Suscripción no válida.');
  await query(
    `INSERT INTO push_suscripciones(usuario_id, endpoint, p256dh, auth, dispositivo) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (endpoint) DO UPDATE SET usuario_id=EXCLUDED.usuario_id, p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`,
    [usuarioId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, dispositivo?.slice(0, 160) || null]);
}

export async function borrarSuscripcion(usuarioId, endpoint) {
  await query('DELETE FROM push_suscripciones WHERE usuario_id=$1 AND endpoint=$2', [usuarioId, endpoint]);
}

/**
 * Envía una notificación a todos los dispositivos del usuario.
 * Las suscripciones vencidas (404/410) se eliminan. Devuelve cuántos dispositivos la recibieron.
 */
export async function enviarPush(usuarioId, { titulo, mensaje, url = '/semana', etiqueta }) {
  if (!claves) return 0;
  const { rows } = await query('SELECT * FROM push_suscripciones WHERE usuario_id=$1', [usuarioId]);
  let ok = 0;
  const carga = JSON.stringify({ titulo, mensaje, url, etiqueta });
  for (const s of rows) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga,
        { TTL: 60 * 60 * 24, urgency: 'high' });
      ok++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) {
        await query('DELETE FROM push_suscripciones WHERE id=$1', [s.id]);
      } else {
        console.error('[push] error', e.statusCode || '', e.message);
      }
    }
  }
  return ok;
}
