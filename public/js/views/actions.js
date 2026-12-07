/* Mis acciones: el plan de cada meta. Se documentan todas las que quieras,
   agrupadas por meta (más los hábitos de vida). Las activas son las acciones
   diarias; las guardadas esperan su momento. Regla 5: recomendado 3 activas,
   desde la 6.ª se avisa (no se bloquea). */

import { append, div, esc, toast, areaTag, areaOptions, backButton, plural } from '../ui/dom.js';
import { go, view, render } from '../ui/router.js';
import { state, save } from '../store.js';
import { activeGoals, goalById, goalByName } from '../goals.js';
import { AREAS, SUGGESTED_ACTIONS } from '../content.js';
import { WEEK_ORDER, WEEKDAY_LETTERS, WEEKDAY_NAMES } from '../dates.js';
import { frequencyText, isActive, RECOMMENDED_ACTIVE, MAX_ACTIVE } from '../engine.js';

const activeCount = () => state.actions.filter(isActive).length;

/* ----- Activar y guardar (también lo usa Mis metas) ----- */

/** Activa o guarda una acción. Pasar de 5 activas se permite, con un aviso amable. */
export async function toggleActive(action){
  if(isActive(action)) action.guardada = true;
  else delete action.guardada;
  await save();
  render();
  const n = activeCount();
  if(!isActive(action)) toast('Guardada. Sigue en el plan de su meta.');
  else if(n > MAX_ACTIVE) toast('Tienes ' + n + ' activas. Recomendado ' + RECOMMENDED_ACTIVE + ', máximo ' + MAX_ACTIVE + ': el método pide profundidad, no volumen. Tú decides.');
  else toast('Activa: ya es parte de tus acciones diarias.');
}

/** Botón "Activa / Guardada" de una acción. */
export function activeToggleHTML(action){
  const on = isActive(action);
  return '<button class="tog' + (on ? ' on' : '') + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Activa: tocar para guardar' : 'Guardada: tocar para activar') + '">' +
    (on ? 'Activa' : 'Guardada') + '</button>';
}

/** Una acción nueva arranca activa solo si aún tienes menos de las recomendadas. */
const startsActive = () => activeCount() < RECOMMENDED_ACTIVE;

/* ----- Pantalla ----- */

export function renderActions(){
  backButton(() => go(view.from || 'ajustes'));
  const n = activeCount();
  append('<div class="card"><div class="q">Mis acciones</div>' +
    '<div class="sub">El plan de cada meta: documenta todas las acciones que quieras. Las <b>activas</b> son tus acciones diarias; las <b>guardadas</b> esperan su momento y las activas cuando les toque.</div>' +
    '<div class="sub" style="margin:0; color:' + (n > MAX_ACTIVE ? 'var(--warn)' : 'var(--text)') + ';"><b>' + n + plural(n, ' activa', ' activas') + '</b> · recomendado ' + RECOMMENDED_ACTIVE + ', máximo ' + MAX_ACTIVE + '. El método pide profundidad, no volumen.</div></div>');
  actionGroups().forEach(renderGroup);
  renderAddAction();
  renderSuggestions();
}

/** Grupos por meta activa (⭐ primero, luego por plazo) y al final los hábitos de vida. */
function actionGroups(){
  const goals = activeGoals().slice().sort((x, y) => (y.principal - x.principal) || ((x.hor || 1) - (y.hor || 1)));
  const groups = goals.map(g => ({ goal: g, actions: state.actions.filter(a => a.goalId === g.id) }))
    .filter(group => group.actions.length);
  const habits = state.actions.filter(a => !goals.some(g => g.id === a.goalId));
  if(habits.length) groups.push({ goal: null, actions: habits });
  return groups;
}

function renderGroup({ goal, actions }){
  const active = actions.filter(isActive).length, saved = actions.length - active;
  const title = goal ? (goal.principal ? '⭐ ' : '') + esc(goal.name) : 'Hábitos de vida';
  const list = append('<div class="card"><div class="secthead" style="text-transform:none; letter-spacing:0; font-size:13px; color:var(--text);">' + title + '</div>' +
    '<div class="sub" style="margin:-4px 0 4px; font-size:11.5px;">' + active + plural(active, ' activa', ' activas') + (saved ? ' · ' + saved + plural(saved, ' guardada', ' guardadas') : '') + '</div><div></div></div>')
    .firstChild.lastChild;
  actions.slice().sort((x, y) => isActive(y) - isActive(x))
    .forEach(a => list.appendChild(view.edit === a.id ? actionEditor(a) : actionRow(a)));
}

function actionRow(action){
  const row = document.createElement('div');
  row.className = 'act' + (isActive(action) ? '' : ' dim');
  row.innerHTML = activeToggleHTML(action) +
    '<span class="aname">' + esc(action.name) +
    '<div class="sub" style="margin-top:2px; font-size:11.5px;">' + frequencyText(action) +
    ' · <span style="color:' + AREAS[action.area].color + ';">' + AREAS[action.area].nom + '</span></div></span>' +
    '<button class="edit" aria-label="Editar">✎</button>' +
    '<button class="edit" aria-label="Quitar">✕</button>';
  const [toggle, edit, remove] = row.querySelectorAll('button');
  toggle.onclick = () => toggleActive(action);
  edit.onclick = () => { view.edit = action.id; render(); };
  remove.onclick = async () => {
    if(!confirm('¿Quitar «' + action.name + '» del plan? Si solo no es su momento, mejor guárdala.')) return;
    state.actions = state.actions.filter(a => a.id !== action.id);
    await save();
    render();
  };
  return row;
}

function actionEditor(action){
  const form = div('<div class="card" style="margin-top:9px; border-color:var(--blue);"><div class="secthead">Editar acción</div>' + actionFormHTML(action) +
    '<button class="btn primary" id="ok">Guardar cambios</button><button class="btn ghost" id="cx">Cancelar</button></div>');
  wireActionForm(form);
  form.querySelector('#cx').onclick = () => { view.edit = null; render(); };
  form.querySelector('#ok').onclick = async () => {
    const data = readActionForm(form);
    if(!data) return;
    applyActionData(action, data);
    view.edit = null;
    await save();
    render();
    toast('Acción actualizada.');
  };
  return form;
}

function renderAddAction(){
  // Desde Mis metas se llega con la meta ya elegida (view.goalId).
  const preset = { name: '', area: (goalById(view.goalId) || {}).area || 'personal', goalId: view.goalId || null };
  const card = append('<div class="card" id="add"><div class="secthead">Agregar acción</div>' + actionFormHTML(preset) +
    '<label style="display:flex; align-items:center; gap:8px; margin-top:10px; font-size:13.5px;"><input type="checkbox" id="aon"' + (startsActive() ? ' checked' : '') + ' style="width:auto; margin:0;"> Activarla ahora (la harás a diario)</label>' +
    '<button class="btn primary" id="ok">Agregar</button></div>');
  wireActionForm(card);
  if(view.goalId) setTimeout(() => card.scrollIntoView({ block: 'start' }), 0);
  card.querySelector('#ok').onclick = async () => {
    const data = readActionForm(card);
    if(!data) return;
    const action = applyActionData({ id: 'a' + Date.now() }, data);
    if(!card.querySelector('#aon').checked) action.guardada = true;
    state.actions.push(action);
    view.goalId = null;
    await save();
    render();
    toast(action.guardada ? 'Guardada en el plan de su meta.' : 'Agregada a tus acciones diarias.');
  };
}

function renderSuggestions(){
  const suggestions = SUGGESTED_ACTIONS.filter(s => !state.actions.some(a => a.name === s.name));
  if(!suggestions.length) return;
  const list = append('<div class="card"><div class="secthead">Ideas para empezar · Sistema MP3</div><div id="sl"></div></div>').querySelector('#sl');
  suggestions.forEach(s => {
    const button = document.createElement('button');
    button.className = 'act';
    button.innerHTML = '<span class="cb" style="border-style:dashed; color:var(--muted);">+</span><span class="aname">' + esc(s.name) + '</span>' + areaTag(AREAS[s.area]);
    button.onclick = async () => {
      const goal = s.goal ? goalByName(s.goal) : null;
      const action = { id: 'a' + Date.now(), name: s.name, area: s.area, goalId: goal ? goal.id : null };
      if(!startsActive()) action.guardada = true;
      state.actions.push(action);
      await save();
      render();
      toast(action.guardada ? 'Guardada en tu plan. Actívala cuando sea su momento.' : 'Agregada a tus acciones diarias.');
    };
    list.appendChild(button);
  });
}

/* ----- Formulario (agregar y editar) ----- */
function actionFormHTML(action){
  const v = action;
  const thisYear = activeGoals().filter(g => (g.hor || 1) <= 1), longer = activeGoals().filter(g => (g.hor || 1) > 1);
  const selected = id => id === v.goalId ? ' selected' : '';
  const goalOptions = '<option value="">— hábito de vida (sin meta) —</option>' +
    thisYear.map(g => '<option value="' + g.id + '"' + selected(g.id) + '>' + esc(g.name) + (g.principal ? ' ⭐' : '') + '</option>').join('') +
    (longer.length ? '<optgroup label="Metas de más plazo">' + longer.map(g => '<option value="' + g.id + '"' + selected(g.id) + '>' + esc(g.name) + ' (' + g.hor + 'a)</option>').join('') + '</optgroup>' : '');
  return '<label for="an">Acción (viable en un día malo)</label><input type="text" id="an" placeholder="Caminata de 30 minutos" value="' + esc(v.name) + '">' +
    '<label for="ag" style="display:block; margin-top:8px;">¿A qué meta sirve?</label><select id="ag">' + goalOptions + '</select>' +
    '<label for="aa" style="display:block; margin-top:8px;">Área</label><select id="aa">' + areaOptions(AREAS, v.area) + '</select>' +
    '<label style="display:block; margin-top:8px;">¿Qué días?</label><div class="days" id="ad">' +
    WEEK_ORDER.map(d => '<button type="button" data-d="' + d + '" aria-label="' + WEEKDAY_NAMES[d] + '" class="' + (!v.days || v.days.includes(d) ? 'on' : '') + '">' + WEEKDAY_LETTERS[d] + '</button>').join('') +
    '</div><div class="sub" id="adt" style="font-size:11.5px;"></div>';
}

// Los días se alternan directo en el DOM (sin render()) para no perder lo escrito.
function wireActionForm(form){
  const summary = form.querySelector('#adt');
  const update = () => {
    const days = readDays(form);
    summary.textContent = !days.length ? 'Elige al menos un día.' : frequencyText({ days: days.length === 7 ? undefined : days });
  };
  form.querySelectorAll('#ad button').forEach(b => { b.onclick = () => { b.classList.toggle('on'); update(); }; });
  // Elegir una meta propone su área.
  form.querySelector('#ag').onchange = () => {
    const goal = goalById(form.querySelector('#ag').value);
    if(goal) form.querySelector('#aa').value = goal.area;
  };
  update();
}

function readDays(form){
  return Array.from(form.querySelectorAll('#ad button.on')).map(b => parseInt(b.dataset.d)).sort();
}

/** Datos del formulario, o null si no son válidos (ya avisó). */
function readActionForm(form){
  const name = form.querySelector('#an').value.trim();
  if(!name){ toast('Escribe la acción.'); return null; }
  const days = readDays(form);
  if(!days.length){ toast('Elige al menos un día.'); return null; }
  return { name, area: form.querySelector('#aa').value, goalId: form.querySelector('#ag').value || null, days: days.length === 7 ? null : days };
}

// Diaria = sin `days` (una sola forma; Firestore tampoco acepta undefined).
function applyActionData(action, data){
  action.name = data.name; action.area = data.area; action.goalId = data.goalId;
  if(data.days) action.days = data.days; else delete action.days;
  return action;
}
