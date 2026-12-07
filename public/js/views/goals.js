/* Mis metas: agrupadas por horizonte (solo "Este año" abierta por defecto),
   una sola ⭐, editar, soltar, borrar, lograr (con celebración) y reabrir.
   Debajo de cada meta, su plan: sus acciones activas y guardadas. */

import { append, div, esc, toast, areaTag, areaOptions, backButton, plural } from '../ui/dom.js';
import { go, view, render } from '../ui/router.js';
import { celebrateGoal, isCelebrating } from '../ui/celebration.js';
import { state, save } from '../store.js';
import { activeGoals, isActiveGoal, mainGoal, closeGoal, reopenGoal } from '../goals.js';
import { AREAS, HORIZONS, HORIZON_OPTIONS, horizonOf } from '../content.js';
import { todayKey, formatDayShort, elapsedText } from '../dates.js';
import { isGovernorAtRisk, isActive } from '../engine.js';
import { toggleActive, activeToggleHTML } from './actions.js';

const yearsText = years => years + ' ' + plural(years, 'año', 'años');

export function renderGoals(){
  backButton(() => go('ajustes'));
  append('<div class="card"><div class="q">Mis metas</div>' +
    '<div class="sub">Una meta sin plazo es un deseo. Aquí cada una tiene su horizonte, y solo las de <b>este año</b> quedan a la vista — las demás no se pierden, pero tampoco distraen. Una sola principal ⭐ a la vez: alimenta tu visualización de cada mañana.' +
    (mainGoal() ? '' : '<br><br><b style="color:var(--warn);">Aún no has marcado tu principal — toca la estrella de una de este año.</b>') + '</div></div>');
  view.open = view.open || { h1: true };   // secciones abiertas
  HORIZONS.forEach(renderHorizon);
  renderClosedGoals();
  renderAddGoal();
}

/** Sección plegable: devuelve su lista interna si está abierta, o null. */
function collapsible(key, title, countText, intro){
  const open = !!view.open[key];
  const section = append('<div class="card">' +
    '<button style="background:none; width:100%; text-align:left; padding:0; min-height:44px; display:flex; justify-content:space-between; align-items:center;">' +
    '<span><span class="secthead" style="margin:0; display:inline;">' + title + '</span>' +
    ' <span style="font-size:11px; color:var(--muted);">· ' + countText + '</span></span>' +
    '<span style="color:var(--muted); font-size:13px;">' + (open ? '▾' : '▸') + '</span></button>' +
    (open ? (intro || '') + '<div class="mlist"></div>' : '') + '</div>');
  section.querySelector('button').onclick = () => { view.open[key] = !open; render(); };
  return open ? section.querySelector('.mlist') : null;
}

function renderHorizon(horizon){
  const goals = activeGoals().filter(g => horizonOf(g.hor).id === horizon.id)
    .sort((x, y) => (y.principal - x.principal) || ((x.hor || 1) - (y.hor || 1)));
  if(!goals.length) return;
  const list = collapsible(horizon.id, horizon.nom, goals.length, '<div class="sub" style="font-size:11.5px; margin-top:6px;">' + horizon.sub + '</div>');
  if(!list) return;
  goals.forEach(g => {
    if(view.edit === g.id) list.appendChild(goalEditor(g));
    else{ list.appendChild(goalRow(g)); list.appendChild(goalPlan(g)); }
  });
}

function goalRow(goal){
  const row = document.createElement('div');
  row.className = 'act';
  if(goal.principal) row.style.borderColor = 'var(--star)';
  row.innerHTML = '<button class="star' + (goal.principal ? ' on' : '') + '" aria-label="Marcar principal">⭐</button>' +
    '<span class="aname">' + esc(goal.name) +
    '<div class="sub" style="margin-top:2px; font-size:11.5px;">' +
    '<span style="color:var(--star-text);">a ' + yearsText(goal.hor || 1) + '</span>' +
    (goal.created ? ' · desde ' + formatDayShort(goal.created) + ' (' + elapsedText(goal.created) + ')' : '') +
    (goal.why ? ' · ' + esc(goal.why) : '') + '</div>' +
    (goal.plan ? '<div class="sub clamp3" style="margin-top:3px; font-size:11.5px;"><b>Plan:</b> ' + esc(goal.plan) + '</div>' : '') + '</span>' +
    areaTag(AREAS[goal.area]) +
    '<button class="lchk" aria-label="Marcar como lograda"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i></button>' +
    '<button class="edit" aria-label="Editar">✎</button>';
  const [star, achieve, edit] = row.querySelectorAll('button');
  star.onclick = () => toggleMain(goal);
  achieve.onclick = () => achieveGoal(goal, achieve);
  edit.onclick = () => { view.edit = goal.id; render(); };
  return row;
}

/** El plan de la meta: sus acciones (activas primero) y agregar otra. */
function goalPlan(goal){
  const plan = div('<div style="margin:-2px 0 10px 12px; padding-left:10px; border-left:2px solid var(--line);"></div>').firstChild;
  state.actions.filter(a => a.goalId === goal.id).sort((x, y) => isActive(y) - isActive(x)).forEach(a => {
    const row = div('<div style="display:flex; align-items:center; gap:9px; padding:4px 0; font-size:13px;">' + activeToggleHTML(a) +
      '<span style="flex:1;' + (isActive(a) ? '' : ' color:var(--muted);') + '">' + esc(a.name) + '</span></div>').firstChild;
    row.querySelector('button').onclick = () => toggleActive(a);
    plan.appendChild(row);
  });
  const add = div('<button class="btn ghost" style="text-align:left; padding:6px 0; margin:0; font-size:13px;">+ Agregar acción a esta meta</button>').firstChild;
  add.onclick = () => go('acts', { goalId: goal.id, from: 'metas' });
  plan.appendChild(add);
  return plan;
}

/** Marca o desmarca la ⭐; marcar una desmarca las demás (regla 6). */
async function toggleMain(goal){
  // La principal debería ser de este año: se advierte si no.
  if(!goal.principal && (goal.hor || 1) > 1 && !confirm('Esta meta es a ' + goal.hor + ' años. La principal debería ser de este año — la visualizarás cada mañana. ¿Marcarla igual?')) return;
  const wasMain = goal.principal;
  state.goals.forEach(g => { g.principal = g.id === goal.id ? !wasMain : false; });
  await save();
  render();
  if(!wasMain) toast('Meta principal: ' + goal.name);
}

/* ----- Formulario (agregar y editar) ----- */
function goalFormHTML(goal){
  const v = goal || { name: '', why: '', area: 'personal', hor: 1 };
  // El propósito se guarda en `why` (nombre histórico del campo "Mi porqué").
  return '<label for="gn">Meta (clara, como si ya tuviera fecha)</label><input type="text" id="gn" placeholder="Visitar Israel con la familia" value="' + esc(v.name) + '">' +
    '<label for="gw" style="display:block; margin-top:8px;">Propósito</label><input type="text" id="gw" placeholder="¿Para qué? ¿Por qué esta meta vale tu vida?" value="' + esc(v.why || '') + '">' +
    '<label for="gp" style="display:block; margin-top:8px;">Plan</label><textarea id="gp" rows="3" placeholder="¿Cómo la vas a lograr? Los pasos grandes, en pocas líneas.">' + esc(v.plan || '') + '</textarea>' +
    '<label for="ga" style="display:block; margin-top:8px;">Área</label><select id="ga">' + areaOptions(AREAS, v.area) + '</select>' +
    '<label for="gh" style="display:block; margin-top:8px;">¿A cuánto tiempo?</label><select id="gh">' +
    HORIZON_OPTIONS.map(h => '<option value="' + h + '"' + (h === (v.hor || 1) ? ' selected' : '') + '>' + yearsText(h) + '</option>').join('') +
    '</select>';
}

function readGoalForm(form){
  return { name: form.querySelector('#gn').value.trim(), why: form.querySelector('#gw').value.trim(),
    plan: form.querySelector('#gp').value.trim(),
    area: form.querySelector('#ga').value, hor: parseInt(form.querySelector('#gh').value) };
}

function goalEditor(goal){
  const form = div('<div class="card" style="margin-top:9px; border-color:var(--blue);"><div class="secthead">Editar meta</div>' + goalFormHTML(goal) +
    '<button class="btn primary" id="ok">Guardar cambios</button><button class="btn ghost" id="cx">Cancelar</button>' +
    '<div style="border-top:1px solid var(--line); margin-top:12px; padding-top:4px;">' +
    '<button class="btn ghost" id="sl">Soltar esta meta</button>' +
    '<div class="sub" style="font-size:11.5px; text-align:center;">Soltar también es avanzar: liberas energía para lo que hoy importa. Queda en tu historial.</div>' +
    '<button class="btn ghost" id="del" style="color:var(--risk);">Borrar meta</button></div></div>');
  const finish = async message => { view.edit = null; await save(); render(); if(message) toast(message); };
  form.querySelector('#cx').onclick = () => { view.edit = null; render(); };
  form.querySelector('#sl').onclick = async () => {
    if(!confirm('¿Soltar «' + goal.name + '»? Sale de tus metas activas y queda en "Cerradas". Puedes reabrirla cuando quieras.')) return;
    const habits = closeGoal(goal, 'soltada');
    finish(habits.length ? 'Meta soltada. Sus acciones siguen como hábitos de vida.' : 'Meta soltada.');
  };
  form.querySelector('#del').onclick = async () => {
    if(!confirm('¿Borrar esta meta? Se elimina por completo. Si ya no te representa, "Soltar" la conserva en tu historial.')) return;
    state.goals = state.goals.filter(g => g.id !== goal.id);
    // Sus acciones pasan a hábito de vida en vez de apuntar a una meta que ya no existe.
    state.actions.forEach(a => { if(a.goalId === goal.id) a.goalId = null; });
    finish();
  };
  form.querySelector('#ok').onclick = async () => {
    const data = readGoalForm(form);
    if(!data.name){ toast('Escribe la meta.'); return; }
    // Regla 6: la principal debería ser de este año; se advierte si se aleja.
    if(goal.principal && data.hor > 1 && (goal.hor || 1) <= 1 && !confirm('Esta es tu meta principal ⭐ y la estás llevando a ' + data.hor + ' años. La principal debería ser de este año — la visualizas cada mañana. ¿Guardar igual?')) return;
    Object.assign(goal, data);
    view.open[horizonOf(data.hor).id] = true;   // que siga a la vista si cambió de horizonte
    finish('Meta actualizada.');
  };
  return form;
}

function renderAddGoal(){
  const card = append('<div class="card"><div class="secthead">Agregar meta</div>' + goalFormHTML(null) +
    '<button class="btn primary" id="ok">Agregar</button></div>');
  card.querySelector('#ok').onclick = async () => {
    const data = readGoalForm(card);
    if(!data.name){ toast('Escribe la meta.'); return; }
    state.goals.push(Object.assign({ id: 'g' + Date.now() }, data, { principal: false, created: todayKey() }));
    await save();
    render();
  };
}

/* ----- Cerradas: logradas primero (la más reciente arriba), luego soltadas ----- */
function renderClosedGoals(){
  const closed = (state.goals || []).filter(g => !isActiveGoal(g))
    .sort((x, y) => (!!y.lograda - !!x.lograda) || String(y.lograda || y.soltada).localeCompare(String(x.lograda || x.soltada)));
  if(!closed.length) return;
  const achieved = closed.filter(g => g.lograda).length, released = closed.length - achieved;
  const count = (achieved ? achieved + plural(achieved, ' lograda', ' logradas') : '') + (achieved && released ? ' · ' : '') +
    (released ? released + plural(released, ' soltada', ' soltadas') : '');
  const list = collapsible('cerradas', 'Cerradas', count);
  if(list) closed.forEach(g => list.appendChild(closedGoalRow(g)));
}

function closedGoalRow(goal){
  const row = document.createElement('div');
  row.className = 'act';
  if(goal.lograda) row.style.borderColor = 'var(--calm)';
  row.innerHTML = '<span class="cb" style="' + (goal.lograda ? 'background:var(--calm); border-color:var(--calm);' : '') + '" aria-hidden="true">' + (goal.lograda ? '✓' : '') + '</span>' +
    '<span class="aname">' + esc(goal.name) +
    '<div class="sub" style="margin-top:2px; font-size:11.5px;">' +
    (goal.lograda ? '<span style="color:var(--calm); font-weight:600;">Lograda el ' + formatDayShort(goal.lograda) + '</span>' : 'Soltada el ' + formatDayShort(goal.soltada)) +
    (goal.why ? ' · ' + esc(goal.why) : '') + '</div></span>' +
    areaTag(AREAS[goal.area]) +
    '<button class="edit" aria-label="Reabrir">↺</button>';
  row.querySelector('button').onclick = async () => {
    if(!confirm('¿Reabrir «' + goal.name + '»? Vuelve a tus metas activas' + (goal.lograda ? ' y sale de tus logros' : '') + '.')) return;
    reopenGoal(goal);
    view.open[horizonOf(goal.hor).id] = true;
    await save();
    render();
    toast('Meta reabierta.');
  };
  return row;
}

/* ----- Lograr una meta ----- */
function achieveGoal(goal, button){
  if(isCelebrating()) return;
  const wasMain = !!goal.principal;
  const habitIds = closeGoal(goal, 'lograda');
  if(view.open) view.open.cerradas = true;   // al volver, se ve en "Cerradas"
  save();   // la celebración no espera a la red; si falla, save() avisa
  celebrateGoal({ goal, button, wasMain, actionCount: habitIds.length, governorAtRisk: isGovernorAtRisk(state.logs, todayKey()),
    onUndo: async () => {
      reopenGoal(goal);
      if(wasMain && !mainGoal()) goal.principal = true;
      state.actions.forEach(a => { if(habitIds.includes(a.id) && a.goalId === null) a.goalId = goal.id; });
      await save();
      render();
      toast('Listo: la meta sigue abierta.');
    } });
}
