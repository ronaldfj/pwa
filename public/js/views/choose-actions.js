/* Elegir las acciones de hoy: hasta 5 de tu menú (regla 5). La elección se
   guarda en el día (`sel`) y se repite los días siguientes hasta cambiarla. */

import { append, esc, toast, areaTag, backButton, plural } from '../ui/dom.js';
import { go, view } from '../ui/router.js';
import { state, save } from '../store.js';
import { AREAS } from '../content.js';
import { todayKey } from '../dates.js';
import { actionsOn, availableOn, MAX_ACTIONS_PER_DAY } from '../engine.js';

export function renderChooseActions(){
  const today = todayKey(), day = state.logs[today] || {};
  const available = availableOn(state.actions, today);
  if(!view.chosen) view.chosen = actionsOn(state.actions, today, state.logs).filter(a => available.includes(a)).map(a => a.id);
  backButton(() => go('hoy'));
  const card = append('<div class="card"><div class="q">Tus acciones de hoy</div>' +
    '<div class="sub">Elige de tu menú hasta 5 (recomendado 3). Mañana se repiten, a menos que las cambies.</div>' +
    '<div id="list"></div><div class="sub" id="count" style="text-align:center;"></div>' +
    '<button class="btn primary" id="ok">Guardar</button></div>').firstChild;
  const rock = day.am ? day.am.roca : null;
  const list = card.querySelector('#list'), count = card.querySelector('#count');
  const paintCount = () => { count.textContent = view.chosen.length + ' de ' + MAX_ACTIONS_PER_DAY; };
  available.forEach(a => list.appendChild(choiceToggle(a, a.id === rock, paintCount)));
  paintCount();
  card.querySelector('#ok').onclick = () => saveChoice(today);
}

/** Botón que elige/suelta una acción. Se repinta solo él, para no saltar el scroll. */
function choiceToggle(action, isRock, onChange){
  const button = document.createElement('button');
  const paint = () => {
    const chosen = view.chosen.includes(action.id);
    button.className = 'act' + (chosen ? ' on' : '');
    button.innerHTML = '<span class="cb">' + (chosen ? '✓' : '') + '</span>' +
      '<span class="aname">' + (isRock ? '🪨 ' : '') + esc(action.name) + '</span>' + areaTag(AREAS[action.area]);
  };
  paint();
  button.onclick = () => {
    const i = view.chosen.indexOf(action.id);
    if(i >= 0) view.chosen.splice(i, 1);
    else if(view.chosen.length >= MAX_ACTIONS_PER_DAY){ toast('Máximo 5 por día. Suelta una primero.'); return; }
    else view.chosen.push(action.id);
    paint();
    onChange();
  };
  return button;
}

async function saveChoice(today){
  const chosen = view.chosen.slice();
  if(!chosen.length){ toast('Elige al menos una.'); return; }
  state.logs[today] = Object.assign(state.logs[today] || {}, { sel: chosen });
  await save();
  go('hoy');
  toast('Listo: ' + chosen.length + plural(chosen.length, ' acción', ' acciones') + ' para hoy.');
}
