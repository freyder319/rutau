import { test } from 'node:test';
import assert from 'node:assert/strict';

test('envía el correo por la API HTTP de Brevo (Render gratis bloquea SMTP)', async () => {
  process.env.BREVO_API_KEY = 'clave-de-prueba';
  process.env.MAIL_FROM = 'RutaU <rutau.app@gmail.com>';
  const llamadas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opts) => { llamadas.push({ url, opts }); return { ok: true, status: 201, text: async () => '' }; };
  const { enviarCorreo, proveedorCorreo, plantillaHTML } = await import(`../src/services/correo.js?brevo=${Date.now()}`);
  assert.equal(proveedorCorreo, 'brevo');
  const ok = await enviarCorreo('estudiante@ejemplo.com', 'RutaU · Prueba', 'Hola', plantillaHTML('Hola', ['Texto <b>'], { texto: 'Ir', url: 'https://rutau.onrender.com' }));
  globalThis.fetch = original;
  assert.equal(ok, true);
  assert.equal(llamadas[0].url, 'https://api.brevo.com/v3/smtp/email');
  const cuerpo = JSON.parse(llamadas[0].opts.body);
  assert.deepEqual(cuerpo.sender, { name: 'RutaU', email: 'rutau.app@gmail.com' });
  assert.equal(cuerpo.to[0].email, 'estudiante@ejemplo.com');
  assert.ok(cuerpo.htmlContent.includes('&lt;b&gt;'), 'el HTML escapa el texto');
  assert.equal(llamadas[0].opts.headers['api-key'], 'clave-de-prueba');
  delete process.env.BREVO_API_KEY;
});
