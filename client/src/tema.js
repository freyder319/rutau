// Versión 2: modo oscuro. La preferencia se guarda en este dispositivo: claro, oscuro o automático (según el sistema).
const CLAVE = 'rutau_tema';
const consulta = () => window.matchMedia?.('(prefers-color-scheme: dark)');

export const temaGuardado = () => {
  try { return localStorage.getItem(CLAVE) || 'auto'; } catch { return 'auto'; }
};

export function aplicarTema(pref = temaGuardado()) {
  const oscuro = pref === 'oscuro' || (pref === 'auto' && Boolean(consulta()?.matches));
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#0e1822' : '#17324D');
  return oscuro;
}

export function guardarTema(pref) {
  try { localStorage.setItem(CLAVE, pref); } catch { /* sin almacenamiento */ }
  return aplicarTema(pref);
}

export const esOscuro = () => document.documentElement.dataset.tema === 'oscuro';

export function escucharSistema() {
  consulta()?.addEventListener?.('change', () => { if (temaGuardado() === 'auto') aplicarTema('auto'); });
}
