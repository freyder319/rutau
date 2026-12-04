// Envío de correos. En el plan gratuito de Render los puertos SMTP están bloqueados,
// por eso el canal principal es la API HTTP de Brevo (300 correos diarios gratis).
// Si no hay Brevo, se usa SMTP (útil en local o en un plan pago) y, si no hay nada, el envío se simula.
import nodemailer from 'nodemailer';

const BREVO_KEY = process.env.BREVO_API_KEY || '';
const SMTP_OK = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);

export const proveedorCorreo = BREVO_KEY ? 'brevo' : SMTP_OK ? 'smtp' : null;
export const correoConfigurado = Boolean(proveedorCorreo);

function remitente() {
  // MAIL_FROM admite "Nombre <correo@dominio>" o solo el correo
  const raw = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-responder@rutau.app';
  const m = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1] || 'RutaU', email: m[2] } : { name: 'RutaU', email: raw.trim() };
}

let transporte = null;
if (proveedorCorreo === 'smtp') {
  transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Plantilla HTML sencilla con la identidad de RutaU. */
export function plantillaHTML(titulo, parrafos, boton) {
  const cuerpo = parrafos.map((p) => `<p style="margin:0 0 14px;line-height:1.5">${escapar(p)}</p>`).join('');
  const cta = boton
    ? `<p style="margin:22px 0"><a href="${escapar(boton.url)}" style="background:#17324D;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;display:inline-block">${escapar(boton.texto)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#F5F8FB;font-family:Arial,Helvetica,sans-serif;color:#1d2b3a">
<div style="max-width:520px;margin:0 auto;padding:24px">
<div style="font-size:22px;font-weight:800;color:#17324D;margin-bottom:16px">Ruta<span style="color:#1E9BD7">U</span></div>
<div style="background:#fff;border-radius:14px;padding:22px;border:1px solid #dde6ee">
<h2 style="margin:0 0 14px;color:#17324D;font-size:18px">${escapar(titulo)}</h2>${cuerpo}${cta}</div>
<p style="font-size:12px;color:#5b6b7b;margin-top:16px">Recibes este correo porque tienes una cuenta en RutaU. Puedes desactivar los recordatorios por correo en Mi perfil.</p>
</div></body></html>`;
}

/**
 * Envía un correo. Devuelve true si el proveedor lo aceptó.
 * @param {string} para
 * @param {string} asunto
 * @param {string} texto  versión en texto plano
 * @param {string} [html] versión HTML opcional
 */
export async function enviarCorreo(para, asunto, texto, html) {
  if (!proveedorCorreo) {
    console.log(`[correo simulado] Para: ${para} | ${asunto}`);
    return false;
  }
  try {
    if (proveedorCorreo === 'brevo') {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': BREVO_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          sender: remitente(), to: [{ email: para }], subject: asunto, textContent: texto,
          ...(html ? { htmlContent: html } : {}),
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) {
        console.error('[correo] Brevo respondió', r.status, (await r.text()).slice(0, 200));
        return false;
      }
      return true;
    }
    const f = remitente();
    await transporte.sendMail({ from: `${f.name} <${f.email}>`, to: para, subject: asunto, text: texto, html });
    return true;
  } catch (e) {
    console.error('[correo] error', e.message);
    return false;
  }
}
