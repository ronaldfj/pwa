/* Ritual de mañana, 4 pasos: Responsabilidad → Afirmación (Creencia) →
   Visualización de la meta ⭐ → Elegir la roca 🪨 (80/20 y Expectativa). */

import { append, div, esc, areaTag, ritualSteps, backButton } from '../ui/dom.js';
import { go, view, render, setScreenTimer, clearScreenTimer } from '../ui/router.js';
import { pulse, prepareClosing, showClosing } from './ritual-close.js';
import { state, save } from '../store.js';
import { goalById, mainGoal } from '../goals.js';
import { affirmationPool, affirmationOfDay } from '../affirmations.js';
import { AREAS } from '../content.js';
import { todayKey } from '../dates.js';
import { actionsOn, areaBalance, neglectedArea, neglectText, isGovernorAtRisk } from '../engine.js';

const VISUALIZATION_SECONDS = 30;

export function renderMorning(){
  const step = view.step || 1;
  backButton(() => go('hoy'));
  append(ritualSteps(step, 4));
  if(step === 1) renderResponsibility();
  else if(step === 2) renderAffirmation();
  else if(step === 3) renderVisualization();
  else renderRock();
}

function goToStep(step){ view.step = step; render(); }

function renderResponsibility(){
  append('<div class="card"><div class="secthead">Mañana · 1 de 4 · Responsabilidad</div>' +
    '<div class="voice">«Soy responsable.\nYo construyo mi propio destino.»</div>' +
    '<div class="sub" style="text-align:center;">Dilo. Sin culpas, sin excusas: control.</div>' +
    '<button class="btn primary" id="n">Lo acepto</button></div>').querySelector('#n').onclick = () => goToStep(2);
}

function renderAffirmation(){
  const affirmation = affirmationOfDay(affirmationPool(state.affirmations));
  append('<div class="card"><div class="secthead">Mañana · 2 de 4 · Creencia</div>' +
    '<div class="voice">«' + esc(affirmation) + '»</div>' +
    '<div class="sub" style="text-align:center;">En voz alta, tres veces, con emoción. Lo que crees con emoción se vuelve tu realidad.</div>' +
    '<button class="btn primary" id="n">Hecho</button></div>').querySelector('#n').onclick = () => goToStep(3);
}

function renderVisualization(){
  const goal = mainGoal();
  const card = append('<div class="card"><div class="secthead">Mañana · 3 de 4 · Visualización</div>' +
    '<div class="q" style="text-align:center; margin-top:6px;">Cierra los ojos</div>' +
    '<div class="sub" style="text-align:center;">Ve <b>' + esc(goal ? goal.name : 'tu meta más importante') + '</b> ya lograda, con detalle y emoción.' +
    (goal && goal.why ? '<br>Tu propósito: ' + esc(goal.why) + '.' : '') +
    '<br>Tu subconsciente no distingue lo real de lo vívidamente imaginado.</div>' +
    '<div class="timer" id="tm">0:30</div><div class="bar"><div id="bf" style="width:100%;"></div></div>' +
    // "Continuar" funciona desde el inicio: el temporizador guía, no obliga.
    '<button class="btn primary" id="n" style="opacity:.5;">Continuar</button>' +
    (goal ? '' : '<button class="btn ghost" id="gp">Marcar mi meta principal</button>') + '</div>');
  const clock = card.querySelector('#tm'), bar = card.querySelector('#bf'), next = card.querySelector('#n');
  let left = VISUALIZATION_SECONDS;
  setScreenTimer(setInterval(() => {
    left--;
    if(left <= 0){ clearScreenTimer(); left = 0; next.style.opacity = '1'; }
    clock.textContent = '0:' + String(left).padStart(2, '0');
    bar.style.width = (left / VISUALIZATION_SECONDS * 100) + '%';
  }, 1000));
  next.onclick = () => goToStep(4);
  const markGoal = card.querySelector('#gp');
  if(markGoal) markGoal.onclick = () => go('metas');
}

function renderRock(){
  const today = todayKey();
  const list = append('<div class="card"><div class="secthead">Mañana · 4 de 4 · Expectativa y tu roca</div>' +
    '<div class="q">¿Cuál es tu roca de hoy?</div>' +
    '<div class="sub">El 20% que produce el 80%. Elígela y espérala con confianza: lo que esperas, tiende a materializarse.</div>' +
    '<div id="list"></div></div>').querySelector('#list');
  const scheduled = actionsOn(state.actions, today, state.logs);
  if(!scheduled.length){
    list.appendChild(div('<div class="sub" style="margin-top:10px;">Hoy no te toca ninguna acción. Tu roca puede ser simplemente estar presente.</div>'));
    const finish = div('<button class="btn primary">Cerrar mi mañana</button>');
    list.appendChild(finish);
    finish.firstChild.onclick = () => closeMorning(null);
  }
  const main = mainGoal();
  const servesMain = a => !!(a.goalId && main && a.goalId === main.id);
  const ordered = scheduled.slice().sort((x, y) => servesMain(y) - servesMain(x));
  // Sugerencia del área descuidada, nunca con un gobernador en riesgo (regla 1).
  // No agrega pasos: solo pone primero una acción que ya tocaba hoy.
  const neglected = isGovernorAtRisk(state.logs, today) ? null : neglectedArea(areaBalance(state.logs, state.actions, today));
  const suggested = neglected ? ordered.find(a => a.area === neglected.key) : null;
  if(suggested){
    ordered.splice(ordered.indexOf(suggested), 1);
    ordered.unshift(suggested);
    list.appendChild(div('<div class="nudge" id="nudge"><b>' + esc(AREAS[suggested.area].nom) + '</b>: ' + neglectText(neglected) + '. Si te hace sentido, tu roca de hoy puede venir de ahí.</div>'));
  }
  ordered.forEach(a => list.appendChild(rockButton(a, servesMain(a), a === suggested)));
}

function rockButton(action, servesMain, suggested){
  const area = AREAS[action.area], goal = goalById(action.goalId);
  const button = document.createElement('button');
  button.className = 'act';
  if(servesMain) button.style.borderColor = 'var(--blue)';
  if(suggested){ button.style.borderColor = area.color; button.dataset.sug = '1'; }
  button.innerHTML = '<span class="cb" style="border-color:var(--blue); color:var(--blue);">🪨</span><span class="aname">' + esc(action.name) +
    (goal ? '<div class="sub" style="margin-top:2px; font-size:11px;">→ ' + esc(goal.name) + (servesMain ? ' ⭐' : '') + '</div>' : '') + '</span>' +
    areaTag(area);
  button.onclick = () => closeMorning(action);
  return button;
}

/** Registra la mañana con su roca (o sin roca si hoy no tocaba nada) y muestra el cierre. */
async function closeMorning(rock){
  const today = todayKey(), before = pulse();
  state.logs[today] = state.logs[today] || {};
  state.logs[today].am = { roca: rock ? rock.id : null };
  const closing = prepareClosing('am', before, rock ? { rock: rock.name } : {});
  await save();
  showClosing(closing);
}
