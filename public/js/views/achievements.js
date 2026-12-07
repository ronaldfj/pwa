/* Mis logros: lista de victorias (meta del seminario: 100), la más reciente arriba. */

import { append, div, esc, toast, backButton } from '../ui/dom.js';
import { go, render } from '../ui/router.js';
import { state, save } from '../store.js';

export function renderAchievements(){
  backButton(() => go('ajustes'));
  const card = append('<div class="card"><div class="q">Mis logros · ' + state.logros.length + ' de 100</div>' +
    '<div class="sub">Tu concepto propio es un termostato: esta lista lo sube con evidencia, no con deseo. El miedo al fracaso se derrota con memoria de victorias. Meta del seminario: llegar a 100.</div>' +
    '<input type="text" id="nl" placeholder="Agregar un logro…"><button class="btn primary" id="ok">Agregar logro</button></div>');
  card.querySelector('#ok').onclick = async () => {
    const text = card.querySelector('#nl').value.trim();
    if(!text){ toast('Escribe el logro.'); return; }
    state.logros.push(text);
    await save();
    render();
    toast('Logro #' + state.logros.length + ' guardado. El termostato sube.');
  };
  const list = append('<div class="card"><div id="ll"></div></div>').querySelector('#ll');
  const total = state.logros.length;
  state.logros.slice().reverse().forEach((text, i) => {
    list.appendChild(div('<div style="display:flex; gap:10px; padding:8px 0; border-bottom:1px solid var(--line); font-size:13px;">' +
      '<span style="color:var(--calm); font-variant-numeric:tabular-nums; flex-shrink:0;">' + (total - i) + '</span>' +
      '<span style="line-height:1.5;">' + esc(text) + '</span></div>'));
  });
}
