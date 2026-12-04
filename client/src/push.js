// Versión 2: avisos en el celular con Web Push.
import { api, evento } from './api.js';

export const pushSoportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** En iPhone las notificaciones solo funcionan si RutaU está instalada en la pantalla de inicio (iOS 16.4+). */
export const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const instalada = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

function aBytes(base64) {
  const relleno = '='.repeat((4 - (base64.length % 4)) % 4);
  const b = atob((base64 + relleno).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...b].map((c) => c.charCodeAt(0)));
}

async function registro() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg || navigator.serviceWorker.register('/sw.js');
}

export async function estadoPush() {
  if (!pushSoportado()) return { soportado: false, activo: false, permiso: 'no-soportado' };
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return { soportado: true, activo: Boolean(sub) && Notification.permission === 'granted', permiso: Notification.permission };
}

function nombreDispositivo() {
  const ua = navigator.userAgent;
  const so = /android/i.test(ua) ? 'Android' : esIOS() ? 'iPhone' : /windows/i.test(ua) ? 'Windows' : /mac/i.test(ua) ? 'Mac' : 'Otro';
  const nav = /edg/i.test(ua) ? 'Edge' : /chrome|crios/i.test(ua) ? 'Chrome' : /firefox|fxios/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : '';
  return `${so} ${nav}`.trim();
}

export async function activarPush() {
  if (!pushSoportado()) {
    throw new Error(esIOS() && !instalada()
      ? 'En iPhone primero instala RutaU: toca Compartir → "Agregar a inicio" y abre RutaU desde ese ícono.'
      : 'Este navegador no permite notificaciones. Prueba con Chrome en Android o en el computador.');
  }
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    evento('push_rechazado', { permiso });
    throw new Error('No diste permiso para las notificaciones. Puedes activarlo en la configuración del navegador.');
  }
  const { clave } = await api('/push/clave');
  const reg = await registro();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) });
  await api('/push/suscribir', { method: 'POST', body: { suscripcion: sub.toJSON(), dispositivo: nombreDispositivo() } });
  return true;
}

export async function desactivarPush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (sub) {
    await api('/push/desuscribir', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  }
}
