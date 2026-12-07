/* Sustituir (Ley de Sustitución): overlay con una afirmación y un logro al
   azar como evidencia contra el miedo. Cuenta los usos del día en `subs`. */

import { div, esc, toast } from '../ui/dom.js';
import { state, save } from '../store.js';
import { affirmationPool, nextSubstituteAffirmation } from '../affirmations.js';
import { todayKey } from '../dates.js';

export function openSubstitute(){
  const today = todayKey();
  state.subs[today] = (state.subs[today] || 0) + 1;
  save();
  const affirmation = nextSubstituteAffirmation(affirmationPool(state.affirmations));
  const evidence = state.logros.length ? state.logros[Math.floor(Math.random() * state.logros.length)] : null;
  const overlay = div('<div class="overlay"><div class="ovcard">' +
    '<div class="secthead">Sustitución · un pensamiento a la vez</div>' +
    '<div class="sub" style="margin-bottom:4px;">Respira hondo. Suelta ese pensamiento y sostén este:</div>' +
    '<div class="voice">«' + esc(affirmation) + '»</div>' +
    (evidence ? '<div class="msgbox" style="margin-top:4px;"><b style="color:var(--calm);">Evidencia contra el miedo:</b> ya lograste — ' + esc(evidence) + '.</div>' : '') +
    '<button class="btn primary" id="ok">Pensamiento sustituido</button></div></div>');
  document.body.appendChild(overlay);
  overlay.querySelector('#ok').onclick = () => {
    overlay.remove();
    toast('Bien. La mente solo sostiene uno a la vez — y elegiste tú.');
  };
}
