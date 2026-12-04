import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarURL, descargarICS } from '../src/services/calendario.js';
import { leerICS } from '../src/services/ics.js';

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:canvas-1
SUMMARY:Taller 3 [Cálculo I - Grupo B01]
DTSTART:20991210T235900Z
DTEND:20991210T235900Z
END:VEVENT
BEGIN:VEVENT
UID:canvas-2
SUMMARY:Quiz semana 6 [Inglés II]
DTSTART:20991212T235900Z
DTEND:20991212T235900Z
END:VEVENT
END:VCALENDAR`;

const respuesta = (status, body = '', headers = {}) => ({
  status, ok: status >= 200 && status < 300, text: async () => body,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
});

test('rechaza enlaces que no son https', async () => {
  await assert.rejects(validarURL('http://aula.ejemplo.edu/cal.ics'), /https/);
  await assert.rejects(validarURL('ftp://x/y'), /https/);
  await assert.rejects(validarURL('no es un enlace'), /no es válido/);
});

test('rechaza servidores internos (protección SSRF)', async () => {
  await assert.rejects(validarURL('https://127.0.0.1/cal.ics'), /no está permitido/);
  await assert.rejects(validarURL('https://10.0.0.5/cal.ics'), /no está permitido/);
  await assert.rejects(validarURL('https://192.168.1.10/cal.ics'), /no está permitido/);
  await assert.rejects(validarURL('https://169.254.169.254/latest/meta-data'), /no está permitido/);
  await assert.rejects(validarURL('https://[::1]/cal.ics'), /no está permitido/);
});

test('acepta webcal:// y lo convierte a https', async () => {
  process.env.ICS_PERMITIR_PRIVADAS = 'true';
  const url = await validarURL('webcal://poli.instructure.com/feeds/calendars/user_abc.ics');
  assert.equal(url.protocol, 'https:');
  delete process.env.ICS_PERMITIR_PRIVADAS;
});

test('descarga y lee el calendario del aula virtual', async () => {
  process.env.ICS_PERMITIR_PRIVADAS = 'true';
  const txt = await descargarICS('https://aula.ejemplo.edu/cal.ics', { fetcher: async () => respuesta(200, ICS) });
  const items = leerICS(txt);
  assert.equal(items.length, 2);
  assert.equal(items[0].materia, 'Cálculo I - Grupo B01');
  assert.equal(items[1].tipo, 'evaluacion');
  delete process.env.ICS_PERMITIR_PRIVADAS;
});

test('rechaza respuestas que no son calendarios y redirecciones a servidores internos', async () => {
  process.env.ICS_PERMITIR_PRIVADAS = 'true';
  await assert.rejects(descargarICS('https://aula.ejemplo.edu/x', { fetcher: async () => respuesta(200, '<html>login</html>') }),
    /no devolvió un calendario/);
  await assert.rejects(descargarICS('https://aula.ejemplo.edu/x', { fetcher: async () => respuesta(403) }), /403/);
  delete process.env.ICS_PERMITIR_PRIVADAS;
  // La redirección hacia una IP interna se bloquea aunque el primer servidor sea público
  const { lookup } = await import('node:dns/promises');
  const publica = await lookup('example.com').then(() => true).catch(() => false);
  if (publica) {
    await assert.rejects(descargarICS('https://example.com/cal.ics', {
      fetcher: async () => respuesta(302, '', { location: 'https://127.0.0.1/admin' }),
    }), /no está permitido/);
  }
});
