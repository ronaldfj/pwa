/* Mis acciones: cada una diaria o de algunos días, ligada a una meta o como
   hábito de vida. Regla 5: ningún día puede tener más de 5 acciones; el
   total no tiene tope, así se pueden repartir en la semana. */

import { append, div, esc, toast, areaTag, areaOptions, backButton } from '../ui/dom.js';
import { go, view, render } from '../ui/router.js';
import { state, save } from '../store.js';
import { activeGoals, goalById, goalByName } from '../goals.js';
import { AREAS, SUGGESTED_ACTIONS } from '../content.js';
import { WEEK_ORDER, WEEKDAY_LETTERS, WEEKDAY_NAMES, WEEKDAY_FULL_NAMES } from '../dates.js';
import { frequencyText, overloadedWeekday, isWeekFull } from '../engine.js';

/** Si con estas acciones algún día pasa del máximo, avisa cuál y devuelve false. */
function fitsEveryDay(actions){
  const over = overloadedWeekday(actions);
  if(!over) return true;
  toast('El ' + WEEKDAY_FULL_NAMES[over.weekday] + ' te tocarían ' + over.count + ' acciones. Máximo 5 por día: quita ese día o suelta otra.');
  return false;
}

export function renderActions(){
  backButton(() => go('ajustes'));
  const list = append('<div class="card"><div class="q">Mis acciones</div>' +
    '<div class="sub">Recomendado: 3 por día · máximo: 5 por día. El método pide profundidad, no volumen. Idealmente al menos una apunta a tu meta principal ⭐. Cada acción puede ser diaria, semanal o de algunos días: solo cuenta los días que le tocan.</div><div id="cur"></div></div>').querySelector('#cur');
  state.actions.forEach(a => list.appendChild(view.edit === a.id ? actionEditor(a) : actionRow(a)));

  if(isWeekFull(state.actions)){
    append('<div class="card" style="color:var(--warn); font-size:13px;">Todos tus días ya tienen 5 acciones. Para agregar otra, suelta una o quítale días a alguna.</div>');
    return;
  }
  renderAddAction();
  renderSuggestions();
}

function actionRow(action){
  const goal = goalById(action.goalId);
  const row = document.createElement('div');
  row.className = 'act';
  row.innerHTML = '<span class="aname">' + esc(action.name) +
    '<div class="sub" style="margin-top:2px; font-size:11.5px;">' +
    (goal ? '→ ' + esc(goal.name) + (goal.principal ? ' ⭐' : '') : '<span style="color:var(--calm);">hábito de vida</span>') +
    ' · ' + frequencyText(action) + '</div></span>' +
    areaTag(AREAS[action.area]) +
    '<button class="edit" aria-label="Editar">✎</button>' +
    '<button class="edit" aria-label="Quitar">✕</button>';
  const [edit, remove] = row.querySelectorAll('button');
  edit.onclick = () => { view.edit = action.id; render(); };
  remove.onclick = async () => {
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
    const updated = state.actions.map(a => a.id === action.id ? applyActionData({ ...a }, data) : a);
    if(!fitsEveryDay(updated)) return;
    applyActionData(action, data);
    view.edit = null;
    await save();
    render();
    toast('Acción actualizada.');
  };
  return form;
}

function renderAddAction(){
  const card = append('<div class="card"><div class="secthead">Agregar acción</div>' + actionFormHTML(null) +
    '<button class="btn primary" id="ok">Agregar</button></div>');
  wireActionForm(card);
  card.querySelector('#ok').onclick = async () => {
    const data = readActionForm(card);
    if(!data) return;
    const added = applyActionData({ id: 'a' + Date.now() }, data);
    if(!fitsEveryDay([...state.actions, added])) return;
    state.actions.push(added);
    await save();
    render();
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
      const added = { id: 'a' + Date.now(), name: s.name, area: s.area, goalId: goal ? goal.id : null };   // diaria
      if(!fitsEveryDay([...state.actions, added])) return;
      state.actions.push(added);
      await save();
      render();
    };
    list.appendChild(button);
  });
}

/* ----- Formulario (agregar y editar) ----- */
function actionFormHTML(action){
  const v = action || { name: '', area: 'personal', goalId: null };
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
