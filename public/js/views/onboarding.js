/* Bienvenida de una cuenta nueva: presentación → primera meta → primeras
   acciones → "Todo listo". Hoy también reutiliza los pasos 2 y 3 (con
   view.returning) cuando falta la meta o faltan acciones. */

import { append, esc, toast, areaTag, areaOptions, ritualSteps } from '../ui/dom.js';
import { go, view, render } from '../ui/router.js';
import { fenixSVG } from '../ui/fenix-art.js';
import { state, save } from '../store.js';
import { mainGoal } from '../goals.js';
import { AREAS, SUGGESTED_ACTIONS } from '../content.js';
import { MAX_ACTIVE, fenixState } from '../engine.js';
import { todayKey } from '../dates.js';

export function renderOnboarding(){
  const step = view.step || 1;
  if(step <= 3) append(ritualSteps(step, 3));
  if(step === 1) renderWelcome();
  else if(step === 2) renderFirstGoal();
  else if(step === 3) renderFirstActions();
  else renderReady();
}

function goToStep(step){ view.step = step; render(); }

function renderWelcome(){
  append('<div style="margin-top:4px; margin-bottom:4px; text-align:center;"><h1>Bienvenido a Fénix</h1></div>');
  const paragraph = html => '<div class="sub" style="margin-top:10px; line-height:1.6;">' + html + '</div>';
  append('<div class="card">' +
    '<div class="voice" style="font-style:normal; font-weight:600; font-size:16px; padding-top:0;">Tu potencial, sin quemarte.</div>' +
    paragraph('Fénix combina el Seminario Fénix de Brian Tracy con tu propio Sistema MP3: <b>Meta → Propósito → Plan → Primer Paso</b>, en 6 áreas de vida.') +
    paragraph('Cada mañana, un ritual breve. Cada noche, registras qué cumpliste y cómo estás. Dos números mandan sobre todo lo demás: tu <b>paz mental</b> y tu <b>energía</b> — si bajan, la app frena contigo, nunca te empuja a hacer más.') +
    paragraph('Un día de descanso congela tu racha, no la rompe: el descanso es parte del método.') +
    paragraph('Vamos a dejarte listo en dos pasos.') +
    '<button class="btn primary" id="n">Empezar</button></div>').querySelector('#n').onclick = () => goToStep(2);
}

function renderFirstGoal(){
  const card = append('<div class="card"><div class="secthead">Paso 1 de 2 · Tu primera meta</div>' +
    '<div class="q" style="margin-top:2px;">¿Qué quieres lograr este año?</div>' +
    '<div class="sub" style="margin-top:4px;">Clara, como si ya tuviera fecha. Será tu meta principal ⭐: la que visualizas cada mañana. Si prefieres explorarla con calma, puedes saltar este paso.</div>' +
    '<label for="gn" style="display:block; margin-top:12px;">Meta</label>' +
    '<input type="text" id="gn" placeholder="Ej. Ponerme en forma">' +
    '<label for="gw" style="display:block; margin-top:8px;">Tu propósito (opcional)</label>' +
    '<input type="text" id="gw" placeholder="¿Por qué esta meta vale tu tiempo?">' +
    '<label for="ga" style="display:block; margin-top:8px;">Área</label><select id="ga">' + areaOptions(AREAS) + '</select>' +
    '<button class="btn primary" id="n">Crear mi meta y continuar</button>' +
    '<button class="btn ghost" id="skip">Prefiero explorarlo primero</button></div>');
  card.querySelector('#n').onclick = async () => {
    const name = card.querySelector('#gn').value.trim();
    if(!name){ toast('Escribe tu meta, o toca "Prefiero explorarlo primero".'); return; }
    state.goals = state.goals || [];
    state.goals.push({ id: 'g' + Date.now(), name, why: card.querySelector('#gw').value.trim(),
      area: card.querySelector('#ga').value, hor: 1, principal: true, created: todayKey() });
    await save();
    goToStep(3);
  };
  card.querySelector('#skip').onclick = () => goToStep(3);
}

function renderFirstActions(){
  view.chosen = view.chosen || [];
  const goal = mainGoal();
  const howMany = '1 a 3 para empezar (recomendado 3, máximo 5). El método pide profundidad, no volumen. Después, en Mis acciones, puedes documentar todas las que quieras para cada meta y activarlas cuando sea su momento.';
  const card = append('<div class="card"><div class="secthead">Paso 2 de 2 · Tus acciones diarias</div>' +
    '<div class="q" style="margin-top:2px;">' + (goal ? 'El camino hacia: "' + esc(goal.name) + '"' : '¿Qué harás cada día?') + '</div>' +
    '<div class="sub" style="margin-top:4px;">' + (goal ? 'Sugeridas porque tu meta es de <b>' + esc(AREAS[goal.area].nom) + '</b>. Elige de ' : 'Elige ') + howMany + '</div>' +
    '<div id="list"></div>' +
    '<button class="btn primary" id="n">Guardar mis acciones</button>' +
    '<button class="btn ghost" id="skip">Prefiero elegirlas después</button></div>');
  const list = card.querySelector('#list');
  // Las del área de la meta primero.
  const suggestions = goal ? SUGGESTED_ACTIONS.slice().sort((a, b) => (b.area === goal.area) - (a.area === goal.area)) : SUGGESTED_ACTIONS;
  suggestions.forEach(s => list.appendChild(suggestionButton(s)));

  card.querySelector('#n').onclick = async () => {
    if(!view.chosen.length){ toast('Elige al menos una, o toca "Prefiero elegirlas después".'); return; }
    state.actions = state.actions || [];
    SUGGESTED_ACTIONS.filter(s => view.chosen.includes(s.name)).forEach((s, i) => {
      state.actions.push({ id: 'a' + Date.now() + i, name: s.name, area: s.area, goalId: (goal && goal.area === s.area) ? goal.id : null });
    });
    await save();
    if(view.returning){ go('hoy'); toast('¡Acciones guardadas! Así arranca tu día.'); }
    else go('onboarding', { step: 4 });
  };
  card.querySelector('#skip').onclick = () => go('hoy');
}

function suggestionButton(s){
  const chosen = view.chosen.includes(s.name);
  const button = document.createElement('button');
  button.className = 'act' + (chosen ? ' on' : '');
  button.innerHTML = '<span class="cb">' + (chosen ? '✓' : '') + '</span><span class="aname">' + esc(s.name) + '</span>' + areaTag(AREAS[s.area]);
  button.onclick = () => {
    const i = view.chosen.indexOf(s.name);
    if(i >= 0) view.chosen.splice(i, 1);
    else{
      view.chosen.push(s.name);
      // Regla 5: desde la 6.ª se avisa, no se bloquea.
      if(view.chosen.length > MAX_ACTIVE) toast('Llevas ' + view.chosen.length + '. Recomendado 3, máximo 5: el método pide profundidad, no volumen.');
    }
    render();
  };
  return button;
}

function renderReady(){
  const card = append('<div class="card">' +
    '<div style="margin:-4px 0 4px;">' + fenixSVG(fenixState(state.logs, todayKey()), 96) + '</div>' +
    '<div class="voice" style="font-style:normal; font-weight:600; font-size:16px; padding-top:0;">¡Todo listo!</div>' +
    '<div class="sub" style="text-align:center;">Este es tu fénix. Cada ritual lo hace crecer; el descanso también cuenta.</div>' +
    '<div class="sub" style="margin-top:10px; line-height:1.6;">Tu meta, tus acciones y tu primer paso ya están conectados. Así arranca — un día a la vez, sin quemarte.</div>' +
    '<button class="btn primary" id="am">Vivir mi ritual de mañana ahora →</button>' +
    '<button class="btn ghost" id="hoy">Ir a Hoy</button></div>');
  card.querySelector('#am').onclick = () => go('am', { step: 1 });
  card.querySelector('#hoy').onclick = () => { go('hoy'); toast('¡Todo listo! Así arranca tu primer día.'); };
}
