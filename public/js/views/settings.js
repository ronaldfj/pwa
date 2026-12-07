/* Ajustes: tema y accesos a metas, acciones, logros, datos y Acerca de. */

import { append, esc, navRow, plural, applyTheme } from '../ui/dom.js';
import { go, render } from '../ui/router.js';
import { state, session, save } from '../store.js';
import { activeGoals } from '../goals.js';
import { signOutUser } from '../firebase.js';
import { isActive } from '../engine.js';

/** Cerrar sesión borra caché y copias locales del dispositivo: se confirma antes. */
export async function confirmSignOut(){
  if(!confirm('¿Cerrar sesión? Tus datos siguen en la nube. En este dispositivo se borran la caché y las copias locales.')) return;
  await signOutUser();
}

export function renderSettings(){
  append('<div style="margin-bottom:14px;"><h1>Ajustes</h1></div>');
  renderThemePicker();

  const achieved = (state.goals || []).filter(g => g.lograda).length;
  const activeCount = state.actions.filter(isActive).length;
  const rows = [
    { title: '⭐ Mis metas', sub: activeGoals().length + ' activas' + (achieved ? ' · ' + achieved + plural(achieved, ' lograda', ' logradas') : '') + ' · por horizonte', screen: 'metas' },
    { title: 'Mis acciones', sub: activeCount + plural(activeCount, ' activa', ' activas') + ' · ' + state.actions.length + ' en el plan de tus metas', screen: 'acts' },
    { title: 'Mis logros', sub: state.logros.length + ' de 100 · evidencia contra el miedo', screen: 'logros' },
    { title: 'Tus datos', sub: 'respaldo, importar, copias locales y borrado', screen: 'datos' },
    { title: 'Acerca de Fénix', sub: 'versión y en qué se basa', screen: 'acerca' }
  ];
  rows.forEach(r => { append(navRow(r.title, r.sub)).firstChild.onclick = () => go(r.screen); });

  append('<div class="card" style="font-size:13px; color:var(--muted);">Sesión: ' + esc(session.user.email || 'cuenta de Google') + '</div>');
  append('<button class="btn ghost" style="margin-top:8px;">Cerrar sesión</button>').firstChild.onclick = confirmSignOut;
}

function renderThemePicker(){
  const dark = state.theme === 'dark';
  const selected = ' border-color:var(--blue); color:var(--blue); font-weight:600;';
  const card = append('<div class="card"><div class="secthead">Apariencia</div>' +
    '<div style="display:flex; gap:8px;">' +
    '<button class="btn" id="tl" style="margin:0; flex:1; text-align:center;' + (dark ? '' : selected) + '">☀️ Claro</button>' +
    '<button class="btn" id="td" style="margin:0; flex:1; text-align:center;' + (dark ? selected : '') + '">🌙 Oscuro</button></div>' +
    '<div class="sub" style="font-size:11.5px; margin-top:8px;">Sugerencia del método: claro para el ritual de la mañana, oscuro para cerrar el día sin dispararte los ojos.</div></div>');
  const setTheme = async theme => { state.theme = theme; applyTheme(theme); await save(); render(); };
  card.querySelector('#tl').onclick = () => setTheme('light');
  card.querySelector('#td').onclick = () => setTheme('dark');
}
