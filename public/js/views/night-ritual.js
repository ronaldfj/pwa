/* Ritual de noche, 3 pasos: acciones cumplidas → gratitud x3 (opcional) →
   gobernadores (paz y energía en la misma pantalla; al elegir ambos el día
   se cierra solo). Debe seguir siendo completable en toques rápidos (regla 10). */

import { append, div, areaTag, ritualSteps, backButton, scalePicker, esc, toast } from '../ui/dom.js';
import { go, view, render } from '../ui/router.js';
import { pulse, prepareClosing, showClosing } from './ritual-close.js';
import { state, save } from '../store.js';
import { AREAS } from '../content.js';
import { todayKey, formatDayShort } from '../dates.js';
import { actionsOn, availableOn, nightDay, GOVERNOR_RISK, MAX_ACTIONS_PER_DAY } from '../engine.js';

const AUTO_CLOSE_MS = 600;

/**
 * Abre el ritual fijando el día que cierra: cruzar la medianoche a mitad del
 * ritual no lo mueve. Si esa noche ya existe, se precarga para editarla.
 */
export function openNightRitual(){
  const day = nightDay(state.logs), night = (state.logs[day] && state.logs[day].pm) || null;
  go('pm', { step: 1, day, done: night ? night.done.slice() : [], grat: night ? (night.grat || []).slice() : [],
    paz: night ? night.paz : null, ener: night ? night.ener : null });
}

export function renderNight(){
  const day = view.day, step = view.step;
  const yesterday = day !== todayKey();
  backButton(() => go('hoy'));
  append(ritualSteps(step, 3));
  if(yesterday) append('<div class="sub" style="text-align:center; margin:-8px 0 12px;">Cerrando el día de ayer · ' + esc(formatDayShort(day)) + '</div>');
  const when = { today: yesterday ? 'ayer' : 'hoy', ofToday: yesterday ? 'de ayer' : 'de hoy', Today: yesterday ? 'Ayer' : 'Hoy' };
  if(step === 1) renderActionsDone(day, when);
  else if(step === 2) renderGratitude(when);
  else renderGovernors(day, yesterday, when);
}

function goToStep(step){ view.step = step; render(); }

function renderActionsDone(day, when){
  const card = append('<div class="card"><div class="secthead">Noche · 1 de 3 · Acción diaria</div>' +
    '<div class="q">¿Qué cumpliste ' + when.today + '?</div><div id="list"></div>' +
    '<button class="btn primary" id="n">Continuar</button>' +
    '<button class="btn ghost" id="rec">' + when.Today + ' fue día de recuperación (racha se conserva)</button></div>');
  const list = card.querySelector('#list');
  const rock = (state.logs[day] && state.logs[day].am) ? state.logs[day].am.roca : null;
  const scheduled = actionsOn(state.actions, day, state.logs);
  if(!scheduled.length) list.appendChild(div('<div class="sub" style="margin-top:8px;">No te tocaba ninguna acción. Sigue con tu gratitud y tus gobernadores.</div>'));
  scheduled.slice().sort((a, b) => (b.id === rock) - (a.id === rock))   // la roca primero
    .forEach(a => list.appendChild(doneToggle(a, a.id === rock)));
  renderOtherFromMenu(list, day, scheduled);
  card.querySelector('#n').onclick = () => goToStep(2);
  card.querySelector('#rec').onclick = () => markRecovery(day);
}

/**
 * Fuera del camino rápido (regla 10): si hiciste otra acción de tu menú, se
 * marca aquí y se suma a las del día, sin pasar de 5.
 */
function renderOtherFromMenu(list, day, scheduled){
  const others = availableOn(state.actions, day).filter(a => !scheduled.includes(a));
  if(!others.length || scheduled.length >= MAX_ACTIONS_PER_DAY) return;
  const extra = () => others.filter(a => view.done.includes(a.id)).length;
  const fits = () => scheduled.length + extra() < MAX_ACTIONS_PER_DAY;
  const showOthers = () => others.forEach(a => list.appendChild(doneToggle(a, false, fits)));
  if(extra()) return showOthers();   // al editar una noche con extras, se ven de una vez
  const open = div('<button class="btn ghost" style="text-align:left; padding-left:0;">+ Hice otra de mi menú</button>').firstChild;
  open.onclick = () => { open.remove(); showOthers(); };
  list.appendChild(open);
}

/** Botón que marca/desmarca una acción. Se repinta solo él, para no saltar el scroll. */
function doneToggle(action, isRock, canAdd = () => true){
  const button = document.createElement('button');
  const paint = () => {
    const done = view.done.includes(action.id);
    button.className = 'act' + (done ? ' on' : '');
    button.innerHTML = '<span class="cb">' + (done ? '✓' : '') + '</span>' +
      '<span class="aname">' + (isRock ? '🪨 ' : '') + esc(action.name) + '</span>' + areaTag(AREAS[action.area]);
    button.style.borderColor = isRock && !done ? 'var(--blue)' : '';
  };
  paint();
  button.onclick = () => {
    const i = view.done.indexOf(action.id);
    if(i >= 0) view.done.splice(i, 1);
    else if(!canAdd()){ toast('Máximo 5 por día.'); return; }
    else view.done.push(action.id);
    paint();
  };
  return button;
}

/** Día de recuperación: congela la racha (regla 2). Conserva la mañana y la elección de acciones si las hubo. */
async function markRecovery(day){
  const current = state.logs[day];
  if(current && current.pm && !confirm('Ya registraste esa noche. ¿Reemplazarla por un día de recuperación? Se perderá lo registrado (gratitud, gobernadores).')) return;
  const before = pulse();
  state.logs[day] = { rec: true };
  if(current && current.am) state.logs[day].am = current.am;
  if(current && current.sel) state.logs[day].sel = current.sel;
  const closing = prepareClosing('rec', before);
  await save([day]);
  showClosing(closing);
}

function renderGratitude(when){
  const card = append('<div class="card"><div class="secthead">Noche · 2 de 3 · Gratitud (Atracción)</div>' +
    '<div class="q">Tres cosas ' + when.ofToday + ' que agradeces</div>' +
    '<div class="sub">Eres un imán de tus pensamientos predominantes. Cierra el día apuntando al norte.</div>' +
    '<input type="text" id="g1" placeholder="Algo que salió bien hoy…">' +
    '<input type="text" id="g2" placeholder="Alguien o un gesto que aprecio…">' +
    '<input type="text" id="g3" placeholder="Un momento o aprendizaje del día…">' +
    '<button class="btn primary" id="n">Continuar</button></div>');
  const inputs = ['#g1', '#g2', '#g3'].map(id => card.querySelector(id));
  inputs.forEach((input, i) => { input.value = view.grat[i] || ''; });
  card.querySelector('#n').onclick = () => {
    view.grat = inputs.map(input => input.value.trim()).filter(Boolean);
    goToStep(3);
  };
}

function renderGovernors(day, yesterday, when){
  // Las anclas de las escalas nunca cambian (regla 11).
  const card = append('<div class="card"><div class="secthead">Noche · 3 de 3 · Tus gobernadores</div>' +
    '<div class="q">¿Paz mental ' + when.today + '?</div><div class="scale" id="sp"></div>' +
    '<div class="anchors">1–4 ansiedad constante · 5–6 funcional con ruido · 7–10 sereno y presente</div>' +
    '<div class="q" style="margin-top:20px;">¿Energía ' + when.today + '?</div><div class="scale" id="se"></div>' +
    '<div class="anchors">1–4 agotado · 5–6 alcanza sin sobra · 7–10 vitalidad plena</div>' +
    '<div class="sub" id="hint" style="margin-top:14px; text-align:center;">Al elegir los dos, tu día se cierra.</div></div>');
  let pending = null;
  const pickedBoth = () => {
    clearTimeout(pending);
    if(view.paz && view.ener){
      card.querySelector('#hint').textContent = 'Cerrando tu día…';
      pending = setTimeout(() => closeNight(day, yesterday), AUTO_CLOSE_MS);
    }
  };
  scalePicker(card.querySelector('#sp'), view.paz, v => { view.paz = v; pickedBoth(); });
  scalePicker(card.querySelector('#se'), view.ener, v => { view.ener = v; pickedBoth(); });
}

async function closeNight(day, yesterday){
  if(view.name !== 'pm') return;   // salió con "Volver" antes de que se cerrara
  const before = pulse();
  const edited = !!(state.logs[day] && state.logs[day].pm);
  state.logs[day] = state.logs[day] || {};
  delete state.logs[day].rec;   // rec y pm son excluyentes
  // Lo cumplido fuera de las del día (desde "Hice otra de mi menú") se suma a ellas.
  const ids = actionsOn(state.actions, day, state.logs).map(a => a.id);
  const extras = view.done.filter(id => !ids.includes(id) && availableOn(state.actions, day).some(a => a.id === id));
  const dayIds = extras.length ? ids.concat(extras).slice(0, MAX_ACTIONS_PER_DAY) : ids;
  if(extras.length) state.logs[day].sel = dayIds;
  const total = dayIds.length, doneCount = view.done.filter(id => dayIds.includes(id)).length;
  state.logs[day].pm = { done: view.done.slice(), pct: total ? doneCount / total : null, grat: view.grat || [], paz: view.paz, ener: view.ener };
  const closing = prepareClosing('pm', before, { yesterday, edited,
    lowGovernor: view.paz < GOVERNOR_RISK || view.ener < GOVERNOR_RISK });
  await save([day]);
  showClosing(closing);
}
